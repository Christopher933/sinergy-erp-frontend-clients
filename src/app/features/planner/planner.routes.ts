import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { PLANNER_PERMISSIONS } from './config/permissions.config';

export const PLANNER_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/planner-board/planner-board.component').then((m) => m.PlannerBoardComponent),
    canActivate: [permissionGuard],
    data: {
      permissions: [PLANNER_PERMISSIONS.read, PLANNER_PERMISSIONS.viewMenu],
      permissionMode: 'any',
      title: 'Planificador',
    },
  },
];
