import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { GENERAL_LEDGER_PERMISSIONS } from './config/permissions.config';

export const GENERAL_LEDGER_ROUTES: Routes = [
  {
    path: '',
    canActivate: [permissionGuard],
    data: { permissions: [GENERAL_LEDGER_PERMISSIONS.read] },
    loadComponent: () => import('./pages/ledger-page/ledger-page.component').then((m) => m.LedgerPageComponent),
    children: [
      { path: '', redirectTo: 'polizas', pathMatch: 'full' },
      {
        path: 'polizas',
        loadComponent: () => import('./pages/entries/entries.component').then((m) => m.EntriesComponent),
        data: { title: 'Pólizas' },
      },
      {
        path: 'cierre',
        loadComponent: () => import('./pages/closing/closing.component').then((m) => m.ClosingComponent),
        data: { title: 'Cierre del mes' },
      },
      {
        path: 'facturas-recibidas',
        loadComponent: () => import('./pages/received/received.component').then((m) => m.ReceivedComponent),
        data: { title: 'Facturas recibidas' },
      },
      {
        path: 'guia',
        loadComponent: () => import('./pages/guide/guide.component').then((m) => m.GuideComponent),
        data: { title: 'Cómo funciona la contabilidad' },
      },
      {
        path: 'estado-de-resultados',
        loadComponent: () =>
          import('./pages/income-statement/income-statement.component').then((m) => m.IncomeStatementComponent),
        data: { title: 'Estado de resultados' },
      },
      {
        path: 'balance-general',
        loadComponent: () => import('./pages/balance-sheet/balance-sheet.component').then((m) => m.BalanceSheetComponent),
        data: { title: 'Balance general' },
      },
      {
        path: 'balanza',
        loadComponent: () => import('./pages/trial-balance/trial-balance.component').then((m) => m.TrialBalanceComponent),
        data: { title: 'Balanza de comprobación' },
      },
      {
        path: 'iva',
        loadComponent: () => import('./pages/vat/vat.component').then((m) => m.VatComponent),
        data: { title: 'IVA' },
      },
      {
        path: 'cuentas',
        loadComponent: () => import('./pages/accounts/accounts.component').then((m) => m.AccountsComponent),
        data: { title: 'Catálogo de cuentas' },
      },
      {
        path: 'configuracion',
        loadComponent: () =>
          import('./pages/ledger-settings/ledger-settings.component').then((m) => m.LedgerSettingsComponent),
        data: { title: 'Configuración contable' },
      },
    ],
  },
];
