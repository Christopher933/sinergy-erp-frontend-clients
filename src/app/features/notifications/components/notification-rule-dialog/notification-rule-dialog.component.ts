import { Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  NotificationChannel,
  NotificationDefaults,
  NotificationRule,
  NotificationRulePayload,
  PaymentReminderKind,
  PaymentReminderPreview,
} from '../../models/notification.model';
import { NotificationsService } from '../../services/notifications.service';

export interface NotificationRuleDialogData {
  rule?: NotificationRule | null;
  defaults: NotificationDefaults;
}

type KindsOption = 'both' | 'payment' | 'downpayment';

/**
 * Editor de una regla de notificación (modal estándar de Configuración, _settings-modal.scss).
 * A la derecha, vista previa con la imagen y el mensaje de ejemplo y cuántos clientes
 * lo recibirían hoy (solo consulta: no envía nada).
 */
@Component({
  selector: 'app-notification-rule-dialog',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './notification-rule-dialog.component.html',
  styleUrl: './notification-rule-dialog.component.scss',
})
export class NotificationRuleDialogComponent implements OnDestroy {
  readonly X = X;
  readonly data = inject<NotificationRuleDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<NotificationRuleDialogComponent, NotificationRule | null>);
  private readonly service = inject(NotificationsService);
  private readonly toast = inject(ToastService);

  readonly isEdit = !!this.data.rule;
  readonly types = this.data.defaults.types;
  readonly variables = this.data.defaults.template_variables;
  readonly channelOptions: Array<{ value: NotificationChannel; label: string; disabled?: boolean; hint?: string }> = [
    { value: 'whatsapp', label: 'WhatsApp' },
    { value: 'email', label: 'Correo' },
    { value: 'sms', label: 'SMS', disabled: true, hint: 'Próximamente' },
  ];

  readonly type = signal(this.data.rule?.type ?? 'payment_reminder');
  readonly name = signal(this.data.rule?.name ?? 'Recordatorio de pago vencido');
  readonly description = signal(this.data.rule?.description ?? '');
  readonly channels = signal<NotificationChannel[]>(this.data.rule?.channels ?? ['whatsapp']);
  readonly kinds = signal<KindsOption>(this.kindsOption(this.data.rule?.config.kinds ?? this.data.defaults.config.kinds));
  readonly minDays = signal(this.data.rule?.config.min_days_overdue ?? this.data.defaults.config.min_days_overdue);
  readonly repeatDays = signal(this.data.rule?.config.repeat_every_days ?? this.data.defaults.config.repeat_every_days);
  readonly timesPerDay = signal<1 | 2>(this.data.rule?.times_per_day === 2 ? 2 : 1);
  readonly sendTimes = signal<string[]>(this.data.rule?.send_times?.length ? [...this.data.rule.send_times] : this.recommended(1));
  readonly message = signal(this.data.rule?.message_template ?? this.data.defaults.message_template);
  readonly enabled = signal(this.data.rule?.enabled ?? false);

  readonly saving = signal(false);
  readonly previewLoading = signal(false);
  readonly preview = signal<PaymentReminderPreview | null>(null);
  readonly previewError = signal('');
  private previewTimer: ReturnType<typeof setTimeout> | null = null;
  private previewSeq = 0;

  readonly nameValid = computed(() => this.name().trim().length >= 3);
  readonly channelsValid = computed(() => this.channels().some((channel) => channel !== 'sms'));
  readonly timesValid = computed(() => {
    const times = this.sendTimes().slice(0, this.timesPerDay());
    return times.every((time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time)) && new Set(times).size === times.length;
  });
  readonly daysValid = computed(
    () => this.isInt(this.minDays(), 1, 365) && this.isInt(this.repeatDays(), 1, 90),
  );
  readonly formValid = computed(
    () => this.nameValid() && this.channelsValid() && this.timesValid() && this.daysValid(),
  );

  readonly kindValues = computed<PaymentReminderKind[]>(() =>
    this.kinds() === 'both' ? ['payment', 'downpayment'] : [this.kinds() as PaymentReminderKind],
  );

  /** "Hoy le llegaría a N clientes · $total". */
  readonly previewSummary = computed(() => {
    const preview = this.preview();
    if (!preview) return '';
    if (!preview.customers) return 'Hoy no hay clientes con pagos vencidos que cumplan estas condiciones.';
    const totals = preview.totals.map((entry) => entry.total_label).join(' + ');
    const people = preview.customers === 1 ? '1 cliente' : `${preview.customers} clientes`;
    return `Hoy le llegaría a ${people} · ${totals}`;
  });

  constructor() {
    // Vista previa con la configuración actual (espera a que se deje de escribir).
    effect(() => {
      const body = {
        config: {
          kinds: this.kindValues(),
          min_days_overdue: Number(this.minDays()) || 1,
          repeat_every_days: Number(this.repeatDays()) || 1,
        },
        message_template: this.message(),
        timezone: this.data.rule?.timezone ?? this.data.defaults.timezone,
        include_image: true,
      };
      if (this.previewTimer) clearTimeout(this.previewTimer);
      this.previewTimer = setTimeout(() => this.loadPreview(body), 500);
    });
  }

  ngOnDestroy(): void {
    if (this.previewTimer) clearTimeout(this.previewTimer);
  }

  close(): void {
    if (this.saving()) return;
    this.dialogRef.close(null);
  }

  toggleChannel(channel: NotificationChannel, checked: boolean): void {
    this.channels.update((list) =>
      checked ? [...new Set([...list, channel])] : list.filter((item) => item !== channel),
    );
  }

  setTimesPerDay(value: 1 | 2): void {
    this.timesPerDay.set(value);
    // Al cambiar las veces al día se proponen los horarios recomendados (editables).
    this.sendTimes.set(this.recommended(value));
  }

  setTime(index: number, value: string): void {
    this.sendTimes.update((list) => {
      const next = [...list];
      next[index] = value;
      return next;
    });
  }

  resetMessage(): void {
    this.message.set(this.data.defaults.message_template);
  }

  save(): void {
    if (!this.formValid() || this.saving()) return;
    const payload: NotificationRulePayload = {
      type: this.type(),
      name: this.name().trim(),
      description: this.description().trim() || null,
      channels: this.channels(),
      enabled: this.enabled(),
      times_per_day: this.timesPerDay(),
      send_times: this.sendTimes().slice(0, this.timesPerDay()),
      timezone: this.data.rule?.timezone ?? this.data.defaults.timezone,
      config: {
        kinds: this.kindValues(),
        min_days_overdue: Number(this.minDays()),
        repeat_every_days: Number(this.repeatDays()),
      },
      message_template: this.message().trim() || null,
    };
    this.saving.set(true);
    const request = this.data.rule
      ? this.service.updateRule(this.data.rule.id, payload)
      : this.service.createRule(payload);
    request.subscribe({
      next: (rule) => {
        this.saving.set(false);
        this.toast.success(this.isEdit ? 'Notificación actualizada' : 'Notificación creada');
        this.dialogRef.close(rule);
      },
      error: (error) => {
        this.saving.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo guardar la notificación'));
      },
    });
  }

  numberValue(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }

  private loadPreview(body: Parameters<NotificationsService['previewDraft']>[0]): void {
    const seq = ++this.previewSeq;
    this.previewLoading.set(true);
    this.service.previewDraft(body).subscribe({
      next: (preview) => {
        if (seq !== this.previewSeq) return;
        this.preview.set(preview);
        this.previewError.set('');
        this.previewLoading.set(false);
      },
      error: (error) => {
        if (seq !== this.previewSeq) return;
        this.previewError.set(resolveHttpErrorMessage(error, 'No se pudo cargar la vista previa'));
        this.previewLoading.set(false);
      },
    });
  }

  private recommended(times: 1 | 2): string[] {
    return [...(this.data.defaults.recommended_send_times[String(times) as '1' | '2'] ?? (times === 2 ? ['10:00', '17:00'] : ['10:00']))];
  }

  private kindsOption(kinds: PaymentReminderKind[]): KindsOption {
    if (kinds.includes('payment') && kinds.includes('downpayment')) return 'both';
    return kinds[0] === 'downpayment' ? 'downpayment' : 'payment';
  }

  private isInt(value: unknown, min: number, max: number): boolean {
    const number = Number(value);
    return Number.isInteger(number) && number >= min && number <= max;
  }
}
