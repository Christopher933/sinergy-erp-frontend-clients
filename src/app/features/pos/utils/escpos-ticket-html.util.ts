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
  /** Aumento del ticket completo (solo 'qz'): 2 = letra y ancho al doble. */
  zoom?: number;
}

/**
 * Convierte las líneas decodificadas del ticket ESC/POS en un HTML de 72 mm para impresoras
 * que solo imprimen imagen (Star TSP100). Mismo contenido, alineación, negritas, tamaños y QR;
 * el corte y el cajón los hace el controlador (Windows) o PassPRNT.
 */
export function buildEscPosTicketHtml(lines: EscPosPreviewLine[], options: TicketHtmlOptions = {}): string {
  const target = options.target ?? 'qz';
  const zoom = target === 'qz' ? (options.zoom ?? 1) : 1;
  const u = (mm: number) => unit(mm, target, zoom);
  const copies = Math.max(1, Math.trunc(options.copies ?? 1));
  const ticket = lines.map((line) => renderLine(line, target, zoom)).join('');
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
    '.row{display:flex;align-items:flex-start}' +
    '.row .k{flex:1 1 0;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}' +
    '.row .v{flex:none;white-space:pre;text-align:right}' +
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
function unit(mm: number, target: TicketHtmlTarget, zoom: number): string {
  if (target === 'passprnt') return `${+(mm * DOTS_PER_MM).toFixed(2)}px`;
  return zoom === 1 ? `${mm}mm` : `${+(mm * zoom).toFixed(2)}mm`;
}

function renderLine(line: EscPosPreviewLine, target: TicketHtmlTarget, zoom: number): string {
  if (line.kind === 'image' && line.qrSrc) {
    const dots = line.widthDots && line.widthDots > 0 ? Math.min(line.widthDots, PAPER_DOTS) : PAPER_DOTS;
    const width = target === 'passprnt' ? `${dots}px` : `${((dots / PAPER_DOTS) * TICKET_PRINT_WIDTH_MM * zoom).toFixed(2)}mm`;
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
  // Ni Windows (QZ: Consolas o Courier New según la PC) ni PassPRNT dibujan la letra al ancho exacto
  // de 48 columnas: «NOMBRE   55  $458.89  $25,238.95» se partía y el precio quedaba en dos líneas.
  // Los renglones con importes van en columnas: el nombre se acomoda y los importes no se parten.
  const columns = !line.large && line.align !== 'center' ? splitColumns(line.text) : null;
  if (columns) {
    classes.push('row');
    const [label, ...values] = columns;
    const cells = values
      .map((value) => `<span class="v" style="min-width:${value.width}ch">${escapeHtml(value.text)}</span>`)
      .join('');
    return `<p class="${classes.join(' ')}"><span class="k">${escapeHtml(label.text)}</span>${cells}</p>`;
  }
  const text = line.text ? escapeHtml(line.text) : '&nbsp;';
  return `<p class="${classes.join(' ')}">${text}</p>`;
}

/**
 * «ETIQUETA   55  $458.89  $25.00» → columnas separadas por 2+ espacios. Cada importe guarda el ancho
 * (en caracteres) que tenía en el renglón de 48, para que las columnas queden alineadas entre renglones.
 * null si no es renglón con importes.
 */
function splitColumns(text: string | undefined): { text: string; width: number }[] | null {
  const value = (text ?? '').replace(/\s+$/, '');
  if (!/\S\s{2,}\S/.test(value)) return null;
  const tokens: { text: string; start: number; end: number }[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(value))) {
    tokens.push({ text: match[0], start: match.index, end: match.index + match[0].length });
  }
  // Etiqueta: hasta el primer hueco de 2+ espacios. Después, cada cantidad o importe es su propia
  // columna (en el renglón de producto PRECIO y TOTAL pueden quedar separados por un solo espacio).
  const numeric = /^-?\$?-?[\d,]+(\.\d+)?$/;
  const parts: { text: string; start: number; end: number }[] = [];
  for (const token of tokens) {
    const last = parts[parts.length - 1];
    const gap = last ? token.start - last.end : 0;
    const labelOpen = parts.length === 1 && gap < 2;
    if (last && (labelOpen || (gap < 2 && !numeric.test(token.text)))) {
      last.text += ' '.repeat(gap) + token.text;
      last.end = token.end;
    } else {
      parts.push({ ...token });
    }
  }
  if (parts.length < 2) return null;
  const leading = /^\s*/.exec(value)?.[0] ?? '';
  let prevEnd = 0;
  return parts.map((part, index) => {
    const width = part.end - prevEnd;
    prevEnd = part.end;
    return { text: index === 0 ? leading + part.text : part.text, width };
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
