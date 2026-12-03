# UI — Listado de lotes

## 2026-12-02 — Modales con el formato nuevo

- Crear / actualizar lote: grid de 2 columnas (Manzana | Número de lote, Clave catastral | Código como texto, Nombre, Descripción de 3 renglones, Ubicación, Grupo | Unidad, Área | Precio por m², Precio total | Moneda, Estado | Propietario) y pie Cancelar / Guardar.
- Importar lotes con el mismo formato (header, cuerpo con scroll, pie Cancelar / Importar).
- Por qué: el modal anterior tenía un campo por renglón y mucho espacio; ahora mide y se ve como "Crear cliente".

## 2026-12-02 — Tarjeta móvil unificada

Las tarjetas (<1280px) usan la forma global `.lp-card` de `_list-page.scss` (máx. 3 filas, borde fino, radio 10px, ~90px, 2 columnas desde 768px) para que todas las listas se vean iguales. Se borró el CSS propio de tarjetas. Filas: código + nombre · estado; precio + moneda · cliente (toca para ir a su ficha); manzana · grupo · área · clave catastral. Se quitaron `status-pill`, `code-badge` y `price-cell`.

## 2026-12-02 — Responsive móvil

- Celular (≤720px): Importar y Crear lote como íconos de 34px junto al título. Táctil: botones del header a 34px.
- Tarjetas compactas (~86px): código + nombre · estado (punto, sin píldora); precio + área · cliente; manzana, grupo y clave. Planas, radio 10px, sin sombra.
- "Limpiar filtros" solo como ícono.

## 2026-12-01 — Estructura base

Header con Importar/Crear lote, tira de stats (Todos y Disponibles filtran), filtros de 28px, chips, código en etiqueta verde y moneda por fila.
