# UI — Notificaciones (avisos / toasts)

Sistema único de avisos transitorios de la app.

- Servicio: `core/services/toast.service.ts` (`ToastService`).
- Host: `core/components/toast-host/` (`<app-toast-host>`), montado una sola vez en `app.html`.
- Modelo: `core/models/toast.model.ts`.

## Uso

```ts
private readonly toast = inject(ToastService);

this.toast.success('Cliente guardado');
this.toast.error(resolveHttpErrorMessage(err, 'No se pudo guardar'), { title: 'Error' });
this.toast.notify({ message: 'Venta cancelada', type: 'warning', duration: 0, action: { label: 'Deshacer', handler: () => this.undo() } });
```

- Tipos: `success`, `error`, `warning`, `info`, `highlight`.
- Duración por defecto: success/info/highlight 3.5 s, warning 5 s, error 6 s. `duration: 0` = no se cierra solo. Se pausa con el mouse encima o con foco.
- Máximo 3 visibles; el más nuevo abajo. Avisos idénticos repetidos no se apilan.
- Sin `title`, el mensaje es el texto principal.
- `InterceptorService.openSnackbar({ type, title, message })` sigue funcionando y delega en `ToastService` (las posiciones que reciba se ignoran).
- No usar `MatSnackBar`, `alert()` ni componentes de aviso propios.

## 2026-12-02 — Notificaciones centralizadas abajo al centro

- Qué cambió: todos los avisos salen abajo al centro (antes arriba a la derecha con el estilo viejo de `MatSnackBar`). Tarjeta blanca, borde fino, ícono de color por tipo, botón cerrar y botón de acción opcional; en celular ocupa el ancho menos 16 px por lado y respeta la zona segura.
- `ToastService` ya no usa `MatSnackBar`: guarda los avisos en un signal y los pinta `<app-toast-host>`. La pila usa `popover="manual"` (top layer), así queda encima de los modales.
- Se migraron 141 llamadas directas a `MatSnackBar.openFromComponent(CustomSnackbarComponent)` en 36 archivos y 34 `alert()` (órdenes de compra, órdenes de venta, detalle de producto). Se borró `CustomSnackbarComponent` y los estilos globales de snackbar (`styles.scss`, detalle de producto).
- Errores HTTP 5xx: si el backend manda un mensaje presentable se muestra; solo sin mensaje (o con texto técnico: stack trace, SQL, URLs, "tenant") sale el genérico "El servidor tuvo un problema…".
- Por qué: un solo lugar y un solo estilo para todos los avisos.
