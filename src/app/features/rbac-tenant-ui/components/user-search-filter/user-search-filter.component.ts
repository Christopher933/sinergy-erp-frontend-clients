import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { SelectComponent, ISelect } from '../../../../core/components/select/select.component';
import { StateService } from '../../services/state.service';
import { CatalogStatus, Role, UserStatus } from '../../models';

@Component({
  selector: 'app-user-search-filter',
  standalone: true,
  imports: [CommonModule, SearchComponent, SelectComponent],
  template: `
    <!-- Filtros compactos del estándar de vistas (lp-search / lp-field: 28px, 34px en táctil). -->
    <div class="user-filters">
      <div class="w-full overflow-hidden">
        <app-search
          class="lp-search user-filters__search"
          placeholder="Buscar por nombre o email"
          [default_value]="initialSearch"
          (searchChange)="onSearchChange($event)"
        ></app-search>
      </div>

      <div class="filter-row">
        <div class="filter-row__item lp-field">
          <app-select
            [config]="statusFilterConfig"
            (changeOption)="onStatusFilterChange($event)"
          ></app-select>
        </div>
        <div class="filter-row__item lp-field">
          <app-select
            [config]="roleFilterConfig"
            (changeOption)="onRoleFilterChange($event)"
          ></app-select>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
    }

    .user-filters {
      display: flex;
      flex-direction: column;
      gap: 6px;
      width: 100%;
    }

    .user-filters__search {
      width: 100%;
    }

    .filter-row {
      display: flex;
      gap: 6px;
      width: 100%;
    }

    .filter-row__item.lp-field {
      width: auto;
    }

    .filter-row__item {
      flex: 1;
      min-width: 0;
    }

    ::ng-deep .search_container {
      width: 100%;
    }

    ::ng-deep .search_container input {
      width: 100% !important;
      max-width: 100% !important;
    }

    ::ng-deep .select_container,
    ::ng-deep .filter__control {
      width: 100%;
    }
  `]
})
export class UserSearchFilterComponent implements OnChanges {
  @Input() statuses: CatalogStatus[] = [];
  @Input() roles: Role[] = [];

  statusFilterConfig: ISelect;
  roleFilterConfig: ISelect;
  initialSearch = '';

  constructor(
    private stateService: StateService,
    private router: Router,
    private route: ActivatedRoute,
  ) {
    this.initialSearch = this.route?.snapshot?.queryParamMap?.get('search')?.trim() ?? '';
    this.statusFilterConfig = this.buildStatusConfig([]);
    this.roleFilterConfig = this.buildRoleConfig([]);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['statuses']) {
      this.statusFilterConfig = this.buildStatusConfig(this.statuses || []);
    }
    if (changes['roles']) {
      this.roleFilterConfig = this.buildRoleConfig(this.roles || []);
    }
  }

  onSearchChange(searchQuery: string): void {
    const next = searchQuery?.trim() ?? '';
    this.stateService.setUserSearchFilter(next);
    if (!this.router || !this.route) {
      return;
    }
    const current = this.route.snapshot.queryParamMap.get('search')?.trim() ?? '';
    if (current === next) {
      return;
    }
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { search: next || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onStatusFilterChange(event: { value?: string | null }): void {
    const raw = event?.value;
    const statusValue = !raw ? 'all' : (raw as UserStatus | 'all');
    this.stateService.setUserStatusFilter(statusValue);
  }

  onRoleFilterChange(event: { value?: string | null }): void {
    this.stateService.setUserRoleFilter(event?.value ? String(event.value) : '');
  }

  private buildStatusConfig(statuses: CatalogStatus[]): ISelect {
    const current = this.stateService.currentUserStatusFilter;
    return {
      placeholder: 'Filtrar por estado',
      data: statuses.map((item) => ({ value: item.code, label: item.name })),
      name_select: 'status',
      value: 'value',
      option: 'label',
      all: true,
      all_message: 'Todos',
      value_default: !current || current === 'all' ? null : current,
    };
  }

  private buildRoleConfig(roles: Role[]): ISelect {
    const current = this.stateService.currentUserRoleFilter;
    return {
      placeholder: 'Filtrar por rol',
      data: roles.map((role) => ({ value: role.id, label: role.name })),
      name_select: 'role',
      value: 'value',
      option: 'label',
      all: true,
      all_message: 'Todos',
      value_default: current || null,
    };
  }
}
