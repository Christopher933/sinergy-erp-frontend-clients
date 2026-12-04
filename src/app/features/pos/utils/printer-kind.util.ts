/** Tipo de impresora deducido de su nombre en Windows (QZ Tray solo da el nombre). */
export type PrinterKind = 'thermal' | 'virtual' | 'other';

// Impresoras que no imprimen en papel (PDF, XPS, OneNote, fax).
const VIRTUAL_RE = /\b(pdf|xps|onenote|fax|send to|enviar a|document writer|pdfcreator|cutepdf|anydesk|teamviewer)\b/i;
// Marcas/modelos de ticket (58/80 mm).
const THERMAL_RE =
  /bixolon|srp-|epson\s*tm|\btm-[a-z0-9]|star\s*(tsp|mc|sp)|tsp\d|xprinter|\bxp-\d|\bpos\b|\bpos-?\d+|thermal|t[ée]rmica|receipt|ticket|\b(58|80)\s*mm|citizen\s*ct|zjiang|rongta|3nstar|ec\s*line|digital\s*pos/i;

export function printerKind(name: string): PrinterKind {
  const value = name ?? '';
  if (VIRTUAL_RE.test(value)) return 'virtual';
  if (THERMAL_RE.test(value)) return 'thermal';
  return 'other';
}

/** Única impresora térmica de la lista, o null si hay cero o varias. */
export function singleThermalPrinter(list: string[]): string | null {
  const thermal = list.filter((name) => printerKind(name) === 'thermal');
  return thermal.length === 1 ? thermal[0] : null;
}
