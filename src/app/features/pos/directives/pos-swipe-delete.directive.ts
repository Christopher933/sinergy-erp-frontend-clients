import { Directive, ElementRef, NgZone, OnDestroy, inject, output } from '@angular/core';

/**
 * Deslizar a la izquierda para quitar una línea del carrito (pantallas táctiles).
 * Solo reacciona a dedo/lápiz; el scroll vertical sigue funcionando (touch-action: pan-y).
 * Pasado el umbral, la línea sale de la pantalla y emite `swipeDelete`; si no, regresa.
 */
@Directive({
  selector: '[posSwipeDelete]',
  standalone: true,
  host: { class: 'pos-swipeable' },
})
export class PosSwipeDeleteDirective implements OnDestroy {
  readonly swipeDelete = output<void>();

  private readonly host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private readonly zone = inject(NgZone);
  private startX = 0;
  private startY = 0;
  private dx = 0;
  private tracking = false;
  private swiping = false;
  private pointerId: number | null = null;

  private readonly onDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || this.pointerId !== null) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, select, textarea')) return;
    this.pointerId = event.pointerId;
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.dx = 0;
    this.tracking = true;
    this.swiping = false;
  };

  private readonly onMove = (event: PointerEvent) => {
    if (!this.tracking || event.pointerId !== this.pointerId) return;
    const dx = event.clientX - this.startX;
    const dy = event.clientY - this.startY;
    if (!this.swiping) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        this.reset();
        return;
      }
      if (dx > -12) return;
      this.swiping = true;
      this.host.classList.add('pos-swipeable--moving');
    }
    this.dx = Math.min(0, dx);
    this.paint();
  };

  private readonly onUp = (event: PointerEvent) => {
    if (event.pointerId !== this.pointerId) return;
    const width = this.host.offsetWidth || 1;
    const passed = this.swiping && (this.dx < -Math.min(120, width * 0.35));
    if (passed) {
      this.host.classList.remove('pos-swipeable--moving');
      this.host.style.transform = `translateX(-${width}px)`;
      this.host.style.opacity = '0';
      setTimeout(() => {
        this.clearStyles();
        this.zone.run(() => this.swipeDelete.emit());
      }, 160);
      this.pointerId = null;
      this.tracking = false;
      this.swiping = false;
      return;
    }
    this.reset();
  };

  constructor() {
    this.host.addEventListener('pointerdown', this.onDown);
    this.host.addEventListener('pointermove', this.onMove);
    this.host.addEventListener('pointerup', this.onUp);
    this.host.addEventListener('pointercancel', this.onUp);
  }

  ngOnDestroy(): void {
    this.host.removeEventListener('pointerdown', this.onDown);
    this.host.removeEventListener('pointermove', this.onMove);
    this.host.removeEventListener('pointerup', this.onUp);
    this.host.removeEventListener('pointercancel', this.onUp);
  }

  private paint(): void {
    const width = this.host.offsetWidth || 1;
    this.host.style.transform = `translateX(${this.dx}px)`;
    this.host.style.opacity = String(Math.max(0.35, 1 + this.dx / width));
    this.host.classList.toggle('pos-swipeable--armed', this.dx < -Math.min(120, width * 0.35));
  }

  private reset(): void {
    this.host.classList.remove('pos-swipeable--moving', 'pos-swipeable--armed');
    this.clearStyles();
    this.pointerId = null;
    this.tracking = false;
    this.swiping = false;
    this.dx = 0;
  }

  private clearStyles(): void {
    this.host.style.transform = '';
    this.host.style.opacity = '';
    this.host.classList.remove('pos-swipeable--armed');
  }
}
