# Configurar posiciones (Mesa de Control)

## 2026-12-08 — Acomodo con arrastrar y soltar

- Fila, Columna y Orden ya no se ven (ni en el modal ni en la tabla). La posición se acomoda arrastrándola en la vista previa; si cae sobre otra, se intercambian.
- Una posición nueva toma la primera celda libre. El orden sigue al mapa (izquierda a derecha, arriba abajo).

## 2026-12-08 — Header nuevo y modal

- Header del estándar de listas: volver, título, selector de sucursal compacto (28px) y botón "Nueva posición" a la derecha.
- Nueva y Editar abren el mismo modal (antes el formulario estaba siempre abierto); clic en una celda de la vista previa también edita.
- Editar/Borrar como botones de ícono con tooltip (`set-act`); estado con `lp-status`.
- Se quitó "[DEMO-MDC]" de los nombres de las posiciones de Verdulería.
