import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { catchError, of, Subject, switchMap } from 'rxjs';
import { StatStripComponent, StatStripItem } from '../../../../../core/components/list-page';
import { ReportPeriod, ReportPeriodSelectorComponent } from '../../../../../core/components/report-period-selector/report-period-selector.component';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../../core/config/order-detail-dialog.config';
import { AuthService } from '../../../../../core/services/auth.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../../core/utils/http-error-message.util';
import { SalesOrderDetailDialogComponent } from '../../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { ACCOUNTING_PERMISSIONS } from '../../../config/permissions.config';
import { CollectionAgent, StatementQuery, StatementReport, StatementRow, StatementSection } from '../../../models/receivables.model';
import { CustomerProfilePromptService } from '../../../services/customer-profile-prompt.service';
import { ReceivablesService } from '../../../services/receivables.service';
import { roundMoney, statementConcept } from '../../../utils/receivables.util';
import { CustomerScheduleComponent } from '../../customer-schedule/customer-schedule.component';
import { ReceivablePaymentDialogComponent } from '../receivable-payment-dialog/receivable-payment-dialog.component';

/** Estado de cuenta de una razón social (todas sus sucursales) o de una sola. Aquí se eligen las ventas a cobrar. */
@Component({
  selector: 'app-customer-statement',
  standalone: true,
  imports: [DatePipe, DecimalPipe, CustomerScheduleComponent, StatStripComponent, ReportPeriodSelectorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './customer-statement.component.html',
  styleUrl: './customer-statement.component.scss',
})
export class CustomerStatementComponent {
  readonly customerId = input.required<number>();
  readonly fiscalConfigurationId = input('');
  readonly agents = input<CollectionAgent[]>([]);
  readonly closed = output<void>();

  private readonly api = inject(ReceivablesService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly load$ = new Subject<void>();
  readonly canManage = inject(AuthService).hasPermission(ACCOUNTING_PERMISSIONS.manageReceivables);
  readonly profile = inject(CustomerProfilePromptService);
  readonly concept = statementConcept;

  readonly onlyPending = signal(true);
  readonly period = signal<ReportPeriod | null>(null);
  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  /** Sucursal a la vista; vacío son todas. */
  readonly branchId = signal<number | null>(null);

  readonly report = signal<StatementReport | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly selected = signal<ReadonlySet<string>>(new Set());

  readonly branches = computed(() => {
    const seen = new Map<number, string>();
    for (const section of this.report()?.sections ?? []) seen.set(section.customer_id, section.code);
    return [...seen].map(([id, code]) => ({ id, code }));
  });
  readonly sections = computed(() =>
    (this.report()?.sections ?? []).filter((section) => !this.branchId() || section.customer_id === this.branchId()),
  );
  readonly payable = computed(() => this.sections().flatMap((section) => section.rows.filter((row) => this.isPayable(row, section))));
  readonly picked = computed(() => this.payable().filter((row) => this.selected().has(row.sales_order_id)));
  readonly pickedTotal = computed(() => roundMoney(this.picked().reduce((total, row) => total + (row.balance ?? 0), 0)));
  readonly overdueRows = computed(() => this.payable().filter((row) => (row.days_overdue ?? 0) > 0));

  readonly stats = computed<StatStripItem[]>(() => {
    const currencies = [...new Set(this.sections().map((section) => section.currency))];
    return (currencies.length ? currencies : (['MXN'] as const)).flatMap((currency) => {
      const sections = this.sections().filter((section) => section.currency === currency);
      const add = (key: 'opening' | 'charges' | 'payments' | 'closing' | 'overdue') =>
        roundMoney(sections.reduce((total, section) => total + section[key], 0));
      const suffix = currency === 'USD' ? ' USD' : '';
      const money = (value: number) => `$${value.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${suffix}`;
      const overdue = add('overdue');
      const opening = add('opening');
      return [
        ...(opening ? [{ key: `opening${currency}`, label: 'Saldo inicial', amount: money(opening), clickable: false }] : []),
        { key: `charges${currency}`, label: 'Cargos', amount: money(add('charges')), clickable: false },
        { key: `payments${currency}`, label: 'Abonos', amount: money(add('payments')), clickable: false },
        { key: `closing${currency}`, label: 'Saldo', amount: money(add('closing')), clickable: false },
        { key: `overdue${currency}`, label: 'Vencido', amount: money(overdue), tone: overdue > 0 ? 'late' : 'default', clickable: false },
      ] satisfies StatStripItem[];
    });
  });

  constructor() {
    this.load$
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          this.error.set('');
          return this.api.statement(this.query(false)).pipe(
            catchError((error) => {
              this.error.set(resolveHttpErrorMessage(error, 'No se pudo cargar el estado de cuenta'));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((report) => {
        this.loading.set(false);
        if (!report) return;
        this.report.set(report);
        this.selected.set(new Set());
        if (this.branchId() && !report.sections.some((section) => section.customer_id === this.branchId())) this.branchId.set(null);
      });
    effect(() => {
      this.query(false);
      untracked(() => this.load$.next());
    });
  }

  /** Para descargar respeta la sucursal elegida; en pantalla se filtra sin volver a consultar. */
  private query(forFile: boolean): StatementQuery {
    const branch = forFile ? this.branchId() : null;
    return {
      customer_id: branch ?? this.customerId(),
      scope: branch ? 'branch' : 'company',
      fiscal_configuration_id: this.fiscalConfigurationId() || undefined,
      date_from: this.dateFrom() || undefined,
      date_to: this.dateTo() || undefined,
      only_pending: this.onlyPending(),
    };
  }

  isPayable(row: StatementRow, section: StatementSection): boolean {
    return row.kind === 'charge' && (row.balance ?? 0) > 0.009 && section.currency === 'MXN';
  }

  allPicked(section: StatementSection): boolean {
    const rows = section.rows.filter((row) => this.isPayable(row, section));
    return rows.length > 0 && rows.every((row) => this.selected().has(row.sales_order_id));
  }

  hasPayable(section: StatementSection): boolean {
    return section.rows.some((row) => this.isPayable(row, section));
  }

  toggle(row: StatementRow): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (!next.delete(row.sales_order_id)) next.add(row.sales_order_id);
      return next;
    });
  }

  toggleSection(section: StatementSection): void {
    const ids = section.rows.filter((row) => this.isPayable(row, section)).map((row) => row.sales_order_id);
    const remove = this.allPicked(section);
    this.selected.update((current) => {
      const next = new Set(current);
      for (const id of ids) remove ? next.delete(id) : next.add(id);
      return next;
    });
  }

  pick(rows: StatementRow[]): void {
    this.selected.set(new Set(rows.map((row) => row.sales_order_id)));
  }

  setYear(): void {
    const year = new Date().getFullYear();
    this.period.set('year');
    this.dateFrom.set(`${year}-01-01`);
    this.dateTo.set('');
  }

  onPeriod(period: ReportPeriod): void {
    if (period === 'year') this.setYear();
    else this.period.set(period);
  }

  onRange(range: { dateFrom: string; dateTo: string }): void {
    this.period.set('range');
    this.dateFrom.set(range.dateFrom);
    this.dateTo.set(range.dateTo);
  }

  clearPeriod(): void {
    this.period.set(null);
    this.dateFrom.set('');
    this.dateTo.set('');
  }

  openOrder(row: StatementRow): void {
    this.dialog.open(SalesOrderDetailDialogComponent, { ...ORDER_DETAIL_DIALOG_OPTIONS, data: { orderId: row.sales_order_id } });
  }

  assign(userId: string): void {
    const report = this.report();
    if (!report) return;
    this.busy.set(true);
    this.api.assignAgent(report.customer_ids, userId || null).subscribe({
      next: () => {
        this.busy.set(false);
        this.report.set({ ...report, customer: { ...report.customer, agent_id: userId || null } });
        this.toast.success('Agente de cobranza actualizado');
      },
      error: (error) => this.fail(error, 'No se pudo cambiar el agente'),
    });
  }

  download(format: 'excel' | 'pdf'): void {
    this.busy.set(true);
    this.api.downloadStatement(this.query(true), format).subscribe({
      next: () => this.busy.set(false),
      error: (error) => this.fail(error, 'No se pudo descargar el estado de cuenta'),
    });
  }

  registerPayment(): void {
    const rows = this.picked();
    if (!rows.length) return;
    if (new Set(rows.map((row) => row.fiscal_configuration_id)).size > 1) {
      this.toast.warning('Elegiste ventas de distintas razones sociales de tu empresa. Regístralas por separado.');
      return;
    }
    this.dialog
      .open(ReceivablePaymentDialogComponent, { data: { customer: this.report()!.customer.company, rows }, autoFocus: false })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) this.load$.next();
      });
  }

  reload(): void {
    this.load$.next();
  }

  private fail(error: unknown, message: string): void {
    this.busy.set(false);
    this.toast.error(resolveHttpErrorMessage(error, message));
  }
}
