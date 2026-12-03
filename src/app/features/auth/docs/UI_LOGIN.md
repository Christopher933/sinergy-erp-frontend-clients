# UI — Login

## 2026-12-02 — Correo sin mayúscula automática

El campo Correo usa `type="email"` de `app-input` (nuevo): teclado de correo, `autocapitalize="none"`, sin autocorrector ni revisión ortográfica y `autocomplete="username"`. En celular ya no pone la primera letra en mayúscula.

## 2026-12-02 — Login en celular sin brincos

Al tocar el campo de correo la página brincaba y el scroll se trababa.
- Alto con `100svh` (no cambia al abrir el teclado) en vez de `min-h-screen` (100vh).
- En celular el formulario va arriba (no centrado), sin `backdrop-filter` ni animación de entrada (trababan la animación del teclado en iOS) e inputs de 16px.
- Global (`main.ts`): se quitó el listener de `touchmove` no pasivo que bloqueaba el pellizco; obligaba a esperar a JS en cada desplazamiento. El pellizco sigue bloqueado con `gesturestart/gesturechange` (iOS) y `user-scalable=no`.
