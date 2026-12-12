import { LogisticsTabsComponent } from '../../components/logistics-tabs/logistics-tabs.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { formatDate } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ChevronLeft, ChevronRight, LucideAngularModule, Plus } from 'lucide-angular';
import { forkJoin } from 'rxjs';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { ToastService } from '../../../../core/services/toast.service';
import { RealtimeService } from '../../../../core/services/realtime.service';
import { SHIPPING_DELIVERY_EVENT, ShippingDeliveryEvent } from '../../models/delivery.model';
import { User } from '../../../rbac-tenant-ui/models';
import { CreateShippingDialogComponent } from '../../components/create-shipping-dialog/create-shipping-dialog.component';
import { ShippingDetailDialogComponent } from '../../components/shipping-detail-dialog/shipping-detail-dialog.component';
import { TRIP_STATUS_TONE, TripCardComponent } from '../../components/trip-card/trip-card.component';
import { CalendarMode, TripsCalendarComponent } from '../../components/trips-calendar/trips-calendar.component';
import { SHIPPING_PERMISSIONS } from '../../config/permissions.config';
import { ShippingListItem } from '../../models/shipping.model';
import { ALL_BRANCHES, LogisticsBranchScopeService } from '../../services/logistics-branch-scope.service';
import { ShippingService } from '../../services/shipping.service';
import { addDays, parseIsoDate, shortDate, toIsoDate } from '../../utils/logistics-date.util';
import { buildTripCard } from '../../utils/trip-card.util';

type BoardView = 'list' | 'calendar';

const STATUS_OPTIONS = [
  { value: 'Creado', label: 'Creado' },
  { value: 'En Ruta', label: 'En ruta' },
  { value: 'Completado', label: 'Completado' },
  { value: 'Cancelado', label: 'Cancelado' },
];

const DEFAULT_LIMIT = 20;

/**
 * Logística: Dashboard + Viajes en una sola vista.
 * Header con pestañas Lista | Calendario, tira de números (los mismos datos que
 * calculaba el dashboard) y filtros compartidos. El estado vive en la URL
 * (view, status, from, to, driver, page, limit, mode, date) para no romper enlaces.
 */
@Component({
  selector: 'app-logistics-board',
  standalone: true,
  imports: [
    LogisticsTabsComponent,
    LucideAngularModule,
    HasPermissionDirective,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
    TripCardComponent,
    TripsCalendarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './logistics-board.component.html',
  styleUrl: './logistics-board.component.scss',
})
export class LogisticsBoardComponent {
  private readonly shippingService = inject(ShippingService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly realtime = inject(RealtimeService);
  readonly branchScope = inject(LogisticsBranchScopeService);
  readonly allBranches = ALL_BRANCHES;
  /** Opción del selector de Viajes: una sucursal o «Todas» (solo en esta vista). */
  readonly branchChoice = signal('');

  readonly Plus = Plus;
  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;
  readonly permissions = SHIPPING_PERMISSIONS;
  readonly statusOptions = STATUS_OPTIONS;
  readonly skeletonRows = [0, 1, 2, 3, 4, 5];

  private readonly calendar = viewChild(TripsCalendarComponent);

  // ---- Estado desde la URL ----
  readonly view = signal<BoardView>('calendar');
  readonly status = signal('');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  readonly driverId = signal('');
  readonly page = signal(1);
  readonly limit = signal(DEFAULT_LIMIT);
  readonly calendarMode = signal<CalendarMode>('month');
  readonly calendarAnchor = signal(toIsoDate(new Date()));
  /** Día elegido en el calendario: fecha sugerida para "Nuevo viaje". */
  private readonly calendarDay = signal<string | null>(null);

  // ---- Lista ----
  readonly rows = signal<ShippingListItem[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly drivers = signal<User[]>([]);

  // ---- Números (mismas llamadas que el dashboard anterior) ----
  readonly statsLoading = signal(true);
  private readonly openTrips = signal<ShippingListItem[]>([]);
  private readonly plannedTotal = signal(0);
  private readonly inRouteTotal = signal(0);
  private readonly monthTotal = signal(0);
  private readonly monthCompleted = signal(0);

  readonly todayIso = toIsoDate(new Date());

  readonly tableRows = computed(() =>
    this.rows().map((trip) => {
      const card = buildTripCard(trip);
      return { trip, card, tone: TRIP_STATUS_TONE[card.tone] ?? 'neutral' };
    }),
  );

  readonly hasNext = computed(() => this.page() * this.limit() < this.total());
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  readonly rangeLabel = computed(() => {
    const total = this.total();
    if (!total) return '0 viajes';
    const start = (this.page() - 1) * this.limit() + 1;
    const end = Math.min(this.page() * this.limit(), total);
    return `${start}–${end} de ${total}`;
  });

  readonly fromLabel = computed(() => (this.dateFrom() ? shortDate(this.dateFrom()) : 'Desde'));
  readonly toLabel = computed(() => (this.dateTo() ? shortDate(this.dateTo()) : 'Hasta'));
  readonly hasDates = computed(() => !!(this.dateFrom() || this.dateTo()));

  readonly chips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const status = this.status();
    if (status) {
      chips.push({ key: 'status', label: STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status });
    }
    if (this.view() === 'list') {
      if (this.dateFrom()) chips.push({ key: 'from', label: `Desde ${shortDate(this.dateFrom())}` });
      if (this.dateTo()) chips.push({ key: 'to', label: `Hasta ${shortDate(this.dateTo())}` });
    }
    const driverId = this.driverId();
    if (driverId) {
      const driver = this.drivers().find((d) => d.id === driverId);
      chips.push({ key: 'driver', label: driver ? this.driverLabel(driver) : 'Chofer' });
    }
    return chips;
  });

  readonly statItems = computed<StatStripItem[]>(() => {
    const open = this.openTrips();
    const today = open.filter((t) => t.shipping_date?.slice(0, 10) === this.todayIso);
    const km = open.reduce((sum, t) => sum + (Number(t.distance_km) || 0), 0);
    const stops = open.reduce((sum, t) => sum + (t.stops?.length ?? 0), 0);
    const units = new Set(open.map((t) => t.truck_id).filter(Boolean)).size;
    // Avance general de la sucursal (LOG-03): entregas hechas / órdenes en viajes abiertos.
    const stopsTotal = open.reduce((sum, t) => sum + (t.delivery_progress?.total ?? t.stops?.length ?? 0), 0);
    const stopsDelivered = open.reduce((sum, t) => sum + (t.delivery_progress?.delivered ?? 0), 0);
    const stopsMissed = open.reduce((sum, t) => sum + (t.delivery_progress?.not_delivered ?? 0), 0);
    const month = formatDate(new Date(), 'MMM', 'en-US');
    return [
      { key: 'today', label: 'Hoy', count: this.count(today.length), meta: 'Salidas abiertas' },
      { key: 'Creado', label: 'Planeados', count: this.count(this.plannedTotal()), meta: 'Por salir' },
      { key: 'En Ruta', label: 'En ruta', count: this.count(this.inRouteTotal()), meta: `${this.count(units)} unidades` },
      {
        key: 'Completado',
        label: 'Entregados',
        count: this.count(this.monthCompleted()),
        meta: `de ${this.count(this.monthTotal())} en ${month}`,
        tone: 'good',
      },
      {
        key: 'progress',
        label: 'Entregas',
        count: `${this.count(stopsDelivered)}/${this.count(stopsTotal)}`,
        meta: stopsMissed ? `${this.count(stopsMissed)} sin entregar` : 'En viajes abiertos',
        hint: 'Órdenes entregadas (completas o parciales) del total en viajes planeados y en ruta de la sucursal',
        clickable: false,
      },
      {
        key: 'km',
        label: 'Km abiertos',
        amount: `${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(km)} km`,
        meta: `${this.count(stops)} paradas`,
        hint: 'Kilómetros estimados de los viajes planeados y en ruta',
        clickable: false,
      },
    ];
  });

  readonly activeStat = computed<string | null>(() => {
    if (this.view() !== 'list') return this.status() || null;
    if (this.dateFrom() && this.dateFrom() === this.dateTo() && this.dateFrom() === this.todayIso && !this.status()) {
      return 'today';
    }
    return this.hasDates() ? null : this.status() || null;
  });

  private ready = false;
  private listRequest = 0;
  private statsRequest = 0;

  constructor() {
    this.branchScope
      .ensureLoaded()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.ready = true;
        this.branchChoice.set(this.branchScope.selectedId());
        this.loadStats();
        this.loadDrivers();
        this.route.queryParams
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe((params) => this.applyParams(params));
      });
    // Avance en vivo: el chofer reporta o el operador aprueba / cierra.
    this.realtime
      .on<ShippingDeliveryEvent>(SHIPPING_DELIVERY_EVENT)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => this.applyDeliveryEvent(event));
  }

  private applyDeliveryEvent(event: ShippingDeliveryEvent): void {
    if (!event?.shipping_id) return;
    if (event.closed) {
      this.loadStats();
      if (this.view() === 'list') this.loadList();
      return;
    }
    if (!event.progress) return;
    const patch = (list: ShippingListItem[]) =>
      list.some((t) => t.id === event.shipping_id)
        ? list.map((t) => (t.id === event.shipping_id ? { ...t, delivery_progress: event.progress, status: t.status === 'Creado' ? 'En Ruta' : t.status } : t))
        : list;
    this.rows.update(patch);
    this.openTrips.update(patch);
  }

  // ---------- URL ----------
  private applyParams(params: Params): void {
    const view: BoardView = params['view'] === 'list' ? 'list' : 'calendar';
    this.view.set(view);
    this.status.set(params['status'] || '');
    this.dateFrom.set(parseIsoDate(params['from']) ? params['from'] : '');
    this.dateTo.set(parseIsoDate(params['to']) ? params['to'] : '');
    this.driverId.set(params['driver'] || '');
    const page = Number(params['page']) || 1;
    const limit = Number(params['limit']) || DEFAULT_LIMIT;
    this.page.set(page > 0 ? page : 1);
    this.limit.set(limit > 0 ? limit : DEFAULT_LIMIT);

    // Calendario: mes por defecto (`mode=week` para semana) y `date`; se respeta el `month=YYYY-MM` de los enlaces viejos.
    const legacyMonth = /^\d{4}-\d{2}$/.test(params['month'] || '') ? `${params['month']}-01` : '';
    this.calendarMode.set(params['mode'] === 'week' ? 'week' : 'month');
    const anchor = parseIsoDate(params['date']) ? params['date'] : legacyMonth || this.todayIso;
    this.calendarAnchor.set(anchor);

    if (view === 'list') this.loadList();
  }

  private patchQuery(queryParams: Params): void {
    this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge' });
  }

  setView(view: BoardView): void {
    if (view === this.view()) return;
    this.patchQuery({ view: view === 'list' ? 'list' : null, page: null });
  }

  // ---------- Filtros ----------
  onBranchChange(id: string): void {
    if (!id || id === this.branchChoice()) return;
    if (id !== ALL_BRANCHES) this.branchScope.setSelected(id);
    this.branchChoice.set(id);
    this.loadStats();
    this.loadDrivers();
    if (this.view() === 'list') this.loadList();
    // El calendario recarga solo: su entrada branchId es una señal.
  }

  onStatusChange(value: string): void {
    this.patchQuery({ status: value || null, page: null });
  }

  onDriverChange(value: string): void {
    this.patchQuery({ driver: value || null, page: null });
  }

  onDateFrom(value: string): void {
    const to = this.dateTo();
    const fixTo = value && to && to < value ? value : to;
    this.patchQuery({ from: value || null, to: fixTo || null, page: null });
  }

  onDateTo(value: string): void {
    const from = this.dateFrom();
    const fixFrom = value && from && from > value ? value : from;
    this.patchQuery({ to: value || null, from: fixFrom || null, page: null });
  }

  /** Recorre el rango de fechas hacia atrás/adelante (un día si solo hay una fecha). */
  shiftDates(direction: -1 | 1): void {
    const from = parseIsoDate(this.dateFrom());
    const to = parseIsoDate(this.dateTo());
    if (!from && !to) {
      this.patchQuery({ from: this.todayIso, to: this.todayIso, page: null });
      return;
    }
    const span = from && to ? Math.round((to.getTime() - from.getTime()) / 86400000) + 1 : 1;
    this.patchQuery({
      from: from ? toIsoDate(addDays(from, direction * span)) : null,
      to: to ? toIsoDate(addDays(to, direction * span)) : null,
      page: null,
    });
  }

  /** Abre el selector nativo al tocar la etiqueta (Chrome/Safari recientes). */
  openPicker(event: Event): void {
    const input = event.target as HTMLInputElement & { showPicker?: () => void };
    try {
      input.showPicker?.();
    } catch {
      /* el navegador abre su selector por su cuenta */
    }
  }

  removeChip(key: string): void {
    const patch: Params = { page: null };
    if (key === 'status') patch['status'] = null;
    if (key === 'from') patch['from'] = null;
    if (key === 'to') patch['to'] = null;
    if (key === 'driver') patch['driver'] = null;
    this.patchQuery(patch);
  }

  clearAll(): void {
    this.patchQuery({ status: null, from: null, to: null, driver: null, page: null });
  }

  onStatSelect(key: string | null): void {
    if (key === 'km') return;
    if (key === 'today') {
      const isOn = this.activeStat() === 'today';
      this.patchQuery({
        view: null,
        status: null,
        from: isOn ? null : this.todayIso,
        to: isOn ? null : this.todayIso,
        page: null,
      });
      return;
    }
    const same = this.activeStat() === key;
    this.patchQuery({ status: same ? null : key, from: null, to: null, page: null });
  }

  goPage(next: number): void {
    if (next < 1 || (next - 1) * this.limit() >= this.total()) return;
    this.patchQuery({ page: next, limit: this.limit() === DEFAULT_LIMIT ? null : this.limit() });
  }

  // ---------- Calendario ----------
  onCalendarMode(mode: CalendarMode): void {
    this.patchQuery({ mode: mode === 'week' ? 'week' : null, month: null });
  }

  onCalendarAnchor(iso: string): void {
    this.patchQuery({ date: iso === this.todayIso ? null : iso, month: null });
  }

  onCalendarDay(iso: string): void {
    this.calendarDay.set(iso);
  }

  // ---------- Diálogos (sin cambios de comportamiento) ----------
  openCreate(): void {
    const shippingDate = this.view() === 'calendar' ? this.calendarDay() || undefined : undefined;
    const ref = this.dialog.open(CreateShippingDialogComponent, {
      width: '1280px',
      maxWidth: '98vw',
      maxHeight: '94vh',
      panelClass: 'create-shipping-dialog-panel',
      data: shippingDate ? { shippingDate } : undefined,
    });
    ref.afterClosed().subscribe((result) => {
      if (!result?.created) return;
      this.loadStats();
      if (this.view() === 'list') {
        this.loadList();
        return;
      }
      const created = result.shipping?.shipping_date?.slice(0, 10);
      if (created && parseIsoDate(created) && created !== this.calendarAnchor()) {
        this.onCalendarAnchor(created);
      } else {
        this.calendar()?.reload();
      }
    });
  }

  openDetail(trip: ShippingListItem): void {
    const ref = this.dialog.open(ShippingDetailDialogComponent, {
      width: '96vw',
      maxWidth: '1680px',
      maxHeight: '96vh',
      data: { shippingId: trip.id },
    });
    ref.afterClosed().subscribe((result) => {
      if (!result?.updated) return;
      this.loadStats();
      if (this.view() === 'list') this.loadList();
      else this.calendar()?.reload();
    });
  }

  driverLabel(user: User): string {
    const full = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
    return full || user.email || 'Chofer';
  }

  // ---------- Datos ----------
  private loadList(): void {
    if (!this.ready) return;
    const request = ++this.listRequest;
    this.loading.set(true);
    this.shippingService
      .getShippings({
        status: this.status() || undefined,
        date_from: this.dateFrom() || undefined,
        date_to: this.dateTo() || undefined,
        driver_id: this.driverId() || undefined,
        ...this.branchScope.shippingFilter(this.branchChoice()),
        page: this.page(),
        limit: this.limit(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (request !== this.listRequest) return;
          this.rows.set(res.data ?? []);
          this.total.set(res.total ?? 0);
          this.loading.set(false);
        },
        error: () => {
          if (request !== this.listRequest) return;
          this.rows.set([]);
          this.total.set(0);
          this.loading.set(false);
          this.notify('No se pudo cargar los viajes');
        },
      });
  }

  /** Números de la tira: abiertos (planeados + en ruta) y entregados del mes. */
  private loadStats(): void {
    const request = ++this.statsRequest;
    const branch = this.branchScope.shippingFilter(this.branchChoice());
    const now = new Date();
    const from = toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
    const to = toIsoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    this.statsLoading.set(true);
    forkJoin({
      planned: this.shippingService.getShippings({ status: 'Creado', ...branch, limit: 100, page: 1 }),
      inRoute: this.shippingService.getShippings({ status: 'En Ruta', ...branch, limit: 100, page: 1 }),
      month: this.shippingService.getShippings({ date_from: from, date_to: to, ...branch, limit: 1, page: 1 }),
      completed: this.shippingService.getShippings({
        date_from: from,
        date_to: to,
        status: 'Completado',
        ...branch,
        limit: 1,
        page: 1,
      }),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ planned, inRoute, month, completed }) => {
          if (request !== this.statsRequest) return;
          this.openTrips.set([...(planned.data ?? []), ...(inRoute.data ?? [])]);
          this.plannedTotal.set(planned.total ?? planned.data?.length ?? 0);
          this.inRouteTotal.set(inRoute.total ?? inRoute.data?.length ?? 0);
          this.monthTotal.set(month.total ?? 0);
          this.monthCompleted.set(completed.total ?? 0);
          this.statsLoading.set(false);
        },
        error: () => {
          if (request !== this.statsRequest) return;
          this.openTrips.set([]);
          this.plannedTotal.set(0);
          this.inRouteTotal.set(0);
          this.monthTotal.set(0);
          this.monthCompleted.set(0);
          this.statsLoading.set(false);
          this.notify('No se pudo cargar el resumen de viajes');
        },
      });
  }

  private loadDrivers(): void {
    this.shippingService
      .getDrivers(this.branchChoice() === ALL_BRANCHES ? undefined : this.branchChoice() || undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.drivers.set(list ?? []),
        error: () => this.drivers.set([]),
      });
  }

  private count(value: number): string {
    return new Intl.NumberFormat('es-MX').format(value);
  }

  private notify(message: string): void {
    this.toast.notify({ message, type: 'error', duration: 5000 });
  }
}
