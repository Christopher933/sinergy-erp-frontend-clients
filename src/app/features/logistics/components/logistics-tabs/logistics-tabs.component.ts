import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { INVENTORY_PERMISSIONS, TRANSFER_PERMISSIONS } from '../../../inventory/config/permissions.config';
import { PLANNER_PERMISSIONS } from '../../../planner/config/permissions.config';
import {
  DELIVERY_BILLING_PERMISSIONS,
  DRIVER_RETURN_PERMISSIONS,
  GPS_TRACKING_PERMISSIONS,
  ROUTE_PERMISSIONS,
  SHIPPING_PERMISSIONS,
  TRUCK_PERMISSIONS,
  UNIT_RETURN_PERMISSIONS,
} from '../../config/permissions.config';

interface LogisticsTab {
  label: string;
  route: string;
}

/**
 * Navegación de Logística en el header de cada vista (reemplaza el menú lateral blanco).
 * Uso: <app-page-header title="Logística"><app-logistics-tabs pageTabs /></app-page-header>
 */
@Component({
  selector: 'app-logistics-tabs',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'list-tabs lg-tabs', role: 'navigation', 'aria-label': 'Secciones de Logística' },
  template: `
    @for (tab of tabs(); track tab.route) {
      <a [routerLink]="tab.route" routerLinkActive="is-on" [routerLinkActiveOptions]="{ exact: false }">{{ tab.label }}</a>
    }
  `,
  styles: [
    `
      :host {
        min-width: 0;
        overflow-x: auto;
        scrollbar-width: none;
      }
      :host::-webkit-scrollbar {
        display: none;
      }
    `,
  ],
})
export class LogisticsTabsComponent {
  private readonly auth = inject(AuthService);
  // Se recalcula cuando cambian los permisos del usuario.
  private readonly permissionsTick = toSignal(this.auth.permissions$, { initialValue: null });

  readonly tabs = computed<LogisticsTab[]>(() => {
    this.permissionsTick();
    const can = (permission: string) => this.auth.hasPermission(permission);
    const canTrips = can(SHIPPING_PERMISSIONS.viewList) || can(SHIPPING_PERMISSIONS.viewMenu);
    const canTransfers =
      can(TRANSFER_PERMISSIONS.viewMenu) || can(TRANSFER_PERMISSIONS.viewList) || can(INVENTORY_PERMISSIONS.transfer);
    const tabs: LogisticsTab[] = [];
    if (canTrips) tabs.push({ label: 'Viajes', route: '/logistics/trips' });
    if (can(PLANNER_PERMISSIONS.read) || can(PLANNER_PERMISSIONS.viewMenu)) {
      tabs.push({ label: 'Planificador', route: '/planner' });
    }
    if (can(DELIVERY_BILLING_PERMISSIONS.viewMenu) || can(DELIVERY_BILLING_PERMISSIONS.read)) {
      tabs.push({ label: 'Facturación', route: '/logistics/billing' });
    }
    if (can(DRIVER_RETURN_PERMISSIONS.viewMenu) || can(DRIVER_RETURN_PERMISSIONS.read)) {
      tabs.push({ label: 'Recepción en Caja', route: '/logistics/cash-returns' });
    }
    if (can(UNIT_RETURN_PERMISSIONS.viewMenu) || can(UNIT_RETURN_PERMISSIONS.read)) {
      tabs.push({ label: 'Retorno de unidad', route: '/logistics/returns' });
    }
    if (can(GPS_TRACKING_PERMISSIONS.viewMenu) || can(GPS_TRACKING_PERMISSIONS.read)) {
      tabs.push({ label: 'Rastreo GPS', route: '/logistics/tracking' });
    }
    if (can(ROUTE_PERMISSIONS.viewMenu) || can(ROUTE_PERMISSIONS.viewList) || can('sales_orders:Update')) {
      tabs.push({ label: 'Rutas', route: '/logistics/routes' });
    }
    if (can(TRUCK_PERMISSIONS.viewList) || can(TRUCK_PERMISSIONS.viewMenu)) {
      tabs.push({ label: 'Flota y remolques', route: '/logistics/trucks' });
    }
    if (canTrips) tabs.push({ label: 'Choferes', route: '/logistics/drivers' });
    if (canTrips || canTransfers) tabs.push({ label: 'Instrucciones', route: '/logistics/transfer-process' });
    return tabs;
  });
}
