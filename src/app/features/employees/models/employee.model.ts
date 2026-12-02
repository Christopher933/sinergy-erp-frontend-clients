/**
 * Employees Module Models
 *
 * TypeScript interfaces that mirror the `/tenant/employees` API contract.
 */

export type EmployeeStatus = 'active' | 'inactive';

export type PaymentFrequency = 'weekly' | 'biweekly' | 'monthly';

export type LeaveType = 'vacation' | 'absence' | 'sick_leave' | 'permit';

export type LeaveStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled';

/**
 * Payment frequency options for the user modal / employee form.
 */
export const PAYMENT_FREQUENCY_OPTIONS: ReadonlyArray<{
  value: PaymentFrequency;
  label: string;
}> = [
  { value: 'weekly', label: 'Semanal' },
  { value: 'biweekly', label: 'Quincenal' },
  { value: 'monthly', label: 'Mensual' },
];

/**
 * Leave type options for the leave-request forms.
 */
export const LEAVE_TYPE_OPTIONS: ReadonlyArray<{
  value: LeaveType;
  label: string;
}> = [
  { value: 'vacation', label: 'Vacaciones' },
  { value: 'absence', label: 'Falta' },
  { value: 'permit', label: 'Permiso' },
];

const LEAVE_TYPE_LABELS: Record<string, string> = {
  vacation: 'Vacaciones',
  absence: 'Falta',
  sick_leave: 'Incapacidad médica',
  permission: 'Permiso',
  permit: 'Permiso',
};

/**
 * Vacation summary computed by the backend (Mexican LFT — "Vacaciones dignas").
 */
export interface EmployeeVacationSummary {
  years_of_service: number;
  entitled_days: number;
  /** Días extra / no tomados el año anterior (RH: vacation_carryover_days). */
  carryover_days?: number;
  balance_days?: number;
  taken_days: number;
  pending_days: number;
  available_days: number;
  current_period_start?: string;
}

/**
 * Payroll figures computed by the backend from the monthly salary.
 */
export interface EmployeePayroll {
  monthly_salary: number;
  daily_salary: number;
  biweekly_salary: number;
  weekly_salary: number;
  annual_salary: number;
  integration_factor?: number;
  integrated_daily_salary?: number;
}

/**
 * A single vacation / absence request.
 */
export interface LeaveDocument {
  id: string;
  file_name: string;
  mime_type?: string | null;
  file_size?: number | null;
  url?: string | null;
  created_at?: string;
}

/** Días de incapacidad médica que caen en el año calendario. */
export interface SickLeaveYearSummary {
  year: number;
  approved_days: number;
  pending_days: number;
  request_count: number;
}

export interface LeaveRequest {
  id: string;
  employee_id?: string;
  type: LeaveType;
  status: LeaveStatus;
  start_date: string;
  end_date: string;
  days: number;
  reason?: string;
  is_paid?: boolean;
  count_weekends?: boolean;
  review_notes?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at?: string;
  updated_at?: string;
  documents?: LeaveDocument[];
  /** Present in the RH "all leave requests" view. */
  employee?: {
    id?: string;
    first_name?: string;
    last_name?: string;
    email?: string;
    position?: string;
    photo_url?: string;
  };
}

export interface LeaveRequestCounts {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  cancelled: number;
}

/**
 * HR / payroll profile attached to a user marked as employee.
 * Sent inside the `employee` object of POST/PUT /tenant/users.
 */
export interface EmployeeProfile {
  employee_code?: string;
  rfc?: string;
  curp?: string;
  nss?: string;
  position?: string;
  department?: string;
  hire_date?: string;
  birth_date?: string;
  vacation_carryover_days?: number;
  monthly_salary?: number;
  payment_frequency?: PaymentFrequency;
  bank_name?: string;
  clabe?: string;
  bank_account?: string;
}

/**
 * Full employee record returned by the Employees module endpoints.
 */
export interface Employee extends EmployeeProfile {
  id: string;
  user_id: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  status?: EmployeeStatus | string;
  photo_url?: string | null;
  years_of_service?: number;
  vacation?: EmployeeVacationSummary;
  sick_leave?: SickLeaveYearSummary;
  payroll?: EmployeePayroll;
  work_schedule?: WorkSchedule | null;
  request_counts?: LeaveRequestCounts;
  leave_requests?: LeaveRequest[];
  created_at?: string;
  updated_at?: string;
}

/** Día ISO: 1 lunes … 7 domingo. */
export type WorkWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface WorkScheduleDay {
  weekday: WorkWeekday;
  is_workday: boolean;
  start_time: string | null;
  end_time: string | null;
  hours: number;
}

export interface WorkSchedule {
  days: WorkScheduleDay[];
  weekly_hours: number;
  notes: string | null;
}

export interface UpsertWorkScheduleDto {
  days: Array<{
    weekday: WorkWeekday;
    is_workday: boolean;
    start_time?: string | null;
    end_time?: string | null;
  }>;
  notes?: string | null;
}

/**
 * Filters for the Employees list.
 */
export interface EmployeeFilters {
  search?: string;
  status?: string;
  department?: string;
}

/**
 * Filters for the RH "all leave requests" view.
 */
export interface LeaveRequestFilters {
  status?: LeaveStatus | '';
  type?: LeaveType | '';
}

/**
 * Pagination request params.
 */
export interface PaginationParams {
  page: number;
  limit: number;
}

/**
 * Standard paginated envelope used across the ERP API.
 */
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * Payload for creating a leave request (self-service or on behalf of an employee).
 */
export interface CreateLeaveRequestDto {
  type: LeaveType;
  start_date: string;
  end_date: string;
  reason?: string;
  is_paid?: boolean;
  /** Override del cálculo automático (medios días o un ajuste puntual). */
  days?: number;
  /** En vacation el default del API es false (solo lun–vie). */
  count_weekends?: boolean;
}

/**
 * Corregir una solicitud ya cargada (no aplica a canceladas/rechazadas).
 * Si cambian fechas y no se manda `days`, el backend recalcula.
 */
export interface UpdateLeaveRequestDto {
  type?: LeaveType;
  start_date?: string;
  end_date?: string;
  reason?: string;
  is_paid?: boolean;
  days?: number;
  count_weekends?: boolean;
}

/**
 * Payload for approving / rejecting a leave request.
 */
export interface ReviewLeaveRequestDto {
  status: Extract<LeaveStatus, 'approved' | 'rejected'>;
  review_notes?: string;
}

/**
 * Human-readable labels for leave types.
 */
export function getLeaveTypeLabel(type: LeaveType | string | undefined): string {
  if (!type) {
    return 'Solicitud';
  }
  return LEAVE_TYPE_LABELS[type] ?? 'Solicitud';
}

/**
 * Human-readable labels for leave statuses.
 */
export function getLeaveStatusLabel(status: LeaveStatus | string | undefined): string {
  switch (status) {
    case 'pending':
      return 'Pendiente';
    case 'approved':
      return 'Aprobada';
    case 'rejected':
      return 'Rechazada';
    case 'cancelled':
      return 'Cancelada';
    default:
      return status ?? '—';
  }
}

/**
 * Human-readable label for payment frequency.
 */
export function getPaymentFrequencyLabel(
  frequency: PaymentFrequency | string | undefined
): string {
  return (
    PAYMENT_FREQUENCY_OPTIONS.find((o) => o.value === frequency)?.label ?? '—'
  );
}

/** RH puede corregir pendientes y aprobadas; no canceladas ni rechazadas. */
export function canCorrectLeaveRequest(status: LeaveStatus | string | undefined): boolean {
  return status !== 'cancelled' && status !== 'rejected';
}

export type OvertimeStatus = 'pending' | 'approved' | 'rejected' | 'paid';

export interface OvertimeEmployeeSummary {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  position?: string | null;
  department?: string | null;
  employee_code?: string | null;
  monthly_salary?: number | null;
  daily_salary?: number | null;
  hourly_rate?: number | null;
}

export interface OvertimePayment {
  hourly_rate: number;
  approved_hours: number;
  double_hours: number;
  excess_hours: number;
  amount: number;
  is_estimate?: boolean;
  workday_hours?: number | null;
  daily_double_hours?: number | null;
  weekly_double_hours?: number | null;
  double_multiplier?: number | null;
  excess_multiplier?: number | null;
  prior_day_hours?: number | null;
  prior_week_hours?: number | null;
  week_start?: string | null;
  week_end?: string | null;
  daily_salary?: number | null;
  monthly_salary?: number | null;
}

export interface OvertimeRequest {
  id: string;
  employee_id: string;
  work_date: string;
  start_time: string;
  end_time: string;
  requested_hours: number;
  reason: string;
  notes?: string | null;
  status: OvertimeStatus;
  approved_hours?: number | null;
  hourly_rate?: number | null;
  double_hours?: number | null;
  excess_hours?: number | null;
  amount?: number | null;
  paid_amount?: number | null;
  payment?: OvertimePayment | null;
  reviewed_by?: string | null;
  reviewer_name?: string | null;
  reviewed_at?: string | null;
  review_notes?: string | null;
  paid_by?: string | null;
  payer_name?: string | null;
  paid_at?: string | null;
  created_at?: string;
  employee?: OvertimeEmployeeSummary | null;
}

export interface OvertimePreview {
  requested_hours: number;
  approved_hours: number;
  payment: OvertimePayment;
}

export interface OvertimePolicy {
  workday_hours: number;
  daily_double_hours: number;
  weekly_double_hours: number;
  double_multiplier: number;
  excess_multiplier: number;
  is_custom: boolean;
}

export interface CreateOvertimeRequestDto {
  work_date: string;
  start_time: string;
  end_time: string;
  reason: string;
  notes?: string;
}

export interface UpdateOvertimeRequestDto {
  work_date?: string;
  start_time?: string;
  end_time?: string;
  reason?: string;
  notes?: string | null;
}

export interface ReviewOvertimeRequestDto {
  status: 'approved' | 'rejected';
  approved_hours?: number;
  review_notes?: string;
}

export function getOvertimeStatusLabel(status: OvertimeStatus | string | undefined): string {
  switch (status) {
    case 'pending':
      return 'Pendiente';
    case 'approved':
      return 'Aprobada';
    case 'rejected':
      return 'Rechazada';
    case 'paid':
      return 'Pagada';
    default:
      return status ?? '—';
  }
}
