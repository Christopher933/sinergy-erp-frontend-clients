import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { ToastService } from '../../../../core/services/toast.service';
import { SpecialOrderSale, SpecialOrderSalesService } from '../../services/special-order-sales.service';

export interface SpecialOrderLine {
  quotation_id: string;
  folio: string;
  quotation_date: string;
  customer_name: string | null;
  product_id: string;
  product_sku: string;
  product_name: string;
  quantity: number;
  uom_name: string | null;
}

/**
 * VEN-01: productos Sobre pedido en cotizaciones vigentes. Compras los consigue antes de
 * que la cotización se convierta en orden. Se agrupa por producto con sus cotizaciones.
 */
@Component({
  selector: 'app-special-orders-dialog',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  templateUrl: './special-orders-dialog.component.html',
  styleUrl: './special-orders-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpecialOrdersDialogComponent {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly ref = inject(MatDialogRef<SpecialOrdersDialogComponent>);

  readonly loading = signal(true);
  readonly error = signal(false);
  readonly lines = signal<SpecialOrderLine[]>([]);
  /** OV Sobre pedido por comprar (se vendieron; Compras consigue la mercancía). */
  private readonly salesService = inject(SpecialOrderSalesService);
  private readonly toast = inject(ToastService);
  readonly sales = signal<SpecialOrderSale[]>([]);
  readonly purchasing = signal<string | null>(null);

  readonly groups = computed(() => {
    const map = new Map<string, { key: string; name: string; sku: string; uom: string | null; total: number; lines: SpecialOrderLine[] }>();
    for (const line of this.lines()) {
      const key = `${line.product_id}|${line.uom_name ?? ''}`;
      const group = map.get(key) ?? { key, name: line.product_name, sku: line.product_sku, uom: line.uom_name, total: 0, lines: [] };
      group.total += line.quantity;
      group.lines.push(line);
      map.set(key, group);
    }
    return [...map.values()];
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.salesService.pending().subscribe({
      next: (res) => this.sales.set(res?.data ?? []),
      error: () => this.sales.set([]),
    });
    this.http.get<SpecialOrderLine[]>(`${environment.api}/tenant/purchase-orders/special-orders`).subscribe({
      next: (rows) => {
        this.lines.set(rows ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  openQuotation(line: SpecialOrderLine): void {
    this.ref.close();
    this.router.navigate(['/quotations'], { queryParams: { search: line.folio } });
  }

  createPurchaseOrder(): void {
    this.ref.close();
    this.router.navigate(['/purchase-orders/create']);
  }

  openSale(sale: SpecialOrderSale): void {
    this.ref.close();
    this.router.navigate(['/sales-orders'], { queryParams: { search: sale.folio } });
  }

  markPurchased(sale: SpecialOrderSale): void {
    if (this.purchasing()) return;
    this.purchasing.set(sale.id);
    this.salesService.markPurchased(sale.id).subscribe({
      next: () => {
        this.purchasing.set(null);
        this.sales.update((list) => list.filter((item) => item.id !== sale.id));
        this.salesService.count.set(this.sales().length);
        this.toast.success(`${sale.folio}: mercancía comprada`);
      },
      error: (err) => {
        this.purchasing.set(null);
        this.toast.error(err?.error?.message || 'No se pudo marcar como comprada');
      },
    });
  }

  close(): void {
    this.ref.close();
  }
}
