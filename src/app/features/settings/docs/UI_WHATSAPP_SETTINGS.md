# UI — WhatsApp (`/settings/whatsapp` y `/settings/whatsapp/guide`)

Archivos: `pages/whatsapp-settings/`, `pages/whatsapp-integration-guide/` (contenido generado en `whatsapp-integration-guide.content.ts`, no editar a mano), estilos comunes `styles/_settings-page.scss`. Permisos: `config/whatsapp-permissions.config.ts`.

## 2026-12-02 — Modernización

- Vista con la estructura base: `app-page-header` "WhatsApp" con regreso a Configuración antes del título y botón `lp-btn` "Guía de integración".
- Tarjeta de conexión plana: estado `lp-status` (Conectado good · Esperando QR / Iniciando warn · Desconectado / Falló bad · Sin conectar neutral), número, nombre, conectado desde y última actividad (`MMM d yy`), avisos como callouts y acciones existentes en el pie (Reiniciar, Desvincular teléfono, Generar nuevo QR, Eliminar conexión).
- QR en su propio panel, grande y centrado, con 3 pasos numerados; vinculación por número debajo. Sondeo cada 3 s y corte tras 5 errores sin cambios.
- Conectado: mensaje de prueba (Teléfono/Grupo, campos de 34px, 16px en celular) y grupos lado a lado (apilados < 1024px); últimos mensajes en tabla densa ≥ 1280px y `.lp-card` abajo.
- Estado de la plantilla en signals/computed (testPhone, testText, pairingPhone, state…); se quitó `FormsModule`/`ngModel` y `app-button`.
- Guía: documento legible de máx. 820px, selector de guía, secciones numeradas con anterior/siguiente, pasos numerados, código con barra y copiar, notas como callout. Sin cambios en el contenido.
- Por qué: unificar Configuración con el estándar de vistas.
