import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, debounceTime, of, Subject, switchMap } from 'rxjs';
import { ArrowLeft, FileText, LucideAngularModule } from 'lucide-angular';
import { AlertDialogComponent, AlertDialogData } from '../../../../core/components/alert-dialog/alert-dialog.component';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { InventoryLocationFiscal } from '../../../inventory/models/inventory-location.model';
import { BankAccountsDialogComponent } from '../receivables/bank-accounts-dialog/bank-accounts-dialog.component';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { ELECTRONIC_INVOICING_PERMISSIONS } from '../../../sales-orders/config/electronic-invoicing-permissions.config';
import { StampingEnvironmentService } from '../../../settings/services/stamping-environment.service';
import { ACCOUNTING_PERMISSIONS } from '../../config/permissions.config';
import { ApplicationCompany, ApplicationDetail, ApplicationRow } from '../../models/payment-application.model';
import { BankAccount, ReceivablePaymentMethod, ReceivablePaymentResult } from '../../models/receivables.model';
import { AccountingService } from '../../services/accounting.service';
import { CustomerProfilePromptService } from '../../services/customer-profile-prompt.service';
import { ReceivablesService } from '../../services/receivables.service';
import { RemissionService } from '../../services/remission.service';
import { replaceQuery } from '../../utils/accounting-view-query.util';
import { buildApplicationRows, distribute, orderAmounts } from '../../utils/payment-application.util';
import { localDay, roundMoney } from '../../utils/receivables.util';
import { openInvoicePdfViewer } from '../invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import {
  RemissionInvoiceData,
  RemissionInvoiceDialogComponent,
} from '../remission-invoice-dialog/remission-invoice-dialog.component';

type Kind = 'all' | 'invoice' | 'remission';
const ACCOUNT_KEY = 'receivables.bank-account';
const MAX_ORDERS = 200;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * Aplicar pagos: se elige la razón social (junta sus sucursales por RFC), se captura lo que pagó y se
 * reparte entre sus facturas y remisiones. Las remisiones también se facturan juntas desde aquí.
 */
@Component({
  selector: 'app-payment-application',
  standalone: true,
  imports: [DatePipe, DecimalPipe, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './payment-application.component.html',
  styleUrl: './payment-application.component.scss',
})
export class PaymentApplicationComponent {
  readonly fiscalOptions = input<InventoryLocationFiscal[]>([]);

  private readonly api = inject(ReceivablesService);
  private readonly remissions = inject(RemissionService);
  private readonly accounting = inject(AccountingService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly stamping = inject(StampingEnvironmentService);
  private readonly auth = inject(AuthService);
  readonly profile = inject(CustomerProfilePromptService);
  readonly canPay = this.auth.hasPermission(ACCOUNTING_PERMISSIONS.manageReceivables);
  readonly canStamp = this.auth.hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.stamp);
  readonly environment = this.stamping.environment;
  readonly BackIcon = ArrowLeft;
  readonly PdfIcon = FileText;
  readonly plural = plural;
  readonly today = localDay();
  readonly methods: Array<{ id: ReceivablePaymentMethod; label: string }> = [
    { id: 'transfer', label: 'Transferencia' },
    { id: 'cash', label: 'Efectivo' },
    { id: 'check', label: 'Cheque' },
    { id: 'card', label: 'Tarjeta' },
  ];
  readonly kinds: Array<{ id: Kind; label: string }> = [
    { id: 'all', label: 'Todo' },
    { id: 'invoice', label: 'Facturas' },
    { id: 'remission', label: 'Remisiones' },
  ];

  // --- Razones sociales ---
  private readonly loadCompanies$ = new Subject<void>();
  readonly search = signal('');
  readonly companyKind = signal<Kind>('all');
  readonly companies = signal<ApplicationCompany[] | null>(null);
  readonly companiesError = signal('');
  readonly visibleCompanies = computed(() => {
    const kind = this.companyKind();
    return (this.companies() ?? []).filter((row) => kind === 'all' || (kind === 'invoice' ? row.invoices : row.remissions) > 0);
  });
  readonly companiesTotal = computed(() => roundMoney(this.visibleCompanies().reduce((total, row) => total + row.pending, 0)));

  // --- Documentos de la razón social ---
  private readonly loadDetail$ = new Subject<number>();
  readonly customerId = signal<number | null>(null);
  readonly detail = signal<ApplicationDetail | null>(null);
  readonly loadingDetail = signal(false);
  readonly detailError = signal('');
  readonly kind = signal<Kind>('all');
  readonly branch = signal('');
  readonly folio = signal('');
  /** Razón social de la empresa que cobra: un pago no mezcla dos. */
  readonly issuerId = signal('');

  readonly issuers = computed(() => {
    const ids = [...new Set((this.detail()?.documents ?? []).map((document) => document.fiscal_configuration_id))];
    return ids.map((id) => ({ id, name: this.fiscalOptions().find((item) => item.id === id)?.razon_social ?? 'Otra razón social' }));
  });
  readonly rows = computed(() =>
    buildApplicationRows((this.detail()?.documents ?? []).filter((document) => document.fiscal_configuration_id === this.issuerId())),
  );
  readonly branches = computed(() => [...new Set(this.rows().flatMap((row) => row.branches))].sort((a, b) => a.localeCompare(b, 'es')));
  readonly visibleRows = computed(() => {
    const term = this.folio().trim().toLowerCase();
    return this.rows().filter(
      (row) =>
        (this.kind() === 'all' || row.kind === this.kind()) &&
        (!this.branch() || row.branches.includes(this.branch())) &&
        (!term || row.folio.toLowerCase().includes(term) || row.orders.some((order) => order.folio.toLowerCase().includes(term))),
    );
  });
  readonly payableRows = computed(() => this.visibleRows().filter((row) => row.currency === 'MXN' && row.balance > 0.009));
  readonly summary = computed(() => {
    const rows = this.rows().filter((row) => row.currency === 'MXN');
    const add = (list: ApplicationRow[]) => roundMoney(list.reduce((total, row) => total + row.balance, 0));
    return {
      pending: add(rows),
      overdue: add(rows.filter((row) => row.due_date < this.today)),
      invoices: rows.filter((row) => row.kind === 'invoice').length,
      remissions: rows.filter((row) => row.kind === 'remission').length,
    };
  });

  // --- Pago ---
  /** Lo que se escribió a mano; `null` = la suma de lo marcado, que se llena sola. */
  readonly received = signal<number | null>(null);
  readonly method = signal<ReceivablePaymentMethod>('transfer');
  readonly date = signal(this.today);
  readonly reference = signal('');
  private readonly allAccounts = signal<BankAccount[]>([]);
  readonly accounts = computed(() =>
    this.allAccounts().filter((row) => row.is_active && row.fiscal_configuration_id === this.issuerId()),
  );
  /** Sin cuentas en la razón social que cobra: la que hay en otra, para que no parezca que se perdió. */
  readonly otherAccount = computed(() =>
    this.accounts().length || !this.issuerId() ? null : (this.allAccounts().find((row) => row.is_active) ?? null),
  );
  readonly accountId = signal('');
  /** Renglón → lo que se le aplica. Una remisión ya pagada se marca con 0 solo para facturarla. */
  readonly picked = signal<ReadonlyMap<string, number>>(new Map());
  readonly saving = signal(false);
  readonly error = signal('');
  readonly last = signal<ReceivablePaymentResult | null>(null);

  readonly pickedRows = computed(() => this.rows().filter((row) => this.picked().has(row.key)));
  readonly paidRows = computed(() => this.pickedRows().filter((row) => (this.picked().get(row.key) ?? 0) > 0));
  readonly applied = computed(() => roundMoney([...this.picked().values()].reduce((total, value) => total + value, 0)));
  /** Positivo: falta aplicar; negativo: se aplicó de más. */
  readonly unapplied = computed(() => (this.received() === null ? 0 : roundMoney(this.received()! - this.applied())));
  readonly amountText = computed(() => {
    const amount = this.received() ?? this.applied();
    return amount ? amount.toFixed(2) : '';
  });
  readonly complements = computed(() => this.paidRows().filter((row) => row.payment_method === 'PPD').length);
  readonly pickedRemissions = computed(() => this.pickedRows().filter((row) => row.kind === 'remission'));
  readonly allPicked = computed(() => this.payableRows().length > 0 && this.payableRows().every((row) => this.picked().has(row.key)));

  /** Por qué no se puede aplicar todavía; vacío si ya está listo. */
  readonly payBlock = computed(() => {
    if (!this.canPay) return 'No tienes permiso para aplicar pagos.';
    if (!this.applied()) return this.received() ? 'Marca a qué se aplica o usa «Repartir».' : 'Marca las facturas o remisiones que pagó.';
    if (this.unapplied() < 0) return 'Aplicaste más de lo recibido.';
    if (this.unapplied() > 0) return 'Falta aplicar parte del importe recibido.';
    if (!this.date() || this.date() > this.today) return 'Revisa la fecha del pago.';
    if (['transfer', 'check'].includes(this.method()) && !this.reference().trim()) return 'Escribe la referencia.';
    if (orderAmounts(this.rows(), this.picked()).length > MAX_ORDERS) return `Un pago cubre hasta ${MAX_ORDERS} ventas.`;
    return '';
  });
  readonly invoiceBlock = computed(() => {
    const rows = this.pickedRemissions();
    if (!this.canStamp) return 'No tienes permiso para facturar.';
    const toWeigh = rows.flatMap((row) => row.orders).find((order) => order.to_weigh);
    if (toWeigh) return `${toWeigh.folio} tiene productos por pesar.`;
    if (rows.some((row) => row.currency !== 'MXN')) return 'Las remisiones en dólares se facturan desde la orden.';
    return rows.length > 100 ? 'Se facturan hasta 100 remisiones juntas.' : '';
  });

  constructor() {
    void this.stamping.load();
    this.loadCompanies$
      .pipe(
        debounceTime(250),
        switchMap(() => {
          this.companiesError.set('');
          return this.api.applicationCompanies(this.search().trim()).pipe(
            catchError((error) => {
              this.companiesError.set(resolveHttpErrorMessage(error, 'No se pudieron cargar las razones sociales'));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((rows) => rows && this.companies.set(rows));
    this.loadCompanies$.next();

    this.loadDetail$
      .pipe(
        switchMap((id) => {
          this.loadingDetail.set(true);
          this.detailError.set('');
          return this.api.applicationDetail(id).pipe(
            catchError((error) => {
              this.detailError.set(resolveHttpErrorMessage(error, 'No se pudieron cargar sus facturas y remisiones'));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((detail) => {
        this.loadingDetail.set(false);
        if (!detail) return;
        this.detail.set(detail);
        if (!this.issuers().some((item) => item.id === this.issuerId())) this.setIssuer(this.issuers()[0]?.id ?? '');
      });

    this.loadAccounts();

    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const id = Number(params.get('cliente')) || null;
      if (id === this.customerId()) return;
      this.customerId.set(id);
      this.detail.set(null);
      this.detailError.set('');
      this.issuerId.set('');
      this.kind.set('all');
      this.branch.set('');
      this.folio.set('');
      this.last.set(null);
      this.resetPayment();
      if (id) this.loadDetail$.next(id);
    });
  }

  onSearch(value: string): void {
    this.search.set(value);
    this.loadCompanies$.next();
  }

  open(company: ApplicationCompany): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { cliente: company.customer_id }, queryParamsHandling: 'merge' });
  }

  isOpen(company: ApplicationCompany): boolean {
    const customer = this.detail()?.customer;
    return company.customer_id === this.customerId() || (!!customer?.rfc && company.key === `rfc:${customer.rfc}`);
  }

  close(): void {
    void replaceQuery(this.router, this.route, { cliente: null });
  }

  setIssuer(id: string): void {
    this.issuerId.set(id);
    this.picked.set(new Map());
    this.pickAccount();
  }

  /** Al corregir el importe con documentos marcados, se vuelve a repartir entre ellos. */
  onReceived(field: HTMLInputElement): void {
    const amount = roundMoney(Number(field.value));
    this.received.set(field.value.trim() && amount > 0 ? amount : null);
    const rows = this.pickedRows().filter((row) => row.currency === 'MXN' && row.balance > 0.009);
    if (this.received() !== null && rows.length) this.picked.set(this.withPaid(distribute(rows, this.received()!)));
    field.value = this.amountText();
  }

  issuerName(id: string): string {
    return this.fiscalOptions().find((item) => item.id === id)?.razon_social ?? 'otra razón social';
  }

  /** Reparte lo recibido entre lo que se ve, primero lo que vence antes. */
  autoApply(): void {
    if (this.received()) this.picked.set(distribute(this.payableRows(), this.received()!));
  }

  toggle(row: ApplicationRow): void {
    const next = new Map(this.picked());
    if (!next.delete(row.key)) {
      // Si el importe ya está completo, marcar otro documento lo suma al total.
      if (row.balance > 0.009 && this.unapplied() <= 0) this.received.set(null);
      const free = this.received() === null ? row.balance : this.unapplied();
      next.set(row.key, row.currency === 'MXN' ? roundMoney(Math.min(row.balance, free)) : 0);
    }
    this.picked.set(next);
  }

  toggleAll(): void {
    if (this.allPicked()) this.picked.set(new Map());
    else if (this.received()) this.autoApply();
    else this.picked.set(new Map(this.payableRows().map((row) => [row.key, row.balance])));
  }

  setAmount(row: ApplicationRow, field: HTMLInputElement): void {
    const amount = roundMoney(Math.min(Math.max(Number(field.value) || 0, 0), row.balance));
    field.value = amount ? String(amount) : '';
    const next = new Map(this.picked());
    if (amount) next.set(row.key, amount);
    else next.delete(row.key);
    this.picked.set(next);
    if (this.unapplied() < 0) this.received.set(null);
  }

  /** Conserva las remisiones ya pagadas que se marcaron solo para facturar. */
  private withPaid(amounts: Map<string, number>): Map<string, number> {
    for (const [key, amount] of this.picked()) if (!amount && !amounts.has(key)) amounts.set(key, 0);
    return amounts;
  }

  /** Remisiones pagadas o en dólares solo se marcan para facturar. */
  canPick(row: ApplicationRow): boolean {
    return row.currency === 'MXN' && (row.balance > 0.009 || row.kind === 'remission');
  }

  openOrder(row: ApplicationRow): void {
    this.dialog
      .open(SalesOrderDetailDialogComponent, { ...ORDER_DETAIL_DIALOG_OPTIONS, data: { orderId: row.orders[0].sales_order_id } })
      .afterClosed()
      .subscribe(() => this.reload());
  }

  openPdf(row: ApplicationRow): void {
    const [order] = row.orders;
    const source = row.invoice_id
      ? this.accounting.getElectronicInvoicePdfUrl(row.invoice_id)
      : this.remissions.pdfUrl(order.sales_order_id);
    source.subscribe({
      next: (url) => openInvoicePdfViewer(this.dialog, url, row.invoice_id ? row.folio : `Remisión ${row.folio}`),
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir el documento')),
    });
  }

  openComplement(id: string): void {
    this.accounting.getElectronicInvoicePdfUrl(id).subscribe({
      next: (url) => openInvoicePdfViewer(this.dialog, url, 'Complemento de pago'),
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir el complemento')),
    });
  }

  invoiceRemissions(): void {
    const detail = this.detail();
    if (!detail || !this.pickedRemissions().length || this.invoiceBlock()) return;
    const data: RemissionInvoiceData = { customer: detail.customer, rows: this.pickedRemissions() };
    this.dialog
      .open<RemissionInvoiceDialogComponent, RemissionInvoiceData, boolean>(RemissionInvoiceDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: false,
        data,
      })
      .afterClosed()
      .subscribe((done) => {
        if (!done) return;
        this.picked.set(new Map());
        this.reload();
      });
  }

  apply(): void {
    if (this.payBlock() || this.saving()) return;
    const invoices = this.paidRows().filter((row) => row.kind === 'invoice').length;
    const remissions = this.paidRows().length - invoices;
    const covers = [
      invoices && plural(invoices, 'factura', 'facturas'),
      remissions && plural(remissions, 'remisión', 'remisiones'),
    ].filter(Boolean).join(' y ');
    const stamp = this.complements()
      ? ` Se timbra el complemento de ${plural(this.complements(), 'factura PPD', 'facturas PPD')}${this.environment() === 'demo' ? ' en modo Demo, sin validez fiscal' : ''}.`
      : ' No lleva complemento.';
    const data: AlertDialogData = {
      type: 'question',
      title: `¿Aplicar el pago de ${this.money(this.applied())}?`,
      message: `Se abona a ${covers} de ${this.detail()!.customer.name}.${stamp}`,
      text_accept: 'Aplicar pago',
      text_cancel: 'Revisar',
    };
    this.dialog
      .open<AlertDialogComponent, AlertDialogData, boolean>(AlertDialogComponent, { width: '440px', data })
      .afterClosed()
      .subscribe((accepted) => accepted && this.save());
  }

  money(value: number): string {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
  }

  private save(): void {
    const parts = orderAmounts(this.rows(), this.picked());
    const account = this.method() === 'cash' ? '' : this.accountId();
    this.saving.set(true);
    this.error.set('');
    this.api
      .createPayment({
        order_ids: parts.map((part) => part.order.sales_order_id),
        amounts: parts.map((part) => part.amount),
        amount: this.applied(),
        payment_method: this.method(),
        payment_date: this.date(),
        reference_number: this.reference().trim() || undefined,
        bank_account_id: account || undefined,
        expected_pending: roundMoney(parts.reduce((total, part) => total + part.order.balance, 0)),
      })
      .subscribe({
        next: (result) => {
          if (account) localStorage.setItem(ACCOUNT_KEY, account);
          this.saving.set(false);
          this.last.set(result);
          this.resetPayment();
          this.reload();
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(resolveHttpErrorMessage(error, 'No se pudo aplicar el pago'));
        },
      });
  }

  private reload(): void {
    if (this.customerId()) this.loadDetail$.next(this.customerId()!);
    this.loadCompanies$.next();
  }

  /** Las mismas cuentas de Cuentas por cobrar › Configurar. */
  /** Las cuentas nuevas entran en la razón social que cobra; `editId` abre una para moverla a ella. */
  openBankAccounts(editId?: string): void {
    this.dialog
      .open(BankAccountsDialogComponent, {
        data: { fiscalOptions: this.fiscalOptions(), fiscalId: this.issuerId(), editId },
        autoFocus: false,
      })
      .afterClosed()
      .subscribe(() => this.loadAccounts());
  }

  private loadAccounts(): void {
    this.api.bankAccounts().subscribe({
      next: (rows) => {
        this.allAccounts.set(rows);
        if (!this.accounts().some((row) => row.id === this.accountId())) this.pickAccount();
      },
      error: () => this.allAccounts.set([]),
    });
  }

  private resetPayment(): void {
    this.picked.set(new Map());
    this.received.set(null);
    this.reference.set('');
    this.error.set('');
  }

  private pickAccount(): void {
    const last = localStorage.getItem(ACCOUNT_KEY);
    this.accountId.set((this.accounts().find((row) => row.id === last) ?? this.accounts()[0])?.id ?? '');
  }
}
