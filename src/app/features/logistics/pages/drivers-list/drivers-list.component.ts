import { LogisticsTabsComponent } from '../../components/logistics-tabs/logistics-tabs.component';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { CircleUserRound, ExternalLink, LucideAngularModule, Plus } from 'lucide-angular';
import { DriverFormModalComponent, DriverFormModalData } from '../../components/driver-form-modal/driver-form-modal.component';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { User } from '../../../rbac-tenant-ui/models';
import { ShippingDetailDialogComponent } from '../../components/shipping-detail-dialog/shipping-detail-dialog.component';
import { truckShippingFolio, truckUsageStatusLabel } from '../../models/truck.model';
import { ShippingService } from '../../services/shipping.service';
import { LogisticsBranchScopeService } from '../../services/logistics-branch-scope.service';
import { shortDate } from '../../utils/logistics-date.util';

interface DriverRow extends User {
  active_shipping_id?: string | null;
  active_shipping_folio?: string | null;
  active_shipping_status?: string | null;
  active_shipping_date?: string | null;
  active_shipping_truck_name?: string | null;
}

/** Filtro de la tira de números (cliente): disponibles, en viaje o carta porte incompleta. */
type DriverFilter = 'free' | 'busy' | 'incomplete';

const PAGE_SIZE = 20;

/**
 * Choferes: usuarios activos marcados como chofer.
 * Estructura base: src/app/core/docs/UI_LIST_PAGE_STANDARD.md. La lista llega completa
 * de la API (una llamada por sucursal); búsqueda, filtro y paginación son locales.
 */
@Component({
  selector: 'app-drivers-list',
  standalone: true,
  imports: [
    LogisticsTabsComponent,LucideAngularModule, PageHeaderComponent, StatStripComponent, FilterChipsComponent, SearchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './drivers-list.component.html',
  styleUrl: './drivers-list.component.scss',
})
export class DriversListComponent {
  private readonly shippingService = inject(ShippingService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly branchScope = inject(LogisticsBranchScopeService);

  readonly ExternalLink = ExternalLink;
  readonly CircleUserRound = CircleUserRound;
  readonly Plus = Plus;
  readonly skeletonRows = [0, 1, 2, 3, 4, 5];

  readonly drivers = signal<DriverRow[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly search = signal('');
  readonly filter = signal<DriverFilter | null>(null);
  readonly page = signal(1);
  readonly limit = signal(PAGE_SIZE);

  readonly freeCount = computed(() => this.drivers().filter((d) => !d.active_shipping_id).length);
  readonly routeCount = computed(() => this.drivers().filter((d) => this.isRoute(d)).length);
  readonly busyCount = computed(() => this.drivers().filter((d) => !!d.active_shipping_id).length);
  readonly incompleteCount = computed(() => this.drivers().filter((d) => !this.cartaPorteReady(d)).length);

  readonly statItems = computed<StatStripItem[]>(() => {
    const total = this.drivers().length;
    const busy = this.busyCount();
    const route = this.routeCount();
    const incomplete = this.incompleteCount();
    return [
      { key: null, label: 'Choferes', count: total, meta: 'Activos en la sucursal' },
      { key: 'free', label: 'Disponibles', count: this.freeCount(), meta: 'Sin viaje activo' },
      {
        key: 'busy',
        label: 'En viaje',
        count: busy,
        meta: route ? `${route} en ruta` : 'Viajes creados o en ruta',
      },
      {
        key: 'incomplete',
        label: 'Carta porte',
        count: incomplete,
        meta: incomplete ? 'Datos por completar' : 'Todos completos',
        tone: incomplete ? 'late' : 'good',
        hint: 'Choferes sin licencia o RFC para timbrar la carta porte',
      },
    ];
  });

  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const filter = this.filter();
    return this.drivers().filter((driver) => {
      if (filter === 'free' && driver.active_shipping_id) return false;
      if (filter === 'busy' && !driver.active_shipping_id) return false;
      if (filter === 'incomplete' && this.cartaPorteReady(driver)) return false;
      return !term || this.searchText(driver).includes(term);
    });
  });

  readonly total = computed(() => this.filtered().length);
  readonly pageRows = computed(() => {
    const start = (this.page() - 1) * this.limit();
    return this.filtered().slice(start, start + this.limit());
  });
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  readonly hasNext = computed(() => this.page() * this.limit() < this.total());
  readonly rangeLabel = computed(() => {
    const total = this.total();
    if (!total) return '0 choferes';
    const start = (this.page() - 1) * this.limit() + 1;
    const end = Math.min(this.page() * this.limit(), total);
    return `${start}–${end} de ${total}`;
  });

  readonly chips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    const term = this.search().trim();
    if (term) chips.push({ key: 'search', label: `“${term}”` });
    const filter = this.filter();
    if (filter === 'free') chips.push({ key: 'filter', label: 'Disponibles' });
    if (filter === 'busy') chips.push({ key: 'filter', label: 'En viaje' });
    if (filter === 'incomplete') chips.push({ key: 'filter', label: 'Carta porte incompleta' });
    return chips;
  });

  readonly emptyText = computed(() => {
    if (this.loadError()) return 'No se pudo cargar la lista. Intenta de nuevo en un momento.';
    if (!this.drivers().length) return 'Sin choferes. Marca un usuario como chofer y captura su licencia y RFC.';
    return 'Sin choferes con estos filtros.';
  });

  constructor() {
    this.branchScope
      .ensureLoaded()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.load());
  }

  onBranchChange(id: string): void {
    if (!id || id === this.branchScope.selectedId()) return;
    this.branchScope.setSelected(id);
    this.page.set(1);
    this.load();
  }

  onSearch(value: string): void {
    this.search.set(value ?? '');
    this.page.set(1);
  }

  onStatSelect(key: string | null): void {
    this.filter.set(key === this.filter() ? null : (key as DriverFilter | null));
    this.page.set(1);
  }

  removeChip(key: string): void {
    if (key === 'search') this.search.set('');
    if (key === 'filter') this.filter.set(null);
    this.page.set(1);
  }

  clearAll(): void {
    this.search.set('');
    this.filter.set(null);
    this.page.set(1);
  }

  goPage(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.pageCount()));
  }

  private load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    const branchId = this.branchScope.selectedId() || undefined;
    this.shippingService.getDrivers(branchId).subscribe({
      next: (users) => {
        this.drivers.set(
          ((users ?? []) as DriverRow[])
            .filter((user) => this.isActive(user) && this.isDriver(user))
            .sort((a, b) => this.displayName(a).localeCompare(this.displayName(b), 'es')),
        );
        this.loading.set(false);
      },
      error: () => {
        this.drivers.set([]);
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  displayName(user: User): string {
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
    return name || user.email || 'Sin nombre';
  }

  licenseOf(user: User): string {
    return user.driver_license_number?.trim() || '';
  }

  cartaPorteReady(user: User): boolean {
    return user.carta_porte_ready === true;
  }

  isRoute(driver: DriverRow): boolean {
    return driver.active_shipping_status?.trim().toLowerCase() === 'en ruta';
  }

  shippingFolio(driver: DriverRow): string {
    return truckShippingFolio(driver.active_shipping_id, driver.active_shipping_folio);
  }

  /** Texto de uso: Disponible / En ruta / En uso. */
  usageLabel(driver: DriverRow): string {
    if (!driver.active_shipping_id) return 'Disponible';
    return this.isRoute(driver) ? 'En ruta' : 'En uso';
  }

  usageTone(driver: DriverRow): string {
    if (!driver.active_shipping_id) return 'good';
    return this.isRoute(driver) ? 'warn' : 'info';
  }

  usageTitle(driver: DriverRow): string {
    if (!driver.active_shipping_id) return 'Sin viaje activo';
    const folio = truckShippingFolio(driver.active_shipping_id, driver.active_shipping_folio);
    const status = truckUsageStatusLabel(driver.active_shipping_status);
    const day = driver.active_shipping_date ? shortDate(driver.active_shipping_date.slice(0, 10)) : '';
    const truck = driver.active_shipping_truck_name?.trim();
    return [`Viaje ${folio}`, status, day, truck].filter(Boolean).join(' · ');
  }

  /** Línea secundaria del uso: unidad y fecha del viaje. */
  usageDetail(driver: DriverRow): string {
    if (!driver.active_shipping_id) return '';
    const day = driver.active_shipping_date ? shortDate(driver.active_shipping_date.slice(0, 10)) : '';
    const truck = driver.active_shipping_truck_name?.trim();
    return [truck, day].filter(Boolean).join(' · ');
  }

  contactLine(driver: DriverRow): string {
    return [driver.email, driver.phone].filter(Boolean).join(' · ');
  }

  /** Meta gris de la tarjeta: licencia (si hay viaje), contacto y unidad/fecha del viaje. */
  cardMeta(driver: DriverRow): string {
    const license = driver.active_shipping_id ? this.licenseOf(driver) : '';
    return (
      [license && `Lic. ${license}`, this.contactLine(driver), this.usageDetail(driver)]
        .filter(Boolean)
        .join(' · ') || 'Sin correo'
    );
  }

  /** Agregar chofer: usuario solo chofer, con la sucursal elegida en la lista por defecto. */
  openCreate(): void {
    const data: DriverFormModalData = {
      branches: this.branchScope.options(),
      defaultBranchId: this.branchScope.selectedId(),
    };
    const ref = this.dialog.open(DriverFormModalComponent, {
      width: '640px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      disableClose: true,
      data,
    });
    ref.afterClosed().subscribe((created) => {
      if (created) this.load();
    });
  }

  openShipping(driver: DriverRow, event?: Event): void {
    event?.stopPropagation();
    const shippingId = driver.active_shipping_id;
    if (!shippingId) return;
    const ref = this.dialog.open(ShippingDetailDialogComponent, {
      width: '96vw',
      maxWidth: '1680px',
      maxHeight: '96vh',
      data: { shippingId },
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.updated) this.load();
    });
  }

  private isDriver(user: User): boolean {
    const value = user.is_driver as unknown;
    return value === true || value === 1 || value === '1';
  }

  private isActive(user: User): boolean {
    const status =
      typeof user.status === 'string'
        ? user.status
        : (user.status as { name?: string; code?: string })?.name ||
          (user.status as { name?: string; code?: string })?.code ||
          '';
    return String(status).toLowerCase() !== 'inactive';
  }

  private searchText(user: User): string {
    return [this.displayName(user), user.email, user.phone, user.employee?.position]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }
}
