import { Component, Inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { Contract } from '../../models/contract.model';
import { HoaPayment } from '../../models/hoa-payment.model';

export interface GenerateHoaDialogData {
  contract: Contract;
  existingPayments?: HoaPayment[];
  suggestedFirstPaymentDate?: string | null;
  suggestedMonthlyAmount?: number | null;
}

@Component({
  selector: 'app-generate-hoa-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LucideAngularModule],
  template: `
    <div class="cdlg">
      <header class="cdlg__head">
        <div class="cdlg__heading">
          <h2 class="cdlg__title">Generar cuotas HOA</h2>
          <p class="cdlg__sub">Contrato <strong>{{ data.contract.contract_number }}</strong></p>
        </div>
        <button type="button" class="cdlg__close" (click)="closeDialog()" aria-label="Cerrar">
          <lucide-icon [img]="X" [size]="16"></lucide-icon>
        </button>
      </header>

      <form class="cdlg__form" [formGroup]="form" (ngSubmit)="onSubmit()">
        <div class="cdlg__body">
          <p class="cdlg__intro">
            Genera cuotas mensuales de HOA. Puedes ejecutar esta acción varias veces para agregar más meses.
          </p>
          <p *ngIf="data.suggestedFirstPaymentDate" class="cdlg__note">
            Sugerencia: el mes siguiente al último vencimiento existente es
            <strong>{{ data.suggestedFirstPaymentDate }}</strong> (puedes cambiarlo).
          </p>

          <div class="cdlg__grid">
            <div class="cdlg__field">
              <label for="first_payment_date">Fecha del primer mes</label>
              <input
                id="first_payment_date"
                type="date"
                formControlName="first_payment_date"
                [class.is-invalid]="form.get('first_payment_date')?.invalid && form.get('first_payment_date')?.touched">
              <p *ngIf="form.get('first_payment_date')?.invalid && form.get('first_payment_date')?.touched"
                 class="cdlg__hint cdlg__hint--error">
                La fecha inicial es requerida
              </p>
            </div>

            <div class="cdlg__field">
              <label for="payments_count">Cantidad de meses</label>
              <input
                id="payments_count"
                type="number"
                min="1"
                step="1"
                formControlName="payments_count"
                [class.is-invalid]="form.get('payments_count')?.invalid && form.get('payments_count')?.touched">
              <p *ngIf="form.get('payments_count')?.invalid && form.get('payments_count')?.touched"
                 class="cdlg__hint cdlg__hint--error">
                La cantidad debe ser mayor a 0
              </p>
            </div>

            <div class="cdlg__field">
              <label for="payment_day">Día de vencimiento (default 5)</label>
              <input
                id="payment_day"
                type="number"
                min="1"
                max="31"
                step="1"
                formControlName="payment_day"
                [class.is-invalid]="form.get('payment_day')?.invalid && form.get('payment_day')?.touched">
              <p *ngIf="form.get('payment_day')?.invalid && form.get('payment_day')?.touched"
                 class="cdlg__hint cdlg__hint--error">
                El día debe estar entre 1 y 31
              </p>
            </div>

            <div class="cdlg__field">
              <label for="monthly_amount">Monto mensual</label>
              <div class="money-field">
                <span>$</span>
                <input
                  id="monthly_amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  formControlName="monthly_amount"
                  placeholder="Ej. 1500.00"
                  [class.is-invalid]="form.get('monthly_amount')?.invalid && form.get('monthly_amount')?.touched">
              </div>
              <p *ngIf="form.get('monthly_amount')?.invalid && form.get('monthly_amount')?.touched"
                 class="cdlg__hint cdlg__hint--error">
                El monto es requerido y debe ser mayor a 0
              </p>
            </div>
          </div>
        </div>

        <footer class="cdlg__foot">
          <button type="button" class="cdlg__btn" (click)="closeDialog()">Cancelar</button>
          <button type="submit" class="cdlg__btn cdlg__btn--primary" [disabled]="form.invalid || generating()">
            {{ generating() ? 'Generando…' : 'Generar cuotas' }}
          </button>
        </footer>
      </form>
    </div>
  `,
  styleUrl: './generate-hoa-dialog.component.scss'
})
export class GenerateHoaDialogComponent {
  readonly X = X;
  form: FormGroup;
  generating = signal(false);

  constructor(
    public dialogRef: MatDialogRef<GenerateHoaDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: GenerateHoaDialogData,
    private fb: FormBuilder
  ) {
    const defaultFirstDate =
      this.data.suggestedFirstPaymentDate ||
      this.data.contract.first_payment_date ||
      this.data.contract.contract_date;

    this.form = this.fb.group({
      first_payment_date: [defaultFirstDate, Validators.required],
      payments_count: [12, [Validators.required, Validators.min(1)]],
      payment_day: [5, [Validators.required, Validators.min(1), Validators.max(31)]],
      monthly_amount: [
        this.data.suggestedMonthlyAmount ?? '',
        [Validators.required, Validators.min(0.01)]
      ]
    });
  }

  onSubmit() {
    if (this.form.valid) {
      this.dialogRef.close(this.form.value);
    }
  }

  closeDialog() {
    this.dialogRef.close();
  }
}
