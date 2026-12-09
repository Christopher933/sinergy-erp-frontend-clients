import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { environment } from '../../../../environments/environment';

export interface SatProductKey {
  code: string;
  description: string;
  similar_words?: string | null;
}

type CheckState = 'idle' | 'checking' | 'valid' | 'invalid' | 'generic';

/**
 * Clave de producto/servicio del SAT (c_ClaveProdServ) con buscador del catálogo oficial.
 * Se puede escribir la clave o una palabra ("aguacate") y elegir de la lista; al salir del campo
 * se valida contra el catálogo. El backend también la valida al guardar.
 */
@Component({
  selector: 'app-sat-key-input',
  standalone: true,
  templateUrl: './sat-key-input.component.html',
  styleUrl: './sat-key-input.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SatKeyInputComponent {
  private readonly http = inject(HttpClient);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly api = `${environment.api}/tenant/catalogs/sat-product-keys`;

  readonly inputId = input('sat-key');
  readonly placeholder = input('Clave o palabra, ej. aguacate');
  readonly value = input<string | null | undefined>('');
  readonly valueChange = output<string>();

  readonly text = signal('');
  readonly results = signal<SatProductKey[]>([]);
  readonly open = signal(false);
  readonly searching = signal(false);
  readonly active = signal(-1);
  readonly state = signal<CheckState>('idle');
  readonly description = signal('');
  readonly focused = signal(false);

  /** Fuera de foco y válida se lee "clave: descripción"; al enfocar queda solo la clave para editar. */
  readonly displayText = computed(() => {
    const code = this.text();
    if (this.focused() || this.state() !== 'valid' || !this.description()) return code;
    return `${code}: ${this.description()}`;
  });

  readonly hint = computed(() => {
    switch (this.state()) {
      case 'generic':
        return '01010101 es la clave genérica "No existe en el catálogo". Mejor busca la clave del producto.';
      case 'invalid':
        return 'Esta clave no existe en el catálogo del SAT.';
      default:
        return '';
    }
  });

  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastSynced: string | null = null;
  private seq = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearTimer());
  }

  /** Sincroniza el texto cuando el padre cambia el valor (abrir otro producto). */
  ngDoCheck(): void {
    const incoming = (this.value() ?? '').trim();
    if (incoming !== this.lastSynced) {
      this.lastSynced = incoming;
      if (incoming !== this.text().trim()) {
        this.text.set(incoming);
        this.validate(incoming);
      }
    }
  }

  @HostListener('document:mousedown', ['$event'])
  onDocument(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  onInput(raw: string): void {
    this.text.set(raw);
    const term = raw.trim();
    // Si escriben una clave de 8 dígitos se guarda tal cual; si es texto, se espera a que elijan.
    if (/^\d{8}$/.test(term)) this.emit(term);
    else if (!term) this.emit('');
    this.state.set('idle');
    this.clearTimer();
    if (term.length < 2) {
      this.results.set([]);
      this.open.set(false);
      return;
    }
    this.timer = setTimeout(() => this.search(term), 250);
  }

  onKeydown(event: KeyboardEvent): void {
    const items = this.results();
    if (!this.open() || !items.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.active.update((index) => Math.min(items.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.update((index) => Math.max(0, index - 1));
    } else if (event.key === 'Enter' && this.active() >= 0) {
      event.preventDefault();
      this.pick(items[this.active()]);
    } else if (event.key === 'Escape') {
      this.open.set(false);
    }
  }

  onFocus(): void {
    this.focused.set(true);
    if (this.results().length) this.open.set(true);
  }

  onBlur(): void {
    this.focused.set(false);
    // Deja terminar el clic en la lista antes de validar.
    setTimeout(() => {
      if (this.open()) return;
      const term = this.text().trim();
      if (term && !/^\d{8}$/.test(term) && !this.results().length) this.state.set('invalid');
      else this.validate(term);
    }, 150);
  }

  pick(item: SatProductKey): void {
    this.text.set(item.code);
    this.open.set(false);
    this.results.set([]);
    this.emit(item.code);
    this.description.set(item.description);
    this.state.set(item.code === '01010101' ? 'generic' : 'valid');
  }

  private search(term: string): void {
    const seq = ++this.seq;
    this.searching.set(true);
    this.http.get<SatProductKey[]>(this.api, { params: { q: term } }).subscribe({
      next: (items) => {
        if (seq !== this.seq) return;
        this.searching.set(false);
        this.results.set(items ?? []);
        this.active.set(items?.length ? 0 : -1);
        this.open.set(true);
      },
      error: () => {
        if (seq !== this.seq) return;
        this.searching.set(false);
        this.results.set([]);
      },
    });
  }

  private validate(code: string): void {
    if (!code) return this.state.set('idle');
    if (!/^\d{8}$/.test(code)) return this.state.set('invalid');
    if (code === '01010101') return this.state.set('generic');
    this.state.set('checking');
    this.http.get<SatProductKey>(`${this.api}/${code}`).subscribe({
      next: (item) => {
        if (this.text().trim() !== code) return;
        this.description.set(item.description);
        this.state.set('valid');
      },
      error: () => {
        if (this.text().trim() !== code) return;
        this.state.set('invalid');
      },
    });
  }

  private emit(code: string): void {
    this.lastSynced = code;
    this.valueChange.emit(code);
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
