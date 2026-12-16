# UI — Configuración › Inteligencia artificial

Página `pages/ai-settings/` (`app-ai-settings`, ruta `/settings/ai`, permiso `settings:ViewMenu`). Servicio `core/services/ai.service.ts`. Backend: `src/api/ai/docs/API_AI.md`.

## 2026-12-15 — Proveedor y llave de IA por organización

- Elegir proveedor (por ahora Claude de Anthropic), modelo y API key; switch IA activa/apagada; **Probar conexión** y **Quitar** (con confirmación). La llave se guarda cifrada y la pantalla solo muestra los últimos 4.
- Tarjeta "Qué hace la IA" con las funciones que la usan (hoy: leer licencia del chofer en Logística).
- Por qué: cada empresa usa y paga su propia IA; las funciones con IA se suman sobre esta configuración.
