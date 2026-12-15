import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AttendanceDailyResponse,
  AttendanceDevice,
  AttendanceFilters,
  SaveAttendanceDeviceDto,
} from '../models/attendance.model';

/** Llamadas a `/tenant/attendance`: checadas por día y relojes checadores. */
@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.api}/tenant/attendance`;

  getDaily(filters: AttendanceFilters): Observable<AttendanceDailyResponse> {
    let params = new HttpParams()
      .set('from', filters.from)
      .set('to', filters.to)
      .set('page', String(filters.page))
      .set('limit', String(filters.limit));
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters.device_id) params = params.set('device_id', filters.device_id);
    if (filters.employee_id) params = params.set('employee_id', filters.employee_id);
    if (filters.unlinked) params = params.set('unlinked', 'true');
    return this.http.get<AttendanceDailyResponse>(`${this.baseUrl}/punches/daily`, { params });
  }

  /** Checadas por día de un empleado en los últimos `days` días (ficha del empleado). */
  getEmployeeAttendance(employeeId: string, days: number): Observable<AttendanceDailyResponse> {
    const { from, to } = lastDays(days);
    return this.getDaily({ from, to, page: 1, limit: days + 1, employee_id: employeeId });
  }

  /** Mis checadas por día (portal de empleado). */
  getMyAttendance(days: number): Observable<AttendanceDailyResponse> {
    const { from, to } = lastDays(days);
    const params = new HttpParams().set('from', from).set('to', to).set('page', '1').set('limit', String(days + 1));
    return this.http.get<AttendanceDailyResponse>(`${environment.api}/tenant/employee-portal/me/attendance`, { params });
  }

  getDevices(): Observable<AttendanceDevice[]> {
    return this.http.get<AttendanceDevice[]>(`${this.baseUrl}/devices`);
  }

  createDevice(dto: SaveAttendanceDeviceDto): Observable<AttendanceDevice> {
    return this.http.post<AttendanceDevice>(`${this.baseUrl}/devices`, dto);
  }

  updateDevice(id: string, dto: SaveAttendanceDeviceDto): Observable<AttendanceDevice> {
    return this.http.put<AttendanceDevice>(`${this.baseUrl}/devices/${id}`, dto);
  }

  deleteDevice(id: string): Observable<{ success: boolean }> {
    return this.http.delete<{ success: boolean }>(`${this.baseUrl}/devices/${id}`);
  }
}

/** Rango local de los últimos `days` días (YYYY-MM-DD), hoy incluido. */
function lastDays(days: number): { from: string; to: string } {
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - (days - 1));
  return { from: iso(start), to: iso(today) };
}
