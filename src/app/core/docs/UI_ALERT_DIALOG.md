# UI — Confirmaciones (`AlertDialogComponent`)

Aviso o pregunta corta: `core/components/alert-dialog`. Se abre con `MatDialog` y `data: { type, title, message, text_accept, text_cancel }`; cierra con `true` solo si se acepta.

- `danger`: borrar, descartar o cancelar. Botón rojo. `question` (neutra), `warning` y `success_confirm`: también preguntan.
- `message`, `success`, `error`: solo avisan, con un botón.
- El título es la pregunta o la acción; el mensaje dice qué pasa al aceptar.

## 2026-12-28 — Diseño nuevo
- Ícono, título y mensaje alineados a la izquierda y botones claros abajo; antes salía un círculo vacío y botones que no parecían botones. En celular los botones ocupan todo el ancho.
- `danger` no mostraba el botón de aceptar, así que no se podía eliminar un producto ni un proveedor. Corregido.
