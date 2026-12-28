# UI — Detalle de orden de venta

Componente: `components/sales-order-detail-dialog/`. Escritorio (≥ 1024px): dos columnas, barra lateral (datos, totales, notas, acciones) y pestañas a la derecha.

## 2026-12-28 — Encabezado compacto
- Las píldoras de colores pasan a una línea de texto: estado con su punto y los datos separados por « · ». Solo llevan color el pago, la nota de crédito y el saldo a favor.
- La moneda solo se marca si la orden es en dólares. Se quita la etiqueta «VENTA».
- «Modificar orden» (o «Agregar producto») sube al encabezado; la tabla de productos gana ese renglón. En celular es solo ícono.

## 2026-12-28 — Remisión en PDF
- Documentos tiene el botón «Remisión» (regla `remissions`). También se puede elegir al enviar la orden al cliente.

## 2026-12-23 — Enviar al cliente

- Botón de enviar en el encabezado (`confirm_to_customer`): WhatsApp (número o grupo), correo o ambos. Manda una foto con el folio y adjunta factura, remisión u orden en PDF.
- «Usar siempre este destino» lo guarda en el cliente.

## 2026-12-23 — Modificar orden y cambiar la hora de entrega

- Con `full_edit` el botón Agregar producto pasa a «Modificar orden» (abre la ventana de captura) y se quitan las acciones por renglón.
- Lápiz en Entrega estimada: cambia fecha y hora (`PATCH :id/delivery-date`) mientras no esté entregada ni cancelada. No mueve el día en el Planificador.
- Cantidad 0 se muestra «Por pesar».

## 2026-12-23 — Entregas de la orden
- `sales-order-deliveries` en la pestaña Envío: línea de tiempo (Primera, Segunda… entrega) con fecha, chofer, quién recibió, qué faltó y por qué. Lo completo va escondido en «Ver N productos completos». Al final, lo que el cliente ya no quiso con su importe. Solo sale si hubo otra entrega o producto rechazado.
- «Ya no lo quiere» cancela la entrega pendiente (si no va en un viaje). Avisa si falta la nota de crédito; si la factura se canceló, permite bajar la diferencia del total.
- Etiquetas arriba: «Falta otra entrega (R1)» y «Falta nota de crédito $…». La lista incluye estas entregas en el aviso de pendientes.
- Al facturar no se mandan las líneas que quedaron en 0.

## 2026-12-22 — Registrar pago: moneda y tipo de cambio del día
- Petición: decir en qué moneda paga el cliente y convertir con el tipo de cambio del día del pago, igual que en «Cobrar créditos» de Caja.
- `sales-order-payment-dialog`: botones Pesos / Dólares y saldo en esa moneda (`GET /sales-orders/:id/payments/quote?date=`). Al cambiar la fecha se vuelve a leer. Solo con el submódulo `pos_credit_payments`; las demás empresas lo ven como antes.
- Cada pago convertido muestra «Recibido … · Tipo de cambio …». Los importes de la pestaña salen siempre en pesos: antes decían USD en las órdenes en dólares.

## 2026-12-12 — Botón Editar notas
- Unas reglas globales de botón dejaban el lápiz afuera y el texto en una cajita. Ahora el botón tiene su propio estilo forzado: lápiz y «Editar» dentro del mismo botón.

## 2026-12-11 — Orden por faltante: Ventas pone la fecha

- Orden por faltante sin fecha: etiqueta roja «Fecha por definir» y, en Entrega estimada, selector de fecha + «Guardar» (permiso de editar OV). Al guardar deja de estar pendiente.
- Aviso a Ventas (solo organizaciones con «Faltantes en otra orden», p. ej. Verdulería): notificación fija al crearse la orden («OSV-… lleva lo que faltó de OSV-…. Ponle fecha de entrega.» con «Ver», que abre la orden), número rojo en Ventas / Órdenes de venta con las que no tienen fecha, y el mismo aviso una vez por sesión al entrar si hay pendientes.
- En la lista, el aviso de órdenes por faltante marca «N sin fecha de entrega», cada una «Sin fecha», y sale abierto si hay pendientes. `/sales-orders?open=<id>` abre esa orden.

## 2026-12-11 — Órdenes por faltante

- Detalle: etiqueta **«Faltante de OSV-x»** (esta orden lleva lo que faltó) o **«Faltante en OSV-y»** (lo que faltó se fue en otra); clic abre la otra orden. En Creada que pasa por Mesa de Control, botón **«Reservar ahora»**.
- Lista: aviso ámbar **«N órdenes por faltante esperan inventario»** con «Ver» (folio, cliente, orden original y fecha).

## 2026-12-10 — Peso real en la orden

- Si el almacén pesó otro peso en Mesa de Control (pidió 5 kg, salió 4.88), la línea queda con lo entregado y el total se recalcula: se cobra y factura eso.
- En el detalle, debajo de la cantidad sale "pidió 5".

## 2026-12-09 — Ajustes de Pagos y Notas

- Monto en Registrar pago sin la caja doble; botones de Pagos con su propio estilo; botón "Editar" de Notas chico con texto.

## 2026-12-09 — Pestaña Pagos y Registrar pago rediseñados

- Pagos: resumen en mosaicos (Total, Pagado, Pendiente, notas de crédito, saldo a favor), barra de avance con % cobrado y el botón en el encabezado. Los pagos se muestran como tarjetas con el ícono del método, la fecha, la referencia, las notas, el origen y el monto. La lista vacía invita a registrar el pago.
- Registrar pago: monto grande con botón "Saldo completo", método en tarjetas con ícono (ya no un select), fecha y referencia lado a lado, y zona para subir el comprobante.

## 2026-12-08 — "Armada" ahora es "Lista para envío" y filtro de estados

- El estado Armada se llama **Lista para envío**. Las órdenes en "Lista para entrega" (nombre viejo de la misma etapa) también pasaron a Lista para envío (migración 1798980000000).
- Filtro de estado: Creada, Reservada, En selección (Mesa de Control), Lista para envío, En camino (incluye En camión), Surtida, Entregada (incluye parcial) y Cancelada.

## 2026-12-08 — Lotes como segunda pestaña

- La pestaña Lotes va después de Productos. El código del lote va en su propia columna, separado del producto.

## 2026-12-08 — Flujo Creada → Reservada → En Selección → Armada

- "Creada PEPS" se llama **Reservada** y "Lista para envío" se llama **Armada** (migración `1798930000000`).
- Creada: sin inventario completo apartado. Reservada: PEPS apartó todo. En Selección: tiene tarima y se surte. Armada: corroborada, lista para subir a unidad.
- Detalle: se quitó "Faltantes" del lateral; la columna Entregadas queda en 0 hasta que la orden se surte o entrega.

## 2026-12-02 — Modales con el formato nuevo

Los modales secundarios se veían con el diseño viejo en escritorio. Ahora todos usan el formato aprobado de "Crear cliente".

- **Base compartida:** mixin `so-modal($host, $width)` en `styles/_dialog-sheet.scss` (reemplaza a `so-dialog-sheet`) + clases `so-modal__*` (header de 56px con cerrar fantasma de 32px, pestañas subrayadas, cuerpo 16px 20px como único scroll, etiquetas arriba 13px/500, campos de 34px, rejilla de 2 columnas, pie fijo Cancelar fantasma / primario con spinner y área segura, radio 14px y sombra suave). < 640px: pantalla completa, una columna, campos y botones de 40px, texto de 16px.
- **Anchos (los fija el mixin; también se ajustaron los `dialog.open`):** cancelar orden 420px; notas, vendedor, exportar, WhatsApp y cancelar factura 480px; nota de crédito 520px; editar renglón y anticipo 640px; pago 680px; agregar renglón 700px; timbrar factura 880px (también desde POS); correo de factura `min(1240px, 94vw)` × 90vh por la vista previa.
- WhatsApp y correo: Teléfono/Grupo y Enviar/Plantilla como pestañas subrayadas bajo el header.
- Pago, nota de crédito, cancelar factura, timbrar y anticipo ya no traen su propia capa oscura dentro del diálogo.
- Sin cambios de comportamiento: mismas llamadas, validaciones, resultados y flujos CFDI.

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
