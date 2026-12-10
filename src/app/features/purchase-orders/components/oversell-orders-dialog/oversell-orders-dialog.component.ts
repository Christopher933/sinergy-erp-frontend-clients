import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { ToastService } from '../../../../core/services/toast.service';
import { OversellOrder, OversellOrdersService } from '../../services/oversell-orders.service';

/**
 * Sobreventa: órdenes de venta con productos que no había en inventario. Compras compra la
 * mercancía y la marca como comprada para que deje de avisar.
 */
@Component({
  selector: 'app-oversell-orders-dialog',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  templateUrl: './oversell-orders-dialog.component.html',
  styleUrl: './oversell-orders-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OversellOrdersDialogComponent {
  private readonly service = inject(OversellOrdersService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly ref = inject(MatDialogRef<OversellOrdersDialogComponent>);

  readonly loading = signal(true);
  readonly error = signal(false);
  readonly orders = signal<OversellOrder[]>([]);
  readonly resolving = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(false);
    this.service.pending().subscribe({
      next: (res) => {
        this.orders.set(res?.data ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  openOrder(order: OversellOrder): void {
    this.ref.close();
    this.router.navigate(['/sales-orders'], { queryParams: { search: order.folio } });
  }

  createPurchaseOrder(): void {
    this.ref.close();
    this.router.navigate(['/purchase-orders/create']);
  }

  markPurchased(order: OversellOrder): void {
    if (this.resolving()) return;
    this.resolving.set(order.id);
    this.service.resolve(order.id).subscribe({
      next: () => {
        this.resolving.set(null);
        this.orders.update((list) => list.filter((item) => item.id !== order.id));
        this.service.count.set(this.orders().length);
        this.toast.success(`${order.folio}: mercancía comprada`);
      },
      error: (err) => {
        this.resolving.set(null);
        this.toast.error(err?.error?.message || 'No se pudo marcar como comprada');
      },
    });
  }

  close(): void {
    this.ref.close();
  }
}
