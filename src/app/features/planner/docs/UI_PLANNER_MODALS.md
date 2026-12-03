# UI — Modales del Planeador

Diálogos de `features/planner/components/` y su parcial `styles/_planner-modal.scss`. Referencia visual: modal "Crear cliente" (`features/customers/components/customer-edit-modal/`).

## 2026-12-02 — Modales con el formato nuevo

- **Semana siguiente** (`planner-move-week-dialog`): header de 56px con título, rango de la semana como subtítulo y cerrar de 32px; calendario de 7 días en el cuerpo; footer fijo (Cancelar ghost / Mover); radio 14px y pantalla completa en celular.
- Plantilla y estilos pasan a `.html/.scss`. Panel `plm-modal-panel` (vía `addPanelClass` y en `planner-board`), ancho 480px. Mismo resultado (`dialogRef.close(fecha)`).
