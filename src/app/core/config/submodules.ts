/**
 * Submódulos: funciones hijas de un módulo que se prenden o apagan por organización
 * (Synergy ERP Admin → módulos). No tienen permisos propios; la sesión trae los prendidos en `features`.
 */
export const SUBMODULES = {
  /** Sobre pedido (hijo de Productos): casilla, etiqueta, aviso a Compras y lista. */
  specialOrders: 'special_orders',
  /** Tamaños (hijo de Productos): venta por tamaño (pestaña Tamaños y selector en el punto de venta). */
  productSizes: 'product_sizes',
  /** Sobreventa (hijo de Productos): vender sin existencia; lo que falta va en otra orden y Compras recibe aviso. */
  oversell: 'oversell',
} as const;
