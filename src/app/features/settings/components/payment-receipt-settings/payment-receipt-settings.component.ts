import { ChangeDetectionStrategy, Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { FiscalConfiguration } from '../../models/fiscal-configuration.model';
import { FiscalConfigurationService } from '../../services/fiscal-configuration.service';

/** Recibo electrónico de pago (CEP): con color usa el formato con logo grande; sin color, el general. */
@Component({
  selector: 'app-payment-receipt-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="pr-title">Recibo electrónico de pago (CEP)</p>
    <label class="pr-check">
      <input type="checkbox" [checked]="enabled()" (change)="enabled.set($any($event.target).checked)" />
      Usar el formato con mi logo y mi color
    </label>
    @if (enabled()) {
      <div class="pr-grid">
        <label>
          <span>Color</span>
          <input type="color" [value]="color()" (input)="color.set($any($event.target).value)" />
        </label>
        <label>
          <span>Correo y teléfonos (un dato por renglón)</span>
          <textarea rows="2" maxlength="200" [value]="contact()" (input)="contact.set($any($event.target).value)"></textarea>
        </label>
      </div>
    }
    <button type="button" class="lp-btn" [disabled]="saving()" (click)="save()">{{ saving() ? 'Guardando…' : 'Guardar recibo' }}</button>
  `,
  styles: `
    :host { display: block; margin-top: 16px; padding-top: 14px; border-top: 1px solid #e5e7eb; }
    .pr-title { margin: 0 0 8px; color: #0f172a; font-size: 13px; font-weight: 600; }
    .pr-check { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; color: #334155; font-size: 13px; }
    .pr-grid { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 12px; margin-bottom: 10px; }
    .pr-grid label { display: grid; align-content: start; gap: 4px; }
    .pr-grid span { color: #64748b; font-size: 12px; }
    .pr-grid input { width: 100%; height: 34px; padding: 2px; border: 1px solid #dbe2ea; border-radius: 6px; }
    .pr-grid textarea { width: 100%; padding: 6px 8px; border: 1px solid #dbe2ea; border-radius: 6px; font-size: 13px; resize: vertical; }
  `,
})
export class PaymentReceiptSettingsComponent {
  readonly config = input.required<FiscalConfiguration>();
  readonly saved = output<FiscalConfiguration>();

  private readonly api = inject(FiscalConfigurationService);
  private readonly toast = inject(ToastService);
  readonly enabled = linkedSignal(() => !!this.config().payment_receipt_color);
  readonly color = linkedSignal(() => this.config().payment_receipt_color || '#1e3a8a');
  readonly contact = linkedSignal(() => this.config().payment_receipt_contact ?? '');
  readonly saving = signal(false);

  save(): void {
    this.saving.set(true);
    const payload = { payment_receipt_color: this.enabled() ? this.color() : null, payment_receipt_contact: this.contact().trim() || null };
    this.api.updateFiscalConfiguration(this.config().id, payload).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.saved.emit(updated);
        this.toast.success('Recibo de pago guardado. Aplica a los complementos nuevos.');
      },
      error: (error) => {
        this.saving.set(false);
        this.toast.error(resolveHttpErrorMessage(error, 'No se pudo guardar el recibo de pago'));
      },
    });
  }
}
