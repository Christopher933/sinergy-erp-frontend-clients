# UI — Modal de producto (crear/editar) y diálogos del catálogo

Archivos: `components/product-detail-modal/`, `components/product-catalog-export-dialog/`, `components/product-vendor-import-dialog/`.


## 2026-12-29 — Factor con decimales

- La tabla de unidades acepta factores con decimales (p. ej. 9.4) y ya no exige un entero. Pedido por el catálogo único de Verdulería.

## 2026-12-22 — Pestañas siempre visibles
- Con Tamaños y Flete, la pestaña Fotos quedaba cortada y sin barra para desplazarse. El modal mide hasta 900px (antes 760) y las pestañas que no caben pasan a otra fila, también en celular.

## 2026-12-22 — Pestaña Flete
- Con el submódulo Flete, la pestaña **Flete** activa una lista de flete en el producto o la quita, y muestra sus precios.

## 2026-12-10 — Equivalente con MXN

- Debajo del precio en USD dice "≈ $212.96 MXN hoy" (antes solo "$", se podía leer como dólares). Igual en la nota del formulario. Pedido por la Maderería.

## 2026-12-10 — Precio en dólares

- En Precios, el formulario tiene **Moneda MXN / USD** (el mismo selector que el costo de proveedor). En USD la nota dice que en caja se cobra en pesos con el T.C. del día y muestra el equivalente.
- La tabla marca los precios en USD y abajo "≈ $X hoy". Las columnas ya no dicen "(MXN)".

## 2026-12-09 — Precios en pesos (MXN), dicho en pantalla

- La Maderería capturó un precio en dólares (RSINC20, 11.57) y el margen salió en -770%: las listas de precios son solo MXN y el costo real del lote se convierte a pesos.
- En Precios: el texto de la sección dice que los precios de venta van en pesos; las columnas son "Precio (MXN)" y "Total (MXN)"; el formulario dice "Precio sin IVA, en pesos (MXN)" con la nota de capturarlo ya convertido si se compra en dólares. Sin cambios de datos ni de cálculo.

## 2026-12-09 — "Usar en márgenes" va en acciones

- En Precios, la marca de la lista para márgenes sale de junto al nombre y pasa a la columna de acciones, antes de editar/eliminar: "Usar en márgenes" (punteado) o "Márgenes ✓" (activa). Misma lógica (`toggleMarginPriceList`).

## 2026-12-09 — SKU bloqueado: ícono de aviso

- El texto de "El SKU ya no se puede cambiar" ya no se ve siempre: junto a la etiqueta SKU hay un ícono de aviso con el motivo en tooltip. Al dar clic se abre la explicación con "Duplicar con otro SKU".

## 2026-12-08 — General en tarjetas y pestaña Atributos

- General: cada sección es una tarjeta con borde suave en vez de líneas. "Sobre pedido" tiene su propia tarjeta (Venta) con ícono, explicación e interruptor a la derecha.
- Los atributos personalizados pasan a su propia pestaña "Atributos", con una explicación de qué son (ej. Origen: Michoacán, Jalisco). Se guardan al momento; el pie solo muestra Cerrar.

## 2026-12-08 — Sobre pedido compacto

- Pasa de la caja amarilla a una fila con interruptor chico, "Sobre pedido" y la (i) con la explicación; va debajo de Categoría y Subcategoría.

## 2026-12-08 — Tamaños como submódulo

- Nuevo submódulo `product_sizes` (hijo de Productos), prendido solo en Maderia Zona Norte. Sin él no aparece la pestaña Tamaños y el backend no deja activar la venta por tamaño.

## 2026-12-08 — Sobre pedido como submódulo

- La casilla se muestra con `auth.hasFeature(SUBMODULES.specialOrders)` (`core/config/submodules.ts`) y se edita con `products:Update`. Igual en lista de productos, cotizaciones, aviso del sidebar y Órdenes de Compra.

## 2026-12-08 — Sobre pedido se prende por organización

- Nuevo módulo `special_orders` ("Sobre pedido") con permisos `special_orders:Read` (ver casilla, etiqueta, avisos y lista en Compras) y `special_orders:Update` (marcar el producto).
- Encendido solo en Verdulería; en las demás organizaciones (ej. Madereria) queda apagado y no se ve nada de Sobre pedido. Se prende o apaga desde los módulos de la organización, y por rol desde sus permisos.

## 2026-12-08 — Pestaña Fotos rediseñada

- Tarjeta con la foto (o zona para arrastrar y soltar la imagen), botón Subir/Reemplazar, dónde se muestra (catálogo, punto de venta) y recomendaciones.
- Con foto: botones Ver y Cambiar encima de la imagen.

## 2026-12-08 — Clave SAT como input normal

- El buscador de clave SAT ahora se ve como los demás campos (borde, 34px, lupa a la derecha); antes perdía el estilo porque el del modal no llega al componente.
- Fuera de foco muestra "clave: descripción" dentro del input; al enfocarlo queda solo la clave para buscar o cambiarla. Se guarda solo la clave.
- Debajo solo aparecen avisos (clave inexistente o genérica 01010101).

## 2026-12-08 — SKU bloqueado, unidades y pestaña Análisis

- **SKU bloqueado** (PRD-03): si el producto ya tiene registros (`sku_locked`), el SKU queda de solo lectura con el aviso "desactiva este producto y crea uno nuevo con los mismos datos y otro SKU" y el botón **Duplicar con otro SKU** (pide el SKU nuevo, copia todo y abre el producto nuevo; el original se desactiva si no tiene inventario).
- **Unidades** (PRD-05): "Guardar UOMs" manda todas las filas en un solo `PUT` (antes un request por fila en paralelo dejaba filas a medias). El padre se elige por unidad de catálogo (antes se perdía al recargar), el factor de la base queda fijo en 1, siempre hay una base y quitar una unidad muestra el motivo real si no se puede ("ya se usa en 1 orden de compra").
- **Análisis** (PRE-03): pestaña nueva con costo promedio, último costo, margen objetivo editable y tabla por unidad: costo, precio recomendado y precio/margen real por lista. Backend: `src/api/products/docs/UI_PRODUCT_ANALYSIS.md`.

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
