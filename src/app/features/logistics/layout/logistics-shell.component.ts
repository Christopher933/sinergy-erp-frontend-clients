import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import {
  MapPin,
  LucideAngularModule,
  BookOpen,
  Radio,
  Route,
  Truck,
  Users,
} from 'lucide-angular';
import { Subscription } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { GPS_TRACKING_PERMISSIONS, ROUTE_PERMISSIONS, SHIPPING_PERMISSIONS, TRUCK_PERMISSIONS } from '../config/permissions.config';
import { INVENTORY_PERMISSIONS, TRANSFER_PERMISSIONS } from '../../inventory/config/permissions.config';

interface LogisticsNavItem {
  label: string;
  route: string;
  icon: typeof Truck;
  exact: boolean;
}

@Component({
  selector: 'app-logistics-entry',
  standalone: true,
  template: '',
})
export class LogisticsEntryComponent {}

@Component({
  selector: 'app-logistics-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, LucideAngularModule],
  templateUrl: './logistics-shell.component.html',
  styleUrl: './logistics-shell.component.scss',
})
export class LogisticsShellComponent implements OnInit, OnDestroy {
  readonly Truck = Truck;
  executionItems = signal<LogisticsNavItem[]>([]);
  catalogItems = signal<LogisticsNavItem[]>([]);

  private permissionsSub?: Subscription;

  constructor(private auth: AuthService) {}

  ngOnInit(): void {
    this.rebuildNav();
    this.permissionsSub = this.auth.permissions$.subscribe(() => this.rebuildNav());
  }

  ngOnDestroy(): void {
    this.permissionsSub?.unsubscribe();
  }

  private can(permission: string): boolean {
    return this.auth.hasPermission(permission);
  }

  private rebuildNav(): void {
    const canTrips =
      this.can(SHIPPING_PERMISSIONS.viewList) || this.can(SHIPPING_PERMISSIONS.viewMenu);
    const canFleet =
      this.can(TRUCK_PERMISSIONS.viewList) || this.can(TRUCK_PERMISSIONS.viewMenu);
    const canTransfers =
      this.can(TRANSFER_PERMISSIONS.viewMenu) ||
      this.can(TRANSFER_PERMISSIONS.viewList) ||
      this.can(INVENTORY_PERMISSIONS.transfer);

    const execution: LogisticsNavItem[] = [];
    if (canTrips) {
      execution.push(
        // Dashboard y Viajes se unieron en una sola vista (lista + calendario).
        { label: 'Logística', route: '/logistics/trips', icon: Route, exact: false },
      );
    }
    if (this.can(GPS_TRACKING_PERMISSIONS.viewMenu) || this.can(GPS_TRACKING_PERMISSIONS.read)) {
      execution.push({
        label: 'Rastreo GPS',
        route: '/logistics/tracking',
        icon: Radio,
        exact: true,
      });
    }
    if (canTrips || canTransfers) {
      execution.push({
        label: 'Instrucciones',
        route: '/logistics/transfer-process',
        icon: BookOpen,
        exact: true,
      });
    }

    const catalogs: LogisticsNavItem[] = [];
    if (
      this.can(ROUTE_PERMISSIONS.viewMenu) ||
      this.can(ROUTE_PERMISSIONS.viewList) ||
      this.can('sales_orders:Update')
    ) {
      catalogs.push({
        label: 'Rutas',
        route: '/logistics/routes',
        icon: MapPin,
        exact: true,
      });
    }
    if (canFleet) {
      catalogs.push({
        label: 'Flota y remolques',
        route: '/logistics/trucks',
        icon: Truck,
        exact: true,
      });
    }
    if (canTrips) {
      catalogs.push({
        label: 'Choferes',
        route: '/logistics/drivers',
        icon: Users,
        exact: true,
      });
    }

    this.executionItems.set(execution);
    this.catalogItems.set(catalogs);
  }
}

export function logisticsHomePath(auth: AuthService): string {
  const canTrips =
    auth.hasPermission(SHIPPING_PERMISSIONS.viewList) ||
    auth.hasPermission(SHIPPING_PERMISSIONS.viewMenu);
  if (canTrips) return '/logistics/trips';
  if (
    auth.hasPermission(GPS_TRACKING_PERMISSIONS.viewMenu) ||
    auth.hasPermission(GPS_TRACKING_PERMISSIONS.read)
  ) {
    return '/logistics/tracking';
  }
  const canFleet =
    auth.hasPermission(TRUCK_PERMISSIONS.viewList) ||
    auth.hasPermission(TRUCK_PERMISSIONS.viewMenu);
  if (canFleet) return '/logistics/trucks';
  return '/';
}
