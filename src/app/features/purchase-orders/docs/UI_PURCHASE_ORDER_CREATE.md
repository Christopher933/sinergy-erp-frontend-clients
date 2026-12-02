# UI — Alta de orden de compra

Componente: `purchase-orders/components/create-purchase-order-modal`. Formulario de página (editar): `pages/purchase-order-form`.

## 2026-12-02 — Creación responsive

- Sin pestañas: secciones **Proveedor** (proveedor, pedimento, facturas) y **Datos de la orden** (buscar almacén, razón social, sucursal, almacén, fecha, notas) lado a lado; abajo **Productos**. Un solo scroll.
- Productos: búsqueda en línea por nombre o SKU del catálogo del proveedor; al elegir se abre la captura de siempre (UOM, costo, moneda, IVA/IEPS) con el producto puesto. Se mantienen las reglas de moneda única, costo faltante y pedimento.
- Escritorio: radio 14px, header de 56px, campos de 34px, tabla densa con edición en línea y columna Importe. Pie fijo con totales estimados (subtotal, IVA, IEPS, total; el servidor calcula el definitivo) y Cancelar / Crear orden. Ctrl+Enter guarda.
- < 1024px: renglones como tarjetas (cantidad con − / +, costo, UOM, IVA, IEPS, nota, importe); totales arriba de botones de 44px. < 640px: pantalla completa (`:has(app-create-purchase-order-modal)`), textos de 16px, captura de producto a pantalla completa.
- Formulario de página: campos de 34px, una columna en táctil, acciones fijas abajo de 44px.
- Estilos compartidos con OV/cotización: `sales-orders/styles/_order-create-sheet.scss`.
