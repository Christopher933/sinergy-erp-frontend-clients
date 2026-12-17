import { Routes } from '@angular/router';
import { MainLayout } from './layout/main-layout/main-layout';
import { AuthGuard } from './core/guards/auth.guard';
import { LoggedGuard } from './core/guards/logged.guard';
import { AdminGuard } from './core/guards/admin.guard';
import { defaultRouteGuard } from './core/guards/default-route.guard';
import { divinoInventoryGuard } from './core/guards/divino-inventory.guard';
import { settingsAccessGuard } from './features/settings/guards/settings-access.guard';
import { permissionGuard } from './core/guards/permission.guard';
import { INVENTORY_PERMISSIONS, TRANSFER_PERMISSIONS } from './features/inventory/config/permissions.config';
import { SETTINGS_PERMISSIONS } from './features/settings/config/permissions.config';
import { posCobranzaGuard, posEntryRedirectGuard, posVentasGuard } from './core/guards/pos-user-type.guard';

export const routes: Routes = [
  // LOGIN (público)
  {
    path: 'login',
    canActivate: [LoggedGuard],
    loadComponent: () =>
      import('./features/auth/pages/login/login')
        .then(m => m.Login),
  },

  // AUTOFACURA (público, sin JWT ni layout ERP)
  {
    path: 'facturar',
    loadChildren: () =>
      import('./features/self-invoice/self-invoice.routes')
        .then(m => m.SELF_INVOICE_ROUTES),
  },

  // POS - Tomar Orden y Cobrar Orden (pantalla completa, sin layout)
  {
    path: 'pos/pending-orders',
    canActivate: [AuthGuard, divinoInventoryGuard],
    loadComponent: () =>
      import('./features/pos/pages/pending-orders/pending-orders.component')
        .then(m => m.PendingOrdersComponent),
    data: { 
      permission: 'pos:Read',
      title: 'Órdenes Pendientes'
    }
  },
  {
    path: 'pos/payment',
    redirectTo: 'pos/cobranza',
    pathMatch: 'full',
  },

  // APP PROTEGIDA
  {
    path: '',
    component: MainLayout,
    canActivate: [AuthGuard],
    children: [
      {
        path: 'leads',
        loadChildren: () =>
          import('./features/leads/leads.routes')
            .then(m => m.LEADS_ROUTES),
      },
      {
        path: 'customers',
        loadChildren: () =>
          import('./features/customers/customers.routes')
            .then(m => m.CUSTOMERS_ROUTES),
      },
      {
        path: 'crm',
        loadChildren: () =>
          import('./features/crm/crm.routes')
            .then(m => m.CRM_ROUTES),
      },
      {
        path: 'properties',
        loadChildren: () =>
          import('./features/properties/properties.routes')
            .then(m => m.PROPERTIES_ROUTES),
      },
      {
        path: 'contracts',
        loadChildren: () =>
          import('./features/contracts/contracts.routes')
            .then(m => m.CONTRACTS_ROUTES),
      },
      {
        path: 'products',
        canActivate: [permissionGuard],
        loadComponent: () =>
          import('./features/settings/components/product-list/product-list.component')
            .then(m => m.ProductListComponent),
        data: {
          permissions: [SETTINGS_PERMISSIONS.products.viewMenu, 'Product:ViewMenu'],
          permissionMode: 'any',
          title: 'Productos',
        },
      },
      {
        path: 'vendors',
        canActivate: [permissionGuard],
        loadComponent: () =>
          import('./features/settings/components/vendor-list/vendor-list.component')
            .then(m => m.VendorListComponent),
        data: {
          permissions: [
            SETTINGS_PERMISSIONS.vendors.viewMenu,
            'Vendor:ViewMenu',
            SETTINGS_PERMISSIONS.vendors.view,
            'Vendor:Read',
          ],
          permissionMode: 'any',
          title: 'Proveedores',
        },
      },
      {
        path: 'settings/products',
        redirectTo: 'products',
        pathMatch: 'full',
      },
      {
        path: 'settings/vendors',
        redirectTo: 'vendors',
        pathMatch: 'full',
      },
      {
        path: 'settings',
        canActivate: [settingsAccessGuard],
        loadChildren: () =>
          import('./features/rbac-tenant-ui/rbac-tenant-ui.routes')
            .then(m => m.RBAC_TENANT_UI_ROUTES),
      },
      {
        path: 'marketing',
        loadChildren: () =>
          import('./features/marketing/marketing.routes')
            .then(m => m.MARKETING_ROUTES),
      },
      {
        path: 'purchase-orders',
        loadChildren: () =>
          import('./features/purchase-orders/purchase-orders.routes')
            .then(m => m.PURCHASE_ORDERS_ROUTES),
      },
      {
        path: 'inventory',
        canActivate: [divinoInventoryGuard],
        loadChildren: () =>
          import('./features/inventory/inventory.routes')
            .then(m => m.INVENTORY_ROUTES),
      },
      {
        path: 'transfers',
        canActivate: [permissionGuard],
        loadComponent: () =>
          import('./features/inventory/components/transfer-list/transfer-list.component')
            .then(m => m.TransferListComponent),
        data: {
          permissions: [
            TRANSFER_PERMISSIONS.viewMenu,
            TRANSFER_PERMISSIONS.viewList,
            INVENTORY_PERMISSIONS.viewList,
            INVENTORY_PERMISSIONS.transfer,
          ],
          permissionMode: 'any',
          title: 'Transferencias',
        },
      },
      {
        path: 'sales-orders',
        loadChildren: () =>
          import('./features/sales-orders/sales-orders.routes')
            .then(m => m.SALES_ORDERS_ROUTES),
      },
      {
        path: 'quotations',
        canActivate: [divinoInventoryGuard],
        loadChildren: () =>
          import('./features/quotations/quotations.routes')
            .then(m => m.QUOTATIONS_ROUTES),
      },
      {
        path: 'planner',
        loadChildren: () =>
          import('./features/planner/planner.routes').then((m) => m.PLANNER_ROUTES),
      },
      {
        path: 'warehouse-control',
        loadChildren: () =>
          import('./features/warehouse-control/warehouse-control.routes')
            .then(m => m.WAREHOUSE_CONTROL_ROUTES),
      },
      {
        path: 'logistics',
        loadChildren: () =>
          import('./features/logistics/logistics.routes')
            .then(m => m.LOGISTICS_ROUTES),
      },
      {
        path: 'shippings',
        redirectTo: 'logistics/trips',
        pathMatch: 'full',
      },
      {
        path: 'trucks',
        redirectTo: 'logistics/trucks',
        pathMatch: 'full',
      },
      {
        path: 'employees',
        loadChildren: () =>
          import('./features/employees/employees.routes')
            .then(m => m.EMPLOYEES_ROUTES),
      },
      {
        // Portal del chofer (móvil): su envío y el pre-reporte de entregas.
        path: 'driver-portal',
        canActivate: [permissionGuard],
        loadComponent: () =>
          import('./features/logistics/pages/driver-portal/driver-portal.component')
            .then(m => m.DriverPortalComponent),
        data: {
          permissions: ['DriverPortal:ViewMenu', 'DriverPortal:Read'],
          permissionMode: 'any',
          title: 'Mis entregas',
        },
      },
      {
        path: 'employee-portal',
        loadChildren: () =>
          import('./features/employee-portal/employee-portal.routes')
            .then(m => m.EMPLOYEE_PORTAL_ROUTES),
      },
      {
        path: 'pos/ventas',
        canActivate: [divinoInventoryGuard, posVentasGuard],
        loadComponent: () =>
          import('./features/pos/pages/take-order/take-order.component')
            .then(m => m.TakeOrderComponent),
        data: {
          permission: 'pos:Create',
          title: 'POS'
        }
      },
      {
        path: 'pos/cobranza',
        canActivate: [divinoInventoryGuard, posCobranzaGuard],
        loadComponent: () =>
          import('./features/pos/pages/payment/payment.component')
            .then(m => m.PaymentComponent),
        data: {
          permission: 'pos:Update',
          title: 'POS Caja'
        }
      },
      {
        path: 'pos',
        pathMatch: 'full',
        canActivate: [divinoInventoryGuard, posEntryRedirectGuard],
        loadComponent: () =>
          import('./features/pos/pages/pos-home/pos-home.component')
            .then(m => m.POSHomeComponent),
        data: {
          permission: 'pos:ViewMenu',
          title: 'Punto de Venta'
        }
      },
      {
        path: 'zona-norte-reports',
        loadChildren: () =>
          import('./features/zona-norte-reports/zona-norte-reports.routes')
            .then(m => m.ZONA_NORTE_REPORTS_ROUTES),
      },
      {
        path: 'customer-sales-reports',
        loadChildren: () =>
          import('./features/customer-sales-reports/customer-sales-reports.routes')
            .then(m => m.CUSTOMER_SALES_REPORTS_ROUTES),
      },
      {
        path: 'reporte-requerimiento',
        loadChildren: () =>
          import('./features/reports/reports.routes')
            .then(m => m.REPORTS_ROUTES),
      },
      {
        path: 'reports',
        redirectTo: 'reporte-requerimiento',
        pathMatch: 'full',
      },
      {
        path: 'waste',
        loadChildren: () =>
          import('./features/waste/waste.routes')
            .then(m => m.WASTE_ROUTES),
      },
      {
        // Asistente IA central (submódulo ai_assistant; el backend lo vuelve a revisar).
        path: 'assistant',
        loadComponent: () =>
          import('./features/assistant/pages/assistant-page/assistant-page.component')
            .then(m => m.AssistantPageComponent),
        data: { title: 'Asistente IA' },
      },
      {
        path: 'price-updates',
        loadChildren: () =>
          import('./features/price-updates/price-updates.routes')
            .then(m => m.PRICE_UPDATE_ROUTES),
      },
      {
        path: 'accounting',
        loadChildren: () =>
          import('./features/accounting/accounting.routes')
            .then(m => m.ACCOUNTING_ROUTES),
      },
      {
        path: 'goals',
        redirectTo: 'settings/goals',
        pathMatch: 'full',
      },
      {
        path: 'global-discounts',
        redirectTo: 'settings/global-discounts',
        pathMatch: 'full',
      },
      {
        path: 'customer-groups',
        redirectTo: 'settings/customer-groups',
        pathMatch: 'full',
      },
      {
        path: 'madereria-inventory-import',
        redirectTo: 'settings/madereria-inventory-import',
        pathMatch: 'full',
      },

      {
        path: 'service-subscriptions',
        loadChildren: () =>
          import('./features/service-subscriptions/service-subscriptions.routes')
            .then(m => m.SERVICE_SUBSCRIPTION_ROUTES),
      },
      {
        path: 'divino-dashboard',
        loadChildren: () =>
          import('./features/divino-dashboard/divino-dashboard.routes')
            .then(m => m.DIVINO_DASHBOARD_ROUTES),
      },
      {
        path: 'divino-reservation-formats',
        loadChildren: () =>
          import('./features/divino-reservation-formats/divino-reservation-formats.routes')
            .then(m => m.DIVINO_RESERVATION_FORMATS_ROUTES),
      },
      {
        path: '',
        canActivate: [defaultRouteGuard],
        children: []
      },
    ],
  },

  { path: '**', redirectTo: 'login' },
];
