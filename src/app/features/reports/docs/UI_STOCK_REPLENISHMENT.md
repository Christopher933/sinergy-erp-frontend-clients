# UI — Reporte de requerimiento

## 2026-12-04 — Por razón social, proveedor opcional y controles compactos

- Primero se elige la **razón social** que compra (MADERERIA ZONA NORTE, MADERAS FINAS…): limita sucursales, existencias y ventas a esa empresa. El **proveedor** es opcional; por defecto **Todos los proveedores** (cada producto muestra su proveedor). Se recuerdan la última razón social y proveedor.
- Filtros en una línea a 28px (34px táctil): razón social, proveedor, vendido en, que alcance y búsqueda. Antes los campos salían de 40px por la regla global y la búsqueda bajaba de línea.
- La tira de números grande se cambió por una línea de vistas (Por comprar, Agotados, Traspasar, Todos) con la inversión y utilidad a la derecha.
- API: `GET /tenant/reporte-requerimiento/companies`; el reporte recibe `fiscal_configuration_id` y `vendor_id` opcional.

## 2026-12-04 — Rediseño: tengo, vendí, necesito, compro

- **Proveedor**: un solo buscador con lista (nombre o RFC). Antes el buscador y el select estaban dentro del mismo `<label>`: al tocar el select el foco se iba al buscador y la lista no abría ("no me deja seleccionar"). Se recuerda el último proveedor y los plazos; al volver a entrar el reporte ya sale armado. Sin proveedor se muestra la lista para entrar con un toque.
- **Estructura base** (`list-page`, `app-page-header`, `app-stat-strip`): Por comprar (vista por defecto), Agotados, Traspasar, Todos e Inversión con utilidad.
- **Tabla**: Producto · Estado · Tengo · Vendí · Necesito · Comprar (editable) · Costo · Inversión. Las sucursales, mínimo, precio y utilidad pasan al detalle que abre la fila, con la cuenta en palabras ("Tienes 12, vendiste 30 en 30 días… compra 36 − 12 = 24").
- **Tarjetas** abajo de 1280px con la misma cuenta y el campo Comprar. Total de la compra fijo abajo.
- La lógica del backend no cambió.

## 2026-12-02 — Tabla con scroll interno

En escritorio (≥1280px) la hoja toma el alto libre bajo encabezado, filtros y totales, con scroll propio (barra horizontal visible abajo). Antes usaba `max-height: calc(100dvh - 10.6rem)`, que no contaba las tarjetas de arriba y dejaba scroll de página. Regla `&:has(> app-stock-replenishment-page)` en `main-layout.scss`.
