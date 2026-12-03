import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import {
  CircleAlert,
  CircleCheck,
  CircleX,
  Info,
  LucideAngularModule,
  LucideIconData,
  Sparkles,
  X,
} from 'lucide-angular';
import { ToastService } from '../../services/toast.service';
import { ToastItem, ToastType } from '../../models/toast.model';

type PopoverElement = HTMLElement & { showPopover?: () => void; hidePopover?: () => void };

/**
 * Host único de avisos. Se monta una vez en `app.html`.
 * Pila anclada abajo al centro; usa `popover="manual"` (top layer) para quedar
 * encima de diálogos CDK, que en CDK 21 también viven en el top layer.
 */
@Component({
  selector: 'app-toast-host',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './toast-host.component.html',
  styleUrl: './toast-host.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastHostComponent {
  protected readonly toast = inject(ToastService);
  protected readonly X = X;

  private readonly stack = viewChild.required<ElementRef<PopoverElement>>('stack');
  private readonly destroyRef = inject(DestroyRef);

  /** Soporte de Popover API (si no hay, queda como fixed con z-index alto). */
  protected readonly supportsPopover =
    typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

  private readonly icons: Record<ToastType, LucideIconData> = {
    success: CircleCheck,
    error: CircleX,
    warning: CircleAlert,
    info: Info,
    highlight: Sparkles,
  };

  // Temporizadores de auto-cierre (pausables al pasar el mouse).
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly remaining = new Map<number, number>();
  private readonly startedAt = new Map<number, number>();
  private paused = false;
  private lastTopId = 0;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const items = this.toast.items();
      this.syncTimers(items);
      this.syncPopover(items);
    });

    this.destroyRef.onDestroy(() => {
      this.timers.forEach((t) => clearTimeout(t));
      this.timers.clear();
      if (this.hideTimer) clearTimeout(this.hideTimer);
    });
  }

  protected iconFor(type: ToastType): LucideIconData {
    return this.icons[type] ?? Info;
  }

  protected close(item: ToastItem): void {
    this.toast.dismiss(item.id);
  }

  protected runAction(item: ToastItem): void {
    try {
      item.action?.handler();
    } finally {
      this.toast.dismiss(item.id);
    }
  }

  protected pause(): void {
    if (this.paused) return;
    this.paused = true;
    const now = Date.now();
    this.timers.forEach((timer, id) => {
      clearTimeout(timer);
      const left = (this.remaining.get(id) ?? 0) - (now - (this.startedAt.get(id) ?? now));
      this.remaining.set(id, Math.max(left, 800));
    });
    this.timers.clear();
  }

  protected resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.remaining.forEach((ms, id) => this.schedule(id, ms));
  }

  private syncTimers(items: ToastItem[]): void {
    const ids = new Set(items.map((i) => i.id));
    // Limpia timers de avisos que ya salieron.
    for (const id of [...this.remaining.keys()]) {
      if (!ids.has(id)) {
        const t = this.timers.get(id);
        if (t) clearTimeout(t);
        this.timers.delete(id);
        this.remaining.delete(id);
        this.startedAt.delete(id);
      }
    }
    for (const item of items) {
      if (this.remaining.has(item.id) || item.duration <= 0) continue;
      this.remaining.set(item.id, item.duration);
      if (!this.paused) this.schedule(item.id, item.duration);
    }
  }

  private schedule(id: number, ms: number): void {
    this.startedAt.set(id, Date.now());
    this.remaining.set(id, ms);
    this.timers.set(
      id,
      setTimeout(() => this.toast.dismiss(id), ms),
    );
  }

  /** Mantiene la pila en el top layer y la sube encima de lo último abierto. */
  private syncPopover(items: ToastItem[]): void {
    if (!this.supportsPopover) return;
    const el = this.stack().nativeElement;
    if (items.length) {
      if (this.hideTimer) {
        clearTimeout(this.hideTimer);
        this.hideTimer = null;
      }
      const topId = items[items.length - 1].id;
      const isOpen = el.matches(':popover-open');
      if (!isOpen || topId !== this.lastTopId) {
        try {
          if (isOpen) el.hidePopover?.();
          el.showPopover?.();
        } catch {
          // Sin top layer: queda como fixed.
        }
      }
      this.lastTopId = topId;
    } else if (!this.hideTimer) {
      // Deja terminar la animación de salida antes de cerrar el popover.
      this.hideTimer = setTimeout(() => {
        this.hideTimer = null;
        if (!this.toast.items().length && el.matches(':popover-open')) {
          try {
            el.hidePopover?.();
          } catch {
            // noop
          }
        }
      }, 250);
    }
  }
}
