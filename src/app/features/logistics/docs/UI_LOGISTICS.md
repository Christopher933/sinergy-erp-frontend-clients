# UI — Logística (lista y calendario)

## 2026-12-02 — Calendario en Mes por defecto y detalle de viaje centrado

- El calendario abre en vista Mes; `mode=week` en la URL abre Semana (antes era al revés).
- Detalle de viaje: el contenido quedaba ~10px más angosto que el panel y se veía cargado a la izquierda; ahora llena el panel (`_logistics-modal.scss`). Su alto respeta las áreas seguras.

Vista principal de Control logístico: `pages/logistics-board/` (`app-logistics-board`), ruta `/logistics/trips`. Calendario: `components/trips-calendar/`. Tarjeta móvil: `components/trip-card/` (ver `UI_TRIP_CARD.md`). Menú lateral: `layout/logistics-shell.component.*`. Estructura base: `src/app/core/docs/UI_LIST_PAGE_STANDARD.md`.

## 2026-12-02 — Logística unificada (lista y calendario)

- **Dashboard + Viajes = una vista "Logística"** (`/logistics/trips`). `/logistics/dashboard` y `/logistics/shippings` redirigen ahí con sus query params. Se borraron `pages/logistics-dashboard`, `pages/trips-list` y `pages/shippings-calendar`. En el menú queda un solo enlace "Logística".
- **Estructura**: `.list-page` + `app-page-header` (título corto, pestañas **Lista | Calendario**, "Nuevo viaje" con el mismo permiso) + `app-stat-strip` con 5 números: Hoy, Planeados, En ruta, Entregados (del mes) y Km abiertos. Son las mismas llamadas del dashboard anterior (planeados, en ruta, total y completados del mes); las celdas filtran.
- **Filtros** (28px / 34px táctil): sucursal (si hay más de una), fechas `‹ Dec 1 26 – Dec 7 26 ›`, estado y chofer; chips por filtro y botón de ícono para limpiar. La fecha ahora se ve con el formato `MMM d yy` (antes el mes se veía raro); el selector nativo queda debajo de la etiqueta y las flechas recorren el periodo.
- **Lista**: tabla desde 1280px con scroll interno y encabezado fijo (Folio · Salida · Ruta · Unidad · Km · Estado), dato secundario gris debajo y estado con `.lp-status`. Abajo de 1280px, tarjetas `.lp-card`. Paginación de 20.
- **Calendario**: solo **Semana | Mes** (control segmentado), `‹ Hoy ›` y el título del periodo. Cada viaje es un chip con folio y color de estado; al tocarlo abre el detalle de siempre. Semana angosta = lista de días; mes angosto = puntos por día + lista del día elegido. Carga el rango visible con la misma llamada del listado. El día elegido se usa como fecha sugerida en "Nuevo viaje".
- **URL**: `view`, `status`, `from`, `to`, `driver`, `page`, `limit`, `mode` (`month`), `date`. Se respeta el `month=YYYY-MM` de enlaces viejos.
- **iPad**: menú de Logística de 216px → 168px entre 961 y 1279px; abajo de 961px pasa a una barra horizontal de una línea. La tira de números va en una fila de 5 (2 columnas en celular) y los filtros bajan de línea sin desbordar la página.
- Por qué: el dashboard y Viajes mostraban lo mismo; ahora es una sola vista, con menos texto y mejor acomodo en iPad.
