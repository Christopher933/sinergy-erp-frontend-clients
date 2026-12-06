import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Pestaña "Cómo funciona": instrucciones del módulo de versiones de listas de precio. */
@Component({
  selector: 'app-price-list-guide',
  standalone: true,
  templateUrl: './price-list-guide.component.html',
  styleUrl: './price-list-guide.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceListGuideComponent {
  readonly steps = [
    {
      n: 1,
      icon: 'fi-rr-add-document',
      title: 'Crea la versión de la semana',
      text: 'Botón "Nueva versión". Le pones nombre (sale solo: "Semana 49 · 2026"), la vigencia y eliges qué listas vas a modificar. El borrador copia los precios que hoy están en uso y toma la foto de costos.',
      tip: 'Solo hay un borrador a la vez.',
    },
    {
      n: 2,
      icon: 'fi-rr-settings',
      title: 'Elige con el engrane qué listas ver y modificar',
      text: 'En la hoja, el engrane "Listas" tiene dos columnas: el ojo muestra u oculta la lista en la hoja, y el lápiz la deja modificar en este borrador. Las listas sin lápiz se ven con candado y pasan igual a la versión.',
      tip: 'Ver solo 2 o 3 listas hace la hoja más cómoda. Las ocultas no se pierden.',
    },
    {
      n: 3,
      icon: 'fi-rr-chart-line-up',
      title: 'Revisa los costos',
      text: 'Por producto ves el costo de la versión vigente, C1 (última compra), C2 (la anterior) y PC (promedio). La columna Δ marca cuánto subió o bajó el costo. Usa el filtro "Costo cambió" para revisar solo lo que se movió.',
      tip: '"Actualizar costos" vuelve a leer las compras recibidas y agrega productos nuevos.',
    },
    {
      n: 4,
      icon: 'fi-rr-calculator',
      title: 'Ajusta los precios',
      text: 'Al cambiar C1, C2 o PC se recalculan solas las listas con margen que estás modificando. También puedes escribir un precio a mano: queda marcado con un punto. "Aplicar márgenes" recalcula todo el borrador de un jalón.',
      tip: 'El precio vigente se ve tachado debajo cuando cambia, con flecha de subida o bajada.',
    },
    {
      n: 5,
      icon: 'fi-rr-rocket-lunch',
      title: 'Publica',
      text: 'Al publicar confirmas la vigencia. Los precios cambiados pasan a las listas que usan órdenes de venta y cotizaciones, y la versión anterior queda como "Reemplazada" (historial de solo lectura).',
      tip: 'Publicar no se puede deshacer, pero puedes crear otra versión cuando quieras.',
    },
    {
      n: 6,
      icon: 'fi-rr-paper-plane',
      title: 'Descarga y envía a tus clientes',
      text: 'En la pestaña "Envíos" cada lista tiene su tarjeta: descarga en PDF o Excel, o mándala por correo. Te propone los clientes que tienen esa lista asignada y puedes agregar otros o escribir un correo.',
      tip: 'Cada cliente recibe su propio correo. La bitácora guarda quién envió qué y cuándo.',
    },
  ];

  readonly columns = [
    { code: 'Vigente', text: 'PC con el que se armó la versión que hoy está en uso.' },
    { code: 'C1', text: 'Costo de la última orden de compra Recibida, en la unidad base.' },
    { code: 'C2', text: 'Costo de la compra anterior.' },
    { code: 'PC', text: 'Promedio de C1 y C2. Si lo escribes a mano queda fijo (ícono de candado) y "Actualizar costos" no lo toca.' },
    { code: 'Δ', text: 'Cambio del PC contra el costo vigente. Rojo sube, verde baja.' },
    { code: 'L1, L2…', text: 'Una columna por lista, con la unidad base y la siguiente. Abajo, tachado, el precio vigente si cambió.' },
  ];

  readonly statuses = [
    { tone: 'warn', label: 'Borrador', text: 'Se está preparando. Nada cambia en ventas.' },
    { tone: 'good', label: 'Vigente', text: 'Sus precios son los que se usan hoy. Solo hay una.' },
    { tone: 'bad', label: 'Vigencia vencida', text: 'Sigue en uso, pero ya pasó su fecha. Es el aviso para crear la siguiente.' },
    { tone: 'neutral', label: 'Reemplazada', text: 'Historial. Se puede consultar y descargar.' },
  ];
}
