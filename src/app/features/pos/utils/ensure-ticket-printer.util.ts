import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import {
  POS_PRINTER_DIALOG_CONFIG,
  PosPrinterSettingsDialogComponent,
} from '../components/pos-printer-settings-dialog/pos-printer-settings-dialog.component';
import { PosReceiptPrintService } from '../services/pos-receipt-print.service';
import { singleThermalPrinter } from './printer-kind.util';

/**
 * Antes de imprimir un ticket: si esta PC aún no tiene impresora térmica elegida, se busca
 * en QZ Tray. Con una sola impresora (o una sola térmica) se usa esa; con varias (o si QZ no responde) se abre
 * el selector de impresoras. Devuelve true si al final hay impresora para imprimir.
 */
export async function ensureTicketPrinter(
  dialog: MatDialog,
  printService: PosReceiptPrintService,
): Promise<boolean> {
  if (printService.getPrinterName()) return true;
  try {
    const list = await printService.listPrinters();
    // Una sola impresora, o una sola térmica entre varias (las PDF/XPS no cuentan).
    const pick = list.length === 1 ? list[0] : singleThermalPrinter(list);
    if (pick) {
      printService.setPrinterName(pick);
      return true;
    }
  } catch {
    /* QZ no responde: el selector explica qué hacer */
  }
  const ref = dialog.open(PosPrinterSettingsDialogComponent, POS_PRINTER_DIALOG_CONFIG);
  await firstValueFrom(ref.afterClosed());
  return Boolean(printService.getPrinterName());
}

/**
 * Imprime el ticket. Si falla (QZ Tray cerrado, impresora apagada o con otro nombre),
 * abre el selector de impresoras —que dice qué revisar— y, si guardan una, reintenta una vez.
 * Así nadie se queda atorado con una impresora vieja guardada en la PC.
 * Devuelve false si no hay impresora elegida; lanza el error si el reintento también falla.
 */
export async function printTicketWithPrinterFallback(
  dialog: MatDialog,
  printService: PosReceiptPrintService,
  print: () => Promise<void>,
): Promise<boolean> {
  if (!(await ensureTicketPrinter(dialog, printService))) return false;
  try {
    await print();
    return true;
  } catch (firstError) {
    const ref = dialog.open(PosPrinterSettingsDialogComponent, POS_PRINTER_DIALOG_CONFIG);
    const saved = await firstValueFrom(ref.afterClosed());
    if (!saved || !printService.getPrinterName()) throw firstError;
    await print();
    return true;
  }
}
