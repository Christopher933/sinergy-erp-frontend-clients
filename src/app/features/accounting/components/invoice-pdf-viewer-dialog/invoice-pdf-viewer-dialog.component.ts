import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, Maximize2, Minus, Plus, X } from 'lucide-angular';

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
  // Varios clics seguidos piden el PDF varias veces: solo se abre un visor.
  if (dialog.openDialogs.some((ref) => ref.componentInstance instanceof InvoicePdfViewerDialogComponent)) {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
    return;
  }
  // El ticket mide 80 mm: en un visor ancho el PDF se estira a lo ancho y se ve gigante.
  const width = size === 'ticket' ? 'min(460px, 96vw)' : 'min(1200px, 96vw)';
  const panelClass = ['invoice-pdf-dialog-panel', 'acc-modal-panel'];
  if (size === 'ticket') {
    panelClass.push('invoice-pdf-dialog-panel--ticket');
  }
  dialog.open(InvoicePdfViewerDialogComponent, {
    width,
    maxWidth: '96vw',
    // dvh: alto visible real (en iPad/iPhone 92vh pasaba debajo de la barra de Safari).
    height: '92dvh',
    maxHeight: '92dvh',
    panelClass,
    autoFocus: false,
    data: { url, title, fileName } satisfies InvoicePdfViewerData,
  });
}

/** Límite de pixeles por canvas: Safari en iPad/iPhone deja de pintar arriba de ~16 MP. */
const MAX_CANVAS_PIXELS = 12_000_000;

@Component({
  selector: 'app-invoice-pdf-viewer-dialog',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './invoice-pdf-viewer-dialog.component.html',
  styleUrl: './invoice-pdf-viewer-dialog.component.scss',
})
export class InvoicePdfViewerDialogComponent implements AfterViewInit, OnDestroy {
  private readonly dialogRef = inject(MatDialogRef<InvoicePdfViewerDialogComponent>);
  private readonly data = inject<InvoicePdfViewerData>(MAT_DIALOG_DATA);
  private readonly sanitizer = inject(DomSanitizer);

  readonly X = X;
  readonly Minus = Minus;
  readonly Plus = Plus;
  readonly Maximize2 = Maximize2;
  readonly title = this.data.title?.trim() || 'PDF';
  readonly fileUrl = this.data.url;
  readonly fileName = this.data.fileName?.trim() || '';
  readonly pdfUrl: SafeResourceUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.data.url);

  /**
   * iPad, iPhone y Android no muestran bien un PDF dentro de un iframe (Safari pinta solo
   * la primera hoja a su tamaño, sin ajustar ni desplazar). Ahí se dibuja con pdf.js:
   * cada hoja ajustada al ancho del visor. En computadora se queda el visor del navegador.
   */
  readonly useCanvas =
    typeof window !== 'undefined' && window.matchMedia?.('(hover: none), (pointer: coarse)').matches === true;

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  /** 1 = ajustado al ancho. */
  readonly zoom = signal(1);

  @ViewChild('pages') private pagesRef?: ElementRef<HTMLDivElement>;

  // Documento de pdf.js (tipado suelto: el módulo se carga solo en táctil).
  private pdfDoc: any = null;
  private resizeObserver?: ResizeObserver;
  private renderToken = 0;
  private lastWidth = 0;
  private resizeTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor() {
    // Formato de modal de Contabilidad, sin importar quién abra el visor.
    this.dialogRef.addPanelClass('acc-modal-panel');
  }

  ngAfterViewInit(): void {
    if (this.useCanvas) void this.loadPdf();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.resizeObserver?.disconnect();
    if (this.resizeTimer) clearTimeout(this.resizeTimer);
    void this.pdfDoc?.destroy?.();
    this.pdfDoc = null;
  }

  zoomIn(): void {
    this.setZoom(this.zoom() + 0.25);
  }

  zoomOut(): void {
    this.setZoom(this.zoom() - 0.25);
  }

  fitWidth(): void {
    this.setZoom(1);
  }

  zoomLabel(): string {
    return `${Math.round(this.zoom() * 100)}%`;
  }

  close(): void {
    this.dialogRef.close();
  }

  private setZoom(value: number): void {
    const next = Math.min(3, Math.max(0.5, Math.round(value * 100) / 100));
    if (next === this.zoom()) return;
    this.zoom.set(next);
    void this.renderPages();
  }

  private async loadPdf(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('assets/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      const doc = await pdfjs.getDocument({ url: this.fileUrl }).promise;
      if (this.destroyed) {
        void doc.destroy();
        return;
      }
      this.pdfDoc = doc;
      await this.renderPages();
      this.watchResize();
    } catch {
      this.error.set('No se pudo mostrar el PDF aquí. Usa Descargar para abrirlo.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Re-dibuja al girar el iPad o cambiar el tamaño del visor. */
  private watchResize(): void {
    const host = this.pagesRef?.nativeElement;
    if (!host || typeof ResizeObserver === 'undefined') return;
    this.lastWidth = host.clientWidth;
    this.resizeObserver = new ResizeObserver(() => {
      const width = host.clientWidth;
      if (Math.abs(width - this.lastWidth) < 8) return;
      this.lastWidth = width;
      if (this.resizeTimer) clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => void this.renderPages(), 150);
    });
    this.resizeObserver.observe(host);
  }

  private async renderPages(): Promise<void> {
    const host = this.pagesRef?.nativeElement;
    const doc = this.pdfDoc;
    if (!host || !doc) return;
    const token = ++this.renderToken;
    const available = Math.max(200, host.clientWidth - 24);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const canvases: HTMLCanvasElement[] = [];

    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber);
      if (token !== this.renderToken || this.destroyed) return;
      const base = page.getViewport({ scale: 1 });
      const cssScale = (available / base.width) * this.zoom();
      const cssWidth = base.width * cssScale;
      const cssHeight = base.height * cssScale;
      // Resolución nítida sin pasar el límite de memoria del canvas en iOS.
      const pixelRatio = Math.min(dpr, Math.sqrt(MAX_CANVAS_PIXELS / (cssWidth * cssHeight)));
      const viewport = page.getViewport({ scale: cssScale * pixelRatio });

      const canvas = document.createElement('canvas');
      canvas.className = 'pdf-viewer__page';
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${Math.floor(cssWidth)}px`;
      canvas.style.height = `${Math.floor(cssHeight)}px`;
      const context = canvas.getContext('2d');
      if (!context) continue;
      await page.render({ canvasContext: context, viewport }).promise;
      if (token !== this.renderToken || this.destroyed) return;
      canvases.push(canvas);
    }
    host.replaceChildren(...canvases);
  }
}
