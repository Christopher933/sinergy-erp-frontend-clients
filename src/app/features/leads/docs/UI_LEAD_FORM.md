# UI — Formulario de lead (crear / actualizar)

Componente `LeadEditDialog` (`components/lead-edit-dialog/`). Se abre con `LEAD_FORM_DIALOG_CONFIG` (panelClass `lead-form-panel`) desde el listado (crear) y el detalle (actualizar), y va embebido en la pestaña "Editar" de la vista rápida.

## 2026-12-02 — Formulario responsive

- Modal: radio 14px, sombra `0 24px 60px -20px rgba(15,23,42,.35)`, encabezado de 56px con título y botón cerrar fantasma de 32px; cuerpo con padding 16px 20px y un solo scroll.
- Etiquetas arriba (13px, 500, #334155), campos de 34px (se sobreescriben las reglas globales de 40px y `app-input`/`app-select` solo dentro del formulario). Errores de validación en línea bajo cada campo.
- Rejilla de 2 columnas; Grupo a todo lo ancho. Bajo 640px: 1 columna, campos de 40px con fuente 16px y panel a pantalla completa.
- Pie fijo con Cancelar (nuevo) y Crear lead / Guardar cambios; deshabilitado al guardar con spinner "Guardando…"; 40px en teléfono y `safe-area-inset-bottom`.
- Embebido: detecta que su `MatDialogRef` es el objeto propio de la vista rápida (`embedded`), oculta su encabezado y quita rellenos; el pie queda pegado abajo del área con scroll de la vista rápida.
- Sin cambios de comportamiento: mismos validadores (nombre, apellido, teléfono obligatorios), payloads y llamadas a la API.
