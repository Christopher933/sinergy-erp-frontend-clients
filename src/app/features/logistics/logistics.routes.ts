import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router, Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { AuthService } from '../../core/services/auth.service';
import { INVENTORY_PERMISSIONS, TRANSFER_PERMISSIONS } from '../inventory/config/permissions.config';
import {
  DELIVERY_BILLING_PERMISSIONS,
  DRIVER_RETURN_PERMISSIONS,
  GPS_TRACKING_PERMISSIONS,
  ROUTE_PERMISSIONS,
  SHIPPING_PERMISSIONS,
  TRUCK_PERMISSIONS,
  UNIT_RETURN_PERMISSIONS,
} from './config/permissions.config';
import {
  LogisticsEntryComponent,
  LogisticsShellComponent,
  logisticsHomePath,
} from './layout/logistics-shell.component';

export const logisticsHomeGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return router.parseUrl(logisticsHomePath(auth));
};

/** Donde Caja también recibe al chofer, el retorno se trabaja por día y en dos pasos. */
const returnsWithCash: CanMatchFn = () => inject(AuthService).hasPermission(DRIVER_RETURN_PERMISSIONS.read);

export const LOGISTICS_ROUTES: Routes = [
  {
    path: '',
    component: LogisticsShellComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        canActivate: [logisticsHomeGuard],
        component: LogisticsEntryComponent,
      },
      // Dashboard y Viajes se unieron en "Logística" (lista + calendario). La ruta
      // `dashboard` se conserva como redirección (Angular mantiene los query params).
      {
        path: 'dashboard',
        redirectTo: 'trips',
        pathMatch: 'full',
      },
      {
        path: 'trips',
        loadComponent: () =>
          import('./pages/logistics-board/logistics-board.component').then(
            (m) => m.LogisticsBoardComponent,
          ),
        canActivate: [permissionGuard],
        data: {
          permissions: [SHIPPING_PERMISSIONS.viewList, SHIPPING_PERMISSIONS.viewMenu],
          permissionMode: 'any',
          title: 'Logística',
        },
      },
      {
        path: 'transfers',
        redirectTo: '/transfers',
      },
      {
        path: 'tracking',
        loadComponent: () =>
          import('./pages/gps-tracking/gps-tracking.component').then((m) => m.GpsTrackingComponent),
        canActivate: [permissionGuard],
        data: {
          permissions: [GPS_TRACKING_PERMISSIONS.viewMenu, GPS_TRACKING_PERMISSIONS.read],
          permissionMode: 'any',
          title: 'Rastreo GPS',
        },
      },
      {
        path: 'shippings',
        redirectTo: 'trips',
        pathMatch: 'full',
      },
      {
        path: 'transfer-process',
        loadComponent: () =>
          import('./pages/transfer-process/transfer-process.component').then(
            (m) => m.TransferProcessComponent,
          ),
        canActivate: [permissionGuard],
        data: {
          permissions: [
            INVENTORY_PERMISSIONS.viewList,
            INVENTORY_PERMISSIONS.viewMenu,
            INVENTORY_PERMISSIONS.transfer,
            TRANSFER_PERMISSIONS.viewList,
            TRANSFER_PERMISSIONS.viewMenu,
            SHIPPING_PERMISSIONS.viewList,
            SHIPPING_PERMISSIONS.viewMenu,
          ],
          permissionMode: 'any',
          title: 'Instrucciones',
        },
      },
      {
        path: 'routes',
        loadComponent: () =>
          import('./pages/logistics-routes-page/logistics-routes-page.component').then(
            (m) => m.LogisticsRoutesPageComponent,
          ),
        canActivate: [permissionGuard],
        data: {
          permissions: [ROUTE_PERMISSIONS.viewMenu, ROUTE_PERMISSIONS.viewList, 'sales_orders:Update'],
          permissionMode: 'any',
          title: 'Rutas',
        },
      },
      {
        path: 'returns',
        canMatch: [returnsWithCash],
        loadComponent: () =>
          import('./pages/driver-returns/driver-returns.component').then((m) => m.DriverReturnsComponent),
        canActivate: [permissionGuard],
        data: { permissions: [DRIVER_RETURN_PERMISSIONS.read], title: 'Retorno de unidad' },
      },
      {
        path: 'returns',
        loadComponent: () =>
          import('./pages/unit-returns/unit-returns.component').then((m) => m.UnitReturnsComponent),
        canActivate: [permissionGuard],
        data: {
          permissions: [UNIT_RETURN_PERMISSIONS.viewMenu, UNIT_RETURN_PERMISSIONS.read],
          permissionMode: 'any',
          title: 'Retorno de unidad',
        },
      },
      {
        path: 'billing',
        loadComponent: () =>
          import('./pages/delivery-billing/delivery-billing.component').then((m) => m.DeliveryBillingComponent),
        canActivate: [permissionGuard],
        data: {
          permissions: [DELIVERY_BILLING_PERMISSIONS.viewMenu, DELIVERY_BILLING_PERMISSIONS.read],
          permissionMode: 'any',
          title: 'Facturación de envíos',
        },
      },
      {
        // Era una sección aparte; ahora es un paso de Retorno de unidad.
        path: 'cash-returns',
        redirectTo: 'returns',
        pathMatch: 'full',
      },
      {
        path: 'trucks',
        loadComponent: () =>
          import('./pages/trucks-list/trucks-list.component').then((m) => m.TrucksListComponent),
        canActivate: [permissionGuard],
        data: {
          permissions: [TRUCK_PERMISSIONS.viewList, TRUCK_PERMISSIONS.viewMenu],
          permissionMode: 'any',
          title: 'Flota y remolques',
        },
      },
      {
        path: 'drivers',
        loadComponent: () =>
          import('./pages/drivers-list/drivers-list.component').then((m) => m.DriversListComponent),
        canActivate: [permissionGuard],
        data: {
          permissions: [SHIPPING_PERMISSIONS.viewList, SHIPPING_PERMISSIONS.viewMenu],
          permissionMode: 'any',
          title: 'Choferes',
        },
      },
    ],
  },
];
