import { AttendanceSectionComponent } from '../../components/attendance-section/attendance-section.component';
import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { AuthService } from '../../../../core/services/auth.service';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { EmployeeService } from '../../services/employee.service';
import {
  Employee,
  LeaveRequest,
  canCorrectLeaveRequest,
  getLeaveStatusLabel,
  getLeaveTypeLabel,
  getPaymentFrequencyLabel,
} from '../../models/employee.model';
import { EMPLOYEE_PERMISSIONS } from '../../config/permissions.config';
import { LeaveRequestDialogComponent } from '../../components/leave-request-dialog/leave-request-dialog.component';
import { LeaveReviewDialogComponent } from '../../components/leave-review-dialog/leave-review-dialog.component';
import { SickLeaveSectionComponent } from '../../components/sick-leave-section/sick-leave-section.component';
import { OvertimeSectionComponent } from '../../components/overtime-section/overtime-section.component';
import { WorkScheduleSectionComponent } from '../../components/work-schedule-section/work-schedule-section.component';
import { UserDetailModalComponent } from '../../../rbac-tenant-ui/components/user-detail-modal/user-detail-modal.component';
import { LucideAngularModule, Pencil, Palmtree, Camera, Plus } from 'lucide-angular';

type InfoTab = 'personal' | 'payroll' | 'schedule';

@Component({
  selector: 'app-employee-detail',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, SickLeaveSectionComponent, OvertimeSectionComponent, WorkScheduleSectionComponent, AttendanceSectionComponent],
  templateUrl: './employee-detail.component.html',
  styleUrls: ['./employee-detail.component.scss'],
})
export class EmployeeDetailComponent implements OnInit {
  readonly permissions = EMPLOYEE_PERMISSIONS;
  readonly getLeaveTypeLabel = getLeaveTypeLabel;
  readonly getLeaveStatusLabel = getLeaveStatusLabel;
  readonly getPaymentFrequencyLabel = getPaymentFrequencyLabel;
  readonly canCorrectLeaveRequest = canCorrectLeaveRequest;
  readonly PencilIcon = Pencil;
  readonly VacationIcon = Palmtree;
  readonly CameraIcon = Camera;
  readonly PlusIcon = Plus;

  readonly infoTabs: ReadonlyArray<{ id: InfoTab; title: string }> = [
    { id: 'personal', title: 'Datos personales' },
    { id: 'payroll', title: 'Nómina' },
    { id: 'schedule', title: 'Horario' },
  ];
  activeInfoTab = signal<InfoTab>('personal');

  employee = signal<Employee | null>(null);
  leaveRequests = signal<LeaveRequest[]>([]);
  otherLeaveRequests = computed(() =>
    this.leaveRequests().filter((request) => request.type !== 'sick_leave')
  );
  pendingCount = computed(
    () => this.leaveRequests().filter((request) => request.status === 'pending').length
  );
  loading = signal(true);
  uploadingPhoto = signal(false);

  private employeeId = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private employeeService: EmployeeService,
    private dialog: MatDialog,
    private auth: AuthService,
    private interceptor: InterceptorService
  ) {}

  ngOnInit(): void {
    this.employeeId = this.route.snapshot.paramMap.get('id') ?? '';
    if (this.employeeId) {
      this.load();
    }
  }

  get canSeeAll(): boolean {
    return this.auth.hasPermission(this.permissions.viewList) || this.auth.hasAdminRole();
  }

  get canManageLeave(): boolean {
    return this.auth.hasPermission(this.permissions.manageLeave) || this.auth.hasAdminRole();
  }

  get canUpdate(): boolean {
    return this.auth.hasPermission(this.permissions.update) || this.auth.hasAdminRole();
  }

  get isOwnRecord(): boolean {
    const emp = this.employee();
    const userId = this.auth.user_info?.sub;
    return !!emp && !!userId && emp.user_id === userId;
  }

  get canRequestLeave(): boolean {
    return this.canUpdate || this.isOwnRecord;
  }

  load(): void {
    this.loading.set(true);
    this.employeeService.getEmployeeById(this.employeeId).subscribe({
      next: (emp) => {
        this.employee.set(emp);
        this.leaveRequests.set(emp.leave_requests ?? []);
        this.loading.set(false);
        if (!emp.leave_requests) {
          this.loadLeaveRequests();
        }
      },
      error: (error) => {
        this.loading.set(false);
        this.interceptor.openSnackbar({
          type: 'error',
          title: 'Error',
          message: error?.message || 'No se pudo cargar el empleado',
        });
      },
    });
  }

  private loadLeaveRequests(): void {
    this.employeeService.getEmployeeLeaveRequests(this.employeeId).subscribe({
      next: (requests) => this.leaveRequests.set(requests),
      error: () => {},
    });
  }

  openEdit(): void {
    const emp = this.employee();
    if (!emp?.user_id || !this.canUpdate) {
      return;
    }
    this.dialog
      .open(UserDetailModalComponent, {
        width: '840px',
        maxWidth: 'calc(100vw - 1rem)',
        maxHeight: '90vh',
        panelClass: 'custom-dialog-container',
        data: {
          user: { id: emp.user_id },
          isNew: false,
          initialTab: 'employee',
        },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result) {
          this.load();
        }
      });
  }

  goBack(): void {
    if (!this.canSeeAll) {
      return;
    }
    this.router.navigate(['/employees']);
  }

  fullName(emp: Employee): string {
    const name = `${emp.first_name ?? ''} ${emp.last_name ?? ''}`.trim();
    return name || emp.email || 'Empleado';
  }

  vacationShare(part: number, whole: number): number {
    const base = Number(whole || 0);
    if (!base) return 0;
    return Math.min(100, Math.round((Number(part || 0) / base) * 100));
  }

  vacationBase(emp: Employee): number {
    return (emp.vacation?.entitled_days ?? 0) + (emp.vacation?.carryover_days ?? 0);
  }

  daysLabel(value: number | null | undefined): string {
    const days = Number(value ?? 0);
    return `${days} ${days === 1 ? 'día' : 'días'}`;
  }

  yearsLabel(value: number | null | undefined): string {
    const years = Number(value ?? 0);
    return `${years} ${years === 1 ? 'año' : 'años'}`;
  }

  employeeStatusLabel(status: string | undefined): string {
    if (status === 'active') return 'Activo';
    if (status === 'inactive') return 'Inactivo';
    return status ?? '';
  }

  /** Tono del punto de estado (.lp-status[data-tone]). */
  leaveTone(status: string | undefined): string {
    switch (status) {
      case 'pending':
        return 'warn';
      case 'rejected':
        return 'bad';
      case 'cancelled':
        return 'neutral';
      default:
        return 'good';
    }
  }

  /** 'YYYY-MM-DD' → '12 mar 2024' sin pasar por UTC (evita el corrimiento de un día). */
  formatDay(value: string | null | undefined): string {
    if (!value) return '—';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) return value;
    const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    const month = months[Number(match[2]) - 1];
    return month ? `${Number(match[3])} ${month} ${match[1]}` : value;
  }

  initials(emp: Employee): string {
    const first = emp.first_name?.trim().charAt(0) ?? '';
    const last = emp.last_name?.trim().charAt(0) ?? '';
    return `${first}${last}`.toUpperCase() || emp.email?.charAt(0)?.toUpperCase() || '?';
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    this.uploadingPhoto.set(true);
    this.employeeService.uploadPhoto(this.employeeId, file).subscribe({
      next: (result) => {
        this.uploadingPhoto.set(false);
        this.employee.update((emp) => (emp ? { ...emp, photo_url: result.photo_url } : emp));
        this.interceptor.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Foto actualizada',
        });
      },
      error: (error) => {
        this.uploadingPhoto.set(false);
        this.interceptor.openSnackbar({
          type: 'error',
          title: 'Error',
          message: error?.message || 'No se pudo subir la foto',
        });
      },
    });
    input.value = '';
  }

  openLeaveRequest(): void {
    const emp = this.employee();
    if (!emp) {
      return;
    }
    this.dialog
      .open(LeaveRequestDialogComponent, {
        width: '520px',
        panelClass: 'custom-dialog-container',
        data: {
          employeeId: emp.id,
          employeeName: this.fullName(emp),
          availableDays: emp.vacation?.available_days,
        },
      })
      .afterClosed()
      .subscribe((created) => {
        if (created) {
          this.load();
        }
      });
  }

  correct(request: LeaveRequest): void {
    const emp = this.employee();
    if (!emp) {
      return;
    }
    this.dialog
      .open(LeaveRequestDialogComponent, {
        width: '520px',
        panelClass: 'custom-dialog-container',
        data: {
          employeeId: emp.id,
          employeeName: this.fullName(emp),
          availableDays: emp.vacation?.available_days,
          request,
        },
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed) {
          this.load();
        }
      });
  }

  review(request: LeaveRequest, decision: 'approved' | 'rejected'): void {
    this.dialog
      .open(LeaveReviewDialogComponent, {
        width: '460px',
        panelClass: 'custom-dialog-container',
        data: { request, decision },
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed) {
          this.load();
        }
      });
  }

  cancel(request: LeaveRequest): void {
    this.employeeService.cancelLeaveRequest(request.id).subscribe({
      next: () => {
        this.interceptor.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Solicitud cancelada',
        });
        this.load();
      },
      error: (error) => {
        this.interceptor.openSnackbar({
          type: 'error',
          title: 'Error',
          message: error?.message || 'No se pudo cancelar',
        });
      },
    });
  }
}
