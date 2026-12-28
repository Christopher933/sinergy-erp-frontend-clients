# UI — Recepción de choferes en Caja (`pages/driver-returns/`, ruta `/logistics/cash-returns`)

Caja recibe al chofer: documentos y efectivo. La mercancía la revisa Almacén en `UI_UNIT_RETURNS.md`.

## 2026-12-28 — Creación
- Por qué: la unidad no se libera hasta que regresan todos los documentos y el efectivo.
- Lista «Por recibir» (envíos en ruta) o cerrados por fechas, con folios separados por RE, CN, CR y N, lo que debe entregar y lo que entregó.
- `components/driver-return-dialog/`: documento por documento, «Recibido» o «No aparece». Si trae efectivo se captura el monto; si falta o sobra pide el motivo. Abajo dice qué impide cerrar.
- Al cerrar se abre el recibo del chofer. «Reporte de choferes» junta a todos con sus folios.
- Los cobros entran al corte abierto de la sucursal; sin corte abierto no se cierra con efectivo.
- Visible con la regla «Caja recibe al chofer», el módulo `driver_returns` y el permiso `DriverReturn:ViewMenu`.
