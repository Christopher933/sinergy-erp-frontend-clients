import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { PosPrinterSettingsDialogComponent } from '../components/pos-printer-settings-dialog/pos-printer-settings-dialog.component';
import { PosReceiptPrintService } from '../services/pos-receipt-print.service';

/**
 * Antes de imprimir un ticket: si esta PC aún no tiene impresora térmica elegida, se busca
 * en QZ Tray. Con una sola impresora se usa esa; con varias (o si QZ no responde) se abre
 * el selector de impresoras. Devuelve true si al final hay impresora para imprimir.
 */
export async function ensureTicketPrinter(
  dialog: MatDialog,
  printService: PosReceiptPrintService,
): Promise<boolean> {
  if (printService.getPrinterName()) return true;
  try {
    const list = await printService.listPrinters();
    if (list.length === 1) {
      printService.setPrinterName(list[0]);
      return true;
    }
  } catch {
    /* QZ no responde: el selector explica qué hacer */
  }
  const ref = dialog.open(PosPrinterSettingsDialogComponent, {
    width: '480px',
    maxWidth: '95vw',
    panelClass: 'pos-dialog-panel',
    autoFocus: false,
  });
  await firstValueFrom(ref.afterClosed());
  return Boolean(printService.getPrinterName());
}
