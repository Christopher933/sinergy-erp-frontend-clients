# UI — Formatos de documentos

`/settings/document-formats` (`pages/document-formats`). API: `src/api/document-formats/docs/API_DOCUMENT_FORMATS.md` del backend.

## 2026-12-28 — Creación
- Por qué: cada empresa quiere sus documentos con su diseño, sin tocar a las demás.
- Se elige razón social, documento y formato. Las opciones (color, lema, pagaré, copias…) las manda el servidor; un formato nuevo no cambia esta pantalla.
- «Ver muestra» abre el PDF con lo que hay en pantalla, sin guardar.
- Ver pide `FiscalConfiguration:Read`; guardar, `FiscalConfiguration:Update`.
