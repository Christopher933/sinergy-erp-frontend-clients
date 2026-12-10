import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface OversellOrderLine {
  product_name: string;
  product_sku: string;
  quantity: number;
  uom_name: string | null;
}

/** Orden de sobreventa pendiente: Compras debe conseguir la mercancía. */
export interface OversellOrder {
  id: string;
  folio: string;
  parent_folio: string | null;
  customer_name: string | null;
  created_at: string;
  expected_delivery_date: string | null;
  general_status: string;
  lines: OversellOrderLine[];
}

/** Sobreventa (submódulo de Productos): aviso de Compras y lista de órdenes por comprar. */
@Injectable({ providedIn: 'root' })
export class OversellOrdersService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.api}/tenant/sales-orders`;

  /** Pendientes de comprar: lo usa el badge del menú Compras. */
  readonly count = signal(0);

  pending(): Observable<{ count: number; data: OversellOrder[] }> {
    return this.http
      .get<{ count: number; data: OversellOrder[] }>(`${this.baseUrl}/oversell/pending`)
      .pipe(tap((res) => this.count.set(Number(res?.count ?? 0))));
  }

  refreshCount(): void {
    this.pending().subscribe({ error: () => undefined });
  }

  resolve(id: string): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(`${this.baseUrl}/${id}/oversell-resolve`, {});
  }
}
