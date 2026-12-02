import { Component, Inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { Contract } from '../../models/contract.model';

@Component({
  selector: 'app-generate-downpayment-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LucideAngularModule],
  template: `
    <div class="cdlg">
      <header class="cdlg__head">
        <div class="cdlg__heading">
          <h2 class="cdlg__title">Generar cuotas del saldo</h2>
          <p class="cdlg__sub">Contrato <strong>{{ data.contract.contract_number }}</strong></p>
        </div>
        <button type="button" class="cdlg__close" (click)="closeDialog()" aria-label="Cerrar">
          <lucide-icon [img]="X" [size]="16"></lucide-icon>
        </button>
      </header>

      <form class="cdlg__form" [formGroup]="form" (ngSubmit)="onSubmit()">
        <div class="cdlg__body">
          <div class="cdlg__summary">
            <div><span>Abonado hasta ahora</span><strong>{{ appliedAmount | currency:data.contract.currency }}</strong></div>
            <div *ngIf="remainingToSchedule > 0">
              <span>Saldo a cuotizar</span><strong>{{ remainingToSchedule | currency:data.contract.currency }}</strong>
            </div>
          </div>

          <div class="cdlg__grid">
            <div class="cdlg__field">
              <label for="down_payment_target">Meta total de enganche *</label>
              <div
                class="money-field"
                [class.money-field--invalid]="form.get('down_payment_target')?.invalid && form.get('down_payment_target')?.touched">
                <span>$</span>
                <input
                  id="down_payment_target"
                  type="number"
                  step="0.01"
                  min="0.01"
                  formControlName="down_payment_target">
              </div>
            </div>

            <div class="cdlg__field">
              <label for="down_payment_months">Meses *</label>
              <input id="down_payment_months" type="number" min="1" step="1" formControlName="down_payment_months">
            </div>

            <div class="cdlg__field">
              <label for="first_payment_date">Fecha primer pago *</label>
              <input id="first_payment_date" type="date" formControlName="first_payment_date">
            </div>

            <div class="cdlg__field">
              <label for="payment_day">Día de pago mensual</label>
              <input id="payment_day" type="number" min="1" max="31" step="1" formControlName="payment_day">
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
  styleUrl: './generate-downpayment-dialog.component.scss'
})
export class GenerateDownpaymentDialogComponent {
  readonly X = X;
  form: FormGroup;
  generating = signal(false);

  constructor(
    public dialogRef: MatDialogRef<GenerateDownpaymentDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { contract: Contract; appliedAmount?: number },
    private fb: FormBuilder
  ) {
    const target = data.contract.down_payment_target ?? data.contract.down_payment ?? null;
    this.form = this.fb.group({
      down_payment_target: [target, [Validators.required, Validators.min(0.01)]],
      down_payment_months: [data.contract.down_payment_months || 8, [Validators.required, Validators.min(1)]],
      first_payment_date: [
        data.contract.down_payment_first_payment_date || data.contract.first_payment_date || '',
        Validators.required
      ],
      payment_day: [data.contract.down_payment_payment_day || 5, [Validators.min(1), Validators.max(31)]]
    });
  }

  get appliedAmount(): number {
    return this.data.appliedAmount ?? this.data.contract.down_payment ?? 0;
  }

  get remainingToSchedule(): number {
    const target = Number(this.form.get('down_payment_target')?.value) || 0;
    return Math.max(0, target - this.appliedAmount);
  }

  onSubmit(): void {
    if (this.form.valid) {
      this.dialogRef.close(this.form.value);
    }
  }

  closeDialog(): void {
    this.dialogRef.close();
  }
}
