import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { OrderCloneKind, orderCloneSubtitle } from '../../utils/order-clone.util';

/**
 * COM-01 — Franja del modal de alta cuando se clona un documento.
 * Dice de qué documento sale la copia y muestra en chips lo que ya cambió contra el original.
 */
@Component({
  selector: 'app-clone-banner',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="clone-banner" role="status" aria-live="polite">
      <span class="clone-banner__icon" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="9" width="13" height="13" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      </span>
      <div class="clone-banner__text">
        <strong>{{ subtitle() }}</strong>
        <span>Todo es editable. No se guarda nada hasta que confirmes.</span>
      </div>
      <div class="clone-banner__changes">
        @if (changes().length) {
          <span class="clone-banner__label">Cambios</span>
          @for (change of changes(); track change) {
            <span class="clone-banner__chip">{{ change }}</span>
          }
        } @else {
          <span class="clone-banner__chip clone-banner__chip--same">Copia exacta</span>
        }
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; }
    .clone-banner {
      display: flex; align-items: center; flex-wrap: wrap; gap: 0.5rem 0.75rem;
      padding: 0.5rem 0.75rem; border: 1px solid #c7d2fe; border-radius: 10px;
      background: linear-gradient(90deg, #eef2ff 0%, #f5f3ff 100%);
    }
    .clone-banner__icon {
      display: inline-flex; align-items: center; justify-content: center; flex: none;
      width: 28px; height: 28px; border-radius: 8px; background: #4f46e5; color: #fff;
    }
    .clone-banner__text { display: flex; flex-direction: column; min-width: 0; flex: 1 1 14rem; line-height: 1.25; }
    .clone-banner__text strong { font-size: 0.82rem; color: #312e81; }
    .clone-banner__text span { font-size: 0.74rem; color: #6366f1; }
    .clone-banner__changes { display: flex; align-items: center; flex-wrap: wrap; gap: 0.3rem; }
    .clone-banner__label {
      font-size: 0.68rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b;
    }
    .clone-banner__chip {
      display: inline-flex; align-items: center; height: 22px; padding: 0 0.5rem; border-radius: 999px;
      background: #fff; border: 1px solid #a5b4fc; color: #3730a3; font-size: 0.72rem; font-weight: 600;
      white-space: nowrap;
    }
    .clone-banner__chip--same { border-color: #cbd5e1; color: #64748b; font-weight: 500; }
    @media (max-width: 767.98px) {
      .clone-banner { padding: 0.5rem 0.6rem; }
      .clone-banner__changes { width: 100%; }
    }
  `],
})
export class CloneBannerComponent {
  readonly kind = input.required<OrderCloneKind>();
  readonly folio = input<string | null>(null);
  readonly changes = input<string[]>([]);

  readonly subtitle = computed(() => orderCloneSubtitle(this.kind(), this.folio()));
}
