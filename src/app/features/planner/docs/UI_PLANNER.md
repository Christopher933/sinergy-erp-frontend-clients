# UI — Tablero del Planificador

Vista `features/planner/pages/planner-board/` (ruta `/planner`). Semana de lunes a domingo con la bandeja "Sin acomodar"; arrastrar fija día y orden de armado (`PATCH /tenant/planner/placements`). Modales en `UI_PLANNER_MODALS.md`.


## 2026-12-16 — Hora de creación, hora del cliente opcional y arrastre en la vista del día

- Cada tarjeta muestra la **hora en que se creó** la orden (gris, junto al nombre). Es la que acomoda el día cuando no hay orden manual (`created_at` en la tarjeta; backend: `compareDay` → `sort_order`, luego creación, luego folio).
- Si el cliente pidió hora, sale abajo junto al folio en ámbar: «Cliente 2:30 pm». Es opcional; la vista del día lo explica en su encabezado.
- Ya se puede arrastrar varias veces seguidas: el tablero no bloquea mientras guarda el movimiento anterior (cada movimiento manda sus listas completas).
- Vista del día: un envío cuyo viaje ya salió (cualquier estado distinto de Creado) muestra un candado con el estado y «Viaje Completado: no se mueve». Antes solo no dejaba arrastrar y parecía falla.

## 2026-12-10 — Hora de entrega y «Sin inventario»

- Cada tarjeta muestra la **hora de entrega** de la venta junto al nombre, resumida (`shortDeliveryTime`: «9 am», «2:30 pm»). También en la vista del día.
- Una orden en **Creada** (sin inventario suficiente) no puede ir en un envío: si queda en uno (p. ej. se deseleccionó), el planificador la saca del envío y de su viaje y la deja en su día con el botón rojo **«Sin inventario»** (abre la orden). Arrastrarla a un envío avisa y no la mueve.
- Las canceladas no aparecen (el planificador solo lista estatus elegibles).

## 2026-12-10 — Tarjeta sin ruta ni fecha

- La tarjeta de orden muestra cliente (y «F» si está facturada) y abajo el folio con el estado pegado a la derecha. Se quitaron la ruta y la fecha tentativa.

## 2026-12-10 — Día a pantalla completa, flechita por envío y «F» de facturada

- **Clic en el encabezado del día** (LUN 7, JUE 10…): abre el día a pantalla completa (`PlannerDayDialogComponent`), como la hoja de control: una columna por envío con encabezado naranja (nombre, unidad y chofer) y sus pedidos abajo; al final «Sin envío». Las columnas bajan a otra fila si no caben (30+ envíos). Clic en un pedido abre su detalle. X para regresar.
- **Flechita** junto al nombre del envío: lo cierra/abre (se recuerda en este equipo, `planner.collapsed_shipments`).
- **Encabezado corto del envío**: solo unidad (código o nombre sin placas) y chofer (nombre y primer apellido). El folio y estado del viaje van en el detalle (title); un punto verde/ámbar dice si ya hay viaje.
- **«F» verde** en pedidos facturados (factura timbrada). Detalle al pasar el mouse; en iPad un toque lo abre y otro lo cierra (`PlannerInvoiceBadgeComponent`).
- **Sin selección de texto** en todo el tablero: en iPad, mantener presionado para arrastrar seleccionaba y arrastraba texto.

## 2026-12-09 — Color por envío

- Cada envío lleva un color fijo de una paleta sobria (índigo, teal, ámbar, rosa, cielo, violeta, esmeralda, naranja), elegido por su id (`shipmentColor`): borde izquierdo, fondo tenue, nombre y chips en ese tono. Así se separan a simple vista las órdenes de cada envío.

## 2026-12-09 — Planificador como pestaña de Logística

- El header es el de Logística: título "Logística" y pestañas, con **Planificador a la derecha de Viajes** (`app-logistics-tabs`, permiso `Planner:Read | ViewMenu`). Sucursal, semana y "Hoy" pasan a las acciones del header. La ruta sigue siendo `/planner`.

## 2026-12-09 — El envío crea el viaje y columnas con ancho a mano

- "+ Envío" abre de una vez el modal para elegir unidad y chofer. Con los dos se crea el viaje real (Creado) en Viajes y las órdenes del envío quedan como paradas, en el mismo orden.
- El envío muestra el folio del viaje (`DIC826-MAR-1 · Creado`) o "Sin viaje" si le falta unidad o chofer. Se puede editar y borrar mientras el viaje está Creado; borrar cancela el viaje.
- Cada columna (Sin acomodar y días) se ensancha arrastrando su borde derecho; doble clic la regresa. El ancho se guarda en el equipo (`planner-col-widths`).

## 2026-12-04 — Planificador por sucursal

- Selector de sucursal en el encabezado (solo si el usuario ve más de una; asignadas o todas). Se recuerda en `localStorage` (`planner.billing_branch_id`).
- La semana y los envíos nuevos se piden con la sucursal elegida; el chofer del envío se filtra por esa sucursal.

## 2026-12-04 — Envíos planeados por día

- Solo si la semana trae `shipments_enabled: true` (interruptor de la organización). Apagado, el tablero se ve y funciona igual que antes.
- Cada día muestra arriba sus envíos ("Envío N" o su nombre) con chips de unidad y chofer ("Sin unidad"/"Sin chofer"), conteo de órdenes y lápiz para editar; abajo quedan las órdenes sueltas. Botón "+ Envío" por día (crea uno vacío con `POST /tenant/planner/shipments`).
- Las órdenes se arrastran a un envío, entre envíos, a sueltas o a la bandeja. Se guarda con el mismo PATCH de acomodo, ahora con `planner_shipment_id` (null = suelta); `sort_order` es la posición dentro de cada lista.
- Envío con `shipping_id` muestra "En logística · estatus", queda bloqueado (no se arrastran órdenes dentro/fuera) y no se puede cambiar de día ni borrar.
- Modal "Editar envío" (`planner-shipment-dialog`): nombre, día de la semana, unidad y chofer (opcionales) y "Borrar envío" con confirmación; borrar deja las órdenes sueltas en el día.
- Por qué: agrupar las órdenes del día en camiones antes de mandarlos a logística.
