# UI — Logística (lista y calendario)

## 2026-12-29 — Unidad externa (reemplaza la casilla de transportista externo)
- Pedido de Rodolfo: lo externo se marca en la unidad, no en el envío. En **Unidades** la casilla «Unidad externa (transportista contratado)» pide transportista y RFC (opcional); la placa deja de ser obligatoria y la pestaña Carta porte se desactiva.
- «Crear viaje»: se elige la unidad como siempre; si es externa el chofer es opcional y aparece la leyenda de carta porte. Las unidades externas salen como «… · Externa» y nunca se marcan ocupadas.
- Vista del viaje: «Transportista externo» junto a Chofer/Camión. El panel Carta porte permite **subir el PDF y el XML** que emitió el transportista (ver, reemplazar, quitar); el XML debe traer el complemento Carta Porte y se muestra su folio fiscal. Estado: «Falta subir» / «Del transportista».

## 2026-12-28 — Transportista externo
- «Crear viaje» tiene la casilla «Transportista externo (contratado)»: en lugar de camión y chofer pide el nombre del transportista y su RFC (opcional).
- En la vista del viaje, Chofer y Camión se reemplazan por «Transportista externo» y la carta porte dice «No aplica · La emite el transportista». En las listas la unidad sale como «Externo: <nombre>».

## 2026-12-28 — Documentos antes de salir
- «Iniciar ruta» se bloquea y nombra las órdenes sin documento solo si la API manda `departure_documents`. Si llega `null` (empresas sin la regla) todo sigue igual.
- Al iniciar se imprime la hoja del chofer con sus documentos; se repite con «Hoja del chofer».
- Pestañas nuevas: `UI_DELIVERY_BILLING.md` y `UI_DRIVER_RETURNS.md`.

## 2026-12-23 — Pasar una orden a otro viaje
- En el itinerario, cada entrega sin iniciar tiene un botón para pasarla a otro viaje abierto de la sucursal o quitarla (`components/move-stop-dialog/`). Funciona con el viaje en ruta y avisa a los choferes. Las que ya inició o reportó muestran su estado y no se pueden mover.

## 2026-12-17 — Carta porte: km por tramo

- Al abrir «Carta porte» del viaje se calculan solos los km de cada tramo por carretera (Google Maps), del origen al primer destino y de cada destino al siguiente.
- Si un tramo no se puede calcular (sin GPS o sin ruta) el renglón sale en amarillo y pide capturar los km; también se pueden corregir a mano. Se muestra el total y «Recalcular por carretera».
- No deja timbrar hasta que todos los tramos tengan km.

## 2026-12-17 — Transferencias del viaje: recepción y avisos

- Itinerario: cada transferencia muestra «Recibida» o «Por recibir» (rojo si llegó con diferencia).
- Tarjeta del mapa: bloque «Recepción» con fecha y hora de recibido, notas de recepción y, por producto, cuánto llegó contra lo enviado.
- Si el detalle de la transferencia no se puede abrir (pestaña con versión vieja), avisa que hay que recargar en lugar de no hacer nada.
- La descarga del PDF de carta porte muestra el motivo y el código del error.

## 2026-12-12 — Lista del día del calendario más clara

Cada viaje del día en columnas: unidad (y abajo sucursal + folio del viaje) | chofer y destino | estatus, con borde izquierdo del color del estatus. En celular el chofer baja a una segunda línea.

## 2026-12-12 — Viajes: «Todas las sucursales» y código de sucursal

- El selector de sucursal de Viajes sale con el permiso nuevo `Shipping:ViewAllBranches` (todas las sucursales de la empresa) o con más de una sucursal asignada. Antes solo lo veía el rol llamado «Admin», así que un rol administrador con otro nombre (p. ej. Direccion) no lo veía.
- Nueva opción «Todas las sucursales» (solo en Viajes): con el permiso, toda la empresa; sin él, sus sucursales asignadas (`involved_billing_branch_ids`).
- Con «Todas», cada viaje del calendario lleva al inicio el código de su sucursal (CENTRO, ROSARITO…).

## 2026-12-08 — Avance por ruta y pestaña Retorno de unidad

- Tabla de viajes con columna **Avance** (barra + `5/10` entregadas) y tira con celda **Entregas** (entregadas / órdenes de los viajes planeados y en ruta de la sucursal; nota "N sin entregar"). Se calcula con `delivery_progress` que ya trae `GET /tenant/shippings` (sin llamadas extra).
- Se actualiza en vivo con el evento `shipping:delivery-changed` (`RealtimeService`): el chofer reporta o el operador aprueba / cierra.
- Pestaña nueva **Retorno de unidad** (`/logistics/returns`, permiso `UnitReturn`). Ver `UI_UNIT_RETURNS.md`.

## 2026-12-04 — Viajes en celular: filtros y calendario

- Filtros (≤ 720px): 2 columnas de 34px con fondo suave; sucursal a lo ancho, estado y chofer lado a lado (antes 3 selects enormes apilados).
- Calendario Mes en celular: cada día con viajes muestra cuántos tiene; al tocarlo se abre la **Semana** de ese día en lista, con el día resaltado y desplazado a la vista. Cada viaje abre su detalle.

## 2026-12-03 — Nuevo viaje: transferencias más claras

En el paso Transferencias de "Nuevo viaje" cada fila muestra folio, antigüedad ("Hoy", "Ayer", "Hace N días"; ámbar desde 3 días), destino, cuántos productos y sus primeros nombres, notas, y quién la creó con fecha y hora. Ya no muestra cantidades (sin unidades no decían nada). Van de la más antigua a la más nueva y hay "Seleccionar todas".

## 2026-12-02 — Pestañas arriba y tarjeta de transferencia en el mapa

- Se quitó el menú lateral blanco de Logística (doble navegación). Cada vista muestra en su header "Logística" y las pestañas Viajes · Rastreo GPS · Rutas · Flota y remolques · Choferes · Instrucciones (`components/logistics-tabs`, según permisos). Se quitó el subtítulo "Viajes y salidas"; Lista/Calendario pasa a un control segmentado junto a "Nuevo viaje".
- Detalle de viaje: la parada de transferencia ya no muestra "N uds" (no aportaba); solo sucursal, almacén y dirección.
- Mapa del viaje: al tocar el punto de una transferencia (o ubicarla desde el itinerario) ya no sale el globo de Google; se abre una tarjeta propia con folio, estado, sale de → llega a, dirección, productos con cantidad y unidad, nota y "Ver transferencia completa".

## 2026-12-02 — Detalle de viaje rediseñado

- Encabezado: fecha, "Viaje #…" con su estado y una línea "fecha · N paradas · km". El select "Cambiar estado…" pasa a botones con acción clara (Iniciar ruta, Marcar completado, Cancelar viaje) con confirmación; recalcular distancia queda como ícono.
- Se quitó el "Destino" del encabezado (mostraba el cliente de la última parada). Resumen en 4 tarjetas: Sale de (sucursal y almacén), Chofer, Camión (con placas) y Carta porte (estado; abre su pestaña). Chofer y camión muestran el nombre; "Cambiar" abre el select en la misma tarjeta y "Ver datos" abre su ficha. "Ver otras sucursales" solo aparece al cambiar camión.
- Itinerario en línea de tiempo: Salida → Entregas (cliente como título, folio de OV como etiqueta, km desde la parada anterior) → Transferencias (sucursal destino sin repetir "Sucursal", almacén, unidades). Sin pastillas "GPS OK": solo se marca lo que falta. Herramientas por parada: ubicar en mapa y cambiar dirección.
- Itinerario y Carta porte son pestañas de la columna izquierda; el mapa queda siempre a la derecha. Abajo de 860px todo va en una columna con el mapa al final.
- Menú de Logística en iPad vertical/celular (≤960px): la barra horizontal quedaba como un bloque blanco alto porque las filas del grid se repartían el alto; ahora mide lo que su contenido (`logistics-shell.component.scss`).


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
