import { MatDialogConfig } from '@angular/material/dialog';

/** Táctil (iPad y celular): detalle en una columna con "Resumen" como pestaña. */
export const PO_COMPACT_QUERY = '(max-width: 1023.98px)';

/** Celular: los diálogos de OC ocupan toda la pantalla. */
export const PO_PHONE_QUERY = '(max-width: 639.98px)';

export function matchesPurchaseOrderQuery(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query).matches
    : false;
}

/**
 * En celular (< 640px) el diálogo se abre a pantalla completa con la clase
 * `po-dialog-phone`; en pantallas mayores regresa la configuración tal cual.
 */
export function purchaseOrderDialogConfig<D>(config: MatDialogConfig<D>): MatDialogConfig<D> {
  if (!matchesPurchaseOrderQuery(PO_PHONE_QUERY)) {
    return config;
  }
  const panelClass = Array.isArray(config.panelClass)
    ? config.panelClass
    : config.panelClass
      ? [config.panelClass]
      : [];
  return {
    ...config,
    width: '100vw',
    maxWidth: '100vw',
    height: 'var(--app-h, 100dvh)',
    maxHeight: 'var(--app-h, 100dvh)',
    panelClass: [...panelClass, 'po-dialog-phone'],
  };
}
