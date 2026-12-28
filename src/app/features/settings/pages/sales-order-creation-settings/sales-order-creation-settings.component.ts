import { Component, OnInit, ChangeDetectorRef, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SalesOrderService } from '../../../sales-orders/services/sales-order.service';
import { ManualCajaSetting, SalesOrderRules, defaultSalesOrderRules } from '../../../sales-orders/models/sales-order-creation-settings.model';
import { forkJoin, map, of, switchMap } from 'rxjs';
import {
  SalesOrderCreationFieldConfig,
  SalesOrderCreationFieldKey,
  SalesOrderCreationFields,
  defaultSalesOrderCreationSettings,
} from '../../../sales-orders/models/sales-order-creation-settings.model';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { LogisticsRoutesPanelComponent } from '../../../logistics/components/logistics-routes-panel/logistics-routes-panel.component';
import { SALES_ORDER_PERMISSIONS } from '../../../sales-orders/config/permissions.config';

interface FieldRow {
  key: SalesOrderCreationFieldKey;
  label: string;
  hint: string;
  kind: 'locked' | 'branch' | 'date' | 'scope' | 'currency' | 'boolean' | 'text' | 'route';
}

/** Reglas de encendido/apagado. */
type BooleanRule = {
  [K in keyof SalesOrderRules]: SalesOrderRules[K] extends boolean ? K : never;
}[keyof SalesOrderRules];

@Component({
  selector: 'app-sales-order-creation-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LogisticsRoutesPanelComponent],
  templateUrl: './sales-order-creation-settings.component.html',
  styleUrl: './sales-order-creation-settings.component.scss',
})
export class SalesOrderCreationSettingsComponent implements OnInit {
  readonly rows: FieldRow[] = [
    {
      key: 'fiscal_configuration_id',
      label: 'Razón social',
      hint: 'Siempre visible. Al abrir el alta se preselecciona la de la sucursal principal del usuario.',
      kind: 'locked',
    },
    {
      key: 'customer',
      label: 'Cliente',
      hint: 'Siempre visible y obligatorio.',
      kind: 'locked',
    },
    {
      key: 'billing_branch_id',
      label: 'Sucursal',
      hint: 'Si se oculta, o si la razón social solo tiene una sucursal, el alta la asigna sola.',
      kind: 'branch',
    },
    {
      key: 'expected_delivery_date',
      label: 'Fecha de entrega',
      hint: 'Hoy usa el día en que se abre el alta. Fecha fija deja ese día.',
      kind: 'date',
    },
    {
      key: 'sale_scope',
      label: 'Tipo de orden',
      hint: 'Inventario, servicios o ambos.',
      kind: 'scope',
    },
    {
      key: 'currency',
      label: 'Moneda',
      hint: 'Moneda con la que nace la orden.',
      kind: 'currency',
    },
    {
      key: 'requires_selection_assembly',
      label: 'Mesa de control',
      hint: 'Picking y armado. Si se oculta, el alta usa el valor por defecto sin mostrar la opción.',
      kind: 'boolean',
    },
    {
      key: 'for_shipping',
      label: 'Requiere envío',
      hint: 'Si está apagado, la fecha tentativa y la ruta no se piden.',
      kind: 'boolean',
    },
    {
      key: 'estimated_delivery_date',
      label: 'Fecha tentativa de entrega',
      hint: 'Solo se muestra cuando la orden requiere envío. Puede nacer en hoy o en una fecha fija.',
      kind: 'date',
    },
    {
      key: 'route_id',
      label: 'Ruta',
      hint: 'Se preselecciona la ruta habitual del cliente. Solo si las rutas están activas.',
      kind: 'route',
    },
    {
      key: 'notes',
      label: 'Notas',
      hint: 'Nota general de la orden, distinta de la nota de cada producto.',
      kind: 'text',
    },
  ];

  fields: SalesOrderCreationFields = defaultSalesOrderCreationSettings().fields;
  routesEnabled = false;
  /** Razones sociales: ¿las órdenes manuales pasan por caja? */
  readonly manualCaja = signal<ManualCajaSetting[]>([]);
  /** Órdenes sin stock: quedan en espera y el proceso en segundo plano las surte. */
  readonly allowOutOfStock = signal(false);
  /** Reglas propias de la organización (lista, captura y modificación). */
  readonly rules = signal<SalesOrderRules>(defaultSalesOrderRules());
  readonly ruleGroups: { title: string; hint: string; rows: { key: BooleanRule; label: string }[] }[] = [
    {
      title: 'Lista de órdenes',
      hint: 'Qué se ve en cada renglón. La sucursal oculta sigue disponible en Filtros.',
      rows: [
        { key: 'list_branch', label: 'Sucursal' },
        { key: 'list_scope', label: 'Tipo (Inventario / Servicios)' },
        { key: 'list_notes', label: 'Notas completas de la orden' },
        { key: 'list_created_time', label: 'Fecha y hora de creación bajo el folio' },
        { key: 'list_ai', label: 'Marca y filtro de órdenes con IA' },
        { key: 'row_colors', label: 'Colores a gusto de cada usuario' },
      ],
    },
    {
      title: 'Captura',
      hint: 'Cantidad en 0 deja el producto «por pesar» y Mesa de Control pone los kilos. El historial se abre con Ctrl+H.',
      rows: [
        { key: 'keep_drafts', label: 'Guardar como borrador lo que se cierra sin terminar' },
        { key: 'allow_zero_quantity', label: 'Permitir cantidad en 0 (por pesar)' },
        { key: 'confirm_zero_price', label: 'Confirmar cuando un precio va en $0' },
        { key: 'product_history', label: 'Historial de cada producto' },
        { key: 'customer_products', label: 'Productos de interés de cada cliente' },
      ],
    },
    {
      title: 'Clientes',
      hint: 'La confirmación se propone al crear la orden y se puede reenviar desde ella. Aplicar pagos agrega esa pestaña en Cobranza y pagos: un pago para varias facturas o remisiones, y remisiones que se facturan juntas.',
      rows: [
        { key: 'confirm_to_customer', label: 'Ofrecer confirmación al cliente' },
        { key: 'remissions', label: 'Aplicar pagos y remisiones' },
      ],
    },
    {
      title: 'Modificar órdenes',
      hint: 'Con la ventana completa se puede cambiar la orden aunque Mesa de Control ya la tenga; el cambio le llega al momento.',
      rows: [
        { key: 'full_edit', label: 'Modificar en la ventana completa' },
        { key: 'notify_group_on_change', label: 'Ofrecer aviso a un grupo de WhatsApp si ya está en Mesa' },
      ],
    },
  ];
  loading = true;
  saving = false;
  canEdit = false;

  constructor(
    private salesOrders: SalesOrderService,
    private toast: ToastService,
    private auth: AuthService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.canEdit = this.auth.hasPermission(SALES_ORDER_PERMISSIONS.update);
    this.salesOrders.getCreationSettings().subscribe({
      next: (settings) => {
        this.fields = settings.fields;
        this.routesEnabled = settings.routes_enabled;
        this.manualCaja.set(settings.manual_caja ?? []);
        this.allowOutOfStock.set(!!settings.allow_out_of_stock);
        this.rules.set(settings.rules);
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.loading = false;
        this.toast.error('No se pudo cargar la configuración de órdenes de venta');
        this.cdr.detectChanges();
      },
    });
  }

  field(key: SalesOrderCreationFieldKey): SalesOrderCreationFieldConfig {
    return this.fields[key];
  }

  private isFixedDate(value: string | boolean | null): value is string {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value);
  }

  private todayInput(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Tijuana',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  dateMode(key: SalesOrderCreationFieldKey): 'today' | 'fixed' {
    return this.isFixedDate(this.field(key).default_value) ? 'fixed' : 'today';
  }

  fixedDate(key: SalesOrderCreationFieldKey): string {
    const value = this.field(key).default_value;
    return this.isFixedDate(value) ? value.slice(0, 10) : this.todayInput();
  }

  onDateMode(key: SalesOrderCreationFieldKey, mode: 'today' | 'fixed'): void {
    const row = this.fields[key];
    if (row.locked) return;
    row.default_value = mode === 'fixed' ? this.fixedDate(key) : 'today';
  }

  onFixedDate(key: SalesOrderCreationFieldKey, value: string): void {
    const row = this.fields[key];
    if (row.locked) return;
    row.default_value = this.isFixedDate(value) ? value.slice(0, 10) : 'today';
  }

  onVisibleChange(key: SalesOrderCreationFieldKey, visible: boolean): void {
    const row = this.fields[key];
    if (row.locked) return;
    row.visible = visible;
    if (key === 'billing_branch_id' && visible) {
      row.required = true;
    }
    if (!visible) {
      row.required = false;
    }
  }

  setManualCaja(id: string, value: boolean): void {
    this.manualCaja.update((rows) =>
      rows.map((row) => (row.id === id ? { ...row, manual_orders_to_caja: value } : row)),
    );
  }

  /** Valor inicial por razón social: 'general' = usa el de la organización. */
  fiscalDefault(row: ManualCajaSetting, key: 'default_selection_assembly' | 'default_for_shipping'): string {
    const value = row[key];
    return value === true ? 'on' : value === false ? 'off' : 'general';
  }

  setFiscalDefault(id: string, key: 'default_selection_assembly' | 'default_for_shipping', value: string): void {
    const next = value === 'on' ? true : value === 'off' ? false : null;
    this.manualCaja.update((rows) => rows.map((row) => (row.id === id ? { ...row, [key]: next } : row)));
  }

  setRule(key: BooleanRule, value: boolean): void {
    this.rules.update((rules) => ({ ...rules, [key]: value }));
  }

  setMinimum(value: string): void {
    const amount = Number(value);
    this.rules.update((rules) => ({ ...rules, min_order_amount: amount > 0 ? amount : null }));
  }

  /** El grupo del aviso no viaja: lo recuerda la orden que se modifica. */
  private rulesPayload(): Partial<SalesOrderRules> {
    const { notify_group: _group, ...rules } = this.rules();
    return rules;
  }

  save(): void {
    if (!this.canEdit || this.saving) return;
    this.saving = true;
    const caja = this.manualCaja();
    forkJoin({
      settings: this.salesOrders.updateCreationSettings(this.fields, this.routesEnabled),
      caja: caja.length
        ? this.salesOrders.updateManualCaja(
            caja.map((row) => ({
              fiscal_configuration_id: row.id,
              manual_orders_to_caja: row.manual_orders_to_caja,
              default_selection_assembly: row.default_selection_assembly ?? null,
              default_for_shipping: row.default_for_shipping ?? null,
            })),
          )
        : of(caja),
      stock: this.salesOrders.updateStockPolicy(this.allowOutOfStock()),
    })
      // Las reglas viven en el mismo registro que los campos: van después, no a la vez.
      .pipe(switchMap((saved) => this.salesOrders.updateRules(this.rulesPayload()).pipe(map((rules) => ({ ...saved, rules })))))
      .subscribe({
      next: ({ settings, caja: savedCaja, stock, rules }) => {
        this.rules.set(rules);
        this.allowOutOfStock.set(!!stock?.allow_out_of_stock);
        this.fields = settings.fields;
        this.routesEnabled = settings.routes_enabled;
        this.manualCaja.set(savedCaja);
        this.saving = false;
        this.toast.success('Configuración de órdenes de venta guardada');
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.saving = false;
        this.toast.error(error?.message || 'No se pudo guardar la configuración');
        this.cdr.detectChanges();
      },
    });
  }
}
