import { Injectable, computed, signal } from '@angular/core';

/**
 * Puente entre la barra móvil del layout y el carrito del POS (tomar pedido).
 * - `available`: la pantalla de POS está montada (muestra el botón del carrito en la barra).
 * - `open`: el carrito lateral (drawer) está abierto en móvil.
 * - `count`: renglones en el carrito, para el número del botón.
 */
@Injectable({ providedIn: 'root' })
export class PosCartDrawerService {
  private readonly availableState = signal(false);
  private readonly openState = signal(false);
  private readonly countState = signal(0);

  readonly available = this.availableState.asReadonly();
  readonly open = this.openState.asReadonly();
  readonly count = this.countState.asReadonly();
  readonly countLabel = computed(() => {
    const count = this.countState();
    return count > 99 ? '99+' : String(count);
  });

  setAvailable(available: boolean): void {
    this.availableState.set(available);
    if (!available) {
      this.openState.set(false);
      this.countState.set(0);
    }
  }

  setCount(count: number): void {
    this.countState.set(Math.max(0, Math.floor(count || 0)));
  }

  show(): void {
    if (this.availableState()) {
      this.openState.set(true);
    }
  }

  close(): void {
    this.openState.set(false);
  }

  toggle(): void {
    if (this.openState()) {
      this.close();
    } else {
      this.show();
    }
  }
}
