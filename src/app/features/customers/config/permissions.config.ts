/**
 * Permisos del módulo Clientes.
 * Deben coincidir con el catálogo RBAC (entity customers) y el API.
 */
export const CUSTOMER_PERMISSIONS = {
  viewMenu: 'customers:ViewMenu',

  viewList: 'customers:Read',
  viewDetail: 'customers:Read',
  viewStats: 'customers:ViewStats',
  /** Entra al listado sin la razón y sucursal asignadas. No impide elegir «Todas» en el select. */
  viewAll: 'customers:ViewAll',

  create: 'customers:Create',
  update: 'customers:Update',
  delete: 'customers:Delete',

  export: 'customers:Export',
  download: 'customers:Download',
  import: 'customers:Import',
  assignGroup: 'customers:AssignGroup',

  /** Documentos de clientes (módulo customer_documents). */
  viewDocuments: 'CustomerDocument:Read',
  uploadDocument: 'customers:UploadDocument',
  deleteDocument: 'customers:DeleteDocument',
  downloadDocument: 'customers:Read',

  viewActivities: 'customers:Read',
  viewFrequentPurchases: 'customers:ComprasFrecuentes',
  /** Consumo estimado por producto (reporte en la ficha). */
  viewConsumption: 'customers:ConsumptionReport',
  viewCredit: 'customer_credit:Read',
  viewRoute: 'customer_route:Read',
  viewSales: 'customer_sales:Read',
  viewContracts: 'customer_contracts:Read',
  createActivity: 'customers:Update',
  updateActivity: 'customers:Update',

  bulkEdit: ['customers:Update', 'customers:Read'],
  bulkDelete: ['customers:Delete', 'customers:Read'],
} as const;

export type CustomerPermission = typeof CUSTOMER_PERMISSIONS[keyof typeof CUSTOMER_PERMISSIONS];
