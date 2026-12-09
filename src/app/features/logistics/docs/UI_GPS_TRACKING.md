# UI — Rastreo GPS

Vista: `pages/gps-tracking/` (`app-gps-tracking`), ruta `/logistics/tracking` (permisos `GPS_TRACKING_PERMISSIONS.viewMenu | read`, sin cambios). Estructura base: `src/app/core/docs/UI_LIST_PAGE_STANDARD.md`. Referencia visual: Logística (`pages/logistics-board/`).


## 2026-12-09 — Márgenes como en Viajes

- Se quitó el margen negativo del `:host`: el contenedor de Logística ya no trae padding para vistas `.list-page`, y la vista quedaba cortada a la izquierda (título y "Unidades"). Ahora va igual que Viajes.

## 2026-12-03 — Configuración de rastreo con el diseño nuevo

La página de cuentas de 3D Tracking (`settings/pages/gps-tracking-configurations-list`, ruta `/settings/gps-tracking`) pasa a la estructura base: encabezado con regreso a Configuración y "Nueva configuración", stats (cuentas, en uso, última prueba), tabla en escritorio y tarjetas abajo de 1280px, y vacío con explicación. Acciones: probar conexión, activar, editar, eliminar.

## 2026-12-02 — Rediseño de Rastreo GPS (panel de unidades + mapa)

- **Qué cambió**: la vista oscura se rehízo con la estructura estándar: `app-page-header` ("Rastreo GPS", hora de la última consulta y botón Actualizar) + `app-stat-strip` con 4 números que filtran: Unidades, En movimiento, Detenidas y Sin señal.
- **Estados**: En movimiento = velocidad > 1; Sin señal = sin coordenadas o último reporte de hace más de 24 h; Detenida = el resto. Colores iguales a los del camión del mapa (azul / ámbar encendida / gris apagada; rojo sin señal).
- **> 960px**: panel de unidades a la izquierda (300px; 284px en 961–1279px; 340px desde 1440px) con búsqueda (unidad, placa, chofer, dirección), chips de estado y tarjetas `.lp-card` (nombre, estado, placa, velocidad, fecha `MMM d yy · HH:mm`, encendido y dirección). Mapa a todo el alto a la derecha; la lista es el único scroll. Detalle de la unidad elegida flotando arriba a la izquierda del mapa y leyenda abajo.
- **≤ 960px (iPad vertical y celular)**: mapa arriba (`clamp(260px, 46vh, 420px)`), detalle debajo y luego búsqueda, chips y tarjetas (2 columnas desde 768px). Controles de 34px; búsqueda a 16px en celular.
- **Comportamiento**: mismas llamadas (`GpsTrackingService.getPositions`), consulta cada 45 s, misma selección inicial. Tocar una unidad la centra en el mapa (zoom 13); en táctil además sube al mapa. La unidad elegida se ve más grande en el mapa. Mapa en estilo claro.
- **Corrección**: unidades con latitud/longitud `null` ya no se consideran con posición (antes `Number(null)` = 0 las ponía en 0,0).
- Por qué: la vista no seguía el estándar (tema oscuro, sin números ni búsqueda) y en iPad/celular la lista quedaba apretada.
