# UI — Menú de Configuración

## 2026-12-02 — Menú principal con la estructura base

- `app-page-header` ("Configuración") con la búsqueda de 28px en el header (34px en táctil; a todo lo ancho en celular, 16px).
- Cada grupo (Empresa, Accesos y permisos, Mi portal, Comunicación, Sistema) es una tarjeta con filas: ícono de 32px en el color del grupo · título · descripción en una línea · ›. Antes eran tarjetas grandes con "Ir a …" y mucho aire.
- Escritorio: dos columnas balanceadas (Empresa a la izquierda, el resto a la derecha). iPad y celular: una columna, Accesos primero, filas de 56–60px.
- Descripciones más cortas. Estado con signals (búsqueda y permisos), sin `ChangeDetectorRef`.
