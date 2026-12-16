import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, Printer, X } from 'lucide-angular';
import { DirectSaleCorte, POSService } from '../../services/pos.service';
import { PosReceiptPrintService } from '../../services/pos-receipt-print.service';
import { PosSaleReceipt } from '../../models/pos-receipt.model';
import { printTicketWithPrinterFallback } from '../../utils/ensure-ticket-printer.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';

/** La base regresa «2026-12-16 00:40:24» en UTC sin zona: se lee como UTC. */
function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const text = String(value).trim();
  return new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(text) ? text : `${text.replace(' ', 'T')}Z`);
}

/**
 * Cortes de venta directa: se inicia un corte, las ventas cobradas se ligan a él y al cerrarlo
 * se imprime un ticket con todas. Puede haber varios en el día; los cerrados se reimprimen.
 */
@Component({
  selector: 'app-pos-cortes-dialog',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './pos-cortes-dialog.component.html',
  styleUrls: ['./pos-cortes-dialog.component.scss'],
})
export class PosCortesDialogComponent implements OnInit {
  readonly X = X;
  readonly Printer = Printer;

  private readonly pos = inject(POSService);
  private readonly printer = inject(PosReceiptPrintService);
  private readonly dialog = inject(MatDialog);
  private readonly dialogRef = inject(MatDialogRef<PosCortesDialogComponent>);

  readonly cortes = signal<DirectSaleCorte[]>([]);
  readonly loading = signal(true);
  readonly busyId = signal<string>('');
  readonly error = signal('');
  readonly confirmCloseId = signal('');

  readonly openCorte = computed(() => this.cortes().find((c) => c.status === 'open') ?? null);
  readonly closedCortes = computed(() => this.cortes().filter((c) => c.status !== 'open').reverse());

  ngOnInit(): void {
    this.load();
  }

  close(): void {
    this.dialogRef.close();
  }

  time(value: string | null): string {
    const date = toDate(value);
    if (!date) return '';
    return date.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([ap])\.?\s?m\.?/i, ' $1m');
  }

  money(value: number): string {
    return `$${Number(value || 0).toFixed(2)}`;
  }

  start(): void {
    this.busyId.set('new');
    this.error.set('');
    this.pos.openDirectSaleCorte().subscribe({
      next: () => {
        this.busyId.set('');
        this.load();
      },
      error: (err) => {
        this.busyId.set('');
        this.error.set(resolveHttpErrorMessage(err, 'No se pudo iniciar el corte'));
        this.load();
      },
    });
  }

  askClose(corte: DirectSaleCorte): void {
    this.confirmCloseId.set(corte.id);
  }

  closeCorte(corte: DirectSaleCorte): void {
    this.confirmCloseId.set('');
    this.busyId.set(corte.id);
    this.error.set('');
    this.pos.closeDirectSaleCorte(corte.id).subscribe({
      next: async (res) => {
        this.busyId.set('');
        this.load();
        await this.print(res.ticket);
      },
      error: (err) => {
        this.busyId.set('');
        this.error.set(resolveHttpErrorMessage(err, 'No se pudo cerrar el corte'));
        this.load();
      },
    });
  }

  reprint(corte: DirectSaleCorte): void {
    this.busyId.set(corte.id);
    this.error.set('');
    this.pos.getDirectSaleCorteTicket(corte.id).subscribe({
      next: async (res) => {
        this.busyId.set('');
        await this.print(res.ticket);
      },
      error: (err) => {
        this.busyId.set('');
        this.error.set(resolveHttpErrorMessage(err, 'No se pudo leer el ticket del corte'));
      },
    });
  }

  private async print(ticket: PosSaleReceipt | null | undefined): Promise<void> {
    if (!ticket?.escpos_base64) {
      this.error.set('No llegó el ticket del corte.');
      return;
    }
    try {
      const printed = await printTicketWithPrinterFallback(this.dialog, this.printer, () =>
        this.printer.printReceipt(ticket, 1),
      );
      if (!printed) this.error.set('Elige la impresora de tickets para imprimir.');
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'No se pudo imprimir el ticket');
    }
  }

  private load(): void {
    this.loading.set(true);
    this.pos.getDirectSaleCortes().subscribe({
      next: (res) => {
        this.cortes.set(res?.cortes ?? []);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(resolveHttpErrorMessage(err, 'No se pudieron cargar los cortes'));
      },
    });
  }
}
