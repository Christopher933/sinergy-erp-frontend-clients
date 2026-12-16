import { CdkDragDrop, CdkDropList, CdkDropListGroup, CdkDrag, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { NgTemplateOutlet } from '@angular/common';
import { Component, HostListener, OnInit, computed, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import {
  LucideAngularModule,
  ChevronDown,
  Clock,
  TriangleAlert,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  CalendarDays,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Truck,
  UserRound,
} from 'lucide-angular';
import { shortCreatedTime, shortDeliveryTime } from '../../utils/planner-time.util';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { LogisticsTabsComponent } from '../../../logistics/components/logistics-tabs/logistics-tabs.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { BranchService } from '../../../settings/services/branch.service';
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { PlannerMoveWeekDialogComponent } from '../../components/planner-move-week-dialog/planner-move-week-dialog.component';
import {
  PlannerShipmentDialogComponent,
  PlannerShipmentDialogData,
  PlannerShipmentDialogResult,
} from '../../components/planner-shipment-dialog/planner-shipment-dialog.component';
import { PLANNER_PERMISSIONS } from '../../config/permissions.config';
import { PlannerInvoiceBadgeComponent } from '../../components/planner-invoice-badge/planner-invoice-badge.component';
import { PlannerDayDialogComponent, PlannerDayDialogData } from '../../components/planner-day-dialog/planner-day-dialog.component';
import { ShipmentCrew, shipmentCrew, shipmentTripHint } from '../../utils/planner-crew.util';
import {
  PlannerCard,
  PlannerPlacementUpdate,
  PlannerShipmentCard,
  PlannerWeek,
  UpdatePlannerShipmentPayload,
} from '../../models/planner.model';
import { PlannerService } from '../../services/planner.service';
import {
  addDays,
  dayNumber,
  formatWeekRange,
  mondayOf,
  todayIso,
  weekdayLabel,
  weekdayName,
} from '../../utils/planner-week.util';

/** Envío planeado del día con sus órdenes (en orden de armado). */
interface ShipmentGroup {
  shipment: PlannerShipmentCard;
  items: PlannerCard[];
}

interface DayColumn {
  date: string;
  /** Órdenes sueltas del día (sin envío planeado). */
  items: PlannerCard[];
  shipments: ShipmentGroup[];
}

/** A dónde cae una lista: bandeja (date null), suelta en el día o dentro de un envío. */
interface DropTarget {
  date: string | null;
  shipmentId: string | null;
}

interface CardMenu {
  card: PlannerCard;
  currentDate: string | null;
  x: number;
  y: number;
}

const PLANNER_BRANCH_KEY = 'planner.billing_branch_id';
const PLANNER_COLLAPSED_KEY = 'planner.collapsed_shipments';

function readCollapsed(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(PLANNER_COLLAPSED_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveCollapsed(ids: Set<string>): void {
  try {
    // Solo los últimos 200 para no crecer sin fin.
    localStorage.setItem(PLANNER_COLLAPSED_KEY, JSON.stringify([...ids].slice(-200)));
  } catch {
    /* sin almacenamiento: queda en memoria */
  }
}

/** Paleta sobria para los envíos (índigo, teal, ámbar, rosa, cielo, violeta, esmeralda, naranja). */
const SHIPMENT_COLORS = ['#6366f1', '#0d9488', '#d97706', '#e11d48', '#0284c7', '#7c3aed', '#059669', '#ea580c'];

@Component({
  selector: 'app-planner-board',
  standalone: true,
  imports: [CdkDropListGroup, CdkDropList, CdkDrag, CdkScrollable, NgTemplateOutlet, LucideAngularModule, SpinnerComponent, PageHeaderComponent, LogisticsTabsComponent, PlannerInvoiceBadgeComponent],
  templateUrl: './planner-board.component.html',
  styleUrl: './planner-board.component.scss',
})
export class PlannerBoardComponent implements OnInit {
  readonly ChevronDown = ChevronDown;
  readonly Clock = Clock;
  readonly TriangleAlert = TriangleAlert;
  readonly Maximize2 = Maximize2;
  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;
  readonly ExternalLink = ExternalLink;
  readonly FileText = FileText;
  readonly CalendarDays = CalendarDays;
  readonly Pencil = Pencil;
  readonly Plus = Plus;
  readonly Truck = Truck;
  readonly UserRound = UserRound;
  readonly canUpdate = signal(false);
  readonly cardMenu = signal<CardMenu | null>(null);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly outsideCount = signal(0);
  readonly weekLabel = signal('');
  readonly today = signal(todayIso());
  /** Envíos planeados activos para la organización (si no, el tablero queda como antes). */
  readonly shipmentsEnabled = signal(false);

  /**
   * Listas del tablero. CDK mueve las órdenes dentro de los arreglos; después de cada
   * cambio se publica una copia superficial (`refresh`) para que la plantilla se vuelva a pintar.
   */
  readonly inbox = signal<PlannerCard[]>([]);
  readonly days = signal<DayColumn[]>([]);

  /** El planificador es por sucursal: órdenes y envíos de la sucursal elegida. */
  readonly branches = signal<{ id: string; label: string }[]>([]);
  readonly branchId = signal<string | null>(null);
  readonly showBranchSelect = computed(() => this.branches().length > 1);

  private weekStart = mondayOf(todayIso());
  private loadSeq = 0;
  private pointerDragged = false;

  constructor(
    private readonly planner: PlannerService,
    private readonly auth: AuthService,
    private readonly toast: ToastService,
    private readonly dialog: MatDialog,
    private readonly router: Router,
    private readonly branchService: BranchService,
  ) {
    this.canUpdate.set(this.auth.hasPermission(PLANNER_PERMISSIONS.update));
  }

  ngOnInit(): void {
    this.branchId.set(this.defaultBranchId());
    this.loadBranches();
    this.load();
  }

  selectBranch(id: string): void {
    if (!id || id === this.branchId()) return;
    this.branchId.set(id);
    localStorage.setItem(PLANNER_BRANCH_KEY, id);
    this.load();
  }

  /** Sucursales visibles: las asignadas al usuario o, si no tiene, todas. */
  private loadBranches(): void {
    const assigned = new Set(this.auth.getAssignedBranches().map((row) => row.id).filter(Boolean));
    this.branchService.getAllBranches().subscribe({
      next: (list) => {
        const options = (list ?? [])
          .filter((branch) => !assigned.size || assigned.has(branch.id))
          .map((branch) => ({
            id: branch.id,
            label: (branch as { display_name?: string }).display_name || branch.name || branch.code || 'Sucursal',
          }));
        this.branches.set(options);
        const current = this.branchId();
        if (options.length && (!current || !options.some((item) => item.id === current))) {
          this.selectBranch(options[0].id);
        }
      },
      error: () => this.branches.set([]),
    });
  }

  private defaultBranchId(): string | null {
    const assigned = this.auth.getAssignedBranches().map((row) => row.id).filter(Boolean);
    const cached = localStorage.getItem(PLANNER_BRANCH_KEY);
    if (cached && (!assigned.length || assigned.includes(cached))) return cached;
    const own = this.auth.user_info?.billing_branch_id;
    if (own) return String(own);
    return assigned[0] ?? null;
  }

  weekday(date: string): string {
    return weekdayLabel(date);
  }

  dayNum(date: string): number {
    return dayNumber(date);
  }

  dayCount(day: DayColumn): number {
    return day.shipments.reduce((total, group) => total + group.items.length, day.items.length);
  }

  shipmentLabel(group: ShipmentGroup, index: number): string {
    return group.shipment.name || `Envío ${index + 1}`;
  }

  shipmentCrew(group: ShipmentGroup, index: number): ShipmentCrew {
    return shipmentCrew(group.shipment, index);
  }

  tripHint(shipment: PlannerShipmentCard): string {
    return shipmentTripHint(shipment);
  }

  /** Envíos cerrados con la flechita (se recuerdan en este equipo). */
  readonly collapsed = signal<Set<string>>(readCollapsed());

  isCollapsed(id: string): boolean {
    return this.collapsed().has(id);
  }

  toggleShipment(id: string): void {
    this.collapsed.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      saveCollapsed(next);
      return next;
    });
  }

  weekdayLong(date: string): string {
    return `${weekdayName(date)} ${formatCompactBusinessDate(date)}`;
  }

  /** Vista del día a pantalla completa: envíos en columnas, como la hoja de control. */
  openDay(day: DayColumn): void {
    if (this.pointerDragged) return;
    const name = weekdayName(day.date);
    const data: PlannerDayDialogData = {
      title: `${name.charAt(0).toUpperCase()}${name.slice(1)} ${formatCompactBusinessDate(day.date)}`,
      date: day.date,
      // Mismos arreglos del tablero: al arrastrar en pantalla completa se guarda igual que aquí.
      shipments: day.shipments.map((group) => ({
        shipment: group.shipment,
        items: group.items,
        color: this.shipmentColor(group.shipment.id),
        locked: this.isLocked(group),
      })),
      loose: day.items,
      canUpdate: this.canUpdate(),
      drop: (event, target) => this.drop(event, target),
    };
    this.dialog.open(PlannerDayDialogComponent, {
      data,
      width: '100vw',
      height: '100dvh',
      maxWidth: '100vw',
      maxHeight: '100dvh',
      autoFocus: false,
      panelClass: 'planner-day-panel',
    });
  }

  /** Ancho fijado a mano por columna ('inbox' o día de la semana 0-6); se guarda en este equipo. */
  readonly colWidths = signal<Record<string, number>>(readColWidths());

  colFlex(key: string): string | null {
    const width = this.colWidths()[key];
    return width ? `0 0 ${width}px` : null;
  }

  /** Arrastrar el borde derecho de una columna la hace más ancha o angosta. */
  startResize(event: PointerEvent, key: string): void {
    const column = (event.target as HTMLElement).parentElement;
    if (!column) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = column.getBoundingClientRect().width;
    const move = (ev: PointerEvent) => {
      const width = Math.round(Math.min(900, Math.max(140, startWidth + ev.clientX - startX)));
      this.colWidths.update((current) => ({ ...current, [key]: width }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('planner-resizing');
      saveColWidths(this.colWidths());
    };
    document.body.classList.add('planner-resizing');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  /** Doble clic en el borde: la columna regresa a su ancho normal. */
  resetWidth(key: string): void {
    this.colWidths.update((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    saveColWidths(this.colWidths());
  }

  dayKey(date: string): string {
    return String(new Date(`${date}T12:00:00`).getDay());
  }

  /** Bloqueado solo si el viaje ya inició; en Creado se siguen acomodando órdenes. */
  isLocked(group: ShipmentGroup): boolean {
    const status = group.shipment.shipping_status;
    return !!status && status !== 'Creado';
  }

  tentativeLabel(card: PlannerCard): string {
    if (!card.tentative_date) return 'Sin fecha';
    return formatCompactBusinessDate(card.tentative_date);
  }

  statusClass(status: string): string {
    const base = 'dt-status-pill';
    switch (status) {
      case 'Creada':
        return `${base} dt-status-pill--info`;
      case 'En Selección':
        return `${base} dt-status-pill--warning`;
      case 'Lista para entrega':
        return `${base} dt-status-pill--sky`;
      case 'En cola':
        return `${base} dt-status-pill--teal`;
      default:
        return `${base} dt-status-pill--neutral`;
    }
  }

  prevWeek(): void {
    this.weekStart = addDays(this.weekStart, -7);
    this.load();
  }

  nextWeek(): void {
    this.weekStart = addDays(this.weekStart, 7);
    this.load();
  }

  goToday(): void {
    this.today.set(todayIso());
    this.weekStart = mondayOf(this.today());
    this.load();
  }

  retry(): void {
    this.load();
  }

  onDragStarted(): void {
    this.pointerDragged = true;
    this.cardMenu.set(null);
  }

  onDragEnded(): void {
    setTimeout(() => {
      this.pointerDragged = false;
    });
  }

  openCardMenu(event: MouseEvent, card: PlannerCard, currentDate: string | null): void {
    if (this.pointerDragged) return;
    const menuWidth = 240;
    const menuHeight = this.canUpdate() && currentDate ? 124 : 84;
    const pad = 8;
    let x = event.clientX;
    let y = event.clientY;
    if (x + menuWidth > window.innerWidth - pad) x = window.innerWidth - menuWidth - pad;
    if (y + menuHeight > window.innerHeight - pad) y = event.clientY - menuHeight;
    this.cardMenu.set({
      card,
      currentDate,
      x: Math.max(pad, x),
      y: Math.max(pad, y),
    });
  }

  openCustomer(card: PlannerCard): void {
    this.cardMenu.set(null);
    const url = this.router.serializeUrl(
      this.router.createUrlTree(['/customers', 'detail', card.customer_id]),
    );
    window.open(url, '_blank', 'noopener');
  }

  /** Hora de entrega corta («9 am», «2:30 pm»). */
  deliveryTime(card: PlannerCard): string {
    return shortDeliveryTime(card.delivery_time);
  }

  /** Hora de creación corta («12:21 pm»). */
  createdTime(card: PlannerCard): string {
    return shortCreatedTime(card.created_at);
  }

  openOrder(card: PlannerCard): void {
    this.cardMenu.set(null);
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId: card.sales_order_id },
    });
  }

  askMoveNextWeek(card: PlannerCard, currentDate: string): void {
    this.cardMenu.set(null);
    if (!this.canUpdate()) return;
    const target = addDays(currentDate, 7);
    this.dialog
      .open(PlannerMoveWeekDialogComponent, {
        width: '480px',
        maxWidth: '96vw',
        autoFocus: false,
        panelClass: 'plm-modal-panel',
        data: {
          folio: card.folio,
          customerName: card.customer_name,
          weekStart: mondayOf(target),
          initialDate: target,
        },
      })
      .afterClosed()
      .subscribe((date: string | undefined) => {
        if (date) this.moveToDate(card, date);
      });
  }

  /** Color fijo por envío (sale del id): separa a simple vista las órdenes de cada envío. */
  shipmentColor(id: string): string {
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
    return SHIPMENT_COLORS[hash % SHIPMENT_COLORS.length];
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.planner-menu, .order-card')) return;
    this.cardMenu.set(null);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.cardMenu.set(null);
  }

  drop(event: CdkDragDrop<PlannerCard[]>, target: DropTarget): void {
    // Sin esperar al guardado anterior: cada movimiento manda sus listas completas.
    if (!this.canUpdate()) return;
    const sameList = event.previousContainer === event.container;
    if (sameList && (target.date === null || event.previousIndex === event.currentIndex)) {
      return;
    }
    // Una orden en Creada (sin inventario suficiente) no puede ir en un envío.
    const dragged = event.previousContainer.data[event.previousIndex];
    if (target.shipmentId && dragged?.stock_short) {
      this.toast.error(`${dragged.folio} no tiene inventario suficiente: no puede ir en un envío.`);
      return;
    }

    if (sameList) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(
        event.previousContainer.data,
        event.container.data,
        event.previousIndex,
        event.currentIndex,
      );
    }

    const moved = event.container.data[event.currentIndex];
    if (moved) {
      moved.planned_date = target.date;
      moved.planner_shipment_id = target.shipmentId;
    }
    if (target.date === null) event.container.data.sort(compareInbox);

    const lists: (DropTarget & { items: PlannerCard[] })[] = [{ ...target, items: event.container.data }];
    if (!sameList) {
      lists.push({
        ...this.targetOf(event.previousContainer.data, event.previousContainer.id),
        items: event.previousContainer.data,
      });
    }
    this.persist(lists);
    this.refresh();
  }

  /** "+ Envío": crea un envío vacío en el día; luego se edita nombre, unidad y chofer. */
  createShipment(day: DayColumn): void {
    if (!this.canUpdate() || this.saving()) return;
    this.saving.set(true);
    this.planner.createShipment({ planned_date: day.date, billing_branch_id: this.branchId() }).subscribe({
      next: (shipment) => {
        this.saving.set(false);
        const column = this.days().find((item) => item.date === shipment.planned_date) ?? day;
        const group: ShipmentGroup = { shipment, items: [] };
        column.shipments.push(group);
        column.shipments.sort((left, right) => left.shipment.sort_order - right.shipment.sort_order);
        this.refresh();
        // Pedir unidad y chofer de una vez: con eso nace el viaje en Viajes.
        this.editShipment(column, group, column.shipments.indexOf(group));
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(errorMessage(err, 'No se pudo crear el envío.'));
      },
    });
  }

  editShipment(day: DayColumn, group: ShipmentGroup, index: number): void {
    if (!this.canUpdate()) return;
    this.cardMenu.set(null);
    const data: PlannerShipmentDialogData = {
      shipment: group.shipment,
      defaultName: `Envío ${index + 1}`,
      weekDays: this.days().map((item) => item.date),
    };
    this.dialog
      .open<PlannerShipmentDialogComponent, PlannerShipmentDialogData, PlannerShipmentDialogResult>(
        PlannerShipmentDialogComponent,
        {
          width: '480px',
          maxWidth: '96vw',
          autoFocus: false,
          panelClass: 'plm-modal-panel',
          data,
        },
      )
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        if (result.action === 'delete') this.deleteShipment(group);
        else this.updateShipment(day, group, result.payload);
      });
  }

  private updateShipment(
    day: DayColumn,
    group: ShipmentGroup,
    payload: UpdatePlannerShipmentPayload,
  ): void {
    if (!Object.keys(payload).length) return;
    this.saving.set(true);
    this.planner.updateShipment(group.shipment.id, payload).subscribe({
      next: (shipment) => {
        this.saving.set(false);
        if (shipment.planned_date !== day.date) {
          // Cambió de día: sus órdenes se van con él; se vuelve a leer la semana.
          this.toast.success(`El envío quedó el ${weekdayName(shipment.planned_date)} ${formatCompactBusinessDate(shipment.planned_date)}`);
          this.load();
          return;
        }
        group.shipment = shipment;
        this.refresh();
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(errorMessage(err, 'No se pudo guardar el envío.'));
      },
    });
  }

  private deleteShipment(group: ShipmentGroup): void {
    if (this.isLocked(group)) return;
    this.saving.set(true);
    this.planner.deleteShipment(group.shipment.id).subscribe({
      next: () => {
        this.saving.set(false);
        // Las órdenes quedan sueltas en el día; se relee para tomar su orden real.
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(errorMessage(err, 'No se pudo borrar el envío.'));
      },
    });
  }

  private load(): void {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.error.set('');
    this.planner.getWeek(this.weekStart, this.branchId()).subscribe({
      next: (week) => {
        if (seq !== this.loadSeq) return;
        this.weekStart = week.week_start;
        this.weekLabel.set(formatWeekRange(week.week_start, week.week_end));
        this.outsideCount.set(week.outside_count);
        this.shipmentsEnabled.set(!!week.shipments_enabled);
        this.inbox.set(week.unscheduled.map((card) => ({ ...card })));
        this.days.set(buildColumns(week));
        this.loading.set(false);
      },
      error: () => {
        if (seq !== this.loadSeq) return;
        this.loading.set(false);
        this.error.set('No se pudo cargar la semana.');
      },
    });
  }

  private persist(lists: (DropTarget & { items: PlannerCard[] })[]): void {
    const withShipments = this.shipmentsEnabled();
    const placements: PlannerPlacementUpdate[] = [];
    for (const list of lists) {
      list.items.forEach((card, index) => {
        card.planned_date = list.date;
        card.sort_order = index;
        const placement: PlannerPlacementUpdate = {
          sales_order_id: card.sales_order_id,
          planned_date: list.date,
          sort_order: index,
        };
        if (withShipments) {
          card.planner_shipment_id = list.shipmentId;
          placement.planner_shipment_id = list.shipmentId;
        }
        placements.push(placement);
      });
    }
    if (!placements.length) return;

    this.saving.set(true);
    this.planner.savePlacements(placements).subscribe({
      next: () => this.saving.set(false),
      error: () => {
        this.saving.set(false);
        this.toast.error('No se pudo guardar el acomodo.');
        this.load();
      },
    });
  }

  private moveToDate(card: PlannerCard, target: string): void {
    this.removeCard(card);
    card.planned_date = target;
    const placement: PlannerPlacementUpdate = {
      sales_order_id: card.sales_order_id,
      planned_date: target,
      sort_order: 1000,
    };
    if (this.shipmentsEnabled()) {
      // En la otra semana queda suelta en el día.
      card.planner_shipment_id = null;
      placement.planner_shipment_id = null;
    }
    this.saving.set(true);
    this.planner.savePlacements([placement]).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success(`Quedó el ${weekdayName(target)} ${formatCompactBusinessDate(target)}`);
      },
      error: () => {
        this.saving.set(false);
        this.toast.error('No se pudo mover la orden.');
        this.load();
      },
    });
  }

  private removeCard(card: PlannerCard): void {
    const keep = (item: PlannerCard) => item.sales_order_id !== card.sales_order_id;
    this.inbox.set(this.inbox().filter(keep));
    this.days.set(
      this.days().map((day) => ({
        ...day,
        items: day.items.filter(keep),
        shipments: day.shipments.map((group) => ({ ...group, items: group.items.filter(keep) })),
      })),
    );
  }

  /** Publica copias de las listas para que la plantilla vea los cambios hechos en sitio. */
  private refresh(): void {
    this.inbox.set([...this.inbox()]);
    this.days.set([...this.days()]);
  }

  private targetOf(items: PlannerCard[], containerId?: string): DropTarget {
    if (items === this.inbox() || containerId === 'planner-inbox') return { date: null, shipmentId: null };
    for (const day of this.days()) {
      if (day.items === items) return { date: day.date, shipmentId: null };
      const group = day.shipments.find((item) => item.items === items);
      if (group) return { date: day.date, shipmentId: group.shipment.id };
    }
    if (containerId?.startsWith('planner-ship-')) {
      const id = containerId.slice('planner-ship-'.length);
      for (const day of this.days()) {
        if (day.shipments.some((group) => group.shipment.id === id)) return { date: day.date, shipmentId: id };
      }
    }
    if (containerId?.startsWith('planner-')) {
      const date = containerId.slice('planner-'.length);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return { date, shipmentId: null };
    }
    return { date: null, shipmentId: null };
  }
}

/** Arma las columnas; con envíos activos reparte las órdenes del día entre sus envíos. */
function buildColumns(week: PlannerWeek): DayColumn[] {
  const enabled = !!week.shipments_enabled;
  return week.days.map((day) => {
    const cards = day.items.map((card) => ({ ...card }));
    if (!enabled) return { date: day.date, items: cards, shipments: [] };
    const groups: ShipmentGroup[] = [...(day.shipments ?? [])]
      .sort((left, right) => left.sort_order - right.sort_order)
      .map((shipment) => ({ shipment: { ...shipment }, items: [] }));
    const byId = new Map(groups.map((group) => [group.shipment.id, group]));
    const loose: PlannerCard[] = [];
    for (const card of cards) {
      const group = card.planner_shipment_id ? byId.get(card.planner_shipment_id) : undefined;
      if (group) group.items.push(card);
      else loose.push(card);
    }
    return { date: day.date, items: loose, shipments: groups };
  });
}

function errorMessage(err: unknown, fallback: string): string {
  const message = (err as { error?: { message?: string | string[] } })?.error?.message;
  if (Array.isArray(message)) return message[0] || fallback;
  return message || fallback;
}

function compareInbox(left: PlannerCard, right: PlannerCard): number {
  const leftDate = left.tentative_date ?? '9999-99-99';
  const rightDate = right.tentative_date ?? '9999-99-99';
  if (leftDate !== rightDate) return leftDate < rightDate ? -1 : 1;
  return left.folio.localeCompare(right.folio, 'es');
}

const COL_WIDTHS_KEY = 'planner-col-widths';

function readColWidths(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(COL_WIDTHS_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function saveColWidths(widths: Record<string, number>): void {
  try {
    localStorage.setItem(COL_WIDTHS_KEY, JSON.stringify(widths));
  } catch {
    /* sin almacenamiento: el ancho dura solo esta sesión */
  }
}
