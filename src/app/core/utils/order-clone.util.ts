/**
 * COM-01 — Clonado de documentos (cotización, orden de venta, orden de compra).
 *
 * El clon abre el modal de alta prellenado; nada se guarda hasta confirmar. Este archivo concentra
 * lo común a los tres flujos: el origen del clon, el título y la lista de cambios contra el original.
 */

export type OrderCloneKind = 'quotation' | 'sales-order' | 'purchase-order';

/** Lo que se pasa en `data.cloneFrom` al abrir el modal de alta. */
export interface OrderCloneSource {
  kind: OrderCloneKind;
  id: string;
  /** Folio del documento origen (se muestra en el encabezado mientras se carga el detalle). */
  folio?: string | null;
}

/** Renglón comparable: misma clave = mismo producto y unidad. */
export interface OrderCloneLine {
  key: string;
  quantity: number;
  price: number;
  notes: string;
}

/** Foto del documento para comparar: campos de encabezado (ya como texto) y renglones. */
export interface OrderCloneSnapshot {
  fields: Record<string, string>;
  lines: OrderCloneLine[];
}

const KIND_LABEL: Record<OrderCloneKind, string> = {
  quotation: 'la cotización',
  'sales-order': 'la orden de venta',
  'purchase-order': 'la orden de compra',
};

/** Lee `data.cloneFrom` del diálogo; null si no es un clon válido. */
export function readOrderCloneSource(data: unknown, kind: OrderCloneKind): OrderCloneSource | null {
  const source = (data as { cloneFrom?: Partial<OrderCloneSource> } | null)?.cloneFrom;
  if (!source || source.kind !== kind || typeof source.id !== 'string' || !source.id.trim()) {
    return null;
  }
  return { kind, id: source.id.trim(), folio: source.folio ?? null };
}

/**
 * Opciones de MatDialog para abrir el modal de alta como clon (mismo tamaño que el alta normal).
 * Cotización: además pasa `asQuotation` para que el modal compartido de OV trabaje como cotización.
 */
export function orderCloneDialogConfig(source: OrderCloneSource): {
  width: string;
  maxWidth: string;
  maxHeight: string;
  panelClass: string;
  data: { cloneFrom: OrderCloneSource; asQuotation?: boolean };
} {
  const isPurchase = source.kind === 'purchase-order';
  return {
    width: isPurchase ? '1100px' : '1200px',
    maxWidth: isPurchase ? '95vw' : '96vw',
    maxHeight: isPurchase ? '90vh' : '92vh',
    panelClass: 'create-purchase-order-modal',
    data: {
      cloneFrom: source,
      ...(source.kind === 'quotation' ? { asQuotation: true } : {}),
    },
  };
}

/** "Clonando OSV-00012". */
export function orderCloneTitle(folio?: string | null): string {
  const value = (folio ?? '').trim();
  return value ? `Clonando ${value}` : 'Clonando documento';
}

/** "Copia de la orden de venta OSV-00012". */
export function orderCloneSubtitle(kind: OrderCloneKind, folio?: string | null): string {
  const value = (folio ?? '').trim();
  return `Copia de ${KIND_LABEL[kind]}${value ? ` ${value}` : ''}`;
}

export function orderCloneLineKey(productId: unknown, uomId: unknown): string {
  return `${String(productId ?? '')}::${String(uomId ?? '')}`;
}

function round(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 10000) / 10000 : 0;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Cambios del clon contra el original, en textos cortos para chips:
 * "Cliente", "+2 productos", "−1 producto", "3 renglones editados".
 * `labels` traduce la clave del campo a la etiqueta visible; los campos sin etiqueta no se comparan.
 */
export function describeOrderCloneChanges(
  original: OrderCloneSnapshot | null,
  current: OrderCloneSnapshot,
  labels: Record<string, string>,
): string[] {
  if (!original) return [];
  const changes: string[] = [];

  for (const [key, label] of Object.entries(labels)) {
    const before = (original.fields[key] ?? '').trim();
    const after = (current.fields[key] ?? '').trim();
    if (before !== after) changes.push(label);
  }

  // Empareja renglones por producto + unidad (respeta repetidos).
  const pool = [...original.lines];
  let added = 0;
  let edited = 0;
  for (const line of current.lines) {
    const index = pool.findIndex((row) => row.key === line.key);
    if (index < 0) {
      added += 1;
      continue;
    }
    const [match] = pool.splice(index, 1);
    if (
      round(match.quantity) !== round(line.quantity) ||
      round(match.price) !== round(line.price) ||
      match.notes.trim() !== line.notes.trim()
    ) {
      edited += 1;
    }
  }
  const removed = pool.length;

  if (added) changes.push(`+${plural(added, 'producto', 'productos')}`);
  if (removed) changes.push(`−${plural(removed, 'producto', 'productos')}`);
  if (edited) changes.push(plural(edited, 'renglón editado', 'renglones editados'));
  return changes;
}

/**
 * Guarda la foto original y devuelve los cambios con referencia estable (mismo arreglo si no cambió),
 * para usarlo desde la plantilla sin disparar NG0100.
 */
export class OrderCloneChangeTracker {
  private original: OrderCloneSnapshot | null = null;
  private cachedKey = '';
  private cached: string[] = [];

  constructor(private readonly labels: Record<string, string>) {}

  get ready(): boolean {
    return !!this.original;
  }

  setOriginal(snapshot: OrderCloneSnapshot): void {
    this.original = snapshot;
    this.cachedKey = '';
    this.cached = [];
  }

  changes(current: OrderCloneSnapshot): string[] {
    const next = describeOrderCloneChanges(this.original, current, this.labels);
    const key = next.join('|');
    if (key !== this.cachedKey) {
      this.cachedKey = key;
      this.cached = next;
    }
    return this.cached;
  }
}
