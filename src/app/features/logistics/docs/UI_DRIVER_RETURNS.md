# UI — Retorno de unidad con Caja (`pages/driver-returns/`, ruta `/logistics/returns`)

Un retorno por envío, en dos pasos: mercancía, y facturas y efectivo. Es para empresas con la regla «Caja recibe al chofer»; las demás usan `UI_UNIT_RETURNS.md`.

## 2026-12-28 — Más espacio para la lista
- Pedido: sin los números de arriba y con el calendario a menos de la mitad de alto.
- La semana va en una línea junto a los filtros; cada día muestra cuántos faltan por recibir o ✓.

## 2026-12-28 — Una sola sección
- Por qué: el mismo proceso salía como «Recepción de choferes», «Recepción en Caja» y «Retorno de unidad». Queda solo **Retorno de unidad**; `/logistics/cash-returns` redirige ahí.
- `components/unit-return-process-dialog/`: 1. Mercancía (`unit-return-dialog`) y 2. Facturas y efectivo (`driver-return-dialog`). Al terminar el paso 1 pasa solo al 2.
- Un solo «Iniciar retorno» por envío para los dos pasos. El envío sigue en «Por recibir» hasta terminar ambos.
- Cada quien trabaja su paso según permisos (`UnitReturn` / `DriverReturn`). Sin permiso de mercancía solo se ve cómo va.
- Misma ruta para todos: con `DriverReturn:Read` abre esta vista por día; sin él, la lista de siempre.

## 2026-12-28 — Día por día
- Pedido: Caja debe ver por día cuántas unidades vienen en camino, igual que en Envíos, y desde ahí iniciar el retorno.
- Calendario de la semana con las unidades en camino de cada día. Cada renglón trae unidad, chofer, órdenes, folios de factura y el efectivo que debe entregar.
- **Iniciar retorno** abre los documentos listos para recibir. «Continuar» si ya se empezó y «Ver» si ya cerró.
- Lo que quedó sin recibir de otros días sale abajo, en «Pendientes de días anteriores».
- Sustituye a la lista con filtro de estado. «Reporte de choferes» sale del día elegido.

## 2026-12-28 — Creación
- Por qué: la unidad no se libera hasta que regresan todos los documentos y el efectivo.
- Lista «Por recibir» (envíos en ruta) o cerrados por fechas, con folios separados por RE, CN, CR y N, lo que debe entregar y lo que entregó.
- `components/driver-return-dialog/`: documento por documento, «Recibido» o «No aparece». Si trae efectivo se captura el monto; si falta o sobra pide el motivo. Abajo dice qué impide cerrar.
- Al cerrar se abre el recibo del chofer. «Reporte de choferes» junta a todos con sus folios.
- Los cobros entran al corte abierto de la sucursal; sin corte abierto no se cierra con efectivo.
- Visible con la regla «Caja recibe al chofer», el módulo `driver_returns` y el permiso `DriverReturn:ViewMenu`.
