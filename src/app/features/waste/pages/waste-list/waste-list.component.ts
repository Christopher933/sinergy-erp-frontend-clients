import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { FilterClearButtonComponent } from '../../../../core/components/filter-clear-button/filter-clear-button.component';
import { RemoveTrailingZerosPipe } from '../../../../core/pipes/remove-trailing-zeros.pipe';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { CreateWasteDialogComponent } from '../../components/create-waste-dialog/create-waste-dialog.component';
import { WasteDetailDialogComponent } from '../../components/waste-detail-dialog/waste-detail-dialog.component';
import { WASTE_PERMISSIONS } from '../../config/permissions.config';
import {
  WASTE_REASON_LABELS,
  WASTE_RESOLUTION,
  WASTE_SOURCE_LABELS,
  WasteReason,
  WasteRecord,
  WasteReportResponse,
  WasteResolutionStatus,
  WasteSource,
  WasteStats,
} from '../../models/waste.model';
import { WasteService } from '../../services/waste.service';

type Tab = 'records' | 'report';

const PAGE_SIZE = 50;

function firstDayOfMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
}

function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Mermas: registros con filtros y totales del periodo, y reporte por producto y mes. */
@Component({
  selector: 'app-waste-list',
  standalone: true,
  imports: [
    DatePipe,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
    FilterClearButtonComponent,
    RemoveTrailingZerosPipe,
    CreateWasteDialogComponent,
    WasteDetailDialogComponent,
  ],
  templateUrl: './waste-list.component.html',
  styleUrl: './waste-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WasteListComponent implements OnInit {
  private readonly api = inject(WasteService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  readonly canCreate = this.auth.hasPermission(WASTE_PERMISSIONS.create);
  readonly canUpdate = this.auth.hasPermission(WASTE_PERMISSIONS.update);

  readonly reasonLabels = WASTE_REASON_LABELS;
  readonly sourceLabels = WASTE_SOURCE_LABELS;
  readonly resolutionLabels = WASTE_RESOLUTION;
  readonly reasonOptions = Object.entries(WASTE_REASON_LABELS) as [WasteReason, string][];
  readonly sourceOptions = Object.entries(WASTE_SOURCE_LABELS) as [WasteSource, string][];
  readonly resolutionOptions = Object.entries(WASTE_RESOLUTION).map(
    ([value, meta]) => [value, meta.label] as [WasteResolutionStatus, string],
  );

  readonly tab = signal<Tab>('records');
  readonly loading = signal(true);
  readonly rows = signal<WasteRecord[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly stats = signal<WasteStats | null>(null);
  readonly report = signal<WasteReportResponse | null>(null);
  readonly reportLoading = signal(false);

  readonly search = signal('');
  readonly from = signal(firstDayOfMonth());
  readonly to = signal(today());
  readonly source = signal<WasteSource | ''>('');
  readonly reason = signal<WasteReason | ''>('');
  readonly resolution = signal<WasteResolutionStatus | ''>('');

  readonly showCreate = signal(false);
  readonly selected = signal<WasteRecord | null>(null);

  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));

  readonly statItems = computed<StatStripItem[]>(() => {
    const stats = this.stats();
    const items: StatStripItem[] = [
      {
        key: null,
        label: 'Merma del periodo',
        count: stats?.total_records ?? 0,
        amount: this.money(stats?.total_cost ?? 0),
        meta: this.periodText(),
      },
    ];
    for (const row of (stats?.by_reason ?? []).slice(0, 3)) {
      items.push({
        key: `reason:${row.reason}`,
        label: row.label,
        count: row.records,
        amount: this.money(row.total_cost),
        meta: 'Por motivo',
        hint: this.sharePct(row.total_cost, stats?.total_cost ?? 0),
      });
    }
    items.push({
      key: 'resolution:pending',
      label: 'Reclamos pendientes',
      count: stats?.pending_count ?? 0,
      amount: this.money(stats?.pending_cost ?? 0),
      meta: `Recuperado ${this.money(stats?.recovered_cost ?? 0)}`,
      tone: (stats?.pending_count ?? 0) > 0 ? 'late' : 'default',
    });
    return items;
  });

  readonly activeStatKey = computed(() => {
    if (this.reason()) return `reason:${this.reason()}`;
    if (this.resolution() === 'pending') return 'resolution:pending';
    return null;
  });

  readonly chips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    if (this.search()) chips.push({ key: 'search', label: `"${this.search()}"` });
    if (this.source()) chips.push({ key: 'source', label: WASTE_SOURCE_LABELS[this.source() as WasteSource] });
    if (this.reason()) chips.push({ key: 'reason', label: WASTE_REASON_LABELS[this.reason() as WasteReason] });
    if (this.resolution()) {
      chips.push({ key: 'resolution', label: WASTE_RESOLUTION[this.resolution() as WasteResolutionStatus].label });
    }
    return chips;
  });

  ngOnInit(): void {
    this.load();
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    if (tab === 'report') this.loadReport();
  }

  applyStat(key: string | null): void {
    if (!key) {
      this.reason.set('');
      this.resolution.set('');
    } else if (key.startsWith('reason:')) {
      const value = key.slice(7) as WasteReason;
      this.reason.set(this.reason() === value ? '' : value);
    } else if (key === 'resolution:pending') {
      this.resolution.set(this.resolution() === 'pending' ? '' : 'pending');
    }
    this.reload();
  }

  onSearch(value: string): void {
    this.search.set(value.trim());
    this.reload();
  }

  onFilter(field: 'source' | 'reason' | 'resolution', value: string): void {
    if (field === 'source') this.source.set(value as WasteSource | '');
    if (field === 'reason') this.reason.set(value as WasteReason | '');
    if (field === 'resolution') this.resolution.set(value as WasteResolutionStatus | '');
    this.reload();
  }

  onDate(field: 'from' | 'to', value: string): void {
    (field === 'from' ? this.from : this.to).set(value);
    this.reload();
    if (this.tab() === 'report') this.loadReport();
  }

  removeChip(key: string): void {
    if (key === 'search') this.search.set('');
    if (key === 'source') this.source.set('');
    if (key === 'reason') this.reason.set('');
    if (key === 'resolution') this.resolution.set('');
    this.reload();
  }

  clearFilters(): void {
    this.search.set('');
    this.source.set('');
    this.reason.set('');
    this.resolution.set('');
    this.from.set(firstDayOfMonth());
    this.to.set(today());
    this.reload();
  }

  goPage(delta: number): void {
    const next = Math.min(this.pages(), Math.max(1, this.page() + delta));
    if (next === this.page()) return;
    this.page.set(next);
    this.load();
  }

  onCreated(): void {
    this.showCreate.set(false);
    this.reload();
  }

  onUpdated(record: WasteRecord): void {
    this.selected.set(null);
    this.rows.update((rows) => rows.map((row) => (row.id === record.id ? record : row)));
    this.reload();
  }

  money(value: number | null | undefined): string {
    if (value == null) return '—';
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
  }

  periodLabel(period: string): string {
    const [y, m] = period.split('-').map(Number);
    const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][(m || 1) - 1];
    return `${month} ${String(y).slice(-2)}`;
  }

  private periodText(): string {
    const from = this.from();
    const to = this.to();
    if (!from && !to) return 'Todo el historial';
    return `${from ? this.dayText(from) : '…'} – ${to ? this.dayText(to) : 'hoy'}`;
  }

  private dayText(value: string): string {
    const [y, m, d] = value.split('-').map(Number);
    const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][(m || 1) - 1];
    return `${month} ${d} ${String(y).slice(-2)}`;
  }

  private sharePct(part: number, total: number): string {
    if (!total) return '—';
    return `${Math.round((part / total) * 100)}% del costo`;
  }

  private reload(): void {
    this.page.set(1);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.api
      .list({
        from: this.from(),
        to: this.to(),
        source: this.source(),
        reason: this.reason(),
        resolution_status: this.resolution(),
        search: this.search(),
        page: this.page(),
        limit: PAGE_SIZE,
      })
      .subscribe({
        next: (response) => {
          this.rows.set(response.data ?? []);
          this.total.set(response.total ?? 0);
          this.stats.set(response.stats ?? null);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.toast.show(resolveHttpErrorMessage(err, 'No se pudieron cargar las mermas'), 'error');
        },
      });
  }

  private loadReport(): void {
    this.reportLoading.set(true);
    this.api.report({ from: this.from(), to: this.to() }).subscribe({
      next: (response) => {
        this.report.set(response);
        this.reportLoading.set(false);
      },
      error: (err) => {
        this.reportLoading.set(false);
        this.toast.show(resolveHttpErrorMessage(err, 'No se pudo cargar el reporte'), 'error');
      },
    });
  }
}
