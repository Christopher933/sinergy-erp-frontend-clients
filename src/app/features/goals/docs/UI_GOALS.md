# UI — Metas (`/settings/goals`)

Archivos: `pages/goals-list/`, `components/goal-form-dialog/`. Usa los estilos comunes de Configuración: `features/settings/styles/_settings-page.scss` y `_settings-modal.scss`.

## 2026-12-02 — Modernización

- Estructura base: header con regreso a Configuración y "Nueva meta" (según permiso), stats con lo ya cargado (metas, activas y %, suma de metas en monto y en # ventas, comisión activa).
- Comisión activa en panel plano compacto (input de 28px / 34px táctil con "%", Guardar según permiso); mismas validaciones (0–100) y API.
- Filtros `lp-field` de 28px, chips por filtro distinto al valor por defecto (sucursal todas, año y mes actuales, activas) y botón de ícono para limpiar.
- Tabla densa ≥1280px (estado `lp-status`, montos tabulares, acciones de ícono) y `.lp-card` abajo.
- Modal de meta estándar: radio 14px, header 56px, tipo y métrica como segmento, campos de 34px en 2 columnas (1 en celular, 16px), footer fijo Cancelar/Guardar, pantalla completa < 640px.
- Estado de plantilla en signals (sucursales, comisión, filtros, validez del formulario).
- Nota: "% logrado" no se muestra porque el API de metas no trae avance.
