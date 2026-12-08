# UI — Modal de producto (crear/editar) y diálogos del catálogo

Archivos: `components/product-detail-modal/`, `components/product-catalog-export-dialog/`, `components/product-vendor-import-dialog/`.

## 2026-12-08 — Sobre pedido, descripción en factura y buscador de clave SAT

- **Sobre pedido** (PRD-01): casilla en Identificación con explicación al pasar el mouse. Productos raros que se compran al pedirlos; al cotizarlos avisa a Compras. En la lista de productos sale la etiqueta "Sobre pedido".
- **Descripción en factura** (PRD-02): opcional; vacía = se factura con el nombre del producto.
- **Clave SAT** (PRD-04): `app-sat-key-input` busca en el catálogo oficial del SAT por clave o palabra ("aguacate" → 50401700) y valida al salir del campo. Avisa si es la genérica 01010101.

## 2026-12-03 — "Medidas" pasa a "Tamaños"

A petición: "Medidas" se confundía con unidades y medidas de lotes. La pestaña, el interruptor ("Se vende por tamaño") y los avisos dicen tamaño. Solo cambia el texto; los campos siguen siendo `sells_by_measure` y `measure_options`.

## 2026-12-03 — Pestaña Medidas

Nueva pestaña **Medidas** (no aparece en servicios): interruptor "Se vende por medida" y medidas habilitadas con un clic (2–20) o escritas a mano. Guarda `sells_by_measure` y `measure_options` del producto. La medida está en la unidad base del producto (p. ej. pie). Detalle: `src/api/products/docs/UI_PRODUCT_VARIABLE_MEASURES.md` del backend.

## 2026-12-02 — Rediseño con el estándar de modales

Qué cambió y por qué: el modal de producto era largo, con tablas y botones de varios tamaños. Ahora sigue el estándar común de modales (plano, igual que las vistas de listado).

- **Panel**: radio 14px, sombra suave, divisores `#f1f5f9`. Header de 56px (título + nombre/SKU), botón cerrar de 32px. Footer fijo abajo con "Cancelar" + acción principal (34px, `#2563eb`). Ancho `min(760px, 96vw)` en producto y `min(520px, 96vw)` en exportar/importar y modales internos. En celular (<640px) pantalla completa con header y footer fijos y botones a lo ancho.
- **Tamaño del panel**: cada componente agrega su clase con `dialogRef.addPanelClass` (`pdm-pane`, `pdx-pane`, `pvi-pane`) y la estiliza en su SCSS. No se tocó `form-dialog.config.ts` ni `styles.scss`.
- **Producto — pestañas** (subrayadas, con scroll horizontal en celular): General · Unidades · Precios · Descuentos · Proveedores · Margen · Fotos. Mismos ids (`detalles`, `uoms`, `costos`…), así que `initialTab` sigue funcionando. Las pestañas bloqueadas explican por qué (tooltip).
- **General**: secciones Identificación, Descripción y clasificación, Atributos (filas planas con chips de valores) y Estado (`.lp-status` + Deshabilitar/Habilitar). "Guardar cambios / Crear producto" pasa al footer.
- **Unidades, precios, descuentos, costos**: filas planas con botones de ícono (editar/eliminar). En celular cada fila es una tarjeta con etiqueta a la izquierda. "Guardar UOMs" va en el footer.
- **Fotos**: vista previa cuadrada, zona para subir cuando no hay foto y miniaturas (`loading="lazy"`) si el producto tiene varias.
- **Modales internos** (atributo, valor, precio, lista de precios, costo, descuento): mismo header/cuerpo/footer.
- **Exportar catálogo**: resumen de filtros en filas planas (búsqueda, SKU, categoría, subcategoría, estado).
- **Importar costos y precios**: pasos visibles Archivo → Vista previa → Resultado (`step` computed). Mismo flujo y llamadas al API.
- Campos: etiqueta arriba, controles de 34px (16px de fuente en celular para evitar zoom en iOS), foco índigo. Se mantienen todos los controles, validaciones, permisos y llamadas al API.
