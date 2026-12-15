import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PosTicketSettingsService } from '../../services/pos-ticket-settings.service';
import {
  PosTicketOptions,
  PosTicketScope,
  PosTicketSettingsOverview,
  TICKET_TOGGLE_GROUPS,
} from '../../models/pos-ticket-settings.model';
import { ToastService } from '../../../../core/services/toast.service';

const CHARS = 32;

/**
 * Configuración › POS › Ticket. Cada nivel (organización → razón social → sucursal) hereda
 * del de arriba y guarda solo lo que cambia. Vista previa con productos de ejemplo.
 */
@Component({
  selector: 'app-pos-ticket-settings',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './pos-ticket-settings.component.html',
  styleUrl: './pos-ticket-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PosTicketSettingsComponent implements OnInit {
  private readonly api = inject(PosTicketSettingsService);
  private readonly toast = inject(ToastService);

  readonly groups = TICKET_TOGGLE_GROUPS;
  readonly overview = signal<PosTicketSettingsOverview | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly scope = signal<PosTicketScope>({ kind: 'org', id: null, fiscal_configuration_id: null });
  /** Opciones en edición (efectivas del nivel elegido + cambios sin guardar). */
  readonly form = signal<PosTicketOptions | null>(null);

  /** Lista de niveles: organización, cada razón social y sus sucursales. */
  readonly scopes = computed(() => {
    const data = this.overview();
    if (!data) return [];
    const list: { scope: PosTicketScope; label: string; depth: number; key: string }[] = [
      { scope: { kind: 'org', id: null, fiscal_configuration_id: null }, label: 'Toda la organización', depth: 0, key: 'org' },
    ];
    for (const fc of data.fiscal_configurations) {
      list.push({
        scope: { kind: 'fiscal', id: fc.id, fiscal_configuration_id: fc.id },
        label: fc.razon_social,
        depth: 1,
        key: `fc:${fc.id}`,
      });
      for (const br of data.branches.filter((b) => b.fiscal_configuration_id === fc.id)) {
        list.push({
          scope: { kind: 'branch', id: br.id, fiscal_configuration_id: fc.id },
          label: br.city ? `${br.name} · ${br.city}` : br.name,
          depth: 2,
          key: `br:${br.id}`,
        });
      }
    }
    return list;
  });

  readonly scopeKey = computed(() => keyOf(this.scope()));
  readonly savedKeys = computed(() => new Set((this.overview()?.saved ?? []).map((s) => s.scope_key)));
  readonly hasOwnConfig = computed(() => this.savedKeys().has(this.scopeKey()));

  /** Lo que este nivel heredaría si no guardara nada. */
  readonly inherited = computed<PosTicketOptions | null>(() => {
    const data = this.overview();
    if (!data) return null;
    const s = this.scope();
    if (s.kind === 'org') return data.defaults;
    if (s.kind === 'fiscal') return data.effective.org;
    return (s.fiscal_configuration_id && data.effective.fiscal[s.fiscal_configuration_id]) || data.effective.org;
  });

  readonly inheritedFrom = computed(() => {
    const s = this.scope();
    if (s.kind === 'org') return 'Ticket completo';
    if (s.kind === 'fiscal') return 'Toda la organización';
    const fc = this.overview()?.fiscal_configurations.find((f) => f.id === s.fiscal_configuration_id);
    return fc?.razon_social ?? 'la razón social';
  });

  readonly scopeLabel = computed(() => this.scopes().find((x) => x.key === this.scopeKey())?.label ?? '');

  /** Cambios del nivel respecto a lo heredado (lo que se guarda). */
  readonly diff = computed<Partial<PosTicketOptions>>(() => {
    const form = this.form();
    const base = this.inherited();
    if (!form || !base) return {};
    const out: Partial<PosTicketOptions> = {};
    for (const key of Object.keys(form) as (keyof PosTicketOptions)[]) {
      if (form[key] !== base[key]) (out as Record<string, unknown>)[key] = form[key];
    }
    return out;
  });

  readonly dirty = computed(() => {
    const data = this.overview();
    const form = this.form();
    if (!data || !form) return false;
    return JSON.stringify(form) !== JSON.stringify(this.effectiveFor(data, this.scope()));
  });

  readonly preview = computed(() => (this.form() ? buildPreview(this.form()!, this.sampleNameLabel()) : []));

  readonly sampleNameLabel = computed(() => {
    const data = this.overview();
    const s = this.scope();
    const fcId = s.fiscal_configuration_id ?? data?.fiscal_configurations[0]?.id;
    return data?.fiscal_configurations.find((f) => f.id === fcId)?.razon_social ?? 'MI EMPRESA';
  });

  ngOnInit(): void {
    this.api.getOverview().subscribe({
      next: (data) => this.applyOverview(data),
      error: () => {
        this.loading.set(false);
        this.toast.error('No se pudo cargar la configuración del ticket');
      },
    });
  }

  selectScope(scope: PosTicketScope): void {
    if (this.dirty() && !confirm('Hay cambios sin guardar. ¿Descartarlos?')) return;
    this.scope.set(scope);
    const data = this.overview();
    if (data) this.form.set({ ...this.effectiveFor(data, scope) });
  }

  setOption<K extends keyof PosTicketOptions>(key: K, value: PosTicketOptions[K]): void {
    this.form.update((f) => (f ? { ...f, [key]: value } : f));
  }

  applyPreset(kind: 'full' | 'short'): void {
    const data = this.overview();
    if (!data) return;
    const header = this.form()?.header_text ?? '';
    this.form.set({ ...data.presets[kind], header_text: header });
  }

  discard(): void {
    const data = this.overview();
    if (data) this.form.set({ ...this.effectiveFor(data, this.scope()) });
  }

  save(): void {
    this.saving.set(true);
    this.api.save(this.scope(), this.diff()).subscribe({
      next: (data) => {
        this.saving.set(false);
        this.applyOverview(data);
        this.toast.success(`Ticket guardado para ${this.scopeLabel()}`);
      },
      error: () => {
        this.saving.set(false);
        this.toast.error('No se pudo guardar el ticket');
      },
    });
  }

  resetScope(): void {
    if (!confirm(`¿Quitar la configuración de ${this.scopeLabel()}? Volverá a usar la de ${this.inheritedFrom()}.`)) return;
    this.saving.set(true);
    this.api.reset(this.scope()).subscribe({
      next: (data) => {
        this.saving.set(false);
        this.applyOverview(data);
        this.toast.success('Configuración quitada');
      },
      error: () => {
        this.saving.set(false);
        this.toast.error('No se pudo quitar la configuración');
      },
    });
  }

  isSelected(key: string): boolean {
    return this.scopeKey() === key;
  }

  private applyOverview(data: PosTicketSettingsOverview): void {
    this.overview.set(data);
    this.loading.set(false);
    this.form.set({ ...this.effectiveFor(data, this.scope()) });
  }

  private effectiveFor(data: PosTicketSettingsOverview, scope: PosTicketScope): PosTicketOptions {
    if (scope.kind === 'branch' && scope.id) return data.effective.branch[scope.id] ?? data.effective.org;
    if (scope.kind === 'fiscal' && scope.id) return data.effective.fiscal[scope.id] ?? data.effective.org;
    return data.effective.org;
  }
}

function keyOf(scope: PosTicketScope): string {
  if (scope.kind === 'branch') return `br:${scope.id}`;
  if (scope.kind === 'fiscal') return `fc:${scope.id}`;
  return 'org';
}

/** Vista previa aproximada del ticket (32 caracteres) con productos de ejemplo. */
function buildPreview(o: PosTicketOptions, razonSocial: string): { text: string; style: 'h' | 'c' | 'cb' | 'n' | 'qr' }[] {
  const out: { text: string; style: 'h' | 'c' | 'cb' | 'n' | 'qr' }[] = [];
  const line = (text: string, style: 'h' | 'c' | 'cb' | 'n' | 'qr' = 'n') => out.push({ text, style });
  const money = (n: number) => `$${n.toFixed(2)}`;
  const pair = (l: string, r: string) => l + ' '.repeat(Math.max(1, CHARS - l.length - r.length)) + r;
  /** Como el ticket: el nombre largo se parte a la izquierda y el monto va a la derecha del primer renglón. */
  const pairLines = (l: string, r: string) => {
    const parts = wrap(l, CHARS - r.length - 1);
    line(pair(parts[0] ?? '', r));
    parts.slice(1).forEach((p) => line(p));
  };
  const items = [
    { name: 'ESPRESSO', qty: 1, price: 45 },
    { name: 'LATTE DE LA OLLA GRANDE CON LECHE DE ALMENDRA', qty: 2, price: 55 },
    { name: 'DONA DE CANELA', qty: 1, price: 22 },
  ];
  const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  const iva = Math.round(subtotal * 0.08 * 100) / 100;

  line((o.header_text.trim() || razonSocial).toUpperCase(), 'h');
  if (o.show_rfc) line('XAXX010101000', 'h');
  if (o.show_date) line('15 dic 2026, 10:42:05', 'c');
  if (o.show_address) line('AV. EJEMPLO 123, TIJUANA, B.C.', 'c');
  if (o.show_phone) line('TEL: 664 000 0000', 'c');
  line('');
  if (o.show_column_headers) line(o.show_quantity_price ? 'DESCRIPCION   CANT  PRECIO  TOTAL' : pair('DESCRIPCION', 'TOTAL'));
  for (const i of items) {
    if (o.show_quantity_price) {
      pairLines(i.name, `${i.qty} x ${money(i.price)}  ${money(i.qty * i.price)}`);
    } else {
      pairLines(i.qty === 1 ? i.name : `${i.qty} ${i.name}`, money(i.qty * i.price));
    }
  }
  line('');
  if (o.show_totals_breakdown) {
    line(pair('Subtotal:', money(subtotal)));
    line(pair('Descuento:', '-$0.00'));
  }
  line(pair('IVA:', money(iva)));
  line(pair('Total:', money(subtotal + iva)));
  if (o.show_payments) {
    line('-'.repeat(CHARS));
    line(pair('Efectivo:', '$200.00'));
    line(pair('Cambio:', money(200 - subtotal - iva)));
  }
  if (o.show_payments || o.show_counts) line('-'.repeat(CHARS));
  if (o.show_counts) line(pair('Renglones: 3', 'Cantidad: 4'));
  if (o.show_sale_info || o.show_customer) line('');
  if (o.show_sale_info) {
    line('No. Caja:   1');
    line('Recibo No:  A1B2C3');
    line('Cajero(a):  ANA LOPEZ');
    line('Lo atendio: ANA LOPEZ');
  }
  if (o.show_customer) line('Cliente:    PUBLICO EN GENERAL');
  if (o.show_notes) {
    line('');
    line('Obs: sin azúcar');
  }
  const footer = o.footer_text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (footer.length) {
    line('');
    footer.forEach((f) => line(f.toUpperCase(), 'cb'));
  }
  if (o.show_invoice_qr) {
    line('');
    line('FACTURA TU COMPRA', 'cb');
    line('Escanea el QR o entra a:', 'c');
    line('[ QR ]', 'qr');
    line('Folio: A1B2C3', 'c');
  }
  return out;
}

/** Parte un texto en renglones de `width` sin cortar palabras (si caben). */
function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= width) {
      current = candidate;
    } else {
      if (current) out.push(current);
      current = word.slice(0, width);
    }
  }
  if (current) out.push(current);
  return out.length ? out : [''];
}
