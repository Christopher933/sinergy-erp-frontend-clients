# UI — Mermas

## 2026-12-08 — Creación del módulo

Vista nueva `/waste` para controlar lo que no se pudo vender (recepción de compra, inventario y devoluciones), su costo y el reclamo al proveedor.

### Estructura

| Pieza | Ruta |
|---|---|
| Ruta | `waste.routes.ts` (`permissionGuard`: `waste:ViewMenu` o `waste:Read`) |
| Listado | `pages/waste-list` (sigue `core/docs/UI_LIST_PAGE_STANDARD.md`) |
| Registrar merma | `components/create-waste-dialog` |
| Detalle y seguimiento | `components/waste-detail-dialog` |
| API | `services/waste.service.ts` → `/tenant/waste` |
| Permisos | `config/permissions.config.ts` (`waste:ViewMenu/Read/Create/Update`) |
| Menú | `core/components/sidebar/sidebar.ts` → "Mermas" en Operación, después de Inventario |

### Vista

- Header con pestañas **Registros** / **Reporte** y botón **Registrar merma** (`waste:Create`).
- Stats: merma del periodo (registros y costo), los 3 motivos con más costo (filtran por motivo) y reclamos pendientes (filtra; nota con lo recuperado).
- Filtros 28/34px: búsqueda (folio, producto, lote), desde/hasta (por defecto el mes actual), origen, motivo y seguimiento. Chips y limpiar filtros.
- Tabla ≥1280px (scroll interno, registrada en `main-layout.scss`) y tarjetas abajo. Fechas `MMM d yy`.
- Clic en una fila abre el detalle; si viene de una compra y hay `waste:Update`, se cambia el seguimiento (Pendiente, Repuesto por proveedor, Nota de crédito, Absorbido) con fecha y notas.
- Reporte: por mes y por producto (cantidad, registros, costo por motivo y total) del periodo.

### Registrar merma

Buscar lote con existencia → cantidad (UOM del lote), motivo, origen (Inventario / Devolución), notas, liga de evidencia y "Reclamar al proveedor" si el lote viene de una OC. Al guardar el lote baja su existencia y su historial muestra **Salida por merma**.
