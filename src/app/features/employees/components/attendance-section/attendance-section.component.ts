import { ChangeDetectionStrategy, Component, Input, OnChanges, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AttendanceService } from '../../services/attendance.service';
import { AttendanceDay } from '../../models/attendance.model';
import { localDateOf, time12h, workedLabel } from '../../utils/attendance.util';

/**
 * Últimas checadas del reloj de un empleado (por día: entrada, salida, tiempo y todas las horas).
 * Se usa en la ficha del empleado (source 'employee') y en su portal (source 'portal').
 */
@Component({
  selector: 'app-attendance-section',
  standalone: true,
  imports: [DatePipe, RouterLink],
  templateUrl: './attendance-section.component.html',
  styleUrls: ['./attendance-section.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceSectionComponent implements OnChanges {
  private readonly api = inject(AttendanceService);

  @Input() source: 'employee' | 'portal' = 'employee';
  @Input() employeeId = '';
  /** Liga a la pestaña Checadas completa (solo quien ve a todos los empleados). */
  @Input() showAllLink = false;

  /** Días hacia atrás que se muestran. */
  readonly rangeDays = 30;
  readonly loading = signal(false);
  readonly days = signal<AttendanceDay[]>([]);
  readonly error = signal(false);
  readonly expanded = signal(false);
  readonly visibleDays = computed(() => (this.expanded() ? this.days() : this.days().slice(0, 7)));

  readonly localDate = localDateOf;
  readonly time12h = time12h;
  readonly worked = workedLabel;

  ngOnChanges(): void {
    this.load();
  }

  load(): void {
    if (this.source === 'employee' && !this.employeeId) return;
    this.loading.set(true);
    this.error.set(false);
    const req =
      this.source === 'portal'
        ? this.api.getMyAttendance(this.rangeDays)
        : this.api.getEmployeeAttendance(this.employeeId, this.rangeDays);
    req.subscribe({
      next: (res) => {
        this.days.set(res.data ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.days.set([]);
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  toggle(): void {
    this.expanded.update((v) => !v);
  }
}
