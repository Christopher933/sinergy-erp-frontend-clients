import { Routes } from '@angular/router';
import { madereriaRealEstateGuard } from '../../core/guards/madereria-real-estate.guard';
import { permissionGuard } from '../../core/guards/permission.guard';
import { PROPERTY_PERMISSIONS } from './config/permissions.config';

export const PROPERTIES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/properties-list/properties-list.component').then(m => m.PropertiesListComponent),
    canActivate: [madereriaRealEstateGuard, permissionGuard],
    data: {
      permissions: [PROPERTY_PERMISSIONS.viewList]
    }
  },
  {
    // Plano de la manzana con medidas por lado y vista 3D.
    path: 'plan',
    loadComponent: () => import('./pages/lot-plan/lot-plan.component').then(m => m.LotPlanComponent),
    canActivate: [madereriaRealEstateGuard, permissionGuard],
    data: {
      permissions: [PROPERTY_PERMISSIONS.viewList],
      title: 'Plano de lotes'
    }
  }
];
