# UI — Detalle de orden de venta

Componente: `components/sales-order-detail-dialog/`. Escritorio (≥ 1024px): dos columnas, barra lateral (datos, totales, notas, acciones) y pestañas a la derecha.

## 2026-12-02 — Detalle responsive

En celular la barra lateral ocupaba toda la pantalla y no había forma de llegar a Productos; los estados del header se cortaban.

- **< 1024px: una columna y un solo scroll.** Header compacto: tipo + folio + total + actualizar/cerrar; los estados van en una fila con scroll horizontal (el estado general primero).
- **Pestañas fijas arriba** con una pestaña nueva **Resumen** (solo < 1024px) que muestra la barra lateral. Productos y las demás pestañas quedan a un toque. Al cambiar de pestaña se vuelve arriba. Si se agranda la pantalla estando en Resumen, regresa a Productos.
- **Resumen:** tarjetas planas con línea fina, sin cuadros de color, filas etiqueta/valor. Anticipo, cobranza y cancelar van en una barra fija al fondo, botones de 40px.
- **< 768px:** productos como tarjetas (nombre a 2 líneas, SKU, cantidad × precio, importe, entregadas/pendientes) con totales fijos abajo. Pagos y documentos también como tarjetas. Inputs a 16px. Modal "Regenerar documento" como hoja inferior.
- **Diálogos que abre el detalle** (pago, vendedor, notas, cancelar, anticipo, líneas, factura, correo, WhatsApp, nota de crédito): controles de 34px < 1024px y pantalla completa < 640px. Mixin `styles/_dialog-sheet.scss`.
- Pestañas hijas: Clonar en tarjetas, Mesa de Control en 2 columnas, historial de correo con scroll propio, archivos de factura en 1 columna.
- Escritorio sin cambios. Permisos y acciones iguales.
