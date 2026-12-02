import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule, Filter, Search, X } from 'lucide-angular';

interface ActiveFilter {
  type: 'search' | 'status' | 'group' | 'financed';
  value: string;
  label: string;
}

@Component({
  selector: 'app-contract-filter-indicator',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `<div *ngIf="hasActiveFilters()" class="filter-indicator">
  <div class="filters-container">
    <span class="filters-label">Filtros activos:</span>
    <div class="filter-chips">
      <div *ngFor="let filter of activeFilters" class="filter-chip">
        <lucide-icon [img]="getFilterIcon(filter.type)" [size]="12"></lucide-icon>
        <span>{{ filter.label }}</span>
        <button 
          type="button"
          class="remove-btn"
          (click)="clearFilter(filter.type)"
          title="Limpiar filtro">
          <lucide-icon [img]="X" [size]="12"></lucide-icon>
        </button>
      </div>
    </div>
    <button 
      type="button"
      class="clear-all-btn"
      (click)="clearAllFilters()"
      aria-label="Limpiar todos los filtros">
      Limpiar todos
    </button>
  </div>
</div>`,
  styles: [`
.filter-indicator {
  background-color: #eff6ff;
  border: 1px solid #dbeafe;
  border-radius: 8px;
  padding: 0.3rem 0.6rem;
  margin-bottom: 0.75rem;
}

.filter-indicator .filters-container {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.filter-indicator .filters-container .filters-label {
  font-size: 0.7rem;
  font-weight: 600;
  color: #1e40af;
}

.filter-indicator .filters-container .filter-chips {
  display: flex;
  gap: 0.35rem;
  flex-wrap: wrap;
}

.filter-indicator .filters-container .filter-chips .filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  background-color: white;
  border: 1px solid #bfdbfe;
  border-radius: 999px;
  padding: 0.1rem 0.45rem;
  font-size: 0.7rem;
  line-height: 1.2;
  color: #1e40af;
}

.filter-indicator .filters-container .filter-chips .filter-chip i {
  font-size: 0.75rem;
}

.filter-indicator .filters-container .filter-chips .filter-chip .remove-btn {
  background: none;
  border: none;
  color: #1e40af;
  cursor: pointer;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.75rem;
  transition: color 0.2s ease;
}

.filter-indicator .filters-container .filter-chips .filter-chip .remove-btn:hover {
  color: #dc2626;
}

.filter-indicator .filters-container .clear-all-btn {
  margin-left: auto;
  border: none;
  background: transparent;
  color: #1d4ed8;
  font-size: 0.7rem;
  font-weight: 600;
  cursor: pointer;
  padding: 0.1rem 0.35rem;
  border-radius: 0.25rem;
}

.filter-indicator .filters-container .clear-all-btn:hover {
  background: #dbeafe;
}

@media (max-width: 767px) {
  .filter-indicator {
    padding: 0.3rem 0.5rem;
  }

  .filter-indicator .filters-container {
    gap: 0.5rem;
  }

  .filter-indicator .filters-container .filters-label {
    font-size: 0.7rem;
  }

  .filter-indicator .filters-container .filter-chips .filter-chip {
    font-size: 0.7rem;
    padding: 0.1rem 0.45rem;
  }
}
  `],
})
export class ContractFilterIndicatorComponent {
  readonly Filter = Filter;
  readonly Search = Search;
  readonly X = X;

  @Input() activeSearchTerm: string | null = null;
  @Input() activeStatusFilter: string | null = null;
  @Input() activeGroupId: string | null = null;
  @Input() activeGroupName: string | null = null;
  @Input() activeDownPaymentFinanced = false;
  @Output() filterClear = new EventEmitter<'search' | 'status' | 'group' | 'financed' | 'all'>();

  activeFilters: ActiveFilter[] = [];

  ngOnChanges() {
    this.updateActiveFilters();
  }

  private updateActiveFilters() {
    this.activeFilters = [];

    if (this.activeGroupId) {
      this.activeFilters.push({
        type: 'group',
        value: this.activeGroupId,
        label: `Grupo: ${this.activeGroupName || this.activeGroupId}`
      });
    }

    if (this.activeStatusFilter) {
      const statusLabel = this.getStatusLabel(this.activeStatusFilter);
      this.activeFilters.push({
        type: 'status',
        value: this.activeStatusFilter,
        label: `Estado: ${statusLabel}`
      });
    }

    if (this.activeDownPaymentFinanced) {
      this.activeFilters.push({
        type: 'financed',
        value: 'true',
        label: 'Enganche financiado',
      });
    }

    if (this.activeSearchTerm) {
      this.activeFilters.push({
        type: 'search',
        value: this.activeSearchTerm,
        label: `Búsqueda: ${this.activeSearchTerm}`
      });
    }
  }

  hasActiveFilters(): boolean {
    return this.activeFilters.length > 0;
  }

  clearFilter(filterType: 'search' | 'status' | 'group' | 'financed') {
    this.filterClear.emit(filterType);
  }

  clearAllFilters() {
    this.filterClear.emit('all');
  }

  getFilterIcon(filterType: 'search' | 'status' | 'group' | 'financed') {
    switch (filterType) {
      case 'status':
      case 'group':
        return this.Filter;
      case 'search':
        return this.Search;
      default:
        return this.Filter;
    }
  }

  private getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      'activo': 'Activo',
      'completado': 'Completado',
      'cancelado': 'Cancelado',
      'suspendido': 'Suspendido'
    };
    return labels[status] || status;
  }
}
