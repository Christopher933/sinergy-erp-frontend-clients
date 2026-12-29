import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  BillingShipment,
  CreateOrderDocumentPayload,
  DocumentCheck,
  DocumentSeries,
  DriverReturn,
  DriverReturnStatus,
  OrderDocumentKind,
} from '../models/delivery-billing.model';

type Params = Record<string, string | undefined>;

function clean(params: Params): Record<string, string> {
  return Object.fromEntries(Object.entries(params).filter((entry): entry is [string, string] => !!entry[1]));
}

/** Facturación antes de salir y recepción del chofer en Caja. */
@Injectable({ providedIn: 'root' })
export class DeliveryBillingService {
  private readonly http = inject(HttpClient);
  private readonly billing = `${environment.api}/tenant/delivery-billing`;
  private readonly returns = `${environment.api}/tenant/driver-returns`;

  // ---- Facturación ----
  shipments(range: { from: string; to: string; billing_branch_id?: string }): Observable<BillingShipment[]> {
    return this.http
      .get<{ shipments: BillingShipment[] }>(this.billing, { params: clean(range) })
      .pipe(map((response) => response.shipments ?? []));
  }

  create(orderId: string, payload: CreateOrderDocumentPayload): Observable<{ folio: string; invoice_id: string | null }> {
    return this.http.post<{ folio: string; invoice_id: string | null }>(`${this.billing}/orders/${orderId}/document`, payload);
  }

  cancel(documentId: string): Observable<unknown> {
    return this.http.delete(`${this.billing}/documents/${documentId}`);
  }

  series(): Observable<DocumentSeries> {
    return this.http.get<DocumentSeries>(`${this.billing}/series`);
  }

  setSeries(kind: OrderDocumentKind, nextNumber: number): Observable<DocumentSeries> {
    return this.http.put<DocumentSeries>(`${this.billing}/series`, { kind, next_number: nextNumber });
  }

  /** El documento con el que la orden sale en ese envío. */
  documentPdf(orderId: string, shippingId: string): Observable<Blob> {
    return this.pdf(`${this.billing}/orders/${orderId}/pdf`, { shipping_id: shippingId });
  }

  driverSheet(shippingId: string): Observable<Blob> {
    return this.pdf(`${this.billing}/shippings/${shippingId}/sheet`);
  }

  // ---- Recepción en Caja ----
  driverReturns(params: {
    status: DriverReturnStatus;
    billing_branch_id?: string;
    date_from?: string;
    date_to?: string;
  }): Observable<DriverReturn[]> {
    return this.http.get<DriverReturn[]>(this.returns, { params: clean(params) });
  }

  driverReturn(id: string): Observable<DriverReturn> {
    return this.http.get<DriverReturn>(`${this.returns}/${id}`);
  }

  start(id: string): Observable<DriverReturn> {
    return this.http.post<DriverReturn>(`${this.returns}/${id}/start`, {});
  }

  check(
    id: string,
    documentId: string,
    payload: { status: DocumentCheck; amount_received?: number; notes?: string },
  ): Observable<DriverReturn> {
    return this.http.post<DriverReturn>(`${this.returns}/${id}/documents/${documentId}`, payload);
  }

  close(id: string, notes: string): Observable<DriverReturn> {
    return this.http.post<DriverReturn>(`${this.returns}/${id}/close`, { notes: notes || undefined });
  }

  receiptPdf(id: string): Observable<Blob> {
    return this.pdf(`${this.returns}/${id}/receipt`);
  }

  reportPdf(params: { status: DriverReturnStatus; billing_branch_id?: string; date_from?: string; date_to?: string }): Observable<Blob> {
    return this.pdf(`${this.returns}/report`, clean(params));
  }

  /** Al pedir un archivo, el error también llega como archivo: aquí vuelve a ser un mensaje. */
  private pdf(url: string, params?: Record<string, string>): Observable<Blob> {
    return this.http.get(url, { responseType: 'blob', params }).pipe(
      catchError((error: HttpErrorResponse) =>
        error.error instanceof Blob
          ? from(error.error.text()).pipe(
              switchMap((text) => {
                let body: unknown = null;
                try {
                  body = JSON.parse(text);
                } catch {
                  // Sin mensaje del servidor: se muestra el genérico.
                }
                return throwError(() => new HttpErrorResponse({ error: body, status: error.status, url: error.url ?? undefined }));
              }),
            )
          : throwError(() => error),
      ),
    );
  }
}
