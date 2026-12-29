# UI — Ficha de cliente

## 2026-12-28 — Clasificación con cuatro opciones
- Factura crédito, Factura contado, Remisión y Factura público. Remisión y público ya no se separan en crédito y contado: así trabaja la organización. Es el default; se cambia al facturar cada venta.

## 2026-12-28 — Envío de estado de cuenta
- Pestaña Crédito: cada cuándo se le envía su estado de cuenta. Lo ve cobranza; lo cambia su agente o el administrador de cobranza.

## 2026-12-28 — Pestaña «Información adicional»

- «Este cliente trabaja con»: factura, remisión o factura a público en general, a crédito o de contado (`components/customer-billing-class/`, campo `billing_class`). Se guarda al elegir y se puede quitar.
- Sale solo si la organización trabaja con remisiones (regla `remissions`).
- Por qué: «Trabaja con remisión» estaba en Información Fiscal y se confundía con «Generar factura», que es del punto de venta. Se quitó de ahí.

## 2026-12-23 — Productos del cliente y remisión

- Pestaña Productos (`customer_products`): lo que el cliente suele pedir; se busca, se agrega y se quita.
- Información Fiscal: interruptor «Trabaja con remisión» (`remissions`).

## 2026-12-06 — Header compacto en celular

En celular (<768px) el header ocupaba media pantalla: barra «← Clientes» aparte, iniciales grandes y tres botones anchos. Ahora es una sola fila: regresar, iniciales de 36px, nombre con estado, un dato debajo y el lápiz de editar a la derecha. Abajo van chips chicos de Llamar / WhatsApp / Correo. En celular se ocultan el grupo y el RFC (están en la ficha). Tablet y escritorio quedan igual.

## 2026-12-02 — PDF de orden dentro del sistema

En las órdenes del cliente, el botón que decía «Orden» / «Entrega» abría el PDF en otra pestaña. Ahora dice «PDF de orden» / «PDF de entrega» y lo abre en el visor del sistema (como la factura), con título y descarga `ORDEN-<folio>` / `ENTREGA-<folio>`.

## 2026-12-02 — Ticket en tamaño real

Al picar Ticket en las órdenes del cliente, el PDF (papel térmico de 80 mm) se abría en el visor de facturas de 1200px y se estiraba hasta verse gigante. Ahora el visor abre angosto (460px) y centrado con `size: 'ticket'`. Igual en el detalle de la orden y en el POS.

## 2026-12-02 — Header de app en celular

En celular (<768px) el header era el de escritorio apretado (flecha suelta, botón ancho "Editar cliente"). Ahora:
- Barra de app de 44px: ← (40px) · "Clientes" · ✎ editar como ícono redondo (mismo permiso).
- Identidad: iniciales de 52px, nombre de 18px que puede ocupar dos líneas, estado y grupo debajo; empresa, correo y RFC en líneas.
- Acciones rápidas (solo las que tienen dato): Llamar (`tel:`), WhatsApp (`wa.me`) y Correo (`mailto:`), botones de 40px. El teléfono sale de `phone_code` + `phone` (si no hay código, 52).
Escritorio igual que antes.

## 2026-12-02 — Detalle móvil: tarjetas deslizables

En celular la ficha se sentía web. Cambios (solo < 768px; tablet y escritorio siguen con tabs):
- Información (Cliente, Crédito, Listas de precio, Fiscal, Ruta, Registro): una tarjeta grande por tab en carrusel con `scroll-snap` (se asoma la siguiente), puntos tocables con el nombre de la tarjeta y vibración ligera al cambiar (`navigator.vibrate`, solo Android; iOS se omite). Cada tarjeta se pinta al acercarse (actual ±1). El contenido es la misma `ng-template` que usan las tabs, sin duplicar lógica.
- Órdenes de venta usa la misma tarjeta `.cd-card` que Documentos/Actividades; tabla desde 1280px y `.lp-card` abajo.
- Actividades: filtros 50/50 de 34px con texto de 16px, Agregar a todo el ancho; textos "Tipo: todos" / "Estado: todos".
- Gutter 16px, 12px entre secciones, radio 12px, títulos 14px, botones con área táctil de 40px.

## 2026-12-02 — Barra superior menos saturada

Misma altura. "Clientes /" se cambió por una flecha; el grupo pasa como etiqueta junto al estado; empresa, correo y RFC llevan ícono en lugar de separadores "·" y se recortan si son largos.

## 2026-12-01 — Rediseño y secciones por módulo

- Header compacto, tira de contratos/ventas, tarjetas planas sin sombra; Documentos y Direcciones lado a lado; Actividades en filas.
- Secciones según módulo: compras frecuentes solo con `sales_orders`; propiedades y contratos con `contracts`; Listas de precio con productos/órdenes/POS.
- Documentos se muestra con `CustomerDocument:Read` (antes con `customers:Read`, daba 403).
