# UI — Flota y remolques · Choferes

Vistas de catálogo de Control logístico: `pages/trucks-list/` (`app-trucks-list`, ruta `/logistics/trucks`) y `pages/drivers-list/` (`app-drivers-list`, ruta `/logistics/drivers`). Ficha de camión: `components/truck-form-modal/`. Estructura base: `src/app/core/docs/UI_LIST_PAGE_STANDARD.md`; referencia visual: Logística › Viajes (`pages/logistics-board/`). Modales: `UI_MODALS.md`.

## 2026-12-15 — Llenar Agregar chofer con la foto de la licencia (IA)

- Arriba del formulario, **Subir foto**: la imagen se reduce (1600 px, JPEG) y la IA de la organización (Configuración › Inteligencia artificial) llena nombre, apellidos y número de licencia; RFC solo si viene impreso, o las primeras 10 del CURP con aviso de agregar la homoclave. Muestra tipo, si es federal y vencimiento (`'MMM d yy'`), con aviso si está vencida o no es federal. La foto no se guarda.
- Por qué: dar de alta choferes sin teclear sus datos de la licencia.

## 2026-12-15 — Agregar chofer desde Logística

- Botón **Agregar chofer** en Logística › Choferes (`components/driver-form-modal/`): nombre, apellidos, teléfono, sucursal, correo y contraseña del portal, licencia y RFC (13 caracteres, en mayúsculas). Sin opciones de administrador, POS, gerente ni empleado.
- Por qué: los choferes se daban de alta desde Usuarios sin rol y no podían entrar a su portal; ahora quien ve Logística los agrega con el rol "Chofer".

## 2026-12-14 — Remolque y configuración C2/C3

- Con configuración C2 o C3 se oculta la sección Remolque y se quita al guardar (el SAT rechaza con CP184).
- Elegir «Sin remolque» ahora sí borra el remolque guardado (antes se conservaba el anterior).

## 2026-12-08 — Importar y enlazar con 3D Tracking

- El botón ahora abre una ventana que pregunta si también se enlazan los camiones que ya existen: un camión sin GPS con el mismo nombre o placa que la unidad se enlaza en lugar de duplicarse.
- El enlace guarda el ID interno de 3D Tracking (`gps_unit_uid`), así que sigue funcionando aunque renombren la unidad. Con él, el mapa del viaje muestra en tiempo real dónde va el camión.

## 2026-12-08 — Importar de 3D Tracking

- Botón "Importar de 3D Tracking" en Flota y remolques: crea un camión por cada unidad del proveedor GPS que no esté enlazada, con la sucursal elegida. Los ya enlazados sin sucursal la toman (por eso antes Flota salía vacía en TIJ-1).
- El proveedor solo da nombre: placa y datos de carta porte se completan en cada camión. Endpoint `POST /tenant/gps-tracking/import-trucks`.

## 2026-12-02 — Rediseño con la estructura nueva

- **Estructura**: `.list-page` + `app-page-header` (línea inferior; "Nuevo camión" con el mismo permiso) + `app-stat-strip` + filtros de 28px (34px táctil) + `app-filter-chips` + botón de ícono para limpiar. Página plana sin el padding del contenedor; en escritorio la tabla trae el único scroll con encabezado fijo.
- **Choferes**: números Choferes · Disponibles · En viaje · Carta porte (filtran la lista, todo local, sin llamadas nuevas). Tabla: Chofer (correo y teléfono debajo) · Licencia · Carta porte · Uso · Viaje activo (folio que abre el detalle) · acción "Ver viaje" con tooltip.
- **Flota**: números Unidades · Disponibles · En viaje · Carta porte, calculados con la respuesta actual (si hay más de una página dicen "En esta página"). Tabla: Unidad (foto, año/serie/GPS) · Placa · Sucursal (prefijo debajo) · Carta porte (faltantes en tooltip) · Uso (folio abre el viaje) · Estado · acciones de ícono Editar / Desactivar con tooltip. La fila abre la ficha.
- **Abajo de 1280px**: tarjetas `.lp-card` (2 columnas en iPad, 1 en celular) con estado, carta porte, folio del viaje y desactivar a 34px.
- **Ficha de camión**: formato de modal de Logística (header 56px con nombre y placa, pestañas General · Carta porte (con conteo de pendientes) · Fotos, campos de 34px, footer fijo con spinner, pantalla completa en celular). Estado de la plantilla pasado a signals.
- Sin cambios en llamadas a la API, permisos, validaciones, URL (`page`, `limit`, `search`, `status`) ni resultados del modal.
- Por qué: igualar tablas, botones y tamaños con Viajes y que funcione bien en iPad y celular.
