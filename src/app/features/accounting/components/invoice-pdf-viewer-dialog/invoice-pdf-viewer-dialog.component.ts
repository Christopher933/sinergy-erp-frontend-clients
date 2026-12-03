import { Component, inject } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';

export interface InvoicePdfViewerData {
  url: string;
  title?: string;
  /** Nombre del archivo al descargar (p. ej. "CONT-2-16 - Pago #1 - Cliente.pdf"). */
  fileName?: string | null;
}

/** `page`: hoja carta (facturas, órdenes). `ticket`: papel térmico de 80 mm, visor angosto. */
export type InvoicePdfViewerSize = 'page' | 'ticket';

/** Muestra un PDF dentro del sistema (visor grande), encima del detalle que esté abierto. */
export function openInvoicePdfViewer(
  dialog: MatDialog,
  url: string,
  title?: string,
  fileName?: string | null,
  size: InvoicePdfViewerSize = 'page',
): void {
  // El ticket mide 80 mm: en un visor ancho el PDF se estira a lo ancho y se ve gigante.
  const width = size === 'ticket' ? 'min(460px, 96vw)' : 'min(1200px, 96vw)';
  const panelClass = ['invoice-pdf-dialog-panel', 'acc-modal-panel'];
  if (size === 'ticket') {
    panelClass.push('invoice-pdf-dialog-panel--ticket');
  }
  dialog.open(InvoicePdfViewerDialogComponent, {
    width,
    maxWidth: '96vw',
    height: '92vh',
    maxHeight: '92vh',
    panelClass,
    autoFocus: false,
    data: { url, title, fileName } satisfies InvoicePdfViewerData,
  });
}

@Component({
  selector: 'app-invoice-pdf-viewer-dialog',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './invoice-pdf-viewer-dialog.component.html',
  styleUrl: './invoice-pdf-viewer-dialog.component.scss',
})
export class InvoicePdfViewerDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<InvoicePdfViewerDialogComponent>);
  private readonly data = inject<InvoicePdfViewerData>(MAT_DIALOG_DATA);
  private readonly sanitizer = inject(DomSanitizer);

  readonly X = X;
  readonly title = this.data.title?.trim() || 'PDF';
  readonly fileUrl = this.data.url;
  readonly fileName = this.data.fileName?.trim() || '';
  readonly pdfUrl: SafeResourceUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.data.url);

  constructor() {
    // Formato de modal de Contabilidad, sin importar quién abra el visor.
    this.dialogRef.addPanelClass('acc-modal-panel');
  }

  close(): void {
    this.dialogRef.close();
  }
}
