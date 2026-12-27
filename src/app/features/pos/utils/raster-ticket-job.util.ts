import { buildEscPosPrintLines } from './escpos-preview.util';
import { buildEscPosTicketHtml, TICKET_PRINT_WIDTH_MM } from './escpos-ticket-html.util';

/**
 * Tamaño del ticket en impresoras que imprimen imagen (Star TSP100 con QZ Tray), por computadora:
 * - 'normal': 72 mm exactos, sin reescalar (como siempre).
 * - 'fit': QZ lo agranda hasta el ancho de la hoja del controlador. Si Windows tiene la impresora en
 *   hoja carta, el controlador encoge la hoja al rollo y el ticket «normal» sale a un tercio.
 * - 'double' / 'triple': aumento fijo, por si el controlador no respeta el ajuste.
 */
export type TicketSize = 'normal' | 'fit' | 'double' | 'triple';

export const TICKET_SIZE_OPTIONS: readonly { value: TicketSize; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'fit', label: 'Ajustar al papel' },
  { value: 'double', label: 'Doble' },
  { value: 'triple', label: 'Triple' },
];

// Triple: 2.8 × 72 mm = 202 mm, lo que cabe en una hoja carta sin cortarse.
const SIZE_ZOOM: Record<TicketSize, number> = { normal: 1, fit: 1, double: 2, triple: 2.8 };

export function parseTicketSize(value: string | null | undefined): TicketSize | null {
  return TICKET_SIZE_OPTIONS.find((option) => option.value === value)?.value ?? null;
}

export type QzConfigOptions = {
  jobName?: string;
  units?: 'in' | 'cm' | 'mm';
  margins?: number;
  scaleContent?: boolean;
  colorType?: 'color' | 'grayscale' | 'blackwhite' | 'default';
  interpolation?: 'bicubic' | 'bilinear' | 'nearest-neighbor';
};

/**
 * Trabajo de imagen para impresoras raster: ancho imprimible de 72 mm, sin márgenes (el alto sale
 * del contenido) y en blanco y negro puro para el cabezal térmico. Solo reescala con 'fit'.
 */
export function rasterTicketConfig(jobName: string, size: TicketSize = 'normal'): QzConfigOptions {
  return {
    jobName,
    units: 'mm',
    margins: 0,
    scaleContent: size === 'fit',
    colorType: 'blackwhite',
    interpolation: 'nearest-neighbor',
  };
}

/** El ticket ESC/POS ya decodificado, pasado a HTML de 72 mm (por el aumento elegido). */
export function rasterTicketData(bytes: Uint8Array, size: TicketSize = 'normal'): Record<string, unknown> {
  const zoom = SIZE_ZOOM[size];
  return {
    type: 'pixel',
    format: 'html',
    flavor: 'plain',
    data: buildEscPosTicketHtml(buildEscPosPrintLines(bytes), { zoom }),
    options: { pageWidth: +(TICKET_PRINT_WIDTH_MM * zoom).toFixed(2) },
  };
}
