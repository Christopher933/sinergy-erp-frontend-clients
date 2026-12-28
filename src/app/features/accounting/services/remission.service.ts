import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { InvoiceRemissionsPayload, InvoiceRemissionsResult } from '../models/remission.model';

@Injectable({ providedIn: 'root' })
export class RemissionService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/remissions`;

  invoice(payload: InvoiceRemissionsPayload): Observable<InvoiceRemissionsResult> {
    return this.http.post<InvoiceRemissionsResult>(`${this.api}/invoice`, payload);
  }

  /** Nota de remisión de una orden, como URL local para el visor. */
  pdfUrl(orderId: string): Observable<string> {
    return this.http
      .get(`${this.api}/orders/${orderId}/pdf`, { responseType: 'blob' })
      .pipe(map((blob) => URL.createObjectURL(blob)));
  }
}
