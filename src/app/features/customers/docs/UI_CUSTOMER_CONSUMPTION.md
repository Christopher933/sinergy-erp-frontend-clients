# UI — Consumo estimado (detalle de cliente)

## 2026-12-08 — Creación

Nueva sección «Consumo estimado» en `/customers/detail/:id`, debajo de Productos más comprados. Por producto: promedio semanal y mensual, frecuencia, última compra, siguiente pedido estimado y cantidad esperada. Sirve para anticipar el surtido del cliente.

## Dónde y permiso

- Componente `components/customer-consumption`, dentro del bloque `*hasEntity="'sales_orders'"`.
- Se muestra con `customers:ConsumptionReport` (`CUSTOMER_PERMISSIONS.viewConsumption`).
- API: `GET /tenant/customers/:id/consumption?weeks=8|12|26` (ver backend `src/api/customers/docs/UI_CUSTOMER_CONSUMPTION.md`).

## Tarjeta

- `cd-card` con título, contador de productos y selector de periodo (8 / 12 / 26 sem; default 12). 28px escritorio, 34px táctil.
- Resumen: periodo, qué órdenes cuentan y chips `lp-status` de atrasados (rojo) y por pedir (ámbar).
- ≥1280px: tabla (Producto, Semanal, Mensual, Frecuencia, Última compra, Siguiente pedido + estado, Esperado).
- <1280px: tarjetas `lp-card --static` (producto + estado · semanal/mensual · frecuencia, última y siguiente).
- Orden: atrasados, por pedir, programados, sin estimado; después por consumo semanal.
- Fechas `'MMM d yy'`. Cantidades con la unidad base del producto.

## Vacío y error

| Caso | Texto |
|------|-------|
| Sin compras en el periodo | Sin compras en las últimas N semanas |
| Error | No se pudo cargar el consumo + Reintentar |
| Una sola compra | Frecuencia «1 compra», estado «Sin estimado» |
