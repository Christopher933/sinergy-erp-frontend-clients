import { EscPosPreviewLine } from './escpos-preview.util';

/** Ancho imprimible del papel de 80 mm (576 puntos a 203 dpi). */
export const TICKET_PRINT_WIDTH_MM = 72;
const PAPER_DOTS = 576;
// Fuente A: 48 columnas en 72 mm → 1.5 mm por carácter; monoespaciada ≈ 0.6 em → 2.5 mm.
// Un poco menos para que 48 caracteres no salten de renglón por redondeo.
const FONT_A_MM = 2.45;
// Fuente B: 64 columnas en 72 mm.
const FONT_B_MM = 1.83;
// Doble ancho/alto: 24 columnas.
const FONT_LARGE_MM = 4.9;
// Ancho del QR que viene como comando (GS ( k), no como imagen.
const QR_WIDTH_MM = 32;

/**
 * Convierte las líneas decodificadas del ticket ESC/POS en un HTML de 72 mm para impresoras
 * que solo imprimen imagen (Star TSP100). Mismo contenido, alineación, negritas, tamaños y QR;
 * el corte y el cajón los hace el controlador de Windows.
 */
export function buildEscPosTicketHtml(lines: EscPosPreviewLine[]): string {
  const body = lines.map(renderLine).join('');
  return (
    '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
    `html,body{margin:0;padding:0;background:#fff;color:#000;width:${TICKET_PRINT_WIDTH_MM}mm}` +
    `body{font-family:"Courier New",Consolas,"Lucida Console",monospace;font-size:${FONT_A_MM}mm;line-height:1.25}` +
    '.l{white-space:pre-wrap;word-break:break-all;margin:0}' +
    '.c{text-align:center}.r{text-align:right}.b{font-weight:700}' +
    `.s{font-size:${FONT_B_MM}mm}.g{font-size:${FONT_LARGE_MM}mm;line-height:1.15}` +
    '.img{display:block;margin:1mm 0;image-rendering:pixelated}' +
    `.qr{display:block;margin:1.5mm auto;width:${QR_WIDTH_MM}mm;height:${QR_WIDTH_MM}mm;image-rendering:pixelated}` +
    '.end{height:4mm}' +
    '</style></head><body>' +
    body +
    '<div class="end"></div></body></html>'
  );
}

function renderLine(line: EscPosPreviewLine): string {
  if (line.kind === 'image' && line.qrSrc) {
    const dots = line.widthDots && line.widthDots > 0 ? Math.min(line.widthDots, PAPER_DOTS) : PAPER_DOTS;
    const widthMm = ((dots / PAPER_DOTS) * TICKET_PRINT_WIDTH_MM).toFixed(2);
    return `<img class="img" style="width:${widthMm}mm" src="${line.qrSrc}" alt="">`;
  }
  if (line.kind === 'qr' && line.qrSrc) {
    return `<img class="qr" src="${line.qrSrc}" alt="">`;
  }
  const classes = ['l'];
  if (line.align === 'center') classes.push('c');
  if (line.align === 'right') classes.push('r');
  if (line.bold) classes.push('b');
  if (line.large) classes.push('g');
  else if (line.small) classes.push('s');
  const text = line.text ? escapeHtml(line.text) : '&nbsp;';
  return `<p class="${classes.join(' ')}">${text}</p>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
