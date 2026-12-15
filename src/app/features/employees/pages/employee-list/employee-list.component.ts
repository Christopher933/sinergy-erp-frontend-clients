import { AfterViewInit, Component, ElementRef, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { CommonModule, formatDate } from '@angular/common';
import { parseApiDateTime } from '../../../../core/utils/api-datetime.util';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { LucideAngularModule, ChevronRight, Search, X } from 'lucide-angular';
import { TabItem } from '../../../../core/components/tab/tab.component';
import { AuthService } from '../../../../core/services/auth.service';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { EmployeeService } from '../../services/employee.service';
import { MobileFilterSheetComponent } from '../../../../core/components/mobile-filter-sheet/mobile-filter-sheet.component';
import {
  Employee,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  OvertimePolicy,
  OvertimeRequest,
  OvertimeStatus,
  canCorrectLeaveRequest,
  getLeaveStatusLabel,
  getLeaveTypeLabel,
  getOvertimeStatusLabel,
} from '../../models/employee.model';
import { EMPLOYEE_PERMISSIONS } from '../../config/permissions.config';
import { LeaveReviewDialogComponent } from '../../components/leave-review-dialog/leave-review-dialog.component';
import { LeaveRequestDialogComponent } from '../../components/leave-request-dialog/leave-request-dialog.component';
import { SickLeaveRequestDialogComponent } from '../../components/sick-leave-request-dialog/sick-leave-request-dialog.component';
import { OvertimeReviewDialogComponent } from '../../components/overtime-review-dialog/overtime-review-dialog.component';
import {
  formatOvertimeDate,
  formatOvertimeHours,
  formatOvertimeMoney,
  formatOvertimeWhen,
} from '../../utils/overtime.util';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';

type EmployeeTabId = 'employees' | 'requests' | 'overtime';
type TableColumn = { prop: string; width: number; when?: () => boolean };
type FilterChip = { type: string; label: string };

const LEAVE_STATUS_CHIP: Record<string, string> = {
  pending: 'Pendientes',
  approved: 'Aprobadas',
  rejected: 'Rechazadas',
  cancelled: 'Canceladas',
};

const LEAVE_TYPE_CHIP: Record<string, string> = {
  vacation: 'Vacaciones',
  absence: 'Faltas',
  sick_leave: 'Incapacidad médica',
  permit: 'Permisos',
};

const OVERTIME_STATUS_CHIP: Record<string, string> = {
  pending: 'Pendientes',
  approved: 'Aprobadas',
  rejected: 'Rechazadas',
  paid: 'Pagadas',
};

@Component({
  selector: 'app-employee-list',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, EmptyStageComponent, MobileFilterSheetComponent],
  templateUrl: './employee-list.component.html',
  styleUrls: ['./employee-list.component.scss'],
})
export class EmployeeListComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('mobileSentinel') set mobileSentinel(ref: ElementRef<HTMLElement> | undefined) {
    this.observeMobileSentinel(ref);
  }
  readonly permissions = EMPLOYEE_PERMISSIONS;
  readonly getLeaveTypeLabel = getLeaveTypeLabel;
  readonly getLeaveStatusLabel = getLeaveStatusLabel;
  readonly canCorrectLeaveRequest = canCorrectLeaveRequest;
  readonly getOvertimeStatusLabel = getOvertimeStatusLabel;
  readonly formatOvertimeDate = formatOvertimeDate;
  readonly formatOvertimeHours = formatOvertimeHours;
  readonly formatOvertimeMoney = formatOvertimeMoney;
  readonly formatOvertimeWhen = formatOvertimeWhen;
  readonly X = X;
  readonly SearchIcon = Search;
  readonly ChevronRight = ChevronRight;

  /** Optional columns per tab, dropped in this order when the table runs out of room. */
  private static readonly COLLAPSE_ORDER: Record<EmployeeTabId, string[]> = {
    employees: ['seniority'],
    requests: ['days', 'type'],
    overtime: ['reviewer', 'schedule', 'payment', 'reason'],
  };

  /** Rendered cells come out wider than the configured widths (padding, badges). */
  private static readonly RENDER_SLACK = 1.14;

  private readonly host = inject(ElementRef<HTMLElement>);
  private resizeObserver?: ResizeObserver;
  private bodyWidth = 0;
  readonly hiddenColumns = signal<ReadonlySet<string>>(new Set());

  private readonly tableColumns: Record<EmployeeTabId, TableColumn[]> = {
    employees: [
      { prop: 'name', width: 240 },
      { prop: 'seniority', width: 100 },
      { prop: 'vacation', width: 100 },
      { prop: 'requests', width: 190 },
      { prop: 'status', width: 100 },
      { prop: 'go', width: 36 },
    ],
    requests: [
      { prop: 'name', width: 230 },
      { prop: 'type', width: 140 },
      { prop: 'period', width: 200 },
      { prop: 'days', width: 70 },
      { prop: 'status', width: 110 },
      { prop: 'actions', width: 250, when: () => this.canManageLeave || this.canUpdate },
    ],
    overtime: [
      { prop: 'name', width: 210 },
      { prop: 'date', width: 100 },
      { prop: 'schedule', width: 110 },
      { prop: 'hours', width: 90 },
      { prop: 'reason', width: 200 },
      { prop: 'status', width: 110 },
      { prop: 'reviewer', width: 150 },
      { prop: 'payment', width: 120 },
      { prop: 'actions', width: 230, when: () => this.canManageLeave },
    ],
  };

  readonly tabs: TabItem[] = [
    { id: 'employees', title: 'Empleados' },
    { id: 'requests', title: 'Solicitudes' },
    { id: 'overtime', title: 'Horas extras' },
    // Checadas vive en su propia ruta (/employees/attendance).
    { id: 'attendance', title: 'Checadas' },
  ];
  activeTab: EmployeeTabId = 'employees';

  // Employees list state
  employees = signal<Employee[]>([]);
  mobileFeed = signal<Employee[]>([]);
  loading = signal(false);
  loadingMore = signal(false);
  page = signal(1);
  totalPages = signal(1);
  total = signal(0);
  leaveTotal = signal(0);
  overtimeTotal = signal(0);
  readonly limit = 20;
  readonly cardSkeletonSlots = [0, 1, 2, 3, 4];
  private mobileObserver?: IntersectionObserver;
  private mobileSentinelEl?: HTMLElement;

  search = '';
  statusFilter = '';
  departmentFilter = '';
  private searchSubject = new Subject<string>();

  // Leave requests state
  leaveRequests = signal<LeaveRequest[]>([]);
  leaveLoading = signal(false);
  leavePage = signal(1);
  leaveTotalPages = signal(1);
  leaveStatusFilter: LeaveStatus | '' = '';
  leaveTypeFilter: LeaveType | '' = '';

  overtimeRequests = signal<OvertimeRequest[]>([]);
  overtimeLoading = signal(false);
  overtimePage = signal(1);
  overtimeTotalPages = signal(1);
  overtimeStatusFilter: OvertimeStatus | '' = '';
  confirmingPayId: string | null = null;
  payingId: string | null = null;
  savingPolicy = signal(false);
  policyDraft: OvertimePolicy = {
    workday_hours: 8,
    daily_double_hours: 3,
    weekly_double_hours: 9,
    double_multiplier: 2,
    excess_multiplier: 3,
    is_custom: false,
  };
  private policyLoaded = false;

  constructor(
    private employeeService: EmployeeService,
    private dialog: MatDialog,
    private router: Router,
    private auth: AuthService,
    private interceptor: InterceptorService
  ) {}

  ngOnInit(): void {
    this.searchSubject
      .pipe(debounceTime(350), distinctUntilChanged())
      .subscribe(() => {
        this.page.set(1);
        this.loadEmployees();
      });
    this.loadEmployees();
    // Regreso desde Checadas: /employees?tab=requests abre esa pestaña.
    const tab = this.router.parseUrl(this.router.url).queryParams['tab'];
    if (tab === 'requests' || tab === 'overtime') {
      this.onTabChange(tab);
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

  ngAfterViewInit(): void {
    const body = this.host.nativeElement.querySelector('.list-body') as HTMLElement | null;
    if (!body || typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => {
      this.bodyWidth = body.clientWidth;
      this.fitColumns();
    });
    this.resizeObserver.observe(body);
  }

  showColumn(prop: string): boolean {
    return !this.hiddenColumns().has(prop);
  }

  private fitColumns(): void {
    const available = this.bodyWidth;
    if (!available) return;
    const columns = this.tableColumns[this.activeTab].filter((column) => !column.when || column.when());
    const hidden = new Set<string>();
    const widthOf = () => columns
      .filter((column) => !hidden.has(column.prop))
      .reduce((sum, column) => sum + column.width, 0) * EmployeeListComponent.RENDER_SLACK;
    for (const prop of EmployeeListComponent.COLLAPSE_ORDER[this.activeTab]) {
      if (widthOf() <= available - 24) break;
      hidden.add(prop);
    }
    const current = this.hiddenColumns();
    if (hidden.size === current.size && [...hidden].every((prop) => current.has(prop))) return;
    this.hiddenColumns.set(hidden);
  }

  onTabChange(tabId: string): void {
    if (tabId === 'attendance') {
      this.router.navigate(['/employees/attendance']);
      return;
    }
    this.activeTab = tabId as EmployeeTabId;
    this.fitColumns();
    if (tabId === 'requests' && this.leaveRequests().length === 0) {
      this.loadLeaveRequests();
    }
    if (tabId === 'overtime') {
      this.loadOvertimeRequests();
      if (!this.policyLoaded) {
        this.loadOvertimePolicy();
      }
    }
  }

  // ── Employees ──────────────────────────────────────────────────────────────

  ngOnDestroy(): void {
    this.mobileObserver?.disconnect();
    this.resizeObserver?.disconnect();
  }

  get employeeChips(): FilterChip[] {
    const chips: FilterChip[] = [];
    if (this.search.trim()) chips.push({ type: 'search', label: `Búsqueda: ${this.search.trim()}` });
    if (this.departmentFilter.trim()) chips.push({ type: 'department', label: `Departamento: ${this.departmentFilter.trim()}` });
    if (this.statusFilter) chips.push({ type: 'status', label: this.statusFilter === 'active' ? 'Activos' : 'Inactivos' });
    return chips;
  }

  removeEmployeeChip(type: string): void {
    if (type === 'search') {
      this.onSearchChange('');
      return;
    }
    if (type === 'department') this.departmentFilter = '';
    if (type === 'status') this.statusFilter = '';
    this.onFilterChange();
  }

  clearEmployeeFilters(): void {
    const hadSearch = !!this.search;
    this.departmentFilter = '';
    this.statusFilter = '';
    if (hadSearch) {
      this.onSearchChange('');
    } else {
      this.onFilterChange();
    }
  }

  get leaveChips(): FilterChip[] {
    const chips: FilterChip[] = [];
    if (this.leaveStatusFilter) chips.push({ type: 'status', label: LEAVE_STATUS_CHIP[this.leaveStatusFilter] ?? this.leaveStatusFilter });
    if (this.leaveTypeFilter) chips.push({ type: 'type', label: LEAVE_TYPE_CHIP[this.leaveTypeFilter] ?? this.leaveTypeFilter });
    return chips;
  }

  removeLeaveChip(type: string): void {
    if (type === 'status') this.leaveStatusFilter = '';
    if (type === 'type') this.leaveTypeFilter = '';
    this.onLeaveFilterChange();
  }

  clearLeaveFilters(): void {
    this.leaveStatusFilter = '';
    this.leaveTypeFilter = '';
    this.onLeaveFilterChange();
  }

  get overtimeChips(): FilterChip[] {
    return this.overtimeStatusFilter
      ? [{ type: 'status', label: OVERTIME_STATUS_CHIP[this.overtimeStatusFilter] ?? this.overtimeStatusFilter }]
      : [];
  }

  clearOvertimeFilters(): void {
    this.overtimeStatusFilter = '';
    this.onOvertimeFilterChange();
  }

  get employeeFilterCount(): number {
    return Number(!!this.departmentFilter.trim()) + Number(!!this.statusFilter);
  }

  get leaveFilterCount(): number {
    return Number(!!this.leaveStatusFilter) + Number(!!this.leaveTypeFilter);
  }

  loadEmployees(append = false): void {
    if (append) {
      if (this.loadingMore() || this.loading() || this.page() >= this.totalPages()) {
        return;
      }
      this.loadingMore.set(true);
      this.page.update((p) => p + 1);
    } else {
      this.loading.set(true);
      this.loadingMore.set(false);
    }

    this.employeeService
      .getEmployees(
        {
          search: this.search || undefined,
          status: this.statusFilter || undefined,
          department: this.departmentFilter || undefined,
        },
        { page: this.page(), limit: this.limit }
      )
      .subscribe({
        next: (res) => {
          const rows = res.data ?? [];
          this.employees.set(append ? [...this.employees(), ...rows] : rows);
          this.mobileFeed.set(append ? [...this.mobileFeed(), ...rows] : rows);
          this.total.set(res.total ?? 0);
          this.totalPages.set(res.totalPages ?? 1);
          this.loading.set(false);
          this.loadingMore.set(false);
          queueMicrotask(() => this.continueMobileLoadIfVisible());
        },
        error: (error) => {
          this.loading.set(false);
          this.loadingMore.set(false);
          this.interceptor.openSnackbar({
            type: 'error',
            title: 'Error',
            message: error?.message || 'No se pudieron cargar los empleados',
          });
        },
      });
  }

  loadMoreMobile(): void {
    this.loadEmployees(true);
  }

  onSearchChange(value: string): void {
    this.search = value;
    this.searchSubject.next(value);
  }

  onFilterChange(): void {
    this.page.set(1);
    this.loadEmployees();
  }

  prevPage(): void {
    if (this.page() > 1) {
      this.page.update((p) => p - 1);
      this.loadEmployees();
    }
  }

  nextPage(): void {
    if (this.page() < this.totalPages()) {
      this.page.update((p) => p + 1);
      this.loadEmployees();
    }
  }

  openEmployee(employee: Employee): void {
    this.router.navigate(['/employees', employee.id]);
  }

  openEmployeeId(id: string): void {
    if (!id) return;
    this.router.navigate(['/employees', id]);
  }

  fullName(item: { first_name?: string | null; last_name?: string | null; email?: string | null }): string {
    const name = `${item.first_name ?? ''} ${item.last_name ?? ''}`.trim();
    return name || item.email || 'Empleado';
  }

  /** Tono de lp-status (tarjeta móvil) para estados de empleado y solicitudes. */
  statusTone(status: string | null | undefined): 'good' | 'warn' | 'bad' | 'info' | 'neutral' {
    const tones: Record<string, 'good' | 'warn' | 'bad' | 'info' | 'neutral'> = {
      active: 'good',
      approved: 'good',
      inactive: 'bad',
      rejected: 'bad',
      pending: 'warn',
      paid: 'info',
    };
    return tones[status ?? ''] ?? 'neutral';
  }

  /** Fecha corta del estándar ('MMM d yy') sin desplazar fechas de calendario por UTC. */
  shortDate(value: string | null | undefined): string {
    const date = parseApiDateTime(value);
    return date ? formatDate(date, 'MMM d yy', 'en-US') : '—';
  }

  /** Línea gris de la tarjeta de horas extras: horario · motivo · autorización · pago. */
  overtimeCardMeta(req: OvertimeRequest): string {
    const parts: string[] = [`${req.start_time} – ${req.end_time}`];
    if (req.reason) parts.push(req.reason);
    if (req.reviewer_name) parts.push(`Autorizó ${req.reviewer_name}`);
    if (req.status === 'paid') parts.push(`Pagado ${this.formatOvertimeMoney(req.paid_amount)}`);
    return parts.join(' · ');
  }

  initials(item: { first_name?: string; last_name?: string; email?: string }): string {
    const first = item.first_name?.trim().charAt(0) ?? '';
    const last = item.last_name?.trim().charAt(0) ?? '';
    return (`${first}${last}`.toUpperCase() || item.email?.charAt(0)?.toUpperCase() || '?');
  }

  // ── Leave requests (RH) ─────────────────────────────────────────────────────

  loadLeaveRequests(): void {
    this.leaveLoading.set(true);
    this.employeeService
      .getAllLeaveRequests(
        { status: this.leaveStatusFilter, type: this.leaveTypeFilter },
        { page: this.leavePage(), limit: this.limit }
      )
      .subscribe({
        next: (res) => {
          this.leaveRequests.set(res.data ?? []);
          this.leaveTotalPages.set(res.totalPages ?? 1);
          this.leaveTotal.set(res.total ?? 0);
          this.leaveLoading.set(false);
        },
        error: (error) => {
          this.leaveLoading.set(false);
          this.interceptor.openSnackbar({
            type: 'error',
            title: 'Error',
            message: error?.message || 'No se pudieron cargar las solicitudes',
          });
        },
      });
  }

  onLeaveFilterChange(): void {
    this.leavePage.set(1);
    this.loadLeaveRequests();
  }

  prevLeavePage(): void {
    if (this.leavePage() > 1) {
      this.leavePage.update((p) => p - 1);
      this.loadLeaveRequests();
    }
  }

  nextLeavePage(): void {
    if (this.leavePage() < this.leaveTotalPages()) {
      this.leavePage.update((p) => p + 1);
      this.loadLeaveRequests();
    }
  }

  correct(request: LeaveRequest): void {
    if (request.type === 'sick_leave') {
      this.dialog
        .open(SickLeaveRequestDialogComponent, {
          width: '640px',
          maxWidth: '94vw',
          autoFocus: false,
          panelClass: 'sick-leave-dialog',
          data: {
            source: 'employee',
            employeeId: request.employee_id || request.employee?.id,
            employeeName: this.fullName(request.employee || {}),
            request,
          },
        })
        .afterClosed()
        .subscribe((changed) => {
          if (changed) {
            this.loadLeaveRequests();
          }
        });
      return;
    }
    this.dialog
      .open(LeaveRequestDialogComponent, {
        width: '520px',
        panelClass: 'custom-dialog-container',
        data: {
          employeeId: request.employee_id || request.employee?.id,
          employeeName: this.fullName(request.employee || {}),
          request,
        },
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed) {
          this.loadLeaveRequests();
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
          this.loadLeaveRequests();
        }
      });
  }

  private observeMobileSentinel(ref?: ElementRef<HTMLElement>): void {
    this.mobileObserver?.disconnect();
    this.mobileSentinelEl = ref?.nativeElement;
    if (!this.mobileSentinelEl) {
      return;
    }
    this.mobileObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          this.loadMoreMobile();
        }
      },
      { root: null, rootMargin: '240px', threshold: 0.01 },
    );
    this.mobileObserver.observe(this.mobileSentinelEl);
  }

  private continueMobileLoadIfVisible(): void {
    const el = this.mobileSentinelEl;
    if (!el || this.loadingMore() || this.loading() || this.page() >= this.totalPages()) {
      return;
    }
    if (el.getBoundingClientRect().top < window.innerHeight + 240) {
      this.loadMoreMobile();
    }
  }

  cancel(request: LeaveRequest): void {
    this.employeeService.cancelLeaveRequest(request.id).subscribe({
      next: () => {
        this.interceptor.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Solicitud cancelada',
        });
        this.loadLeaveRequests();
      },
      error: (error) => {
        this.interceptor.openSnackbar({
          type: 'error',
          title: 'Error',
          message: error?.message || 'No se pudo cancelar la solicitud',
        });
      },
    });
  }

  get overtimeFilterCount(): number {
    return Number(!!this.overtimeStatusFilter);
  }

  loadOvertimeRequests(): void {
    this.overtimeLoading.set(true);
    this.confirmingPayId = null;
    this.employeeService
      .getAllOvertimeRequests(this.overtimeStatusFilter, {
        page: this.overtimePage(),
        limit: this.limit,
      })
      .subscribe({
        next: (res) => {
          this.overtimeRequests.set(res.data ?? []);
          this.overtimeTotalPages.set(res.totalPages ?? 1);
          this.overtimeTotal.set(res.total ?? 0);
          this.overtimeLoading.set(false);
        },
        error: (error) => {
          this.overtimeLoading.set(false);
          this.interceptor.openSnackbar({
            type: 'error',
            title: 'Error',
            message: error?.message || 'No se pudieron cargar las horas extras',
          });
        },
      });
  }

  onOvertimeFilterChange(): void {
    this.overtimePage.set(1);
    this.loadOvertimeRequests();
  }

  prevOvertimePage(): void {
    if (this.overtimePage() > 1) {
      this.overtimePage.update((page) => page - 1);
      this.loadOvertimeRequests();
    }
  }

  nextOvertimePage(): void {
    if (this.overtimePage() < this.overtimeTotalPages()) {
      this.overtimePage.update((page) => page + 1);
      this.loadOvertimeRequests();
    }
  }

  reviewOvertime(request: OvertimeRequest): void {
    this.dialog
      .open(OvertimeReviewDialogComponent, {
        width: '560px',
        maxWidth: '94vw',
        autoFocus: false,
        panelClass: 'custom-dialog-container',
        data: { request },
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed) {
          this.loadOvertimeRequests();
        }
      });
  }

  confirmOvertimePay(request: OvertimeRequest): void {
    this.payingId = request.id;
    this.employeeService.markOvertimePaid(request.id).subscribe({
      next: () => {
        this.payingId = null;
        this.confirmingPayId = null;
        this.interceptor.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Horas extras marcadas como pagadas',
        });
        this.loadOvertimeRequests();
      },
      error: (error) => {
        this.payingId = null;
        this.interceptor.openSnackbar({
          type: 'error',
          title: 'Error',
          message: error?.message || 'No se pudo registrar el pago',
        });
      },
    });
  }

  loadOvertimePolicy(): void {
    this.employeeService.getOvertimePolicy().subscribe({
      next: (policy) => {
        this.policyDraft = { ...policy };
        this.policyLoaded = true;
      },
      error: () => {
        this.policyLoaded = true;
      },
    });
  }

  saveOvertimePolicy(): void {
    this.savingPolicy.set(true);
    this.employeeService
      .saveOvertimePolicy({
        workday_hours: Number(this.policyDraft.workday_hours),
        daily_double_hours: Number(this.policyDraft.daily_double_hours),
        weekly_double_hours: Number(this.policyDraft.weekly_double_hours),
        double_multiplier: Number(this.policyDraft.double_multiplier),
        excess_multiplier: Number(this.policyDraft.excess_multiplier),
      }).subscribe({
      next: (policy) => {
        this.policyDraft = { ...policy };
        this.savingPolicy.set(false);
        this.interceptor.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Reglas de pago actualizadas',
        });
      },
      error: (error) => {
        this.savingPolicy.set(false);
        this.interceptor.openSnackbar({
          type: 'error',
          title: 'Error',
          message: error?.message || 'No se pudieron guardar las reglas',
        });
      },
    });
  }
}
