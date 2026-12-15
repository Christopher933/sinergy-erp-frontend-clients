# UI — Detalle de cotización

Contrato: `sinergy-erp-backend-clients/src/api/quotations/docs/UI_QUOTATIONS.md` y `UI_QUOTATION_ADVANCE_AND_COLLECTION.md`.

## 2026-12-15 — Anticipos por submódulo

- El botón de anticipo de la cotización solo aparece si la API manda `advance_invoicing_enabled` (submódulo Anticipos + casilla de la razón social).
- Configuración › Razón social: la casilla "Permitir factura de anticipo" solo se ve con el submódulo prendido. POS › Folios en Ventas: sin el submódulo no sale la pestaña Anticipos y abre en Copiar orden.

## 2026-12-08 — Observación por línea y botón Clonar

- La observación de cada línea (`notes`) se ve en amarillo bajo el producto (tabla y tarjetas).
- Botón **Clonar cotización** (permiso `Quotation:Create`) en las acciones: abre el alta prellenada; al guardar, el diálogo muestra la cotización nueva.

## Cambios

### 2026-12-02 — Modales con el formato nuevo

Los modales de la cotización se veían con el diseño viejo en escritorio; ahora siguen el formato aprobado de "Crear cliente".

- **Observaciones** (480px) y **Convertir a venta** (confirmación de 420px) usan el mixin `so-modal` de `sales-orders/styles/_dialog-sheet.scss`: header de 56px, cuerpo como único scroll, pie fijo Cancelar fantasma / primario, pantalla completa < 640px.
- Observaciones ya no reutiliza el SCSS de notas de OV; Convertir deja `ViewEncapsulation.None`. La fecha del corte sale como `ago 3 26`.
- Editar/agregar renglón y anticipo (compartidos con OV) cambian igual; ver `sales-orders/docs/UI_SALES_ORDER_DETAIL.md`.

### 2026-12-02 — Detalle responsive

En celular y iPad vertical (< 1024px) el detalle estaba roto: el lateral ocupaba toda la pantalla y no se llegaba a Productos.

- Una columna con un solo scroll. Header compacto: folio, estado, cliente y total; moneda, tipo y vigencia en pills con scroll horizontal.
- Pestañas con scroll y fijas arriba. El lateral es la primera pestaña, **Resumen** (plano, filas densas, sin íconos de color); las acciones van al final, de 40px.
- En celular (< 768px) los productos son tarjetas (nombre en 2 líneas, SKU, cantidad × precio, descuento, importe) con totales abajo. Documentos y correos también en tarjetas.
- Convertir, anticipo y observaciones: pantalla completa < 640px, controles de 34px e inputs de 16px.
- Fechas `Ago 3 26`. Escritorio (≥ 1024px) sin cambios.

### 2026-11-27 — Vendedor sin código

El campo Vendedor muestra el nombre, sin el código entre paréntesis.

### 2026-11-27 — Acciones y conteo

Los botones del lateral quedan pegados al fondo. El número de la pestaña activa es azul, el mismo de la pestaña.

### 2026-11-27 — Avance del anticipo

El cobro y los cuatro pasos van en una sola tarjeta: monto, forma de pago y una línea vertical. Ya no se muestran si la cotización no tiene anticipo.

### 2026-11-27

Moneda y estado van en una sola franja. La ventana ocupa casi toda la pantalla. El encabezado de productos queda como el de la orden de venta. Razón social y sucursal no llevan título y quedan en dos líneas. Cliente conserva el título y el nombre debajo.

### 2026-10-22

Si hay anticipo cobrado o factura vigente, TOTALES muestra **Ya pagado** y **Por cobrar** (igual que POS Caja). En Documentos, la tarjeta del CFDI de anticipo incluye “Resta …”.
