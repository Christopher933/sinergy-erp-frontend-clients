import { EscPosPreviewLine } from './escpos-preview.util';

/** Ancho imprimible del papel de 80 mm (576 puntos a 203 dpi). */
export const TICKET_PRINT_WIDTH_MM = 72;
const PAPER_DOTS = 576;
/** Puntos por milímetro a 203 dpi (576 / 72). */
const DOTS_PER_MM = PAPER_DOTS / TICKET_PRINT_WIDTH_MM;
// Fuente A: 48 columnas en 72 mm → 1.5 mm por carácter; monoespaciada ≈ 0.6 em → 2.5 mm.
// Un poco menos para que 48 caracteres no salten de renglón por redondeo.
const FONT_A_MM = 2.45;
// Fuente B: 64 columnas en 72 mm.
const FONT_B_MM = 1.83;
// Doble ancho/alto: 24 columnas.
const FONT_LARGE_MM = 4.9;
// Windows/Mac (QZ): Consolas o Courier New miden 0.6 em por carácter.
const QZ_FONTS = 'Consolas,"Courier New","Lucida Console",monospace';
// Android (PassPRNT) cambia "Courier New" por una letra de máquina de escribir más ancha y el renglón
// de 48 columnas se parte (el precio queda en dos líneas). Su monoespaciada (Droid/Noto Sans Mono) sí
// mide 0.6 em; en iPad "monospace" es Courier, también de 0.6 em.
const PASSPRNT_FONTS = '"Droid Sans Mono","Noto Sans Mono","Roboto Mono",Menlo,monospace';
// Ancho del QR que viene como comando (GS ( k), no como imagen.
const QR_WIDTH_MM = 32;

/**
 * Destino del HTML:
 * - 'qz': QZ Tray en Windows/Mac, medidas en mm (el controlador lo pasa a 72 mm).
 * - 'passprnt': Star PassPRNT (Android/iPad), medidas en px sobre 576 px de ancho (= 576 puntos).
 */
export type TicketHtmlTarget = 'qz' | 'passprnt';

export interface TicketHtmlOptions {
  target?: TicketHtmlTarget;
  /** Copias seguidas en el mismo trabajo, separadas por una línea para cortar a mano. */
  copies?: number;
}

/**
 * Convierte las líneas decodificadas del ticket ESC/POS en un HTML de 72 mm para impresoras
 * que solo imprimen imagen (Star TSP100). Mismo contenido, alineación, negritas, tamaños y QR;
 * el corte y el cajón los hace el controlador (Windows) o PassPRNT.
 */
export function buildEscPosTicketHtml(lines: EscPosPreviewLine[], options: TicketHtmlOptions = {}): string {
  const target = options.target ?? 'qz';
  const u = (mm: number) => unit(mm, target);
  const copies = Math.max(1, Math.trunc(options.copies ?? 1));
  const ticket = lines.map((line) => renderLine(line, target)).join('');
  const body = Array.from({ length: copies }, () => ticket).join('<div class="cut"></div>');
  const meta =
    target === 'passprnt'
      ? '<meta name="format-detection" content="telephone=no">' +
        `<meta name="viewport" content="width=${PAPER_DOTS}">`
      : '';
  return (
    `<!DOCTYPE html><html><head><meta charset="utf-8">${meta}<style>` +
    `html,body{margin:0;padding:0;background:#fff;color:#000;width:${u(TICKET_PRINT_WIDTH_MM)}}` +
    // Negrita de base: en impresión como imagen (Star) la letra normal sale muy delgada.
    `body{font-family:${target === 'passprnt' ? PASSPRNT_FONTS : QZ_FONTS};font-size:${u(FONT_A_MM)};line-height:1.25;font-weight:700}` +
    '.l{white-space:pre-wrap;word-break:break-all;margin:0}' +
    '.c{text-align:center}.r{text-align:right}.b{font-weight:900}' +
    '.row{display:flex;justify-content:space-between;align-items:flex-start;gap:0.6em}' +
    '.row .k{min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}.row .v{flex:none;white-space:nowrap}' +
    // Letra alta: doble alto con el mismo ancho (como GS ! 0x01 en ESC/POS).
    '.t{transform:scaleY(1.8);transform-origin:top left;margin-bottom:1em}' +
    `.s{font-size:${u(FONT_B_MM)}}.g{font-size:${u(FONT_LARGE_MM)};line-height:1.15}` +
    `.img{display:block;margin:${u(1)} 0;image-rendering:pixelated}` +
    `.qr{display:block;margin:${u(1.5)} auto;width:${u(QR_WIDTH_MM)};height:${u(QR_WIDTH_MM)};image-rendering:pixelated}` +
    `.cut{margin:${u(6)} 0;border-top:${u(0.4)} dashed #000}` +
    `.end{height:${u(4)}}` +
    '</style></head><body>' +
    body +
    '<div class="end"></div></body></html>'
  );
}

/** Medida en mm (QZ) o en px de 576 de ancho (PassPRNT). */
function unit(mm: number, target: TicketHtmlTarget): string {
  return target === 'passprnt' ? `${+(mm * DOTS_PER_MM).toFixed(2)}px` : `${mm}mm`;
}

function renderLine(line: EscPosPreviewLine, target: TicketHtmlTarget): string {
  if (line.kind === 'image' && line.qrSrc) {
    const dots = line.widthDots && line.widthDots > 0 ? Math.min(line.widthDots, PAPER_DOTS) : PAPER_DOTS;
    const width = target === 'passprnt' ? `${dots}px` : `${((dots / PAPER_DOTS) * TICKET_PRINT_WIDTH_MM).toFixed(2)}mm`;
    return `<img class="img" style="width:${width}" src="${line.qrSrc}" alt="">`;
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
  if (line.tall) classes.push('t');
  // PassPRNT (Android/iPad) no dibuja la letra al ancho exacto de 48 columnas: un renglón
  // «NOMBRE      $25.00» se partía y el precio quedaba en dos líneas. Ahí va en dos columnas.
  const columns = target === 'passprnt' && !line.large && line.align !== 'center' ? splitColumns(line.text) : null;
  if (columns) {
    classes.push('row');
    return `<p class="${classes.join(' ')}"><span class="k">${escapeHtml(columns[0])}</span><span class="v">${escapeHtml(columns[1])}</span></p>`;
  }
  const text = line.text ? escapeHtml(line.text) : '&nbsp;';
  return `<p class="${classes.join(' ')}">${text}</p>`;
}

/** «ETIQUETA   $25.00» → ['ETIQUETA', '$25.00'] (separados por 2+ espacios); null si no es renglón de importe. */
function splitColumns(text: string | undefined): [string, string] | null {
  const match = /^(\s*\S.*?)\s{2,}(\S.*)$/.exec(text ?? '');
  return match ? [match[1], match[2].trim()] : null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
