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
    if (filters.unlinked) params = params.set('unlinked', 'true');
    return this.http.get<AttendanceDailyResponse>(`${this.baseUrl}/punches/daily`, { params });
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
