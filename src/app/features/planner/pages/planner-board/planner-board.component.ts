import { CdkDragDrop, CdkDropList, CdkDropListGroup, CdkDrag, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { Component, HostListener, OnInit, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { LucideAngularModule, ChevronLeft, ChevronRight, CalendarDays, ExternalLink, FileText } from 'lucide-angular';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import { PlannerMoveWeekDialogComponent } from '../../components/planner-move-week-dialog/planner-move-week-dialog.component';
import { PLANNER_PERMISSIONS } from '../../config/permissions.config';
import { PlannerCard, PlannerPlacementUpdate } from '../../models/planner.model';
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

interface DayColumn {
  date: string;
  items: PlannerCard[];
}

interface CardMenu {
  card: PlannerCard;
  currentDate: string | null;
  x: number;
  y: number;
}

@Component({
  selector: 'app-planner-board',
  standalone: true,
  imports: [CdkDropListGroup, CdkDropList, CdkDrag, LucideAngularModule, SpinnerComponent],
  templateUrl: './planner-board.component.html',
  styleUrl: './planner-board.component.scss',
})
export class PlannerBoardComponent implements OnInit {
  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;
  readonly ExternalLink = ExternalLink;
  readonly FileText = FileText;
  readonly CalendarDays = CalendarDays;
  readonly canUpdate = signal(false);
  readonly cardMenu = signal<CardMenu | null>(null);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly outsideCount = signal(0);
  readonly weekLabel = signal('');
  readonly today = signal(todayIso());
  readonly renderTick = signal(0);

  inboxItems: PlannerCard[] = [];
  days: DayColumn[] = [];
  private weekStart = mondayOf(todayIso());
  private loadSeq = 0;
  private pointerDragged = false;

  constructor(
    private readonly planner: PlannerService,
    private readonly auth: AuthService,
    private readonly toast: ToastService,
    private readonly dialog: MatDialog,
    private readonly router: Router,
  ) {
    this.canUpdate.set(this.auth.hasPermission(PLANNER_PERMISSIONS.update));
  }

  ngOnInit(): void {
    this.load();
  }

  weekday(date: string): string {
    return weekdayLabel(date);
  }

  dayNum(date: string): number {
    return dayNumber(date);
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

  drop(event: CdkDragDrop<PlannerCard[]>, plannedDate: string | null): void {
    if (!this.canUpdate() || this.saving()) return;
    const sameList = event.previousContainer === event.container;
    if (sameList && (plannedDate === null || event.previousIndex === event.currentIndex)) {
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
    if (moved) moved.planned_date = plannedDate;
    if (plannedDate === null) this.inboxItems.sort(compareInbox);

    const lists: { date: string | null; items: PlannerCard[] }[] = [
      { date: plannedDate, items: event.container.data },
    ];
    if (!sameList) {
      lists.push({
        date: this.dateOf(event.previousContainer.data, event.previousContainer.id),
        items: event.previousContainer.data,
      });
    }
    this.persist(lists);
    this.renderTick.update((value) => value + 1);
  }

  private load(): void {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.error.set('');
    this.planner.getWeek(this.weekStart).subscribe({
      next: (week) => {
        if (seq !== this.loadSeq) return;
        this.weekStart = week.week_start;
        this.weekLabel.set(formatWeekRange(week.week_start, week.week_end));
        this.outsideCount.set(week.outside_count);
        this.inboxItems = week.unscheduled.map((card) => ({ ...card }));
        this.days = week.days.map((day) => ({
          date: day.date,
          items: day.items.map((card) => ({ ...card })),
        }));
        this.loading.set(false);
        this.renderTick.update((value) => value + 1);
      },
      error: () => {
        if (seq !== this.loadSeq) return;
        this.loading.set(false);
        this.error.set('No se pudo cargar la semana.');
      },
    });
  }

  private persist(lists: { date: string | null; items: PlannerCard[] }[]): void {
    const placements: PlannerPlacementUpdate[] = [];
    for (const list of lists) {
      list.items.forEach((card, index) => {
        card.planned_date = list.date;
        card.sort_order = index;
        placements.push({
          sales_order_id: card.sales_order_id,
          planned_date: list.date,
          sort_order: index,
        });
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
    this.saving.set(true);
    this.planner
      .savePlacements([{ sales_order_id: card.sales_order_id, planned_date: target, sort_order: 1000 }])
      .subscribe({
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
    this.inboxItems = this.inboxItems.filter((item) => item.sales_order_id !== card.sales_order_id);
    this.days = this.days.map((day) => ({
      ...day,
      items: day.items.filter((item) => item.sales_order_id !== card.sales_order_id),
    }));
    this.renderTick.update((value) => value + 1);
  }

  private dateOf(items: PlannerCard[], containerId?: string): string | null {
    if (items === this.inboxItems || containerId === 'planner-inbox') return null;
    const match = this.days.find((day) => day.items === items)?.date;
    if (match) return match;
    if (containerId?.startsWith('planner-')) {
      const date = containerId.slice('planner-'.length);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    }
    return null;
  }
}

function compareInbox(left: PlannerCard, right: PlannerCard): number {
  const leftDate = left.tentative_date ?? '9999-99-99';
  const rightDate = right.tentative_date ?? '9999-99-99';
  if (leftDate !== rightDate) return leftDate < rightDate ? -1 : 1;
  return left.folio.localeCompare(right.folio, 'es');
}
