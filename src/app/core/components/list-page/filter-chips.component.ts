import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { LucideAngularModule, X } from 'lucide-angular';

export interface FilterChip {
  key: string;
  label: string;
}

/**
 * Chips de filtros activos con "×" por chip. "Limpiar todos" va en la fila de filtros
 * (clase .list-filters__clear) para que no salte de lugar.
 *
 * <app-filter-chips [chips]="activeChips" (remove)="clearFilter($event)"></app-filter-chips>
 *
 * Guía: src/app/core/docs/UI_LIST_PAGE_STANDARD.md
 */
@Component({
  selector: 'app-filter-chips',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (chips.length) {
      <div class="filter-chips" aria-label="Filtros activos">
        <span class="filter-chips__label">Filtros activos:</span>
        @for (chip of chips; track chip.key) {
          <span class="filter-chip">
            {{ chip.label }}
            <button type="button" [attr.aria-label]="'Quitar filtro ' + chip.label" (click)="remove.emit(chip.key)">
              <lucide-icon [img]="X" [size]="12"></lucide-icon>
            </button>
          </span>
        }
      </div>
    }
  `,
  styles: [':host { display: block; }'],
})
export class FilterChipsComponent {
  readonly X = X;
  @Input() chips: FilterChip[] = [];
  @Output() remove = new EventEmitter<string>();
}
