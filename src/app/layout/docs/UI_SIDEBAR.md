# UI — Menú lateral

## 2026-12-02 — Alto del menú en iPad

El menú medía el alto de la pantalla (`h-screen`); con el espacio para la barra de estado del iPad se salía por abajo y tapaba el usuario y "Salir". En escritorio/tablet ahora mide el alto de su contenedor (`height: 100%`).

## 2026-12-02 — Menú en tabletas (sin hover)

En pantallas táctiles de 1024px o más (iPad, tablets Android) el riel muestra una pestaña redonda con flecha sobre la línea bajo el logo: abre el menú encima del contenido; con el menú abierto aparece el pin para fijarlo. Tocar fuera o navegar lo cierra. En táctil se desactiva el "hover" emulado (al tocar un ícono se abría el menú). Detección: `(hover: none), (pointer: coarse)`.

## 2026-12-02 — Logo de tamaño fijo y menú móvil compacto

- El logo abierto medía 136×92px y el bloque crecía al abrir el menú; ahora 52px de alto y el bloque mide 81px abierto y cerrado (el menú no salta).
- Celular: logo de 40px a la izquierda y botón de cerrar a la derecha en una fila de 60px (antes ~150px empujaba el menú); íconos de 18px y opciones de 44px.
- Barra superior móvil: logo de 34px y botón de menú de 36px.

## 2026-12-01 — Riel con hover y fijar

- En escritorio inicia en iconos; con hover se abre flotando sobre el contenido (140ms para abrir, 450ms de gracia al salir).
- El botón de fijar (pin) solo aparece con el panel abierto; la preferencia se guarda en `localStorage` (`pollux.sidebar.pinned`).
