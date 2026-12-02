import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatTooltipModule } from '@angular/material/tooltip';

@Component({
  selector: 'app-filter-clear-button',
  standalone: true,
  imports: [CommonModule, MatTooltipModule],
  template: `
    <span
      class="filter-bar__clear-button-wrap"
      [matTooltip]="active ? 'Limpiar filtros' : 'No hay filtros activos'"
      matTooltipPosition="above">
      <button
        type="button"
        class="filter-bar__clear-button"
        [class.filter-bar__clear-button--inactive]="!active"
        [disabled]="!active"
        (click)="onClear()"
        [attr.aria-label]="active ? 'Limpiar filtros' : 'No hay filtros activos'">
        <svg
          class="filter-bar__clear-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true">
          <path d="M13.013 3H2l8 9.46V19l4 2v-8.54l.9-1.055" />
          <path d="m22 3-5 5" />
          <path d="m17 3 5 5" />
        </svg>
      </button>
    </span>
  `,
  styleUrl: './filter-clear-button.component.scss',
})
export class FilterClearButtonComponent {
  @Input() active = false;
  @Output() clear = new EventEmitter<void>();

  onClear(): void {
    if (!this.active) {
      return;
    }
    this.clear.emit();
  }
}
