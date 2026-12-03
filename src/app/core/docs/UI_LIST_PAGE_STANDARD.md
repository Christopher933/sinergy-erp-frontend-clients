# Estructura base de vistas (Pólux)

## 2026-12-03 — Paginador más simple

`.lp-cards__pager` sin caja alrededor: dos botones iguales con borde (el desactivado solo se atenúa) y la página al centro. Antes un botón era gris relleno y el otro solo texto, y se veía disparejo.

## 2026-12-02 — Paginador de tarjetas nuevo

- `.lp-cards__pager`: barra blanca (borde, radio 12px) con la página al centro ("2 / 140") y los botones anchos a los lados con flecha (‹ Anterior · Siguiente ›), 38px de alto, deshabilitado en gris claro. Aplica a todas las vistas con tarjetas (mismo HTML).

## 2026-12-02 — Primera tarjeta de stats sin barra izquierda

La primera celda de `.list-strip__card` queda pegada al menú y su barra de color se veía como doble línea. Ahora no lleva barra a la izquierda; cuando está activa conserva solo la línea de abajo. Las demás celdas siguen igual.

## 2026-12-02 — Tipografía Geist y negritas ligeras

- Letra de toda la app: **Geist** (variable, Google Fonts) en lugar de Inter, vía `--app-font` en `styles.scss`. Más legible en tablas densas y con números parejos.
- Negritas: tope 600. `b`, `strong`, `h1–h6`, `th` y `.font-bold/.font-extrabold/.font-black` = 600; `.font-semibold` = 560. En los estilos de componentes se bajaron ~1,190 pesos (700/750/800/900/bold → 600; 650 → 600). Regla: texto 400–500, títulos y montos 600; no usar más de 600.

## 2026-12-02 — Tarjeta móvil unificada (`.lp-card`)

Una sola tarjeta para todas las listas abajo de 1280px (spec al final de `_list-page.scss`): `.lp-cards` (1 columna; 2 desde 768px; `--single` para paneles angostos), `.lp-card` con máximo 3 filas (título/estado · monto/dato · meta gris), `--alert`, `--active`, `--static`, `button.lp-card__title`, `.lp-cards__pager`. Migradas: contratos, lotes, clientes, leads, CRM, empleados, reservaciones, órdenes de venta/compra, cotizaciones, productos, proveedores, inventario (totalizado, lotes, existencia, transferencias, auditorías), reportes, suscripciones, usuarios/roles, viajes y POS.

## 2026-12-02 — Tabla con scroll interno

Regla: en escritorio (≥1280px) la barra horizontal de la tabla siempre se ve sin desplazar la página. Con `app-datatable-wrapper` ya pasa (ajusta su alto al borde de `.main-workspace`). Con tabla propia: agregar la vista a la lista `&:has(> app-…)` de `main-layout.scss` (vuelve flex a `.main-workspace` y estira el host) y, en la vista, cadena flex columna con `min-height: 0` hasta el contenedor de la tabla (`flex: 0 1 auto; overflow: auto`), `thead th` sticky y paginación `flex: none`. Ejemplos: Inventario, CRM, Empleados, reportes de ventas.

## 2026-12-02 — Botón compartido de limpiar filtros igualado

`app-filter-clear-button` (usado en 10 vistas) tiene el mismo aspecto que `.list-filters__clear`: 28/34px, embudo con ×, rojo suave al pasar el mouse. Actividades del cliente usa ese botón en lugar del texto "Limpiar".

## 2026-12-02 — "Limpiar filtros" como ícono con tooltip

`.list-filters__clear` es un botón de ícono (embudo con ×) de 28px (34px táctil), con `aria-label` y `data-tip="Limpiar filtros"`. Tooltip global con `[data-tip]` dentro de `.list-page` (oculto en táctil). Aplicado en las 11 vistas que lo usan.

## 2026-12-02 — Tabla vs. tarjetas y táctil

- Tabla desde 1280px, tarjetas abajo, con `lp-desktop-only` / `lp-mobile-only` (antes `hidden xl:block` dejaba ver las dos).
- Táctil (<1024px): búsqueda, selects y "Filtros" a 34px; stats en 2 columnas.
- Stats con color por celda (marcador, degradado, número en su tono).
- La guía se movió de `docs/ui/` a `src/app/core/docs/` (reglas del repo).

Todas las vistas de listado siguen esta estructura. La referencia visual es **Contratos**
(`features/contracts/pages/contracts-list`). Las piezas compartidas viven en:

- Estilos globales: `src/app/core/styles/_list-page.scss` (se carga desde `styles.scss`).
- Componentes: `src/app/core/components/list-page/` → `PageHeaderComponent`,
  `StatStripComponent`, `FilterChipsComponent`.

## 2026-12-01 — Creación

Estilos globales `core/styles/_list-page.scss` y componentes `core/components/list-page/` (`app-page-header`, `app-stat-strip`, `app-filter-chips`). Primera vista: Leads.

## Esqueleto

```html
<div class="list-page">
  <app-page-header title="Leads" subtitle="Prospectos y seguimiento">
    <nav pageTabs class="list-tabs">…</nav>                         <!-- solo si hay secciones -->
    <button pageActions class="lp-btn">Exportar</button>
    <button pageActions class="lp-btn lp-btn--primary">Crear lead</button>
  </app-page-header>

  <app-stat-strip [items]="stats" [activeKey]="activeFilter" (select)="applyFilter($event)"></app-stat-strip>

  <div class="list-body">
    <div class="list-filters">
      <div class="list-filters__fields">
        <app-search class="lp-search" [showSearchIcon]="true" placeholder="Buscar" …></app-search>
        <app-select class="lp-field" …></app-select>
        <button class="lp-chip-toggle" [class.is-on]="…">Enganche financiado</button>
      </div>
      @if (chips.length) { <button class="list-filters__clear" (click)="clearAll()">Limpiar todos</button> }
    </div>
    <app-filter-chips [chips]="chips" (remove)="clearFilter($event)"></app-filter-chips>

    <app-datatable-wrapper class="lp-desktop-only" [autoFitRows]="true" …></app-datatable-wrapper>
    <div class="mi-feed lp-mobile-only">…tarjetas…</div>
  </div>
</div>
```

Con `.list-page` el layout quita el padding de `.main-workspace` (no hace falta otra regla).

## Reglas

| Pieza | Regla |
|---|---|
| Header | Blanco, 44px, línea inferior. Título 0.95rem/650. Subtítulo gris en la misma línea (se oculta en pantallas chicas). Acciones de 28px a la derecha. |
| Tabs | Dentro del header (`.list-tabs`), subrayado azul en la activa sobre la línea del header. |
| Stats | `app-stat-strip`: etiqueta + conteo, **una** línea de monto y **una** nota. Sin iconos, barras ni porcentajes. Las celdas filtran; el detalle extra va en `hint` (tooltip). Solo si los datos ya existen: no agregar llamadas al API para esto. |
| Filtros | Todo a 28px, sin etiquetas arriba (placeholder + `aria-label`). Búsqueda 220px, selects 160–190px. |
| Chips | `app-filter-chips` con × por filtro; "Limpiar todos" en la fila de filtros. |
| Tabla | Filas densas (5px), encabezados en mayúsculas 0.68rem. Texto principal `.lp-cell__main`, secundario `.lp-cell__sub`. Estado con `.lp-status[data-tone]` (punto + texto, no píldoras). Flecha `›` al final si la fila abre algo. `[autoFitRows]="true"` en listados de página completa. |
| Columnas | Si no cabe, se ocultan las de menor prioridad y su dato pasa debajo de otra celda (patrón `COLLAPSE_ORDER` + `ResizeObserver` de Contratos). Nunca scroll horizontal. |
| Tabla vs. tarjetas | **Tabla desde 1280px; tarjetas abajo** (iPad vertical/horizontal y celular). Usar `lp-desktop-only` / `lp-mobile-only` (`lp-desktop-only lp-flex` si el elemento es flex). No usar `hidden xl:block` / `lg:hidden` de Tailwind en componentes: su propio `display` les gana y se ven las dos. |
| Táctil (< 1024px) | Búsqueda, selects y botón "Filtros" a 34px; búsqueda ocupa el espacio libre junto a "Filtros"; stats en 2 columnas; filtros que no quepan bajan de línea; nada de scroll horizontal de la página (tablas internas se desplazan dentro de su tarjeta). |
| Scroll | Un solo scroll: el de la tabla. La página no debe desbordar `.main-workspace`. |
| Tarjetas/secciones | Fondo blanco, borde 1px `#e5e7eb`, radio 10px, **sin sombra**. Títulos 0.84rem. |
| Movimiento | Transiciones ≤150ms; nada de animaciones decorativas; respetar `prefers-reduced-motion`. |
| Módulos | Cada sección se muestra solo si la organización tiene el módulo/permiso (`*hasEntity`, `*hasPermission`). |
| Selects nativos | La regla global de `select` en `styles.scss` los hace de 40px; dentro de `.lp-field` ya se corrigen. Para otros casos usar `:not(#id-inexistente)` + `!important`. |

## Estado de migración

| Vista | Estado |
|---|---|
| Leads, Proveedores, Cotizaciones, Órdenes de venta, Órdenes de compra, Inventario | Usan los componentes base |
| Contratos, Clientes, Lotes, CRM, Reservaciones, Empleados | Diseño nuevo (estilos propios; migrar a los componentes base cuando se toquen) |
| Fichas: cliente, lead, empleado · Divino Dashboard | Diseño nuevo (no son listados) |
| POS (tomar pedido) | Catálogo rediseñado (máx. 3 columnas, carga ligera de fotos) |
| Resto (logística, mesa de control, reportes, caja…) | Pendiente, una por una |
