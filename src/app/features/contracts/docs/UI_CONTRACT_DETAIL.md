# UI — Ficha de contrato (Editar, Pagos, Enganche, HOA, Documentos)

## 2026-12-02 — Recordatorio de pago en cuotas vencidas

En Pagos y Enganche en pagos, las cuotas vencidas (pendiente/parcial con `is_overdue`) muestran al final de las acciones un botón de campana (`BellRing`, tinte rojo) "Enviar recordatorio de pago". Solo aparece con el módulo Notificaciones y el permiso `notifications:Send`. Abre `SendPaymentReminderDialogComponent` (feature `notifications`), que incluye todas las cuotas vencidas del contrato con su interés. Las demás acciones de la fila no cambiaron.

## 2026-12-02 — Acciones de cuotas: íconos únicos y confirmación

- Cancelar usaba el mismo ícono que Revertir (enganche) o una X (HOA): ahora tiene su propio ícono (`Ban`). Tooltips y `aria-label`: "Revertir a pendiente", "Cancelar cuota", "Eliminar cuota".
- Revertir, cancelar y eliminar ya no usan `confirm()` del navegador: abren la confirmación de la app (`confirmPaymentAction`, `utils/confirm-payment-action.ts`) con qué pasa y botón en rojo. Nada se ejecuta sin confirmar. Registrar, editar y enviar ya abren su propia ventana antes de hacer algo.
- Enganche: "Cancelar cuota" solo aparece en cuotas sin cobrar (una pagada se revierte, no se cancela).

## 2026-12-02 — Modales con el formato nuevo

Los modales de contratos toman el formato aprobado de "Crear cliente". El partial `styles/_contract-dialog.scss` se alineó: header 56px con cerrar fantasma de 32px, pestañas subrayadas (`cdlg__tabs`), cuerpo 16px 20px como único scroll, etiquetas 13px/500, campos de 34px (40px y 16px bajo 640px), 2 columnas (1 en celular), footer fijo con Cancelar fantasma y acción primaria índigo con spinner ("Guardando…", "Registrando…", "Subiendo…"), radio 14px, sombra suave y pantalla completa bajo 640px. Anchos: `--confirm` 420, `--sm` 480, base 640, `--lg` 720, `--wide` 880.

- 640px: agregar abono manual, editar cuota de enganche, editar pago HOA, editar pago, registrar pago / pago HOA / pago de enganche.
- 480px: editar meta de enganche, marcar pago como pagado, subir documento.
- Detalle de contrato: 880px (1200px en Pagos, Enganche y HOA), alto fijo, chips en el header, resumen al inicio del cuerpo, formulario en grid y "Eliminar contrato" a la izquierda del footer. Fechas `MMM d yy`.

Se quitó el `app-button` del footer (el Cancelar salía como primario) y los anchos fijos en `dialog.open` (el componente define su ancho). `selectedFile` del modal de documentos es signal. Sin cambios de API ni validaciones.

## 2026-12-02 — Recibo por WhatsApp: imagen + PDF

El backend ahora manda una imagen del recibo con un mensaje amable (saludo, monto, fecha, razón social) y después el PDF. En el diálogo: subtítulo "Se envía una imagen del recibo con este mensaje y después el PDF.", textarea "Mensaje" más alta (9 renglones, mín. 180px) para el texto de varias líneas, aviso "Imagen del recibo + PDF (…)" y 16px en celular. El mensaje sigue prellenado y editable.

## 2026-12-02 — "Enviar recibo" ya no parpadea

La vista previa usaba un método que creaba un HTML nuevo en cada detección de cambios: el iframe se recargaba sin parar (y con el ajuste de alto al cargar, en ciclo) y el modal parpadeaba al abrir. Ahora `preview` y `samplePreview` son `computed`.

## 2026-12-02 — Enviar recibo por WhatsApp

Pagos y Enganche en pagos (fila y tarjeta) tienen un ícono "Enviar por WhatsApp" junto a descargar/correo. Solo aparece con permiso `whatsapp:Create` y la sesión de WhatsApp conectada: `ContractWhatsappService` (provisto en la página y el modal de detalle) consulta `GET /tenant/whatsapp/session` una vez; ante 403 o sin configurar se oculta sin aviso. Abre `SendPaymentWhatsappDialogComponent` (spec de modal, pantalla completa bajo 640px): teléfono del cliente editable (`type="tel"`, 16px en celular) y mensaje opcional prellenado. Éxito: "Recibo enviado por WhatsApp"; error: mensaje del backend.

## 2026-12-02 — Vista previa del recibo completa

En "Enviar recibo" (pagos, enganche, HOA) la vista previa medía 420px y el recibo se cortaba. Ahora el iframe toma el alto de su contenido al cargar (`fitPreview`) y, como mínimo, el alto de la columna del formulario; se lee completo con el scroll del modal. Lo mismo en la vista previa de "Plantilla del recibo".

## 2026-12-02 — Barra superior menos saturada

Misma altura (56px). Se quitó el texto "Contratos /" (la flecha ya regresa); cliente y lote van con ícono en vez de etiqueta; Creado/Actualizado pasan a la derecha, apilados y en gris, junto a "Estado de cuenta" (se ocultan abajo de 1024px).

## 2026-12-02 — Responsive móvil

- Pagos, Enganche en pagos y HOA (abajo de 1280px): tarjetas compactas de ~80px en lugar de una fila por dato. Renglón 1 "#n · vencimiento" + estado (punto); renglón 2 monto + íconos de acción (34px); renglón 3 pagado/pendiente, fecha de pago, método, referencia e interés solo si hay dato. Vencido con borde rojo sutil. Misma marca que la tabla (clases `pc-*` en cada celda), sin duplicar acciones.
- Header en celular: "Estado de cuenta" como ícono de 34px junto al título.
- Revisado a 375px y 768px: tabs con scroll horizontal, sin desborde, footer fuera del scroll.

## 2026-12-02 — Segunda pasada: menos ruido y sin datos repetidos

- Tira de números neutra (etiqueta gris, valor oscuro). Solo hay color donde importa: total pagado en verde, saldo en ámbar (o rojo si hay vencidos), vencidos en rojo. Siguen las barras de enganche y % pagado.
- "Fecha contrato" se cambió por **Próximo pago** (fecha + monto), **Vencido** (cuotas y monto) o **Liquidación** en contado. El candado de "solo lectura" va como tooltip en Precio total.
- Editar: se quitó la sección Montos (repetía la tira). Una tarjeta **Contrato** en rejilla de 4 columnas (2 en iPad, 1 en celular): Estado, Fecha, Vendido por (2 columnas) y, en financiados, meses, primer pago e intereses. El número ya no va como input gris (es el título).
- Todos los controles a 34px (también el autocompletado y la fecha nativa), con `:not(#x-none)` + `!important` contra la regla global de 40px.
- Fiscal y notas: razón social y logo en una fila; logo como miniatura de 40px ("Sin logo") con botón Subir/Cambiar. Notas de 3 renglones que crece.
- Tarjetas con título simple de 13px sin banda, padding 14px 16px, espacios de 12px.
- Lote: "Vendido" en tono neutro. Cliente: rejilla de 2 columnas y teléfono con lada normalizada (antes salía "++52").
- Header: flecha, "Contratos /" y número en una sola línea; Contado como etiqueta gris.
- Pagos, Enganche y HOA: banda de totales neutra, botones de la barra como `lp-btn`; en contado se quitó la banda Precio/Abonado/Pendiente (repetía la tira). En Pagos se quitó el conteo repetido del encabezado de la tabla.
- Por qué: el usuario pidió pulir más la UI. La primera pasada tenía demasiados colores, datos repetidos y controles de alturas distintas.

## 2026-12-02 — Rediseño de la ficha

- Header compacto con línea: regresar, "Contratos / CONT-x", estado (`lp-status`), tipo de venta, cliente y lote como enlaces, fechas `MMM d yy`, botón Estado de cuenta. Se quitó la barra de breadcrumb aparte.
- Tira de 6 números con la moneda del contrato junto a cada monto.
- Tabs de 36px fijas al hacer scroll, con conteo en Pagos y Documentos.
- Editar en 2 columnas desde 1280px: formulario a la izquierda; lote (con esqueleto en lugar de "Cargando lote…") y cliente a la derecha. Footer fijo solo en Editar: Eliminar a la izquierda, "Cambios sin guardar" + Guardar a la derecha. El estado "sucio" ahora es un signal y se limpia al guardar.
- Pagos, Enganche y HOA: tarjetas planas, tabla densa desde 1280px y tarjetas abajo, estado con punto, vencidos resaltados, totales arriba. Estilos compartidos en `styles/_payment-ui.scss`.
- Documentos: lista con ícono por tipo, fecha, tamaño, estado y acciones; estado vacío con botón.
- Diálogos de la ficha con el spec de modal (`styles/_contract-dialog.scss`): radio 14px, header 56px, campos de 34px en 2 columnas, footer fijo, pantalla completa en celular.
- Por qué: la ficha anterior tenía campos de alturas distintas, montos de solo lectura como inputs deshabilitados y mucho espacio vacío.
