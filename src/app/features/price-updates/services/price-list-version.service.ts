import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  Recipient,
  SendLog,
  SendResult,
  SheetFilter,
  VersionDetail,
  VersionListResponse,
  VersionRow,
  VersionSheet,
} from '../models/price-list-version.model';

@Injectable({ providedIn: 'root' })
export class PriceListVersionService {
  private readonly api = `${environment.api}/tenant/price-updates/versions`;

  constructor(private readonly http: HttpClient) {}

  list(): Observable<VersionListResponse> {
    return this.http.get<VersionListResponse>(this.api);
  }

  create(body: {
    name?: string;
    valid_from?: string;
    valid_to?: string;
    editable_list_ids?: string[];
    notes?: string;
  }): Observable<VersionDetail> {
    return this.http.post<VersionDetail>(this.api, body);
  }

  detail(id: string): Observable<VersionDetail> {
    return this.http.get<VersionDetail>(`${this.api}/${id}`);
  }

  update(
    id: string,
    body: {
      name?: string;
      valid_from?: string | null;
      valid_to?: string | null;
      editable_list_ids?: string[];
      notes?: string | null;
    },
  ): Observable<VersionDetail> {
    return this.http.patch<VersionDetail>(`${this.api}/${id}`, body);
  }

  discard(id: string): Observable<{ deleted: true }> {
    return this.http.delete<{ deleted: true }>(`${this.api}/${id}`);
  }

  sheet(
    id: string,
    query: { page: number; limit: number; search: string; filter: SheetFilter },
  ): Observable<VersionSheet> {
    let params = new HttpParams().set('page', query.page).set('limit', query.limit);
    if (query.search.trim()) params = params.set('search', query.search.trim());
    if (query.filter !== 'all') params = params.set('filter', query.filter);
    return this.http.get<VersionSheet>(`${this.api}/${id}/sheet`, { params });
  }

  updateRow(
    id: string,
    productId: string,
    body: {
      cost_1?: number | null;
      cost_2?: number | null;
      average_cost?: number | null;
      prices?: Array<{ price_list_id: string; product_uom_id: string; price: number }>;
    },
  ): Observable<VersionRow> {
    return this.http.patch<VersionRow>(`${this.api}/${id}/products/${productId}`, body);
  }

  /** Agrega al borrador una lista existente o crea una nueva. */
  addList(
    id: string,
    body: { price_list_id?: string; name?: string; margin_percent?: number | null },
  ): Observable<VersionDetail> {
    return this.http.post<VersionDetail>(`${this.api}/${id}/lists`, body);
  }

  /** Nombre y margen de una lista (se guardan en la lista de precios). */
  updateList(id: string, listId: string, body: { name?: string; margin_percent?: number | null }): Observable<VersionDetail> {
    return this.http.patch<VersionDetail>(`${this.api}/${id}/lists/${listId}`, body);
  }

  applyMargins(id: string, listIds: string[]): Observable<{ detail: VersionDetail; updated: number }> {
    return this.http.post<{ detail: VersionDetail; updated: number }>(`${this.api}/${id}/apply-margins`, {
      list_ids: listIds,
    });
  }

  refresh(id: string): Observable<{ detail: VersionDetail; added_products: number; added_prices: number }> {
    return this.http.post<{ detail: VersionDetail; added_products: number; added_prices: number }>(
      `${this.api}/${id}/refresh`,
      {},
    );
  }

  publish(id: string, body: { valid_from: string; valid_to: string | null }): Observable<VersionDetail> {
    return this.http.post<VersionDetail>(`${this.api}/${id}/publish`, body);
  }

  export(id: string, listId: string, format: 'pdf' | 'xlsx'): Observable<HttpResponse<Blob>> {
    const params = new HttpParams().set('list_id', listId).set('format', format);
    return this.http.get(`${this.api}/${id}/export`, {
      params,
      responseType: 'blob',
      observe: 'response',
    });
  }

  recipients(id: string, listId: string, search = ''): Observable<{ assigned: Recipient[]; results: Recipient[] }> {
    let params = new HttpParams().set('list_id', listId);
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<{ assigned: Recipient[]; results: Recipient[] }>(`${this.api}/${id}/recipients`, {
      params,
    });
  }

  send(
    id: string,
    body: {
      list_id: string;
      formats: Array<'pdf' | 'xlsx'>;
      recipients: Array<{ customer_id?: string; email: string }>;
      subject?: string;
      message?: string;
    },
  ): Observable<SendResult> {
    return this.http.post<SendResult>(`${this.api}/${id}/send`, body);
  }

  sends(id: string): Observable<SendLog[]> {
    return this.http.get<SendLog[]>(`${this.api}/${id}/sends`);
  }
}
