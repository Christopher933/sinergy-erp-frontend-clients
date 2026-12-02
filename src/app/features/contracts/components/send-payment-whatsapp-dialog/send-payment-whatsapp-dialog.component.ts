import { Component, OnInit, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { PaymentService, ReceiptKind } from '../../services/payment.service';

export interface SendPaymentWhatsappDialogData {
  contractId: string;
  paymentId: string;
  paymentNumber?: string | number | null;
  kind?: ReceiptKind;
}

/** Envía el recibo del pago (PDF) por WhatsApp al teléfono del cliente o al escrito. */
@Component({
  selector: 'app-send-payment-whatsapp-dialog',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './send-payment-whatsapp-dialog.component.html',
  styleUrl: './send-payment-whatsapp-dialog.component.scss',
})
export class SendPaymentWhatsappDialogComponent implements OnInit {
  readonly X = X;
  readonly data = inject<SendPaymentWhatsappDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<SendPaymentWhatsappDialogComponent, boolean>);
  private readonly paymentService = inject(PaymentService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly sending = signal(false);
  readonly phone = signal('');
  readonly message = signal('');
  readonly customerName = signal('');
  readonly attachmentName = signal('');

  get kind(): ReceiptKind {
    return this.data.kind || 'payment';
  }

  get title(): string {
    const label = this.kind === 'downpayment' ? 'Enviar recibo de enganche' : 'Enviar recibo de pago';
    return this.data.paymentNumber ? `${label} #${this.data.paymentNumber}` : label;
  }

  ngOnInit(): void {
    this.paymentService.composeReceiptWhatsapp(this.data.contractId, this.data.paymentId, this.kind).subscribe({
      next: (compose) => {
        this.phone.set(compose.phone || '');
        this.message.set(compose.caption || '');
        this.customerName.set(compose.customer_name || '');
        this.attachmentName.set(compose.attachment_name || '');
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo preparar el recibo'));
      },
    });
  }

  close(): void {
    if (this.sending()) return;
    this.dialogRef.close(false);
  }

  onPhonePaste(event: ClipboardEvent): void {
    event.preventDefault();
    this.phone.set(this.cleanPhone(event.clipboardData?.getData('text') ?? ''));
  }

  send(): void {
    if (this.sending() || this.loading()) return;
    const phone = this.cleanPhone(this.phone());
    if (!phone) {
      this.toast.error('Indica el teléfono de WhatsApp');
      return;
    }
    const message = this.message().trim();
    this.sending.set(true);
    this.paymentService
      .sendReceiptWhatsapp(
        this.data.contractId,
        this.data.paymentId,
        { phone, ...(message ? { message } : {}) },
        this.kind,
      )
      .subscribe({
        next: () => {
          this.sending.set(false);
          this.toast.success('Recibo enviado por WhatsApp');
          this.dialogRef.close(true);
        },
        error: (error) => {
          this.sending.set(false);
          this.toast.error(resolveHttpErrorMessage(error, 'No se pudo enviar por WhatsApp'));
        },
      });
  }

  private cleanPhone(value: string): string {
    const trimmed = (value ?? '').trim();
    const digits = trimmed.replace(/\D/g, '');
    return trimmed.startsWith('+') && digits ? `+${digits}` : digits;
  }
}
