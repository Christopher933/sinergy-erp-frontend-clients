import { CdkDragDrop, CdkDropList, CdkDropListGroup, CdkDrag, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { Component, OnInit, signal } from '@angular/core';
import { LucideAngularModule, ChevronLeft, ChevronRight } from 'lucide-angular';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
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
} from '../../utils/planner-week.util';

interface DayColumn {
  date: string;
  items: PlannerCard[];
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
  readonly canUpdate = signal(false);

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

  constructor(
    private readonly planner: PlannerService,
    private readonly auth: AuthService,
    private readonly toast: ToastService,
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
