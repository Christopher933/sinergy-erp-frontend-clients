# UI — Detalle de orden de compra

Modal `OrderDetailDialogComponent` (se abre desde el listado, inventario y contabilidad) y página `/purchase-orders/:id`.

## 2026-12-02 — Detalle responsive

En celular el detalle no se podía usar (barra lateral ocupaba toda la pantalla, etiquetas cortadas, no se llegaba a Productos).

- **< 1024px**: una columna. Encabezado compacto (folio + estado, proveedor + total, etiquetas secundarias en una fila que se desliza). Pestañas fijas arriba con **Resumen** (la barra lateral) como primera; Productos, Lotes, Movimientos, Costo real y Pagos a un toque. Un solo scroll debajo de las pestañas.
- Resumen plano: filas etiqueta-valor con línea fina, sin cuadros de color; acciones (recibir, cancelar, reabrir, corregir) al final, fijas abajo, de 40px.
- Productos, documentos, pagos y lotes como tarjetas; Costo real y gastos apilados por fila (etiqueta arriba del valor), sin scroll horizontal.
- **< 640px**: diálogos de OC a pantalla completa (`purchaseOrderDialogConfig` en `utils/purchase-order-dialog-config.util.ts`), controles de 34px con letra de 16px, botones de 40px.
- Escritorio (≥ 1024px) sin cambios.
- Listado: tarjetas con folio/fecha arriba, proveedor, sucursal·almacén y estados + monto al pie; 2 columnas en iPad; "Limpiar filtros" solo ícono; "Descargar Excel" como ícono en celular; fechas `Ago 3 26`.
