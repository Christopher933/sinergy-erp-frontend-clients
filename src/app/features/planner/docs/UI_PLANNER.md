# UI — Tablero del Planificador

Vista `features/planner/pages/planner-board/` (ruta `/planner`). Semana de lunes a domingo con la bandeja "Sin acomodar"; arrastrar fija día y orden de armado (`PATCH /tenant/planner/placements`). Modales en `UI_PLANNER_MODALS.md`.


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
