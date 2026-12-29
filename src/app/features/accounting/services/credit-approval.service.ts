import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApproveCredit, CreditApprovals } from '../models/credit-approval.model';

@Injectable({ providedIn: 'root' })
export class CreditApprovalService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/credit-approvals`;

  list(): Observable<CreditApprovals> {
    return this.http.get<CreditApprovals>(this.api);
  }

  count(): Observable<{ pending: number }> {
    return this.http.get<{ pending: number }>(`${this.api}/count`);
  }

  approve(orderId: string, body: ApproveCredit): Observable<{ approved: number }> {
    return this.http.post<{ approved: number }>(`${this.api}/orders/${orderId}/approve`, body);
  }

  reject(orderId: string, note: string): Observable<void> {
    return this.http.post<void>(`${this.api}/orders/${orderId}/reject`, { note });
  }

  cancelAgreement(id: string): Observable<void> {
    return this.http.post<void>(`${this.api}/agreements/${id}/cancel`, {});
  }
}
