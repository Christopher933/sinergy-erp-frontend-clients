export const SALES_ORDER_CREATION_FIELD_KEYS = [
  'fiscal_configuration_id',
  'customer',
  'billing_branch_id',
  'expected_delivery_date',
  'sale_scope',
  'currency',
  'requires_selection_assembly',
  'for_shipping',
  'estimated_delivery_date',
  'route_id',
  'notes',
] as const;

export type SalesOrderCreationFieldKey = (typeof SALES_ORDER_CREATION_FIELD_KEYS)[number];

export interface SalesOrderCreationFieldConfig {
  visible: boolean;
  required: boolean;
  default_value: string | boolean | null;
  locked: boolean;
  only_when_shipping?: boolean;
}

export interface LogisticsRouteOption {
  id: string;
  name: string;
  code: string;
}

export type SalesOrderCreationFields = Record<
  SalesOrderCreationFieldKey,
  SalesOrderCreationFieldConfig
>;

/** Por razón social: si las órdenes manuales pasan por caja. */
export interface ManualCajaSetting {
  id: string;
  razon_social: string;
  manual_orders_to_caja: boolean;
  /** Mesa de control encendida al crear la orden. null = valor general. */
  default_selection_assembly?: boolean | null;
  /** Requiere envío encendido al crear la orden. null = valor general. */
  default_for_shipping?: boolean | null;
}

/** Reglas propias de la organización. Los valores por defecto son el comportamiento de siempre. */
export interface SalesOrderRules {
  list_branch: boolean;
  list_scope: boolean;
  list_notes: boolean;
  list_created_time: boolean;
  /** Mínimo en MXN: debajo de esto la orden se marca, no se bloquea. */
  min_order_amount: number | null;
  /** Cantidad en 0 = «por pesar»; Mesa de Control la captura. */
  allow_zero_quantity: boolean;
  confirm_zero_price: boolean;
  keep_drafts: boolean;
  /** Modificar la orden en la misma ventana del alta, también si ya está en Mesa. */
  full_edit: boolean;
  product_history: boolean;
  notify_group_on_change: boolean;
  /** Marca y filtro de las órdenes creadas con IA. */
  list_ai: boolean;
  /** Colores por columna o por valor, a gusto de cada usuario. */
  row_colors: boolean;
  /** Productos de interés del cliente al capturar. */
  customer_products: boolean;
  /** Al crear la orden ofrece mandar la confirmación al cliente. */
  confirm_to_customer: boolean;
  /** Clientes con remisión: varias órdenes en una factura. */
  remissions: boolean;
  notify_group: { id: string; name: string } | null;
}

export function defaultSalesOrderRules(): SalesOrderRules {
  return {
    list_branch: true,
    list_scope: true,
    list_notes: false,
    list_created_time: false,
    min_order_amount: null,
    allow_zero_quantity: false,
    confirm_zero_price: false,
    keep_drafts: false,
    full_edit: false,
    product_history: false,
    notify_group_on_change: false,
    list_ai: false,
    row_colors: false,
    customer_products: false,
    confirm_to_customer: false,
    remissions: false,
    notify_group: null,
  };
}

/** Le falta para el mínimo de la organización (solo pesos). 0 = lo cubre o no hay mínimo. */
export function missingForMinimum(rules: SalesOrderRules, total: number, currency?: string | null): number {
  const min = Number(rules.min_order_amount);
  if (!(min > 0) || (currency || 'MXN') !== 'MXN') return 0;
  return Math.max(0, Math.round((min - (Number(total) || 0)) * 100) / 100);
}

export interface SalesOrderCreationSettings {
  rules: SalesOrderRules;
  fields: SalesOrderCreationFields;
  routes_enabled: boolean;
  routes: LogisticsRouteOption[];
  manual_caja?: ManualCajaSetting[];
  /** Se pueden crear órdenes sin stock: quedan «Creada» y se surten solas al llegar inventario. */
  allow_out_of_stock?: boolean;
  /** Facturación antes de salir: cada orden dice con qué documento sale y cómo se cobra. */
  delivery_billing?: boolean;
  /** Órdenes a crédito que esperan a Cobranza. */
  credit_hold?: boolean;
}

export function defaultSalesOrderCreationSettings(): SalesOrderCreationSettings {
  return {
    rules: defaultSalesOrderRules(),
    fields: {
      fiscal_configuration_id: { visible: true, required: true, default_value: 'user_primary', locked: true },
      customer: { visible: true, required: true, default_value: null, locked: true },
      billing_branch_id: { visible: true, required: true, default_value: 'user_primary', locked: false },
      expected_delivery_date: { visible: true, required: true, default_value: 'today', locked: false },
      sale_scope: { visible: true, required: true, default_value: 'inventory', locked: false },
      currency: { visible: true, required: true, default_value: 'MXN', locked: false },
      requires_selection_assembly: { visible: true, required: false, default_value: false, locked: false },
      for_shipping: { visible: true, required: false, default_value: false, locked: false },
      estimated_delivery_date: {
        visible: true,
        required: false,
        default_value: 'today',
        locked: false,
        only_when_shipping: true,
      },
      route_id: {
        visible: false,
        required: false,
        default_value: null,
        locked: false,
        only_when_shipping: true,
      },
      notes: { visible: true, required: false, default_value: null, locked: false },
    },
    routes_enabled: false,
    routes: [],
  };
}

export function shippingIsOn(value: unknown): boolean {
  return value === true;
}

export function showEstimatedDeliveryDate(
  fields: SalesOrderCreationFields,
  shipping: boolean,
): boolean {
  const field = fields.estimated_delivery_date;
  if (!field?.visible) return false;
  return field.only_when_shipping === false || shipping;
}

export function estimatedDateRequired(
  fields: SalesOrderCreationFields,
  shipping: boolean,
): boolean {
  return showEstimatedDeliveryDate(fields, shipping) && !!fields.estimated_delivery_date.required;
}

export function showOrderRoute(
  fields: SalesOrderCreationFields,
  routesEnabled: boolean,
  shipping: boolean,
): boolean {
  if (!routesEnabled || !fields.route_id?.visible) return false;
  return fields.route_id.only_when_shipping === false || shipping;
}

export function orderRouteRequired(
  fields: SalesOrderCreationFields,
  routesEnabled: boolean,
  shipping: boolean,
): boolean {
  return showOrderRoute(fields, routesEnabled, shipping) && !!fields.route_id.required;
}
