/**
 * Submódulos: funciones hijas de un módulo que se prenden o apagan por organización
 * (Synergy ERP Admin → módulos). No tienen permisos propios; la sesión trae los prendidos en `features`.
 */
export const SUBMODULES = {
  /** Sobre pedido (hijo de Productos): casilla, etiqueta, OV aparte al vender, aviso a Compras y lista. */
  specialOrders: 'special_orders',
  /** Tamaños (hijo de Productos): venta por tamaño (pestaña Tamaños y selector en el punto de venta). */
  productSizes: 'product_sizes',
} as const;
