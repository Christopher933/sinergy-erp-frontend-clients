# UI — Contabilidad

Menú Finanzas → Contabilidad (`/general-ledger`). Una razón social a la vez, elegida en el encabezado. Estándar de vistas: `src/app/core/docs/UI_LIST_PAGE_STANDARD.md`. API: `src/api/general-ledger/docs/API_GENERAL_LEDGER.md` del backend.

## 2026-12-29 — Facturas recibidas, guía visual y textos sin siglas

- **Facturas recibidas** (`pages/received`): lo que los proveedores facturaron, traído del SAT. Se eligen las que faltan y «Registrar» abre `expenses-dialog` ya lleno. Se pueden descartar y descargar. Subir el XML a mano sigue disponible.
- **Conexión con el SAT** (`components/sat-connection-dialog`): e.firma de la empresa, desde qué día y si deja borradores. Solo con permiso Configurar.
- **Cierre del mes**: instrucciones arriba (se pueden ocultar) y cada aviso dice qué significa y qué hacer.
- **Pólizas para el SAT** (`components/sat-entries-dialog`): XML con el número de la solicitud. Solo cuando el SAT las pide.
- **Cómo funciona** (`pages/guide`): guía de 11 láminas en lenguaje sencillo (sin dar por sabido ningún término contable); se avanza con botones o flechas.
- Los textos usan el nombre completo: «Declaración Informativa de Operaciones con Terceros», «impuesto sobre la renta», «complemento de pago». Se quedan IVA, SAT, RFC y XML.

## 2026-12-29 — Cierre del mes y gastos por XML

- **Cierre del mes** (`pages/closing`): qué falta antes de declarar, qué se presenta y cuándo vence, cómo salen el IVA y el ISR, y los proveedores de la DIOT. Descarga el catálogo, la balanza y la DIOT. «Ya la presenté» guarda fecha y folio del acuse; no envía nada al SAT.
- «Datos del año» guarda lo que da el contador: coeficiente de utilidad, pérdidas e IVA a favor.
- **Subir gastos** (`components/expenses-dialog`), en Pólizas: se arrastran los XML, se elige cuenta y fecha de pago, y queda un borrador por factura.
- En una póliza capturada a mano, «Repetir cada mes» deja una copia en borrador cada mes.
- Configuración → General → «Pólizas automáticas»: cada noche deja listos los borradores.

## 2026-12-23 — Balance general, balanza, IVA y auxiliar

- **Balance general** (`pages/balance-sheet`): activo a la izquierda, pasivo y capital a la derecha, al cierre del mes. La utilidad del año ya entra en el capital.
- **Balanza** (`pages/trial-balance`): saldo inicial, cargos, abonos y saldo final. Del mes o desde enero. Avisa si no cuadra.
- **IVA** (`pages/vat`): cobrado menos pagado por mes, a cargo o a favor.
- Un clic en cualquier cuenta abre su auxiliar (`account-movements-dialog`), que ahora muestra saldo inicial, final y de cada movimiento.
- `report-period` comparte el mes e «Incluir borradores» entre las pestañas. «Catálogo de cuentas» pasa a llamarse «Cuentas» en la pestaña.

## 2026-12-23 — Pantalla inicial en lenguaje claro

- Preguntas y opciones sin términos contables, con lo recomendado ya elegido. El costo se recomienda según el régimen (`recommendedCost`): «Cuando la vendes» en Régimen General; «Cuando la compras» en 612, 621 y 626.
- El modal de la «i» explica con un ejemplo de números, qué cambia en las deducciones según el régimen y si se puede cambiar después.
- Configuración → General usa los mismos nombres.

## 2026-12-23 — Ayuda en la pantalla inicial

- Cada pregunta de Inicio tiene una «i» que abre `ledger-help-dialog`: qué define, las dos opciones, cuándo conviene cada una y si se puede cambiar después. El costo trae un ejemplo con números.
- Los textos están en `config/start-help.config.ts`.

## 2026-12-23 — Primera versión

### Vistas
- **Inicio** (`ledger-start`): solo la primera vez. Tres decisiones (costo, clientes y proveedores, numeración) y se crea el catálogo.
- **Pólizas** (`pages/entries`): un mes a la vez. Las cartas filtran por tipo o borradores; «Sin póliza» abre lo que falta por contabilizar.
  - Generar pólizas: por regla, cuántos documentos hay y cuántas pólizas saldrían. «Necesitan atención» lista lo que no se puede contabilizar bien, por ejemplo ventas sin costo.
  - Detalle: movimientos, documentos con su CFDI, imprimir, Excel, editar, contabilizar, cancelar con motivo.
  - Editor: solo borradores. Se puede guardar sin cuadrar, pero no contabilizar.
- **Estado de resultados** (`pages/income-statement`): meses con datos, total y porcentaje de ventas. Un clic en el importe de una cuenta abre sus movimientos, y de ahí la póliza. En celular y tablet se ve un periodo a la vez. Avisa si un mes tiene ventas sin costo.
- **Catálogo de cuentas** (`pages/accounts`): árbol; las subcuentas de clientes y proveedores empiezan cerradas.
- **Configuración** (`pages/ledger-settings`): reglas de pólizas, cuenta de cada concepto y opciones generales. Se guarda todo junto.

### Estructura
- `LedgerContextService` lo provee `ledger-page`: razón social, mes, reglas y catálogo que comparten las pestañas.
- Estilos comunes en `styles/_ledger.scss`; los modales usan `accounting/styles/acc-modal`.
- Botones según permisos: `Create` genera y edita, `Post` contabiliza, cancela y cierra el mes, `Configure` cambia reglas y cuentas.
