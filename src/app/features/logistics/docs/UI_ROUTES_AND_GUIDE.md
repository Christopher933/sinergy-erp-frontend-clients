# UI — Rutas e Instrucciones (Logística)

Rutas: `pages/logistics-routes-page/` (`/logistics/routes`) + `components/logistics-routes-panel/` (también embebido en Configuración › Creación de órdenes). Modal: `components/logistics-routes-panel/route-create-dialog/`. Instrucciones: `pages/transfer-process/` (`/logistics/transfer-process`). Estructura base: `src/app/core/docs/UI_LIST_PAGE_STANDARD.md`. Referencia visual: Viajes (`pages/logistics-board/`).

## 2026-12-09 — Instrucciones: viajes del Planificador

- Entrega de órdenes explica que el Planificador crea el viaje y que una unidad o chofer puede tener varios viajes Creado; solo uno En ruta.

## 2026-12-09 — Instrucciones con todo Logística y Viajes en calendario

- Instrucciones suma los estados de la orden (Creada → Reservada → En selección → Lista para envío → En camino → Entregada) y una tarjeta por pestaña (Viajes, Retorno de unidad, Rastreo GPS, Rutas, Flota y remolques, Choferes) con lo que se hace en cada una.
- Viajes abre en Calendario por defecto; `?view=list` abre la lista.

## 2026-12-02 — Rediseño de Rutas e Instrucciones

- **Rutas** con la estructura de Viajes: `.list-page` + header ("Nueva ruta" primario), tira de 5 números (Rutas, Activas, Inactivas, Sin clientes, Clientes; filtran el catálogo, salen de la misma lista del API), filtros de 28/34px (buscar ruta o código, estado), chips y botón de ícono para limpiar.
- **Catálogo | detalle**: desde 1280px, tabla de rutas (Ruta · Clientes · Estado · activar/desactivar con tooltip) junto al detalle (código, estado, Activar/Desactivar, buscador para asignar clientes y tabla de clientes con "Quitar de la ruta" con tooltip). Cada tabla trae su scroll; la página no se desplaza. Abajo de 1280px: tarjetas `.lp-card`; al tocar una ruta se abre su detalle y "‹ Rutas" regresa.
- **Nueva ruta** pasa a modal con el formato de "Crear cliente" (`lgm.modal`, 480px, pantalla completa en celular). Muestra el código que se armará si se deja vacío. Misma llamada y misma regla de código (`route-code.util.ts`).
- El panel usa signals (antes `ChangeDetectorRef`). Embebido en Configuración (por defecto) no lleva header de página ni números; la página pasa `[asPage]="true"`. Llamadas al API sin cambios; se agregó aviso al quitar un cliente y se evitan clics dobles mientras guarda.
- **Instrucciones**: página plana con header, flujo general en 4 pasos, tres tarjetas (Órdenes, Transferencias, Ambos) con pasos numerados unidos por línea y color por tipo, y un aviso de datos para la carta porte (Completo / No completo con `.lp-status`). Mismo texto e enlaces que antes. 3 columnas en escritorio, 1 en iPad (pasos en 2 columnas) y celular.
- Por qué: igualar tablas, botones y tamaños con la vista de Viajes y que funcionen bien en iPad y celular.
