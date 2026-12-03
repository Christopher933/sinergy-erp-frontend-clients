import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { CHANNEL_LABELS, ContractReminderCompose, NotificationChannel } from '../../models/notification.model';
import { NotificationsService } from '../../services/notifications.service';

export interface SendPaymentReminderDialogData {
  contractId: string;
  contractNumber?: string | null;
}

/**
 * Recordatorio de pago manual desde el detalle del contrato (Pagos / Enganche en pagos).
 * Incluye todas las cuotas vencidas del contrato (mensualidades y enganche) con su interés.
 */
@Component({
  selector: 'app-send-payment-reminder-dialog',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './send-payment-reminder-dialog.component.html',
  styleUrl: './send-payment-reminder-dialog.component.scss',
})
export class SendPaymentReminderDialogComponent implements OnInit {
  readonly X = X;
  readonly data = inject<SendPaymentReminderDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<SendPaymentReminderDialogComponent, boolean>);
  private readonly service = inject(NotificationsService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly sending = signal(false);
  readonly compose = signal<ContractReminderCompose | null>(null);
  readonly useWhatsapp = signal(true);
  readonly useEmail = signal(false);
  readonly phone = signal('');
  readonly email = signal('');
  readonly message = signal('');

  readonly channels = computed<NotificationChannel[]>(() => [
    ...(this.useWhatsapp() ? (['whatsapp'] as const) : []),
    ...(this.useEmail() ? (['email'] as const) : []),
  ]);
  readonly canSubmit = computed(
    () =>
      !this.loading() &&
      !this.sending() &&
      !!this.compose()?.has_overdue &&
      this.channels().length > 0 &&
      (!this.useWhatsapp() || !!this.cleanPhone(this.phone())) &&
      (!this.useEmail() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email().trim())),
  );
  readonly overdueLabel = computed(() => {
    const count = this.compose()?.items?.length ?? 0;
    return count === 1 ? '1 cuota vencida' : `${count} cuotas vencidas`;
  });

  get title(): string {
    return this.data.contractNumber ? `Recordatorio de pago · ${this.data.contractNumber}` : 'Recordatorio de pago';
  }

  ngOnInit(): void {
    this.service.composeContractReminder(this.data.contractId).subscribe({
      next: (compose) => {
        this.compose.set(compose);
        this.phone.set(compose.phone || '');
        this.email.set(compose.email || '');
        this.message.set(compose.caption || '');
        // WhatsApp por defecto si está conectado; si no, correo cuando el cliente tiene uno.
        this.useWhatsapp.set(compose.whatsapp_connected);
        this.useEmail.set(!compose.whatsapp_connected && !!compose.email);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo preparar el recordatorio'));
      },
    });
  }

  close(): void {
    if (this.sending()) return;
    this.dialogRef.close(false);
  }

  send(): void {
    if (!this.canSubmit()) return;
    const message = this.message().trim();
    this.sending.set(true);
    this.service
      .sendContractReminder(this.data.contractId, {
        channels: this.channels(),
        ...(this.useWhatsapp() ? { phone: this.cleanPhone(this.phone()) } : {}),
        ...(this.useEmail() ? { email: this.email().trim() } : {}),
        ...(message ? { message } : {}),
      })
      .subscribe({
        next: ({ results }) => {
          this.sending.set(false);
          const ok = results.filter((result) => result.status === 'queued' || result.status === 'sent');
          const bad = results.filter((result) => result.status === 'failed' || result.status === 'skipped');
          if (ok.length) {
            this.toast.success(
              `Recordatorio enviado por ${ok.map((result) => CHANNEL_LABELS[result.channel]).join(' y ')}`,
            );
          }
          for (const result of bad) {
            this.toast.error(`${CHANNEL_LABELS[result.channel]}: ${result.error_message || 'No se pudo enviar'}`);
          }
          if (ok.length) this.dialogRef.close(true);
        },
        error: (error) => {
          this.sending.set(false);
          this.toast.error(resolveHttpErrorMessage(error, 'No se pudo enviar el recordatorio'));
        },
      });
  }

  onPhonePaste(event: ClipboardEvent): void {
    event.preventDefault();
    this.phone.set(this.cleanPhone(event.clipboardData?.getData('text') ?? ''));
  }

  private cleanPhone(value: string): string {
    const trimmed = (value ?? '').trim();
    const digits = trimmed.replace(/\D/g, '');
    return trimmed.startsWith('+') && digits ? `+${digits}` : digits;
  }
}
