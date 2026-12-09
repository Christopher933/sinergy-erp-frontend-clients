import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LucideAngularModule, ChevronLeft, ChevronRight } from 'lucide-angular';
import { ContractService } from '../../services/contract.service';
import { CustomerGroupDropdownComponent } from '../../../customers/components/customer-group-dropdown/customer-group-dropdown.component';
import { PolluxErrorStateComponent } from '../../../../core/components/pollux-error-state/pollux-error-state.component';
import {
  HoaMonthlyReceived,
  MonthlyIncomeAnalysis,
  MonthlyIncomeContractRow,
  MonthlyIncomeCurrencySummary,
  emptyCurrencySummary,
  emptyHoaReceived,
} from '../../models/monthly-income.model';
import { BUSINESS_TIME_ZONE } from '../../../../core/utils/api-datetime.util';
import { formatPolluxAmount, formatPolluxMoney } from '../../../../core/utils/pollux-money.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';

type ListFilter = 'all' | 'paid' | 'open' | 'unpaid' | 'partial' | 'prior';

/** Qué cobra la página: mensualidades del contrato o cuotas de mantenimiento (HOA). */
export type ContractMetricsKind = 'installments' | 'hoa';

interface MetricsCopy {
  /** Singular y plural de lo que se cobra cada mes. */
  quota: string;
  quotas: string;
  intro: string;
  withQuota: string;
  emptyMonth: string;
  emptyList: string;
  priorTooltip: string;
  foot: string;
  loadError: string;
  hints: Record<'all' | 'paid' | 'open' | 'prior', string>;
}

const METRICS_COPY: Record<ContractMetricsKind, MetricsCopy> = {
  installments: {
    quota: 'mensualidad',
    quotas: 'mensualidades',
    intro: 'Lo que el mes debería dejar por mensualidad, y lo que sigue debiendo de antes.',
    withQuota: 'contratos con mensualidad',
    emptyMonth: 'Este mes no hay mensualidades con vencimiento.',
    emptyList: 'No hay mensualidades con este filtro.',
    priorTooltip: 'Mensualidades de meses anteriores que este contrato aún no cubre.',
    foot: 'Solo mensualidades del contrato. El enganche y el mantenimiento no entran en estos números.',
    loadError: 'No se pudieron cargar las métricas.',
    hints: {
      all: 'Contratos que tienen una mensualidad con vencimiento en el mes seleccionado.',
      paid: 'Ya cubrieron la mensualidad de este mes. Pueden seguir debiendo cuotas de meses anteriores.',
      open: 'No han cubierto toda la mensualidad de este mes: los que no han pagado y los que pagaron solo una parte.',
      prior: 'Tienen mensualidades de meses anteriores todavía abiertas. Esas no se suman a lo que deberías recibir este mes.',
    },
  },
  hoa: {
    quota: 'cuota HOA',
    quotas: 'cuotas HOA',
    intro: 'Lo que el mes debería dejar por cuotas de mantenimiento (HOA), lo que entró y lo que sigue debiendo de antes.',
    withQuota: 'contratos con cuota HOA',
    emptyMonth: 'Este mes no hay cuotas HOA con vencimiento.',
    emptyList: 'No hay cuotas HOA con este filtro.',
    priorTooltip: 'Cuotas HOA de meses anteriores que este contrato aún no cubre.',
    foot: 'Solo cuotas de mantenimiento (HOA). Las mensualidades y el enganche están en Métricas.',
    loadError: 'No se pudieron cargar las cuotas HOA.',
    hints: {
      all: 'Contratos que tienen una cuota HOA con vencimiento en el mes seleccionado.',
      paid: 'Ya cubrieron la cuota HOA de este mes. Pueden seguir debiendo cuotas de meses anteriores.',
      open: 'No han cubierto toda la cuota HOA de este mes: los que no han pagado y los que pagaron solo una parte.',
      prior: 'Tienen cuotas HOA de meses anteriores todavía abiertas. Esas no se suman a lo que deberías recibir este mes.',
    },
  },
};

@Component({
  selector: 'app-contract-metrics-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    FormsModule,
    LucideAngularModule,
    MatTooltipModule,
    CustomerGroupDropdownComponent,
    PolluxErrorStateComponent,
  ],
  templateUrl: './contract-metrics-page.component.html',
  styleUrl: './contract-metrics-page.component.scss',
})
export class ContractMetricsPageComponent implements OnInit, OnDestroy {
  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;
  readonly kind: ContractMetricsKind;
  readonly copy: MetricsCopy;
  readonly filterHints: MetricsCopy['hints'];

  readonly year = signal(this.businessMonth().year);
  readonly month = signal(this.businessMonth().month);
  readonly groupId = signal<string | null>(null);
  readonly currency = signal('USD');
  readonly listFilter = signal<ListFilter>('all');
  readonly search = signal('');
  readonly showUnscheduled = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly analysis = signal<MonthlyIncomeAnalysis | null>(null);

  readonly summary = computed<MonthlyIncomeCurrencySummary>(() => {
    const found = this.analysis()?.currencies.find((row) => row.currency === this.currency());
    return found ?? emptyCurrencySummary(this.currency());
  });

  /** Solo HOA: lo que entró en el mes por fecha de pago, en la moneda elegida. */
  readonly received = computed<HoaMonthlyReceived>(() => {
    const found = this.analysis()?.received?.find((row) => row.currency === this.currency());
    return found ?? emptyHoaReceived(this.currency());
  });

  readonly currencyOptions = computed(() => {
    const codes = this.analysis()?.currencies.map((row) => row.currency) ?? [];
    return codes.length > 0 ? codes : [this.currency()];
  });

  readonly rows = computed(() => {
    const query = this.search().trim().toLowerCase();
    const filter = this.listFilter();
    return (this.analysis()?.contracts ?? []).filter((row) => {
      if (row.currency !== this.currency()) return false;
      if (filter === 'all' && row.month_expected <= 0) return false;
      if (filter === 'paid' && row.month_status !== 'paid') return false;
      if (filter === 'open' && row.month_pending <= 0) return false;
      if (filter === 'unpaid' && row.month_status !== 'unpaid') return false;
      if (filter === 'partial' && row.month_status !== 'partial') return false;
      if (filter === 'prior' && row.prior_amount <= 0) return false;
      if (!query) return true;
      return `${row.contract_number} ${row.customer_name} ${row.property_name ?? ''}`
        .toLowerCase()
        .includes(query);
    });
  });

  // Todos los contratos del filtro: la tabla tiene su propio scroll y los totales fijos abajo.
  readonly visibleRows = computed(() => this.rows());

  readonly tableTotals = computed(() => {
    return this.rows().reduce(
      (totals, row) => {
        totals.expected += Number(row.month_expected) || 0;
        totals.paid += Number(row.month_paid) || 0;
        totals.pending += Number(row.month_pending) || 0;
        totals.priorInstallments += Number(row.prior_installments) || 0;
        totals.priorAmount += Number(row.prior_amount) || 0;
        return totals;
      },
      { expected: 0, paid: 0, pending: 0, priorInstallments: 0, priorAmount: 0 },
    );
  });

  readonly unscheduled = computed(() =>
    (this.analysis()?.unscheduled?.contracts ?? []).filter((row) => row.currency === this.currency()),
  );

  readonly monthRelation = computed<'current' | 'past' | 'future'>(() => {
    const now = this.businessMonth();
    const cursor = this.year() * 12 + this.month();
    const today = now.year * 12 + now.month;
    if (cursor === today) return 'current';
    return cursor < today ? 'past' : 'future';
  });

  readonly paceLine = computed(() => {
    const summary = this.summary();
    if (this.monthRelation() === 'future') {
      return 'Mes por venir. Es lo programado; todavía no vence.';
    }
    if (this.monthRelation() === 'past') {
      return 'Mes ya vencido. Arriba está lo que debió entrar y lo que de ese mes sigue abierto.';
    }
    if (summary.expected <= 0) return this.copy.emptyMonth;
    const day = this.businessDay();
    const days = new Date(this.year(), this.month(), 0).getDate();
    return `Día ${day} de ${days}. Va cobrado el ${summary.collection_pct.toFixed(0)}% de lo que entra este mes.`;
  });

  readonly quotaHint = computed(() => {
    const month = this.analysis()?.month_label ?? 'el mes';
    const summary = this.summary();
    const installments = summary.prior_installments;
    const contracts = summary.prior_contracts;
    const { quota, quotas } = this.copy;
    return `Una cuota es una ${quota} que ya venció. ${installments} ${installments === 1 ? `cuota es una ${quota}` : `cuotas son ${quotas}`} de meses anteriores a ${month} que siguen sin cubrirse, en ${contracts} ${contracts === 1 ? 'contrato' : 'contratos'}. No entran en lo que deberías recibir este mes.`;
  });

  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly contracts: ContractService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {
    this.kind = this.route.snapshot.data['metricsKind'] === 'hoa' ? 'hoa' : 'installments';
    this.copy = METRICS_COPY[this.kind];
    this.filterHints = this.copy.hints;
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      const now = this.businessMonth();
      if (!params.get('year') || !params.get('month')) {
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { year: now.year, month: now.month },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
        return;
      }
      const year = this.readInt(params.get('year'), now.year);
      const month = this.readInt(params.get('month'), now.month);
      this.year.set(year);
      this.month.set(month >= 1 && month <= 12 ? month : now.month);
      this.groupId.set(params.get('group_id'));
      this.reload();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  shiftMonth(delta: number): void {
    const next = new Date(this.year(), this.month() - 1 + delta, 1);
    this.go(next.getFullYear(), next.getMonth() + 1);
  }

  goToCurrentMonth(): void {
    const now = this.businessMonth();
    this.go(now.year, now.month);
  }

  onGroupSelect(event: { groupId: string | null }): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { group_id: event.groupId },
      queryParamsHandling: 'merge',
    });
  }

  selectCurrency(code: string): void {
    this.currency.set(code);
  }

  setListFilter(filter: ListFilter): void {
    this.listFilter.set(filter);
  }

  onSearch(value: string): void {
    this.search.set(value);
  }

  focusList(filter: ListFilter): void {
    this.listFilter.set(filter);
    this.search.set('');
    queueMicrotask(() => {
      document.getElementById('metrics-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  openContract(row: MonthlyIncomeContractRow): void {
    void this.router.navigate(['/contracts/detail', row.contract_id]);
  }

  money(amount: number, currency = this.currency()): string {
    return formatPolluxMoney(amount, currency);
  }

  amount(value: number): string {
    return formatPolluxAmount(value);
  }

  statusLabel(status: MonthlyIncomeContractRow['month_status']): string {
    if (status === 'paid') return 'Al corriente';
    if (status === 'partial') return 'Parcial';
    if (status === 'unpaid') return 'Sin pago';
    return 'Solo atraso';
  }

  formatDay(value: string | null): string {
    if (!value) return '';
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    if (!year || !month || !day) return value;
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${names[month - 1]} ${day} ${String(year).slice(2)}`;
  }

  reload(): void {
    this.load();
  }

  private go(year: number, month: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { year, month },
      queryParamsHandling: 'merge',
    });
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(null);
    const request =
      this.kind === 'hoa'
        ? this.contracts.getHoaMonthly(this.year(), this.month(), this.groupId())
        : this.contracts.getMonthlyIncome(this.year(), this.month(), this.groupId());
    request.subscribe({
      next: (income) => {
        this.analysis.set(income);
        const codes = income.currencies.map((row) => row.currency);
        if (codes.length > 0 && !codes.includes(this.currency())) {
          this.currency.set(codes[0]);
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.analysis.set(null);
        this.error.set(resolveHttpErrorMessage(err, this.copy.loadError));
      },
    });
  }

  private businessMonth(): { year: number; month: number } {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: BUSINESS_TIME_ZONE,
      year: 'numeric',
      month: 'numeric',
    }).formatToParts(new Date());
    return {
      year: Number(parts.find((part) => part.type === 'year')?.value),
      month: Number(parts.find((part) => part.type === 'month')?.value),
    };
  }

  private businessDay(): number {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: BUSINESS_TIME_ZONE,
      day: 'numeric',
    }).formatToParts(new Date());
    return Number(parts.find((part) => part.type === 'day')?.value);
  }

  private readInt(value: string | null, fallback: number): number {
    const parsed = Number(value);
    return Number.isInteger(parsed) ? parsed : fallback;
  }
}
