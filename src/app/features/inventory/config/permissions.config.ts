/**
 * Inventory Module Permissions Catalog
 * 
 * Defines all permissions required for inventory-related actions.
 * Use these constants throughout the module instead of hardcoded strings.
 */
export const INVENTORY_PERMISSIONS = {
  // Module access
  viewMenu: 'inventory:ViewMenu',
  
  // Views
  viewList: 'inventory:Read',
  viewDetail: 'inventory:Read',
  viewStats: 'inventory:ViewStats',
  /** Precio, costo y margen del inventario. Sin este permiso no se muestran ni se entregan. */
  viewMargin: 'inventory:ViewMargin',
  viewBatches: 'inventory:Read',

  /** Reporte de existencia / kardex */
  stockFlow: 'inventory:StockFlow',

  // CRUD operations
  create: 'inventory:Create',
  update: 'inventory:Update',
  delete: 'inventory:Delete',
  
  // Special actions
  export: 'inventory:Export',
  import: 'inventory:Import',
  adjustStock: 'inventory:AdjustStock',
  write: 'inventory:Write',
  transfer: 'inventory:Transfer',
  count: 'inventory:Count',
  authorize: 'inventory:Authorize',
  
  // Batch management
  createBatch: 'inventory:CreateBatch',
  updateBatch: 'inventory:UpdateBatch',
  deleteBatch: 'inventory:DeleteBatch',
  
  // Warehouse operations
  viewWarehouse: 'inventory:Read',
  manageWarehouse: 'inventory:ManageWarehouse'
} as const;

/** Ajustes de inventario (entidad InventoryAdjustment). Authorize solo lo tienen administradores. */
export const INVENTORY_ADJUSTMENT_PERMISSIONS = {
  read: 'InventoryAdjustment:Read',
  create: 'InventoryAdjustment:Create',
  authorize: 'InventoryAdjustment:Authorize',
} as const;

export const TRANSFER_PERMISSIONS = {
  viewMenu: 'transfer:ViewMenu',
  viewList: 'transfer:Read',
  viewDetail: 'transfer:Read',
  create: 'transfer:Create',
  update: 'transfer:Update',
} as const;

/**
 * Helper type for permission values
 */
export type InventoryPermission = typeof INVENTORY_PERMISSIONS[keyof typeof INVENTORY_PERMISSIONS];
