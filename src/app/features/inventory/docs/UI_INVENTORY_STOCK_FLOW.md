# UI — Existencia de inventarios

## 2026-12-02 — Tarjeta móvil unificada

- Tarjetas (< 1280px) con `.lp-card` en las tres vistas. Resumen: SKU + producto (abre ficha); inicial → final + costo; sucursal · movimientos distintos de cero. Totalizado igual, más la tarjeta de total. Flujo: producto + concepto; entrada/salida y saldo + fecha; SKU · sucursal · descripción · costo, y el folio a la derecha.
- Barra roja fina si el saldo final queda negativo. Se borró el CSS de `sf-card`/`sf-move`.

## 2026-12-02 — Tabla con scroll interno

La regla de `main-layout.scss` (`&:has(> app-inventory-stock-flow)`, ≥1280px) vuelve flex a `.main-workspace`, así el `height: 100%` de la vista siempre resuelve y solo se desplaza la tabla (barra horizontal visible abajo).

## 2026-12-02 — Estructura base y tabla densa

- Header con línea: "Existencia", subtítulo con el rango del periodo (`MMM d yy`), volver como ícono, tabs Resumen / Totalizado / Flujo y "Descargar Excel" (solo ícono en laptops).
- Periodo como control segmentado de 28px en la fila de filtros; Rango muestra dos fechas compactas (últimos 30 días por defecto).
- Filtros sin etiquetas, 28px (34px táctil); sucursal deshabilitada en blanco con borde punteado; chips de sucursal, proveedor, producto y búsqueda; "Limpiar filtros" como ícono. La nota "MXN · valores congelados" pasa a un tooltip.
- Tabla: filas de ~34px, encabezado fijo, primera columna fija, bandas de color suaves por grupo, ceros en gris tenue, negativos en rojo, grupo Final resaltado y un solo scroll (el de la tabla).
- Abajo de 1280px: tarjetas con Inicial → Final y solo los movimientos distintos de cero.
- Estado en signals (la app no usa zone.js). Mismas llamadas al API, exportación, paginación y totales.
