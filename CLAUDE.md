# Reglas del proyecto (frontend · sinergy-erp-frontend-clients)

## Textos para el cliente
- Nunca usar la palabra "tenant" en textos que ve el usuario. Usar "organización", "empresa" o "razón social" según el caso.

## Documentación
- Nunca en la raíz del repo ni suelta en la carpeta del feature.
- Siempre en `docs/` dentro del feature o módulo: `src/app/features/<feature>/docs/` (un `UI_*.md` por tema).
- Antes de crear o modificar documentación, revisar el estándar del backend `../sinergy-erp-backend-clients/.kiro/specs/MODULE_STANDARD.md` y seguir su estructura.
- Versionar con fecha cada cambio: sección `## AAAA-MM-DD — título`, la más reciente arriba.
- Cada solicitud se documenta con su fecha y un cambio sencillo (qué cambió y por qué, en pocas líneas).
- Guía de vistas (estructura base, tamaños, responsive): `src/app/core/docs/UI_LIST_PAGE_STANDARD.md`.

## Respuestas
- Concisas, sin relleno ni resúmenes largos innecesarios.
- Priorizar hechos, rutas y cambios concretos.

## Código
- Variables, funciones, clases, interfaces, enums, DTOs, tablas y archivos en inglés.
- Comentarios y documentación en español.
- La app no usa zone.js: el estado que lee la plantilla debe ser signal/computed o input.

## UI
- Fechas con el formato `Aug 3 26` (mes corto, día, año a 2 dígitos; en Angular `'MMM d yy'`).
- Toda vista nueva o modificada sigue `src/app/core/docs/UI_LIST_PAGE_STANDARD.md` (header con línea, stats, filtros 28/34px, chips, tabla ≥1280px y tarjetas abajo, un solo scroll).
