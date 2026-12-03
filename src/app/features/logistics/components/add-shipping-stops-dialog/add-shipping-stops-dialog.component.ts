import { Component, Inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { SalesOrder } from '../../../sales-orders/models/sales-order.model';
import { Shipping } from '../../models/shipping.model';
import { ShippingService } from '../../services/shipping.service';
import { ToastService } from '../../../../core/services/toast.service';

export interface AddShippingStopsDialogData {
  shippingId: string;
  billingBranchId: string;
  fiscalConfigurationId?: string;
  assignedOrderIds: string[];
}

@Component({
  selector: 'app-add-shipping-stops-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchComponent, LucideAngularModule, SpinnerComponent],
  templateUrl: './add-shipping-stops-dialog.component.html',
  styleUrl: './add-shipping-stops-dialog.component.scss',
})
export class AddShippingStopsDialogComponent implements OnInit {
  readonly X = X;

  orders = signal<SalesOrder[]>([]);
  loading = signal(false);
  saving = signal(false);
  // Estado que lee la plantilla en signals (la app no usa zone.js).
  selected = signal<Set<string>>(new Set<string>());
  search = '';
  page = signal(1);
  totalPages = signal(1);

  constructor(
    private shippingService: ShippingService,
    private toast: ToastService,
    public dialogRef: MatDialogRef<AddShippingStopsDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: AddShippingStopsDialogData
  ) {}

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(): void {
    this.loading.set(true);
    this.shippingService
      .getAvailableOrders({
        billing_branch_id: this.data.billingBranchId,
        fiscal_configuration_id: this.data.fiscalConfigurationId,
        search: this.search || undefined,
        page: this.page(),
        limit: 50,
      })
      .subscribe({
        next: (res) => {
          const assigned = new Set(this.data.assignedOrderIds);
          const rows = (res.data ?? []).filter((o) => !assigned.has(o.id));
          this.orders.set(rows);
          this.totalPages.set(Math.max(1, res.totalPages || 1));
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.orders.set([]);
        },
      });
  }

  onSearch(term: string): void {
    this.search = term;
    this.page.set(1);
    this.loadOrders();
  }

  toggle(id: string): void {
    const next = new Set(this.selected());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.selected.set(next);
  }

  isSelected(id: string): boolean {
    return this.selected().has(id);
  }

  prevPage(): void {
    if (this.page() <= 1) return;
    this.page.update((p) => p - 1);
    this.loadOrders();
  }

  nextPage(): void {
    if (this.page() >= this.totalPages()) return;
    this.page.update((p) => p + 1);
    this.loadOrders();
  }

  close(): void {
    this.dialogRef.close();
  }

  submit(): void {
    if (!this.selected().size) return;
    const baseSeq = this.data.assignedOrderIds.length;
    const orders = Array.from(this.selected()).map((sales_order_id, index) => ({
      sales_order_id,
      stop_sequence: baseSeq + index + 1,
    }));
    this.saving.set(true);
    this.shippingService.addStops(this.data.shippingId, orders).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.toast.notify({
          message: res.message || 'Paradas agregadas',
          type: 'success',
          duration: 4000,
        });
        this.dialogRef.close(res.shipping as Shipping);
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.notify({
          message: err?.error?.message || 'No se pudieron agregar las órdenes',
          type: 'error',
          duration: 6000,
        });
      },
    });
  }

  orderLabel(order: SalesOrder): string {
    const folio = order.folio || order.id.slice(0, 8);
    const company = order.customer?.company_name?.trim() || '';
    const person = [order.customer?.name, order.customer?.lastname]
      .filter(Boolean)
      .join(' ')
      .trim();
    let customer = '';
    if (company && person) customer = `${company} - ${person}`;
    else if (company) customer = company;
    else if (person) customer = person;
    else customer = order.customer_display_name || order.customer_summary?.display_name || 'Cliente';
    return `#${folio} · ${customer}`;
  }
}
