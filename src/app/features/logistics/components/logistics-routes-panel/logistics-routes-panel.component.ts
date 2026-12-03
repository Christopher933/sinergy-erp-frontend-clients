import { LogisticsTabsComponent } from '../logistics-tabs/logistics-tabs.component';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import {
  ChevronLeft,
  ChevronRight,
  LucideAngularModule,
  MapPin,
  Plus,
  Power,
  Search,
  UserMinus,
  Users,
} from 'lucide-angular';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { ToastService } from '../../../../core/services/toast.service';
import {
  LogisticsRoute,
  LogisticsRouteService,
  RouteCustomer,
  RouteCustomerSearch,
} from '../../services/logistics-route.service';
import { RouteCreateDialogComponent } from './route-create-dialog/route-create-dialog.component';

type RouteStatusFilter = '' | 'active' | 'inactive' | 'empty';

const STATUS_LABELS: Record<Exclude<RouteStatusFilter, ''>, string> = {
  active: 'Activas',
  inactive: 'Inactivas',
  empty: 'Sin clientes',
};

/**
 * Rutas de reparto: catálogo (tabla / tarjetas) + detalle con los clientes de la ruta.
 * Se usa como página (`/logistics/routes`, `[asPage]="true"`: header y números) y embebido en
 * Configuración › Creación de órdenes (por defecto, sin header de página ni números).
 * Estructura base: src/app/core/docs/UI_LIST_PAGE_STANDARD.md
 */
@Component({
  selector: 'app-logistics-routes-panel',
  standalone: true,
  imports: [
    LogisticsTabsComponent,
    RouterLink,
    LucideAngularModule,
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
    SearchComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './logistics-routes-panel.component.html',
  styleUrl: './logistics-routes-panel.component.scss',
})
export class LogisticsRoutesPanelComponent implements OnInit {
  private readonly routesApi = inject(LogisticsRouteService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  /** true = página completa (header y números). Por defecto va embebido (Configuración). */
  readonly asPage = input(false);

  readonly Plus = Plus;
  readonly Power = Power;
  readonly Search = Search;
  readonly UserMinus = UserMinus;
  readonly Users = Users;
  readonly MapPin = MapPin;
  readonly ChevronLeft = ChevronLeft;
  readonly ChevronRight = ChevronRight;

  readonly skeletonRows = [0, 1, 2, 3, 4];

  readonly routes = signal<LogisticsRoute[]>([]);
  readonly customers = signal<RouteCustomer[]>([]);
  readonly matches = signal<RouteCustomerSearch[]>([]);
  readonly loading = signal(true);
  readonly customersLoading = signal(false);
  readonly searching = signal(false);
  readonly selectedId = signal('');
  /** Texto del buscador para asignar clientes (detalle). */
  readonly assignTerm = signal('');
  /** Filtros del catálogo (locales: la lista completa ya viene del API). */
  readonly query = signal('');
  readonly statusFilter = signal<RouteStatusFilter>('');
  /** Abajo de 1280px: true = se ve el detalle en lugar de la lista. */
  readonly mobileDetail = signal(false);
  /** Ruta que se está activando / desactivando (evita doble clic). */
  readonly togglingId = signal('');
  /** Cliente que se está asignando o quitando. */
  readonly busyCustomerId = signal<number | null>(null);

  private searchTimer?: ReturnType<typeof setTimeout>;

  readonly selected = computed(() => this.routes().find((route) => route.id === this.selectedId()));

  readonly filteredRoutes = computed(() => {
    const term = normalize(this.query());
    const status = this.statusFilter();
    return this.routes().filter((route) => {
      if (status === 'active' && !route.is_active) return false;
      if (status === 'inactive' && route.is_active) return false;
      if (status === 'empty' && (route.customer_count || 0) > 0) return false;
      if (!term) return true;
      return normalize(`${route.name} ${route.code}`).includes(term);
    });
  });

  readonly statItems = computed<StatStripItem[]>(() => {
    const rows = this.routes();
    const active = rows.filter((route) => route.is_active).length;
    const empty = rows.filter((route) => !(route.customer_count || 0)).length;
    const customers = rows.reduce((sum, route) => sum + (route.customer_count || 0), 0);
    return [
      { key: null, label: 'Rutas', count: rows.length, meta: 'Todas las creadas' },
      { key: 'active', label: 'Activas', count: active, meta: 'Se ofrecen en órdenes', tone: 'good' },
      { key: 'inactive', label: 'Inactivas', count: rows.length - active, meta: 'Fuera de uso' },
      { key: 'empty', label: 'Sin clientes', count: empty, meta: 'Por asignar' },
      {
        key: 'customers',
        label: 'Clientes',
        count: customers,
        meta: 'Con ruta asignada',
        clickable: false,
      },
    ];
  });

  readonly chips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const term = this.query().trim();
    if (term) chips.push({ key: 'query', label: `Buscar: ${term}` });
    const status = this.statusFilter();
    if (status) chips.push({ key: 'status', label: STATUS_LABELS[status] });
    return chips;
  });

  readonly countLabel = computed(() => {
    const shown = this.filteredRoutes().length;
    const total = this.routes().length;
    const noun = total === 1 ? 'ruta' : 'rutas';
    return shown === total ? `${total} ${noun}` : `${shown} de ${total} ${noun}`;
  });

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.searchTimer));
  }

  ngOnInit(): void {
    this.reload();
  }

  // ---------- Catálogo ----------
  reload(): void {
    this.loading.set(true);
    this.routesApi.list().subscribe({
      next: (rows) => {
        const list = rows || [];
        this.routes.set(list);
        if (!this.selectedId() || !list.some((route) => route.id === this.selectedId())) {
          this.selectedId.set(list[0]?.id || '');
        }
        this.loading.set(false);
        this.loadCustomers();
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('No se pudieron cargar las rutas');
      },
    });
  }

  openCreate(): void {
    this.dialog
      .open<RouteCreateDialogComponent, unknown, LogisticsRoute | undefined>(RouteCreateDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        maxHeight: '90vh',
        autoFocus: 'first-tabbable',
      })
      .afterClosed()
      .subscribe((route) => {
        if (!route) return;
        this.selectedId.set(route.id);
        this.resetAssign();
        // La ruta nueva debe verse aunque haya filtros.
        this.query.set('');
        this.statusFilter.set('');
        this.mobileDetail.set(true);
        this.reload();
      });
  }

  select(route: LogisticsRoute): void {
    this.mobileDetail.set(true);
    if (route.id === this.selectedId()) return;
    this.selectedId.set(route.id);
    this.resetAssign();
    this.loadCustomers();
  }

  backToList(): void {
    this.mobileDetail.set(false);
  }

  toggle(route: LogisticsRoute, event?: Event): void {
    event?.stopPropagation();
    if (this.togglingId()) return;
    this.togglingId.set(route.id);
    this.routesApi
      .update(route.id, {
        name: route.name,
        code: route.code,
        description: route.description,
        is_active: !route.is_active,
      })
      .subscribe({
        next: () => {
          this.togglingId.set('');
          this.reload();
        },
        error: (error) => {
          this.togglingId.set('');
          this.toast.error(error?.error?.message || 'No se pudo actualizar la ruta');
        },
      });
  }

  // ---------- Filtros ----------
  onQuery(value: string): void {
    this.query.set(value || '');
  }

  onStatusChange(value: string): void {
    this.statusFilter.set((value || '') as RouteStatusFilter);
  }

  onStatSelect(key: string | null): void {
    if (key === 'customers') return;
    const next = (key || '') as RouteStatusFilter;
    this.statusFilter.set(this.statusFilter() === next ? '' : next);
  }

  removeChip(key: string): void {
    if (key === 'query') this.query.set('');
    if (key === 'status') this.statusFilter.set('');
  }

  clearAll(): void {
    this.query.set('');
    this.statusFilter.set('');
  }

  // ---------- Clientes de la ruta ----------
  onAssignSearch(value: string): void {
    this.assignTerm.set(value);
    clearTimeout(this.searchTimer);
    const term = value.trim();
    if (term.length < 2) {
      this.matches.set([]);
      this.searching.set(false);
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.searching.set(true);
      this.routesApi.searchCustomers(term).subscribe({
        next: (rows) => {
          this.matches.set(rows || []);
          this.searching.set(false);
        },
        error: () => this.searching.set(false),
      });
    }, 250);
  }

  clearAssignSearch(): void {
    this.resetAssign();
  }

  assign(customer: RouteCustomerSearch): void {
    const routeId = this.selectedId();
    if (!routeId || customer.default_route_id === routeId || this.busyCustomerId() !== null) return;
    this.busyCustomerId.set(customer.id);
    this.routesApi.assignCustomerRoute(customer.id, routeId).subscribe({
      next: () => {
        this.busyCustomerId.set(null);
        this.toast.success('Ruta asignada');
        this.matches.update((rows) =>
          rows.map((row) => (row.id === customer.id ? { ...row, default_route_id: routeId } : row)),
        );
        this.loadCustomers();
        this.reloadCounts();
      },
      error: (error) => {
        this.busyCustomerId.set(null);
        this.toast.error(error?.error?.message || 'No se pudo asignar la ruta');
      },
    });
  }

  clear(customer: RouteCustomer): void {
    if (this.busyCustomerId() !== null) return;
    this.busyCustomerId.set(customer.id);
    this.routesApi.assignCustomerRoute(customer.id, null).subscribe({
      next: () => {
        this.busyCustomerId.set(null);
        this.customers.update((rows) => rows.filter((row) => row.id !== customer.id));
        this.matches.update((rows) =>
          rows.map((row) => (row.id === customer.id ? { ...row, default_route_id: null } : row)),
        );
        this.toast.success('Cliente quitado de la ruta');
        this.reloadCounts();
      },
      error: (error) => {
        this.busyCustomerId.set(null);
        this.toast.error(error?.error?.message || 'No se pudo quitar la ruta');
      },
    });
  }

  initialOf(name: string): string {
    const letter = (name || '').trim().charAt(0);
    return letter ? letter.toUpperCase() : '·';
  }

  customerCountLabel(count: number | undefined): string {
    const value = count || 0;
    return value === 1 ? '1 cliente' : `${value} clientes`;
  }

  private resetAssign(): void {
    clearTimeout(this.searchTimer);
    this.assignTerm.set('');
    this.matches.set([]);
    this.searching.set(false);
  }

  private loadCustomers(): void {
    const routeId = this.selectedId();
    if (!routeId) {
      this.customers.set([]);
      this.customersLoading.set(false);
      return;
    }
    this.customersLoading.set(true);
    this.routesApi.customers(routeId).subscribe({
      next: (rows) => {
        // Si el usuario cambió de ruta mientras cargaba, se ignora la respuesta vieja.
        if (routeId !== this.selectedId()) return;
        this.customers.set(rows || []);
        this.customersLoading.set(false);
      },
      error: () => {
        if (routeId !== this.selectedId()) return;
        this.customers.set([]);
        this.customersLoading.set(false);
      },
    });
  }

  private reloadCounts(): void {
    this.routesApi.list().subscribe({
      next: (rows) => this.routes.set(rows || []),
    });
  }
}

function normalize(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
