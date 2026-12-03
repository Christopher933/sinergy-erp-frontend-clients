# UI — Listado de proveedores

## 2026-12-02 — Modales con el formato nuevo

- Proveedor (700px, `VENDOR_FORM_DIALOG_CONFIG` exportado desde `vendor-detail-modal`, lo usan vendor-list y compras), aviso de proveedor similar y exportar Excel (420px, `stm-modal-panel--compact`) pasan al formato del modal "Crear cliente": header 56px con cierre de 32px, pestañas subrayadas fijas, cuerpo 16px 20px como único scroll, etiquetas arriba, campos 34px (40px/16px en celular), footer fijo con spinner, pantalla completa abajo de 640px.
- Mismo formato en plantilla de correo (880px), rastreo GPS (640px), equipo POS, cierre y detalle de sesión POS (estos tres no tienen quien los abra hoy).
- `_settings-modal.scss`: etiqueta 13px/500/#334155, pestañas `.stm-tab`, `.stm-spinner`, `.stm-data`, campos y botones de 40px en celular y variante compacta. Por qué: todos los modales se ven y miden igual.

## 2026-12-02 — Tarjeta móvil unificada

- Tarjetas (< 1280px) con `.lp-card`: razón social + estado; ID fiscal y "Ficha N%" (rojo si es baja); tipo · ubicación · aviso de parecido y botón Eliminar a la derecha. Se quitó la barra de ficha de la tarjeta.
- Se borró el CSS propio de tarjetas. Por qué: tarjeta igual en todas las listas.

## 2026-12-02 — Estructura base

Header con Descargar Excel / Nuevo proveedor, filtros de 28px ("Solo parecidos" como toggle) con chips, columna nueva de Ubicación y tarjetas abajo de 1280px.
