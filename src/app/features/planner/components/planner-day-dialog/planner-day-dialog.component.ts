import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
  transferArrayItem,
} from '@angular/cdk/drag-drop';
import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Clock, Lock, LucideAngularModule, TriangleAlert, Truck, UserRound, X } from 'lucide-angular';
import { shortCreatedTime, shortDeliveryTime } from '../../utils/planner-time.util';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { PlannerCard, PlannerShipmentCard } from '../../models/planner.model';
import { PlannerInvoiceBadgeComponent } from '../planner-invoice-badge/planner-invoice-badge.component';
import { ShipmentCrew, shipmentCrew, shipmentTripHint } from '../../utils/planner-crew.util';

export interface PlannerDayDialogData {
  /** Título del día, p. ej. «Jueves Dic 10 26». */
  title: string;
  /** Día (YYYY-MM-DD) al que pertenecen los envíos. */
  date: string;
  /** `items` son los mismos arreglos del tablero; `color` el mismo del envío; `locked` si el viaje ya salió. */
  shipments: { shipment: PlannerShipmentCard; items: PlannerCard[]; color?: string; locked?: boolean }[];
  loose: PlannerCard[];
  canUpdate: boolean;
  /** Guarda el movimiento con la lógica del tablero. */
  drop: (event: CdkDragDrop<PlannerCard[]>, target: { date: string | null; shipmentId: string | null }) => void;
}

interface DayBlock {
  key: string;
  crew: ShipmentCrew | null;
  hint: string;
  color: string;
  pending: boolean;
  locked: boolean;
  /** Estado del viaje (para el candado). */
  status: string;
  shipmentId: string | null;
  items: PlannerCard[];
}

/** Acomodo de los envíos por día (columnas con llaves de envío), guardado en este equipo. */
const LAYOUT_KEY = 'planner.day_layout';
const LAYOUT_MAX_DAYS = 40;
/** Ancho de una columna de la hoja (bloque de 250px + separación). */
const COLUMN_WIDTH = 262;

function readLayouts(): Record<string, string[][]> {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLayout(date: string, columns: string[][]): void {
  try {
    const layouts = readLayouts();
    delete layouts[date];
    layouts[date] = columns;
    // Solo se guardan los días más recientes.
    const dates = Object.keys(layouts);
    for (const old of dates.slice(0, Math.max(0, dates.length - LAYOUT_MAX_DAYS))) delete layouts[old];
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(layouts));
  } catch {
    /* Sin almacenamiento: el acomodo dura mientras esté abierta. */
  }
}

/**
 * Vista del día a pantalla completa, como la hoja de control de logística: bloques por
 * envío (unidad y chofer arriba) con sus pedidos. Mismo estilo que las tarjetas del
 * planificador: folio, estado y «F» si está facturada.
 * - Los pedidos se arrastran entre envíos igual que en el tablero.
 * - Los envíos se acomodan como notas (arrastrando su encabezado): uno debajo de otro,
 *   en la columna que se quiera. El acomodo se guarda por día en este equipo.
 */
@Component({
  selector: 'app-planner-day-dialog',
  standalone: true,
  imports: [LucideAngularModule, PlannerInvoiceBadgeComponent, CdkDropList, CdkDrag, CdkDragHandle],
  templateUrl: './planner-day-dialog.component.html',
  styleUrl: './planner-day-dialog.component.scss',
})
export class PlannerDayDialogComponent {
  readonly X = X;
  readonly Truck = Truck;
  readonly UserRound = UserRound;
  readonly Lock = Lock;

  readonly data = inject<PlannerDayDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<PlannerDayDialogComponent>);
  private readonly dialog = inject(MatDialog);

  readonly blocks = computed<DayBlock[]>(() => {
    const blocks: DayBlock[] = this.data.shipments.map((group, index) => ({
      key: group.shipment.id,
      crew: shipmentCrew(group.shipment, index),
      hint: shipmentTripHint(group.shipment),
      color: group.color || '#6366f1',
      pending: !group.shipment.shipping_id,
      locked: !!group.locked,
      status: group.shipment.shipping_status || '',
      shipmentId: group.shipment.id,
      items: group.items,
    }));
    // «Sin envío» siempre visible para poder soltar ahí.
    blocks.push({
      key: 'loose',
      crew: null,
      hint: '',
      color: '#94a3b8',
      pending: false,
      locked: false,
      status: '',
      shipmentId: null,
      items: this.data.loose,
    });
    return blocks;
  });

  readonly blockMap = computed(() => new Map(this.blocks().map((block) => [block.key, block])));
  /** Las listas de pedidos solo se conectan entre ellas (no con las columnas de envíos). */
  readonly orderListIds = computed(() => this.blocks().map((block) => 'pdd-' + block.key));

  private readonly viewportWidth = signal(window.innerWidth);
  readonly columnCount = computed(() => Math.max(1, Math.floor((this.viewportWidth() - 24) / COLUMN_WIDTH)));
  /** Columnas de la hoja con las llaves de los envíos, de arriba abajo. */
  readonly columns = signal<string[][]>([]);
  readonly columnIds = computed(() => this.columns().map((_, index) => 'pdd-col-' + index));

  readonly orderCount = computed(() => this.blocks().reduce((sum, block) => sum + block.items.length, 0));
  readonly invoicedCount = computed(() =>
    this.blocks().reduce((sum, block) => sum + block.items.filter((card) => card.invoice).length, 0),
  );

  /** Tras arrastrar no se abre la orden con el clic que suelta la tarjeta. */
  private dragged = false;

  constructor() {
    this.columns.set(this.buildColumns(readLayouts()[this.data.date]));
  }

  @HostListener('window:resize')
  onResize(): void {
    const before = this.columnCount();
    this.viewportWidth.set(window.innerWidth);
    if (this.columnCount() !== before) this.columns.set(this.buildColumns(this.columns()));
  }

  /**
   * Respeta el acomodo guardado; los envíos que no estén ahí van a la columna más corta.
   * Si ahora caben menos columnas, las sobrantes se juntan en la última.
   */
  private buildColumns(saved?: string[][]): string[][] {
    const count = this.columnCount();
    const valid = new Set(this.blocks().map((block) => block.key));
    const columns: string[][] = Array.from({ length: count }, () => []);
    const placed = new Set<string>();
    (saved ?? []).forEach((column, index) => {
      const target = columns[Math.min(index, count - 1)];
      for (const key of column) {
        if (valid.has(key) && !placed.has(key)) {
          target.push(key);
          placed.add(key);
        }
      }
    });
    const height = (column: string[]) =>
      column.reduce((sum, key) => sum + (this.blockMap().get(key)?.items.length ?? 0) + 2, 0);
    for (const block of this.blocks()) {
      if (placed.has(block.key)) continue;
      const shortest = columns.reduce((best, column) => (height(column) < height(best) ? column : best), columns[0]);
      shortest.push(block.key);
    }
    return columns;
  }

  /** Soltar un envío en una columna: queda debajo de (o entre) los demás. */
  onBlockDrop(event: CdkDragDrop<string[]>): void {
    if (event.previousContainer === event.container) {
      if (event.previousIndex === event.currentIndex) return;
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(event.previousContainer.data, event.container.data, event.previousIndex, event.currentIndex);
    }
    const next = this.columns().map((column) => [...column]);
    this.columns.set(next);
    saveLayout(this.data.date, next);
  }

  /** Vuelve al acomodo automático (por tamaño). */
  resetLayout(): void {
    this.columns.set(this.buildColumns());
    saveLayout(this.data.date, this.columns());
  }

  readonly Clock = Clock;
  readonly TriangleAlert = TriangleAlert;

  /** Hora de entrega corta («9 am», «2:30 pm»). */
  deliveryTime(card: { delivery_time?: string | null }): string {
    return shortDeliveryTime(card.delivery_time);
  }

  /** Hora de creación corta («12:21 pm»): es la que acomoda. */
  createdTime(card: { created_at?: string | null }): string {
    return shortCreatedTime(card.created_at);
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

  onDragStarted(): void {
    this.dragged = true;
  }

  onDragEnded(): void {
    setTimeout(() => (this.dragged = false));
  }

  onDrop(event: CdkDragDrop<PlannerCard[]>, block: DayBlock): void {
    this.data.drop(event, { date: this.data.date, shipmentId: block.shipmentId });
  }

  openOrder(card: PlannerCard): void {
    if (this.dragged) return;
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId: card.sales_order_id },
    });
  }

  close(): void {
    this.ref.close();
  }
}
