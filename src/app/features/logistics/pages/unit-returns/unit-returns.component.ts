import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { debounceTime } from 'rxjs/operators';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { RealtimeService } from '../../../../core/services/realtime.service';
import { ToastService } from '../../../../core/services/toast.service';
import { LogisticsTabsComponent } from '../../components/logistics-tabs/logistics-tabs.component';
import { UnitReturnDialogComponent } from '../../components/unit-return-dialog/unit-return-dialog.component';
import {
  SHIPPING_DELIVERY_EVENT,
  UnitReturnListStatus,
  UnitReturnRow,
  UnitReturnStats,
  progressParts,
} from '../../models/delivery.model';
import { DeliveryService } from '../../services/delivery.service';
import { LogisticsBranchScopeService } from '../../services/logistics-branch-scope.service';

const STATUS_OPTIONS: Array<{ value: UnitReturnListStatus; label: string }> = [
  { value: 'pending', label: 'Por revisar' },
  { value: 'closed', label: 'Cerrados' },
  { value: 'all', label: 'Todos' },
];

const LIMIT = 20;

interface RowView {
  row: UnitReturnRow;
  unit: string;
  progressLabel: string;
  progressPercent: number;
  pending: number;
  readyToClose: boolean;
  tone: string;
  statusLabel: string;
}

/**
 * Retorno de unidad: envíos en ruta por revisar al regresar el camión (y los ya cerrados).
 * Cada fila abre el diálogo de revisión / cierre. Avance en vivo con `shipping:delivery-changed`.
 */
@Component({
  selector: 'app-unit-returns',
  standalone: true,
  imports: [DatePipe, PageHeaderComponent, StatStripComponent, FilterChipsComponent, LogisticsTabsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './unit-returns.component.html',
  styleUrl: './unit-returns.component.scss',
})
export class UnitReturnsComponent {
  private readonly api = inject(DeliveryService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  readonly branchScope = inject(LogisticsBranchScopeService);

  readonly statusOptions = STATUS_OPTIONS;
  readonly skeletonRows = [0, 1, 2, 3, 4];

  readonly status = signal<UnitReturnListStatus>('pending');
  readonly page = signal(1);
  readonly rows = signal<UnitReturnRow[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly stats = signal<UnitReturnStats | null>(null);
  readonly statsLoading = signal(true);

  readonly views = computed<RowView[]>(() =>
    this.rows().map((row) => {
      const parts = progressParts(row.progress);
      const pending = row.progress?.pending_approval ?? 0;
      const total = row.progress?.total ?? 0;
      const approved = row.progress?.approved ?? 0;
      const closed = !!row.returned_at;
      const readyToClose = !closed && total > 0 && approved === total;
      return {
        row,
        unit: [row.truck_placa, row.truck_name].filter(Boolean).join(' · ') || 'Sin unidad',
        progressLabel: parts.label,
        progressPercent: parts.percent,
        pending,
        readyToClose,
        tone: closed ? 'good' : readyToClose ? 'info' : 'warn',
        statusLabel: closed ? 'Cerrado' : readyToClose ? 'Listo para cerrar' : 'En ruta',
      };
    }),
  );

  readonly statItems = computed<StatStripItem[]>(() => {
    const s = this.stats();
    const n = (value: number | undefined) => new Intl.NumberFormat('es-MX').format(value ?? 0);
    return [
      { key: 'pending', label: 'En ruta', count: n(s?.in_route), meta: 'Por revisar al regresar' },
      {
        key: 'progress',
        label: 'Entregas',
        count: `${n(s?.stops_delivered)}/${n(s?.stops_total)}`,
        meta: 'En envíos en ruta',
        clickable: false,
      },
      { key: 'approval', label: 'Por aprobar', count: n(s?.pending_approval), meta: 'Reportes del chofer', clickable: false },
      { key: 'ready', label: 'Listos para cerrar', count: n(s?.ready_to_close), meta: 'Todo aprobado', clickable: false },
      { key: 'closed', label: 'Cerrados hoy', count: n(s?.closed_today), meta: 'Unidades liberadas', tone: 'good' },
    ];
  });

  readonly chips = computed<FilterChip[]>(() =>
    this.status() === 'pending'
      ? []
      : [{ key: 'status', label: STATUS_OPTIONS.find((o) => o.value === this.status())?.label ?? '' }],
  );

  readonly hasNext = computed(() => this.page() * LIMIT < this.total());
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / LIMIT)));
  readonly rangeLabel = computed(() => {
    const total = this.total();
    if (!total) return '0 envíos';
    const start = (this.page() - 1) * LIMIT + 1;
    return `${start}–${Math.min(this.page() * LIMIT, total)} de ${total}`;
  });
  readonly limit = LIMIT;

  private listRequest = 0;

  constructor() {
    this.branchScope
      .ensureLoaded()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
    this.realtime
      .on(SHIPPING_DELIVERY_EVENT)
      .pipe(debounceTime(800), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
  }

  reload(): void {
    this.loadList();
    this.loadStats();
  }

  onStatusChange(value: string): void {
    this.status.set((value as UnitReturnListStatus) || 'pending');
    this.page.set(1);
    this.loadList();
  }

  onBranchChange(id: string): void {
    if (!id || id === this.branchScope.selectedId()) return;
    this.branchScope.setSelected(id);
    this.page.set(1);
    this.reload();
  }

  onStatSelect(key: string | null): void {
    if (key === 'pending' || key === 'closed') this.onStatusChange(key);
  }

  removeChip(_key: string): void {
    this.onStatusChange('pending');
  }

  goPage(page: number): void {
    this.page.set(Math.max(1, page));
    this.loadList();
  }

  open(row: UnitReturnRow): void {
    const ref = this.dialog.open(UnitReturnDialogComponent, {
      width: '1100px',
      maxWidth: '98vw',
      maxHeight: '96vh',
      data: { shippingId: row.id },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.updated) this.reload();
    });
  }

  private loadList(): void {
    const request = ++this.listRequest;
    this.loading.set(true);
    this.api
      .listReturns({
        status: this.status(),
        billing_branch_id: this.branchScope.selectedId() || undefined,
        page: this.page(),
        limit: LIMIT,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (request !== this.listRequest) return;
          this.rows.set(res.data ?? []);
          this.total.set(res.total ?? 0);
          this.loading.set(false);
        },
        error: (err) => {
          if (request !== this.listRequest) return;
          this.rows.set([]);
          this.total.set(0);
          this.loading.set(false);
          this.toast.notify({ message: err?.error?.message || 'No se pudo cargar los retornos', type: 'error', duration: 5000 });
        },
      });
  }

  private loadStats(): void {
    this.statsLoading.set(true);
    this.api
      .getReturnStats(this.branchScope.selectedId() || undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stats) => {
          this.stats.set(stats);
          this.statsLoading.set(false);
        },
        error: () => {
          this.stats.set(null);
          this.statsLoading.set(false);
        },
      });
  }
}
