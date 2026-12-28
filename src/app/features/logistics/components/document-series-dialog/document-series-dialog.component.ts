import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { concatMap, from, last } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { DOCUMENT_KIND_LABELS, DocumentSeries, OrderDocumentKind } from '../../models/delivery-billing.model';
import { DeliveryBillingService } from '../../services/delivery-billing.service';

/** Siguiente folio de cada serie. Se usa al empezar, para continuar el consecutivo que ya llevaban. */
@Component({
  selector: 'app-document-series-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="so-modal">
      <div class="so-modal__header">
        <div class="so-modal__heading">
          <h2 class="so-modal__title">Folios</h2>
          <p class="so-modal__subtitle">El siguiente número de cada serie. Cada una lleva su propio consecutivo.</p>
        </div>
        <button type="button" class="so-modal__close" aria-label="Cerrar" [disabled]="saving()" (click)="ref.close(null)">×</button>
      </div>
      <div class="so-modal__body">
        @for (kind of kinds; track kind) {
          <label class="ds-row">
            <b>{{ kind }}</b>
            <span>{{ labels[kind] }}</span>
            <input type="number" inputmode="numeric" min="1" step="1" [value]="values()[kind]" (input)="set(kind, $any($event.target).value)" />
          </label>
        }
        @if (error()) { <p class="ds-error" role="alert">{{ error() }}</p> }
      </div>
      <div class="so-modal__footer">
        <button type="button" class="so-modal__btn so-modal__btn--ghost" [disabled]="saving()" (click)="ref.close(null)">Cancelar</button>
        <button type="button" class="so-modal__btn so-modal__btn--primary" [disabled]="saving()" (click)="save()">{{ saving() ? 'Guardando…' : 'Guardar' }}</button>
      </div>
    </div>
  `,
  styleUrl: './document-series-dialog.component.scss',
})
export class DocumentSeriesDialogComponent {
  private readonly current = inject<DocumentSeries>(MAT_DIALOG_DATA);
  readonly ref = inject(MatDialogRef<DocumentSeriesDialogComponent, DocumentSeries | null>);
  private readonly api = inject(DeliveryBillingService);
  private readonly toast = inject(ToastService);

  readonly kinds: OrderDocumentKind[] = ['RE', 'CN', 'CR', 'N'];
  readonly labels = DOCUMENT_KIND_LABELS;
  readonly values = signal<DocumentSeries>({ ...this.current });
  readonly saving = signal(false);
  readonly error = signal('');

  set(kind: OrderDocumentKind, value: string): void {
    this.values.update((values) => ({ ...values, [kind]: Number(value) }));
  }

  save(): void {
    const values = this.values();
    const changed = this.kinds.filter((kind) => values[kind] !== this.current[kind]);
    if (!changed.length) return this.ref.close(null);
    if (changed.some((kind) => !Number.isInteger(values[kind]) || values[kind] < 1)) {
      return this.error.set('Cada folio debe ser un número entero mayor a cero.');
    }
    this.error.set('');
    this.saving.set(true);
    from(changed)
      .pipe(
        concatMap((kind) => this.api.setSeries(kind, values[kind])),
        last(),
      )
      .subscribe({
        next: (series) => {
          this.toast.success('Folios guardados');
          this.ref.close(series);
        },
        error: (error) => {
          this.saving.set(false);
          this.error.set(resolveHttpErrorMessage(error, 'No se pudieron guardar los folios'));
        },
      });
  }
}
