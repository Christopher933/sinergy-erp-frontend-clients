/**
 * Detección de tableta por navegador (iPad, Samsung/Android, Kindle, etc.).
 * En computadora regresa false aunque la ventana sea angosta: el diseño de tableta
 * no depende del ancho sino del dispositivo.
 *
 * Para probarlo en computadora: `?tablet=1` en la URL (se recuerda en este navegador)
 * y `?tablet=0` para volver; o el modo dispositivo de Chrome con un iPad/Galaxy Tab.
 */
const OVERRIDE_KEY = 'pos.tabletMode';

export interface TabletProbe {
  userAgent: string;
  maxTouchPoints: number;
}

export function isTabletUserAgent({ userAgent, maxTouchPoints }: TabletProbe): boolean {
  const ua = userAgent || '';
  if (/iPad|Tablet|Silk|Kindle|PlayBook|SM-T\d|SM-X\d/i.test(ua)) return true;
  // iPadOS 13+ se presenta como Mac; la Mac de escritorio no tiene pantalla táctil.
  if (/Macintosh/i.test(ua) && maxTouchPoints > 1) return true;
  // Android sin "Mobile" es tableta; los teléfonos Android incluyen "Mobile".
  if (/Android/i.test(ua) && !/Mobile/i.test(ua)) return true;
  return false;
}

export function isTabletDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const override = readOverride();
  if (override !== null) return override;
  return isTabletUserAgent({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0 });
}

function readOverride(): boolean | null {
  try {
    const param = new URLSearchParams(window.location.search).get('tablet');
    if (param === '1' || param === '0') {
      localStorage.setItem(OVERRIDE_KEY, param);
    }
    const stored = localStorage.getItem(OVERRIDE_KEY);
    if (stored === '1') return true;
    if (stored === '0') {
      localStorage.removeItem(OVERRIDE_KEY);
      return null;
    }
  } catch {
    // Sin localStorage: solo detección por navegador.
  }
  return null;
}
