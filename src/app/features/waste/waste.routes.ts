import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { WASTE_PERMISSIONS } from './config/permissions.config';

export const WASTE_ROUTES: Routes = [
  {
    path: '',
    canActivate: [permissionGuard],
    loadComponent: () =>
      import('./pages/waste-list/waste-list.component').then((m) => m.WasteListComponent),
    data: {
      permissions: [WASTE_PERMISSIONS.viewMenu, WASTE_PERMISSIONS.read],
      permissionMode: 'any',
      title: 'Mermas',
    },
  },
];
