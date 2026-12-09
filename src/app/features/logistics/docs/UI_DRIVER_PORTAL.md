# UI — Portal del chofer (`pages/driver-portal/`, ruta `/driver-portal`)

Vista móvil para el chofer: su envío asignado, las órdenes y el pre-reporte de cada entrega. API: `src/api/driver-portal/docs/API_DRIVER_PORTAL.md` (backend).

## 2026-12-08 — Creación (LOG-01)

- Ruta propia `/driver-portal` (fuera de las pestañas de Logística) con permiso `DriverPortal:ViewMenu|Read`; menú lateral "Mis entregas"; si es el único módulo del usuario, entra directo al iniciar sesión. El Portal de empleado (`features/employee-portal`) es de RH (perfil, vacaciones), por eso no se mezcló.
- Pantalla: resumen del envío (unidad, fecha, barra `5/10 entregadas`), chips si tiene más de un envío activo, y una tarjeta por orden con "Cómo llegar" (Google Maps), "Llamar" y "Reportar".
- Formulario: Entregada / Parcial / No entregada (botones de 44px). Parcial y no entregada piden motivo: cliente ya no lo quiere (buen estado), mal estado, u otro + nota. Parcial pide la cantidad entregada por producto y muestra lo que regresa.
- Evidencia: foto (cámara trasera, se reduce a 1600 px JPEG antes de subir) y/o firma (`components/signature-pad/`). Al menos una.
- El reporte queda "pendiente de aprobación" hasta que un operador lo revisa en Retorno de unidad; se puede corregir mientras no esté aprobado.
- Estado en signals (sin zone.js); fechas `MMM d yy`.
