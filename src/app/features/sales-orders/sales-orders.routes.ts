import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { SALES_ORDER_PERMISSIONS } from './config/permissions.config';

export const SALES_ORDERS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => 
      import('./pages/sales-order-list/sales-order-list.component')
        .then(m => m.SalesOrderListComponent),
    canActivate: [permissionGuard],
    data: { 
      permissions: [SALES_ORDER_PERMISSIONS.viewList],
      title: 'Órdenes de Venta'
    }
  },
  {
    // Chat con IA: texto, voz y capturas → borrador revisado → alta normal de la orden.
    path: 'ai',
    loadComponent: () =>
      import('./pages/sales-order-ai/sales-order-ai.component')
        .then(m => m.SalesOrderAiComponent),
    canActivate: [permissionGuard],
    data: {
      permissions: [SALES_ORDER_PERMISSIONS.create],
      title: 'Crear orden con IA'
    }
  },
  {
    path: 'create',
    loadComponent: () => 
      import('./pages/sales-order-form/sales-order-form.component')
        .then(m => m.SalesOrderFormComponent),
    canActivate: [permissionGuard],
    data: { 
      permissions: [SALES_ORDER_PERMISSIONS.create],
      title: 'Crear Orden de Venta'
    }
  },
  {
    // Las líneas se editan en el diálogo de detalle (igual que OC). No abrir formulario de página.
    path: ':id/edit',
    redirectTo: '',
    pathMatch: 'full',
  }
];
