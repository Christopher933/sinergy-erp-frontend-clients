import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { INVENTORY_ADJUSTMENT_PERMISSIONS, INVENTORY_PERMISSIONS } from './config/permissions.config';

export const INVENTORY_ROUTES: Routes = [
  {
    path: 'audits',
    loadComponent: () =>
      import('./components/audit-list/audit-list.component')
        .then(m => m.AuditListComponent),
    canActivate: [permissionGuard],
    data: {
      permissions: [
        INVENTORY_PERMISSIONS.viewList,
        INVENTORY_PERMISSIONS.count,
        INVENTORY_PERMISSIONS.authorize,
      ],
      permissionMode: 'any',
      title: 'Auditorías de inventario'
    }
  },
  {
    path: 'adjustments',
    loadComponent: () =>
      import('./components/adjustment-list/adjustment-list.component')
        .then(m => m.AdjustmentListComponent),
    canActivate: [permissionGuard],
    data: {
      permissions: [
        INVENTORY_ADJUSTMENT_PERMISSIONS.read,
        INVENTORY_ADJUSTMENT_PERMISSIONS.create,
        INVENTORY_ADJUSTMENT_PERMISSIONS.authorize,
      ],
      permissionMode: 'any',
      title: 'Ajustes de inventario'
    }
  },
  {
    path: 'transfers',
    redirectTo: '/transfers',
  },
  {
    path: 'existencia',
    loadComponent: () =>
      import('./components/inventory-stock-flow/inventory-stock-flow.component')
        .then(m => m.InventoryStockFlowComponent),
    canActivate: [permissionGuard],
    data: {
      permissions: [INVENTORY_PERMISSIONS.stockFlow, INVENTORY_PERMISSIONS.viewList],
      permissionMode: 'any',
      title: 'Existencia de inventarios'
    }
  },
  {
    path: '',
    loadComponent: () =>
      import('./components/inventory-batch-list/inventory-batch-list.component')
        .then(m => m.InventoryBatchListComponent),
    canActivate: [permissionGuard],
    data: {
      permissions: [INVENTORY_PERMISSIONS.viewList],
      title: 'Inventario'
    },
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'totalizado' },
      {
        path: 'lotes',
        loadComponent: () =>
          import('./components/inventory-batches-view/inventory-batches-view.component')
            .then(m => m.InventoryBatchesViewComponent),
        data: { title: 'Inventario' },
      },
      {
        path: 'totalizado',
        loadComponent: () =>
          import('./components/inventory-summary-view/inventory-summary-view.component')
            .then(m => m.InventorySummaryViewComponent),
        data: { title: 'Inventario totalizado' },
      },
      {
        path: 'sucursal',
        loadComponent: () =>
          import('./components/inventory-branch-report/inventory-branch-report.component')
            .then(m => m.InventoryBranchReportComponent),
        data: { title: 'Inventario por sucursal' },
      },
    ],
  },
];
