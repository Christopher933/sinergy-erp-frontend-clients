import {
  Component,
  ElementRef,
  afterNextRender,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { LucideAngularModule, LoaderCircle, UserRound } from 'lucide-angular';

/** Valida un código de vendedor/caja: entero positivo. Devuelve el número o null. */
export function parsePosPersonCode(raw: string | number | null | undefined): number | null {
  const text = String(raw ?? '').trim();
  if (!/^\d+$/.test(text)) {
    return null;
  }
  const value = Number(text);
  return Number.isSafeInteger(value) && value >= 1 ? value : null;
}

/**
 * Tarjeta inline para ingresar el código del vendedor POS.
 * Solo captura y valida el formato; la página llama al API
 * y devuelve `loading` / `error`.
 */
@Component({
  selector: 'app-pos-seller-code-panel',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './seller-code-panel.component.html',
  styleUrl: './seller-code-panel.component.scss',
})
export class PosSellerCodePanelComponent {
  readonly UserRound = UserRound;
  readonly LoaderCircle = LoaderCircle;

  readonly title = input('Ingresa tu código de vendedor');
  readonly subtitle = input('Con tu código se carga el catálogo y las ventas quedan a tu nombre.');
  readonly submitLabel = input('Entrar');
  readonly loading = input(false);
  /** Error del API (código no válido, sin turno, etc.). */
  readonly error = input<string | null>(null);
  /** Muestra "Cancelar" (p. ej. al cambiar de vendedor). */
  readonly cancellable = input(false);

  readonly submitted = output<number>();
  readonly cancelled = output<void>();

  readonly code = signal('');
  readonly localError = signal<string | null>(null);

  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('codeInput');

  constructor() {
    afterNextRender(() => this.focus());
  }

  focus(): void {
    const el = this.inputRef()?.nativeElement;
    if (!el || el.disabled) {
      return;
    }
    el.focus({ preventScroll: true });
    el.select();
  }

  onInput(event: Event): void {
    const el = event.target as HTMLInputElement;
    const digits = el.value.replace(/\D+/g, '');
    if (digits !== el.value) {
      el.value = digits;
    }
    this.code.set(digits);
    this.localError.set(null);
  }

  submit(): void {
    if (this.loading()) {
      return;
    }
    const value = parsePosPersonCode(this.code());
    if (value == null) {
      this.localError.set('Ingresa un código numérico válido');
      this.focus();
      return;
    }
    this.localError.set(null);
    this.submitted.emit(value);
  }

  cancel(): void {
    this.cancelled.emit();
  }
}
