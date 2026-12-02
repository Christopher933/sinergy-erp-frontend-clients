# UI — Tipo de cambio (`/settings/exchange-rates`)

Archivos: `components/exchange-rate-settings/`, estilos comunes `styles/_settings-page.scss`.

## 2026-12-02 — Modernización

- Estructura base: header con regreso a Configuración, stats con lo ya cargado (tipo de hoy, última actualización, cambio a 7 días; sin llamadas nuevas).
- Escritorio (≥1280px): captura diaria en panel de 320px a la izquierda e historial en tabla densa (fecha `MMM d yy`, tipo, variación contra el día anterior, notas, actualizado). Abajo de 1280px: captura arriba y `.lp-card` por registro.
- Campos de 34px (16px en celular). Sin permiso de actualizar, el formulario queda deshabilitado de verdad (antes `[disabled]` sobre `formControlName` no hacía nada) con etiqueta "Solo lectura".
- Estado en signals (se quitó el `setTimeout` + `detectChanges`).
- Por qué: unificar Configuración con el estándar de vistas.
