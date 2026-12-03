/** Arma el código de una ruta a partir de su nombre: sin acentos, sin espacios, en mayúsculas. */
export function routeCodeFromName(name: string): string {
  const code = (name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toUpperCase();
  return code || 'RUTA';
}
