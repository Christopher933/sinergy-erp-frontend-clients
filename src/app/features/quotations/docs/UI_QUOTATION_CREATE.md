# UI — Alta y edición de cotización

La cotización se crea y edita con el mismo modal que la OV (`sales-orders/components/create-sales-order-modal`, `data: { asQuotation: true }` y `quotationId` para editar). Detalle del alta: `sales-orders/docs/UI_SALES_ORDER_CREATE.md`.

## 2026-12-08 — Observación por línea y clonar cotización

- VEN-03: cada renglón acepta "+ Nota" (máx. 500), igual que la OV. Se guarda en `line_items[].notes`, sale en el detalle, en el PDF y pasa a la OV al convertir. También en Agregar / Editar línea del detalle.
- COM-01: botón **Clonar cotización** en el detalle. Abre este modal prellenado (`data: { asQuotation: true, cloneFrom }`), con encabezado "Clonando COT-…", franja con los cambios y todo editable (cliente, razón social, sucursal, productos, cantidades, precios, notas). No guarda hasta **Crear cotización clonada**. La fecha arranca en hoy; no se copian el concepto de anticipo, el descuento global ni el tipo POS.

## 2026-12-08 — Líneas "Sobre pedido"

Si el producto está marcado como Sobre pedido, la línea muestra la etiqueta "Sobre pedido". Al guardar la cotización, quien tiene acceso a Órdenes de Compra recibe un aviso en vivo con botón **Ver** (VEN-01).

## 2026-12-05 — Productos sin stock

La búsqueda de productos en Crear cotización ya muestra productos sin existencia (badge "Sin stock") y se pueden agregar. Cambio en el backend (`products-summary` de cotizaciones). La orden de venta sigue bloqueando sin stock.

## 2026-12-02 — Creación responsive

- Secciones **Cliente** y **Datos de la cotización** (fecha, observaciones) y **Productos** en un solo scroll; sin pestañas. El header dice "No aparta inventario".
- Escritorio: tabla densa con edición en línea y pie fijo con totales + Cancelar / Crear cotización (o Guardar cambios). Ctrl+Enter guarda.
- < 1024px: renglones como tarjetas y totales fijos arriba de botones de 44px. < 640px: pantalla completa, textos de 16px.
- Sin cambios de reglas: sin moneda, mesa de control ni envío; producto sin stock sí entra; en cotizaciones POS la razón social y la sucursal siguen bloqueadas.
