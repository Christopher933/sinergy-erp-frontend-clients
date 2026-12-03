# UI — Modales de Logística

Diálogos de `components/`: agregar órdenes y transferencias al envío, ubicación de la sucursal, ayuda de carta porte, nuevo viaje (asistente + vista previa con mapa), detalle de viaje y dirección de entrega.

Estilos compartidos: `styles/_logistics-modal.scss` (`@include lgm.modal('<host>')`; `lgm.panel` solo para el panel). Referencia: modal "Crear cliente" (`features/customers/components/customer-edit-modal/`).

## 2026-12-02 — Nuevo viaje: paso de camión sin encimarse

- El paso 1 (razón social, sucursal, fecha, camión, chofer) es una rejilla de 6 columnas: razón social | sucursal, y fecha | camión | chofer (2 columnas en iPad <900px, 1 en celular).
- Cada campo tiene la misma cabecera de 22px (etiqueta + "Editar"/marca de carta porte), así la fecha ya no se desalinea ni se encima con el camión.
- La fecha nativa ocupa toda su celda (sin apariencia propia de Safari/iPad) y respeta 34px (40px y letra de 16px en celular). Comportamiento sin cambios.

## 2026-12-02 — Modales con el formato nuevo

- Todos con el formato de "Crear cliente": header de 56px (título + subtítulo opcional, X fantasma de 32px), cuerpo 16px 20px como único scroll, etiquetas arriba (13px/500), campos de 34px (40px y letra de 16px en <640px), 2 columnas (1 en celular), footer fijo con zona segura (Cancelar fantasma / primario con spinner al guardar), radio 14px y sombra suave. Pantalla completa en <640px.
- El panel se ubica con `.cdk-overlay-pane:has(<host>)`, así funciona aunque el diálogo se abra desde otro módulo (p. ej. detalle de viaje desde Inventario).
- Anchos: chicos 480px (ayuda de carta porte, dirección de entrega), normales 640px (agregar órdenes / transferencias), mapa 960px (ubicación de sucursal), anchos sin cambio (nuevo viaje 1280px, detalle 96vw). `maxWidth: '95vw'`, `maxHeight: '90vh'`.
- Nuevo viaje: pasos fijos bajo el header, filas de órdenes en dos renglones en celular, fecha de la vista previa como `Aug 3 26`. Detalle de viaje: solo cambia el panel (el contenido es `app-shipping-view`).
- Estado que lee la plantilla pasado a signals (selección, página, nombre de sucursal, mapa activo). Llamadas a la API, validaciones y resultados sin cambios.
