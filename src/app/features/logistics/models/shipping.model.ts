import type { ShippingDeliveryProgress, StopDeliveryStatus } from './delivery.model';
export type ShippingStatus = 'Creado' | 'En Ruta' | 'Completado' | 'Cancelado';

export type LocationStatus = 'ok' | 'without_location';

export interface ShippingOrderInput {
  sales_order_id: string;
  stop_sequence: number;
  customer_address_id?: number | string;
}

export interface CreateShippingDto {
  shipping_date: string;
  /** Sin unidad ni chofer cuando es transportista externo. */
  /** Con unidad externa el chofer es opcional. */
  driver_id?: string | null;
  truck_id: string;
  billing_branch_id: string;
  notes?: string;
  orders?: ShippingOrderInput[];
  inventory_transfer_ids?: string[];
}

export interface ShippingPreviewDto {
  billing_branch_id: string;
  orders: ShippingOrderInput[];
}

export interface ShippingCustomerAddress {
  id: number;
  type?: string | null;
  type_label?: string;
  address_summary?: string;
  is_primary?: boolean;
  has_gps?: boolean;
  latitude?: number | null;
  longitude?: number | null;
}

export interface ShippingStop {
  sales_order_id: string;
  order_number?: string;
  folio?: string;
  stop_sequence?: number;
  customer_id?: string | number;
  customer_address_id?: number | string | null;
  customer_name?: string;
  /** Contacto del cliente para el globo del mapa. */
  customer_contact?: string;
  customer_phone?: string;
  customer_email?: string;
  address_notes?: string;
  customer_addresses?: ShippingCustomerAddress[];
  address_summary?: string;
  location_status?: LocationStatus;
  delivery_latitude?: number | null;
  delivery_longitude?: number | null;
  distance_from_previous_km?: number | null;
  order_status?: string;
  /** Avance del chofer: iniciada / reportada / aprobada. */
  delivery_started_at?: string | null;
  delivery_status?: StopDeliveryStatus | null;
  approved_status?: StopDeliveryStatus | null;
  /** Total de la orden en pesos (las de USD con su tipo de cambio): valor de la mercancía. */
  order_total?: number | null;
  hasCoords?: boolean;
  needsAddress?: boolean;
  legDistanceLabel?: string;
}

export interface ShippingOrigin {
  label?: string;
  billing_branch_id?: string;
  fiscal_configuration_id?: string;
  warehouse_id?: string;
  name?: string;
  warehouse_name?: string;
  latitude?: number | null;
  longitude?: number | null;
  location_status?: LocationStatus;
  address_summary?: string;
}

export interface ShippingTransfer {
  id: string;
  folio: string;
  status?: string | null;
  total_quantity?: string | number | null;
  source_warehouse_name?: string | null;
  destination_warehouse_name?: string | null;
  source_branch_name?: string | null;
  destination_branch_name?: string | null;
  source_address?: string | null;
  destination_address?: string | null;
  source_latitude?: number | null;
  source_longitude?: number | null;
  destination_latitude?: number | null;
  destination_longitude?: number | null;
}

export interface ShippingRoutePoint {
  label?: string;
  kind: 'origin' | 'stop';
  latitude: number;
  longitude: number;
  name?: string;
  address_summary?: string;
  sales_order_id?: string;
  stop_sequence?: number;
}

export interface ShippingPreviewOrder {
  label?: string;
  sales_order_id: string;
  folio?: string;
  order_number?: string;
  customer_name?: string;
  location_status: LocationStatus;
  address_summary?: string;
  address_type?: string;
  customer_addresses?: ShippingCustomerAddress[];
  customer_id?: string | number;
  customer_address_id?: number | string | null;
  latitude?: number | null;
  longitude?: number | null;
  delivery_latitude?: number | null;
  delivery_longitude?: number | null;
  stop_sequence?: number;
  distance_from_previous_km?: number | null;
  distance_from_origin_km?: number | null;
}

export interface ShippingPreviewResult {
  origin?: ShippingOrigin;
  orders: ShippingPreviewOrder[];
  route_points?: ShippingRoutePoint[];
  estimated_distance_km?: number | null;
  missing_location_count: number;
  origin_missing_location?: boolean;
}

export interface Shipping {
  id: string;
  short_id?: string;
  shipping_date: string;
  status: ShippingStatus | string;
  /** Transportista contratado: sin unidad ni chofer; la carta porte la emite él. */
  is_external_carrier?: boolean;
  external_carrier_name?: string | null;
  external_carrier_rfc?: string | null;
  /** Carta porte del transportista externo (claves S3; se descarga con liga temporal). */
  external_carta_porte_pdf?: string | null;
  external_carta_porte_xml?: string | null;
  external_carta_porte_uuid?: string | null;
  external_carta_porte_uploaded_at?: string | null;
  driver_id?: string;
  driver_name?: string;
  truck_id?: string;
  truck_name?: string;
  truck_placa?: string;
  truck_trailer_type?: string | null;
  truck_trailer_placa?: string | null;
  origin_billing_branch_id?: string;
  origin_billing_branch_name?: string;
  origin_warehouse_id?: string;
  origin_warehouse_name?: string;
  notes?: string | null;
  distance_km?: number | null;
  carta_porte_uuid?: string | null;
  carta_porte_idccp?: string | null;
  carta_porte_stamped_at?: string | null;
  carta_porte_error?: string | null;
  carta_porte_peso_kg?: number | null;
  carta_porte_environment?: 'demo' | 'production' | string | null;
  driver_carta_porte_ready?: boolean;
  driver_carta_porte_missing?: string[];
  truck_carta_porte_ready?: boolean;
  truck_carta_porte_missing?: string[];
  cargo_kind?: 'order_delivery' | 'inventory_transfer' | 'mixed' | string;
  transfers?: ShippingTransfer[];
  stops?: ShippingStop[];
  origin?: ShippingOrigin;
  origin_missing_location?: boolean;
  missing_location_count?: number;
  /** Avance de entregas (pre-reporte del chofer / aprobado en Retorno de unidad). */
  delivery_progress?: ShippingDeliveryProgress | null;
  /** Órdenes con factura o remisión. null = la empresa no usa esta etapa. */
  departure_documents?: { total: number; ready: number; missing: string[] } | null;
  returned_at?: string | null;
  return_started_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ShippingListItem extends Shipping {}

export interface ShippingQueryParams {
  page?: number;
  limit?: number;
  status?: string;
  driver_id?: string;
  truck_id?: string;
  billing_branch_id?: string;
  involved_billing_branch_id?: string;
  /** Varias sucursales separadas por coma («Todas» con varias asignadas). */
  involved_billing_branch_ids?: string;
  origin_warehouse_id?: string;
  date_from?: string;
  date_to?: string;
}

export interface ShippingListResponse {
  data: ShippingListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ResolveOrdersDto {
  sales_order_ids: string[];
}

export interface SalesOrderShippingSummary {
  has_shipping: boolean;
  shipping_id?: string;
  status?: string;
  driver_name?: string;
  truck_name?: string;
  stop_sequence?: number;
  route_summary?: {
    distance_km?: number;
    stops_count?: number;
  };
}

export const SHIPPING_STATUS_COLORS: Record<
  string,
  { background: string; text: string }
> = {
  creado: { background: '#eef2f7', text: '#5b7a9d' },
  'en ruta': { background: '#f7f0ea', text: '#a07858' },
  completado: { background: '#eef5f0', text: '#5c8a6e' },
  cancelado: { background: '#f6eeee', text: '#9a7272' },
};

export function normalizeShippingStatusKey(status: string | null | undefined): string {
  return (status ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function getShippingStatusColors(status: string | null | undefined): {
  background: string;
  text: string;
} {
  const key = normalizeShippingStatusKey(status);
  return SHIPPING_STATUS_COLORS[key] ?? { background: '#f3f4f6', text: '#374151' };
}

export function getNextShippingStatuses(current: string | null | undefined): ShippingStatus[] {
  const key = normalizeShippingStatusKey(current);
  if (key === 'creado') return ['En Ruta', 'Cancelado'];
  if (key === 'en ruta') return ['Completado', 'Cancelado'];
  return [];
}

export function enrichShippingStop(stop: ShippingStop): ShippingStop {
  const lat = stop.delivery_latitude;
  const lng = stop.delivery_longitude;
  const hasCoords =
    stop.location_status === 'ok' ||
    (typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng));

  const needsAddress = !hasCoords && !stop.customer_address_id;

  const km = stop.distance_from_previous_km;
  const legDistanceLabel =
    typeof km === 'number' && !Number.isNaN(km) ? `${km.toFixed(1)} km` : undefined;

  return {
    ...stop,
    hasCoords,
    needsAddress,
    location_status: hasCoords ? 'ok' : 'without_location',
    legDistanceLabel,
  };
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeTransfer(raw: any): ShippingTransfer {
  return {
    id: String(raw?.id ?? ''),
    folio: raw?.folio ?? '',
    status: raw?.status ?? null,
    total_quantity: raw?.total_quantity ?? null,
    source_warehouse_name: raw?.source_warehouse_name ?? null,
    destination_warehouse_name: raw?.destination_warehouse_name ?? null,
    source_branch_name: raw?.source_branch_name ?? null,
    destination_branch_name: raw?.destination_branch_name ?? null,
    source_address: raw?.source_address ?? null,
    destination_address: raw?.destination_address ?? null,
    source_latitude: toNumber(raw?.source_latitude),
    source_longitude: toNumber(raw?.source_longitude),
    destination_latitude: toNumber(raw?.destination_latitude),
    destination_longitude: toNumber(raw?.destination_longitude),
  };
}

/** Aplana relaciones anidadas del GET detalle / listado. */
export function normalizeShipping(raw: any): Shipping {
  if (!raw || typeof raw !== 'object') return raw as Shipping;

  const driver = raw.driver ?? raw.Driver;
  const truck = raw.truck ?? raw.Truck;
  const branch = raw.origin_billing_branch ?? raw.originBillingBranch ?? raw.billing_branch;
  const warehouse = raw.origin_warehouse ?? raw.originWarehouse ?? raw.warehouse;
  const branchLat = toNumber(branch?.latitude);
  const branchLng = toNumber(branch?.longitude);
  const warehouseLat = toNumber(warehouse?.latitude);
  const warehouseLng = toNumber(warehouse?.longitude);
  const originLat = toNumber(raw.origin?.latitude) ?? branchLat ?? warehouseLat;
  const originLng = toNumber(raw.origin?.longitude) ?? branchLng ?? warehouseLng;
  const originName =
    raw.origin?.name ||
    raw.origin?.warehouse_name ||
    branch?.name ||
    branch?.code ||
    branch?.display_name ||
    warehouse?.name;
  const originAddress =
    raw.origin?.address_summary ||
    [branch?.address, branch?.city, branch?.state].filter(Boolean).join(', ') ||
    [warehouse?.street, warehouse?.city, warehouse?.state].filter(Boolean).join(', ') ||
    undefined;
  const origin = raw.origin
    ? {
        ...raw.origin,
        billing_branch_id:
          raw.origin.billing_branch_id ||
          raw.origin_billing_branch_id ||
          branch?.id ||
          undefined,
        fiscal_configuration_id:
          raw.origin.fiscal_configuration_id ||
          raw.fiscal_configuration_id ||
          branch?.fiscal_configuration_id ||
          undefined,
        warehouse_id:
          raw.origin.warehouse_id || raw.origin_warehouse_id || warehouse?.id || undefined,
        name: originName,
        warehouse_name: raw.origin.warehouse_name || warehouse?.name,
        location_status:
          raw.origin.location_status ||
          (originLat != null && originLng != null ? 'ok' : 'without_location'),
        latitude: originLat,
        longitude: originLng,
        address_summary: originAddress,
      }
    : branch
      ? {
          billing_branch_id: branch.id,
          fiscal_configuration_id: branch.fiscal_configuration_id,
          name: originName,
          latitude: branchLat,
          longitude: branchLng,
          location_status:
            branchLat != null && branchLng != null ? 'ok' : 'without_location',
          address_summary: originAddress,
        }
      : warehouse
        ? {
            warehouse_id: warehouse.id,
            name: warehouse.name,
            warehouse_name: warehouse.name,
            latitude: warehouseLat,
            longitude: warehouseLng,
            location_status:
              warehouseLat != null && warehouseLng != null ? 'ok' : 'without_location',
            address_summary: originAddress,
          }
        : undefined;

  const driverName =
    raw.driver_name ||
    (driver
      ? [driver.first_name || driver.name, driver.last_name || driver.lastname]
          .filter(Boolean)
          .join(' ')
          .trim()
      : '') ||
    undefined;

  const truckName =
    raw.truck_name ||
    truck?.name ||
    (raw.is_external_carrier ? `Externo: ${raw.external_carrier_name || 'transportista'}` : undefined);
  const truckPlaca = raw.truck_placa || truck?.placa || undefined;
  const truckTrailerType =
    raw.truck_trailer_type || truck?.subtipo_remolque1 || null;
  const truckTrailerPlaca =
    raw.truck_trailer_placa || truck?.placa_remolque1 || null;

  const stopsRaw = raw.stops ?? raw.orders ?? [];
  const stops: ShippingStop[] = (Array.isArray(stopsRaw) ? stopsRaw : []).map((s: any, idx: number) => {
    const so = s.sales_order ?? s.salesOrder ?? s.order;
    const customer = s.customer ?? so?.customer;
    const address = s.customer_address ?? s.customerAddress ?? s.address;
    const company = customer?.company_name?.trim?.() || '';
    const person = [customer?.name, customer?.lastname].filter(Boolean).join(' ').trim();
    const customerName =
      s.customer_name ||
      (company && person ? `${company} - ${person}` : company || person) ||
      customer?.display_name ||
      undefined;

    const lat = toNumber(s.delivery_latitude ?? s.latitude ?? address?.latitude);
    const lng = toNumber(s.delivery_longitude ?? s.longitude ?? address?.longitude);
    const distanceFromPrevious = toNumber(s.distance_from_previous_km);

    const hasNumCoords = lat != null && lng != null;

    return {
      sales_order_id: String(s.sales_order_id || so?.id || s.id || ''),
      order_number: s.order_number || s.folio || so?.folio || so?.order_number,
      folio: s.folio || so?.folio,
      stop_sequence: s.stop_sequence ?? idx + 1,
      customer_id: s.customer_id ?? customer?.id ?? so?.customer_id,
      customer_address_id: s.customer_address_id ?? address?.id ?? null,
      customer_addresses: Array.isArray(s.customer_addresses) ? s.customer_addresses : [],
      customer_name: customerName,
      customer_contact: company && person ? person : undefined,
      customer_phone: joinPhone(customer?.phone_code, customer?.phone) || joinPhone(customer?.additional_phone_code, customer?.additional_phone),
      customer_email: customer?.email || customer?.additional_email || undefined,
      address_notes: address?.notes || undefined,
      address_summary:
        s.address_summary ||
        address?.street_address ||
        [address?.street_address || address?.street, address?.city, address?.state]
          .filter(Boolean)
          .join(', ') ||
        undefined,
      location_status: s.location_status || (hasNumCoords ? 'ok' : 'without_location'),
      delivery_latitude: lat,
      delivery_longitude: lng,
      distance_from_previous_km: distanceFromPrevious,
      order_status: s.order_status || so?.general_status,
      delivery_started_at: s.delivery_started_at ?? null,
      delivery_status: s.delivery_status ?? null,
      approved_status: s.approved_status ?? null,
      order_total: orderTotalMxn(so),
    } as ShippingStop;
  });

  const originMissing =
    !origin ||
    origin.location_status === 'without_location' ||
    !(typeof origin.latitude === 'number' && typeof origin.longitude === 'number');

  return {
    ...raw,
    short_id: raw.short_id || raw.shipping_number || raw.folio || undefined,
    driver_name: driverName,
    truck_name: truckName,
    truck_placa: truckPlaca,
    truck_trailer_type: truckTrailerType,
    truck_trailer_placa: truckTrailerPlaca,
    origin_billing_branch_id:
      raw.origin_billing_branch_id || branch?.id || origin?.billing_branch_id,
    origin_billing_branch_name:
      raw.origin_billing_branch_name ||
      branch?.name ||
      branch?.code ||
      origin?.name,
    origin_warehouse_id: raw.origin_warehouse_id || warehouse?.id || origin?.warehouse_id,
    origin_warehouse_name:
      raw.origin_warehouse_name || warehouse?.name || origin?.name || origin?.warehouse_name,
    distance_km: toNumber(raw.distance_km),
    transfers: Array.isArray(raw.transfers)
      ? raw.transfers.map((transfer: any) => normalizeTransfer(transfer))
      : raw.transfers,
    origin: origin
      ? {
          ...origin,
          location_status: originMissing ? 'without_location' : 'ok',
        }
      : undefined,
    stops,
  } as Shipping;
}

export function countMissingGps(shipping: Shipping | null | undefined): {
  missingStops: number;
  originMissing: boolean;
  total: number;
} {
  if (!shipping) return { missingStops: 0, originMissing: false, total: 0 };
  const stops = (shipping.stops ?? []).map(enrichShippingStop);
  const missingStops = stops.filter((s) => !s.hasCoords).length;
  const originMissing =
    !!shipping.origin_missing_location ||
    shipping.origin?.location_status === 'without_location' ||
    !(
      typeof shipping.origin?.latitude === 'number' &&
      typeof shipping.origin?.longitude === 'number'
    );
  return {
    missingStops,
    originMissing,
    total: missingStops + (originMissing ? 1 : 0),
  };
}

/** Teléfono con lada (+52 664…) o vacío. */
function joinPhone(code: unknown, phone: unknown): string | undefined {
  const number = String(phone ?? '').trim();
  if (!number) return undefined;
  const prefix = String(code ?? '').trim();
  if (!prefix || number.startsWith('+')) return number;
  return `${prefix.startsWith('+') ? prefix : '+' + prefix} ${number}`;
}

/** Total de la OV en pesos: las de USD se convierten con su tipo de cambio. */
function orderTotalMxn(so: any): number | null {
  const total = Number(so?.total);
  if (!so || !Number.isFinite(total)) return null;
  const rate = Number(so.exchange_rate);
  return String(so.currency || 'MXN').toUpperCase() === 'USD' && rate > 0 ? total * rate : total;
}
