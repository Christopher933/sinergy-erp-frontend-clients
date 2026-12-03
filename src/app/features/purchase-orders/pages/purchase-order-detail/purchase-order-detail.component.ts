import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import { TaxCalculatorService } from '../../services/tax-calculator.service';
import { PurchaseOrder } from '../../models/purchase-order.model';
import { OrderHeaderComponent } from '../../components/order-header/order-header.component';
import { LineItemsTableComponent } from '../../components/line-items-table/line-items-table.component';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { PolluxErrorStateComponent } from '../../../../core/components/pollux-error-state/pollux-error-state.component';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { PaymentsListComponent } from '../../components/payments-list/payments-list.component';
import { PaymentDialogComponent, PaymentFormData } from '../../components/payment-dialog/payment-dialog.component';
import { CancelDialogComponent } from '../../components/cancel-dialog/cancel-dialog.component';
import { isFiscalFlagOn } from '../../../settings/utils/fiscal-tax-flags.util';
import { purchaseOrderDialogConfig } from '../../utils/purchase-order-dialog-config.util';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  selector: 'app-purchase-order-detail',
  standalone: true,
  imports: [
    CommonModule,
    OrderHeaderComponent,
    LineItemsTableComponent,
    PaymentsListComponent,
    SpinnerComponent,
    PolluxErrorStateComponent,
  ],
  templateUrl: './purchase-order-detail.component.html',
  styleUrls: ['./purchase-order-detail.component.scss']
})
export class PurchaseOrderDetailComponent implements OnInit {
  // State signals
  private orderData = signal<PurchaseOrder | null>(null);
  private loadingState = signal<boolean>(false);
  private errorState = signal<string | null>(null);
  
  // Public readonly signals
  order = this.orderData.asReadonly();
  iepsEnabled = computed(() =>
    isFiscalFlagOn(this.order()?.fiscal_configuration?.ieps_enabled, true),
  );
  loading = this.loadingState.asReadonly();
  error = this.errorState.asReadonly();
  
  // Computed: permission flags (simplified - would check actual permissions)
  canEdit = computed(() => {
    const order = this.orderData();
    if (!order) return false;
    const st = order.general_status ?? order.status;
    return st === 'Creada' || st === 'En Proceso';
  });
  
  canDelete = computed(() => {
    const order = this.orderData();
    if (!order) return false;
    
    // Can only delete if:
    // 1. Order has no payments
    // 2. Order is not in "Recibida" status
    const hasNoPayments = !order.payments || order.payments.length === 0;
    const isNotReceived = order.status !== 'Recibida';
    
    return hasNoPayments && isNotReceived;
  });
  
  canChangeStatus = computed(() => {
    const order = this.orderData();
    return order?.status === 'En Proceso';
  });
  
  canAddPayment = computed(() => {
    const order = this.orderData();
    if (!order) return false;
    const status = order.general_status ?? order.status;
    if (status === 'Cancelada') return false;
    const pending = this.getPendingPaymentAmount(order);
    return pending >= 0.01;
  });
  
  canCancel = computed(() => {
    const order = this.orderData();
    return order?.status === 'En Proceso';
  });

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private purchaseOrderService: PurchaseOrderService,
    private taxCalculator: TaxCalculatorService,
    private dialog: MatDialog,
    private toast: ToastService,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadOrder(id);
    }
  }

  /**
   * Load order from API
   */
  loadOrder(id: string): void {
    this.loadingState.set(true);
    this.errorState.set(null);
    
    this.purchaseOrderService.getOrderById(id).subscribe({
      next: (order) => {
        this.orderData.set(order);
        this.loadingState.set(false);
      },
      error: (error) => {
        this.errorState.set(
          resolveHttpErrorMessage(error, 'No se pudo cargar la orden de compra')
        );
        this.loadingState.set(false);
      }
    });
  }

  /**
   * Navigate to edit page
   */
  editOrder(): void {
    const order = this.orderData();
    if (order) {
      this.router.navigate(['/purchase-orders', order.id, 'edit']);
    }
  }

  /**
   * Change order status with validation and confirmation
   */
  changeStatus(): void {
    const order = this.orderData();
    if (!order) return;
    
    // Validate order is in "En Proceso" status
    if (order.status !== 'En Proceso') {
      this.toast.warning('Solo se puede cambiar el estado de órdenes en proceso');
      return;
    }
    
    // Confirm status change to "Recibida"
    if (confirm('¿Cambiar estado a "Recibida"? Esta acción no se puede deshacer.')) {
      this.purchaseOrderService.changeStatus(order.id, 'Recibida').subscribe({
        next: (updatedOrder) => {
          this.orderData.set(updatedOrder);
          this.toast.success('Estado actualizado exitosamente');
        },
        error: (error) => {
          this.toast.error(resolveHttpErrorMessage(error, 'Ocurrió un error. Inténtalo de nuevo.'));
        }
      });
    }
  }

  /**
   * Cancel order using dialog with validation
   */
  cancelOrder(): void {
    const order = this.orderData();
    if (!order) return;
    
    const status = order.general_status ?? order.status;
    if (status !== 'Creada' && status !== 'Recibida') {
      this.toast.warning('Solo se pueden cancelar órdenes creadas o recibidas');
      return;
    }
    
    const dialogRef = this.dialog.open(CancelDialogComponent, purchaseOrderDialogConfig({
      width: '500px',
      disableClose: false
    }));

    dialogRef.afterClosed().subscribe((cancellationReason: string | null) => {
      if (cancellationReason && order) {
        this.purchaseOrderService.cancelOrder(order.id, { reason: cancellationReason }).subscribe({
          next: (updatedOrder) => {
            this.orderData.set(updatedOrder);
            this.toast.success('Orden cancelada exitosamente');
          },
          error: (error) => {
            this.toast.error(resolveHttpErrorMessage(error, 'Ocurrió un error. Inténtalo de nuevo.'));
          }
        });
      }
    });
  }

  /**
   * Delete order with validation
   */
  deleteOrder(): void {
    const order = this.orderData();
    if (!order) return;
    
    // Validate order has no payments registered
    if (order.payments && order.payments.length > 0) {
      this.toast.warning('No se puede eliminar una orden con pagos registrados');
      return;
    }
    
    // Validate order is not in "Recibida" status
    if (order.status === 'Recibida') {
      this.toast.warning('No se puede eliminar una orden recibida');
      return;
    }
    
    if (confirm('¿Estás seguro de que deseas eliminar esta orden? Esta acción no se puede deshacer.')) {
      this.purchaseOrderService.deleteOrder(order.id).subscribe({
        next: () => {
          this.toast.success('Orden eliminada exitosamente');
          this.router.navigate(['/purchase-orders']);
        },
        error: (error) => {
          this.toast.error(resolveHttpErrorMessage(error, 'Ocurrió un error. Inténtalo de nuevo.'));
        }
      });
    }
  }

  private getPendingPaymentAmount(order: PurchaseOrder): number {
    if (order.payments_summary?.amount_pending != null) {
      const pending = Number(order.payments_summary.amount_pending);
      return Number.isFinite(pending) ? Math.round(pending * 100) / 100 : 0;
    }
    const remaining = Number(order.remaining_amount ?? 0);
    if (Number.isFinite(remaining) && remaining > 0) {
      return Math.round(remaining * 100) / 100;
    }
    const paid = (order.payments ?? []).reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const total = Number(order.grand_total ?? 0);
    return Math.max(Math.round((total - paid) * 100) / 100, 0);
  }

  /**
   * Register payment using dialog
   */
  registerPayment(): void {
    const order = this.orderData();
    if (!order) return;

    const remainingAmount = this.getPendingPaymentAmount(order);
    const totalAmount = order.payments_summary
      ? Math.round(
          (Number(order.payments_summary.amount_paid ?? 0) +
            Number(order.payments_summary.amount_pending ?? 0)) *
            100
        ) / 100
      : Number(order.grand_total ?? 0);

    const dialogRef = this.dialog.open(PaymentDialogComponent, purchaseOrderDialogConfig({
      width: '660px',
      data: {
        totalAmount,
        remainingAmount,
        currency: order.payments_summary?.currency ?? order.payment_currency ?? 'MXN'
      },
      disableClose: false
    }));

    dialogRef.afterClosed().subscribe((paymentData: PaymentFormData | null) => {
      if (paymentData && order) {
        this.purchaseOrderService.registerPayment(order.id, paymentData).subscribe({
          next: (result) => {
            const credit = result?.credit_created;
            this.toast.success(
              credit?.amount
                ? `Pago registrado. ${credit.amount} quedan a favor del proveedor.`
                : 'Pago registrado exitosamente',
            );
            this.loadOrder(order.id);
          },
          error: (error) => {
            this.toast.error(resolveHttpErrorMessage(error, 'Ocurrió un error. Inténtalo de nuevo.'));
          }
        });
      }
    });
  }

  /**
   * Go back to list
   */
  goBack(): void {
    this.router.navigate(['/purchase-orders']);
  }

  /**
   * Format currency
   */
  formatCurrency(amount: number): string {
    return this.taxCalculator.formatCurrency(amount);
  }
}
