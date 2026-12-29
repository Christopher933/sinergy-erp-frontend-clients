import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import {
  ArrowLeftRight,
  Bell,
  Sparkles,
  ClipboardList,
  Workflow,
  ChevronRight,
  Contact,
  FileDown,
  FileText,
  FolderOpen,
  History,
  Bug,
  Landmark,
  LucideAngularModule,
  LucideIconData,
  Mail,
  MessageCircle,
  Monitor,
  Search,
  Send,
  Radio,
  Shield,
  Tag,
  Target,
  UserCog,
  Users,
  Warehouse,
} from 'lucide-angular';
import { AuthService } from '../../../../core/services/auth.service';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { Subscription } from 'rxjs';
import { MADERERIA_INVENTORY_IMPORT_PERMISSIONS } from '../../../madereria-inventory-import/config/permissions.config';
import { GPS_TRACKING_PERMISSIONS } from '../../../logistics/config/permissions.config';
import { WHATSAPP_PERMISSIONS } from '../../../settings/config/whatsapp-permissions.config';
import { NOTIFICATIONS_PERMISSIONS } from '../../../notifications/config/permissions.config';
import { SETTINGS_PERMISSIONS } from '../../../settings/config/permissions.config';
import { SALES_ORDER_PERMISSIONS } from '../../../sales-orders/config/permissions.config';
import { CUSTOMER_PERMISSIONS } from '../../../customers/config/permissions.config';
import { WAREHOUSE_CONTROL_PERMISSIONS } from '../../../warehouse-control/config/permissions.config';

interface SettingsSection {
  id: string;
  title: string;
  description: string;
  icon: LucideIconData;
  route: string;
  permissions: string[];
  /** Solo si el permiso viene en la sesión. No basta con ser administrador de otra organización. */
  requireGranted?: boolean;
  /** Regla propia de visibilidad (reemplaza la de permisos). */
  visible?: () => boolean;
}

interface SettingsGroup {
  id: string;
  title: string;
  /** Un color por grupo (no por opción), para que el menú no se vea revuelto. */
  tone: 'indigo' | 'emerald' | 'amber' | 'sky' | 'slate';
  sections: SettingsSection[];
}

/**
 * Menú principal de Configuración (estructura base: src/app/core/docs/UI_LIST_PAGE_STANDARD.md).
 * Cada grupo es una tarjeta con filas (ícono · título · descripción · ›), como los ajustes de
 * una app: en escritorio dos columnas de grupos; en iPad y celular una columna, filas al dedo.
 */
@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, PageHeaderComponent],
  template: `
    <div class="list-page st-page">
      <app-page-header title="Configuración" subtitle="Usuarios, empresa, comunicación y sistema">
        <label pageActions class="st-search">
          <lucide-icon class="st-search__icon" [img]="Search" [size]="14"></lucide-icon>
          <input
            type="search"
            class="st-search__input"
            [value]="searchQuery()"
            (input)="onSearch($event)"
            placeholder="Buscar configuración…"
            aria-label="Buscar en configuración"
            autocomplete="off" />
        </label>
      </app-page-header>

      <div class="st-body">
        @for (group of visibleGroups(); track group.id) {
          <section class="st-group" [attr.data-tone]="group.tone" [attr.aria-label]="group.title">
            <h2 class="st-group__title">{{ group.title }}</h2>
            <div class="st-group__list">
              @for (section of group.sections; track section.id) {
                <button type="button" class="st-row" (click)="navigateTo(section.route)">
                  <span class="st-row__icon">
                    <lucide-icon [img]="section.icon" [size]="16"></lucide-icon>
                  </span>
                  <span class="st-row__text">
                    <span class="st-row__title">{{ section.title }}</span>
                    <span class="st-row__desc">{{ section.description }}</span>
                  </span>
                  <lucide-icon class="st-row__chev" [img]="ChevronRight" [size]="16"></lucide-icon>
                </button>
              }
            </div>
          </section>
        } @empty {
          <div class="st-empty">
            <p class="st-empty__title">Sin resultados</p>
            <p class="st-empty__sub">
              @if (searchQuery().trim()) {
                No hay opciones que coincidan con «{{ searchQuery().trim() }}».
              } @else {
                No tienes opciones de configuración disponibles.
              }
            </p>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
    }

    /* Dos columnas tipo mampostería: cada grupo cae donde hay espacio (sin huecos). */
    .st-body {
      columns: 2;
      column-gap: 1.25rem;
      max-width: 1280px;
      padding: 1rem 1rem 1.5rem;
    }

    .st-group {
      min-width: 0;
      margin-bottom: 1rem;
      break-inside: avoid;
    }

    .st-group__title {
      margin: 0 0 0.4rem 0.2rem;
      font-size: 0.72rem;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #64748b;
    }

    /* Una tarjeta por grupo; las opciones son filas separadas por una línea fina. */
    .st-group__list {
      overflow: hidden;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      background: #fff;
    }

    .st-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      width: 100%;
      min-height: 56px;
      padding: 0.6rem 0.85rem;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
      transition: background-color 0.12s ease;
    }

    .st-row + .st-row {
      border-top: 1px solid #f1f5f9;
    }

    .st-row:hover {
      background: #f8fafc;
    }

    .st-row:active {
      background: #f1f5f9;
    }

    .st-row:focus-visible {
      outline: 2px solid #a5b4fc;
      outline-offset: -2px;
    }

    .st-row__icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: var(--st-tone-bg);
      color: var(--st-tone-fg);
    }

    .st-row__text {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      gap: 0.1rem;
      min-width: 0;
    }

    .st-row__title {
      font-size: 0.875rem;
      font-weight: 600;
      color: #0f172a;
    }

    .st-row__desc {
      overflow: hidden;
      font-size: 0.75rem;
      line-height: 1.35;
      color: #64748b;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .st-row__chev {
      display: inline-flex;
      flex-shrink: 0;
      color: #cbd5e1;
    }

    .st-row:hover .st-row__chev {
      color: #64748b;
    }

    .st-group[data-tone='indigo'] { --st-tone-bg: #eef2ff; --st-tone-fg: #4f46e5; }
    .st-group[data-tone='emerald'] { --st-tone-bg: #ecfdf5; --st-tone-fg: #047857; }
    .st-group[data-tone='amber'] { --st-tone-bg: #fffbeb; --st-tone-fg: #b45309; }
    .st-group[data-tone='sky'] { --st-tone-bg: #f0f9ff; --st-tone-fg: #0369a1; }
    .st-group[data-tone='slate'] { --st-tone-bg: #f1f5f9; --st-tone-fg: #475569; }

    /* Búsqueda en el header: 28px como los demás filtros. */
    .st-search {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      width: 240px;
      height: 28px;
      padding: 0 0.5rem;
      border: 1px solid #d1d5db;
      border-radius: 6px;
      background: #fff;
      cursor: text;
    }

    .st-search:focus-within {
      border-color: #6366f1;
      box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.15);
    }

    .st-search__icon {
      display: inline-flex;
      flex-shrink: 0;
      color: #94a3b8;
    }

    /* :not(#st-none) + !important: le gana a la regla global de inputs (40px, borde,
       sombra y radio) que dibujaba una segunda caja encima de la búsqueda. */
    .st-search__input:not(#st-none) {
      flex: 1;
      min-width: 0;
      width: auto !important;
      height: 100% !important;
      min-height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      border-radius: 0 !important;
      background: transparent !important;
      color: #1f2937;
      font-size: 0.78rem;
      outline: none;
      box-shadow: none !important;
      appearance: none;
      -webkit-appearance: none;
    }

    .st-search__input::-webkit-search-decoration,
    .st-search__input::-webkit-search-cancel-button {
      -webkit-appearance: none;
    }

    .st-search__input::placeholder {
      color: #94a3b8;
    }

    .st-empty {
      column-span: all;
      padding: 2.5rem 1rem;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      background: #fff;
      text-align: center;
    }

    .st-empty__title {
      margin: 0;
      font-size: 0.95rem;
      font-weight: 600;
      color: #334155;
    }

    .st-empty__sub {
      margin: 0.35rem 0 0;
      font-size: 0.8rem;
      color: #94a3b8;
    }

    /* iPad: una columna de grupos con ancho cómodo; búsqueda de 34px. */
    @media (max-width: 1023px) {
      /* Una columna; aquí Accesos va primero (Empresa solo va primero por el balance de columnas). */
      .st-body {
        display: flex;
        flex-direction: column;
        columns: auto;
        max-width: 720px;
        padding: 0.75rem 1rem 1.5rem;
      }

      .st-search {
        width: 200px;
        height: 34px;
        border-radius: 8px;
      }

      .st-group[data-tone='indigo'] {
        order: -1;
      }
    }

    /* Celular: búsqueda a todo lo ancho debajo del título; filas de 60px. */
    @media (max-width: 640px) {
      :host ::ng-deep .st-page .list-head {
        flex-wrap: wrap;
        padding-block: 0.5rem;
      }

      :host ::ng-deep .st-page .list-head__actions {
        flex: 1 1 100%;
      }

      .st-search {
        width: 100%;
      }

      .st-search__input:not(#st-none) {
        font-size: 16px;
      }

      .st-row {
        min-height: 60px;
      }
    }
  `]
})
export class SettingsComponent implements OnInit, OnDestroy {
  readonly ChevronRight = ChevronRight;
  readonly Search = Search;

  readonly searchQuery = signal('');
  /** Cambia cuando llegan permisos nuevos: los grupos visibles se recalculan. */
  private readonly permissionsTick = signal(0);

  private readonly accessSections: SettingsSection[] = [
    {
      id: 'users',
      title: 'Usuarios',
      description: 'Usuarios, roles asignados y acceso a sucursales',
      icon: Users,
      route: 'users',
      permissions: ['user:ViewMenu']
    },
    {
      id: 'roles',
      title: 'Roles y permisos',
      description: 'Roles personalizados y permisos por módulo',
      icon: Shield,
      route: 'roles',
      permissions: ['role:ViewMenu']
    }
  ];

  private readonly companySections: SettingsSection[] = [
    {
      id: 'fiscal-configurations',
      title: 'Razones sociales y sucursales',
      description: 'RFC, régimen fiscal, certificados, sucursales y almacenes',
      icon: Landmark,
      route: 'fiscal-configurations',
      permissions: ['billing:ViewMenu', 'warehouses:ViewMenu']
    },
    {
      id: 'madereria-inventory-import',
      title: 'Importación de inventario',
      description: 'Productos, precios, costos y lotes desde Excel',
      icon: FileDown,
      route: 'madereria-inventory-import',
      permissions: [MADERERIA_INVENTORY_IMPORT_PERMISSIONS.viewMenu]
    },
    {
      id: 'pos-configuration',
      title: 'Punto de venta',
      description: 'Terminales, cajas y turnos',
      icon: Monitor,
      route: 'pos-configuration',
      permissions: ['pos_configuration:ViewMenu']
    },
    {
      id: 'customer-list',
      title: 'Clientes',
      description: 'Razón social y sucursal con las que abre el listado',
      icon: Contact,
      route: 'customer-list',
      permissions: [CUSTOMER_PERMISSIONS.update, CUSTOMER_PERMISSIONS.viewMenu],
    },
    {
      id: 'sales-order-creation',
      title: 'Órdenes de venta',
      description: 'Campos visibles, obligatorios y valores por defecto',
      icon: ClipboardList,
      route: 'sales-order-creation',
      permissions: [SALES_ORDER_PERMISSIONS.update, SALES_ORDER_PERMISSIONS.viewMenu],
    },
    {
      id: 'background-processes',
      title: 'Procesos en segundo plano',
      description: 'Lo que el sistema hace solo (surtir órdenes en espera) y su bitácora',
      icon: Workflow,
      route: 'background-processes',
      permissions: [SALES_ORDER_PERMISSIONS.viewList, SALES_ORDER_PERMISSIONS.update],
    },
    {
      id: 'pos-settings',
      title: 'Punto de venta',
      description: 'Pesar productos con báscula',
      icon: Monitor,
      route: 'pos',
      permissions: ['settings:ViewMenu'],
    },
    {
      id: 'document-formats',
      title: 'Formatos de documentos',
      description: 'Cómo imprime cada razón social sus remisiones',
      icon: FileText,
      route: 'document-formats',
      permissions: ['FiscalConfiguration:Read'],
    },
    {
      id: 'control-desk-process',
      title: 'Proceso de Mesa de Control',
      description: 'Envíos, inicio de armado, resguardo y tiempo real',
      icon: Warehouse,
      route: 'control-desk-process',
      permissions: [WAREHOUSE_CONTROL_PERMISSIONS.read],
    },
    {
      id: 'exchange-rates',
      title: 'Tipo de cambio',
      description: 'Tipo de cambio diario USD/MXN',
      icon: ArrowLeftRight,
      route: 'exchange-rates',
      permissions: ['exchangerate:ViewMenu', 'exchangerate:Read', 'exchangerate:Update']
    },
    {
      id: 'goals',
      title: 'Metas',
      description: 'Metas de venta por sucursal y comisión del reporte',
      icon: Target,
      route: 'goals',
      permissions: ['goals:ViewMenu', 'goals:Read']
    },
    {
      id: 'global-discounts',
      title: 'Descuentos globales',
      description: 'Descuentos de orden para el POS (porcentaje o monto)',
      icon: Tag,
      route: 'global-discounts',
      permissions: ['global_discounts:ViewMenu', 'global_discounts:Read', 'globalDiscount:ViewMenu', 'globalDiscount:Read']
    },
    {
      id: 'customer-groups',
      title: 'Grupos de clientes',
      description: 'Catálogo de grupos de clientes',
      icon: FolderOpen,
      route: 'customer-groups',
      permissions: ['CustomerGroup:ViewMenu']
    }
  ];

  private readonly communicationSections: SettingsSection[] = [
    {
      id: 'email-templates',
      title: 'Plantillas de correo',
      description: 'Plantillas para notificaciones y envíos',
      icon: Mail,
      route: 'email-templates',
      permissions: [
        'email-templates:ViewMenu',
        'email-templates:Read',
        'email-templates:Create',
        'email-templates:Update',
        'email-templates:Delete',
        'emailtemplates:ViewMenu',
        'email_templates:Read',
        'email_templates:Create',
        'email_templates:Update',
        'email_templates:Delete'
      ]
    },
    {
      id: 'mailer-configurations',
      title: 'Envío de correo',
      description: 'Proveedor de envío (Resend) y cuenta activa',
      icon: Send,
      route: 'mailer-configurations',
      permissions: []
    },
    {
      id: 'gps-tracking',
      title: 'Rastreo GPS',
      description: 'Cuenta de 3D Tracking para ubicar los camiones',
      icon: Radio,
      route: 'gps-tracking',
      permissions: [GPS_TRACKING_PERMISSIONS.viewMenu, GPS_TRACKING_PERMISSIONS.read],
      requireGranted: true,
    },
    {
      id: 'whatsapp',
      title: 'WhatsApp',
      description: 'Conecta el WhatsApp de tu empresa con un código QR',
      icon: MessageCircle,
      route: 'whatsapp',
      permissions: [WHATSAPP_PERMISSIONS.viewMenu, WHATSAPP_PERMISSIONS.read],
      requireGranted: true,
    },
    {
      id: 'ai',
      title: 'Inteligencia artificial',
      description: 'Proveedor y llave de IA (leer licencias de choferes)',
      icon: Sparkles,
      route: 'ai',
      permissions: ['settings:ViewMenu'],
    },
    {
      id: 'notifications',
      title: 'Notificaciones',
      description: 'Recordatorios de pago vencido por WhatsApp y correo',
      icon: Bell,
      route: 'notifications',
      permissions: [NOTIFICATIONS_PERMISSIONS.viewMenu, NOTIFICATIONS_PERMISSIONS.read],
      requireGranted: true,
    }
  ];

  private readonly systemSections: SettingsSection[] = [
    {
      id: 'versions',
      title: 'Versiones',
      description: 'Cambios publicados en cada actualización',
      icon: History,
      route: 'versions',
      permissions: [
        SETTINGS_PERMISSIONS.systemVersions.viewMenu,
        SETTINGS_PERMISSIONS.systemVersions.view,
      ],
      requireGranted: true,
    },
    {
      id: 'error-logs',
      title: 'Errores del sistema',
      description: 'Fallas del servidor en esta organización: cuándo, quién y dónde',
      icon: Bug,
      route: 'error-logs',
      permissions: [],
      // Igual que el servidor: administradores o quien administra configuración o roles.
      visible: () =>
        this.authService.hasAnyAdminRole() ||
        this.authService.hasGrantedPermission('error_logs:Read') ||
        this.authService.hasGrantedPermission('settings:Update') ||
        this.authService.hasGrantedPermission('roles:Update'),
    }
  ];

  /** Portal de empleado: solo para usuarios empleado. */
  private readonly employeePortal: SettingsSection = {
    id: 'employee-portal',
    title: 'Portal de empleado',
    description: 'Tu información, vacaciones y solicitudes de ausencia',
    icon: UserCog,
    route: '/employee-portal',
    permissions: [],
  };

  readonly visibleGroups = computed<SettingsGroup[]>(() => {
    this.permissionsTick();
    const groups: SettingsGroup[] = [
      // Empresa primero: es el grupo más largo y llena la columna izquierda; el resto
      // se acomoda a la derecha (columnas balanceadas, sin huecos).
      { id: 'company', title: 'Empresa', tone: 'emerald', sections: this.companySections },
      { id: 'access', title: 'Accesos y permisos', tone: 'indigo', sections: this.accessSections },
      {
        id: 'portal',
        title: 'Mi portal',
        tone: 'amber',
        sections: this.authService.isEmployeeUser() ? [this.employeePortal] : [],
      },
      { id: 'communication', title: 'Comunicación', tone: 'sky', sections: this.communicationSections },
      { id: 'system', title: 'Sistema', tone: 'slate', sections: this.systemSections },
    ];
    return groups
      .map((group) => ({
        ...group,
        sections: group.sections.filter(
          (section) =>
            (section.id === 'employee-portal' || this.hasAccess(section)) &&
            this.matchesSearch(section.title, section.description),
        ),
      }))
      .filter((group) => group.sections.length > 0);
  });

  private permissionsSubscription?: Subscription;

  constructor(
    private router: Router,
    private activatedRoute: ActivatedRoute,
    public authService: AuthService,
  ) {}

  ngOnInit(): void {
    this.permissionsSubscription = this.authService.permissions$.subscribe(() => {
      this.permissionsTick.update((n) => n + 1);
    });
  }

  ngOnDestroy(): void {
    this.permissionsSubscription?.unsubscribe();
  }

  onSearch(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  /** ¿El usuario puede entrar a la sección? */
  hasAccess(section: SettingsSection): boolean {
    if (section.visible) {
      return section.visible();
    }
    if (section.requireGranted) {
      return (section.permissions ?? []).some((permission) =>
        this.authService.hasGrantedPermission(permission)
      );
    }
    if (this.authService.hasAdminRole()) {
      return true;
    }
    if (!section.permissions || section.permissions.length === 0) {
      return true;
    }
    return section.permissions.some(permission => this.authService.hasPermission(permission));
  }

  navigateTo(route: string): void {
    if (route.startsWith('/')) {
      this.router.navigateByUrl(route);
      return;
    }
    this.router.navigate([route], { relativeTo: this.activatedRoute });
  }

  private matchesSearch(title: string, description: string): boolean {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return true;
    return title.toLowerCase().includes(q) || description.toLowerCase().includes(q);
  }
}
