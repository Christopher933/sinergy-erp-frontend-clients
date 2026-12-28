import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import {
  DELIVERY_BILLING_PERMISSIONS,
  DRIVER_RETURN_PERMISSIONS,
  GPS_TRACKING_PERMISSIONS,
  SHIPPING_PERMISSIONS,
  TRUCK_PERMISSIONS,
  UNIT_RETURN_PERMISSIONS,
} from '../config/permissions.config';

@Component({
  selector: 'app-logistics-entry',
  standalone: true,
  template: '',
})
export class LogisticsEntryComponent {}

@Component({
  selector: 'app-logistics-shell',
  standalone: true,
  imports: [RouterModule],
  templateUrl: './logistics-shell.component.html',
  styleUrl: './logistics-shell.component.scss',
})
export class LogisticsShellComponent {}

export function logisticsHomePath(auth: AuthService): string {
  const canTrips =
    auth.hasPermission(SHIPPING_PERMISSIONS.viewList) ||
    auth.hasPermission(SHIPPING_PERMISSIONS.viewMenu);
  if (canTrips) return '/logistics/trips';
  if (auth.hasPermission(DELIVERY_BILLING_PERMISSIONS.viewMenu) || auth.hasPermission(DELIVERY_BILLING_PERMISSIONS.read)) {
    return '/logistics/billing';
  }
  if (auth.hasPermission(DRIVER_RETURN_PERMISSIONS.viewMenu) || auth.hasPermission(DRIVER_RETURN_PERMISSIONS.read)) {
    return '/logistics/cash-returns';
  }
  if (
    auth.hasPermission(UNIT_RETURN_PERMISSIONS.viewMenu) ||
    auth.hasPermission(UNIT_RETURN_PERMISSIONS.read)
  ) {
    return '/logistics/returns';
  }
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
