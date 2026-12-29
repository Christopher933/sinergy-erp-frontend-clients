import { CommonModule } from '@angular/common';
import { RealtimeService } from '../../services/realtime.service';
import { ToastService } from '../../services/toast.service';
import { Component, ElementRef, HostBinding, HostListener, OnDestroy, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { PwaInstallService } from '../../services/pwa-install.service';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import {
  LucideAngularModule,
  Home,
  Users,
  CreditCard,
  Bell,
  Settings,
  LogOut,
  Download,
  Printer,
  FileText,
  MapPin,
  FileCheck,
  DollarSign,
  Megaphone,
  LandPlot,
  ShoppingCart,
  Package,
  PackagePlus,
  ShoppingBag,
  Monitor,
  ChevronLeft,
  ChevronRight,
  Pin,
  PinOff,
  LayoutDashboard,
  X,
  Landmark,
  Banknote,
  UserCog,
  Truck,
  ArrowLeftRight,
  Trash2,
  ClipboardCheck,
  CalendarDays,
  Phone,
  Repeat,
  Building2,
  Boxes,
  Tags,
  PackageCheck,
  ReceiptText,
  ChevronDown,
  Search,
  Receipt,
  Warehouse,
  ChartColumn,
  Sparkles,
  BookOpenText,
  NotebookText,
  ListTree,
  SlidersHorizontal,
} from 'lucide-angular';
import {
  DIVINO_SUITE_ORGANIZATION_IDS,
  divinoSuiteBrand,
  MADERERIA_ZONA_NORTE_ORGANIZATION_ID,
  VERDULERIA_ORGANIZATION_ID,
} from '../../config/organizations.constants';
import { SUBMODULES } from '../../config/submodules';
import { VEXIA_TENANT_ID } from '../../../features/service-subscriptions/config/service-subscription.constants';
import { SERVICE_SUBSCRIPTION_PERMISSIONS } from '../../../features/service-subscriptions/config/permissions.config';
import { DIVINO_DASHBOARD_PERMISSIONS } from '../../../features/divino-dashboard/config/permissions.config';
import { DIVINO_RESERVATION_FORMAT_PERMISSIONS } from '../../../features/divino-reservation-formats/config/permissions.config';
import { AuthService } from '../../services/auth.service';
import { SidebarService } from '../../services/sidebar.service';
import { PERMISSIONS } from '../../config/permissions.config';
import { PosReceiptPrintService } from '../../../features/pos/services/pos-receipt-print.service';
import { MatDialog } from '@angular/material/dialog';
import {
  POS_PRINTER_DIALOG_CONFIG,
  PosPrinterSettingsDialogComponent,
} from '../../../features/pos/components/pos-printer-settings-dialog/pos-printer-settings-dialog.component';
import { PrinterInstallGuideComponent } from '../../../features/pos/components/printer-install-guide/printer-install-guide.component';
import { detectDesktopOs, poluxInstallerFileName, poluxInstallerUrl, qzDownloadUrl } from '../../../features/pos/utils/qz-install.util';
import { isPassPrntDevice } from '../../../features/pos/utils/passprnt.util';

import { canShowSettings } from '../../../features/settings/guards/settings-access.guard';
import { ExchangeRateService } from '../../services/exchange-rate.service';
import { PolluxBrandTextComponent } from '../pollux-brand-text/pollux-brand-text.component';
import { Subscription } from 'rxjs';
import { SpecialOrderSalesService } from '../../../features/purchase-orders/services/special-order-sales.service';
import { BackorderNoticeService } from '../../../features/sales-orders/services/backorder-notice.service';
import { SalesOrderService } from '../../../features/sales-orders/services/sales-order.service';

interface MenuItem {
  label: string;
  icon?: any;
  route: string;
  id: string;
  permission?: string;
  /** Si se define, basta con tener uno de estos permisos. */
  permissions?: string[];
  /** Si se define, el ítem solo se muestra para este tenant. */
  /** Solo para estas organizaciones (una o varias). */
  tenantId?: string | readonly string[];
  /** Organizaciones que no deben ver este ítem. */
  hiddenForOrganizationIds?: readonly string[];
  /** Se oculta si la organización tiene prendido este submódulo (ej. Vender sin inventario oculta Almacén). */
  hiddenWithFeature?: string;
  /** Solo se muestra si la organización tiene prendido este submódulo. */
  requiresFeature?: string;
  /** false = activo en rutas hijas (p. ej. /inventory/lotes). Default true. */
  exact?: boolean;
  /** Nombre corto dentro de su grupo (p. ej. Inventario → "Existencias"). */
  subLabel?: string;
}

/** Grupo que se expande dentro de una sección (p. ej. Ventas → Cotizaciones, Órdenes de venta). */
interface MenuGroupDef {
  group: string;
  label: string;
  icon: any;
  itemIds: string[];
}

interface MenuSection {
  id: string;
  title: string;
  /** Id de ítem suelto o grupo. */
  entries: (string | MenuGroupDef)[];
}

type VisibleMenuEntry =
  | { kind: 'item'; id: string; item: MenuItem }
  | { kind: 'group'; id: string; label: string; icon: any; items: MenuItem[] };

interface VisibleMenuSection {
  id: string;
  title: string;
  entries: VisibleMenuEntry[];
}

const MENU_SECTIONS: MenuSection[] = [
  {
    id: 'commercial',
    title: 'Comercial',
    entries: [
      'menu-ai-assistant',
      'menu-leads',
      'menu-customers',
      'menu-crm',
      'menu-properties',
      'menu-contracts',
      'menu-service-subscriptions',
      { group: 'sales', label: 'Ventas', icon: Receipt, itemIds: ['menu-quotations', 'menu-sales-orders'] },
      { group: 'purchases', label: 'Compras', icon: ShoppingCart, itemIds: ['menu-purchase-orders', 'menu-vendors'] },
      { group: 'pos', label: 'Punto de venta', icon: Monitor, itemIds: ['menu-pos', 'menu-pos-cobranza'] },
    ],
  },
  {
    id: 'operation',
    title: 'Operación',
    entries: [
      // Almacén: lo que pasa dentro de la bodega (inventario, transferencias, mermas y surtido en Mesa de Control).
      { group: 'warehouse', label: 'Almacén', icon: Warehouse, itemIds: ['menu-inventory', 'menu-inventory-adjustments', 'menu-transfers', 'menu-waste', 'menu-warehouse-control'] },
      {
        group: 'logistics',
        label: 'Logística',
        icon: Truck,
        // Solo lo del día a día; Rastreo, Flota, Choferes, Rutas e Instrucciones están en las pestañas de Logística.
        itemIds: ['menu-logistics-trips', 'menu-planner', 'menu-logistics-billing', 'menu-logistics-returns'],
      },
      { group: 'catalog', label: 'Catálogo', icon: Tags, itemIds: ['menu-products', 'menu-price-update', 'menu-purchase-costs'] },
    ],
  },
  {
    id: 'accounting',
    title: 'Finanzas',
    entries: [
      'menu-accounting',
      {
        group: 'general-ledger',
        label: 'Contabilidad',
        icon: BookOpenText,
        itemIds: ['menu-ledger-entries', 'menu-ledger-statement', 'menu-ledger-accounts', 'menu-ledger-settings'],
      },
    ],
  },
  {
    id: 'reports',
    title: 'Análisis',
    entries: [
      {
        group: 'reports',
        label: 'Reportes',
        icon: ChartColumn,
        itemIds: [
          'menu-reporte-requerimiento',
          'menu-marketing',
          'menu-zona-norte',
          'menu-customer-sales-report',
          'menu-divino-dashboard',
          'menu-divino-reservation-formats',
        ],
      },
    ],
  },
  {
    id: 'admin',
    title: 'Administración',
    entries: ['menu-employees', 'menu-settings'],
  },
];

/** Para buscar sin acentos ni mayúsculas. */
function normalizeMenuText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

@Component({
  selector: 'app-sidebar',
  imports: [CommonModule, RouterModule, LucideAngularModule, PolluxBrandTextComponent, PrinterInstallGuideComponent],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
})
export class Sidebar implements OnInit, OnDestroy {
  isCollapsed = signal(false);
  isMobileOpen = signal(false);
  /** Abierto temporalmente por hover/foco, flotando sobre el contenido. */
  isPeeking = signal(false);
  todayUsdMxnRate = signal<number | null>(null);
  /** Impresora de tickets (QZ Tray): solo usuarios de POS en computadora Windows/Mac. */
  readonly showPrinterConnector = signal(false);
  readonly printerState = signal<'checking' | 'ready' | 'missing'>('checking');
  readonly printerHelpOpen = signal(false);
  readonly printerOs = detectDesktopOs();
  /** Celular o tableta: el ticket sale por Star PassPRNT (sin QZ Tray). */
  readonly printerPassPrnt = isPassPrntDevice();
  visibleMenuSections = signal<VisibleMenuSection[]>([]);
  /** Grupos abiertos; el de la página actual se abre solo. */
  readonly openGroups = signal<ReadonlySet<string>>(new Set());
  /** Ruta actual (signal) para marcar el grupo activo. */
  private readonly currentUrl = signal('');
  readonly menuQuery = signal('');
  /** Con texto en el buscador: lista plana de opciones que coinciden. */
  readonly menuResults = computed(() => {
    const query = normalizeMenuText(this.menuQuery().trim());
    if (!query) return [];
    const results: { item: MenuItem; group: string | null }[] = [];
    for (const section of this.visibleMenuSections()) {
      for (const entry of section.entries) {
        const items = entry.kind === 'item' ? [entry.item] : entry.items;
        const group = entry.kind === 'group' ? entry.label : null;
        for (const item of items) {
          const text = normalizeMenuText(`${item.label} ${item.subLabel ?? ''} ${group ?? ''} ${section.title}`);
          if (text.includes(query)) results.push({ item, group });
        }
      }
    }
    return results;
  });

  private permissionsSubscription?: Subscription;
  private routerSubscription?: Subscription;
  private railTipEl: HTMLDivElement | null = null;
  private railTipShowTimer?: ReturnType<typeof setTimeout>;
  private railTipHideTimer?: ReturnType<typeof setTimeout>;
  private peekOpenTimer?: ReturnType<typeof setTimeout>;
  private peekCloseTimer?: ReturnType<typeof setTimeout>;

  /** Espera antes de abrir: cruzar el menú con el mouse no lo despliega. */
  private static readonly PEEK_OPEN_DELAY = 140;
  /** Gracia al salir: si el mouse se pasa tantito, no se cierra de golpe. */
  private static readonly PEEK_CLOSE_DELAY = 450;

  menu: MenuItem[] = [
    {
      label: 'Asistente IA',
      route: '/assistant',
      icon: Sparkles,
      id: 'menu-ai-assistant',
      requiresFeature: SUBMODULES.aiAssistant,
    },
    {
      label: 'Leads',
      route: '/leads',
      icon: Users,
      id: 'menu-leads',
      permission: PERMISSIONS.leads.viewMenu
    },
    {
      label: 'Clientes',
      route: '/customers',
      icon: CreditCard,
      id: 'menu-customers',
      permission: PERMISSIONS.customers.viewMenu
    },
    {
      label: 'CRM',
      route: '/crm',
      icon: Phone,
      id: 'menu-crm',
      permission: PERMISSIONS.customers.viewMenu
    },
    {
      label: 'Lotes',
      route: '/properties',
      icon: LandPlot,
      id: 'menu-properties',
      permission: PERMISSIONS.properties.viewMenu,
      hiddenForOrganizationIds: [MADERERIA_ZONA_NORTE_ORGANIZATION_ID],
    },
    {
      label: 'Contratos',
      route: '/contracts',
      icon: FileCheck,
      id: 'menu-contracts',
      exact: false,
      permission: PERMISSIONS.contracts.viewMenu,
      hiddenForOrganizationIds: [MADERERIA_ZONA_NORTE_ORGANIZATION_ID],
    },
    {
      label: 'Suscripciones',
      route: '/service-subscriptions',
      icon: Repeat,
      id: 'menu-service-subscriptions',
      permission: SERVICE_SUBSCRIPTION_PERMISSIONS.viewMenu,
      tenantId: VEXIA_TENANT_ID,
    },
    {
      label: 'Órdenes de Compra',
      route: '/purchase-orders',
      icon: ShoppingCart,
      id: 'menu-purchase-orders',
      permission: PERMISSIONS.purchaseOrders.viewMenu
    },
    {
      label: 'Proveedores',
      route: '/vendors',
      icon: Building2,
      id: 'menu-vendors',
      permissions: [
        PERMISSIONS.settings.vendors.viewMenu,
        'Vendor:ViewMenu',
        PERMISSIONS.settings.vendors.view,
        'Vendor:Read',
      ],
    },
    {
      label: 'Órdenes de Venta',
      route: '/sales-orders',
      icon: ShoppingBag,
      id: 'menu-sales-orders',
      permission: PERMISSIONS.salesOrders.viewMenu
    },
    {
      label: 'Cotizaciones',
      route: '/quotations',
      icon: FileText,
      id: 'menu-quotations',
      permission: PERMISSIONS.quotations.viewMenu,
      hiddenForOrganizationIds: DIVINO_SUITE_ORGANIZATION_IDS,
    },
    {
      label: 'Planificador',
      route: '/planner',
      icon: CalendarDays,
      id: 'menu-planner',
      permission: PERMISSIONS.planner.viewMenu,
    },
    {
      label: 'Mesa de Control',
      route: '/warehouse-control',
      icon: ClipboardCheck,
      id: 'menu-warehouse-control',
      permission: PERMISSIONS.warehouseControl.viewMenu
    },
    {
      label: 'Viajes',
      route: '/logistics/trips',
      icon: Truck,
      id: 'menu-logistics-trips',
      exact: false,
      permissions: [PERMISSIONS.shippings.viewMenu, PERMISSIONS.shippings.viewList],
    },
    {
      label: 'Rastreo GPS',
      route: '/logistics/tracking',
      icon: MapPin,
      id: 'menu-logistics-tracking',
      exact: false,
      permissions: [PERMISSIONS.gpsTracking.viewMenu, PERMISSIONS.gpsTracking.read],
    },
    {
      label: 'Flota y remolques',
      route: '/logistics/trucks',
      icon: Truck,
      id: 'menu-logistics-trucks',
      exact: false,
      permissions: [PERMISSIONS.trucks.viewMenu, PERMISSIONS.trucks.viewList],
    },
    {
      label: 'Choferes',
      route: '/logistics/drivers',
      icon: Users,
      id: 'menu-logistics-drivers',
      exact: false,
      permissions: [PERMISSIONS.shippings.viewMenu, PERMISSIONS.shippings.viewList],
    },
    {
      label: 'Rutas',
      route: '/logistics/routes',
      icon: MapPin,
      id: 'menu-logistics-routes',
      exact: false,
      permissions: ['route:ViewMenu', 'route:Read', 'sales_orders:Update'],
    },
    {
      label: 'Facturación de envíos',
      route: '/logistics/billing',
      icon: ReceiptText,
      id: 'menu-logistics-billing',
      exact: false,
      permissions: ['DeliveryBilling:ViewMenu', 'DeliveryBilling:Read'],
    },
    {
      label: 'Retorno de unidad',
      route: '/logistics/returns',
      icon: PackageCheck,
      id: 'menu-logistics-returns',
      exact: false,
      permissions: ['UnitReturn:ViewMenu', 'UnitReturn:Read', 'DriverReturn:ViewMenu', 'DriverReturn:Read'],
    },
    {
      label: 'Instrucciones',
      route: '/logistics/transfer-process',
      icon: FileText,
      id: 'menu-logistics-instructions',
      exact: false,
      permissions: [
        PERMISSIONS.shippings.viewMenu,
        PERMISSIONS.shippings.viewList,
        PERMISSIONS.transfers.viewMenu,
        PERMISSIONS.transfers.viewList,
        PERMISSIONS.inventory.transfer,
      ],
    },
    {
      // Portal del chofer (móvil): su envío y el reporte de entregas.
      label: 'Mis entregas',
      route: '/driver-portal',
      icon: PackageCheck,
      id: 'menu-driver-portal',
      permission: 'DriverPortal:ViewMenu',
    },
    {
      label: 'Productos',
      route: '/products',
      icon: Boxes,
      id: 'menu-products',
      permissions: [
        PERMISSIONS.settings.products.viewMenu,
        'Product:ViewMenu',
      ],
    },
    {
      label: 'Actualización de precio',
      route: '/price-updates',
      icon: Tags,
      id: 'menu-price-update',
      permission: PERMISSIONS.priceUpdates.viewMenu,
      tenantId: VERDULERIA_ORGANIZATION_ID,
    },
    {
      label: 'Costos de compra',
      route: '/price-updates/costs',
      icon: Tags,
      id: 'menu-purchase-costs',
      permission: PERMISSIONS.priceUpdates.costs,
      tenantId: VERDULERIA_ORGANIZATION_ID,
    },
    {
      label: 'Inventario',
      route: '/inventory',
      icon: Package,
      id: 'menu-inventory',
      permission: PERMISSIONS.inventory.viewMenu,
      exact: false,
      hiddenForOrganizationIds: DIVINO_SUITE_ORGANIZATION_IDS,
      hiddenWithFeature: SUBMODULES.posNoInventory,
    },
    {
      // Entradas manuales y reclasificaciones (AJI); autorizan solo administradores.
      label: 'Ajustes de inventario',
      route: '/inventory/adjustments',
      icon: PackagePlus,
      id: 'menu-inventory-adjustments',
      permissions: ['InventoryAdjustment:Read', 'InventoryAdjustment:Create'],
      hiddenForOrganizationIds: DIVINO_SUITE_ORGANIZATION_IDS,
      hiddenWithFeature: SUBMODULES.posNoInventory,
    },
    {
      label: 'Mermas',
      route: '/waste',
      icon: Trash2,
      id: 'menu-waste',
      // El módulo solo está encendido para Verdulería (tenant_modules).
      tenantId: VERDULERIA_ORGANIZATION_ID,
      permissions: ['waste:ViewMenu', 'waste:Read'],
    },
    {
      label: 'Transferencias',
      route: '/transfers',
      icon: ArrowLeftRight,
      id: 'menu-transfers',
      permissions: [
        PERMISSIONS.transfers.viewMenu,
        PERMISSIONS.transfers.viewList,
        PERMISSIONS.inventory.transfer,
      ],
      hiddenForOrganizationIds: DIVINO_SUITE_ORGANIZATION_IDS,
      hiddenWithFeature: SUBMODULES.posNoInventory,
    },
    {
      label: 'Punto de Venta',
      route: '/pos',
      icon: Monitor,
      id: 'menu-pos',
      permission: PERMISSIONS.pos.viewMenu,
      hiddenForOrganizationIds: DIVINO_SUITE_ORGANIZATION_IDS,
    },
    {
      label: 'Cobranza y pagos',
      route: '/accounting',
      icon: Landmark,
      id: 'menu-accounting',
      permission: PERMISSIONS.accounting.viewMenu,
      exact: false,
    },
    {
      label: 'Pólizas',
      route: '/general-ledger/polizas',
      icon: NotebookText,
      id: 'menu-ledger-entries',
      permission: PERMISSIONS.generalLedger.viewMenu,
    },
    {
      label: 'Estado de resultados',
      route: '/general-ledger/estado-de-resultados',
      icon: ChartColumn,
      id: 'menu-ledger-statement',
      permission: PERMISSIONS.generalLedger.viewMenu,
    },
    {
      label: 'Catálogo de cuentas',
      route: '/general-ledger/cuentas',
      icon: ListTree,
      id: 'menu-ledger-accounts',
      permission: PERMISSIONS.generalLedger.viewMenu,
    },
    {
      label: 'Configuración contable',
      subLabel: 'Configuración',
      route: '/general-ledger/configuracion',
      icon: SlidersHorizontal,
      id: 'menu-ledger-settings',
      permission: PERMISSIONS.generalLedger.configure,
    },
    {
      label: 'Marketing',
      route: '/marketing',
      icon: Megaphone,
      id: 'menu-marketing',
      permission: PERMISSIONS.marketing.viewMenu
    },
    {
      label: 'Reporte de Ventas',
      route: '/zona-norte-reports',
      icon: FileText,
      id: 'menu-zona-norte',
      permission: 'zona_norte_custom_report:ViewMenu'
    },
    {
      label: 'Reporte de requerimiento',
      route: '/reporte-requerimiento',
      icon: FileText,
      id: 'menu-reporte-requerimiento',
      permission: PERMISSIONS.reports.viewMenu,
      tenantId: MADERERIA_ZONA_NORTE_ORGANIZATION_ID,
    },
    {
      label: 'Reporte Clientes',
      route: '/customer-sales-reports',
      icon: FileText,
      id: 'menu-customer-sales-report',
      permission: PERMISSIONS.customerSalesReport.viewMenu
    },
    {
      label: 'Divino Dashboard',
      route: '/divino-dashboard',
      icon: LayoutDashboard,
      id: 'menu-divino-dashboard',
      permission: DIVINO_DASHBOARD_PERMISSIONS.viewMenu,
      tenantId: DIVINO_SUITE_ORGANIZATION_IDS,
    },
    {
      label: 'Reservaciones',
      route: '/divino-reservation-formats',
      icon: FileText,
      id: 'menu-divino-reservation-formats',
      permission: DIVINO_RESERVATION_FORMAT_PERMISSIONS.viewMenu,
      tenantId: DIVINO_SUITE_ORGANIZATION_IDS,
    },
    {
      label: 'Empleados',
      route: '/employees',
      icon: UserCog,
      id: 'menu-employees',
      permission: PERMISSIONS.employees.viewMenu
    },
    {
      label: 'Notificaciones',
      route: '/notifications',
      icon: Bell,
      id: 'menu-notifications',
    },
    {
      label: 'Configuración',
      route: '/settings',
      icon: Settings,
      id: 'menu-settings',
      permission: PERMISSIONS.settings.viewMenu,
    },
  ];

  icons = { ChevronDown, Search, Home, Users, CreditCard, Bell, Settings, LogOut, FileText, MapPin, FileCheck, DollarSign, Megaphone, LandPlot, ShoppingCart, Package, ShoppingBag, Monitor, ChevronLeft, ChevronRight, Pin, PinOff, X, Landmark, Banknote, UserCog, ClipboardCheck, Phone, Download, Printer };

  /** "Instalar app": diálogo nativo en Android/Chrome/Edge, instrucciones en iPhone. */
  readonly pwa = inject(PwaInstallService);
  private readonly dialog = inject(MatDialog);
  private readonly realtime = inject(RealtimeService);
  private readonly toast = inject(ToastService);
  private specialOrderSub: Subscription | null = null;
  private specialSalesSub: Subscription | null = null;
  /** OV Sobre pedido por comprar (badge en Compras / Órdenes de Compra). */
  private readonly specialSales = inject(SpecialOrderSalesService);
  private readonly backorderNotice = inject(BackorderNoticeService);
  private readonly salesOrderApi = inject(SalesOrderService);
  private backorderSub: Subscription | null = null;

  async installApp(): Promise<void> {
    if (this.pwa.platform() === 'native') {
      await this.pwa.install();
    } else {
      this.pwa.showIosHelp.set(true);
    }
    this.closeMobileMenu();
  }

  constructor(
    public auth_service: AuthService,
    private sidebarService: SidebarService,
    private exchangeRateService: ExchangeRateService,
    private router: Router,
    readonly receiptPrint: PosReceiptPrintService,
  ) {
    this.isCollapsed = this.sidebarService.isCollapsed;
    this.isMobileOpen = this.sidebarService.isMobileOpen;
    // Al cambiar de sucursal puede cambiar si hay POS Caja (venta directa por sucursal).
    effect(() => {
      this.auth_service.sessionTick();
      untracked(() => this.updateVisibleMenuSections());
    });
  }

  ngOnInit(): void {
    this.listenSpecialOrders();
    this.permissionsSubscription = this.auth_service.permissions$.subscribe(() => {
      this.listenSpecialOrderSales();
      this.listenBackorders();
      this.updateVisibleMenuSections();
      this.syncPrinterConnector();
    });
    window.addEventListener('focus', this.onWindowFocus);

    this.auth_service.ensurePosProfile().subscribe(() => {
      this.updateVisibleMenuSections();
      this.syncPrinterConnector();
    });

    this.routerSubscription = this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        this.currentUrl.set(event.urlAfterRedirects);
        this.openActiveGroup();
        this.menuQuery.set('');
        this.hideRailTip();
        this.closePeekNow();
        this.sidebarService.closeMobile();
      }
    });

    if (!this.auth_service.hasPermission('exchangerate:Read')) {
      return;
    }

    this.exchangeRateService.getDailyExchangeRate().subscribe({
      next: (rate) => {
        const value = rate?.exchange_rate;
        if (value != null && Number.isFinite(value) && value > 0) {
          this.todayUsdMxnRate.set(value);
        } else {
          this.todayUsdMxnRate.set(null);
        }
      },
      error: () => this.todayUsdMxnRate.set(null)
    });
  }

  /** En escritorio sin fijar, el hueco del layout es solo el riel; el panel flota encima. */
  @HostBinding('class.sidebar-host--rail')
  get hostIsRail(): boolean {
    return this.isDesktopNav() && this.isCollapsed();
  }

  isDesktopView(): boolean {
    return this.isDesktopNav();
  }

  /** Panel visualmente abierto (fijado o asomado por hover). */
  isVisuallyOpen(): boolean {
    return !this.isCollapsed() || this.isPeeking();
  }

  private readonly hostRef = inject(ElementRef<HTMLElement>);

  /** Pantalla táctil (iPad, tablet Android): no hay hover, el menú se abre con la flecha. */
  readonly isTouch = signal(
    typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(hover: none), (pointer: coarse)').matches,
  );

  /** Tableta: la flecha abre el menú encima del contenido; con el menú abierto aparece el pin. */
  toggleTouchPeek(): void {
    if (this.isPeeking()) {
      this.closePeekNow();
      return;
    }
    this.hideRailTip();
    this.isPeeking.set(true);
  }

  /** Tableta: tocar fuera del menú asomado lo cierra (si no está fijado). */
  @HostListener('document:pointerdown', ['$event'])
  onDocumentPointerDown(event: PointerEvent): void {
    if (!this.isTouch() || !this.isPeeking()) return;
    const target = event.target as Node | null;
    if (target && this.hostRef.nativeElement.contains(target)) return;
    this.closePeekNow();
  }

  onPeekEnter(): void {
    // En táctil el "hover" lo emula el toque: se abriría al tocar un ícono y navegar.
    if (this.isTouch()) return;
    if (!this.isDesktopNav() || !this.isCollapsed()) return;
    window.clearTimeout(this.peekCloseTimer);
    if (this.isPeeking()) return;
    window.clearTimeout(this.peekOpenTimer);
    this.peekOpenTimer = window.setTimeout(() => {
      this.hideRailTip();
      this.isPeeking.set(true);
    }, Sidebar.PEEK_OPEN_DELAY);
  }

  onPeekLeave(): void {
    window.clearTimeout(this.peekOpenTimer);
    if (!this.isPeeking()) return;
    window.clearTimeout(this.peekCloseTimer);
    this.peekCloseTimer = window.setTimeout(() => this.isPeeking.set(false), Sidebar.PEEK_CLOSE_DELAY);
  }

  onPeekFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    const aside = event.currentTarget as HTMLElement | null;
    if (next && aside?.contains(next)) return;
    this.onPeekLeave();
  }

  private closePeekNow(): void {
    window.clearTimeout(this.peekOpenTimer);
    window.clearTimeout(this.peekCloseTimer);
    this.isPeeking.set(false);
  }

  // ── Impresora de tickets (QZ Tray) ─────────────────────────────────────────
  private readonly onWindowFocus = () => {
    // Al regresar de instalar QZ Tray se vuelve a revisar solo.
    if (this.showPrinterConnector() && this.printerState() === 'missing') {
      void this.checkPrinterConnector();
    }
  };

  private syncPrinterConnector(): void {
    // Cajeros y vendedores de terminal entran al POS por su perfil (vende/cobra), no siempre
    // con el permiso de menú: también imprimen tickets y necesitan QZ.
    const canPrint =
      ['pos:Update', 'pos:Read', 'pos:ViewMenu', PERMISSIONS.pos.viewMenu].some((p) =>
        this.auth_service.hasPermission(p),
      ) ||
      this.auth_service.canPosSell() ||
      this.auth_service.canPosCollect();
    this.showPrinterConnector.set(canPrint && (this.printerOs !== null || this.printerPassPrnt));
  }

  async checkPrinterConnector(): Promise<void> {
    this.printerState.set('checking');
    const ready = await this.receiptPrint.checkConnector();
    // Si la ventana está abierta, al detectar QZ se queda abierta con las instrucciones del permiso.
    this.printerState.set(ready ? 'ready' : 'missing');
  }

  readonly printerDownloadUrl = qzDownloadUrl(this.printerOs);
  readonly printerInstallerUrl = poluxInstallerUrl(this.printerOs);
  readonly printerInstallerFileName = poluxInstallerFileName(this.printerOs);

  /** Abriendo la configuración (revisando QZ Tray). */
  readonly printerOpening = signal(false);

  /**
   * Botón fijo "Configurar impresora": revisa QZ Tray al momento.
   * Si está instalado abre el selector de impresoras; si no, la guía para instalarlo.
   */
  /**
   * VEN-01: una cotización trae productos Sobre pedido → aviso a quien ve Órdenes de Compra.
   * La lista completa queda en Órdenes de Compra → Sobre pedido.
   */
  private listenSpecialOrders(): void {
    this.specialOrderSub = this.realtime
      .on<{ folio: string; products: string[] }>('special-order:quoted')
      .subscribe((event) => {
        if (!this.auth_service.hasPermission('purchase_orders:Read')) return;
        if (!this.auth_service.hasFeature(SUBMODULES.specialOrders)) return;
        const names = (event.products ?? []).slice(0, 3).join(', ');
        const more = (event.products?.length ?? 0) > 3 ? ` y ${event.products.length - 3} más` : '';
        this.toast.show(`${event.folio} trae ${names}${more}. Hay que conseguirlo.`, 'warning', {
          title: 'Producto sobre pedido',
          duration: 0,
          action: { label: 'Ver', handler: () => this.router.navigate(['/purchase-orders'], { queryParams: { tab: 'special-orders' } }) },
        });
      });
  }

  private canSeeSpecialSales(): boolean {
    return this.auth_service.hasPermission('purchase_orders:Read') && this.auth_service.hasFeature(SUBMODULES.specialOrders);
  }

  /**
   * Número en rojo: Compras / Órdenes de Compra (Sobre pedido por comprar) y
   * Ventas / Órdenes de venta (órdenes por faltante sin fecha de entrega).
   */
  menuBadge(id: string): number {
    if (id === 'menu-sales-orders' || id === 'sales') {
      return this.canSeeBackorders() ? this.backorderNotice.pendingDate() : 0;
    }
    if (id !== 'menu-purchase-orders' && id !== 'purchases') return 0;
    return this.canSeeSpecialSales() ? this.specialSales.count() : 0;
  }

  /** Texto del badge al pasar el mouse. */
  menuBadgeTitle(id: string, badge: number): string {
    return id === 'menu-sales-orders' || id === 'sales'
      ? `${badge} orden(es) por faltante sin fecha de entrega`
      : `${badge} pedido(s) sobre pedido por comprar`;
  }

  private canSeeBackorders(): boolean {
    return this.auth_service.hasPermission('sales_orders:Read');
  }

  /**
   * Faltante en Mesa de Control → orden nueva sin fecha: aviso fijo a Ventas con «Ver».
   * Solo pasa con «Faltantes en otra orden» encendido (Verdulería); al entrar, si hay sin fecha,
   * el aviso sale una vez por sesión.
   */
  private listenBackorders(): void {
    if (this.backorderSub || !this.canSeeBackorders()) return;
    this.salesOrdersForBackorders().subscribe({
      next: (res) => {
        this.backorderNotice.pendingDate.set(res.pending_date);
        if (res.pending_date > 0 && !sessionStorage.getItem('backorder-date-notice')) {
          sessionStorage.setItem('backorder-date-notice', '1');
          this.showBackorderToast(
            res.pending_date === 1
              ? 'Hay una orden por faltante sin fecha de entrega. Pónsela en Órdenes de venta.'
              : `Hay ${res.pending_date} órdenes por faltante sin fecha de entrega. Pónselas en Órdenes de venta.`,
            null,
          );
        }
      },
      error: () => undefined,
    });
    this.backorderSub = this.realtime
      .on<{ id: string; folio: string; parent_folio: string; kind?: string }>('sales-order:backorder')
      .subscribe((event) => {
        if (!this.canSeeBackorders()) return;
        this.backorderNotice.refresh();
        this.showBackorderToast(
          event.kind === 'redelivery'
            ? `${event.folio}: falta entregar parte de la orden. Ponle fecha de entrega.`
            : `${event.folio} lleva lo que faltó de ${event.parent_folio}. Ponle fecha de entrega.`,
          event.id,
        );
      });
    this.backorderSub.add(
      this.realtime.on('sales-order:backorder-dated').subscribe(() => {
        if (this.canSeeBackorders()) this.backorderNotice.refresh();
      }),
    );
  }

  private salesOrdersForBackorders() {
    return this.salesOrderApi.getWaitingBackorders();
  }

  private showBackorderToast(message: string, orderId: string | null): void {
    this.toast.show(message, 'warning', {
      title: 'Faltante: orden nueva',
      duration: 0,
      action: {
        label: 'Ver',
        handler: () =>
          this.router.navigate(['/sales-orders'], { queryParams: orderId ? { open: orderId } : {} }),
      },
    });
  }

  /**
   * Sobre pedido: se vendió una OV con productos Sobre pedido -> aviso fijo a Compras con "Ver".
   * Al entrar, si hay pendientes, el mismo aviso sale una vez por sesión.
   */
  private listenSpecialOrderSales(): void {
    // Se llama cada vez que llegan permisos: arranca una sola vez, cuando ya hay acceso.
    if (this.specialSalesSub || !this.canSeeSpecialSales()) return;
    this.specialSales.pending().subscribe({
      next: (res) => {
        const count = Number(res?.count ?? 0);
        if (count > 0 && !sessionStorage.getItem('special-sales-notice')) {
          sessionStorage.setItem('special-sales-notice', '1');
          this.showSpecialSaleToast(
            count === 1
              ? 'Tienes un pedido sobre pedido. Asegúrate de comprar la mercancía.'
              : `Tienes ${count} pedidos sobre pedido. Asegúrate de comprar la mercancía.`,
          );
        }
      },
      error: () => undefined,
    });
    this.specialSalesSub = this.realtime
      .on<{ folio: string; products: string[] }>('special-order:sold')
      .subscribe((event) => {
        if (!this.canSeeSpecialSales()) return;
        this.specialSales.refreshCount();
        const names = (event.products ?? []).slice(0, 3).join(', ');
        this.showSpecialSaleToast(`${event.folio} es un pedido sobre pedido${names ? `: ${names}` : ''}. Asegúrate de comprar la mercancía.`);
      });
    this.specialSalesSub.add(
      this.realtime.on('special-order:purchased').subscribe(() => {
        if (this.canSeeSpecialSales()) this.specialSales.refreshCount();
      }),
    );
  }

  private showSpecialSaleToast(message: string): void {
    this.toast.show(message, 'error', {
      title: 'Pedido sobre pedido',
      duration: 0,
      action: { label: 'Ver', handler: () => this.router.navigate(['/purchase-orders'], { queryParams: { tab: 'special-orders' } }) },
    });
  }

  async onPrinterChipClick(): Promise<void> {
    if (this.printerOpening()) return;
    // Celular o tableta: no hay QZ que revisar; el diálogo muestra Star PassPRNT y cómo instalarlo.
    if (this.printerPassPrnt) {
      this.dialog.open(PosPrinterSettingsDialogComponent, POS_PRINTER_DIALOG_CONFIG);
      return;
    }
    this.printerOpening.set(true);
    try {
      await this.checkPrinterConnector();
    } finally {
      this.printerOpening.set(false);
    }
    if (this.printerState() === 'ready') {
      this.dialog.open(PosPrinterSettingsDialogComponent, POS_PRINTER_DIALOG_CONFIG);
    } else {
      this.printerHelpOpen.set(true);
    }
  }

  ngOnDestroy(): void {
    this.specialOrderSub?.unsubscribe();
    this.backorderSub?.unsubscribe();
    this.specialSalesSub?.unsubscribe();
    window.removeEventListener('focus', this.onWindowFocus);
    window.clearTimeout(this.peekOpenTimer);
    window.clearTimeout(this.peekCloseTimer);
    this.hideRailTip();
    this.railTipEl?.remove();
    this.railTipEl = null;
    this.permissionsSubscription?.unsubscribe();
    this.routerSubscription?.unsubscribe();
  }

  /** Muestra el nombre del botón a la derecha cuando el menú está en iconos. */
  showRailTip(event: Event, label: string): void {
    if (!this.isRailCompact() || !label.trim()) {
      this.hideRailTip();
      return;
    }

    const origin = event.currentTarget as HTMLElement | null;
    if (!origin) {
      return;
    }

    window.clearTimeout(this.railTipHideTimer);
    window.clearTimeout(this.railTipShowTimer);

    const open = () => this.placeRailTip(origin, label);
    if (this.isRailTipOpen()) {
      open();
      return;
    }

    this.railTipShowTimer = window.setTimeout(open, 70);
  }

  scheduleHideRailTip(): void {
    window.clearTimeout(this.railTipShowTimer);
    this.railTipHideTimer = window.setTimeout(() => this.hideRailTip(), 90);
  }

  hideRailTip(): void {
    window.clearTimeout(this.railTipShowTimer);
    window.clearTimeout(this.railTipHideTimer);
    this.railTipEl?.classList.remove('is-open');
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.hideRailTip();
  }

  toggleSidebar() {
    this.hideRailTip();
    this.closePeekNow();
    this.sidebarService.toggleSidebar();
  }

  closeMobileMenu() {
    this.hideRailTip();
    this.sidebarService.closeMobile();
  }

  private isRailTipOpen(): boolean {
    return !!this.railTipEl?.classList.contains('is-open');
  }

  private placeRailTip(origin: HTMLElement, label: string): void {
    if (!this.isRailCompact() || typeof document === 'undefined') {
      this.hideRailTip();
      return;
    }

    const rect = origin.getBoundingClientRect();
    const sidebarRight = origin.closest('.sidebar')?.getBoundingClientRect().right;
    const anchorRight = origin.dataset['tipAnchor'] === 'self'
      ? rect.right
      : (sidebarRight ?? rect.right);
    const tip = this.ensureRailTip();
    const wasOpen = tip.classList.contains('is-open');

    tip.textContent = label;
    tip.style.top = `${rect.top + rect.height / 2}px`;
    tip.style.left = `${anchorRight + 12}px`;

    if (!wasOpen) {
      // Fija la posición antes de animar, para que no salga desde la esquina.
      void tip.offsetWidth;
      tip.classList.add('is-open');
    }
  }

  private ensureRailTip(): HTMLDivElement {
    if (this.railTipEl?.isConnected) {
      return this.railTipEl;
    }

    const tip = document.createElement('div');
    tip.className = 'sidebar-rail-tip';
    tip.setAttribute('role', 'tooltip');
    tip.setAttribute('aria-hidden', 'true');
    document.body.appendChild(tip);
    this.railTipEl = tip;
    return tip;
  }

  /** Iconos solos. El drawer móvil no debe angostar ni recortar el menú de escritorio. */
  isRailCompact(): boolean {
    if (this.isDesktopNav()) {
      return this.isCollapsed() && !this.isPeeking();
    }
    return this.isCollapsed() && !this.isMobileOpen();
  }

  private isDesktopNav(): boolean {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(min-width: 1024px)').matches;
  }

  private getMenuItems(): MenuItem[] {
    const posType = this.auth_service.getPosUserType();
    const canSell = this.auth_service.canPosSell();
    const canCollect = this.auth_service.canPosCollect();
    // Venta directa (submódulo): no hay caja; solo POS Ventas.
    const directSale = canSell && this.auth_service.isPosDirectSale();
    const showBothPosApps = !directSale && (posType === 'AMBOS' || (canSell && canCollect));
    const items: MenuItem[] = [];

    for (const item of this.menu) {
      if (item.id !== 'menu-pos') {
        items.push(item);
        continue;
      }

      if (showBothPosApps) {
        items.push({
          ...item,
          id: 'menu-pos',
          label: 'POS Ventas',
          route: '/pos/ventas',
          icon: Monitor,
          permission: PERMISSIONS.pos.viewMenu,
        });
        items.push({
          ...item,
          id: 'menu-pos-cobranza',
          label: 'POS Caja',
          route: '/pos/cobranza',
          icon: Banknote,
          permission: PERMISSIONS.pos.viewMenu,
        });
        continue;
      }

      if (canCollect && !directSale) {
        items.push({
          ...item,
          label: 'POS Caja',
          route: '/pos/cobranza',
        });
        continue;
      }

      if (canSell) {
        items.push({
          ...item,
          label: 'POS Ventas',
          route: '/pos/ventas',
        });
        continue;
      }

      items.push(item);
    }

    return items;
  }

  private updateVisibleMenuSections(): void {
    const tenantId = this.auth_service.user_info?.tenant_id;
    const visibleItems = this.getMenuItems().filter(item => {
      const allowedTenants = typeof item.tenantId === 'string' ? [item.tenantId] : item.tenantId;
      if (allowedTenants && (!tenantId || !allowedTenants.includes(tenantId))) {
        return false;
      }
      if (tenantId && item.hiddenForOrganizationIds?.includes(tenantId)) {
        return false;
      }
      if (item.hiddenWithFeature && this.auth_service.hasFeature(item.hiddenWithFeature)) {
        return false;
      }
      if (item.requiresFeature && !this.auth_service.hasFeature(item.requiresFeature)) {
        return false;
      }
      // Asistente IA: por ahora solo administradores.
      if (item.id === 'menu-ai-assistant' && !this.auth_service.hasAnyAdminRole()) {
        return false;
      }
      if (item.id === 'menu-settings') {
        return canShowSettings(this.auth_service);
      }
      if (item.id === 'menu-pos-cobranza') {
        return this.auth_service.hasPermission(PERMISSIONS.pos.viewMenu) ||
          ['pos:Update', 'pos:Read', 'pos:ViewMenu'].some((p) =>
            this.auth_service.hasPermission(p)
          );
      }
      if (item.id === 'menu-pos' && this.auth_service.isPosCobranzaTerminal()) {
        return ['pos:Update', 'pos:Read', 'pos:ViewMenu'].some((p) =>
          this.auth_service.hasPermission(p)
        );
      }
      if (item.permissions?.length) {
        return item.permissions.some((permission) => this.auth_service.hasPermission(permission));
      }
      if (!item.permission) {
        return true;
      }
      return this.auth_service.hasPermission(item.permission);
    });
    // La copia de Divino ve su propio nombre de proyecto en el menú.
    const brand = divinoSuiteBrand(tenantId);
    const itemById = new Map(visibleItems.map(item => [
      item.id,
      item.id === 'menu-divino-dashboard' ? { ...item, label: `${brand} Dashboard` } : item,
    ]));

    const pick = (ids: string[]) =>
      ids.map(id => itemById.get(id)).filter((item): item is MenuItem => item != null);
    this.visibleMenuSections.set(
      MENU_SECTIONS.map(section => ({
        id: section.id,
        title: section.title,
        entries: section.entries
          .map((entry): VisibleMenuEntry | null => {
            if (typeof entry === 'string') {
              const item = itemById.get(entry);
              return item ? { kind: 'item', id: item.id, item } : null;
            }
            const items = pick(entry.itemIds);
            if (!items.length) return null;
            // Una sola opción permitida: enlace directo, sin grupo.
            if (items.length === 1) return { kind: 'item', id: items[0].id, item: items[0] };
            return { kind: 'group', id: entry.group, label: entry.label, icon: entry.icon, items };
          })
          .filter((entry): entry is VisibleMenuEntry => entry != null),
      })).filter(section => section.entries.length > 0)
    );
    this.currentUrl.set(this.router.url);
    this.openActiveGroup();
  }

  isItemActive(item: MenuItem): boolean {
    this.currentUrl();
    return this.router.isActive(item.route, {
      paths: item.exact === false ? 'subset' : 'exact',
      queryParams: 'ignored',
      fragment: 'ignored',
      matrixParams: 'ignored',
    });
  }

  isGroupActive(items: MenuItem[]): boolean {
    return items.some(item => this.isItemActive(item));
  }

  isGroupOpen(id: string): boolean {
    return this.openGroups().has(id);
  }

  toggleGroup(id: string): void {
    this.openGroups.update(open => {
      const next = new Set(open);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Abre el grupo de la página actual sin cerrar los que el usuario abrió. */
  private openActiveGroup(): void {
    for (const section of this.visibleMenuSections()) {
      for (const entry of section.entries) {
        if (entry.kind === 'group' && this.isGroupActive(entry.items) && !this.openGroups().has(entry.id)) {
          this.openGroups.update(open => new Set(open).add(entry.id));
        }
      }
    }
  }

  onMenuSearchKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.menuQuery.set('');
      return;
    }
    if (event.key === 'Enter') {
      const first = this.menuResults()[0];
      if (first) {
        void this.router.navigateByUrl(first.item.route);
        this.closeMobileMenu();
      }
    }
  }

  /** Ctrl/Cmd + K enfoca el buscador del menú. */
  @HostListener('document:keydown', ['$event'])
  onMenuSearchShortcut(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
    event.preventDefault();
    if (this.isRailCompact()) this.isPeeking.set(true);
    setTimeout(() => (this.hostRef.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.menu-search input')?.focus(), 30);
  }

  getUserName(): string {
    if (!this.auth_service.user_info) {
      return 'Usuario';
    }
    
    const email = this.auth_service.user_info.email;
    if (!email) {
      return 'Usuario';
    }
    
    // Extract name from email (part before @)
    const namePart = email.split('@')[0];
    // Convert to title case (capitalize first letter of each word)
    return namePart
      .split('.')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  getInitials(email?: string): string {
    if (!email) {
      return 'U';
    }
    
    const namePart = email.split('@')[0];
    const words = namePart.split('.');
    
    if (words.length >= 2) {
      return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
    }
    
    return namePart.substring(0, 2).toUpperCase();
  }

}
