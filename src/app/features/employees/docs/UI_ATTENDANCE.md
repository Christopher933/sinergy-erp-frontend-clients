# Checadas (reloj ZKTeco)

## 2026-12-14 — Zona horaria por reloj

- Relojes: selector de zona horaria al registrar y en cada reloj (Tijuana, Sonora, Sinaloa/BCS, Ciudad Juárez, Centro, Quintana Roo; por defecto Tijuana). Lista en `utils/attendance-timezones.ts`.
- Por qué: el reloj toma su hora del ERP y antes todos quedaban en el centro (UTC−6), y en Tijuana marcaba 2 horas más. La zona es solo del reloj; no cambia la zona del sistema ni de otros módulos.

## 2026-12-14 — Checadas en la ficha y el portal, hora de 12 horas

- Nuevo `components/attendance-section/` (`app-attendance-section`): últimos 30 días por día (fecha, entrada → salida, tiempo y todas las horas), 7 días visibles con "Ver los N días". En la ficha del empleado (`source='employee'`, liga "Ver todas" si ve a todos) y en el portal (`source='portal'`, `GET /tenant/employee-portal/me/attendance`).
- Todas las horas de checadas en formato de 12 horas ("8:05 a. m."), no militar: `utils/attendance.util.ts` (`time12h`). Pedido del cliente.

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
