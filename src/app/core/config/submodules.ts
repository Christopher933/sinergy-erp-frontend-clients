/**
 * Submódulos: funciones hijas de un módulo que se prenden o apagan por organización
 * (Synergy ERP Admin → módulos). No tienen permisos propios; la sesión trae los prendidos en `features`.
 */
export const SUBMODULES = {
  /** Sobre pedido (hijo de Productos): casilla, etiqueta, aviso a Compras y lista. */
  specialOrders: 'special_orders',
  /** Tamaños (hijo de Productos): venta por tamaño (pestaña Tamaños y selector en el punto de venta). */
  productSizes: 'product_sizes',
  /** Báscula (hijo de Punto de venta): productos que se pesan, pestaña "Punto de venta" del producto y "Pesar" en el POS. */
  posScale: 'pos_scale',
} as const;
