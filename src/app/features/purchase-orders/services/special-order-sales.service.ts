import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface SpecialOrderSaleLine {
  product_name: string;
  product_sku: string;
  quantity: number;
  uom_name: string | null;
}

/** OV Sobre pedido pendiente: Compras debe conseguir la mercancía. */
export interface SpecialOrderSale {
  id: string;
  folio: string;
  parent_folio: string | null;
  customer_name: string | null;
  created_at: string;
  expected_delivery_date: string | null;
  general_status: string;
  lines: SpecialOrderSaleLine[];
}

/** Sobre pedido (submódulo de Productos): órdenes de venta que Compras debe surtir comprando. */
@Injectable({ providedIn: 'root' })
export class SpecialOrderSalesService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.api}/tenant/sales-orders`;

  /** Pendientes de comprar: badge del menú Compras y del botón Sobre pedido. */
  readonly count = signal(0);

  pending(): Observable<{ count: number; data: SpecialOrderSale[] }> {
    return this.http
      .get<{ count: number; data: SpecialOrderSale[] }>(`${this.baseUrl}/special-orders/pending`)
      .pipe(tap((res) => this.count.set(Number(res?.count ?? 0))));
  }

  refreshCount(): void {
    this.pending().subscribe({ error: () => undefined });
  }

  markPurchased(id: string): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(`${this.baseUrl}/${id}/special-order-purchased`, {});
  }
}
