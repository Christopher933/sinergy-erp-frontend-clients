# Checadas (reloj ZKTeco)

## 2026-12-14 — Ayuda del reloj con IP y puerto 80

El texto de Relojes decía `sapi.sinergydigital.mx` · 443 · HTTPS; el MB160 solo acepta IP y HTTP. Ahora indica dominio OFF, servidor `3.13.89.156` (`serverHost`) y puerto 80.

## 2026-12-14 — Vista nueva

Pestaña **Checadas** en Empleados (`/employees/attendance`, `pages/attendance/`). Muestra las checadas del reloj agrupadas por empleado y día: entrada (primera), salida (última), tiempo entre ambas y todas las horas. Pedido del cliente para ver las checadas del reloj ZKTeco MB160 ligadas a los empleados de nómina.

- Sigue `core/docs/UI_LIST_PAGE_STANDARD.md`: `app-page-header` con las pestañas de Empleados, `app-stat-strip` (Checadas, Empleados, Sin empleado, Días), filtros de 28/34px (buscar, periodo, desde/hasta, reloj), chips, tabla con scroll propio desde 1280px y tarjetas abajo.
- "Sin empleado" filtra checadas cuyo ID del reloj no coincide con ningún Número de empleado; al capturar el número en el empleado se ligan solas.
- Botón **Relojes**: lista de relojes con estado (Conectado si se reportó en los últimos 5 min), alta por número de serie, activar/desactivar y eliminar (solo sin checadas).
- Con `Employee:ViewOwn` solo se ven las checadas propias (sin buscador ni relojes).
- Las fechas `YYYY-MM-DD` se convierten a fecha local antes del pipe para evitar el desfase de UTC; formato `EEE MMM d yy`.
- API: `services/attendance.service.ts` → `tenant/attendance/punches/daily` y `tenant/attendance/devices`.
