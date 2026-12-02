# UI — Tabla (datatable-wrapper)

## 2026-12-01 — Paginador, filas automáticas y un solo scroll

- "Por página" mostraba un valor equivocado o vacío: ahora cada opción marca `[selected]`. Paginador de 28px en un solo control (‹ 1/4 ›).
- `styles.scss` excluye `.pagination-per-page__select` de la regla global de selects (40px).
- `[autoFitRows]`: en la página 1 pide tantas filas como quepan; se apaga si el usuario elige "Por página".
- En listados con `autoFitRows`, la altura de la tabla descuenta lo que desborda la página y se recalcula al cambiar de alto (sin doble scroll).
