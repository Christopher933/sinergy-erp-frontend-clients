# UI — Listado de órdenes de compra

## 2026-12-02 — Tarjeta móvil unificada

Tarjetas (< 1280px) con la forma global `.lp-card`: folio · proveedor · estado; total + moneda · fecha `MMM d yy`; sucursal · almacén · pago en gris. Se borró `.po-feed` / `.po-card`; paginador `.lp-cards__pager`. En el detalle, tarjetas de productos, documentos y pagos con el mismo borde, radio, padding y tipografía.

## 2026-12-02 — Tarjetas y filtros en celular

Tarjetas: folio y fecha arriba, proveedor (2 líneas), sucursal · almacén, estados y monto al pie; 2 columnas en iPad. "Limpiar filtros" solo ícono. "Descargar Excel" como ícono en celular. Fechas `Ago 3 26`.

## 2026-12-02 — Proveedor visible en tarjetas móviles

El nombre del proveedor va en su propia línea (hasta 2 líneas); folio, sucursal y almacén abajo con el monto a la derecha.

## 2026-12-02 — Estructura base

Header, tira de stats (Órdenes, Creadas, Recibidas, Pagadas, Deuda) que filtran, filtros de 28px con chips, tabla densa y tarjetas abajo de 1280px. Se corrigió que la búsqueda borraba los filtros de Pago y Proveedor.
