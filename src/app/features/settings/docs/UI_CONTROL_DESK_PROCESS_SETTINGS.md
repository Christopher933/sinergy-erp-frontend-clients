# UI — Proceso de Mesa de Control (`/settings/control-desk-process`)

Archivos: `pages/control-desk-process-settings/`, servicio `services/control-desk-settings.service.ts`.
API: `GET/PUT /tenant/warehouse-control/settings` (backend `src/api/warehouse-control/`).
Permisos: ver la entrada y la página con `WarehouseControl:Read`; guardar con `WarehouseControl:Create` (sin él, solo lectura).

Relacionado: Mesa de Control › Configurar posiciones (`warehouse-control/pages/warehouse-control-positions/`), tipo de posición y frío/seco de almacenes.

## 2026-12-28 — Crédito con autorización
- Interruptor nuevo `credit_hold`: la orden a crédito con saldo vencido o sobre el límite espera a Cobranza.

## 2026-12-28 — Facturación antes de salir y Caja recibe al chofer
- Interruptores `billing_before_departure` y `cash_return`, apagados por defecto. El segundo necesita el primero: apagar uno apaga el otro.

## 2026-12-11 — Interruptor «Faltantes en otra orden»

- Nuevo interruptor por organización (`backorder_on_shortage`, apagado por defecto): el faltante al verificar en Mesa de Control pasa a una orden nueva relacionada que se aparta sola al recibir mercancía.

## 2026-12-04 — Tipo de posición y almacenes frío/seco

- Configurar posiciones: campo **Tipo** (Armado / Resguardo) en el alta/edición, columna en la tabla y chip "Resguardo" con tinte violeta en tabla, vista previa y tarjetas. Las posiciones sin tipo cuentan como Armado.
- Sección **Almacenes** de la sucursal con control Frío / Seco por almacén; guarda al instante (`PUT /warehouses/:id`) y revierte si falla. Sin definir = se deduce del nombre.
- Tarjetas abajo de 1280px; controles de 28px (34px táctil). Llamadas propias en `control-desk-positions.service.ts` (incluyen `kind`).
- Por qué: el resguardo y el surtido frío/seco ahora se configuran, ya no se deducen.

## 2026-12-04 — Creación

- Página nueva en Configuración › Empresa con 4 interruptores: Envíos en el planificador, Confirmar inicio de armado, Posiciones de resguardo y Tiempo real. Botón Guardar activo solo con cambios.
- Mismo layout que Órdenes de venta; estado en signals (la app no usa zone.js).
- Por qué: activar por organización las etapas nuevas del proceso de Mesa de Control.
