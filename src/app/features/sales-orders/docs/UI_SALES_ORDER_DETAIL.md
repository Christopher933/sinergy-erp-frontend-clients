# UI — Detalle de orden de venta

Componente: `components/sales-order-detail-dialog/`. Escritorio (≥ 1024px): dos columnas, barra lateral (datos, totales, notas, acciones) y pestañas a la derecha.

## 2026-12-02 — Header móvil más limpio

En celular el header se veía amontonado (píldoras de colores) y se cortaba; "Agregar producto" seguía en modo web.

- **Header < 1024px, ~96px:** fila 1 tipo + folio (16px) + actualizar/cerrar como botones fantasma circulares de 34px; fila 2 cliente (una línea, gris 13px) y total a la derecha (15px, moneda chica); fila 3 una sola línea de 12px: estado general (`.lp-status`) + pago · crédito · facturas · nota de crédito · saldo a favor · envío, con scroll horizontal sin barra. Ya no hay píldoras ni total duplicado.
- **Resumen:** tarjeta nueva "Estado" arriba con el detalle (estado, pago, crédito, facturación, nota de crédito, saldo a favor, envío, entrega, moneda).
- **Productos (edición):** barra baja con "N líneas" a la izquierda y botón "Agregar" de contorno de 34px; editar/eliminar de la tabla a 32px (768–1023px).
- **Agregar línea < 640px:** cerrar circular 34px, "Ver producto" como ícono junto al buscador, cuerpo a alto completo, botones del pie de 40px a lo ancho.
- Escritorio sin cambios.

## 2026-12-02 — Detalle responsive

En celular la barra lateral ocupaba toda la pantalla y no había forma de llegar a Productos; los estados del header se cortaban.

- **< 1024px: una columna y un solo scroll.** Header compacto: tipo + folio + total + actualizar/cerrar; los estados van en una fila con scroll horizontal (el estado general primero).
- **Pestañas fijas arriba** con una pestaña nueva **Resumen** (solo < 1024px) que muestra la barra lateral. Productos y las demás pestañas quedan a un toque. Al cambiar de pestaña se vuelve arriba. Si se agranda la pantalla estando en Resumen, regresa a Productos.
- **Resumen:** tarjetas planas con línea fina, sin cuadros de color, filas etiqueta/valor. Anticipo, cobranza y cancelar van en una barra fija al fondo, botones de 40px.
- **< 768px:** productos como tarjetas (nombre a 2 líneas, SKU, cantidad × precio, importe, entregadas/pendientes) con totales fijos abajo. Pagos y documentos también como tarjetas. Inputs a 16px. Modal "Regenerar documento" como hoja inferior.
- **Diálogos que abre el detalle** (pago, vendedor, notas, cancelar, anticipo, líneas, factura, correo, WhatsApp, nota de crédito): controles de 34px < 1024px y pantalla completa < 640px. Mixin `styles/_dialog-sheet.scss`.
- Pestañas hijas: Clonar en tarjetas, Mesa de Control en 2 columnas, historial de correo con scroll propio, archivos de factura en 1 columna.
- Escritorio sin cambios. Permisos y acciones iguales.
