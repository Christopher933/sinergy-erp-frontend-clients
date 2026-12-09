import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  CreateWastePayload,
  UpdateWasteResolutionPayload,
  WasteBatchOption,
  WasteListQuery,
  WasteListResponse,
  WasteRecord,
  WasteReportResponse,
} from '../models/waste.model';

/** API del módulo Mermas (`/tenant/waste`). */
@Injectable({ providedIn: 'root' })
export class WasteService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.api}/tenant/waste`;

  list(query: WasteListQuery): Observable<WasteListResponse> {
    return this.http.get<WasteListResponse>(this.api, { params: this.toParams(query) });
  }

  report(query: Pick<WasteListQuery, 'from' | 'to'>): Observable<WasteReportResponse> {
    return this.http.get<WasteReportResponse>(`${this.api}/report`, { params: this.toParams(query) });
  }

  searchBatches(search: string): Observable<WasteBatchOption[]> {
    return this.http.get<WasteBatchOption[]>(`${this.api}/batches`, { params: { search } });
  }

  create(payload: CreateWastePayload): Observable<WasteRecord> {
    return this.http.post<WasteRecord>(this.api, payload);
  }

  updateResolution(id: string, payload: UpdateWasteResolutionPayload): Observable<WasteRecord> {
    return this.http.patch<WasteRecord>(`${this.api}/${id}/resolution`, payload);
  }

  private toParams(query: object): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      params = params.set(key, String(value));
    }
    return params;
  }
}
