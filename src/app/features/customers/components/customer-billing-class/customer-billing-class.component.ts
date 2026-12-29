import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CUSTOMER_BILLING_CLASSES, CustomerBillingClass } from '../../models/customer-billing-class.model';

/** «Este cliente trabaja con»: una sola opción. Solo muestra y avisa; guarda quien lo usa. */
@Component({
  selector: 'app-customer-billing-class',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3 id="cbc-title">Este cliente trabaja con</h3>
    <div class="cbc" role="radiogroup" aria-labelledby="cbc-title">
      @for (option of options; track option.value) {
        <button
          type="button"
          role="radio"
          [class.is-on]="value() === option.value"
          [attr.aria-checked]="value() === option.value"
          [disabled]="disabled()"
          (click)="pick(option.value)"
        >
          <span class="cbc__dot" aria-hidden="true"></span>{{ option.label }}
        </button>
      }
    </div>
    <p>
      Es lo que sale por default. Al facturar se puede cambiar en cada venta.
      @if (value() && !disabled()) { <button type="button" class="cbc__clear" (click)="valueChange.emit(null)">Quitar clasificación</button> }
      @else if (!value()) { <b>Sin clasificar.</b> }
    </p>
  `,
  styles: [
    `
      :host { display: block; max-width: 520px; }
      h3 { margin: 0 0 8px; color: #334155; font-size: 0.84rem; font-weight: 600; }
      p { margin: 10px 0 0; color: #64748b; font-size: 0.78rem; }
      p b { color: #92400e; font-weight: 600; }
      .cbc { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .cbc button {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 40px;
        padding: 6px 12px;
        border: 1px solid #e5e7eb;
        border-radius: 8px;
        background: #fff;
        color: #334155;
        font-size: 0.84rem;
        text-align: left;
        cursor: pointer;
      }
      .cbc button:focus-visible { outline: 2px solid #a5b4fc; outline-offset: 1px; }
      .cbc button:disabled { cursor: default; }
      .cbc button:disabled:not(.is-on) { opacity: 0.55; }
      .cbc .is-on { border-color: #2563eb; background: #eff6ff; color: #0f172a; font-weight: 600; }
      .cbc__dot { flex: none; width: 16px; height: 16px; border: 1.5px solid #94a3b8; border-radius: 50%; background: #fff; }
      .is-on .cbc__dot { border: 5px solid #2563eb; }
      .cbc__clear { padding: 0; border: 0; background: none; color: #2563eb; font-size: inherit; cursor: pointer; }
      @media (max-width: 767.98px) { .cbc button { min-height: 48px; } }
      @media (max-width: 359.98px) { .cbc { grid-template-columns: 1fr; } }
    `,
  ],
})
export class CustomerBillingClassComponent {
  readonly options = CUSTOMER_BILLING_CLASSES;
  readonly value = input<CustomerBillingClass | null | undefined>(null);
  readonly disabled = input(false);
  readonly valueChange = output<CustomerBillingClass | null>();

  pick(value: CustomerBillingClass): void {
    if (value !== this.value()) this.valueChange.emit(value);
  }
}
