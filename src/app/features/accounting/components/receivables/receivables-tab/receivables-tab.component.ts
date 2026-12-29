import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, OnInit, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, switchMap, catchError, of, debounceTime } from 'rxjs';
import { StatStripComponent, StatStripItem } from '../../../../../core/components/list-page';
import { LucideAngularModule, UserPlus } from 'lucide-angular';
import { AuthService } from '../../../../../core/services/auth.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../../core/utils/http-error-message.util';
import { InventoryLocationFiscal } from '../../../../inventory/models/inventory-location.model';
import { ACCOUNTING_PERMISSIONS } from '../../../config/permissions.config';
import {
  AgingDetail,
  AgingQuery,
  AgingReport,
  AgingRow,
  CollectionAgent,
  ReceivableSaleType,
  ReceivableStatus,
} from '../../../models/receivables.model';
import { CustomerProfilePromptService } from '../../../services/customer-profile-prompt.service';
import { ReceivablesService } from '../../../services/receivables.service';
import { replaceQuery } from '../../../utils/accounting-view-query.util';
import { AgingSort, filterAging, localDay, sortAging, sumAging } from '../../../utils/receivables.util';
import { BankAccountsDialogComponent } from '../bank-accounts-dialog/bank-accounts-dialog.component';
import { CustomerStatementComponent } from '../customer-statement/customer-statement.component';
import { ReceivedPaymentsComponent } from '../received-payments/received-payments.component';
import { ScheduledStatementsComponent } from '../scheduled-statements/scheduled-statements.component';

type Section = 'aging' | 'payments' | 'statements';
/** Valor de `cobranza` en la dirección. */
const SECTIONS: Record<string, Section> = { pagos: 'payments', envios: 'statements' };

/** Cuentas por cobrar: quién debe, desde cuándo y cuánto está por vencer. El clic abre su estado de cuenta. */
@Component({
  selector: 'app-receivables-tab',
  standalone: true,
  imports: [DatePipe, DecimalPipe, LucideAngularModule, StatStripComponent, CustomerStatementComponent, ReceivedPaymentsComponent, ScheduledStatementsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './receivables-tab.component.html',
  styleUrl: './receivables-tab.component.scss',
})
export class ReceivablesTabComponent implements OnInit {
  readonly fiscalOptions = input<InventoryLocationFiscal[]>([]);

  private readonly api = inject(ReceivablesService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly load$ = new Subject<void>();
  readonly canManage = inject(AuthService).hasPermission(ACCOUNTING_PERMISSIONS.manageReceivables);

  readonly profile = inject(CustomerProfilePromptService);
  readonly UserPlus = UserPlus;
  /** Fila cuyo agente se está cambiando; las demás muestran solo texto. */
  readonly editingAgent = signal<string | null>(null);

  readonly today = localDay();
  readonly section = signal<Section>('aging');
  /** Cliente abierto; `null` muestra la lista. */
  readonly customerId = signal<number | null>(null);

  readonly fiscalId = signal('');
  readonly cutDate = signal(this.today);
  readonly bucketDays = signal(7);
  readonly saleType = signal<ReceivableSaleType>('all');
  readonly agent = signal('');
  readonly search = signal('');
  readonly status = signal<ReceivableStatus>('all');
  readonly currency = signal<'MXN' | 'USD'>('MXN');
  readonly sort = signal<AgingSort>('overdue');
  readonly descending = signal(true);

  readonly report = signal<AgingReport | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly open = signal<ReadonlySet<string>>(new Set());

  readonly agents = computed<CollectionAgent[]>(() => this.report()?.agents ?? []);
  readonly agentNames = computed(() => new Map(this.agents().map((agent) => [agent.id, agent.name])));
  readonly currencies = computed(() => this.report()?.totals.map((total) => total.currency) ?? []);
  private readonly currencyRows = computed(() => (this.report()?.rows ?? []).filter((row) => row.currency === this.currency()));
  readonly rows = computed(() => sortAging(filterAging(this.currencyRows(), this.status()), this.sort(), this.descending()));
  readonly totals = computed(() => sumAging(this.rows()));
  readonly showOverdue = computed(() => this.status() !== 'upcoming');
  readonly showUpcoming = computed(() => this.status() !== 'overdue');

  readonly stats = computed<StatStripItem[]>(() => {
    const rows = this.currencyRows();
    const sum = sumAging(rows);
    const share = sum.total > 0 ? Math.round((sum.overdue / sum.total) * 100) : 0;
    const clients = (status: 'overdue' | 'upcoming') => filterAging(rows, status).length;
    return [
      { key: 'all', label: 'Cartera total', amount: this.money(sum.total), meta: `${rows.length} clientes · ${sum.documents} ventas` },
      {
        key: 'overdue',
        label: 'Vencido',
        amount: this.money(sum.overdue),
        meta: `${clients('overdue')} clientes · ${share}%${sum.max_days_overdue ? ` · hasta ${sum.max_days_overdue} días` : ''}`,
        tone: sum.overdue > 0 ? 'late' : 'default',
      },
      { key: 'upcoming', label: 'Por vencer', amount: this.money(sum.upcoming), meta: `${clients('upcoming')} clientes`, tone: 'good' },
    ];
  });

  constructor() {
    this.load$
      .pipe(
        debounceTime(120),
        switchMap(() => {
          this.loading.set(true);
          this.error.set('');
          return this.api.aging(this.query()).pipe(
            catchError((error) => {
              this.error.set(resolveHttpErrorMessage(error, 'No se pudieron cargar las cuentas por cobrar'));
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
        if (report.totals.length && !report.totals.some((total) => total.currency === this.currency())) {
          this.currency.set(report.totals[0].currency);
        }
      });
    effect(() => {
      this.query();
      untracked(() => this.load$.next());
    });
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = Number(params.get('cliente'));
      this.customerId.set(Number.isInteger(id) && id > 0 ? id : null);
      this.section.set(SECTIONS[params.get('cobranza') ?? ''] ?? 'aging');
    });
  }

  private query(): AgingQuery {
    return {
      fiscal_configuration_id: this.fiscalId() || undefined,
      cut_date: this.cutDate(),
      bucket_days: this.bucketDays(),
      sale_type: this.saleType(),
      agent: this.agent() || undefined,
      search: this.search().trim() || undefined,
    };
  }

  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  onSearch(value: string): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.search.set(value), 300);
  }

  /** Atajos de fecha de corte. */
  readonly cuts = [
    { label: 'Hoy', day: this.today },
    { label: 'Ayer', day: localDay(-1) },
    { label: 'Cierre del mes pasado', day: localDay(-new Date().getDate()) },
  ];

  reload(): void {
    this.load$.next();
  }

  setCut(day: string): void {
    if (day) this.cutDate.set(day);
  }

  setSort(sort: AgingSort): void {
    if (this.sort() === sort) this.descending.update((value) => !value);
    else {
      this.sort.set(sort);
      this.descending.set(sort !== 'name');
    }
  }

  sortMark(sort: AgingSort): string {
    if (this.sort() !== sort) return '';
    return this.descending() ? ' ↓' : ' ↑';
  }

  showSection(section: Section): void {
    const cobranza = Object.keys(SECTIONS).find((key) => SECTIONS[key] === section) ?? null;
    void replaceQuery(this.router, this.route, { cobranza, cliente: null });
  }

  openCustomer(id: number): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { cliente: id, cobranza: null }, queryParamsHandling: 'merge' });
  }

  closeCustomer(): void {
    void replaceQuery(this.router, this.route, { cliente: null });
    this.reload();
  }

  toggle(row: AgingRow, event: Event): void {
    event.stopPropagation();
    this.open.update((current) => {
      const next = new Set(current);
      if (!next.delete(row.key)) next.add(row.key);
      return next;
    });
  }

  agentValue(row: AgingRow): string {
    return row.agent_ids.length === 1 ? row.agent_ids[0] ?? '' : 'mixed';
  }

  agentLabel(row: AgingRow): string {
    const names = row.agent_ids.map((id) => (id ? this.agentNames().get(id) : null)).filter(Boolean);
    return names.join(', ') || 'Sin agente';
  }

  editAgent(row: AgingRow, cell: HTMLElement): void {
    this.editingAgent.set(row.key);
    // El selector aparece en el siguiente pintado; se abre sin pedir otro clic.
    setTimeout(() => {
      const select = cell.querySelector('select');
      select?.focus();
      try {
        select?.showPicker();
      } catch {
        // Navegadores sin showPicker: queda enfocado.
      }
    });
  }

  assign(row: AgingRow, userId: string): void {
    this.editingAgent.set(null);
    if (userId === 'mixed') return;
    this.busy.set(true);
    this.api.assignAgent(row.customer_ids, userId || null).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success(userId ? `${row.name}: agente ${this.agentNames().get(userId)}` : `${row.name}: sin agente`);
        this.reload();
      },
      error: (error) => this.fail(error, 'No se pudo cambiar el agente'),
    });
  }

  downloadAging(detail: AgingDetail, menu: HTMLDetailsElement): void {
    menu.open = false;
    this.run(this.api.downloadAging({ ...this.query(), status: this.status(), detail }), 'No se pudo descargar el Excel');
  }

  downloadStatements(menu: HTMLDetailsElement): void {
    menu.open = false;
    this.run(
      this.api.downloadStatement(
        { fiscal_configuration_id: this.fiscalId() || undefined, date_to: this.cutDate(), only_pending: true },
        'excel',
      ),
      'No se pudo descargar el Excel',
    );
  }

  downloadAgents(menu: HTMLDetailsElement): void {
    menu.open = false;
    this.run(this.api.downloadAgents(), 'No se pudo descargar la lista');
  }

  importAgents(field: HTMLInputElement, menu: HTMLDetailsElement): void {
    const file = field.files?.[0];
    field.value = '';
    menu.open = false;
    if (!file) return;
    this.busy.set(true);
    this.api.importAgents(file).subscribe({
      next: (result) => {
        this.busy.set(false);
        const summary = `${result.updated} clientes actualizados.`;
        if (result.errors.length) {
          const more = result.errors.length > 3 ? ` Y ${result.errors.length - 3} más.` : '';
          this.toast.warning(`${summary} ${result.errors.slice(0, 3).join(' ')}${more}`, { duration: 15000 });
        } else this.toast.success(summary);
        this.reload();
      },
      error: (error) => this.fail(error, 'No se pudo subir la lista'),
    });
  }

  openBankAccounts(menu: HTMLDetailsElement): void {
    menu.open = false;
    this.dialog.open(BankAccountsDialogComponent, { data: { fiscalOptions: this.fiscalOptions() }, autoFocus: false });
  }

  money(value: number): string {
    const text = value.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `$${text}${this.currency() === 'USD' ? ' USD' : ''}`;
  }

  private run(action: ReturnType<ReceivablesService['downloadAgents']>, message: string): void {
    this.busy.set(true);
    action.subscribe({ next: () => this.busy.set(false), error: (error) => this.fail(error, message) });
  }

  private fail(error: unknown, message: string): void {
    this.busy.set(false);
    this.toast.error(resolveHttpErrorMessage(error, message));
  }
}
