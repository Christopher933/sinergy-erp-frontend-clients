/**
 * Cómo hay que mandarle el ticket a una impresora:
 * - 'escpos': comandos ESC/POS en crudo (Epson, Bixolon, Xprinter, etc.).
 * - 'raster': solo entiende imagen (Star TSP100 / futurePRNT); el ticket se manda como HTML
 *   y el controlador de Windows lo convierte a imagen y corta solo.
 */
export type PrinterPrintMode = 'escpos' | 'raster';

/** Datos que QZ Tray devuelve en `qz.printers.details()` (solo usamos nombre y controlador). */
export interface PrinterDetails {
  name: string;
  driver?: string | null;
}

// Familia Star TSP100 (TSP100, TSP113, TSP143IIIBI/U/LAN, TSP143IV…): solo raster.
// En Mac la cola de CUPS usa guion bajo («Star_TSP143IIIBI»), por eso no basta \b.
const STAR_RASTER_MODEL_RE = /(?:^|[^a-z0-9])TSP[\s_-]?1\d\d(?!\d)|(?:^|[^a-z0-9])TSP100(?![a-z0-9])|futureprnt/i;

/** Modo de impresión deducido solo del nombre de la impresora en Windows. */
export function printerModeFromName(name: string | null | undefined): PrinterPrintMode {
  return STAR_RASTER_MODEL_RE.test(name ?? '') ? 'raster' : 'escpos';
}

/**
 * Modo de impresión con nombre y, si QZ lo dio, el controlador. Basta que uno de los dos sea
 * de la familia Star TSP100 (la PC puede haber renombrado la impresora a "Caja 1").
 */
export function printerMode(details: PrinterDetails | null | undefined, name?: string): PrinterPrintMode {
  const printerName = details?.name ?? name ?? '';
  if (printerModeFromName(printerName) === 'raster') return 'raster';
  const driver = details?.driver ?? '';
  // Controlador Star de esa familia: "Star TSP100 Cutter (TSP143)", "Star TSP143IIIBI", futurePRNT.
  if (driver && STAR_RASTER_MODEL_RE.test(driver)) return 'raster';
  return 'escpos';
}
