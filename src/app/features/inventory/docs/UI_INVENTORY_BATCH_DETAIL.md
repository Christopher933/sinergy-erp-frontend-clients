# UI — Detalle de lote (modal)

## 2026-12-10 — Precio sugerido en dólares

- Si el precio de lista está en USD, el lote muestra "Precio sugerido USD …" y "En pesos (T.C. …)". El margen ya compara en pesos y su nota explica la conversión.

## 2026-12-09 — Margen con moneda

- Las tarjetas de la pestaña Margen (`inventory-margin-panel`) dicen "Precio (MXN)" y "Costo (MXN)", y el monto del margen lleva "MXN". Antes solo mostraban "$", y un precio capturado en dólares parecía comparable con el costo en pesos.

## 2026-12-08 — Pestaña Retenido

- Nueva pestaña con las órdenes que retienen cantidad del lote (reservado PEPS que no ha salido): folio, cliente, estatus, entrega y cantidad.
- Arriba: Físico = Disponible + Retenido. Endpoint `GET /inventory/batches/:id/holds`.

## 2026-12-02 — Aviso de precio en otra unidad

- Si el producto tiene precio pero en otra unidad que el lote (p. ej. precio en Pie Tabla y lote en Pieza), el detalle muestra un aviso ámbar "Precio en otra unidad" en vez de dejar el precio sugerido y el margen vacíos sin explicación. El backend manda `price_uom_names` y la nota del margen lo explica.

Componente: `features/inventory/components/batch-detail-dialog/` (+ `inventory-batch-movements-tab/`, `inventory-margin-panel/`).
Formato compartido: `features/inventory/utils/batch-detail-format.util.ts` (fechas `MMM d yy`, cantidades es-MX).

## 2026-12-02 — Rediseño plano y denso

- Por qué: las tarjetas grandes con iconos dejaban huecos, mostraban valores vacíos ("—") como tarjetas y el resumen de movimientos eran puros ceros.
- Header de 56px: folio en monoespaciada como título, estado con `lp-status`, producto + SKU de subtítulo, botones fantasma de 32px. Tabs subrayadas de 36px con conteo gris (ahora también Transferencias). Radio 14px, sombra propia; pantalla completa debajo de 640px.
- General: banda de stock (Disponible grande con miles es-MX, barra disponible/inicial, "Inicial · Consumido (%)") y, solo con el permiso de costos de siempre, costo proveedor, costo real, T.C. aduana, precio sugerido y valor del disponible.
- "Detalles" como lista de definición (2 columnas, 1 en celular): Producto, Almacén (lápiz para mover), Ubicación, Fecha de entrada, Unidad, Requisición, Pedimento, Factura, TAG, Medida. Los vacíos no editables van en una línea "Sin datos: …".
- Movimientos: conteos en línea (ceros en gris) que abren el tab Movimientos; si todo es cero, "Sin movimientos aparte de la entrada".
- Transferencias y Auditorías: tablas densas (tarjetas debajo de 720px), fechas `MMM d yy`, cantidades formateadas. Movimientos y Margen: lista plana con separadores finos, sin sombras.
- Sin cambios de comportamiento: mismas llamadas al API, permisos y acciones (mover, TAG, medida, foto, auditoría, navegación).
