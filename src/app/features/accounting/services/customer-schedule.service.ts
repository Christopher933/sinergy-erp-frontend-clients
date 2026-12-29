import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { CustomerSchedule, CustomerScheduleState, ScheduledCustomer, ScheduleKind } from '../models/customer-schedule.model';

/** Cada cuándo se envía el estado de cuenta o se facturan las remisiones de un cliente. */
@Injectable({ providedIn: 'root' })
export class CustomerScheduleService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/customer-schedules`;

  list(kind: ScheduleKind): Observable<ScheduledCustomer[]> {
    return this.http.get<ScheduledCustomer[]>(this.api, { params: { kind } });
  }

  get(customerId: number, kind: ScheduleKind): Observable<CustomerScheduleState> {
    return this.http.get<CustomerScheduleState>(`${this.api}/${customerId}`, { params: { kind } });
  }

  save(customerId: number, kind: ScheduleKind, schedule: CustomerSchedule): Observable<CustomerScheduleState> {
    return this.http.put<CustomerScheduleState>(`${this.api}/${customerId}`, {
      kind,
      frequency: schedule.frequency,
      next_date: schedule.next_date,
      note: schedule.note || undefined,
    });
  }

  remove(customerId: number, kind: ScheduleKind): Observable<void> {
    return this.http.delete<void>(`${this.api}/${customerId}`, { params: { kind } });
  }

  done(customerId: number, kind: ScheduleKind): Observable<void> {
    return this.http.post<void>(`${this.api}/${customerId}/done`, { kind });
  }

  sendStatement(customerId: number, email: string): Observable<void> {
    return this.http.post<void>(`${this.api}/${customerId}/send-statement`, { to_email: email });
  }
}
