/**
 * Star PassPRNT: app de Star (Android / iOS / iPadOS) que recibe el ticket como HTML por URL
 * (`starpassprnt://v1/print/nopreview?...`) y lo imprime en la impresora emparejada dentro de esa app.
 * Se usa donde QZ Tray no existe (celular y tablet).
 */

/** Nombre de la "impresora" virtual que se guarda en esta tableta/celular. */
export const PASSPRNT_PRINTER = 'Star PassPRNT (Bluetooth)';

/** Ancho imprimible en puntos para papel de 80 mm (familia TSP100). */
export const PASSPRNT_WIDTH_DOTS = 576;

export const PASSPRNT_STORE_URLS = {
  android: 'https://play.google.com/store/apps/details?id=jp.star_m.passprnt',
  ios: 'https://apps.apple.com/app/id979827520',
  info: 'https://www.star-m.jp/products/s_print/passprnt/',
} as const;

const PASSPRNT_PARAMS = ['passprnt_code', 'passprnt_message'] as const;

export type PassPrntPlatform = 'android' | 'ios';

/** Android, iPhone o iPad (también el iPad que se presenta como Mac con pantalla táctil). */
export function passPrntPlatform(): PassPrntPlatform | null {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return 'ios';
  return null;
}

/** Dispositivo donde se imprime con PassPRNT (nunca con QZ Tray). */
export function isPassPrntDevice(): boolean {
  return passPrntPlatform() !== null;
}

/** Liga de la tienda para instalar PassPRNT en este dispositivo. */
export function passPrntStoreUrl(): string {
  const platform = passPrntPlatform();
  if (platform === 'android') return PASSPRNT_STORE_URLS.android;
  if (platform === 'ios') return PASSPRNT_STORE_URLS.ios;
  return PASSPRNT_STORE_URLS.info;
}

export interface PassPrntOptions {
  /** Cajón de dinero: 'after' lo abre después de imprimir. Por defecto no se manda (apagado). */
  drawer?: 'off' | 'ahead' | 'after';
  cut?: 'partial' | 'full' | 'nocut';
}

/** URL actual sin los `passprnt_*` de una impresión anterior (a donde regresa PassPRNT). */
export function passPrntBackUrl(href = location.href): string {
  const url = new URL(href);
  for (const name of PASSPRNT_PARAMS) url.searchParams.delete(name);
  return url.toString();
}

/** URL que abre PassPRNT e imprime el HTML sin vista previa ni ventanas emergentes. */
export function buildPassPrntUrl(html: string, opts: PassPrntOptions = {}): string {
  const params = [
    `back=${encodeURIComponent(passPrntBackUrl())}`,
    `size=${PASSPRNT_WIDTH_DOTS}`,
    `cut=${opts.cut ?? 'partial'}`,
    'popup=disable',
  ];
  if (opts.drawer && opts.drawer !== 'off') params.push(`drawer=${opts.drawer}`);
  params.push(`html=${encodeURIComponent(html)}`);
  return `starpassprnt://v1/print/nopreview?${params.join('&')}`;
}

export interface PassPrntResult {
  code: number;
  message: string;
}

/** Lee `passprnt_code` / `passprnt_message` de la URL al regresar de PassPRNT (null si no vienen). */
export function readPassPrntResult(href = location.href): PassPrntResult | null {
  const url = new URL(href);
  const raw = url.searchParams.get('passprnt_code');
  if (raw == null) return null;
  const code = Number(raw);
  return { code: Number.isFinite(code) ? code : -1, message: url.searchParams.get('passprnt_message') ?? '' };
}

/** Quita los `passprnt_*` de la URL (history.replaceState) para que el aviso no se repita al recargar. */
export function stripPassPrntParams(): void {
  const url = new URL(location.href);
  if (!PASSPRNT_PARAMS.some((name) => url.searchParams.has(name))) return;
  for (const name of PASSPRNT_PARAMS) url.searchParams.delete(name);
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
}

/** Lee el resultado de PassPRNT y lo quita de la URL. */
export function consumePassPrntResult(): PassPrntResult | null {
  const result = readPassPrntResult();
  if (result) stripPassPrntParams();
  return result;
}

/** Motivo en palabras para la caja según el código de PassPRNT. */
export function describePassPrntCode(code: number): string {
  switch (code) {
    case 0:
      return 'Ticket impreso';
    case 4:
      return 'no se encontró la impresora (revisa que esté emparejada en PassPRNT)';
    case 5:
    case 7:
      return 'impresora apagada o sin Bluetooth';
    case 9:
      return 'el ticket no se pudo leer';
    case 10:
      return 'se canceló la impresión';
    case 1000:
      return 'PassPRNT no tiene permiso de Bluetooth';
    default:
      return 'error de la impresora';
  }
}
