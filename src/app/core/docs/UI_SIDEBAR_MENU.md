# Menú lateral

## 2026-12-16 — Menú cerrado más angosto

- El riel cerrado de escritorio baja de 80px (`w-20`) a 64px (`w-16`); en monitores 1920×1080 ocupaba demasiado.

## 2026-12-11 — Celular: marca a la izquierda, menú a la derecha

- Barra móvil: «Pólux» a la izquierda; carrito (POS) y botón de menú a la derecha, al alcance del pulgar.
- El menú abre deslizándose desde la derecha; su botón de cerrar queda donde estaba el de abrir.

## 2026-12-09 — Logística con 3 opciones

- El grupo Logística muestra solo Viajes, Planificador y Retorno de unidad. Rastreo GPS, Flota, Choferes, Rutas e Instrucciones se abren desde las pestañas de la vista de Logística.

## 2026-12-09 — Encabezado más chico y pin nuevo

- "Pólux" a 1.2rem y encabezado de 56px (antes 81px), igual abierto y en riel; logo del sistema a 36px.
- Pin redondo sin borde: suelto se ve inclinado y tenue; fijado, derecho con fondo suave.

## 2026-12-09 — Almacén: Inventario y Transferencias

- La opción vuelve a llamarse **Inventario** (antes "Existencias"). Se agrega **Transferencias** (`/transfers`). Almacén queda: Inventario, Transferencias, Mermas, Mesa de Control.

## 2026-12-09 — Almacén y Logística reacomodados

- Almacén agrupa Existencias, Mermas y Mesa de Control (todo lo que pasa dentro de la bodega). Ya no hay grupo Inventario aparte.
- Planificador pasa a Logística, como primera opción.

## 2026-12-09 — Menú con grupos que se expanden

- Secciones: Comercial (Clientes, CRM, Ventas, Compras, Punto de venta), Operación (Inventario, Almacén, Logística, Catálogo), Contabilidad (Caja y cuentas), Análisis (Reportes) y Administración (Empleados, Configuración).
- Los grupos se abren y cierran; el de la página actual se abre solo. Si el usuario solo tiene una opción del grupo, sale como enlace directo.
- Logística muestra sus pestañas (Viajes, Rastreo GPS, Flota, Choferes, Rutas, Retorno, Instrucciones) con los mismos permisos.
- Buscador arriba (Ctrl/Cmd + K; Enter abre el primer resultado). En riel, el grupo es un ícono que lleva a su primera opción.
- Código: `core/components/sidebar/` (`MENU_SECTIONS`).
