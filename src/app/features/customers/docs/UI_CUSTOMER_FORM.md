# UI — Formulario de cliente (crear / editar)

Componente `app-customer-edit-modal` (`components/customer-edit-modal/`). Se abre con `CUSTOMER_FORM_DIALOG_CONFIG` (panelClass `customer-edit-dialog`) desde el listado, el detalle, contratos y POS.

## 2026-12-28 — Información adicional
- Pestaña nueva al crear y editar: con qué trabaja el cliente (`billing_class`). Mismo componente que la ficha.

## 2026-12-18 — Elegir régimen fiscal
- Pestaña Información Fiscal: select «Régimen fiscal» filtrado por tipo de persona (catálogo SAT completo). Vacío = según el RFC (601 / 612).
- Cargar constancia SAT lo llena solo. Facturas, anticipos y POS lo usan al timbrar.

## 2026-12-11 — Cargar constancia SAT al crear

En Información Fiscal hay un botón «Cargar constancia SAT». Lee el PDF (`POST /tenant/customers/fiscal-constancia`, no guarda) y llena RFC, tipo de persona, razón social y domicilio fiscal; se guarda al crear o guardar el cliente. Antes solo existía en el detalle.

## 2026-12-03 — Razón social solo en Información fiscal

En "Editar cliente" la razón social salía dos veces (Información del cliente e Información fiscal), con el mismo campo `fiscal_razon_social`. Se quitó de Información del cliente; queda en Información fiscal junto al RFC, con la nota de escribirla exacta como en la CSF.

## 2026-12-02 — Modales con el formato nuevo

- Partial compartido `customers/styles/_modal.scss` (`@include modal.shell('<host>')`): mismo formato que "Crear cliente" (header 56px, cuerpo con único scroll, campos de 34px / 40px en teléfono, grid de 2 columnas, pie fijo Cancelar / acción con spinner, radio 14px, pantalla completa bajo 640px).
- Migrados: asignar ruta, actividad del cliente, dirección del cliente, aviso de duplicado (compacto 420px), descargar Excel (compacto 420px), subir documento (640px).
- Por qué: que todos los modales se vean y midan igual que el formulario de cliente aprobado.

## 2026-12-02 — Formulario responsive

- Modal: radio 14px, sombra `0 24px 60px -20px rgba(15,23,42,.35)`, encabezado de 56px con título y botón cerrar fantasma de 32px.
- Pestañas subrayadas (Cliente / Fiscal / Registro / Crédito) fijas bajo el encabezado; scroll horizontal si no caben. Un solo scroll: el cuerpo (padding 16px 20px).
- Etiquetas arriba (13px, 500, #334155) y campos de 34px: se sobreescriben las reglas globales de 40px y las de `app-input`/`app-select` solo dentro de `.customer-modal form` (`:not(#x-none)` + `!important`).
- Rejilla de 2 columnas en escritorio/tablet (filas completas para empresa, razón social, calle, colonia…); 1 columna bajo 640px con campos de 40px y fuente 16px (sin zoom en iOS).
- Pie fijo: Cancelar (fantasma) / Crear cliente o Guardar cambios (primario); deshabilitado mientras guarda con spinner "Guardando…"; 40px en teléfono y padding con `safe-area-inset-bottom`. En la pestaña Crédito el botón dice "Cerrar".
- Bajo 640px el panel es pantalla completa (reglas `.cdk-overlay-pane.customer-edit-dialog:has(app-customer-edit-modal)`, para no tocar el diálogo de actividad que comparte la clase).
- Sin cambios de comportamiento: validaciones (RFC, email, teléfono, CP), revisión de duplicados, grupo, catálogos de registro y llamadas a la API iguales.
