import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { CFDI_REGIMEN_RECEPTOR_OPTIONS, CFDI_USO_OPTIONS } from '../../../sales-orders/models/sales-order-electronic-invoice.model';
import { StampingEnvironmentService } from '../../../settings/services/stamping-environment.service';
import { BillingDocument, BillingOrder, BillingPayment, DocumentSeries } from '../../models/delivery-billing.model';
import { DeliveryBillingService } from '../../services/delivery-billing.service';

type DocumentChoice = BillingDocument | 'public';

export interface OrderDocumentDialogData {
  order: BillingOrder;
  document: BillingDocument;
  series: DocumentSeries | null;
}

const PAYMENTS: Array<{ value: BillingPayment; label: string; hint: string }> = [
  { value: 'cash', label: 'Efectivo al chofer', hint: 'El chofer lo cobra y lo entrega en Caja.' },
  { value: 'transfer', label: 'Transferencia', hint: 'El cliente paga por transferencia. El chofer no cobra.' },
  { value: 'credit', label: 'Crédito', hint: 'Se cobra después. Al aplicar el pago se genera su complemento.' },
  { value: 'pending', label: 'Contado, por definir', hint: 'De contado, pero todavía no se sabe cómo paga. Lleva complemento al cobrarse.' },
];

/** Genera la factura, la remisión o la notificación con la que sale una orden. */
@Component({
  selector: 'app-order-document-dialog',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-document-dialog.component.html',
  styleUrl: './order-document-dialog.component.scss',
})
export class OrderDocumentDialogComponent {
  readonly data = inject<OrderDocumentDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<OrderDocumentDialogComponent, boolean>);
  private readonly api = inject(DeliveryBillingService);
  private readonly toast = inject(ToastService);
  private readonly stamping = inject(StampingEnvironmentService);

  readonly order = this.data.order;
  readonly environment = this.stamping.environment;
  readonly usos = CFDI_USO_OPTIONS;
  readonly regimenes = CFDI_REGIMEN_RECEPTOR_OPTIONS;
  /** Lo del cliente es el default; aquí se cambia para esta venta. */
  readonly documents: Array<{ value: DocumentChoice; label: string }> = [
    ...(this.order.public_customer ? [] : [{ value: 'invoice' as const, label: 'Factura' }]),
    { value: 'public', label: 'Factura público' },
    { value: 'remission', label: 'Remisión' },
    { value: 'notice', label: 'Notificación' },
  ];

  readonly choice = signal<DocumentChoice>(this.data.document === 'invoice' && this.order.suggested.as_public ? 'public' : this.data.document);
  readonly isPublic = computed(() => this.choice() === 'public');
  readonly document = computed<BillingDocument>(() => {
    const choice = this.choice();
    return choice === 'public' ? 'invoice' : choice;
  });
  readonly payment = signal<BillingPayment>(this.order.suggested.payment);
  readonly uso = signal('G01');
  readonly regimen = signal('');
  readonly saving = signal(false);
  readonly error = signal('');

  readonly isInvoice = computed(() => this.document() === 'invoice');
  /** Al público en general el SAT no permite crédito ni pago por definir. */
  readonly payments = computed(() =>
    PAYMENTS.filter(({ value }) =>
      this.isInvoice() ? !this.isPublic() || value === 'cash' || value === 'transfer' : value !== 'pending',
    ),
  );
  /** Público a crédito: se propone transferencia para que el chofer no cobre. */
  readonly currentPayment = computed(() => {
    const wanted = this.isPublic() && this.payment() === 'credit' ? 'transfer' : this.payment();
    return this.payments().find((item) => item.value === wanted) ?? this.payments()[0];
  });
  readonly needsRegimen = computed(() => this.isInvoice() && !this.isPublic() && this.order.missing_fiscal.includes('régimen fiscal'));
  /** Lo que no se puede capturar aquí. */
  readonly missing = computed(() =>
    this.isInvoice() && !this.isPublic() ? this.order.missing_fiscal.filter((item) => item !== 'régimen fiscal').join(', ') : '',
  );
  readonly nextFolio = computed(() => {
    const series = this.data.series;
    if (!series) return '';
    const kind = this.document() === 'remission' ? 'RE' : this.document() === 'notice' ? 'N' : this.currentPayment().value === 'credit' ? 'CR' : 'CN';
    return `${kind}-${series[kind]}`;
  });
  readonly canSubmit = computed(() => !this.saving() && !this.missing() && (!this.needsRegimen() || !!this.regimen()));

  constructor() {
    void this.stamping.load();
  }

  submit(): void {
    if (!this.canSubmit()) return;
    this.error.set('');
    this.saving.set(true);
    const invoice = this.isInvoice();
    this.api
      .create(this.order.id, {
        document: this.document(),
        payment: this.currentPayment().value,
        as_public: invoice ? this.isPublic() : undefined,
        uso_cfdi: invoice && !this.isPublic() ? this.uso() : undefined,
        regimen_fiscal: (this.needsRegimen() && this.regimen()) || undefined,
      })
      .subscribe({
        next: ({ folio }) => {
          this.toast.success(`${this.order.folio}: ${folio}`);
          this.ref.close(true);
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(resolveHttpErrorMessage(error, 'No se pudo generar el documento'));
        },
      });
  }

  close(): void {
    this.ref.close(false);
  }
}
