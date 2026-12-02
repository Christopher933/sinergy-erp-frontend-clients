# UI — Listado de leads

## 2026-12-02 — Tarjeta móvil unificada

Las tarjetas (<1280px) usan la forma global `.lp-card` de `_list-page.scss` (máx. 3 filas, borde fino, radio 10px, ~90px, 2 columnas desde 768px) para que todas las listas se vean iguales. Se borró el CSS propio de tarjetas. Filas: nombre · comunicación (No contactado / Contactado / Respondido como `lp-status`); etapa · fecha de alta; correo · grupo · teléfono. El clic sigue abriendo el menú vista rápida / detalle. En móvil ya no se filtra tocando el badge de comunicación (sigue en la tabla). Esqueleto nuevo en lugar del texto "Cargando".

## 2026-12-02 — Limpiar filtros como ícono

Se quitó el texto "Limpiar todos": queda el botón de ícono con tooltip.

## 2026-12-02 — Abrir lead: vista rápida o detalle

Sin columna de flecha. Al hacer clic en una fila aparece un menú: "Vista rápida" o "Detalle completo". Ctrl/⌘ + clic va directo al detalle.
## 2026-12-01 — Primera vista con la estructura base

Usa `app-page-header`, `app-stat-strip` (vía `app-leads-stats`) y `app-filter-chips`.

