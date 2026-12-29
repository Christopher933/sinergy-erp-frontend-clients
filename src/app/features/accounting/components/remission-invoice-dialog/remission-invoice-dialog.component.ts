import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  CFDI_REGIMEN_RECEPTOR_OPTIONS,
  CFDI_USO_OPTIONS,
} from '../../../sales-orders/models/sales-order-electronic-invoice.model';
import { StampingEnvironmentService } from '../../../settings/services/stamping-environment.service';
import { ApplicationCustomer, ApplicationRow } from '../../models/payment-application.model';
import { RemissionService } from '../../services/remission.service';
import { roundMoney } from '../../utils/receivables.util';

export interface RemissionInvoiceData {
  customer: ApplicationCustomer;
  rows: ApplicationRow[];
}

/** Clave SAT de la forma de pago. */
const METHODS = [
  { id: '03', label: 'Transferencia' },
  { id: '01', label: 'Efectivo' },
  { id: '02', label: 'Cheque' },
  { id: '04', label: 'Tarjeta' },
];

/** Una factura para las remisiones marcadas. El pago se aplica después, en Aplicar pagos. */
@Component({
  selector: 'app-remission-invoice-dialog',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './remission-invoice-dialog.component.html',
  styleUrl: './remission-invoice-dialog.component.scss',
})
export class RemissionInvoiceDialogComponent {
  readonly data = inject<RemissionInvoiceData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<RemissionInvoiceDialogComponent, boolean>);
  private readonly remissions = inject(RemissionService);
  private readonly toast = inject(ToastService);
  private readonly stamping = inject(StampingEnvironmentService);

  readonly environment = this.stamping.environment;
  readonly methods = METHODS;
  readonly usos = CFDI_USO_OPTIONS.filter((option) => !['CP01', 'CN01'].includes(option.id));
  readonly regimenes = CFDI_REGIMEN_RECEPTOR_OPTIONS;
  readonly orders = this.data.rows.flatMap((row) => row.orders);
  readonly total = roundMoney(this.orders.reduce((sum, order) => sum + order.total, 0));
  /** Ya pagadas: la factura solo puede salir de contado. */
  readonly settled = this.orders.every((order) => order.balance <= 0.009);
  readonly partial = this.orders.filter((order) => order.paid > 0.009).map((order) => order.document_folio ?? order.folio);
  readonly needsRegimen = !this.data.customer.regimen;
  readonly missing = [
    !this.data.customer.rfc && 'RFC',
    !this.data.customer.razon_social && 'razón social',
    !this.data.customer.postal_code && 'código postal fiscal',
  ].filter(Boolean).join(', ');

  readonly uso = signal('G03');
  readonly regimen = signal('');
  readonly paymentMethod = signal<'PUE' | 'PPD'>(this.settled ? 'PUE' : 'PPD');
  readonly method = signal('03');
  readonly saving = signal(false);
  readonly error = signal('');
  readonly canSubmit = computed(() => !this.saving() && !this.missing && (!this.needsRegimen || !!this.regimen()));

  constructor() {
    void this.stamping.load();
  }

  submit(): void {
    if (!this.canSubmit()) return;
    this.error.set('');
    this.saving.set(true);
    this.remissions
      .invoice({
        customer_id: this.data.customer.id,
        order_ids: this.orders.map((order) => order.sales_order_id),
        uso_cfdi: this.uso(),
        metodo_pago: this.paymentMethod(),
        forma_pago: this.paymentMethod() === 'PUE' ? this.method() : undefined,
        regimen_fiscal: this.regimen() || undefined,
      })
      .subscribe({
        next: (invoice) => {
          this.toast.success(`Factura ${invoice.folio} timbrada.`);
          this.ref.close(true);
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(resolveHttpErrorMessage(error, 'No se pudo facturar'));
        },
      });
  }

  close(): void {
    this.ref.close(false);
  }
}
