import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import type { ClosingSummary } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import type { LedgerContextService } from '../../services/ledger-context.service';

export interface TaxProfileData {
  context: LedgerContextService;
  year: number;
  taxes: ClosingSummary['taxes'];
}

/** Datos del año que da el contador para estimar el ISR y arrastrar el IVA a favor. */
@Component({
  selector: 'app-tax-profile-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="acc-modal" (submit)="$event.preventDefault(); save()">
      <div class="acc-modal__head">
        <div class="acc-modal__heading">
          <h2 class="acc-modal__title">Datos de {{ data.year }}</h2>
          <p class="acc-modal__sub">Te los da tu contador una vez al año</p>
        </div>
        <button type="button" class="acc-modal__close" aria-label="Cerrar" (click)="ref.close()"><lucide-icon [img]="X" [size]="18" /></button>
      </div>
      <div class="acc-modal__body fields">
        <label>
          <span>Coeficiente de utilidad</span>
          <input type="number" min="0" max="1" step="0.0001" inputmode="decimal" placeholder="0.0850" [value]="coefficient()" (input)="coefficient.set($any($event.target).value)" />
          <small>Qué parte de lo que vendes es utilidad, según la última declaración anual. Va con 4 decimales.</small>
        </label>
        <label>
          <span>Pérdidas fiscales por aplicar</span>
          <input type="number" min="0" step="0.01" inputmode="decimal" [value]="losses()" (input)="losses.set($any($event.target).value)" />
          <small>De años anteriores. Bajan el impuesto sobre la renta. Si no hay, déjalo en 0.</small>
        </label>
        <label>
          <span>IVA a favor al empezar {{ data.year }}</span>
          <input type="number" min="0" step="0.01" inputmode="decimal" [value]="credit()" (input)="credit.set($any($event.target).value)" />
          <small>El saldo que quedó de diciembre de {{ data.year - 1 }}.</small>
        </label>
      </div>
      <div class="acc-modal__foot">
        <button type="button" class="acc-btn acc-btn--ghost" (click)="ref.close()">Cancelar</button>
        <button type="submit" class="acc-btn acc-btn--primary" [disabled]="saving()">Guardar</button>
      </div>
    </form>
  `,
  styleUrl: './tax-profile-dialog.component.scss',
})
export class TaxProfileDialogComponent {
  private readonly api = inject(GeneralLedgerService);
  readonly ref = inject(MatDialogRef<TaxProfileDialogComponent, boolean>);
  readonly data = inject<TaxProfileData>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly coefficient = signal(String(this.data.taxes.profile.profit_coefficient ?? ''));
  readonly losses = signal(String(this.data.taxes.profile.tax_losses));
  readonly credit = signal(String(this.data.taxes.profile.vat_credit));
  readonly saving = signal(false);

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
  }

  save(): void {
    if (this.saving()) return;
    this.saving.set(true);
    const { context, year } = this.data;
    this.api
      .saveTaxProfile(context.fiscalId(), year, {
        profit_coefficient: this.coefficient().trim() ? Number(this.coefficient()) : null,
        tax_losses: Number(this.losses() || 0),
        vat_credit: Number(this.credit() || 0),
      })
      .subscribe({
        next: () => this.ref.close(true),
        error: (error) => {
          this.saving.set(false);
          context.showError(error, 'No se pudieron guardar los datos');
        },
      });
  }
}
