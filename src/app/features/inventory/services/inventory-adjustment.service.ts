/**
 * Ajustes de inventario (AJI): entrada manual y reclasificación con autorización.
 * Base: /tenant/inventory/adjustments
 */
import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import {
  AdjustmentMonthSummary,
  AdjustmentProductOption,
  InventoryAdjustment,
  InventoryAdjustmentFilters,
  InventoryAdjustmentLinePayload,
  InventoryAdjustmentListResponse,
  InventoryAdjustmentSourceBatch,
} from '../models/inventory-adjustment.model';

/** El API puede responder plano o dentro de `{ data }`. */
function unwrap<T>(response: unknown): T {
  if (response && typeof response === 'object' && !Array.isArray(response) && 'data' in response) {
    const envelope = response as { data?: unknown; total?: unknown };
    if (Array.isArray(envelope.data) && 'total' in envelope) return response as T;
    if (envelope.data && typeof envelope.data === 'object' && !Array.isArray(envelope.data)) {
      return envelope.data as T;
    }
  }
  return response as T;
}

function unwrapList<T>(response: unknown): T[] {
  const value = unwrap<unknown>(response);
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === 'object' && Array.isArray((value as { data?: unknown }).data)) {
    return (value as { data: T[] }).data;
  }
  return [];
}

@Injectable({ providedIn: 'root' })
export class InventoryAdjustmentService {
  private readonly baseUrl = `${environment.api}/tenant/inventory/adjustments`;

  constructor(private http: HttpClient) {}

  list(filters: InventoryAdjustmentFilters, page = 1, limit = 20): Observable<InventoryAdjustmentListResponse> {
    let params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    for (const [key, value] of Object.entries(filters)) {
      if (value) params = params.set(key, String(value));
    }
    return this.http.get<unknown>(this.baseUrl, { params }).pipe(
      map((res) => unwrap<InventoryAdjustmentListResponse>(res)),
      catchError((error) => this.fail(error, 'No se pudieron cargar los ajustes')),
    );
  }

  summary(months = 6, fiscalId?: string): Observable<AdjustmentMonthSummary[]> {
    let params = new HttpParams().set('months', String(months));
    if (fiscalId) params = params.set('fiscal_configuration_id', fiscalId);
    return this.http.get<unknown>(`${this.baseUrl}/summary`, { params }).pipe(
      map((res) => unwrapList<AdjustmentMonthSummary>(res)),
      catchError((error) => this.fail(error, 'No se pudo cargar el resumen')),
    );
  }

  get(id: string): Observable<InventoryAdjustment> {
    return this.http.get<unknown>(`${this.baseUrl}/${id}`).pipe(
      map((res) => unwrap<InventoryAdjustment>(res)),
      catchError((error) => this.fail(error, 'No se pudo cargar el ajuste')),
    );
  }

  create(warehouseId: string, notes?: string): Observable<InventoryAdjustment> {
    return this.http.post<unknown>(this.baseUrl, { warehouse_id: warehouseId, notes: notes || undefined }).pipe(
      map((res) => unwrap<InventoryAdjustment>(res)),
      catchError((error) => this.fail(error, 'No se pudo crear el ajuste')),
    );
  }

  updateNotes(id: string, notes: string | null): Observable<InventoryAdjustment> {
    return this.http.patch<unknown>(`${this.baseUrl}/${id}`, { notes }).pipe(
      map((res) => unwrap<InventoryAdjustment>(res)),
      catchError((error) => this.fail(error, 'No se pudieron guardar las notas')),
    );
  }

  addLine(id: string, payload: InventoryAdjustmentLinePayload): Observable<InventoryAdjustment> {
    return this.http.post<unknown>(`${this.baseUrl}/${id}/lines`, payload).pipe(
      map((res) => unwrap<InventoryAdjustment>(res)),
      catchError((error) => this.fail(error, 'No se pudo agregar el renglón')),
    );
  }

  updateLine(id: string, lineId: string, payload: InventoryAdjustmentLinePayload): Observable<InventoryAdjustment> {
    return this.http.patch<unknown>(`${this.baseUrl}/${id}/lines/${lineId}`, payload).pipe(
      map((res) => unwrap<InventoryAdjustment>(res)),
      catchError((error) => this.fail(error, 'No se pudo guardar el renglón')),
    );
  }

  removeLine(id: string, lineId: string): Observable<InventoryAdjustment> {
    return this.http.delete<unknown>(`${this.baseUrl}/${id}/lines/${lineId}`).pipe(
      map((res) => unwrap<InventoryAdjustment>(res)),
      catchError((error) => this.fail(error, 'No se pudo quitar el renglón')),
    );
  }

  uploadEvidence(id: string, lineId: string, file: File): Observable<InventoryAdjustment> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<unknown>(`${this.baseUrl}/${id}/lines/${lineId}/evidence`, form).pipe(
      map((res) => unwrap<InventoryAdjustment>(res)),
      catchError((error) => this.fail(error, 'No se pudo subir la foto')),
    );
  }

  removeEvidence(id: string, lineId: string): Observable<InventoryAdjustment> {
    return this.http.delete<unknown>(`${this.baseUrl}/${id}/lines/${lineId}/evidence`).pipe(
      map((res) => unwrap<InventoryAdjustment>(res)),
      catchError((error) => this.fail(error, 'No se pudo quitar la foto')),
    );
  }

  evidenceUrl(id: string, lineId: string): Observable<string> {
    return this.http.get<unknown>(`${this.baseUrl}/${id}/lines/${lineId}/evidence`).pipe(
      map((res) => unwrap<{ url: string }>(res)?.url ?? ''),
      catchError((error) => this.fail(error, 'No se pudo abrir la foto')),
    );
  }

  submit(id: string): Observable<InventoryAdjustment> {
    return this.action(id, 'submit', {}, 'No se pudo enviar el ajuste');
  }

  authorize(id: string, notes?: string): Observable<InventoryAdjustment> {
    return this.action(id, 'authorize', { notes: notes || undefined }, 'No se pudo autorizar el ajuste');
  }

  reject(id: string, reason: string): Observable<InventoryAdjustment> {
    return this.action(id, 'reject', { reason }, 'No se pudo rechazar el ajuste');
  }

  cancel(id: string, notes?: string): Observable<InventoryAdjustment> {
    return this.action(id, 'cancel', { notes: notes || undefined }, 'No se pudo cancelar el ajuste');
  }

  searchProducts(search: string): Observable<AdjustmentProductOption[]> {
    const params = new HttpParams().set('search', search);
    return this.http.get<unknown>(`${this.baseUrl}/lookup/products`, { params }).pipe(
      map((res) => unwrapList<AdjustmentProductOption>(res)),
      catchError((error) => this.fail(error, 'No se pudieron buscar productos')),
    );
  }

  searchSourceBatches(warehouseId: string, search: string): Observable<InventoryAdjustmentSourceBatch[]> {
    let params = new HttpParams().set('warehouse_id', warehouseId);
    if (search) params = params.set('search', search);
    return this.http.get<unknown>(`${this.baseUrl}/lookup/source-batches`, { params }).pipe(
      map((res) => unwrapList<InventoryAdjustmentSourceBatch>(res)),
      catchError((error) => this.fail(error, 'No se pudieron buscar lotes')),
    );
  }

  private action(id: string, path: string, body: object, fallback: string): Observable<InventoryAdjustment> {
    return this.http.post<unknown>(`${this.baseUrl}/${id}/${path}`, body).pipe(
      map((res) => unwrap<InventoryAdjustment>(res)),
      catchError((error) => this.fail(error, fallback)),
    );
  }

  private fail(error: HttpErrorResponse, fallback: string): Observable<never> {
    let message = fallback;
    if (error.status === 403) {
      message = 'No tienes permiso para esta acción';
    } else if (error.status === 0) {
      message = 'Error de conexión. Revisa tu internet';
    } else if (error.status >= 500) {
      message = 'Error del servidor. Intenta más tarde';
    } else {
      const raw = error.error?.message;
      if (typeof raw === 'string' && raw.trim()) message = raw;
      else if (Array.isArray(raw)) message = raw.filter((item) => typeof item === 'string').join(', ') || fallback;
    }
    return throwError(() => new Error(message));
  }
}
