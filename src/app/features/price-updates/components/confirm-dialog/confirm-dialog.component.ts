import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

/** Confirmación simple con el mismo estilo de los diálogos del módulo. */
@Component({
  selector: 'app-pu-confirm-dialog',
  standalone: true,
  styleUrl: './confirm-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pu-overlay" (click)="cancel.emit()">
      <div class="pu-dialog" role="alertdialog" aria-modal="true" [attr.aria-label]="title" (click)="$event.stopPropagation()">
        <header class="pu-dialog__head">
          <div>
            <h3>{{ title }}</h3>
          </div>
          <button type="button" class="pu-dialog__close" (click)="cancel.emit()" aria-label="Cerrar">×</button>
        </header>
        <div class="pu-dialog__body">
          <p class="cd-message">{{ message }}</p>
          @if (detail) {
            <div class="pu-note" [class.pu-note--warn]="tone !== 'danger'" [class.pu-note--bad]="tone === 'danger'">
              <i class="fi fi-rr-info" aria-hidden="true"></i>
              <span>{{ detail }}</span>
            </div>
          }
        </div>
        <footer class="pu-dialog__foot">
          <button type="button" class="pu-btn" (click)="cancel.emit()">Cancelar</button>
          <button
            type="button"
            class="pu-btn"
            [class.pu-btn--primary]="tone === 'primary'"
            [class.pu-btn--danger]="tone === 'danger'"
            [disabled]="busy"
            (click)="confirm.emit()">
            {{ busy ? 'Un momento…' : confirmLabel }}
          </button>
        </footer>
      </div>
    </div>
  `,
})
export class ConfirmDialogComponent {
  @Input() title = '';
  @Input() message = '';
  @Input() detail: string | null = null;
  @Input() confirmLabel = 'Confirmar';
  @Input() tone: 'primary' | 'danger' = 'primary';
  @Input() busy = false;
  @Output() confirm = new EventEmitter<void>();
  @Output() cancel = new EventEmitter<void>();
}
