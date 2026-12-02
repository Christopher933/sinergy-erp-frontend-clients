# UI — Envío de correo (`/settings/mailer-configurations`)

Archivos: `pages/mailer-configurations-list/`, `components/mailer-configuration-modal/`, estilos comunes `styles/_settings-page.scss` y `styles/_settings-modal.scss`.

## 2026-12-02 — Modernización

- Vista con la estructura base: `app-page-header` (regreso a Configuración antes del título, "Nueva configuración"), stats con lo ya cargado (configuraciones, en uso, remitente), tabla densa ≥1280px (nombre, remitente, proveedor, estado `lp-status`, creado `MMM d yy`, acciones de ícono) y `.lp-card` abajo. Vacío con explicación y botón de crear.
- Modal estándar: radio 14px, header 56px, campos de 34px con etiqueta arriba en 2 columnas (1 en celular, 16px), API key oculto con botón mostrar/ocultar, footer fijo Cancelar/Guardar, pantalla completa < 640px. Estado del modal en signals (sin zone.js).
- Fecha "Creado": el API responde `createdAt`; se normaliza a `created_at` (antes salía vacía).
- Sin "Enviar prueba": el backend no tiene endpoint de prueba para la configuración; queda pendiente.
- Por qué: unificar Configuración con el estándar de vistas y modales.
