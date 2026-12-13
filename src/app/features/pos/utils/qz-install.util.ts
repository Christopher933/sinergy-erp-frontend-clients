/** Instaladores oficiales de QZ Tray, misma versión que usa el POS (2.2.4). */
export const QZ_DOWNLOADS = {
  windows: 'https://github.com/qzind/tray/releases/download/v2.2.4/qz-tray-2.2.4-x86_64.exe',
  macIntel: 'https://github.com/qzind/tray/releases/download/v2.2.4/qz-tray-2.2.4%2B3-x86_64.pkg',
  macArm: 'https://github.com/qzind/tray/releases/download/v2.2.4/qz-tray-2.2.4%2B3-arm64.pkg',
} as const;

/** Windows: instala QZ Tray (si falta) + certificado de Pólux (override.crt) en un paso. */
export const QZ_INSTALLER_URL = '/qz/Instalar-Impresora-Polux.bat';

/** Mac: zip con un .command (doble clic) que instala QZ Tray (si falta) + certificado de Pólux. */
export const QZ_MAC_INSTALLER_URL = '/qz/Instalar-Impresora-Polux-Mac.zip';

/** Instalador de Pólux para el sistema de esta computadora. */
export function poluxInstallerUrl(os: DesktopOs | null): string {
  return os === 'mac' ? QZ_MAC_INSTALLER_URL : QZ_INSTALLER_URL;
}

/** Nombre con que se descarga el instalador de Pólux. */
export function poluxInstallerFileName(os: DesktopOs | null): string {
  return os === 'mac' ? 'Instalar-Impresora-Polux-Mac.zip' : 'Instalar-Impresora-Polux.bat';
}

export type DesktopOs = 'windows' | 'mac';

/** Windows o Mac de escritorio (QZ Tray no existe para iPad ni celular). */
export function detectDesktopOs(): DesktopOs | null {
  const ua = navigator.userAgent || '';
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1; // iPad que se presenta como Mac
  if (/Windows/i.test(ua)) return 'windows';
  if (/Macintosh/.test(ua) && !touchMac) return 'mac';
  return null;
}

/** Mac con chip Apple (M1…): el navegador no lo dice directo; se intenta con WebGL. */
export function isAppleSilicon(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    const renderer = info && gl ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    return /Apple Md|Apple GPU/i.test(renderer);
  } catch {
    return false;
  }
}

/** Liga directa al instalador de solo QZ Tray para el sistema de esta PC. */
export function qzDownloadUrl(os: DesktopOs | null): string {
  if (os === 'mac') return isAppleSilicon() ? QZ_DOWNLOADS.macArm : QZ_DOWNLOADS.macIntel;
  return QZ_DOWNLOADS.windows;
}
