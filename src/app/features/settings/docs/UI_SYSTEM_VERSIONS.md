# UI — Versiones (`/settings/versions`)

Archivos: `pages/system-versions/`, estilos comunes `styles/_settings-page.scss`.

## 2026-12-03 — Una fila por actualización

El backend ya une app y servidor de un mismo deploy (ver `src/api/system-versions/docs/UI_SYSTEM_VERSIONS.md` del backend). La etiqueta de canal solo aparece en versiones que no son completas, para no repetir "Plataforma" junto al chip.

## 2026-12-02 — Modernización

- Estructura base: `app-page-header` con regreso a Configuración, búsqueda de 28px (34px táctil) con botón de limpiar.
- Línea de tiempo de máximo 880px: etiqueta `vX.Y.Z`, fecha `MMM d yy` (fecha y hora completas en el tooltip), canal y chips por módulo con número de cambios. Notas desplegables: abre la más reciente; con búsqueda abren todas. El título solo se ve si dice algo más que "Versión X".
- Celular: tarjetas compactas (sin canal). Paginador `.lp-cards__pager`.
- Estado en signals (la app no usa zone.js).
- Por qué: historial más fácil de leer y alineado al estándar.
