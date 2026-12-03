# UI — Formulario de descuento global

Diálogo `components/global-discount-form-dialog/`. Se abre desde Descuentos globales (`pages/global-discounts-list/`) y desde el punto de venta (`features/pos/pages/take-order/`, dentro del overlay del POS).

## 2026-12-02 — Modales con el formato nuevo

- Formato de "Crear cliente": header de 56px con X fantasma de 32px, cuerpo 16px 20px como único scroll, etiquetas arriba (13px/500), campos de 34px (40px y letra de 16px en <640px), 2 columnas (1 en celular), footer fijo con zona segura (Cancelar fantasma / Crear o Guardar con spinner), radio 14px y sombra suave; pantalla completa en <640px.
- Ancho 640px (antes 560px) en ambos lugares que lo abren, `maxWidth: '95vw'`, `maxHeight: '90vh'`. El panel se ubica con `:has(app-global-discount-form-dialog)`, así funciona también con `panelClass: 'pos-dialog-panel'`.
- Validaciones, vista previa y guardado sin cambios.
