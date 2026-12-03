export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'highlight';

export interface ToastData {
  message: string;
  title?: string;
  type: ToastType;
}

/** Botón opcional dentro del aviso (p. ej. "Deshacer", "Ver"). */
export interface ToastAction {
  label: string;
  handler: () => void;
}

export interface ToastOptions {
  title?: string;
  /** Milisegundos visibles. 0 = no se cierra solo. */
  duration?: number;
  action?: ToastAction;
}

/** Entrada única del sistema de avisos: `ToastService.notify(...)`. */
export interface ToastRequest extends ToastOptions {
  message: string;
  /** Tipos desconocidos se muestran como 'info'. */
  type?: ToastType | (string & {});
}

/** Aviso en pantalla (estado interno del host). */
export interface ToastItem {
  id: number;
  type: ToastType;
  title: string;
  message: string;
  duration: number;
  action?: ToastAction;
}
