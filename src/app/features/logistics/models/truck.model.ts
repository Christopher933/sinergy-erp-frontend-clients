export type TruckStatus = 'active' | 'inactive';

export interface Truck {
  id: string;
  name: string;
  placa: string;
  serial_number?: string | null;
  anio?: string | null;
  permiso_sct?: string | null;
  numero_permiso_sct?: string | null;
  tipo_auto_transporte?: string | null;
  aseguradora_rc?: string | null;
  poliza_rc?: string | null;
  peso_bruto_vehicular?: number | null;
  carta_porte_ready?: boolean;
  carta_porte_missing?: string[];
  subtipo_remolque1?: string | null;
  placa_remolque1?: string | null;
  /** URL firmada (~15 min); null si no hay foto */
  photo?: string | null;
  status: TruckStatus;
  /** Unidad de un transportista contratado: la carta porte la emite él. */
  is_external?: boolean | number;
  external_carrier_name?: string | null;
  external_carrier_rfc?: string | null;
  gps_unit_uid?: string | null;
  gps_unit_name?: string | null;
  default_billing_branch_id?: string | null;
  default_billing_branch_name?: string | null;
  /** Prefijo corto de la sucursal. */
  default_billing_branch_prefix?: string | null;
  /** Prefijo corto de la razón social de esa sucursal. */
  default_billing_fiscal_prefix?: string | null;
  default_billing_razon_social?: string | null;
  /** Envío Creado o En Ruta que ya usa esta unidad. */
  active_shipping_id?: string | null;
  active_shipping_folio?: string | null;
  active_shipping_status?: string | null;
  active_shipping_date?: string | null;
  active_shipping_driver_name?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateTruckDto {
  name: string;
  placa: string;
  serial_number?: string | null;
  anio?: string;
  permiso_sct?: string;
  numero_permiso_sct?: string;
  tipo_auto_transporte?: string;
  aseguradora_rc?: string;
  poliza_rc?: string;
  peso_bruto_vehicular?: number;
  subtipo_remolque1?: string | null;
  placa_remolque1?: string | null;
  gps_unit_uid?: string | null;
  gps_unit_name?: string | null;
  default_billing_branch_id?: string | null;
  is_external?: boolean;
  external_carrier_name?: string | null;
  external_carrier_rfc?: string | null;
}

export type UpdateTruckDto = Partial<CreateTruckDto>;

export interface TruckQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: TruckStatus;
  billing_branch_ids?: string;
  assigned_only?: string;
}

export interface TruckListResponse {
  data: Truck[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ApiEnvelope<T> {
  status?: number | string;
  message?: string;
  data: T;
}

/** Unidad de un transportista contratado (MySQL puede regresar 1/0). */
export function isExternalTruck(truck: Pick<Truck, 'is_external'> | null | undefined): boolean {
  return !!truck && (truck.is_external === true || truck.is_external === 1);
}

export function truckSelectLabel(truck: Pick<Truck, 'name' | 'placa'> & Partial<Pick<Truck, 'is_external'>>): string {
  const name = truck.name?.trim();
  const placa = truck.placa?.trim();
  const label = name && placa ? `${name} · ${placa}` : name || placa || 'Camión';
  return isExternalTruck(truck) ? `${label} · Externa` : label;
}

/** Folio del viaje activo (NOV926-LUN-1); sin folio, los primeros 8 del id. */
export function truckShippingFolio(id: string | null | undefined, folio?: string | null): string {
  if (folio?.trim()) return folio.trim();
  const raw = id?.trim().slice(0, 8) ?? '';
  if (!raw) return '';
  return raw.startsWith('#') ? raw : `#${raw}`;
}

export function truckUsageStatusLabel(status: string | null | undefined): string {
  const value = status?.trim();
  if (!value) return 'En uso';
  return value.toLowerCase() === 'en ruta' ? 'En ruta' : value;
}

export function truckUsageTitle(
  truck: Pick<
    Truck,
    'active_shipping_id' | 'active_shipping_folio' | 'active_shipping_status' | 'active_shipping_date' | 'active_shipping_driver_name'
  >,
): string {
  if (!truck.active_shipping_id) return 'Sin envío activo';
  const folio = truckShippingFolio(truck.active_shipping_id, truck.active_shipping_folio);
  const status = truckUsageStatusLabel(truck.active_shipping_status);
  const day = formatShippingDay(truck.active_shipping_date);
  const driver = truck.active_shipping_driver_name?.trim();
  return [`Envío ${folio}`, status, day, driver].filter(Boolean).join(' · ');
}

/** Texto cuando la unidad ya está en un envío Creado o En Ruta. */
export function truckBusyLabel(
  truck: Pick<
    Truck,
    'active_shipping_id' | 'active_shipping_folio' | 'active_shipping_status' | 'active_shipping_date' | 'active_shipping_driver_name'
  >,
): string {
  if (!truck.active_shipping_id) return '';
  const day = formatShippingDay(truck.active_shipping_date);
  const driver = truck.active_shipping_driver_name?.trim();
  const status = truck.active_shipping_status?.trim();
  const where = [day, driver, status].filter(Boolean).join(' · ');
  return where ? `en uso · ${where}` : 'en uso';
}

function formatShippingDay(value: string | null | undefined): string {
  if (!value) return '';
  const [year, month, day] = value.slice(0, 10).split('-');
  if (!year || !month || !day) return '';
  return `${day}/${month}/${year}`;
}
