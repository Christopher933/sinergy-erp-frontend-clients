/**
 * Logistics module permissions (Truck / Shipping).
 * Entity names normalize to lowercase via AuthService (Truck → truck).
 */
export const TRUCK_PERMISSIONS = {
  viewMenu: 'truck:ViewMenu',
  viewList: 'truck:Read',
  viewDetail: 'truck:Read',
  create: 'truck:Create',
  update: 'truck:Update',
  delete: 'truck:Delete',
} as const;

export const SHIPPING_PERMISSIONS = {
  viewMenu: 'shipping:ViewMenu',
  viewList: 'shipping:Read',
  viewDetail: 'shipping:Read',
  create: 'shipping:Create',
  update: 'shipping:Update',
  /** Read covers preview / resolve / detail */
  preview: 'shipping:Read',
} as const;

export const GPS_TRACKING_PERMISSIONS = {
  viewMenu: 'gps_tracking:ViewMenu',
  viewList: 'gps_tracking:Read',
  read: 'gps_tracking:Read',
  create: 'gps_tracking:Create',
  update: 'gps_tracking:Update',
  delete: 'gps_tracking:Delete',
} as const;

export const ROUTE_PERMISSIONS = {
  viewMenu: 'route:ViewMenu',
  viewList: 'route:Read',
  create: 'route:Create',
  update: 'route:Update',
  delete: 'route:Delete',
} as const;

/** Portal del chofer (móvil). Entidad RBAC: DriverPortal. */
export const DRIVER_PORTAL_PERMISSIONS = {
  viewMenu: 'DriverPortal:ViewMenu',
  read: 'DriverPortal:Read',
  report: 'DriverPortal:Update',
} as const;

/** Retorno de unidad. Entidad RBAC: UnitReturn. */
export const UNIT_RETURN_PERMISSIONS = {
  viewMenu: 'UnitReturn:ViewMenu',
  read: 'UnitReturn:Read',
  update: 'UnitReturn:Update',
} as const;

export const LOGISTICS_PERMISSIONS = {
  trucks: TRUCK_PERMISSIONS,
  shippings: SHIPPING_PERMISSIONS,
  gpsTracking: GPS_TRACKING_PERMISSIONS,
  driverPortal: DRIVER_PORTAL_PERMISSIONS,
  unitReturns: UNIT_RETURN_PERMISSIONS,
} as const;

export type TruckPermission = (typeof TRUCK_PERMISSIONS)[keyof typeof TRUCK_PERMISSIONS];
export type ShippingPermission = (typeof SHIPPING_PERMISSIONS)[keyof typeof SHIPPING_PERMISSIONS];
export type GpsTrackingPermission =
  (typeof GPS_TRACKING_PERMISSIONS)[keyof typeof GPS_TRACKING_PERMISSIONS];

/** Facturación antes de salir. Entidad RBAC: DeliveryBilling. */
export const DELIVERY_BILLING_PERMISSIONS = {
  viewMenu: 'DeliveryBilling:ViewMenu',
  read: 'DeliveryBilling:Read',
  create: 'DeliveryBilling:Create',
} as const;

/** Caja recibe al chofer. Entidad RBAC: DriverReturn. */
export const DRIVER_RETURN_PERMISSIONS = {
  viewMenu: 'DriverReturn:ViewMenu',
  read: 'DriverReturn:Read',
  update: 'DriverReturn:Update',
} as const;
