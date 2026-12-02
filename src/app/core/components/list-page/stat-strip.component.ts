import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

export interface StatStripItem {
  /** Valor que se emite al hacer clic (p. ej. el filtro). `null` = "todos". */
  key: string | null;
  label: string;
  count?: number | string | null;
  /** Línea principal opcional (montos). */
  amount?: string | null;
  /** Nota corta en gris. */
  meta?: string | null;
  /** Texto completo al pasar el mouse (detalle que no cabe). */
  hint?: string | null;
  tone?: 'default' | 'late' | 'good';
  /** Si es false, la celda solo informa (no filtra). */
  clickable?: boolean;
}

/**
 * Tira de números de una vista. Cada celda: etiqueta + conteo, monto opcional y una nota.
 *
 * <app-stat-strip [items]="stats" [activeKey]="activeFilter" [loading]="statsLoading"
 *                 (select)="applyFilter($event)"></app-stat-strip>
 *
 * Guía: src/app/core/docs/UI_LIST_PAGE_STANDARD.md
 */
@Component({
  selector: 'app-stat-strip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="list-strip" [style.--lp-strip-cols]="columns" [attr.aria-busy]="loading && !items.length">
      @if (loading && !items.length) {
        @for (slot of skeleton; track slot) {
          <div class="list-strip__card list-strip__card--skeleton" aria-hidden="true"></div>
        }
      } @else {
        @for (item of items; track item.key) {
          <button
            type="button"
            class="list-strip__card"
            [class.list-strip__card--clickable]="item.clickable !== false"
            [class.list-strip__card--late]="item.tone === 'late'"
            [class.list-strip__card--good]="item.tone === 'good'"
            [class.is-on]="item.clickable !== false && activeKey === item.key"
            [attr.aria-pressed]="item.clickable !== false ? activeKey === item.key : null"
            [disabled]="item.clickable === false"
            [title]="item.hint || ''"
            (click)="item.clickable !== false && select.emit(item.key)">
            <span class="list-strip__top">
              <span class="list-strip__label">{{ item.label }}</span>
              @if (item.count !== undefined && item.count !== null) {
                <span class="list-strip__count">{{ item.count }}</span>
              }
            </span>
            @if (item.amount) {
              <span class="list-strip__amount">{{ item.amount }}</span>
            }
            @if (item.meta) {
              <span class="list-strip__meta">{{ item.meta }}</span>
            }
          </button>
        }
      }
    </div>
  `,
  styles: [':host { display: block; } button:disabled { cursor: default; opacity: 1; }'],
})
export class StatStripComponent {
  @Input() items: StatStripItem[] = [];
  @Input() activeKey: string | null = null;
  @Input() loading = false;
  @Output() select = new EventEmitter<string | null>();

  get columns(): number {
    return Math.max(1, this.items.length || 4);
  }

  get skeleton(): number[] {
    return [0, 1, 2, 3];
  }
}
