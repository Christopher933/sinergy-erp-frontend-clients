import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { Observable } from 'rxjs';
import { FILINGS } from '../../config/labels.config';
import type { Obligation } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import type { LedgerContextService } from '../../services/ledger-context.service';
import { periodLabel } from '../../utils/ledger-format.util';

export interface FilingData {
  context: LedgerContextService;
  obligation: Obligation;
  /** Importe estimado, solo para el pago mensual. */
  suggested: number | null;
}

/** Anota que una declaración ya se presentó. No envía nada al SAT. */
@Component({
  selector: 'app-filing-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="acc-modal" (submit)="$event.preventDefault(); save()">
      <div class="acc-modal__head">
        <div class="acc-modal__heading">
          <h2 class="acc-modal__title">{{ label }}</h2>
          <p class="acc-modal__sub">{{ period }} · Solo se anota aquí, no se envía al SAT</p>
        </div>
        <button type="button" class="acc-modal__close" aria-label="Cerrar" (click)="ref.close()"><lucide-icon [img]="X" [size]="18" /></button>
      </div>
      <div class="acc-modal__body fields">
        <label>
          <span>Fecha en que se presentó</span>
          <input type="date" required [value]="date()" (input)="date.set($any($event.target).value)" />
        </label>
        <label>
          <span>Folio del acuse</span>
          <input type="text" maxlength="60" placeholder="Opcional" [value]="reference()" (input)="reference.set($any($event.target).value)" />
        </label>
        @if (withAmount) {
          <label>
            <span>Importe pagado</span>
            <input type="number" min="0" step="0.01" inputmode="decimal" [value]="amount()" (input)="amount.set($any($event.target).value)" />
          </label>
        }
      </div>
      <div class="acc-modal__foot">
        @if (data.obligation.filing) {
          <button type="button" class="acc-btn acc-btn--ghost remove" [disabled]="saving()" (click)="remove()">Quitar</button>
        }
        <button type="button" class="acc-btn acc-btn--ghost" (click)="ref.close()">Cancelar</button>
        <button type="submit" class="acc-btn acc-btn--primary" [disabled]="saving() || !date()">Guardar</button>
      </div>
    </form>
  `,
  styleUrl: './filing-dialog.component.scss',
})
export class FilingDialogComponent {
  private readonly api = inject(GeneralLedgerService);
  readonly ref = inject(MatDialogRef<FilingDialogComponent, boolean>);
  readonly data = inject<FilingData>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly label = FILINGS[this.data.obligation.kind].label;
  readonly period = periodLabel(this.data.context.period());
  readonly withAmount = ['monthly_taxes', 'annual'].includes(this.data.obligation.kind);
  readonly date = signal(this.data.obligation.filing?.filed_on ?? formatDate(new Date(), 'yyyy-MM-dd', 'en-US'));
  readonly reference = signal(this.data.obligation.filing?.reference ?? '');
  readonly amount = signal(
    String((this.data.obligation.filing ? this.data.obligation.filing.amount : this.data.suggested) ?? ''),
  );
  readonly saving = signal(false);

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
  }

  save(): void {
    const { context, obligation } = this.data;
    this.run(
      this.api.saveFiling(context.fiscalId(), context.period(), obligation.kind, {
        filed_on: this.date(),
        reference: this.reference().trim() || null,
        amount: this.withAmount && this.amount() !== '' ? Number(this.amount()) : null,
      }),
    );
  }

  remove(): void {
    const { context, obligation } = this.data;
    this.run(this.api.removeFiling(context.fiscalId(), context.period(), obligation.kind));
  }

  private run(request: Observable<void>): void {
    if (this.saving()) return;
    this.saving.set(true);
    request.subscribe({
      next: () => this.ref.close(true),
      error: (error) => {
        this.saving.set(false);
        this.data.context.showError(error, 'No se pudo guardar');
      },
    });
  }
}
