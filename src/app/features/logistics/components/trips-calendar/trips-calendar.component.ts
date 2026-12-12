import { ALL_BRANCHES, LogisticsBranchScopeService } from '../../services/logistics-branch-scope.service';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { formatDate } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ChevronLeft, ChevronRight, LucideAngularModule } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { ShippingListItem } from '../../models/shipping.model';
import { ShippingService } from '../../services/shipping.service';
import { buildTripCard } from '../../utils/trip-card.util';
import { TRIP_STATUS_TONE } from '../trip-card/trip-card.component';
import {
  WEEKDAY_SHORT,
  addDays,
  parseIsoDate,
  shortDate,
  startOfWeek,
  toIsoDate,
  weekdayShort,
} from '../../utils/logistics-date.util';

export type CalendarMode = 'week' | 'month';

interface CalendarEvent {
  id: string;
  folio: string;
  title: string;
  sub: string;
  status: string;
  tone: string;
  hint: string;
  /** Código de la sucursal de origen; se muestra con «Todas las sucursales». */
  branch: string;
  /** Folio del viaje (DIC1126-VIE-1). */
  tripFolio: string;
  shipping: ShippingListItem;
}

interface CalendarDay {
  iso: string;
  day: number;
  weekday: string;
  label: string;
  inMonth: boolean;
  isToday: boolean;
  events: CalendarEvent[];
}

/** Máximo de viajes visibles por celda del mes en escritorio (el resto: "+N"). */
const MONTH_CHIP_LIMIT = 3;

/**
 * Calendario de viajes (Semana | Mes). Carga los viajes del rango visible con la misma
 * llamada del listado (`getShippings` con date_from/date_to). El padre controla el modo,
 * la fecha ancla y los filtros (sucursal, estado, chofer) y abre el detalle.
 */
@Component({
  selector: 'app-trips-calendar',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trips-calendar.component.html',
  styleUrl: './trips-calendar.component.scss',
})
export class TripsCalendarComponent {
  private readonly shippingService = inject(ShippingService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;
  readonly weekdays = WEEKDAY_SHORT;
  readonly chipLimit = MONTH_CHIP_LIMIT;

  readonly mode = input<CalendarMode>('month');
  /** Fecha ancla (YYYY-MM-DD). */
  readonly anchor = input<string>(toIsoDate(new Date()));
  readonly branchId = input<string>('');
  /** «Todas las sucursales»: cada viaje lleva el código de su sucursal al inicio. */
  readonly showBranch = computed(() => this.branchId() === ALL_BRANCHES);
  private readonly branchScope = inject(LogisticsBranchScopeService);
  readonly status = input<string>('');
  readonly driverId = input<string>('');

  readonly modeChange = output<CalendarMode>();
  readonly anchorChange = output<string>();
  readonly daySelect = output<string>();
  readonly openTrip = output<ShippingListItem>();

  readonly loading = signal(false);
  readonly trips = signal<ShippingListItem[]>([]);
  readonly truncated = signal(false);
  private readonly selected = signal<string | null>(null);

  private readonly anchorDate = computed(() => parseIsoDate(this.anchor()) ?? new Date());

  /** Rango visible: semana lun–dom o las semanas completas del mes. */
  readonly range = computed(() => {
    const anchor = this.anchorDate();
    if (this.mode() === 'week') {
      const from = startOfWeek(anchor);
      return { from, to: addDays(from, 6), month: anchor.getMonth() };
    }
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    const from = startOfWeek(first);
    const to = addDays(startOfWeek(last), 6);
    return { from, to, month: anchor.getMonth() };
  });

  readonly title = computed(() => {
    const { from, to } = this.range();
    if (this.mode() === 'month') return formatDate(this.anchorDate(), 'MMM yyyy', 'en-US');
    const sameMonth = from.getMonth() === to.getMonth();
    const start = formatDate(from, 'MMM d', 'en-US');
    const end = formatDate(to, sameMonth ? 'd yy' : 'MMM d yy', 'en-US');
    return `${start} – ${end}`;
  });

  readonly days = computed<CalendarDay[]>(() => {
    const { from, to, month } = this.range();
    const todayIso = toIsoDate(new Date());
    const byDate = new Map<string, CalendarEvent[]>();
    for (const trip of this.trips()) {
      const iso = trip.shipping_date?.slice(0, 10);
      if (!iso) continue;
      const list = byDate.get(iso) ?? [];
      list.push(this.toEvent(trip));
      byDate.set(iso, list);
    }
    const days: CalendarDay[] = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const iso = toIsoDate(date);
      days.push({
        iso,
        day: date.getDate(),
        weekday: weekdayShort(date),
        label: `${weekdayShort(date)} ${formatDate(date, 'MMM d', 'en-US')}`,
        inMonth: date.getMonth() === month,
        isToday: iso === todayIso,
        events: byDate.get(iso) ?? [],
      });
    }
    return days;
  });

  /** Día seleccionado: el elegido, o el ancla si está en el rango visible. */
  readonly selectedIso = computed(() => {
    const picked = this.selected();
    const days = this.days();
    if (picked && days.some((d) => d.iso === picked)) return picked;
    const anchor = this.anchor();
    return days.some((d) => d.iso === anchor) ? anchor : (days[0]?.iso ?? anchor);
  });

  readonly selectedDay = computed(() => this.days().find((d) => d.iso === this.selectedIso()) ?? null);
  readonly selectedLabel = computed(() => {
    const day = this.selectedDay();
    return day ? `${day.weekday} ${shortDate(day.iso)}` : '';
  });
  readonly rangeTotal = computed(() => this.trips().length);

  private request = 0;

  constructor() {
    // Recarga cuando cambia el rango visible o un filtro.
    effect(() => {
      const { from, to } = this.range();
      const branchId = this.branchId();
      const status = this.status();
      const driverId = this.driverId();
      untracked(() => this.load(toIsoDate(from), toIsoDate(to), branchId, status, driverId));
    });
  }

  reload(): void {
    const { from, to } = this.range();
    this.load(toIsoDate(from), toIsoDate(to), this.branchId(), this.status(), this.driverId());
  }

  setMode(mode: CalendarMode): void {
    if (mode !== this.mode()) this.modeChange.emit(mode);
  }

  step(direction: -1 | 1): void {
    const anchor = this.anchorDate();
    const next =
      this.mode() === 'week'
        ? addDays(anchor, direction * 7)
        : new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1);
    this.selected.set(null);
    this.anchorChange.emit(toIsoDate(next));
  }

  goToday(): void {
    const today = toIsoDate(new Date());
    this.selected.set(today);
    this.daySelect.emit(today);
    if (today !== this.anchor()) this.anchorChange.emit(today);
  }

  selectDay(day: CalendarDay): void {
    this.selected.set(day.iso);
    this.daySelect.emit(day.iso);
    // Celular: el mes solo trae puntos; tocar un día con viajes abre su semana en lista.
    if (this.mode() === 'month' && day.events.length && this.isNarrow()) {
      if (day.iso !== this.anchor()) this.anchorChange.emit(day.iso);
      this.modeChange.emit('week');
      this.scrollToDay(day.iso);
    }
  }

  /** Mismo corte que el container query del mes angosto (640px). */
  private isNarrow(): boolean {
    return this.host.nativeElement.clientWidth < 640;
  }

  private scrollToDay(iso: string, tries = 0): void {
    setTimeout(() => {
      const el = this.host.nativeElement.querySelector<HTMLElement>(`.tc-wday[data-iso="${iso}"]`);
      if (el) {
        el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      } else if (tries < 10) {
        this.scrollToDay(iso, tries + 1);
      }
    }, 40);
  }

  open(event: CalendarEvent, domEvent?: Event): void {
    domEvent?.stopPropagation();
    this.openTrip.emit(event.shipping);
  }

  private toEvent(trip: ShippingListItem): CalendarEvent {
    const card = buildTripCard(trip);
    return {
      id: trip.id,
      folio: card.unitShort,
      title: card.driverShort,
      sub: [card.destination, card.goodsLabel].filter(Boolean).join(' · '),
      status: card.status,
      tone: TRIP_STATUS_TONE[card.tone] ?? 'neutral',
      hint: [card.folio, card.goodsLabel && `Mercancía ${card.goodsLabel}`, card.routeLine, card.status, card.metaLine]
        .filter(Boolean)
        .join(' · '),
      branch: (trip.origin_billing_branch_name || '').trim(),
      tripFolio: card.folio,
      shipping: trip,
    };
  }

  private load(from: string, to: string, branchId: string, status: string, driverId: string): void {
    const request = ++this.request;
    this.loading.set(true);
    this.shippingService
      .getShippings({
        date_from: from,
        date_to: to,
        status: status || undefined,
        driver_id: driverId || undefined,
        ...this.branchScope.shippingFilter(branchId),
        limit: 100,
        page: 1,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (request !== this.request) return;
          const data = res.data ?? [];
          this.trips.set(data);
          this.truncated.set((res.total ?? 0) > data.length);
          this.loading.set(false);
        },
        error: () => {
          if (request !== this.request) return;
          this.trips.set([]);
          this.truncated.set(false);
          this.loading.set(false);
          this.toast.notify({ message: 'No se pudo cargar los viajes', type: 'error', duration: 5000 });
        },
      });
  }
}
