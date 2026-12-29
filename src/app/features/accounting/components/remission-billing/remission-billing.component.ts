import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, debounceTime, forkJoin, of, Subject, switchMap } from 'rxjs';
import { ArrowLeft, FileText, LoaderCircle, LucideAngularModule } from 'lucide-angular';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { PdfOpening } from '../../../../core/utils/pdf-opening.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { InventoryLocationFiscal } from '../../../inventory/models/inventory-location.model';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { ELECTRONIC_INVOICING_PERMISSIONS } from '../../../sales-orders/config/electronic-invoicing-permissions.config';
import { ScheduledCustomer } from '../../models/customer-schedule.model';
import { ApplicationCompany, ApplicationDetail, ApplicationRow } from '../../models/payment-application.model';
import { CustomerProfilePromptService } from '../../services/customer-profile-prompt.service';
import { CustomerScheduleService } from '../../services/customer-schedule.service';
import { ReceivablesService } from '../../services/receivables.service';
import { RemissionService } from '../../services/remission.service';
import { replaceQuery } from '../../utils/accounting-view-query.util';
import { scheduleLabel } from '../../utils/customer-schedule.util';
import { buildApplicationRows } from '../../utils/payment-application.util';
import { mergeRemissionCompanies, RemissionCompany } from '../../utils/remission-companies.util';
import { roundMoney } from '../../utils/receivables.util';
import { CustomerScheduleComponent } from '../customer-schedule/customer-schedule.component';
import { openInvoicePdfViewer } from '../invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { RemissionInvoiceData, RemissionInvoiceDialogComponent } from '../remission-invoice-dialog/remission-invoice-dialog.component';

type View = 'all' | 'due' | 'scheduled';
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * Remisiones por facturar de todos los clientes. A la izquierda, a quién le toca según su programación;
 * a la derecha, sus remisiones para juntarlas en una factura. Nada se factura solo.
 */
@Component({
  selector: 'app-remission-billing',
  standalone: true,
  imports: [DatePipe, DecimalPipe, LucideAngularModule, CustomerScheduleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './remission-billing.component.html',
  styleUrls: ['../payment-application/payment-application.component.scss', './remission-billing.component.scss'],
})
export class RemissionBillingComponent {
  readonly opening = new PdfOpening();
  readonly fiscalOptions = input<InventoryLocationFiscal[]>([]);

  private readonly api = inject(ReceivablesService);
  private readonly schedules = inject(CustomerScheduleService);
  private readonly remissions = inject(RemissionService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly profile = inject(CustomerProfilePromptService);
  readonly canStamp = inject(AuthService).hasPermission(ELECTRONIC_INVOICING_PERMISSIONS.stamp);
  readonly BackIcon = ArrowLeft;
  readonly PdfIcon = FileText;
  readonly WaitIcon = LoaderCircle;
  readonly plural = plural;
  readonly label = scheduleLabel;

  // --- Clientes ---
  private readonly loadCompanies$ = new Subject<void>();
  readonly search = signal('');
  readonly view = signal<View>('all');
  private readonly loaded = signal<{ companies: ApplicationCompany[]; schedules: ScheduledCustomer[] } | null>(null);
  readonly companiesError = signal('');
  readonly companies = computed(() => {
    const loaded = this.loaded();
    return loaded && mergeRemissionCompanies(loaded.companies, loaded.schedules, this.search());
  });
  readonly views = computed(() => {
    const rows = this.companies() ?? [];
    return [
      { id: 'all' as const, label: 'Todos' },
      { id: 'due' as const, label: `Toca facturar${rows.some((row) => row.schedule?.due) ? ` (${rows.filter((row) => row.schedule?.due).length})` : ''}` },
      { id: 'scheduled' as const, label: 'Programados' },
    ];
  });
  readonly visibleCompanies = computed(() =>
    (this.companies() ?? []).filter((row) => (this.view() === 'all' ? row.remissions > 0 || row.schedule?.due : this.view() === 'due' ? row.schedule?.due : !!row.schedule)),
  );
  readonly companiesTotal = computed(() => roundMoney(this.visibleCompanies().reduce((total, row) => total + row.pending, 0)));

  // --- Remisiones del cliente ---
  private readonly loadDetail$ = new Subject<number>();
  readonly customerId = signal<number | null>(null);
  readonly detail = signal<ApplicationDetail | null>(null);
  readonly loadingDetail = signal(false);
  readonly detailError = signal('');
  readonly branch = signal('');
  readonly folio = signal('');
  /** Razón social que factura: una factura no mezcla dos. */
  readonly issuerId = signal('');
  readonly picked = signal<ReadonlySet<string>>(new Set());
  /** Cambia al facturar para que la programación se vuelva a leer. */
  readonly version = signal(0);

  readonly issuers = computed(() => {
    const ids = [...new Set((this.detail()?.documents ?? []).map((document) => document.fiscal_configuration_id))];
    return ids.map((id) => ({ id, name: this.fiscalOptions().find((item) => item.id === id)?.razon_social ?? 'Otra razón social' }));
  });
  readonly rows = computed(() =>
    buildApplicationRows((this.detail()?.documents ?? []).filter((document) => document.fiscal_configuration_id === this.issuerId())).sort(
      (a, b) => a.date.localeCompare(b.date) || a.folio.localeCompare(b.folio, 'es', { numeric: true }),
    ),
  );
  readonly branches = computed(() => [...new Set(this.rows().flatMap((row) => row.branches))].sort((a, b) => a.localeCompare(b, 'es')));
  readonly visibleRows = computed(() => {
    const term = this.folio().trim().toLowerCase();
    return this.rows().filter(
      (row) =>
        (!this.branch() || row.branches.includes(this.branch())) &&
        (!term || row.folio.toLowerCase().includes(term) || row.orders[0].folio.toLowerCase().includes(term)),
    );
  });
  readonly billableRows = computed(() => this.visibleRows().filter((row) => this.canPick(row)));
  readonly pending = computed(() => roundMoney(this.rows().filter((row) => row.currency === 'MXN').reduce((total, row) => total + row.total, 0)));
  readonly pickedRows = computed(() => this.rows().filter((row) => this.picked().has(row.key)));
  readonly pickedTotal = computed(() => roundMoney(this.pickedRows().reduce((total, row) => total + row.total, 0)));
  readonly allPicked = computed(() => this.billableRows().length > 0 && this.billableRows().every((row) => this.picked().has(row.key)));
  readonly block = computed(() => {
    if (!this.canStamp) return 'No tienes permiso para facturar.';
    if (!this.pickedRows().length) return 'Marca las remisiones que van en la factura.';
    return this.pickedRows().length > 100 ? 'Se facturan hasta 100 remisiones juntas.' : '';
  });

  constructor() {
    this.loadCompanies$
      .pipe(
        debounceTime(100),
        switchMap(() => {
          this.companiesError.set('');
          return forkJoin({ companies: this.api.applicationCompanies('', 'remission'), schedules: this.schedules.list('invoicing') }).pipe(
            catchError((error) => {
              this.companiesError.set(resolveHttpErrorMessage(error, 'No se pudieron cargar las remisiones'));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((loaded) => loaded && this.loaded.set(loaded));
    this.loadCompanies$.next();

    this.loadDetail$
      .pipe(
        switchMap((id) => {
          this.loadingDetail.set(true);
          this.detailError.set('');
          return this.api.applicationDetail(id, 'remission').pipe(
            catchError((error) => {
              this.detailError.set(resolveHttpErrorMessage(error, 'No se pudieron cargar sus remisiones'));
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

    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const id = Number(params.get('cliente')) || null;
      if (id === this.customerId()) return;
      this.customerId.set(id);
      this.detail.set(null);
      this.detailError.set('');
      this.branch.set('');
      this.folio.set('');
      this.setIssuer('');
      if (id) this.loadDetail$.next(id);
    });
  }

  open(company: RemissionCompany): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { cliente: company.customer_id }, queryParamsHandling: 'merge' });
  }

  isOpen(company: RemissionCompany): boolean {
    const rfc = this.detail()?.customer.rfc;
    return company.customer_id === this.customerId() || (!!rfc && company.key === `rfc:${rfc}`);
  }

  close(): void {
    void replaceQuery(this.router, this.route, { cliente: null });
  }

  setIssuer(id: string): void {
    this.issuerId.set(id);
    this.picked.set(new Set());
  }

  canPick(row: ApplicationRow): boolean {
    return row.currency === 'MXN' && !row.orders[0].to_weigh;
  }

  toggle(row: ApplicationRow): void {
    const next = new Set(this.picked());
    if (!next.delete(row.key)) next.add(row.key);
    this.picked.set(next);
  }

  toggleAll(): void {
    this.picked.set(new Set(this.allPicked() ? [] : this.billableRows().map((row) => row.key)));
  }

  /** La orden se abre para corregirla antes de facturar. */
  openOrder(row: ApplicationRow): void {
    this.dialog
      .open(SalesOrderDetailDialogComponent, { ...ORDER_DETAIL_DIALOG_OPTIONS, data: { orderId: row.orders[0].sales_order_id } })
      .afterClosed()
      .subscribe(() => this.reload());
  }

  openPdf(row: ApplicationRow): void {
    this.opening.run(row.key, this.remissions.pdfUrl(row.orders[0].sales_order_id)).subscribe({
      next: (url) => openInvoicePdfViewer(this.dialog, url, `Remisión ${row.folio}`),
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo abrir la remisión')),
    });
  }

  invoice(): void {
    const detail = this.detail();
    if (!detail || this.block()) return;
    this.dialog
      .open<RemissionInvoiceDialogComponent, RemissionInvoiceData, boolean>(RemissionInvoiceDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { customer: detail.customer, rows: this.pickedRows() },
      })
      .afterClosed()
      .subscribe((done) => {
        if (!done) return;
        this.picked.set(new Set());
        this.version.update((value) => value + 1);
        this.reload();
      });
  }

  /** No hubo nada que facturar o se hizo por fuera: pasa a su siguiente fecha. */
  skip(): void {
    this.schedules.done(this.customerId()!, 'invoicing').subscribe({
      next: () => {
        this.version.update((value) => value + 1);
        this.loadCompanies$.next();
        this.toast.success('Pasó a su siguiente fecha.');
      },
      error: (error) => this.toast.error(resolveHttpErrorMessage(error, 'No se pudo cambiar la fecha')),
    });
  }

  readonly openIsDue = computed(() => (this.companies() ?? []).some((row) => row.schedule?.due && this.isOpen(row)));

  reload(): void {
    if (this.customerId()) this.loadDetail$.next(this.customerId()!);
    this.loadCompanies$.next();
  }
}
