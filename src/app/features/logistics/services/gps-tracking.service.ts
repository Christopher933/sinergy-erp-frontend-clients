import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { GpsCatalogResponse, GpsPositionsResponse } from '../models/gps-unit.model';

export interface GpsImportResult {
  provider: string;
  total: number;
  created: number;
  assigned: number;
  linked: number;
  skipped: number;
}

@Injectable({ providedIn: 'root' })
export class GpsTrackingService {
  private readonly baseUrl = `${environment.api}/tenant/gps-tracking`;

  constructor(private http: HttpClient) {}

  getPositions(truckId?: string): Observable<GpsPositionsResponse> {
    const params: Record<string, string> = {};
    if (truckId) params['truck_id'] = truckId;
    return this.http.get<GpsPositionsResponse>(`${this.baseUrl}/positions`, { params }).pipe(
      map((response) => ({
        ok: !!response?.ok,
        configured: response?.configured !== false,
        message: response?.message ?? null,
        units: Array.isArray(response?.units) ? response.units : [],
      }))
    );
  }

  /** Crea en Flota las unidades del proveedor que no estén enlazadas (y asigna sucursal a las que no tienen). */
  importTrucks(billingBranchId: string | null, linkExisting = true): Observable<GpsImportResult> {
    return this.http
      .post<unknown>(`${this.baseUrl}/import-trucks`, { billing_branch_id: billingBranchId, link_existing: linkExisting })
      .pipe(
        map((raw) => {
          const body = ((raw as { data?: unknown })?.data ?? raw) as Partial<GpsImportResult>;
          return {
            provider: body?.provider || 'GPS',
            total: Number(body?.total ?? 0),
            created: Number(body?.created ?? 0),
            assigned: Number(body?.assigned ?? 0),
            linked: Number(body?.linked ?? 0),
            skipped: Number(body?.skipped ?? 0),
          };
        })
      );
  }

  getUnits(): Observable<GpsCatalogResponse> {
    return this.http.get<GpsCatalogResponse>(`${this.baseUrl}/units`).pipe(
      map((response) => ({
        ok: !!response?.ok,
        configured: response?.configured !== false,
        message: response?.message ?? null,
        units: Array.isArray(response?.units) ? response.units : [],
      }))
    );
  }
}
