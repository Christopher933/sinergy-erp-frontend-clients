import { Injectable, signal } from '@angular/core';
import { ToastItem, ToastOptions, ToastRequest, ToastType } from '../models/toast.model';

/**
 * Sistema único de avisos (toasts) de la app.
 * Todo aviso transitorio (éxito, error, HTTP, validaciones) pasa por aquí y lo
 * pinta `<app-toast-host>` (montado una sola vez en `app.html`) abajo al centro.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  /** Máximo de avisos visibles a la vez; el más viejo sale primero. */
  static readonly MAX_VISIBLE = 3;

  private readonly defaultDuration: Record<ToastType, number> = {
    success: 3500,
    info: 3500,
    highlight: 3500,
    warning: 5000,
    error: 6000,
  };

  private readonly itemsState = signal<ToastItem[]>([]);
  /** Avisos visibles, el más reciente al final (abajo). */
  readonly items = this.itemsState.asReadonly();

  private nextId = 1;

  /** API principal. Devuelve el id del aviso (sirve para `dismiss`). */
  notify(request: ToastRequest): number | null {
    const message = typeof request?.message === 'string' ? request.message.trim() : '';
    const title = request?.title?.trim() ?? '';
    if (!message) return null;

    const type = this.normalizeType(request.type);
    const item: ToastItem = {
      id: this.nextId++,
      type,
      // Sin título explícito, el mensaje se muestra como texto principal.
      title: title || message,
      message: title ? message : '',
      duration: request.duration ?? this.defaultDuration[type],
      action: request.action,
    };

    this.itemsState.update((list) => {
      // Evita apilar el mismo aviso repetido (doble clic, reintentos).
      const deduped = list.filter(
        (t) => !(t.type === item.type && t.title === item.title && t.message === item.message),
      );
      return [...deduped, item].slice(-ToastService.MAX_VISIBLE);
    });
    return item.id;
  }

  show(message: string, type: ToastType = 'info', options?: ToastOptions): number | null {
    return this.notify({ ...options, message, type });
  }

  success(message: string, options?: ToastOptions): number | null {
    return this.show(message, 'success', options);
  }

  error(message: string, options?: ToastOptions): number | null {
    return this.show(message, 'error', options);
  }

  warning(message: string, options?: ToastOptions): number | null {
    return this.show(message, 'warning', options);
  }

  info(message: string, options?: ToastOptions): number | null {
    return this.show(message, 'info', options);
  }

  highlight(message: string, options?: ToastOptions): number | null {
    return this.show(message, 'highlight', options);
  }

  dismiss(id: number): void {
    this.itemsState.update((list) => list.filter((t) => t.id !== id));
  }

  clear(): void {
    this.itemsState.set([]);
  }

  private normalizeType(type: unknown): ToastType {
    return type === 'success' || type === 'error' || type === 'warning' || type === 'highlight'
      ? type
      : 'info';
  }
}
