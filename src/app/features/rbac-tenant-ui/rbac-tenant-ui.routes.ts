import { Routes } from '@angular/router';
import { RbacTenantUIComponent } from './rbac-tenant-ui.component';
import { SettingsComponent } from './pages/settings/settings.component';
import { UsersManagementComponent } from './pages/users-management/users-management.component';
import { RolesManagementComponent } from './pages/roles-management/roles-management.component';
import { FiscalConfigurationListComponent } from '../settings/components/fiscal-configuration-list/fiscal-configuration-list.component';
import { PosEquipmentListComponent } from '../settings/components/pos-equipment-list/pos-equipment-list.component';
import { EmailTemplatesListComponent } from '../settings/pages/email-templates-list/email-templates-list.component';
import { MailerConfigurationsListComponent } from '../settings/pages/mailer-configurations-list/mailer-configurations-list.component';
import { GpsTrackingConfigurationsListComponent } from '../settings/pages/gps-tracking-configurations-list/gps-tracking-configurations-list.component';
import { WhatsappSettingsComponent } from '../settings/pages/whatsapp-settings/whatsapp-settings.component';
import { WhatsappIntegrationGuideComponent } from '../settings/pages/whatsapp-integration-guide/whatsapp-integration-guide.component';
import { WHATSAPP_PERMISSIONS } from '../settings/config/whatsapp-permissions.config';
import { NotificationsSettingsComponent } from '../notifications/pages/notifications-settings/notifications-settings.component';
import { NOTIFICATIONS_PERMISSIONS } from '../notifications/config/permissions.config';
import { ExchangeRateSettingsComponent } from '../settings/components/exchange-rate-settings/exchange-rate-settings.component';
import { SalesOrderCreationSettingsComponent } from '../settings/pages/sales-order-creation-settings/sales-order-creation-settings.component';
import { PosSettingsComponent, POS_SETTINGS_PERMISSIONS } from '../settings/pages/pos-settings/pos-settings.component';
import { AiSettingsComponent, AI_SETTINGS_PERMISSIONS } from '../settings/pages/ai-settings/ai-settings.component';
import { DocumentFormatsComponent } from '../settings/pages/document-formats/document-formats.component';
import { ControlDeskProcessSettingsComponent } from '../settings/pages/control-desk-process-settings/control-desk-process-settings.component';
import { BackgroundProcessesComponent } from '../settings/pages/background-processes/background-processes.component';
import { WAREHOUSE_CONTROL_PERMISSIONS } from '../warehouse-control/config/permissions.config';
import { CustomerListSettingsComponent } from '../settings/pages/customer-list-settings/customer-list-settings.component';
import { SALES_ORDER_PERMISSIONS } from '../sales-orders/config/permissions.config';
import { CUSTOMER_PERMISSIONS } from '../customers/config/permissions.config';
import { SystemVersionsComponent } from '../settings/pages/system-versions/system-versions.component';
import { ErrorLogsComponent } from '../settings/pages/error-logs/error-logs.component';
import { SETTINGS_PERMISSIONS } from '../settings/config/permissions.config';
import { permissionGuard } from '../../core/guards/permission.guard';
import { GPS_TRACKING_PERMISSIONS } from '../logistics/config/permissions.config';

export const RBAC_TENANT_UI_ROUTES: Routes = [
  {
    path: '',
    component: RbacTenantUIComponent,
    children: [
      {
        path: '',
        component: SettingsComponent,
        pathMatch: 'full'
      },
      {
        path: 'users',
        component: UsersManagementComponent
      },
      {
        path: 'roles',
        component: RolesManagementComponent
      },
      {
        path: 'vendors',
        redirectTo: '/vendors',
        pathMatch: 'full',
      },
      {
        path: 'warehouses',
        redirectTo: 'fiscal-configurations',
        pathMatch: 'full'
      },
      {
        path: 'fiscal-configurations',
        component: FiscalConfigurationListComponent
      },
      {
        path: 'products',
        redirectTo: '/products',
        pathMatch: 'full',
      },
      {
        path: 'point-of-sale',
        redirectTo: 'pos-configuration',
        pathMatch: 'full'
      },
      {
        path: 'pos-configuration',
        component: PosEquipmentListComponent
      },
      {
        path: 'email-templates',
        component: EmailTemplatesListComponent
      },
      {
        path: 'mailer-configurations',
        component: MailerConfigurationsListComponent
      },
      {
        path: 'gps-tracking',
        component: GpsTrackingConfigurationsListComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [GPS_TRACKING_PERMISSIONS.viewMenu, GPS_TRACKING_PERMISSIONS.read],
          permissionMode: 'any',
          title: 'Rastreo GPS',
        },
      },
      {
        path: 'whatsapp/guide',
        component: WhatsappIntegrationGuideComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [WHATSAPP_PERMISSIONS.viewMenu, WHATSAPP_PERMISSIONS.read],
          permissionMode: 'any',
          title: 'Guía de integración de WhatsApp',
        },
      },
      {
        path: 'whatsapp',
        component: WhatsappSettingsComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [WHATSAPP_PERMISSIONS.viewMenu, WHATSAPP_PERMISSIONS.read],
          permissionMode: 'any',
          title: 'WhatsApp',
        },
      },
      {
        path: 'notifications',
        component: NotificationsSettingsComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [NOTIFICATIONS_PERMISSIONS.viewMenu, NOTIFICATIONS_PERMISSIONS.read],
          permissionMode: 'any',
          title: 'Notificaciones',
        },
      },
      {
        path: 'ai',
        component: AiSettingsComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [AI_SETTINGS_PERMISSIONS.read],
          title: 'Inteligencia artificial',
        },
      },
      {
        path: 'exchange-rates',
        component: ExchangeRateSettingsComponent
      },
      {
        path: 'customer-list',
        component: CustomerListSettingsComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [CUSTOMER_PERMISSIONS.update, CUSTOMER_PERMISSIONS.viewMenu],
          permissionMode: 'any',
          title: 'Clientes',
        },
      },
      {
        path: 'sales-order-creation',
        component: SalesOrderCreationSettingsComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [SALES_ORDER_PERMISSIONS.update, SALES_ORDER_PERMISSIONS.viewMenu],
          permissionMode: 'any',
          title: 'Órdenes de venta',
        },
      },
      {
        path: 'pos',
        component: PosSettingsComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [POS_SETTINGS_PERMISSIONS.update, POS_SETTINGS_PERMISSIONS.read],
          permissionMode: 'any',
          title: 'Punto de venta',
        },
      },
      {
        path: 'background-processes',
        component: BackgroundProcessesComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [SALES_ORDER_PERMISSIONS.viewList, SALES_ORDER_PERMISSIONS.update],
          permissionMode: 'any',
          title: 'Procesos en segundo plano',
        },
      },
      {
        path: 'document-formats',
        component: DocumentFormatsComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [SETTINGS_PERMISSIONS.fiscalConfig.view],
          permissionMode: 'any',
          title: 'Formatos de documentos',
        },
      },
      {
        path: 'control-desk-process',
        component: ControlDeskProcessSettingsComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [WAREHOUSE_CONTROL_PERMISSIONS.read],
          permissionMode: 'any',
          title: 'Proceso de Mesa de Control',
        },
      },
      {
        path: 'versions',
        component: SystemVersionsComponent,
        canActivate: [permissionGuard],
        data: {
          permissions: [
            SETTINGS_PERMISSIONS.systemVersions.viewMenu,
            SETTINGS_PERMISSIONS.systemVersions.view,
          ],
          permissionMode: 'any',
          title: 'Versiones',
        },
      },
      {
        // Solo los errores de esta organización; el servidor valida el acceso (admin o configuración).
        path: 'error-logs',
        component: ErrorLogsComponent,
        data: { title: 'Errores del sistema' },
      },
      {
        path: 'goals',
        loadChildren: () =>
          import('../goals/goals.routes').then((m) => m.GOALS_ROUTES),
      },
      {
        path: 'global-discounts',
        loadChildren: () =>
          import('../global-discounts/global-discounts.routes').then((m) => m.GLOBAL_DISCOUNTS_ROUTES),
      },
      {
        path: 'customer-groups',
        loadChildren: () =>
          import('../customer-groups/customer-groups.routes').then((m) => m.CUSTOMER_GROUPS_ROUTES),
      },
      {
        path: 'madereria-inventory-import',
        loadChildren: () =>
          import('../madereria-inventory-import/madereria-inventory-import.routes').then(
            (m) => m.MADERERIA_INVENTORY_IMPORT_ROUTES
          ),
      }
    ]
  }
];
