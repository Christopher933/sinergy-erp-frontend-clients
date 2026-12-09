# UI — Métricas de contratos

## 2026-12-08 — Pestaña Cuotas HOA

- Nueva pestaña **Cuotas HOA** junto a Lista y Métricas (ruta `/contracts/hoa`). Lo pidió Divino: ver cuánto debería entrar al mes por mantenimiento, cuánto entró y qué % pagó.
- Es la misma página de Métricas con `data.metricsKind = 'hoa'`: mismo selector de mes, grupo, tarjetas, filtros y tabla, con textos de cuota HOA. Llama a `GET /tenant/contracts/hoa-monthly`.
- Solo en HOA: tarjeta "Entró en el mes" (por fecha de pago, separada en cuotas del mes, atrasos y adelantos) y columna **Lote** en la tabla; la búsqueda también busca por lote.

## 2026-12-02 — Lista completa con scroll y grupo junto al mes

- La lista del mes muestra todos los contratos del filtro (antes 7 y "Ver todos"). La tabla tiene scroll propio (máx. 560px o el alto disponible) con el encabezado y la fila de totales fijos, siempre visibles.
- "Todos los grupos" va en la misma fila que el selector de mes (en celular baja a su propia fila, a todo lo ancho).
