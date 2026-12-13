import { OrderTicketButtonComponent } from '../../../../core/components/order-ticket-button/order-ticket-button.component';
import {
  ChangeDetectionStrategy,
  Component,
  Inject,
  OnInit,
  ViewEncapsulation,
  computed,
  signal,
} from '@angular/core';
import { CommonModule, formatDate } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ORDER_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/order-detail-dialog.config';
import { SalesOrderDetailDialogComponent } from '../../../sales-orders/components/sales-order-detail-dialog/sales-order-detail-dialog.component';
import {
  SalesReportPeriod,
  SalesReportView,
  SellerOrderRow,
  SellerOrdersSeller,
  SellerOrdersSummary,
} from '../../models/sales-report.model';
import { SalesReportService } from '../../services/sales-report.service';

/** Clase del panel del modal (radio 14px; pantalla completa en celular). */
export const SELLER_ORDERS_DIALOG_PANEL = 'seller-orders-dialog-panel';

export interface SellerOrdersDialogData {
  view: SalesReportView;
  sellerId: string;
  sellerDisplayName: string;
  billingBranchId: string;
  branchName?: string;
  period: SalesReportPeriod;
  fiscalConfigurationId?: string;
  dateFrom?: string;
  dateTo?: string;
  salesCount?: number;
}

@Component({
  selector: 'app-seller-orders-dialog',
  standalone: true,
  imports: [OrderTicketButtonComponent, CommonModule, MatDialogModule, LucideAngularModule],
  templateUrl: './seller-orders-dialog.component.html',
  styleUrl: './seller-orders-dialog.component.scss',
  // Sin encapsulación para poder ajustar el panel de Material (clases con prefijo `sod`).
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SellerOrdersDialogComponent implements OnInit {
  readonly X = X;

  readonly summary = signal<SellerOrdersSummary | null>(null);
  readonly seller = signal<SellerOrdersSeller | null>(null);
  readonly orders = signal<SellerOrderRow[]>([]);
  readonly loading = signal(false);
  readonly failed = signal(false);

  readonly isCommissionsView: boolean;

  readonly title = computed(() => {
    const seller = this.seller();
    const name = seller?.name?.trim() || this.data.sellerDisplayName;
    const code = seller?.pos_user_code;
    const display =
      code != null && String(code).trim() !== '' && !name.includes(`(${code})`)
        ? `${name} (${code})`
        : name;
    const role =
      seller?.role_label?.trim() || (this.data.view === 'commissions' ? 'Comisionado' : 'Vendedor');
    return `${role} — ${display}`;
  });

  /** Número de órdenes: el del resumen del API; si no viene, el de la lista o el del renglón. */
  readonly orderCount = computed(() => {
    const s = this.summary();
    const fromSummary = s?.total_orders ?? s?.total_sales_count;
    if (fromSummary != null) return fromSummary;
    if (!this.loading() && !this.failed()) return this.orders().length;
    return this.data.salesCount ?? null;
  });

  readonly totalAmount = computed(() => {
    const fromSummary = this.summary()?.total_amount;
    if (fromSummary != null) return fromSummary;
    return this.orders().reduce((acc, row) => acc + this.toNumber(this.orderTotal(row)), 0);
  });

  readonly subtitle = computed(() => {
    const parts: string[] = [];
    const count = this.orderCount();
    if (count != null) {
      parts.push(`${count} ${count === 1 ? 'venta' : 'ventas'}`);
    } else {
      parts.push('Órdenes del periodo seleccionado');
    }
    if (this.summary()?.total_amount != null) {
      parts.push(this.formatCurrency(this.summary()!.total_amount));
    }
    if (this.data.branchName) {
      parts.push(this.data.branchName);
    }
    return parts.join(' · ');
  });

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: SellerOrdersDialogData,
    private dialogRef: MatDialogRef<SellerOrdersDialogComponent>,
    private dialog: MatDialog,
    private salesReportService: SalesReportService
  ) {
    this.isCommissionsView = data.view === 'commissions';
  }

  ngOnInit(): void {
    this.loadOrders();
  }

  close(): void {
    this.dialogRef.close();
  }

  formatCurrency(value: number | string | undefined | null): string {
    const n = value == null ? 0 : typeof value === 'number' ? value : Number(value);
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(n) ? n : 0);
  }

  /** Fecha con el formato del sistema: `Aug 3 26`. */
  formatDate(value?: string | null): string {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return formatDate(d, 'MMM d yy', 'en-US');
  }

  customerLabel(row: SellerOrderRow): string {
    return (
      row.customer_display_name?.trim() ||
      row.customer_company_name?.trim() ||
      row.customer_person_name?.trim() ||
      row.customer_name?.trim() ||
      '—'
    );
  }

  orderTotal(row: SellerOrderRow): number | string | null | undefined {
    return row.total ?? row.amount;
  }

  orderDate(row: SellerOrderRow): string | null | undefined {
    return row.created_at ?? row.order_date;
  }

  isPaid(status?: string | null): boolean {
    return (status ?? '').trim().toLowerCase() === 'pagado';
  }

  /** Tono del punto de pago: pagado verde, parcial ámbar, sin dato gris, resto rojo. */
  paymentTone(status?: string | null): 'good' | 'warn' | 'bad' | 'neutral' {
    const value = (status ?? '').trim().toLowerCase();
    if (!value) return 'neutral';
    if (this.isPaid(value)) return 'good';
    if (value.includes('parcial')) return 'warn';
    return 'bad';
  }

  openSalesOrder(row: SellerOrderRow): void {
    if (!row.id) return;
    this.dialog.open(SalesOrderDetailDialogComponent, {
      ...ORDER_DETAIL_DIALOG_OPTIONS,
      data: { orderId: row.id },
    });
  }

  private toNumber(value: number | string | null | undefined): number {
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  private loadOrders(): void {
    this.loading.set(true);
    this.failed.set(false);

    this.salesReportService
      .getBySellerOrders({
        view: this.data.view,
        seller_id: this.data.sellerId,
        billing_branch_id: this.data.billingBranchId,
        period: this.data.period,
        fiscal_configuration_id: this.data.fiscalConfigurationId,
        date_from: this.data.period === 'range' ? this.data.dateFrom : undefined,
        date_to: this.data.period === 'range' ? this.data.dateTo : undefined,
      })
      .subscribe({
        next: (res) => {
          this.summary.set(res.summary ?? null);
          this.seller.set(res.seller ?? null);
          this.orders.set(res.orders ?? res.data ?? res.rows ?? []);
          this.loading.set(false);
        },
        error: () => {
          this.summary.set(null);
          this.seller.set(null);
          this.orders.set([]);
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }
}
