import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import type { EntriesRequestType } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import type { LedgerContextService } from '../../services/ledger-context.service';
import { periodLabel } from '../../utils/ledger-format.util';
import { readBlobError } from '../../utils/read-blob-error.util';

const REQUESTS: Array<[EntriesRequestType, string]> = [
  ['AF', 'Una revisión a la empresa'],
  ['FC', 'Una revisión a un cliente o proveedor'],
  ['DE', 'Una devolución de impuestos'],
  ['CO', 'Una compensación de impuestos'],
];

/** Pólizas del mes en XML. El SAT solo las pide en casos concretos y el archivo lleva el número de esa solicitud. */
@Component({
  selector: 'app-sat-entries-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="acc-modal" (submit)="$event.preventDefault(); download()">
      <div class="acc-modal__head">
        <div class="acc-modal__heading">
          <h2 class="acc-modal__title">Pólizas para el SAT</h2>
          <p class="acc-modal__sub">{{ period }} · Solo cuando el SAT las pide</p>
        </div>
        <button type="button" class="acc-modal__close" aria-label="Cerrar" (click)="ref.close()"><lucide-icon [img]="X" [size]="18" /></button>
      </div>
      <div class="acc-modal__body fields">
        <label>
          <span>¿Por qué las pidió?</span>
          <select (change)="type.set($any($event.target).value)">
            @for (request of requests; track request[0]) {
              <option [value]="request[0]" [selected]="request[0] === type()">{{ request[1] }}</option>
            }
          </select>
        </label>
        <label>
          <span>{{ order() ? 'Número de orden' : 'Número de trámite' }}</span>
          <input type="text" maxlength="20" autocapitalize="characters" [placeholder]="order() ? 'ABC1234567/26' : 'AB123456789012'" [value]="number()" (input)="number.set($any($event.target).value)" />
          <small>Viene en el documento que mandó el SAT.</small>
        </label>
      </div>
      <div class="acc-modal__foot">
        <button type="button" class="acc-btn acc-btn--ghost" (click)="ref.close()">Cancelar</button>
        <button type="submit" class="acc-btn acc-btn--primary" [disabled]="busy() || !number().trim()">Descargar</button>
      </div>
    </form>
  `,
  styleUrl: './sat-entries-dialog.component.scss',
})
export class SatEntriesDialogComponent {
  private readonly api = inject(GeneralLedgerService);
  readonly ref = inject(MatDialogRef<SatEntriesDialogComponent>);
  readonly data = inject<{ context: LedgerContextService }>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly requests = REQUESTS;
  readonly period = periodLabel(this.data.context.period());
  readonly type = signal<EntriesRequestType>('AF');
  readonly number = signal('');
  readonly order = computed(() => this.type() === 'AF' || this.type() === 'FC');
  readonly busy = signal(false);

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
  }

  download(): void {
    const { context } = this.data;
    if (this.busy() || !this.number().trim()) return;
    this.busy.set(true);
    this.api.entriesFile(context.fiscalId(), context.period(), this.type(), this.number().trim()).subscribe({
      next: () => this.ref.close(),
      error: async (error) => {
        this.busy.set(false);
        context.showError(await readBlobError(error), 'No se pudo generar el archivo');
      },
    });
  }
}
