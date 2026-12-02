# UI — Vista rápida de lead

## 2026-12-02 — Formulario responsive

La pestaña Editar usa el nuevo modo embebido de `LeadEditDialog` (sin encabezado ni rellenos propios, pie pegajoso con Cancelar / Guardar cambios). Ver `UI_LEAD_FORM.md`.

## 2026-12-02 — Creación

Modal `app-lead-quick-view` con pestañas Resumen, Editar (formulario `LeadEditDialog` embebido) y Correos (`app-email-threads-section`). Al cerrar recarga el listado si hubo edición.
