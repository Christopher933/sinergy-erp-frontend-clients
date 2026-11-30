import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LogisticsRoute,
  LogisticsRouteService,
  RouteCustomer,
  RouteCustomerSearch,
} from '../../services/logistics-route.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  selector: 'app-logistics-routes-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './logistics-routes-panel.component.html',
  styleUrl: './logistics-routes-panel.component.scss',
})
export class LogisticsRoutesPanelComponent implements OnInit {
  routes: LogisticsRoute[] = [];
  customers: RouteCustomer[] = [];
  matches: RouteCustomerSearch[] = [];
  loading = true;
  customersLoading = false;
  saving = false;
  searching = false;
  composing = false;
  selectedId = '';
  search = '';
  draft = { name: '', code: '' };
  private searchTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private routesApi: LogisticsRouteService,
    private toast: ToastService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.reload();
  }

  get selected(): LogisticsRoute | undefined {
    return this.routes.find((route) => route.id === this.selectedId);
  }

  reload(): void {
    this.loading = true;
    this.routesApi.list().subscribe({
      next: (rows) => {
        this.routes = rows || [];
        if (!this.selectedId || !this.routes.some((route) => route.id === this.selectedId)) {
          this.selectedId = this.routes[0]?.id || '';
        }
        this.loading = false;
        this.loadCustomers();
        this.cdr.detectChanges();
      },
      error: () => {
        this.loading = false;
        this.toast.error('No se pudieron cargar las rutas');
        this.cdr.detectChanges();
      },
    });
  }

  startCreate(): void {
    this.composing = true;
    this.draft = { name: '', code: '' };
  }

  cancelCreate(): void {
    this.composing = false;
    this.draft = { name: '', code: '' };
  }

  select(route: LogisticsRoute): void {
    this.selectedId = route.id;
    this.matches = [];
    this.search = '';
    this.loadCustomers();
  }

  initialOf(name: string): string {
    const letter = (name || '').trim().charAt(0);
    return letter ? letter.toUpperCase() : '·';
  }

  create(): void {
    const name = this.draft.name.trim();
    if (!name || this.saving) return;
    const code = (this.draft.code.trim() || codeFromName(name)).slice(0, 40);
    this.saving = true;
    this.routesApi.create({ name, code }).subscribe({
      next: (route) => {
        this.draft = { name: '', code: '' };
        this.composing = false;
        this.saving = false;
        this.selectedId = route.id;
        this.toast.success('Ruta creada');
        this.reload();
      },
      error: (error) => {
        this.saving = false;
        this.toast.error(error?.error?.message || 'No se pudo crear la ruta');
        this.cdr.detectChanges();
      },
    });
  }

  toggle(route: LogisticsRoute, event: Event): void {
    event.stopPropagation();
    this.routesApi
      .update(route.id, {
        name: route.name,
        code: route.code,
        description: route.description,
        is_active: !route.is_active,
      })
      .subscribe({
        next: () => this.reload(),
        error: (error) => this.toast.error(error?.error?.message || 'No se pudo actualizar la ruta'),
      });
  }

  onSearch(value: string): void {
    this.search = value;
    clearTimeout(this.searchTimer);
    const term = value.trim();
    if (term.length < 2) {
      this.matches = [];
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.searching = true;
      this.routesApi.searchCustomers(term).subscribe({
        next: (rows) => {
          this.matches = rows || [];
          this.searching = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.searching = false;
          this.cdr.detectChanges();
        },
      });
    }, 250);
  }

  assign(customer: RouteCustomerSearch): void {
    if (!this.selectedId || customer.default_route_id === this.selectedId) return;
    this.routesApi.assignCustomerRoute(customer.id, this.selectedId).subscribe({
      next: () => {
        this.toast.success('Ruta asignada');
        this.matches = this.matches.map((row) =>
          row.id === customer.id ? { ...row, default_route_id: this.selectedId } : row,
        );
        this.loadCustomers();
        this.reloadCounts();
      },
      error: (error) => this.toast.error(error?.error?.message || 'No se pudo asignar la ruta'),
    });
  }

  clear(customer: RouteCustomer): void {
    this.routesApi.assignCustomerRoute(customer.id, null).subscribe({
      next: () => {
        this.customers = this.customers.filter((row) => row.id !== customer.id);
        this.reloadCounts();
        this.cdr.detectChanges();
      },
      error: (error) => this.toast.error(error?.error?.message || 'No se pudo quitar la ruta'),
    });
  }

  private loadCustomers(): void {
    if (!this.selectedId) {
      this.customers = [];
      this.customersLoading = false;
      return;
    }
    this.customersLoading = true;
    this.routesApi.customers(this.selectedId).subscribe({
      next: (rows) => {
        this.customers = rows || [];
        this.customersLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.customers = [];
        this.customersLoading = false;
        this.cdr.detectChanges();
      },
    });
  }

  private reloadCounts(): void {
    this.routesApi.list().subscribe({
      next: (rows) => {
        this.routes = rows || [];
        this.cdr.detectChanges();
      },
    });
  }
}

function codeFromName(name: string): string {
  const code = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toUpperCase();
  return code || 'RUTA';
}
