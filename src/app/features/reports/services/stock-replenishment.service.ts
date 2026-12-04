import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  StockReplenishmentCompaniesResponse,
  StockReplenishmentQuery,
  StockReplenishmentReport,
  StockReplenishmentVendorsResponse,
} from '../models/stock-replenishment.model';

@Injectable({
  providedIn: 'root',
})
export class StockReplenishmentService {
  private readonly api = `${environment.api}/tenant/reporte-requerimiento`;
  private readonly http = inject(HttpClient);

  listCompanies(): Observable<StockReplenishmentCompaniesResponse> {
    return this.http.get<StockReplenishmentCompaniesResponse>(`${this.api}/companies`);
  }

  listVendors(): Observable<StockReplenishmentVendorsResponse> {
    return this.http.get<StockReplenishmentVendorsResponse>(`${this.api}/vendors`);
  }

  getReport(query: StockReplenishmentQuery): Observable<StockReplenishmentReport> {
    let params = new HttpParams()
      .set('fiscal_configuration_id', query.fiscal_configuration_id)
      .set('period_days', String(query.period_days))
      .set('cover_days', String(query.cover_days));
    if (query.vendor_id) {
      params = params.set('vendor_id', query.vendor_id);
    }
    return this.http.get<StockReplenishmentReport>(this.api, { params });
  }
}
