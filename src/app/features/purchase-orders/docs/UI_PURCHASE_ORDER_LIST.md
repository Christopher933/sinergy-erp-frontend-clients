# UI — Listado de órdenes de compra

## 2026-12-10 — Sobre pedido (antes Sobreventa)

- Se quitó el botón Sobreventa. El botón **Sobre pedido** trae en rojo el número de órdenes de venta sobre pedido por comprar; el diálogo las muestra arriba de las cotizaciones vigentes.

## 2026-12-10 — Sobreventa: orden aparte y aviso a Compras

- Submódulo **Sobreventa** (hijo de Productos), por organización desde Admin. Prendido solo en La Verdulería.
- Al crear la OV ya salen productos sin existencia. Si una línea pasa lo disponible, sale el chip "Sobreventa N" y arriba el aviso "Agregaste un producto de sobreventa".
- Al guardar se crean dos órdenes: la normal con lo que hay y otra marcada **Sobreventa** con lo que falta (si todo falta, solo la de sobreventa). El aviso dice los dos folios.
- La etiqueta Sobreventa sale en la lista y en el detalle de la OV.
- Compras: número rojo en el menú Compras / Órdenes de Compra, botón **Sobreventa** en Órdenes de compra con la lista (liga a cada OV y "Ya compré"), y aviso fijo con "Ver" cuando se crea una (y una vez por sesión si hay pendientes).

## 2026-12-08 — Botón Sobre pedido según el módulo

- El botón "Sobre pedido" y el aviso en vivo solo aparecen con `special_orders:Read` (módulo prendido en la organización).

## 2026-12-08 — Botón "Sobre pedido"

Nuevo botón en el encabezado que abre la lista de productos Sobre pedido en cotizaciones vigentes, agrupada por producto con total, folio, cliente y fecha. El aviso en vivo (sidebar, `special-order:quoted`) abre esta lista con `?tab=special-orders` (VEN-01).

## 2026-12-02 — Modales con el formato nuevo

- **Exportar Excel** (`purchase-order-export-dialog`) y **Corregir recibo** (`receipt-correction-dialog`) con el formato de "Crear cliente": parcial `styles/_po-modal.scss` (clase de panel `pom-modal-panel` vía `addPanelClass`), header de 56px, campos de 34px con etiqueta arriba en 2 columnas (1 en celular, 40px/16px), footer fijo con spinner y pantalla completa en celular.
- Anchos: exportar 480px, corregir recibo 480px. Corregir recibo pasa a archivos `.html/.scss` y sus filas a signal. Mismo API y validaciones.

## 2026-12-02 — Tarjeta móvil unificada

Tarjetas (< 1280px) con la forma global `.lp-card`: folio · proveedor · estado; total + moneda · fecha `MMM d yy`; sucursal · almacén · pago en gris. Se borró `.po-feed` / `.po-card`; paginador `.lp-cards__pager`. En el detalle, tarjetas de productos, documentos y pagos con el mismo borde, radio, padding y tipografía.

## 2026-12-02 — Tarjetas y filtros en celular

Tarjetas: folio y fecha arriba, proveedor (2 líneas), sucursal · almacén, estados y monto al pie; 2 columnas en iPad. "Limpiar filtros" solo ícono. "Descargar Excel" como ícono en celular. Fechas `Ago 3 26`.

## 2026-12-02 — Proveedor visible en tarjetas móviles

El nombre del proveedor va en su propia línea (hasta 2 líneas); folio, sucursal y almacén abajo con el monto a la derecha.

## 2026-12-02 — Estructura base

Header, tira de stats (Órdenes, Creadas, Recibidas, Pagadas, Deuda) que filtran, filtros de 28px con chips, tabla densa y tarjetas abajo de 1280px. Se corrigió que la búsqueda borraba los filtros de Pago y Proveedor.
