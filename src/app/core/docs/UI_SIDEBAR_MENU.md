# Menú lateral

## 2026-12-09 — Menú con grupos que se expanden

- Secciones: Comercial (Clientes, CRM, Ventas, Compras, Punto de venta), Operación (Inventario, Almacén, Logística, Catálogo), Contabilidad (Caja y cuentas), Análisis (Reportes) y Administración (Empleados, Configuración).
- Los grupos se abren y cierran; el de la página actual se abre solo. Si el usuario solo tiene una opción del grupo, sale como enlace directo.
- Logística muestra sus pestañas (Viajes, Rastreo GPS, Flota, Choferes, Rutas, Retorno, Instrucciones) con los mismos permisos.
- Buscador arriba (Ctrl/Cmd + K; Enter abre el primer resultado). En riel, el grupo es un ícono que lleva a su primera opción.
- Código: `core/components/sidebar/` (`MENU_SECTIONS`).
