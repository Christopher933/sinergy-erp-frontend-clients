import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';

export interface ConfirmDialogData {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDangerous?: boolean;
}

/**
 * ConfirmDialogComponent
 * Reusable confirmation dialog for user actions
 * 
 * Usage:
 * this.dialog.open(ConfirmDialogComponent, {
 *   data: {
 *     title: 'Delete Role',
 *     message: 'Are you sure you want to delete this role?',
 *     confirmText: 'Delete',
 *     cancelText: 'Cancel',
 *     isDangerous: true
 *   }
 * }).afterClosed().subscribe(result => {
 *   if (result) {
 *     // User confirmed
 *   }
 * });
 */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule],
  template: `
    <div class="cfd" role="alertdialog" [attr.aria-label]="data.title">
      <header class="cfd-head">
        <h2 class="cfd-head__title">{{ data.title }}</h2>
        <button type="button" class="cfd-close" (click)="onCancel()" aria-label="Cerrar">
          <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
          </svg>
        </button>
      </header>

      <div class="cfd-body">
        <p>{{ data.message }}</p>
      </div>

      <footer class="cfd-foot">
        <button type="button" class="cfd-btn cfd-btn--ghost" (click)="onCancel()">
          {{ data.cancelText || 'Cancelar' }}
        </button>
        <button
          type="button"
          class="cfd-btn"
          [class.cfd-btn--danger]="data.isDangerous"
          [class.cfd-btn--primary]="!data.isDangerous"
          (click)="onConfirm()">
          {{ data.confirmText || 'Confirmar' }}
        </button>
      </footer>
    </div>
  `,
  styles: [`
    /* Panel: estándar de modales Pólux (radio 14px, sombra suave). Clase agregada con addPanelClass. */
    ::ng-deep .cdk-overlay-container .cdk-overlay-pane.cfd-dialog-panel {
      max-width: min(560px, 96vw) !important;
    }
    ::ng-deep .cdk-overlay-container .cdk-overlay-pane.cfd-dialog-panel .mat-mdc-dialog-container,
    ::ng-deep .cdk-overlay-container .cdk-overlay-pane.cfd-dialog-panel .mat-mdc-dialog-surface {
      padding: 0 !important;
      overflow: hidden !important;
      border-radius: 14px !important;
      background: #fff !important;
    }
    ::ng-deep .cdk-overlay-container .cdk-overlay-pane.cfd-dialog-panel .mat-mdc-dialog-surface {
      box-shadow: 0 24px 60px -20px rgba(15, 23, 42, 0.35) !important;
    }

    .cfd {
      display: flex;
      flex-direction: column;
      width: 440px;
      max-width: 100%;
      background: #fff;
    }
    .cfd-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      min-height: 56px;
      padding: 0.6rem 0.75rem 0.6rem 1.25rem;
      border-bottom: 1px solid #f1f5f9;
    }
    .cfd-head__title {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
      letter-spacing: -0.02em;
      color: #0f172a;
    }
    .cfd-close {
      display: inline-flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: #64748b;
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .cfd-close:hover { background: #f1f5f9; color: #0f172a; }
    .cfd-body { padding: 16px 20px; }
    .cfd-body p {
      margin: 0;
      font-size: 0.84rem;
      line-height: 1.5;
      color: #475569;
      overflow-wrap: anywhere;
    }
    .cfd-foot {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      padding: 0.7rem 1.25rem;
      border-top: 1px solid #f1f5f9;
    }
    .cfd-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 34px;
      padding: 0 0.95rem;
      border: 1px solid transparent;
      border-radius: 8px;
      font-family: inherit;
      font-size: 0.8rem;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      transition: background-color 0.15s ease;
    }
    .cfd-btn:focus-visible { outline: none; box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.18); }
    .cfd-btn--ghost { border-color: #e2e8f0; background: #fff; color: #334155; }
    .cfd-btn--ghost:hover { background: #f8fafc; }
    .cfd-btn--primary { background: #4f46e5; color: #fff; }
    .cfd-btn--primary:hover { background: #4338ca; }
    .cfd-btn--danger { background: #dc2626; color: #fff; }
    .cfd-btn--danger:hover { background: #b91c1c; }

    @media (max-width: 639.98px) {
      .cfd { width: 100%; }
      .cfd-head { padding-left: 1rem; }
      .cfd-body { padding: 14px 16px; }
      .cfd-foot { padding: 0.6rem 1rem; }
      .cfd-foot .cfd-btn { flex: 1 1 0; }
    }
  `]
})
export class ConfirmDialogComponent {
  constructor(
    public dialogRef: MatDialogRef<ConfirmDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: ConfirmDialogData
  ) {
    this.dialogRef.addPanelClass('cfd-dialog-panel');
  }

  onCancel(): void {
    this.dialogRef.close(false);
  }

  onConfirm(): void {
    this.dialogRef.close(true);
  }
}
