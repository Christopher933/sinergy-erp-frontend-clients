import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../../environments/environment';

export type PositionKind = 'assembly' | 'storage';
export type WarehouseStorageKind = 'cold' | 'dry';

/** Alta/edición de posición con su tipo (armado o resguardo). */
export interface ControlDeskPositionPayload {
  billing_branch_id: string;
  code: string;
  name?: string;
  row: number;
  col: number;
  sort_order: number;
  kind: PositionKind;
}

/** Almacén de la sucursal con su tipo frío/seco. */
export interface ControlDeskWarehouse {
  id: string;
  name: string;
  code: string | null;
  /** Prefijo de Configuración › almacenes (FRIO, SECO). */
  prefix: string | null;
  billing_branch_id: string | null;
  storage_kind: WarehouseStorageKind | null;
}

/**
 * Llamadas propias de Configurar posiciones: alta/edición con `kind`
 * y tipo frío/seco de cada almacén.
 */
@Injectable({ providedIn: 'root' })
export class ControlDeskPositionsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.api}/tenant/warehouse-control`;

  createPosition(payload: ControlDeskPositionPayload): Observable<unknown> {
    return this.http.post<unknown>(`${this.baseUrl}/positions`, payload);
  }

  updatePosition(positionId: string, payload: Partial<ControlDeskPositionPayload>): Observable<unknown> {
    return this.http.put<unknown>(`${this.baseUrl}/positions/${positionId}`, payload);
  }

  listWarehouses(billingBranchId: string): Observable<ControlDeskWarehouse[]> {
    const params = new HttpParams().set('billing_branch_id', billingBranchId);
    return this.http
      .get<unknown>(`${this.baseUrl}/warehouses`, { params })
      .pipe(map((raw) => this.unwrapList(raw).map((row) => this.normalizeWarehouse(row))));
  }

  updateWarehouseKind(warehouseId: string, storageKind: WarehouseStorageKind | null): Observable<unknown> {
    return this.http.put<unknown>(`${this.baseUrl}/warehouses/${warehouseId}`, {
      storage_kind: storageKind,
    });
  }

  private unwrapList(raw: unknown): Record<string, unknown>[] {
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray((raw as Record<string, unknown> | null)?.['data'])
        ? ((raw as Record<string, unknown>)['data'] as unknown[])
        : [];
    return list.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object');
  }

  private normalizeWarehouse(row: Record<string, unknown>): ControlDeskWarehouse {
    const kind = row['storage_kind'];
    return {
      id: String(row['id'] ?? ''),
      name: String(row['name'] ?? ''),
      code: row['code'] != null ? String(row['code']) : null,
      prefix: row['prefix'] != null && row['prefix'] !== '' ? String(row['prefix']) : null,
      billing_branch_id: row['billing_branch_id'] != null ? String(row['billing_branch_id']) : null,
      storage_kind: kind === 'cold' || kind === 'dry' ? kind : null,
    };
  }
}
