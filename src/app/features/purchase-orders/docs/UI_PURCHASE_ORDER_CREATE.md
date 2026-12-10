# UI — Alta de orden de compra

Componente: `purchase-orders/components/create-purchase-order-modal`. Formulario de página (editar): `pages/purchase-order-form`.

## 2026-12-10 — "+ Nota" por línea como en orden de venta

- La nota de cada producto ya no sale abierta: botón "+ Nota" (igual que en orden de venta) junto al SKU o en la tarjeta; se abre al tocarlo y queda abierta si ya tiene texto.

## 2026-12-10 — iPad: lista de productos y "Ver producto" en otra pestaña

- Al tocar un producto de la búsqueda, la lista se cierra (antes quedaba encima del modal Agregar producto en iPad). Opciones de 44px.
- "Ver producto / Configurar costo" abre el producto en otra pestaña (`/products?open=<id>&tab=costos`); al volver, se recarga su costo.

## 2026-12-08 — Clonar orden de compra (COM-01)

- Botón **Clonar orden** en el detalle de la OC (permiso `purchase_orders:Create`). Abre este modal con `data.cloneFrom`: proveedor, razón social, sucursal, almacén, renglones (cantidad, costo, moneda, IVA/IEPS, nota) y notas, todo editable. Nada se guarda hasta **Crear orden clonada**.
- Encabezado "Clonando OC-…" y franja con los cambios contra el original (`core/components/clone-banner`). La fecha arranca en hoy y el pago en Pendiente; no se copian pedimento ni facturas del proveedor.
- Al clonar, cambiar de proveedor conserva los renglones (se quitan a mano los que no apliquen). Si el producto no está en el catálogo del proveedor, la unidad se muestra con su nombre.
- La nota por línea (VEN-03) ya existía en OC: se copia al clonar.
## 2026-12-02 — Creación responsive

- Sin pestañas: secciones **Proveedor** (proveedor, pedimento, facturas) y **Datos de la orden** (buscar almacén, razón social, sucursal, almacén, fecha, notas) lado a lado; abajo **Productos**. Un solo scroll.
- Productos: búsqueda en línea por nombre o SKU del catálogo del proveedor; al elegir se abre la captura de siempre (UOM, costo, moneda, IVA/IEPS) con el producto puesto. Se mantienen las reglas de moneda única, costo faltante y pedimento.
- Escritorio: radio 14px, header de 56px, campos de 34px, tabla densa con edición en línea y columna Importe. Pie fijo con totales estimados (subtotal, IVA, IEPS, total; el servidor calcula el definitivo) y Cancelar / Crear orden. Ctrl+Enter guarda.
- < 1024px: renglones como tarjetas (cantidad con − / +, costo, UOM, IVA, IEPS, nota, importe); totales arriba de botones de 44px. < 640px: pantalla completa (`:has(app-create-purchase-order-modal)`), textos de 16px, captura de producto a pantalla completa.
- Formulario de página: campos de 34px, una columna en táctil, acciones fijas abajo de 44px.
- Estilos compartidos con OV/cotización: `sales-orders/styles/_order-create-sheet.scss`.
