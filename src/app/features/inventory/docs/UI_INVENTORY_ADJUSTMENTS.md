# Ajustes de inventario (AJI) — UI

## 2026-12-29 — Módulo nuevo: entrada manual y reclasificación

Pantalla **Inventario → Ajustes de inventario** (`/inventory/adjustments`). Sirve para dar entrada a existencia que físicamente está pero no existe en el sistema, sin pasar por una compra.

### Tipos de renglón
- **Reclasificación**: sale cantidad de un lote existente (producto capturado con el código equivocado) y entra en el producto correcto. El lote nuevo hereda el costo del lote de origen por valor (`costo origen × cant. origen ÷ cant. destino`).
- **Entrada manual**: entra existencia sin lote de origen; pide costo unitario MXN.
- Motivo obligatorio (error de captura, sobrante de conteo, devolución sin documento, otro; "otro" exige nota). Foto de evidencia opcional en cualquier renglón (JPG/PNG/WEBP, 10 MB).

### Flujo
Borrador → Enviado → Autorizado (aplica movimientos) · Rechazar regresa a borrador con el motivo · Cancelar desde borrador o enviado.

### Pantallas
- `adjustment-list`: lista con filtros, chips, tarjetas en móvil y **Resumen mensual** (últimos 6 meses: entradas, reclasificaciones y valor). `?id=` abre el detalle.
- `adjustment-dialog`: nuevo ajuste (razón social → sucursal → almacén) y detalle con renglones, evidencia, totales y acciones.
- Atajos: botón **Ajustes** en el encabezado de inventario; botón **Producto sin lote** en el detalle de una auditoría abierta (crea el ajuste con ese almacén); en los movimientos del lote, la liga al folio AJI abre el ajuste.
- Movimientos de lote nuevos: `reclassified_in`, `reclassified_out`, `manual_entry`. Flujo de existencias: `manual_entry` (entrada) y `reclassification` (ajuste).

### Permisos
`InventoryAdjustment:Read`, `:Create`, `:Authorize`. Los roles administradores los reciben con la migración.
