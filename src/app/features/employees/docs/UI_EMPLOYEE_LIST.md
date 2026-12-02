# UI — Listado de empleados

## 2026-12-02 — Tarjeta móvil unificada

Las tarjetas (<1280px) usan la forma global `.lp-card` de `_list-page.scss` (máx. 3 filas, borde fino, radio 10px, ~90px, 2 columnas desde 768px) para que todas las listas se vean iguales. Se borró el CSS propio de tarjetas. Empleados: nombre · estado; días disponibles · pendientes; correo · antigüedad · solicitudes. Solicitudes: empleado · estado; días · periodo; tipo y comprobantes + acciones (Corregir/Aprobar/Rechazar/Cancelar) en la misma fila. Horas extras: empleado · estado; horas · fecha; horario · motivo · autorizó/pago + acciones.

## 2026-12-02 — Tabla con scroll interno

En escritorio (≥1280px) la página no se desplaza: en las tres pestañas (empleados, solicitudes, horas extras) la tabla toma el alto libre con scroll propio, encabezado fijo y paginación visible debajo. Regla `&:has(> app-employee-list)` en `main-layout.scss`; tarjetas sin cambios.

## 2026-12-02 — Limpiar filtros como ícono

Empleados, Permisos y Horas extra: se quitó el texto "Limpiar todos" y el estilo local; queda el botón de ícono con tooltip.

## 2026-12-01 — Estructura base

Pestañas en el header, filtros de 28px con chips, tablas densas por pestaña y columnas que se ocultan si no caben.

## Historial

- 2026-12-01: El listado quita puesto e iniciales. La ficha junta días, antigüedad, tomados, revisión y salario en un panel. El reloj del horario queda más chico.
- 2026-10-26: En el expediente, sección **Incapacidad médica**: cabecera con los días del año, solicitud en modal (comentarios y comprobantes) y archivos en el mismo renglón. También en el portal de empleado.
- 2026-10-25: Expediente en celular plano: perfil en una línea, días disponibles aparte, antigüedad/nómina en lista. Sin tarjeta dentro de tarjeta. Escritorio igual.
- 2026-10-24: En celular, cards + scroll infinito. El texto “Gestión de personal…” no se muestra. Los dropdowns salen en un sheet desde abajo (botón **Filtros**). Escritorio sigue con tabla.

Escritorio: tabla + paginación. Celular: cards. Mismos filtros (búsqueda, departamento, estatus).
