import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialogConfig, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import {
  LucideAngularModule,
  Printer,
  RefreshCw,
  Check,
  X,
  Search,
  Receipt,
  FileText,
  PenLine,
  Download,
  CircleAlert,
  CircleCheck,
  Scale,
} from 'lucide-angular';
import { PosReceiptPrintService } from '../../services/pos-receipt-print.service';
import { PosSettingsService } from '../../services/pos-settings.service';
import { PrinterInstallGuideComponent } from '../printer-install-guide/printer-install-guide.component';
import { PosScaleSettingsComponent } from '../pos-scale-settings/pos-scale-settings.component';
import { PrinterKind, printerKind, singleThermalPrinter } from '../../utils/printer-kind.util';
import { TICKET_SIZE_OPTIONS, TicketSize } from '../../utils/raster-ticket-job.util';
import { PASSPRNT_PRINTER, passPrntStoreUrl } from '../../utils/passprnt.util';

/** Config común para abrir el diálogo (caja, punto de venta, pedidos). */
export const POS_PRINTER_DIALOG_CONFIG: MatDialogConfig = {
  width: '640px',
  maxWidth: '96vw',
  panelClass: 'pos-dialog-panel',
  autoFocus: false,
};

type PrinterTarget = 'ticket' | 'invoice';

interface PrinterRow {
  name: string;
  kind: PrinterKind;
  /** Star TSP100: el ticket sale como imagen (lo decide el servicio por nombre o controlador). */
  raster: boolean;
}

const KIND_ORDER: Record<PrinterKind, number> = { thermal: 0, other: 1, virtual: 2 };

@Component({
  selector: 'app-pos-printer-settings-dialog',
  standalone: true,
  imports: [NgTemplateOutlet, FormsModule, MatDialogModule, LucideAngularModule, PrinterInstallGuideComponent, PosScaleSettingsComponent],
  templateUrl: './pos-printer-settings-dialog.component.html',
  styleUrl: './pos-printer-settings-dialog.component.scss',
})
export class PosPrinterSettingsDialogComponent implements OnInit {
  private readonly dialogRef = inject(MatDialogRef<PosPrinterSettingsDialogComponent>);
  private readonly printService = inject(PosReceiptPrintService);
  private readonly posSettings = inject(PosSettingsService);
  /** Pestaña Báscula solo si la organización pesa en el POS (Configuración › Punto de venta). */
  readonly showScale = this.posSettings.weighEnabled;

  readonly Printer = Printer;
  readonly Scale = Scale;
  readonly RefreshCw = RefreshCw;
  readonly Check = Check;
  readonly X = X;
  readonly Search = Search;
  readonly Receipt = Receipt;
  readonly FileText = FileText;
  readonly PenLine = PenLine;
  readonly Download = Download;
  /** Pestaña visible: elegir impresora o la guía para instalar QZ Tray + certificado. */
  readonly tab = signal<'printers' | 'install' | 'scale'>('printers');
  readonly CircleAlert = CircleAlert;
  readonly CircleCheck = CircleCheck;

  /** Celular o tableta: el ticket sale por Star PassPRNT (sin QZ Tray ni lista de impresoras). */
  readonly passPrnt = this.printService.isPassPrntMode();
  readonly passPrntPrinter = PASSPRNT_PRINTER;
  readonly passPrntStoreUrl = passPrntStoreUrl();

  readonly ticketName = signal(this.printService.getPrinterName());
  readonly invoiceName = signal(this.printService.getInvoicePrinterName());
  /** Tamaño del ticket en Star TSP100; se guarda solo si lo cambian (sin elegir, lo decide la organización). */
  readonly ticketSizes = TICKET_SIZE_OPTIONS;
  readonly ticketSize = signal<TicketSize>(this.printService.getTicketSize());
  private ticketSizeChanged = false;
  readonly printers = signal<string[]>([]);
  readonly loading = signal(false);
  /** true después del primer intento de búsqueda (para no mostrar "sin impresoras" al abrir). */
  readonly searched = signal(false);
  readonly error = signal<string | null>(null);
  readonly query = signal('');
  readonly manualOpen = signal(false);
  readonly testing = signal<PrinterTarget | null>(null);
  readonly testResult = signal<{ target: PrinterTarget; ok: boolean; text: string } | null>(null);
  readonly suggested = signal<string | null>(null);

  /** Impresoras ordenadas: térmicas primero, virtuales (PDF/XPS) al final. */
  readonly rows = computed<PrinterRow[]>(() =>
    this.printers()
      .map((name) => {
        const raster = this.printService.isRasterPrinter(name);
        // Una Star renombrada (detectada por controlador) también es de ticket.
        return { name, kind: raster ? 'thermal' : printerKind(name), raster } satisfies PrinterRow;
      })
      .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.name.localeCompare(b.name)),
  );

  readonly ticketIsRaster = computed(() => this.printService.isRasterPrinter(this.ticketName()));

  readonly visibleRows = computed(() => {
    const q = this.query().trim().toLowerCase();
    return q ? this.rows().filter((row) => row.name.toLowerCase().includes(q)) : this.rows();
  });

  readonly thermalCount = computed(() => this.rows().filter((row) => row.kind === 'thermal').length);

  /** Nombre guardado que ya no aparece en Windows (renombrada o desconectada). */
  readonly ticketMissing = computed(() => this.isMissing(this.ticketName()));
  readonly invoiceMissing = computed(() => this.isMissing(this.invoiceName()));

  ngOnInit(): void {
    void this.posSettings.load();
    if (this.passPrnt) {
      this.ticketName.set(PASSPRNT_PRINTER);
      return;
    }
    void this.detectPrinters();
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  assign(target: PrinterTarget, name: string): void {
    const current = target === 'ticket' ? this.ticketName : this.invoiceName;
    // Tocar otra vez la asignada la quita.
    current.set(current() === name ? '' : name);
    this.error.set(null);
    this.testResult.set(null);
    if (target === 'ticket') this.suggested.set(null);
  }

  clear(target: PrinterTarget): void {
    (target === 'ticket' ? this.ticketName : this.invoiceName).set('');
    this.testResult.set(null);
    if (target === 'ticket') this.suggested.set(null);
  }

  selectTicketSize(size: TicketSize): void {
    this.ticketSize.set(size);
    this.ticketSizeChanged = true;
    this.testResult.set(null);
  }

  toggleManual(): void {
    this.manualOpen.update((open) => !open);
  }

  async detectPrinters(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const list = await this.printService.listPrinters();
      this.printers.set(list);
      if (list.length === 0) {
        this.error.set('QZ Tray respondió pero Windows no tiene impresoras instaladas.');
        return;
      }
      // Sin ticket elegido: proponer la única térmica (o la única impresora).
      if (!this.ticketName()) {
        const pick = singleThermalPrinter(list) ?? (list.length === 1 ? list[0] : null);
        if (pick) {
          this.ticketName.set(pick);
          this.suggested.set(pick);
        }
      }
    } catch (err) {
      this.printers.set([]);
      this.error.set(err instanceof Error && err.message ? err.message : 'No se pudo conectar con QZ Tray');
    } finally {
      this.loading.set(false);
      this.searched.set(true);
    }
  }

  async test(target: PrinterTarget): Promise<void> {
    const name = (target === 'ticket' ? this.ticketName() : this.invoiceName()).trim();
    if (!name || this.testing()) return;
    this.testing.set(target);
    this.testResult.set(null);
    try {
      if (target === 'ticket') await this.printService.printTestTicket(name, this.ticketSize());
      else await this.printService.printTestPage(name);
      this.testResult.set({ target, ok: true, text: `Prueba enviada a ${name}. Revisa que haya salido.` });
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'No se pudo imprimir';
      this.testResult.set({ target, ok: false, text: msg });
    } finally {
      this.testing.set(null);
    }
  }

  save(): void {
    this.printService.setPrinterName(this.ticketName().trim());
    if (this.passPrnt) {
      // La factura PDF no se imprime desde celular/tableta: se deja como estaba.
      this.dialogRef.close(true);
      return;
    }
    if (this.ticketSizeChanged) this.printService.setTicketSize(this.ticketSize());
    this.printService.setInvoicePrinterName(this.invoiceName().trim());
    this.dialogRef.close(true);
  }

  private isMissing(name: string): boolean {
    const value = name.trim();
    return !!value && this.printers().length > 0 && !this.printers().includes(value);
  }
}
