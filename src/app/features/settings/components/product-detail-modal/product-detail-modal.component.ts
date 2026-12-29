import { MatTooltipModule } from '@angular/material/tooltip';
import { Component, EventEmitter, Output, Inject, OnInit, ChangeDetectorRef, NgZone, signal, computed, inject } from '@angular/core';
import { forkJoin, of } from 'rxjs';
import { finalize, catchError } from 'rxjs/operators';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ToastService } from '../../../../core/services/toast.service';
import { ToastType } from '../../../../core/models/toast.model';
import { TabItem } from '../../../../core/components/tab/tab.component';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { ProductService } from '../../services/product.service';
import { FiscalConfigurationService } from '../../services/fiscal-configuration.service';
import { isFiscalFlagOn } from '../../utils/fiscal-tax-flags.util';
import {
  Product,
  CreateProductDto,
  UoM,
  UoMCatalog,
  ProductPrice,
  ProductDiscount,
  ProductDiscountType,
  VendorProductPrice,
  ProductAttribute,
  ProductAttributeValue,
  ProductDisableImpact,
  ProductAnalysis,
} from '../../models/product.model';
import { ConfirmDialogComponent } from '../../../rbac-tenant-ui/components/confirm-dialog/confirm-dialog.component';
import { CategoriesDialogComponent } from '../categories-dialog/categories-dialog.component';
import { UomsDialogComponent } from '../uoms-dialog/uoms-dialog.component';
import { formatUnitAmount as formatStoredUnitAmount } from '../../../../core/utils/unit-money.util';
import { InventoryService } from '../../../inventory/services/inventory.service';
import { InventoryMarginPanelComponent } from '../../../inventory/components/inventory-margin-panel/inventory-margin-panel.component';
import { ProductMarginResponse } from '../../../inventory/models/inventory-margin.model';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { AuthService } from '../../../../core/services/auth.service';
import { FreightListService } from '../../services/freight-list.service';
import { FreightList } from '../../models/freight-list.model';
import { SUBMODULES } from '../../../../core/config/submodules';
import { PosSettingsService } from '../../../pos/services/pos-settings.service';
import { SatKeyInputComponent } from '../../../../core/components/sat-key-input/sat-key-input.component';
import { canViewInventoryMargin } from '../../../inventory/utils/inventory-margin-access.util';
import { ExchangeRateService } from '../../../../core/services/exchange-rate.service';

@Component({
  selector: 'app-product-detail-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, MatTooltipModule, SpinnerComponent, InventoryMarginPanelComponent, SatKeyInputComponent],
  templateUrl: './product-detail-modal.component.html',
  styleUrls: ['./product-detail-modal.component.scss']
})
export class ProductDetailModalComponent implements OnInit {
  @Output() productUpdated = new EventEmitter<void>();

  visible = true;
  loading = false;
  saving = false;
  statusChanging = false;
  disableImpact: ProductDisableImpact | null = null;
  private disableImpactRequest = 0;
  private loadingDisableImpactAction = false;
  uploadingPhoto = false;
  loadingUoms = false;
  loadingPrices = false;
  loadingCosts = false;
  loadingDiscounts = false;
  loadingMargin = false;
  marginError = '';
  productMargin: ProductMarginResponse | null = null;
  savingNested = false;
  product: Product | null = null;
  /** Precio, costo o datos del producto que el listado de atrás debe volver a leer. */
  private listChanged = false;

  // Exponer Number para el template
  Number = Number;

  activeTab = 'detalles';

  get canViewMargin(): boolean {
    return canViewInventoryMargin(this.auth);
  }

  get isPersistedProduct(): boolean {
    return !!this.product?.id?.trim();
  }

  /** UOMs ya guardadas en el API (precios/costos/descuentos las necesitan). */
  get hasAssignedUoms(): boolean {
    return !!this.product?.uoms?.some((uom) => !!uom.id?.trim());
  }

  // ── Medidas (venta por medida) ──────────────────────────────────────────────
  // Estado de la pestaña en signals (la app no usa zone.js).
  readonly measureEnabled = signal(false);
  readonly measureOptions = signal<number[]>([]);
  readonly measureDraft = signal('');
  readonly savingMeasures = signal(false);
  /** Pestaña Punto de venta (submódulo Báscula): "Se pesa en el punto de venta". */
  readonly weighEnabled = signal(false);
  private readonly posSettings = inject(PosSettingsService);
  readonly savingWeigh = signal(false);

  // ── Flete ───────────────────────────────────────────────────────────────────
  private readonly freightLists = inject(FreightListService);
  readonly freightOptions = signal<FreightList[]>([]);
  readonly freightListId = signal('');
  readonly savingFreight = signal(false);
  readonly freightSelected = computed(() => this.freightOptions().find((list) => list.id === this.freightListId()) ?? null);

  private loadFreight(): void {
    this.freightLists.findAll().subscribe({
      next: (lists) => {
        this.freightOptions.set(lists);
        this.freightListId.set(
          lists.find((list) => list.products.some((product) => product.id === this.product?.id))?.id ?? '',
        );
      },
      error: (err) => this.showNotification(err?.error?.message || 'No se pudieron cargar las listas de flete', 'error'),
    });
  }

  saveFreight(): void {
    if (!this.product?.id || this.savingFreight()) return;
    const listId = this.freightListId() || null;
    this.savingFreight.set(true);
    this.freightLists.assign([this.product.id], listId)
      .pipe(finalize(() => this.savingFreight.set(false)))
      .subscribe({
        next: () => {
          if (this.product) this.product.freight_list_id = listId;
          this.showNotification(listId ? 'Flete activado' : 'Producto sin flete');
        },
        error: (err) => this.showNotification(err?.error?.message || 'No se pudo guardar el flete', 'error'),
      });
  }

  // ── Moneda del precio de venta ──────────────────────────────────────────────
  private readonly exchangeRates = inject(ExchangeRateService);
  /** T.C. de venta de hoy (Cambio USD/MXN). Solo para mostrar el equivalente en pesos. */
  readonly usdSaleRate = signal<number | null>(null);
  private usdSaleRateRequested = false;

  private loadUsdSaleRate(): void {
    if (this.usdSaleRateRequested) return;
    this.usdSaleRateRequested = true;
    this.exchangeRates
      .getDailyExchangeRate()
      .pipe(catchError(() => of(null)))
      .subscribe((row) => {
        const rate = Number(row?.exchange_rate);
        this.usdSaleRate.set(Number.isFinite(rate) && rate > 0 ? rate : null);
      });
  }

  isUsdPrice(price: { currency?: string | null } | null | undefined): boolean {
    return String(price?.currency ?? '').toUpperCase() === 'USD';
  }

  /** Equivalente en pesos de un monto en USD con el T.C. de hoy (null si no hay T.C.). */
  usdToMxn(amount: number | string | null | undefined): number | null {
    const rate = this.usdSaleRate();
    const value = Number(amount);
    if (!rate || !Number.isFinite(value)) return null;
    return Math.round(value * rate * 100) / 100;
  }
  /** Medidas comunes para habilitar con un clic. */
  readonly measurePresets = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20];

  /** Unidad en la que se cobra la medida: la unidad base del producto (p. ej. pie). */
  get measureUnitLabel(): string {
    const base = (this.product?.uoms ?? []).find((uom) => uom.is_base) ?? this.product?.uoms?.[0];
    return base?.uom?.name || base?.uom_catalog?.name || base?.name || 'unidad';
  }

  get measureCustomOptions(): number[] {
    return this.measureOptions().filter((value) => !this.measurePresets.includes(value));
  }

  isMeasureOn(value: number): boolean {
    return this.measureOptions().includes(value);
  }

  formatMeasure(value: number): string {
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));
  }

  private syncMeasuresFromProduct(): void {
    this.measureEnabled.set(!!this.product?.sells_by_measure);
    this.measureOptions.set([...(this.product?.measure_options ?? [])].map(Number).sort((a, b) => a - b));
    this.measureDraft.set('');
  }

  toggleMeasure(value: number): void {
    this.measureOptions.update((list) =>
      list.includes(value) ? list.filter((v) => v !== value) : [...list, value].sort((a, b) => a - b),
    );
  }

  addMeasureDraft(): void {
    const value = Math.round(Number(String(this.measureDraft()).replace(',', '.')) * 1000) / 1000;
    if (!Number.isFinite(value) || value <= 0) {
      this.showNotification('Escribe un tamaño mayor a 0', 'error');
      return;
    }
    if (!this.isMeasureOn(value)) this.toggleMeasure(value);
    this.measureDraft.set('');
  }

  saveMeasures(): void {
    if (!this.product?.id || this.savingMeasures()) return;
    const enabled = this.measureEnabled();
    const options = this.measureOptions();
    if (enabled && options.length === 0) {
      this.showNotification('Habilita al menos un tamaño o desactiva la venta por tamaño', 'error');
      return;
    }
    this.savingMeasures.set(true);
    this.productService.updateProduct(this.product.id, { sells_by_measure: enabled, measure_options: options })
      .pipe(finalize(() => this.savingMeasures.set(false)))
      .subscribe({
        next: () => {
          if (this.product) {
            this.product.sells_by_measure = enabled;
            this.product.measure_options = options;
          }
          this.showNotification(enabled ? 'Tamaños guardados' : 'Venta por tamaño desactivada');
          this.productUpdated.emit();
          this.cdr.detectChanges();
        },
        error: (err) => this.showNotification(err?.error?.message || 'No se pudieron guardar los tamaños', 'error'),
      });
  }

  /** Se guarda al momento: "Se pesa en el punto de venta". */
  saveWeigh(enabled: boolean): void {
    if (!this.product?.id || this.savingWeigh()) return;
    this.weighEnabled.set(enabled);
    this.savingWeigh.set(true);
    this.productService.updateProduct(this.product.id, { sells_by_weight: enabled })
      .pipe(finalize(() => this.savingWeigh.set(false)))
      .subscribe({
        next: () => {
          if (this.product) this.product.sells_by_weight = enabled;
          this.showNotification(enabled ? 'Se podrá pesar en el punto de venta' : 'Ya no se pesa en el punto de venta');
          this.productUpdated.emit();
        },
        error: (err) => {
          this.weighEnabled.set(!enabled);
          this.showNotification(err?.error?.message || 'No se pudo guardar', 'error');
        },
      });
  }

  get tabs(): TabItem[] {
    const productLocked = !this.isPersistedProduct;
    const uomLocked = productLocked || !this.hasAssignedUoms;
    const tabs: TabItem[] = [
      { id: 'detalles', title: 'General' },
      { id: 'atributos', title: 'Atributos' },
      { id: 'uoms', title: 'Unidades', disabled: productLocked },
      // Submódulo Tamaños: solo organizaciones que venden por tamaño (ej. Madereria).
      ...(this.product?.item_kind !== 'service' && this.auth.hasFeature(SUBMODULES.productSizes)
        ? [{ id: 'medidas', title: 'Tamaños', disabled: productLocked }]
        : []),
      // Submódulo Flete: lista de flete que se puede cobrar en el punto de venta.
      ...(this.product?.item_kind !== 'service' && this.auth.hasFeature(SUBMODULES.productFreight)
        ? [{ id: 'flete', title: 'Flete', disabled: productLocked }]
        : []),
      // Solo organizaciones con "Pesar productos" (Configuración › Punto de venta), ej. La Verdulería.
      ...(this.product?.item_kind !== 'service' && this.posSettings.weighEnabled()
        ? [{ id: 'pos', title: 'Punto de venta', disabled: productLocked }]
        : []),
      { id: 'precios', title: 'Precios', disabled: uomLocked },
      { id: 'descuentos', title: 'Descuentos', disabled: uomLocked },
    ];
    if (this.canViewMargin) {
      tabs.push({ id: 'costos', title: 'Proveedores', disabled: uomLocked });
    }
    if (this.product?.item_kind !== 'service' && this.canViewMargin) {
      tabs.push({ id: 'margen', title: 'Margen', disabled: productLocked });
      // PRE-03: costo promedio, margen objetivo y precio recomendado (no reemplaza a "Margen").
      tabs.push({ id: 'analisis', title: 'Análisis', disabled: productLocked });
    }
    tabs.push({ id: 'fotos', title: 'Fotos', disabled: productLocked });
    return tabs;
  }

  onTabChange(tabId: string): void {
    if (tabId !== 'detalles' && !this.isPersistedProduct) {
      this.activeTab = 'detalles';
      this.showNotification('Primero crea el producto (nombre y SKU). Después podrás asignar UOMs.', 'info');
      return;
    }

    if ((tabId === 'costos' || tabId === 'margen' || tabId === 'analisis') && !this.canViewMargin) {
      this.activeTab = 'detalles';
      return;
    }

    if (['precios', 'descuentos', 'costos'].includes(tabId) && !this.hasAssignedUoms) {
      this.activeTab = 'uoms';
      this.loadUomCatalog(() => this.loadProductUoms());
      this.showNotification('Asigna al menos una UOM antes de configurar precios, costos o descuentos.', 'info');
      return;
    }

    this.activeTab = tabId;
    if (tabId === 'detalles' && this.isPersistedProduct) {
      this.loadDisableImpact();
    }
    if (tabId === 'uoms' && this.isPersistedProduct) {
      this.loadUomCatalog(() => this.loadProductUoms());
    }
    if (tabId === 'precios' && this.isPersistedProduct) {
      this.loadProductPrices();
    }
    if (tabId === 'medidas' && this.isPersistedProduct) {
      this.syncMeasuresFromProduct();
    }
    if (tabId === 'flete' && this.isPersistedProduct) {
      this.loadFreight();
    }
    if (tabId === 'pos' && this.isPersistedProduct) {
      this.weighEnabled.set(!!this.product?.sells_by_weight);
    }
    if (tabId === 'costos' && this.isPersistedProduct && this.canViewMargin) {
      this.loadVendorCosts();
    }
    if (tabId === 'descuentos' && this.isPersistedProduct) {
      this.loadProductDiscounts();
    }
    if (tabId === 'margen' && this.isPersistedProduct && this.canViewMargin) {
      this.loadProductMargin();
    }
    if (tabId === 'analisis' && this.isPersistedProduct && this.canViewMargin) {
      this.loadProductAnalysis();
    }
  }

  // ── SKU bloqueado (PRD-03) ─────────────────────────────────────────────────
  readonly duplicateOpen = signal(false);
  readonly duplicateSku = signal('');
  readonly duplicating = signal(false);

  /** Con registros (órdenes, inventario, POS…) el SKU ya no se cambia. */
  /** Explicación del SKU bloqueado (se abre con el ícono de aviso). */
  readonly skuInfoOpen = signal(false);

  get skuLocked(): boolean {
    return this.isPersistedProduct && !!this.product?.sku_locked;
  }

  get skuUsageText(): string {
    return (this.product?.record_usage ?? []).map((source) => source.label).join(', ');
  }

  openDuplicate(): void {
    this.duplicateSku.set('');
    this.duplicateOpen.set(true);
  }

  /** Crea la copia con otro SKU y abre el producto nuevo en este mismo modal. */
  confirmDuplicate(): void {
    const sourceId = this.product?.id;
    const sku = this.duplicateSku().trim();
    if (!sourceId || !sku || this.duplicating()) return;
    this.duplicating.set(true);
    this.productService.duplicateProduct(sourceId, sku)
      .pipe(finalize(() => this.duplicating.set(false)))
      .subscribe({
        next: (result) => {
          this.markListChanged();
          this.productUpdated.emit();
          this.duplicateOpen.set(false);
          this.showNotification(
            result.source_deactivated
              ? `Producto nuevo ${sku} creado. El original quedó desactivado.`
              : `Producto nuevo ${sku} creado. ${result.source_kept_active_reason ?? ''}`.trim(),
            result.source_deactivated ? 'success' : 'info',
          );
          this.activeTab = 'detalles';
          this.resetAnalysis();
          this.loadProduct(result.product_id);
        },
        error: (error) => {
          this.showNotification(resolveHttpErrorMessage(error, 'No se pudo duplicar el producto'), 'error');
        },
      });
  }

  // ── Análisis (PRE-03) ──────────────────────────────────────────────────────
  readonly analysis = signal<ProductAnalysis | null>(null);
  readonly loadingAnalysis = signal(false);
  readonly analysisError = signal('');
  readonly targetMarginDraft = signal('');
  readonly savingTargetMargin = signal(false);

  /** Margen que se está capturando (null si está vacío o no es número válido). */
  readonly draftMargin = computed<number | null>(() => {
    const raw = String(this.targetMarginDraft() ?? '').replace(',', '.').trim();
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  });

  /**
   * Filas por unidad con el precio recomendado según el margen capturado. Misma fórmula que las
   * listas con margen (Actualización de precios): costo × (factor / factor base) × (1 + margen / 100).
   * `average_cost` de cada unidad ya viene escalado por su factor.
   */
  readonly analysisRows = computed(() => {
    const data = this.analysis();
    if (!data) return [];
    const margin = this.draftMargin();
    return data.uoms.map((uom) => ({
      ...uom,
      recommended_price:
        uom.average_cost != null && margin != null
          ? Math.round(uom.average_cost * (1 + margin / 100) * 10000) / 10000
          : null,
    }));
  });

  readonly analysisLists = computed(() => this.analysis()?.uoms[0]?.prices ?? []);

  readonly analysisMarginDirty = computed(() => {
    const saved = this.analysis()?.target_margin_percent ?? null;
    return this.draftMargin() !== (saved == null ? null : Number(saved));
  });

  onTargetMarginInput(value: unknown): void {
    this.targetMarginDraft.set(value == null ? '' : String(value));
  }

  analysisCostSourceLabel(source: ProductAnalysis['cost_source']): string {
    if (source === 'purchases') return 'Promedio de las 2 últimas compras recibidas (igual que Actualización de precios)';
    if (source === 'vendor_costs') return 'Sin compras recibidas: promedio de costos de proveedor';
    return 'Sin costo';
  }

  private resetAnalysis(): void {
    this.analysis.set(null);
    this.analysisError.set('');
    this.targetMarginDraft.set('');
  }

  loadProductAnalysis(): void {
    const productId = this.product?.id?.trim();
    if (!productId) return;
    this.loadingAnalysis.set(true);
    this.analysisError.set('');
    this.productService.getProductAnalysis(productId)
      .pipe(finalize(() => this.loadingAnalysis.set(false)))
      .subscribe({
        next: (data) => {
          this.analysis.set(data);
          this.targetMarginDraft.set(data.target_margin_percent == null ? '' : String(Number(data.target_margin_percent)));
        },
        error: (err) => {
          this.analysis.set(null);
          this.analysisError.set(resolveHttpErrorMessage(err, 'No se pudo calcular el análisis'));
        },
      });
  }

  /** Guarda el margen objetivo en el producto (`products.target_margin_percent`). */
  saveTargetMargin(): void {
    const productId = this.product?.id?.trim();
    if (!productId || this.savingTargetMargin()) return;
    const raw = String(this.targetMarginDraft() ?? '').trim();
    const margin = this.draftMargin();
    if (raw && margin == null) {
      this.showNotification('Escribe un margen válido (0 o mayor)', 'error');
      return;
    }
    const value = margin == null ? null : Math.round(margin * 100) / 100;
    this.savingTargetMargin.set(true);
    this.productService.updateProduct(productId, { target_margin_percent: value })
      .pipe(finalize(() => this.savingTargetMargin.set(false)))
      .subscribe({
        next: () => {
          if (this.product) this.product.target_margin_percent = value;
          this.showNotification(value == null ? 'Margen objetivo quitado' : 'Margen objetivo guardado');
          this.markListChanged();
          this.loadProductAnalysis();
        },
        error: (err) => this.showNotification(resolveHttpErrorMessage(err, 'No se pudo guardar el margen'), 'error'),
      });
  }

  loadProductMargin(): void {
    const productId = this.product?.id?.trim();
    if (!productId) return;
    this.loadingMargin = true;
    this.marginError = '';
    this.inventoryService.getProductMargin(productId).pipe(
      finalize(() => {
        this.loadingMargin = false;
        this.cdr.detectChanges();
      }),
    ).subscribe({
      next: (margin) => {
        this.productMargin = margin;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.productMargin = null;
        this.marginError = resolveHttpErrorMessage(err, 'No se pudo calcular el margen');
        this.cdr.detectChanges();
      },
    });
  }

  private requireAssignedUoms(target: 'precio' | 'costo' | 'descuento'): boolean {
    if (this.hasAssignedUoms) {
      return true;
    }
    this.activeTab = 'uoms';
    this.loadUomCatalog(() => this.loadProductUoms());
    this.showNotification(`Asigna al menos una UOM antes de agregar un ${target}.`, 'info');
    return false;
  }

  private beginNestedSave(): boolean {
    if (this.savingNested) {
      return false;
    }
    this.savingNested = true;
    this.cdr.detectChanges();
    return true;
  }

  private endNestedSave(): void {
    this.savingNested = false;
    this.cdr.detectChanges();
  }

  /** Por qué una pestaña está bloqueada (tooltip de la pestaña). */
  tabLockHint(tab: TabItem): string | null {
    if (!tab.disabled) return null;
    return this.isPersistedProduct
      ? 'Asigna al menos una unidad para habilitar esta sección'
      : 'Primero crea el producto';
  }

  /** Miniaturas de todas las fotos del producto (la primera es la principal). */
  get productPhotoThumbs(): { id: string; url: string; name: string }[] {
    return (this.product?.photos ?? [])
      .map((photo, index) => ({
        id: photo.id || `photo-${index}`,
        url: photo.signed_url || photo.s3_key || '',
        name: photo.file_name || `Foto ${index + 1}`,
      }))
      .filter((photo) => !!photo.url);
  }

  get productPhotoUrl(): string | null {
    if (!this.product) return null;
    if (typeof this.product.photo === 'string' && this.product.photo.trim().length > 0) {
      return this.product.photo;
    }
    const firstPhoto = this.product.photos?.[0];
    return firstPhoto?.signed_url || firstPhoto?.s3_key || null;
  }

  // Catálogos
  categories: any[] = [];
  subcategories: any[] = [];
  uomCatalog: any[] = [];
  vendors: any[] = [];
  priceLists: any[] = [];

  // Modales secundarios
  priceModalVisible = false;
  costModalVisible = false;
  discountModalVisible = false;
  priceListModalVisible = false;
  savingMarginList = false;
  attributeModalVisible = false;
  attributeValueModalVisible = false;

  // Formularios de modales secundarios
  /** IEPS solo si la razón social (o alguna activa de la organización) lo tiene prendido. */
  showIeps = false;
  private iepsLocked = false;
  private tenantIepsEnabled = true;
  private iepsPolicyReady = false;

  priceForm: any = this.getEmptyPriceForm();
  costForm: any = this.getEmptyCostForm();
  discountForm: any = this.getEmptyDiscountForm();
  priceListForm: any = { name: '', description: '', list_number: '', margin_percent: '' };
  attributeForm: any = this.getEmptyAttributeForm();
  attributeValueForm: any = this.getEmptyAttributeValueForm();

  productAttributes: ProductAttribute[] = [];

  /** Casilla Sobre pedido: visible con el submódulo prendido; editable con products:Update. */
  get canSeeSpecialOrder(): boolean {
    return this.auth.hasFeature(SUBMODULES.specialOrders);
  }

  get canEditSpecialOrder(): boolean {
    return this.auth.hasFeature(SUBMODULES.specialOrders) && this.auth.hasPermission('products:Update');
  }

  constructor(
    private productService: ProductService,
    private inventoryService: InventoryService,
    private fiscalConfigService: FiscalConfigurationService,
    @Inject(MAT_DIALOG_DATA) public data: {
      product?: Product;
      isNew?: boolean;
      initialTab?: string;
      iepsEnabled?: boolean;
      fiscalConfigurationId?: string;
    },
    private dialogRef: MatDialogRef<ProductDetailModalComponent>,
    private dialog: MatDialog,
    private toast: ToastService,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
    private auth: AuthService,
  ) {
    // Clase propia del panel: tamaño, radio y pantalla completa en celular (ver SCSS).
    this.dialogRef.addPanelClass?.('pdm-pane');
    const originalClose = this.dialogRef.close.bind(this.dialogRef);
    this.dialogRef.close = ((result?: unknown) => {
      originalClose(result === undefined ? this.listChanged : result);
    }) as MatDialogRef<ProductDetailModalComponent>['close'];
    console.log('ProductDetailModal constructor - data:', data);
    
    // Timeout de seguridad para evitar loading infinito
    setTimeout(() => {
      if (this.loading) {
        console.error('Loading timeout - forcing loading to false');
        this.loading = false;
        this.showNotification('Error: El producto tardó demasiado en cargar. Por favor intenta de nuevo.', 'error');
      }
    }, 10000); // 10 segundos
  }

  showNotification(message: string, type: ToastType | 'info' = 'success'): void {
    const toastType: ToastType = type === 'info' ? 'info' : type;
    this.toast.show(message, toastType);
  }

  private isNestedModalOpen(): boolean {
    return (
      this.priceModalVisible ||
      this.costModalVisible ||
      this.discountModalVisible ||
      this.priceListModalVisible ||
      this.attributeModalVisible ||
      this.attributeValueModalVisible
    );
  }

  /** Evita que un clic al cerrar un modal anidado cierre también el MatDialog principal. */
  private syncDialogCloseGuard(): void {
    this.dialogRef.disableClose = this.isNestedModalOpen();
  }

  /** Cierra un modal anidado sin propagar el clic al backdrop del MatDialog. */
  private closeNestedModalSafely(closeAction: () => void): void {
    setTimeout(() => {
      closeAction();
      this.syncDialogCloseGuard();
      this.cdr.detectChanges();
    }, 150);
  }

  dismissPriceModal(): void {
    if (this.savingNested) return;
    this.closeNestedModalSafely(() => {
      this.priceModalVisible = false;
    });
  }

  dismissCostModal(): void {
    if (this.savingNested) return;
    this.closeNestedModalSafely(() => {
      this.costModalVisible = false;
    });
  }

  dismissDiscountModal(): void {
    if (this.savingNested) return;
    this.closeNestedModalSafely(() => {
      this.discountModalVisible = false;
    });
  }

  dismissPriceListModal(): void {
    if (this.savingNested) return;
    this.closeNestedModalSafely(() => {
      this.priceListModalVisible = false;
    });
  }

  ngOnInit(): void {
    void this.posSettings.load();
    this.loadIepsPolicy();
    console.log('ProductDetailModal ngOnInit - data:', this.data);
    
    // Si recibimos un producto, cargar su detalle completo del backend
    if (this.data?.product) {
      console.log('Loading full product details for:', this.data.product.id);
      this.loadProduct(this.data.product.id);
    } else {
      // Crear nuevo producto
      console.log('Creating new product');
      this.product = {
        id: '',
        sku: '',
        external_sku: '',
        name: '',
        description: '',
        sat_code: '',
        invoice_description: '',
        is_special_order: false,
        item_kind: 'goods',
        category_id: '',
        subcategory_id: '',
        base_uom_id: '',
        category: null,
        subcategory: null,
        base_uom: null,
        uoms: [],
        prices: [],
        discounts: [],
        vendor_prices: [],
        photos: [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      } as any;
      this.loading = false;
      this.cdr.detectChanges();
      
      // Cargar catálogos en background
      setTimeout(() => {
        this.loadCatalogs();
        this.loadUomCatalog();
      }, 100);
    }
  }

  loadProduct(productId: string): void {
    this.loading = true;
    this.cdr.detectChanges();
    console.log('Starting to load product:', productId);
    
    this.productService.getProduct(productId).subscribe({
      next: (product) => {
        console.log('Full product loaded:', product);
        this.product = this.normalizeProductSatFields(product);
        console.log('Product category_id:', this.product.category_id);
        console.log('Product subcategory_id:', this.product.subcategory_id);
        this.loading = false;
        this.cdr.detectChanges();
        console.log('Loading set to false and change detected');
        
        // Cargar catálogos (sin UOM duplicado; UOM se encadena abajo)
        this.loadCatalogs();

        // Catálogo UOM (merge) y luego filas asignadas — evita que el <select> no tenga la opción del UUID guardado
        this.loadUomCatalog(() => this.loadProductUoms());
        this.loadDisableImpact();
        
        // Cargar precios del producto
        this.loadProductPrices();
        
        if (this.canViewMargin) {
          this.loadVendorCosts();
        }

        const initialTab = this.data?.initialTab;
        const costTab = initialTab === 'costos' || initialTab === 'margen';
        if (typeof initialTab === 'string' && initialTab && (!costTab || this.canViewMargin)) {
          this.activeTab = initialTab;
        }
        
        // Cargar subcategorías si tiene categoría
        if (this.product.category_id) {
          console.log('Loading subcategories for category:', this.product.category_id);
          this.loadSubcategories(this.product.category_id);
        }
      },
      error: (error) => {
        console.error('Error loading product:', error);
        this.loading = false;
        this.cdr.detectChanges();
        this.showNotification('Error al cargar el producto', 'error');
        this.hide();
      }
    });
  }

  loadProductPrices(): void {
    if (!this.isPersistedProduct) return;

    this.loadingPrices = true;
    this.productService.getProductPrices(this.product!.id).subscribe({
      next: (prices) => {
        this.product!.prices = prices;
        if (prices.some((price) => this.isUsdPrice(price))) this.loadUsdSaleRate();
        this.loadingPrices = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        console.error('Error loading product prices:', error);
        this.loadingPrices = false;
        if (this.product) {
          this.product.prices = [];
        }
        this.cdr.detectChanges();
      }
    });
  }

  loadProductDiscounts(): void {
    if (!this.isPersistedProduct) return;

    this.loadingDiscounts = true;
    this.productService.getProductDiscounts(this.product!.id).subscribe({
      next: (discounts) => {
        this.product!.discounts = discounts;
        this.loadingDiscounts = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        console.error('Error loading product discounts:', error);
        this.loadingDiscounts = false;
        if (this.product) {
          this.product.discounts = [];
        }
        this.cdr.detectChanges();
      }
    });
  }

  loadVendorCosts(): void {
    if (!this.isPersistedProduct) return;

    this.loadingCosts = true;
    this.productService.getVendorCosts(this.product!.id).subscribe({
      next: (costs) => {
        this.product!.vendor_costs = costs;
        this.loadingCosts = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        console.error('Error loading vendor costs:', error);
        this.loadingCosts = false;
        if (this.product) {
          this.product.vendor_costs = [];
        }
        this.cdr.detectChanges();
      }
    });
  }

  loadVendors(): void {
    this.productService.getVendors({ is_active: true }).subscribe({
      next: (vendors) => {
        this.vendors = vendors;
        this.cdr.detectChanges();
        console.log('Vendors loaded:', this.vendors.length);
      },
      error: (error) => {
        console.error('Error loading vendors:', error);
      }
    });
  }

  /**
   * @param catalogSnapshot Tras guardar: ids de fila UOM → `uom_catalog_id` elegido en UI; si el GET viene
   * desfasado (sigue Pieza), se reaplica lo que el usuario guardó y se sincroniza `uom` con el catálogo.
   */
  loadProductUoms(catalogSnapshot?: Map<string, string>): void {
    if (!this.isPersistedProduct) return;

    this.loadingUoms = true;
    this.productService.getAssignedUoMs(this.product!.id).subscribe({
      next: (uoms) => {
        this.product!.uoms = this.mapAssignedUomsResponse(uoms);
        this.reconcileUomsAfterLoad(catalogSnapshot);
        this.mergeAssignedUomIdsIntoCatalog();
        this.loadingUoms = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        console.error('Error loading product UOMs:', error);
        this.loadingUoms = false;
        if (this.product) {
          this.product.uoms = [];
        }
        this.cdr.detectChanges();
      }
    });
  }

  hide(): void {
    this.dialogRef.close(this.listChanged);
  }

  private markListChanged(): void {
    this.listChanged = true;
  }

  loadCatalogs(): void {
    // Cargar categorías
    this.productService.getCategories().subscribe({
      next: (response) => {
        this.categories = [...(response.data || [])];
        this.cdr.detectChanges();
        console.log('Categories loaded:', this.categories.length);
      },
      error: (error) => {
        console.error('Error loading categories:', error);
      }
    });

    // No cargar price lists aquí, se cargarán solo cuando se abra el tab de precios
    this.loadProductAttributes();
  }

  /**
   * Catálogo del <select>: mezcla catálogo global + catálogo por producto para que aparezcan
   * todas las unidades asignables (p. ej. FBM) y coincidan los UUID con `uom_catalog_id`.
   */
  private loadUomCatalog(onComplete?: () => void): void {
    const productId = this.product?.id;

    if (!productId) {
      this.productService.getUOMCatalog({ limit: 500 }).subscribe({
        next: (raw: any) => {
          this.uomCatalog = this.normalizeUomCatalogList(raw);
          this.cdr.detectChanges();
          onComplete?.();
        },
        error: () => {
          this.uomCatalog = [];
          onComplete?.();
        }
      });
      return;
    }

    forkJoin({
      global: this.productService.getUOMCatalog({ limit: 500 }),
      forProduct: this.productService
        .getUOMCatalogForProduct(productId)
        .pipe(catchError(() => of([] as UoMCatalog[])))
    }).subscribe({
      next: ({ global, forProduct }) => {
        const g = Array.isArray(global) ? global : [];
        const p = Array.isArray(forProduct) ? forProduct : [];
        this.uomCatalog = this.mergeUomCatalogLists(g, p);
        this.mergeAssignedUomIdsIntoCatalog();
        this.cdr.detectChanges();
        console.log('UOM catalog merged:', this.uomCatalog.length);
        onComplete?.();
      },
      error: () => {
        this.productService.getUOMCatalog({ limit: 500 }).subscribe({
          next: (raw: any) => {
            this.uomCatalog = this.normalizeUomCatalogList(raw);
            this.mergeAssignedUomIdsIntoCatalog();
            this.cdr.detectChanges();
            onComplete?.();
          },
          error: () => {
            this.uomCatalog = [];
            onComplete?.();
          }
        });
      }
    });
  }

  private normalizeUomCatalogList(raw: any): any[] {
    if (Array.isArray(raw)) return raw;
    if (raw?.data && Array.isArray(raw.data)) return raw.data;
    return [];
  }

  /** Une dos listas de catálogo UOM sin duplicar por id. */
  private mergeUomCatalogLists(global: any[], forProduct: any[]): any[] {
    const map = new Map<string, any>();
    for (const c of global || []) {
      const row = this.normalizeCatalogOption(c);
      if (row?.id) map.set(row.id, row);
    }
    for (const c of forProduct || []) {
      const row = this.normalizeCatalogOption(c);
      if (row?.id && !map.has(row.id)) map.set(row.id, row);
    }
    return Array.from(map.values());
  }

  /** Algunos APIs usan otra clave para el id del catálogo. */
  private normalizeCatalogOption(c: any): { id: string; name: string } | null {
    if (!c) return null;
    const id = c.id ?? c.uom_catalog_id ?? c.catalog_id;
    if (id == null || id === '') return null;
    const name = c.name ?? c.uom_name ?? c.description ?? String(id);
    return { ...c, id: String(id), name: String(name) };
  }

  /** Si el producto ya tiene un `uom_catalog_id` que no está en el catálogo, agrega opción para que el <select> no “rebote”. */
  private mergeAssignedUomIdsIntoCatalog(): void {
    if (!this.product?.uoms?.length) return;
    const byId = new Map<string, any>(this.uomCatalog.map((c: any) => [String(c.id), c]));
    for (const u of this.product.uoms) {
      const cid = String(u.uom_catalog_id || u.uom?.id || '').trim();
      if (!cid || byId.has(cid)) continue;
      const name = u.uom?.name || u.uom_catalog?.name || 'Unidad';
      const row = { id: cid, name: `${name} (${cid.slice(0, 8)}…)` };
      byId.set(cid, row);
    }
    this.uomCatalog = Array.from(byId.values());
  }

  private mapAssignedUomsResponse(uoms: any[] | null | undefined): any[] {
    return (uoms || []).map((u: any) => {
      if (!u) return u;
      let cid = u.uom_catalog_id;
      if (cid == null || cid === '') {
        cid = u.uom?.id;
      }
      return { ...u, uom_catalog_id: cid != null && cid !== '' ? String(cid) : '' };
    });
  }

  /**
   * Corrige filas donde el API devuelve `uom_catalog_id` y `uom` desalineados, y opcionalmente reaplica
   * lo que el usuario acaba de guardar si el GET aún trae el catálogo anterior (típico al editar Pieza → FBM).
   */
  private reconcileUomsAfterLoad(catalogSnapshot?: Map<string, string>): void {
    if (!this.product?.uoms?.length) return;

    for (const u of this.product.uoms) {
      if (!u?.id) continue;
      const rowId = String(u.id);
      const wanted = catalogSnapshot?.get(rowId);
      const flat = String(u.uom_catalog_id || '');
      const nested = String(u.uom?.id || '');

      if (wanted && flat !== wanted) {
        u.uom_catalog_id = wanted;
        this.onUomCatalogChange(u, wanted);
        continue;
      }

      if (flat && nested && flat !== nested) {
        this.onUomCatalogChange(u, flat);
      }
    }
  }

  /** Evita que Angular reutilice mal la fila al cambiar el modelo de UOM. */
  trackByUomRow(_index: number, uom: any): string {
    return uom?.id || uom?._clientRowId || `row-${_index}`;
  }

  loadSubcategories(categoryId: string): void {
    this.productService.getSubCategories(categoryId).subscribe({
      next: (response) => {
        this.subcategories = [...(response.data || [])];
        this.cdr.detectChanges();
        console.log('Subcategories loaded:', this.subcategories.length);
      },
      error: (error) => {
        console.error('Error loading subcategories:', error);
      }
    });
  }

  /** Unifica SAT del API (`sat_clave` / `sat_code` / `codigo_sat`) en `sat_code` para el formulario. */
  private normalizeProductSatFields(product: Product): Product {
    const p = product as Product & { sat_clave?: string | null; codigo_sat?: string | null };
    p.sat_code = p.sat_code || p.sat_clave || p.codigo_sat || '';
    p.item_kind = p.item_kind === 'service' ? 'service' : 'goods';
    return p;
  }

  onCategoryChange(categoryId: string): void {
    if (!this.product) return;
    this.product.subcategory_id = null;
    this.product.subcategory = null;
    this.subcategories = [];
    if (categoryId) {
      this.loadSubcategories(categoryId);
    }
  }

  openCategoriesDialog(): void {
    const dialogRef = this.dialog.open(CategoriesDialogComponent, {
      width: '600px',
      height: '600px',
      disableClose: false
    });

    dialogRef.afterClosed().subscribe(() => {
      this.loadCatalogs();

      if (this.product?.category_id) {
        this.loadSubcategories(this.product.category_id);
      } else {
        this.subcategories = [];
      }
    });
  }

  /** Catálogo general de unidades. No asigna la unidad a este producto. */
  openUomCatalogDialog(): void {
    const dialogRef = this.dialog.open(UomsDialogComponent, {
      width: '600px',
      height: '600px',
      disableClose: false,
    });

    dialogRef.afterClosed().subscribe(() => {
      this.loadUomCatalog();
    });
  }

  loadProductAttributes(): void {
    this.productService
      .getProductAttributes({
        limit: 200,
        include_values: true
      })
      .pipe(
        finalize(() => {
          this.ngZone.run(() => this.cdr.detectChanges());
        })
      )
      .subscribe({
        next: (response) => {
          const list = this.parseProductAttributesResponse(response);
          // Nueva referencia para que *ngFor detecte cambios tras guardar
          this.ngZone.run(() => {
            this.productAttributes = [...list];
          });
        },
        error: (error) => {
          console.error('Error loading product attributes:', error);
          this.showNotification(
            error.error?.message || 'Error al cargar atributos del catálogo',
            'error'
          );
        }
      });
  }

  /** Cierra modal de atributo y sincroniza lista desde API (MatDialog + overlay). */
  dismissAttributeModal(): void {
    if (this.savingNested) return;
    this.closeNestedModalSafely(() => {
      this.attributeModalVisible = false;
      this.refreshAttributesAfterModalClose();
    });
  }

  /** Cierra modal de valor y sincroniza lista desde API. */
  dismissAttributeValueModal(): void {
    if (this.savingNested) return;
    this.closeNestedModalSafely(() => {
      this.attributeValueModalVisible = false;
      this.refreshAttributesAfterModalClose();
    });
  }

  /** Soporta varias formas de respuesta del listado de atributos. */
  private parseProductAttributesResponse(res: any): ProductAttribute[] {
    const rawList = this.extractAttributesArray(res);
    return rawList.map((a) => this.normalizeAttributeRow(a));
  }

  private extractAttributesArray(res: any): any[] {
    if (!res) return [];
    if (Array.isArray(res)) return res;
    if (Array.isArray(res.data)) return res.data;
    if (Array.isArray(res.items)) return res.items;
    if (Array.isArray(res.attributes)) return res.attributes;
    if (res.data && Array.isArray(res.data.data)) return res.data.data;
    if (res.data && Array.isArray(res.data.items)) return res.data.items;
    return [];
  }

  /** Normaliza `values` según distintas formas del API. */
  private normalizeAttributeRow(raw: any): ProductAttribute {
    const a = raw as ProductAttribute;
    return {
      ...a,
      values: this.parseAttributeValuesList(raw)
    };
  }

  private parseAttributeValuesList(attr: any): ProductAttributeValue[] {
    if (!attr) return [];
    if (Array.isArray(attr.values)) return attr.values;
    if (Array.isArray(attr.attribute_values)) return attr.attribute_values;
    if (Array.isArray(attr.product_attribute_values)) return attr.product_attribute_values;
    if (attr.data && Array.isArray(attr.data.values)) return attr.data.values;
    return [];
  }

  /** Tras cerrar modales overlay, forzar recarga en el siguiente tick para que la vista se actualice. */
  private refreshAttributesAfterModalClose(): void {
    setTimeout(() => {
      this.ngZone.run(() => this.loadProductAttributes());
    }, 0);
  }

  /** Recarga categorías, subcategorías y atributos del tenant en la pestaña Detalles. */
  private refreshDetallesSection(): void {
    this.loadCatalogs();
    if (this.product?.category_id) {
      this.loadSubcategories(this.product.category_id);
    } else {
      this.subcategories = [];
      this.cdr.detectChanges();
    }
  }

  openAttributeModal(attribute?: ProductAttribute): void {
    if (attribute) {
      this.attributeForm = {
        id: attribute.id,
        name: attribute.name,
        is_active: attribute.is_active ?? true
      };
    } else {
      this.attributeForm = this.getEmptyAttributeForm();
    }
    this.attributeModalVisible = true;
    this.syncDialogCloseGuard();
  }

  saveAttribute(): void {
    if (!this.attributeForm.name || !this.attributeForm.name.trim()) {
      this.showNotification('El nombre del atributo es requerido', 'error');
      return;
    }

    const body = {
      name: this.attributeForm.name.trim(),
      description: '',
      is_active: this.attributeForm.is_active ?? true
    };

    if (this.attributeForm.id) {
      if (!this.beginNestedSave()) return;
      this.productService.updateProductAttribute(this.attributeForm.id, body).subscribe({
        next: () => {
          this.endNestedSave();
          this.showNotification('Atributo actualizado correctamente', 'success');
          this.dismissAttributeModal();
        },
        error: (error) => {
          this.endNestedSave();
          console.error('Error updating attribute:', error);
          this.showNotification(error.error?.message || 'Error al actualizar atributo', 'error');
        }
      });
      return;
    }

    if (!this.beginNestedSave()) return;
    this.productService.createProductAttribute(body).subscribe({
      next: () => {
        this.endNestedSave();
        this.showNotification('Atributo creado correctamente', 'success');
        this.dismissAttributeModal();
      },
      error: (error) => {
        this.endNestedSave();
        console.error('Error creating attribute:', error);
        this.showNotification(error.error?.message || 'Error al crear atributo', 'error');
      }
    });
  }

  deleteAttribute(attribute: ProductAttribute): void {
    if (!confirm(`¿Eliminar atributo "${attribute.name}"?`)) return;

    this.productService.deleteProductAttribute(attribute.id).subscribe({
      next: () => {
        this.showNotification('Atributo eliminado correctamente', 'success');
        this.refreshAttributesAfterModalClose();
      },
      error: (error) => {
        console.error('Error deleting attribute:', error);
        this.showNotification(error.error?.message || 'Error al eliminar atributo', 'error');
      }
    });
  }

  openAttributeValueModal(attributeId: string, value?: ProductAttributeValue): void {
    if (value) {
      this.attributeValueForm = {
        id: value.id,
        attribute_id: attributeId,
        value: value.value,
        is_active: value.is_active ?? true
      };
    } else {
      this.attributeValueForm = this.getEmptyAttributeValueForm();
      this.attributeValueForm.attribute_id = attributeId;
    }
    this.attributeValueModalVisible = true;
    this.syncDialogCloseGuard();
  }

  saveAttributeValue(): void {
    if (!this.attributeValueForm.attribute_id) {
      this.showNotification('Selecciona un atributo', 'error');
      return;
    }
    if (!this.attributeValueForm.value || !this.attributeValueForm.value.trim()) {
      this.showNotification('El valor es requerido', 'error');
      return;
    }

    const body = {
      value: this.attributeValueForm.value.trim(),
      is_active: this.attributeValueForm.is_active ?? true
    };

    if (this.attributeValueForm.id) {
      if (!this.beginNestedSave()) return;
      this.productService.updateProductAttributeValue(
        this.attributeValueForm.attribute_id,
        this.attributeValueForm.id,
        body
      ).subscribe({
        next: () => {
          this.endNestedSave();
          this.showNotification('Valor actualizado correctamente', 'success');
          this.dismissAttributeValueModal();
        },
        error: (error) => {
          this.endNestedSave();
          console.error('Error updating attribute value:', error);
          this.showNotification(error.error?.message || 'Error al actualizar valor', 'error');
        }
      });
      return;
    }

    if (!this.beginNestedSave()) return;
    this.productService.createProductAttributeValue(
      this.attributeValueForm.attribute_id,
      body
    ).subscribe({
      next: () => {
        this.endNestedSave();
        this.showNotification('Valor agregado correctamente', 'success');
        this.dismissAttributeValueModal();
      },
      error: (error) => {
        this.endNestedSave();
        console.error('Error creating attribute value:', error);
        this.showNotification(error.error?.message || 'Error al agregar valor', 'error');
      }
    });
  }

  deleteAttributeValue(attributeId: string, value: ProductAttributeValue): void {
    if (!confirm(`¿Eliminar valor "${value.value}"?`)) return;

    this.productService.deleteProductAttributeValue(attributeId, value.id).subscribe({
      next: () => {
        this.showNotification('Valor eliminado correctamente', 'success');
        this.refreshAttributesAfterModalClose();
      },
      error: (error) => {
        console.error('Error deleting attribute value:', error);
        this.showNotification(error.error?.message || 'Error al eliminar valor', 'error');
      }
    });
  }

  private isServiceProduct(): boolean {
    return this.product?.item_kind === 'service';
  }

  private buildProductPayload(): CreateProductDto {
    return {
      // SKU bloqueado (PRD-03): no se manda para no chocar con la validación del API.
      sku: this.skuLocked ? undefined : this.product!.sku?.trim() || undefined,
      external_sku: this.product!.external_sku?.trim() || undefined,
      name: this.product!.name.trim(),
      description: this.product!.description?.trim() || '',
      sat_clave: this.product!.sat_code?.trim() || undefined,
      sat_code: this.product!.sat_code?.trim() || undefined,
      invoice_description: this.product!.invoice_description?.trim() || null,
      is_special_order: !!this.product!.is_special_order,
      item_kind: this.isServiceProduct() ? 'service' : 'goods',
      category_id: this.product!.category_id || undefined,
      subcategory_id: this.product!.subcategory_id || undefined,
      base_uom_id: this.product!.base_uom_id || undefined
    };
  }

  private applyCreatedProduct(newProduct: Product): void {
    this.markListChanged();
    const pendingUoms = this.product?.uoms ?? [];
    const id = String(newProduct?.id ?? '').trim();
    this.product = {
      ...this.product,
      ...newProduct,
      id,
      uoms: pendingUoms,
    };
    if (this.data) {
      this.data.isNew = false;
      this.data.product = this.product;
    }
    this.productUpdated.emit();
  }

  /** Crea el producto si aún no existe; las UOMs/precios requieren un ID persistido. */
  private ensureProductPersisted(onReady: (productId: string) => void): void {
    if (this.isPersistedProduct) {
      onReady(this.product!.id);
      return;
    }

    if (!this.isServiceProduct() && !this.product?.sku?.trim()) {
      this.showNotification('El SKU es requerido. Complétalo en Detalles antes de guardar UOMs.', 'error');
      return;
    }
    if (!this.product.name?.trim()) {
      this.showNotification('El nombre es requerido. Complétalo en Detalles antes de guardar UOMs.', 'error');
      return;
    }

    this.saving = true;
    this.cdr.detectChanges();

    this.productService.createProduct(this.buildProductPayload()).subscribe({
      next: (newProduct) => {
        this.applyCreatedProduct(newProduct);
        const productId = this.product?.id?.trim();
        if (!productId) {
          this.saving = false;
          this.cdr.detectChanges();
          this.showNotification(
            'El producto se creó, pero no se recibió su ID. Ciérralo y ábrelo desde el listado.',
            'error'
          );
          return;
        }
        onReady(productId);
      },
      error: (error) => {
        console.error('Error creating product:', error);
        this.saving = false;
        this.cdr.detectChanges();
        const errorMessage = error.error?.message || error.message || 'Error al crear el producto';
        this.showNotification(errorMessage, 'error');
      }
    });
  }

  get disableInventoryWarning(): string {
    const impact = this.disableImpact;
    if (!impact?.has_inventory) return '';
    const summary = impact.by_uom
      .map((row) => `${row.quantity} ${row.uom_name}`.trim())
      .filter(Boolean)
      .join(', ');
    const lots = impact.lot_count === 1 ? '1 lote' : `${impact.lot_count} lotes`;
    const stock = summary ? `${summary} en ${lots}` : lots;
    return `Tiene inventario (${stock}). Si lo deshabilitas, ese inventario se dará de baja.`;
  }

  loadDisableImpact(): void {
    const productId = this.product?.id?.trim();
    if (!productId) {
      this.disableImpact = null;
      return;
    }
    const request = ++this.disableImpactRequest;
    this.productService.getProductDisableImpact(productId).subscribe({
      next: (impact) => {
        if (request !== this.disableImpactRequest) return;
        this.disableImpact = impact;
        this.cdr.detectChanges();
      },
      error: () => {
        if (request !== this.disableImpactRequest) return;
        this.disableImpact = null;
        this.cdr.detectChanges();
      },
    });
  }

  disableProduct(): void {
    if (!this.product?.id || this.statusChanging || this.product.is_active === false) return;
    if (!this.disableImpact) {
      if (this.loadingDisableImpactAction) return;
      this.loadingDisableImpactAction = true;
      const productId = this.product.id;
      this.productService.getProductDisableImpact(productId).subscribe({
        next: (impact) => {
          this.loadingDisableImpactAction = false;
          this.disableImpact = impact;
          this.cdr.detectChanges();
          this.disableProduct();
        },
        error: (error) => {
          this.loadingDisableImpactAction = false;
          this.showNotification(
            resolveHttpErrorMessage(error, 'No se pudo revisar el inventario del producto'),
            'error',
          );
        },
      });
      return;
    }
    if ((this.disableImpact?.open_transfer_count ?? 0) > 0) {
      this.showNotification(
        'Hay transferencias abiertas. Recíbelas o cancélalas antes de deshabilitarlo.',
        'error',
      );
      return;
    }

    const name = this.product.name?.trim() || 'este producto';
    const warning = this.disableInventoryWarning;
    const message = warning
      ? `¿Deshabilitar «${name}»? ${warning} Dejará de aparecer en ventas.`
      : `¿Deshabilitar «${name}»? Dejará de aparecer en ventas y en el catálogo activo.`;

    this.dialog
      .open(ConfirmDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: false,
        data: {
          title: 'Deshabilitar producto',
          message,
          confirmText: 'Deshabilitar',
          cancelText: 'Cancelar',
          isDangerous: true,
        },
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          this.applyProductStatus(false, !!warning);
        }
      });
  }

  enableProduct(): void {
    if (!this.product?.id || this.statusChanging || this.product.is_active !== false) return;
    const name = this.product.name?.trim() || 'este producto';
    this.dialog
      .open(ConfirmDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: false,
        data: {
          title: 'Habilitar producto',
          message: `¿Habilitar «${name}»? Volverá a estar disponible. El inventario que se dio de baja no se restaura.`,
          confirmText: 'Habilitar',
          cancelText: 'Cancelar',
        },
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          this.applyProductStatus(true, false);
        }
      });
  }

  private applyProductStatus(isActive: boolean, writeOffInventory: boolean): void {
    const productId = this.product?.id?.trim();
    if (!productId || this.statusChanging) return;
    this.statusChanging = true;
    this.cdr.detectChanges();
    this.productService
      .updateProductStatus(productId, isActive, writeOffInventory)
      .pipe(finalize(() => {
        this.statusChanging = false;
        this.cdr.detectChanges();
      }))
      .subscribe({
        next: (updated) => {
          if (this.product) {
            this.product.is_active = updated.is_active ?? isActive;
          }
          this.loadDisableImpact();
          this.productUpdated.emit();
          this.showNotification(
            isActive
              ? 'Producto habilitado'
              : writeOffInventory
                ? 'Producto deshabilitado. El inventario se dio de baja.'
                : 'Producto deshabilitado',
            'success',
          );
        },
        error: (error) => {
          this.showNotification(
            resolveHttpErrorMessage(error, 'No se pudo cambiar el estado del producto'),
            'error',
          );
          this.loadDisableImpact();
        },
      });
  }

  save(): void {
    if (!this.product) return;

    // Validar campos requeridos
    if (!this.isServiceProduct() && !this.product.sku?.trim()) {
      this.showNotification('El SKU es requerido', 'error');
      return;
    }
    if (!this.product.name || !this.product.name.trim()) {
      this.showNotification('El nombre es requerido', 'error');
      return;
    }

    console.log('Starting save, setting saving = true');
    this.saving = true;
    this.cdr.detectChanges();

    const body = this.buildProductPayload();
    console.log('Saving product with body:', body);

    if (!this.isPersistedProduct) {
      this.productService.createProduct(body).subscribe({
        next: (newProduct) => {
          console.log('Product created successfully:', newProduct);
          this.applyCreatedProduct(newProduct);
          this.saving = false;
          this.cdr.detectChanges();
          this.showNotification('Producto creado correctamente. Ya puedes asignar UOMs.', 'success');
        },
        error: (error) => {
          console.error('Error creating product:', error);
          this.saving = false;
          this.cdr.detectChanges();
          const errorMessage = error.error?.message || error.message || 'Error al crear el producto';
          this.showNotification(errorMessage, 'error');
        }
      });
    } else {
      this.productService.updateProduct(this.product.id, body).subscribe({
        next: () => {
          console.log('Product saved successfully, setting saving = false');
          this.saving = false;
          this.cdr.detectChanges();
          this.showNotification('Producto actualizado correctamente', 'success');
          this.markListChanged();
          this.productUpdated.emit();
          this.reloadCurrentTab();
        },
        error: (error) => {
          console.error('Error updating product:', error);
          console.log('Error occurred, setting saving = false');
          this.saving = false;
          this.cdr.detectChanges();
          const errorMessage = error.error?.message || 'Error al actualizar el producto';
          this.showNotification(errorMessage, 'error');
        }
      });
    }
  }

  reloadCurrentTab(): void {
    if (!this.product) return;
    
    switch (this.activeTab) {
      case 'detalles':
        this.refreshDetallesSection();
        break;
      case 'uoms':
        this.loadProductUoms();
        break;
      case 'precios':
        this.loadProductPrices();
        break;
      case 'descuentos':
        this.loadProductDiscounts();
        break;
      case 'costos':
        this.loadVendorCosts();
        break;
      case 'fotos':
        this.loadProduct(this.product.id);
        break;
      default:
        break;
    }
  }

  openPhotoPicker(input: HTMLInputElement): void {
    if (this.uploadingPhoto || !this.product?.id) return;
    input.click();
  }

  /** Resaltado de la zona de foto mientras arrastran una imagen encima. */
  readonly photoDragOver = signal(false);

  onPhotoDragOver(event: DragEvent): void {
    if (this.uploadingPhoto || !this.product?.id) return;
    event.preventDefault();
    this.photoDragOver.set(true);
  }

  onPhotoDrop(event: DragEvent): void {
    event.preventDefault();
    this.photoDragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.showNotification('Solo se aceptan imágenes (JPG, PNG o WebP).', 'error');
      return;
    }
    this.uploadPhotoFile(file);
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.uploadPhotoFile(file);
    input.value = '';
  }

  private uploadPhotoFile(file: File): void {
    if (!this.product?.id || this.uploadingPhoto) return;
    const currentProduct = this.product;
    this.uploadingPhoto = true;

    this.productService.uploadProductPhoto(currentProduct.id, file).subscribe({
      next: (updatedProduct) => {
        this.product = {
          ...currentProduct,
          ...updatedProduct
        };
        this.uploadingPhoto = false;
        this.cdr.detectChanges();
        this.showNotification('Foto del producto actualizada', 'success');
      },
      error: (error) => {
        this.uploadingPhoto = false;
        this.cdr.detectChanges();
        const errorMessage = error?.error?.message || 'No se pudo subir la foto del producto';
        this.showNotification(errorMessage, 'error');
      }
    });
  }

  // ─── UOMs ───────────────────────────────────────────────────

  addUom(): void {
    if (!this.product) return;
    if (!this.isPersistedProduct) {
      this.showNotification('Primero crea el producto (nombre y SKU) para asignar UOMs.', 'info');
      return;
    }
    if (!this.product.uoms) this.product.uoms = [];
    
    // Crear nueva UOM vacía (temporal, sin ID hasta que se guarde)
    const newUom: any = {
      id: '', // Vacío hasta que se guarde
      _clientRowId: `new-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
      product_id: this.product.id,
      uom_catalog_id: '',
      factor: 1,
      is_base: this.product.uoms.length === 0, // Primera UOM es base por defecto
      parent_uom_id: null,
      uom_catalog: null,
      parent_uom: null
    };
    
    this.product.uoms.push(newUom);
  }

  removeUom(index: number): void {
    if (!this.product || !this.product.uoms) return;
    const uom = this.product.uoms[index];
    if (!uom) return;

    if (!uom.id) {
      // Fila nueva (no guardada): solo se quita de la tabla.
      this.product.uoms = this.product.uoms.filter((_, i) => i !== index);
      this.cdr.detectChanges();
      return;
    }

    const name = uom.uom?.name || uom.uom_catalog?.name || 'esta unidad';
    if (!confirm(`¿Quitar ${name} de este producto? También se borran sus precios, costos y descuentos.`)) return;
    this.saving = true;
    this.cdr.detectChanges();
    this.productService.deleteUOM(this.product.id, uom.id).pipe(
      finalize(() => {
        this.saving = false;
        this.cdr.detectChanges();
      }),
    ).subscribe({
      next: () => {
        // La app no usa zone.js: reasignar y detectar cambios para que la fila desaparezca.
        if (this.product?.uoms) {
          this.product.uoms = this.product.uoms.filter((row) => row.id !== uom.id);
        }
        this.showNotification(`${name} se quitó del producto`, 'success');
        this.markListChanged();
      },
      error: (error) => {
        this.showNotification(resolveHttpErrorMessage(error, 'No se pudo quitar la unidad'), 'error');
        // Si la fila ya no existía en el servidor, se recarga la tabla para quedar alineados.
        if (error?.status === 404) this.loadProductUoms();
      },
    });
  }

  onUomCatalogChange(uom: any, catalogId: string): void {
    if (!catalogId) {
      uom.uom_catalog_id = '';
      uom.uom_catalog = null;
      uom.uom = null;
      return;
    }
    const id = String(catalogId);
    uom.uom_catalog_id = id;
    const catalog = this.uomCatalog.find((c) => String(c.id) === id);
    if (catalog) {
      uom.uom_catalog = catalog;
      uom.uom = catalog;
    }
  }

  onBaseChange(index: number): void {
    if (!this.product || !this.product.uoms) return;

    const uom = this.product.uoms[index];

    if (!uom.is_base) {
      // Siempre debe haber una base: para cambiarla se marca otra unidad.
      if (!this.product.uoms.some((u, i) => i !== index && u.is_base)) {
        uom.is_base = true;
        this.showNotification('Para cambiar la base, marca otra unidad como base.', 'info');
        this.cdr.detectChanges();
      }
      return;
    }

    // Si se marca como base, desmarcar las demás y limpiar padre/factor.
    this.product.uoms.forEach((u, i) => {
      if (i !== index) u.is_base = false;
    });
    uom.parent_uom_id = null;
    uom.factor = 1;
    this.cdr.detectChanges();
  }

  /** Padres posibles: las otras filas con unidad elegida. El valor es su `uom_catalog_id` (así se guarda). */
  getAvailableParentUoms(currentIndex: number): any[] {
    if (!this.product || !this.product.uoms) return [];
    const current = this.product.uoms[currentIndex];
    return this.product.uoms.filter(
      (uom, index) =>
        index !== currentIndex &&
        !!uom.uom_catalog_id &&
        String(uom.uom_catalog_id) !== String(current?.uom_catalog_id ?? ''),
    );
  }

  saveUoms(): void {
    if (!this.product || !this.product.uoms) return;
    if (!this.isPersistedProduct) {
      this.showNotification('Primero crea el producto (nombre y SKU) para asignar UOMs.', 'info');
      return;
    }

    const rows = this.product.uoms;
    if (rows.filter((u) => u.is_base).length !== 1) {
      this.toast.warning('Marca exactamente una unidad como base');
      return;
    }
    if (!rows.every((u) => u.uom_catalog_id)) {
      this.toast.warning('Todas las filas deben tener una unidad seleccionada');
      return;
    }
    const catalogIds = rows.map((u) => String(u.uom_catalog_id));
    if (new Set(catalogIds).size !== catalogIds.length) {
      this.toast.warning('Hay una unidad repetida. Cada unidad se asigna una sola vez.');
      return;
    }
    const invalidFactors = rows.filter(
      (u) => !u.is_base && !(Number(u.factor) >= 0.0001),
    );
    if (invalidFactors.length > 0) {
      this.toast.warning('El factor debe ser mayor a 0 (acepta decimales, p. ej. 9.4)');
      return;
    }

    this.ensureProductPersisted((productId) => this.persistUoms(productId));
  }

  /**
   * Guarda todas las filas en una sola llamada (PUT, transacción en el API). Antes se mandaba un
   * POST/PATCH por fila en paralelo: al cambiar la base chocaban y quedaban filas creadas en el
   * servidor que la pantalla seguía viendo como nuevas ("ya está asignada" al volver a guardar).
   */
  private persistUoms(productId: string): void {
    const id = productId?.trim();
    if (!id || !this.product?.uoms?.length) {
      this.saving = false;
      if (!id) {
        this.showNotification('Guarda el producto (nombre y SKU) antes de asignar UOMs.', 'error');
      }
      this.cdr.detectChanges();
      return;
    }

    const payload = this.product.uoms.map((uom) => ({
      id: uom.id?.trim() || null,
      uom_catalog_id: String(uom.uom_catalog_id),
      factor: uom.is_base ? 1 : Number(uom.factor) || 1,
      is_base: !!uom.is_base,
      parent_uom_id: uom.is_base ? null : uom.parent_uom_id || null,
    }));

    this.saving = true;
    this.cdr.detectChanges();
    this.productService.syncUOMs(id, payload).pipe(
      finalize(() => {
        this.saving = false;
        this.cdr.detectChanges();
      }),
    ).subscribe({
      next: (uoms) => {
        if (this.product) {
          this.product.uoms = this.mapAssignedUomsResponse(uoms);
          this.reconcileUomsAfterLoad();
          this.mergeAssignedUomIdsIntoCatalog();
        }
        this.showNotification('Unidades guardadas', 'success');
        this.markListChanged();
      },
      error: (error) => {
        this.showNotification(resolveHttpErrorMessage(error, 'No se pudieron guardar las unidades'), 'error');
      },
    });
  }

  // ─── Precios ────────────────────────────────────────────────

  loadPriceLists(): void {
    this.productService.getPriceLists().subscribe({
      next: (lists) => {
        this.priceLists = Array.isArray(lists) ? lists : (lists as any).data || [];
        this.cdr.detectChanges();
        console.log('Price lists loaded:', this.priceLists.length);
      },
      error: (error) => {
        console.error('Error loading price lists:', error);
      }
    });
  }

  openPriceListModal(): void {
    this.priceListForm = {
      name: '',
      description: '',
      list_number: '',
      margin_percent: '',
      is_margin_default: false,
    };
    this.priceListModalVisible = true;
    this.syncDialogCloseGuard();
  }

  savePriceList(): void {
    if (!this.priceListForm.name || !this.priceListForm.name.trim()) {
      this.toast.warning('Por favor ingresa un nombre para la lista de precios');
      return;
    }

    const listNumber = this.parseOptionalListNumber(this.priceListForm.list_number);
    const margin = this.parseOptionalMargin(this.priceListForm.margin_percent);
    if (listNumber === 'invalid') {
      this.toast.warning('El número de lista debe ser un entero del 1 al 9999');
      return;
    }
    if (margin === 'invalid') {
      this.toast.warning('El margen debe ser un porcentaje válido');
      return;
    }

    const data: {
      name: string;
      description: string;
      list_number?: number;
      margin_percent?: number;
      is_margin_default?: boolean;
    } = {
      name: this.priceListForm.name.trim(),
      description: this.priceListForm.description?.trim() || '',
      is_margin_default: this.priceListForm.is_margin_default === true,
    };
    if (listNumber != null) data.list_number = listNumber;
    if (margin != null) data.margin_percent = margin;

    console.log('Creating price list:', data);

    if (!this.beginNestedSave()) return;
    this.productService.createPriceList(data).subscribe({
      next: (newList) => {
        this.endNestedSave();
        this.closeNestedModalSafely(() => {
          this.priceListModalVisible = false;
        });
        this.showNotification('Lista de precios creada correctamente', 'success');
        if (newList.is_margin_default) {
          this.applyMarginPriceList(newList.id, true);
        }
        this.priceLists.push(newList);
        this.priceForm.price_list_id = newList.id;
      },
      error: (error) => {
        this.endNestedSave();
        console.error('Error creating price list:', error);
        this.showNotification('Error al crear la lista de precios: ' + (error.error?.message || error.message), 'error');
      }
    });
  }

  toggleMarginPriceList(price: ProductPrice): void {
    const priceListId = price.price_list_id;
    if (!priceListId || this.savingMarginList) return;
    const next = !price.price_list?.is_margin_default;
    this.savingMarginList = true;
    this.productService.updatePriceList(priceListId, { is_margin_default: next }).subscribe({
      next: () => {
        this.applyMarginPriceList(priceListId, next);
        this.savingMarginList = false;
        this.cdr.detectChanges();
        this.showNotification(
          next
            ? 'Esta lista se usa en los márgenes'
            : 'Los márgenes vuelven a la lista activa más antigua',
          'success',
        );
      },
      error: (error) => {
        this.savingMarginList = false;
        this.cdr.detectChanges();
        this.showNotification(error.error?.message || 'No se pudo marcar la lista', 'error');
      },
    });
  }

  private applyMarginPriceList(priceListId: string, active: boolean): void {
    this.priceLists = this.priceLists.map((list) => ({
      ...list,
      is_margin_default: active && list.id === priceListId,
    }));
    for (const row of this.product?.prices ?? []) {
      if (!row.price_list) continue;
      row.price_list.is_margin_default = active && row.price_list_id === priceListId;
    }
  }

  private parseOptionalListNumber(value: unknown): number | null | 'invalid' {
    if (value == null || String(value).trim() === '') return null;
    const text = String(value).trim();
    if (!/^\d+$/.test(text)) return 'invalid';
    const number = Number(text);
    if (number < 1 || number > 9999) return 'invalid';
    return number;
  }

  private parseOptionalMargin(value: unknown): number | null | 'invalid' {
    if (value == null || String(value).trim() === '') return null;
    const text = String(value).trim().replace(',', '.');
    if (!/^-?\d+(\.\d{1,2})?$/.test(text)) return 'invalid';
    const number = Number(text);
    if (number < -100 || number > 999.99) return 'invalid';
    return number;
  }

  openPriceModal(price?: ProductPrice): void {
    if (!this.requireAssignedUoms('precio')) {
      return;
    }

    if (this.priceLists.length === 0) {
      this.loadPriceLists();
    }

    if (price) {
      this.priceForm = {
        id: price.id,
        price_list_id: price.price_list_id,
        product_id: price.product_id,
        product_uom_id: price.product_uom_id,
        price: price.price,
        currency: this.isUsdPrice(price) ? 'USD' : 'MXN',
        iva_percentage: (price as any).iva_percentage ?? null,
        ieps_percentage: (price as any).ieps_percentage ?? null
      };
    } else {
      this.priceForm = this.getEmptyPriceForm();
      if (this.product) {
        this.priceForm.product_id = this.product.id;
      }
    }
    this.loadUsdSaleRate();
    this.priceModalVisible = true;
    this.syncDialogCloseGuard();
    this.cdr.detectChanges();
    console.log('Price form set:', this.priceForm);
  }

  savePrice(): void {
    if (!this.requireAssignedUoms('precio')) {
      return;
    }
    if (!this.priceForm.price_list_id) {
      this.toast.warning('Por favor selecciona una lista de precios');
      return;
    }
    if (!this.priceForm.product_uom_id) {
      this.toast.warning('Por favor selecciona una UOM');
      return;
    }
    if (!this.priceForm.price || this.priceForm.price <= 0) {
      this.toast.warning('Por favor ingresa un precio válido');
      return;
    }

    const body = {
      price_list_id: this.priceForm.price_list_id,
      product_uom_id: this.priceForm.product_uom_id,
      price: Number(this.priceForm.price),
      currency: (this.priceForm.currency === 'USD' ? 'USD' : 'MXN') as 'MXN' | 'USD',
      iva_percentage: Number(this.priceForm.iva_percentage) || 0,
      ieps_percentage: this.iepsToSave(this.priceForm.ieps_percentage)
    };

    if (this.priceForm.id) {
      if (!this.beginNestedSave()) return;
      const updateData = {
        price: body.price,
        currency: body.currency,
        iva_percentage: body.iva_percentage,
        ieps_percentage: body.ieps_percentage
      };
      
      this.productService.updateProductPrice(this.product!.id, this.priceForm.id, updateData).subscribe({
        next: () => {
          this.endNestedSave();
          this.showNotification('Precio actualizado correctamente', 'success');
          this.markListChanged();
          this.reloadCurrentTab();
          this.dismissPriceModal();
        },
        error: (error) => {
          this.endNestedSave();
          console.error('Error updating price:', error);
          this.showNotification('Error al actualizar el precio', 'error');
        }
      });
    } else {
      if (!this.beginNestedSave()) return;
      this.productService.createProductPrice(this.product!.id, body).subscribe({
        next: () => {
          this.endNestedSave();
          this.showNotification('Precio creado correctamente', 'success');
          this.markListChanged();
          this.reloadCurrentTab();
          this.dismissPriceModal();
        },
        error: (error) => {
          this.endNestedSave();
          console.error('Error saving price:', error);
          this.showNotification('Error al guardar el precio', 'error');
        }
      });
    }
  }

  deletePrice(priceId: string): void {
    if (!confirm('¿Estás seguro de eliminar este precio?')) return;
    
    this.productService.deleteProductPrice(this.product!.id, priceId).subscribe({
      next: () => {
        this.showNotification('Precio eliminado correctamente', 'success');
        this.markListChanged();
        this.reloadCurrentTab();
      },
      error: (error) => {
        console.error('Error deleting price:', error);
        this.showNotification('Error al eliminar el precio', 'error');
      }
    });
  }

  // ─── Costos ─────────────────────────────────────────────────

  openCostModal(cost?: VendorProductPrice): void {
    if (!this.requireAssignedUoms('costo')) {
      return;
    }

    if (this.vendors.length === 0) {
      this.loadVendors();
    }

    if (cost) {
      this.costForm = {
        id: cost.id,
        vendor_id: cost.vendor_id,
        product_id: cost.product_id,
        product_uom_id: cost.product_uom_id,
        cost: cost.cost,
        currency: cost.currency === 'USD' ? 'USD' : 'MXN',
        iva_percentage: cost.iva_percentage ?? null,
        ieps_percentage: cost.ieps_percentage ?? null
      };
    } else {
      this.costForm = this.getEmptyCostForm();
      if (this.product) {
        this.costForm.product_id = this.product.id;
      }
    }
    this.costModalVisible = true;
    this.syncDialogCloseGuard();
    this.cdr.detectChanges();
  }

  saveCost(): void {
    if (!this.requireAssignedUoms('costo')) {
      return;
    }
    if (!this.costForm.vendor_id) {
      this.showNotification('Por favor selecciona un proveedor', 'error');
      return;
    }
    if (!this.costForm.product_uom_id) {
      this.showNotification('Por favor selecciona una UOM', 'error');
      return;
    }
    if (!this.costForm.cost || this.costForm.cost <= 0) {
      this.showNotification('Por favor ingresa un costo válido', 'error');
      return;
    }

    const currency: 'MXN' | 'USD' = this.costForm.currency === 'USD' ? 'USD' : 'MXN';
    const body = {
      vendor_id: this.costForm.vendor_id,
      product_uom_id: this.costForm.product_uom_id,
      cost: Number(this.costForm.cost),
      iva_percentage: Number(this.costForm.iva_percentage) || 0,
      ieps_percentage: this.iepsToSave(this.costForm.ieps_percentage),
      currency
    };

    if (this.costForm.id) {
      if (!this.beginNestedSave()) return;
      this.productService.updateVendorCost(this.product!.id, this.costForm.id, {
        cost: body.cost,
        iva_percentage: body.iva_percentage,
        ieps_percentage: body.ieps_percentage,
        currency: body.currency
      }).subscribe({
        next: () => {
          this.endNestedSave();
          this.showNotification('Costo actualizado correctamente', 'success');
          this.markListChanged();
          this.reloadCurrentTab();
          this.dismissCostModal();
        },
        error: (error) => {
          this.endNestedSave();
          console.error('Error updating cost:', error);
          const errorMessage = error.error?.message || 'Error al actualizar el costo';
          this.showNotification(errorMessage, 'error');
        }
      });
    } else {
      if (!this.beginNestedSave()) return;
      this.productService.createVendorCost(this.product!.id, body).subscribe({
        next: () => {
          this.endNestedSave();
          this.showNotification('Costo creado correctamente', 'success');
          this.markListChanged();
          this.reloadCurrentTab();
          this.dismissCostModal();
        },
        error: (error) => {
          this.endNestedSave();
          console.error('Error saving cost:', error);
          const errorMessage = error.error?.message || 'Error al guardar el costo';
          this.showNotification(errorMessage, 'error');
        }
      });
    }
  }

  deleteCost(costId: string): void {
    if (!confirm('¿Estás seguro de eliminar este costo?')) return;
    
    this.productService.deleteVendorCost(this.product!.id, costId).subscribe({
      next: () => {
        this.showNotification('Costo eliminado correctamente', 'success');
        this.markListChanged();
        this.reloadCurrentTab();
      },
      error: (error) => {
        console.error('Error deleting cost:', error);
        const errorMessage = error.error?.message || 'Error al eliminar el costo';
        this.showNotification(errorMessage, 'error');
      }
    });
  }

  // ─── Descuentos ─────────────────────────────────────────────

  openDiscountModal(discount?: ProductDiscount): void {
    if (!this.product?.id) {
      this.showNotification('Guarda el producto antes de configurar descuentos', 'error');
      return;
    }
    if (!this.requireAssignedUoms('descuento')) {
      return;
    }

    if (!this.product.prices || this.product.prices.length === 0) {
      this.loadProductPrices();
    }

    if (discount) {
      this.discountForm = {
        id: discount.id,
        name: discount.name,
        discount_type: discount.discount_type,
        value: discount.value,
        product_uom_id: discount.product_uom_id,
        is_active: discount.is_active ?? true,
        valid_from: this.toDateInputValue(discount.valid_from),
        valid_to: this.toDateInputValue(discount.valid_to)
      };
    } else {
      this.discountForm = this.getEmptyDiscountForm();
    }

    this.discountModalVisible = true;
    this.syncDialogCloseGuard();
    this.cdr.detectChanges();
  }

  saveDiscount(): void {
    if (!this.requireAssignedUoms('descuento')) {
      return;
    }
    const name = (this.discountForm.name || '').trim();
    if (!name) {
      this.showNotification('El nombre es requerido', 'error');
      return;
    }
    if (name.length > 120) {
      this.showNotification('El nombre no puede exceder 120 caracteres', 'error');
      return;
    }

    const value = Number(this.discountForm.value);
    if (!value || value <= 0) {
      this.showNotification('Ingresa un valor mayor a 0', 'error');
      return;
    }
    if (this.discountForm.discount_type === 'percentage' && value > 100) {
      this.showNotification('El porcentaje no puede ser mayor a 100', 'error');
      return;
    }

    const validFrom = this.discountForm.valid_from || null;
    const validTo = this.discountForm.valid_to || null;
    if (validFrom && validTo && validFrom > validTo) {
      this.showNotification('La fecha de inicio debe ser anterior o igual a la fecha de fin', 'error');
      return;
    }

    const productUomId = this.discountForm.product_uom_id || null;
    if (productUomId && this.product?.uoms?.length) {
      const uomExists = this.product.uoms.some(u => u.id === productUomId);
      if (!uomExists) {
        this.showNotification('La UOM seleccionada no existe en este producto', 'error');
        return;
      }
    }

    const body = {
      name,
      discount_type: this.discountForm.discount_type as ProductDiscountType,
      value,
      product_uom_id: productUomId,
      is_active: this.discountForm.is_active ?? true,
      valid_from: validFrom,
      valid_to: validTo
    };

    const productId = this.product!.id;
    const request$ = this.discountForm.id
      ? this.productService.updateProductDiscount(productId, this.discountForm.id, body)
      : this.productService.createProductDiscount(productId, body);

    if (!this.beginNestedSave()) return;
    request$.subscribe({
      next: () => {
        this.endNestedSave();
        this.showNotification(
          this.discountForm.id ? 'Descuento actualizado correctamente' : 'Descuento creado correctamente',
          'success'
        );
        this.reloadCurrentTab();
        this.dismissDiscountModal();
      },
      error: (error) => {
        this.endNestedSave();
        console.error('Error saving discount:', error);
        this.showNotification(this.getDiscountApiErrorMessage(error), 'error');
      }
    });
  }

  deleteDiscount(discount: ProductDiscount): void {
    if (!confirm(`¿Eliminar el descuento «${discount.name}»?`)) return;

    this.productService.deleteProductDiscount(this.product!.id, discount.id).subscribe({
      next: () => {
        this.showNotification('Descuento eliminado correctamente', 'success');
        this.reloadCurrentTab();
      },
      error: (error) => {
        console.error('Error deleting discount:', error);
        this.showNotification(this.getDiscountApiErrorMessage(error), 'error');
      }
    });
  }

  getDiscountTypeLabel(type: ProductDiscountType): string {
    return type === 'percentage' ? 'Porcentaje' : 'Monto fijo';
  }

  formatDiscountValue(discount: ProductDiscount): string {
    if (discount.discount_type === 'percentage') {
      return `${discount.value}%`;
    }
    return `$${discount.value.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  formatUnitAmount(value: number | string | null | undefined): string {
    return formatStoredUnitAmount(value);
  }

  formatDiscountValidity(discount: ProductDiscount): string {
    if (!discount.valid_from && !discount.valid_to) {
      return 'Siempre';
    }
    const from = discount.valid_from ? this.formatShortDate(discount.valid_from) : '—';
    const to = discount.valid_to ? this.formatShortDate(discount.valid_to, true) : '—';
    return `${from} – ${to}`;
  }

  getDiscountUomLabel(discount: ProductDiscount): string {
    return discount.product_uom?.uom?.name || 'Todas';
  }

  getDiscountPreview(): { basePrice: number; discountedPrice: number; savings: number } | null {
    const basePrice = this.getReferencePriceForDiscount();
    if (basePrice == null) return null;

    const value = Number(this.discountForm.value);
    if (!value || value <= 0) return null;

    let discountedPrice: number;
    if (this.discountForm.discount_type === 'percentage') {
      discountedPrice = basePrice * (1 - value / 100);
    } else {
      discountedPrice = Math.max(0, basePrice - value);
    }

    return {
      basePrice,
      discountedPrice,
      savings: Math.max(0, basePrice - discountedPrice)
    };
  }

  private getReferencePriceForDiscount(): number | null {
    const prices = this.product?.prices;
    if (!prices?.length) return null;

    const selectedUomId = this.discountForm.product_uom_id;
    const matchingPrices = selectedUomId
      ? prices.filter(p => p.product_uom_id === selectedUomId)
      : prices;

    if (!matchingPrices.length) return null;

    const defaultListPrice = matchingPrices.find(p => p.price_list?.is_default);
    const reference = defaultListPrice ?? matchingPrices[0];
    return Number(reference.price);
  }

  private getDiscountApiErrorMessage(error: any): string {
    const status = error?.status;
    if (status === 404) {
      return 'Producto o descuento no encontrado';
    }
    if (status === 409) {
      return 'Ya existe un descuento con ese nombre para este producto';
    }
    return error?.error?.message || 'Error al procesar el descuento';
  }

  private toDateInputValue(value?: string | null): string {
    if (!value) return '';
    return value.length >= 10 ? value.slice(0, 10) : value;
  }

  private formatShortDate(value: string, includeYear = false): string {
    const date = new Date(`${value.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(date.getTime())) return value;
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    if (includeYear) {
      return `${day}/${month}/${date.getFullYear()}`;
    }
    return `${day}/${month}`;
  }

  // ─── Helpers ────────────────────────────────────────────────

  getEmptyPriceForm(): any {
    return {
      id: '',
      price_list_id: '',
      product_id: '',
      product_uom_id: '',
      price: null,
      currency: 'MXN',
      iva_percentage: 8,
      ieps_percentage: null
    };
  }

  getEmptyDiscountForm(): any {
    return {
      id: '',
      name: '',
      discount_type: 'percentage' as ProductDiscountType,
      value: null,
      product_uom_id: null,
      is_active: true,
      valid_from: '',
      valid_to: ''
    };
  }

  getEmptyCostForm(): any {
    return {
      id: '',
      vendor_id: '',
      product_id: '',
      product_uom_id: '',
      cost: null,
      currency: 'MXN',
      iva_percentage: null,
      ieps_percentage: null
    };
  }

  getEmptyAttributeForm(): any {
    return {
      id: '',
      name: '',
      is_active: true
    };
  }

  getEmptyAttributeValueForm(): any {
    return {
      id: '',
      attribute_id: '',
      value: '',
      is_active: true
    };
  }

  catalogGross(base: unknown, iva: unknown, ieps: unknown): number {
    return (Number(base) || 0) + (Number(iva) || 0) + (this.showIeps ? Number(ieps) || 0 : 0);
  }

  catalogHint(baseLabel: string, base: unknown, iva: unknown, ieps: unknown): string {
    const lines = [
      `${baseLabel}: $${this.money(base)}`,
      `IVA: $${this.money(iva)}`,
    ];
    if (this.showIeps) {
      lines.push(`IEPS: $${this.money(ieps)}`);
    }
    lines.push(`Total: $${this.money(this.catalogGross(base, iva, ieps))}`);
    return lines.join('\n');
  }

  private money(value: unknown): string {
    return (Number(value) || 0).toFixed(2);
  }

  private iepsToSave(raw: unknown): number {
    if (this.showIeps) return Number(raw) || 0;
    if (!this.iepsPolicyReady) return Number(raw) || 0;
    if (this.tenantIepsEnabled) return Number(raw) || 0;
    return 0;
  }

  private loadIepsPolicy(): void {
    if (typeof this.data?.iepsEnabled === 'boolean') {
      this.showIeps = this.data.iepsEnabled;
      this.iepsLocked = true;
    } else if (this.data?.fiscalConfigurationId) {
      this.fiscalConfigService.getFiscalConfiguration(this.data.fiscalConfigurationId).subscribe({
        next: (config) => {
          this.showIeps = isFiscalFlagOn(config?.ieps_enabled, true);
          this.iepsLocked = true;
          this.cdr.detectChanges();
        },
        error: () => {
          if (this.iepsPolicyReady) {
            this.showIeps = this.tenantIepsEnabled;
            this.cdr.detectChanges();
          }
        },
      });
    }

    this.fiscalConfigService.listFiscalConfigurations({ status: 'active', limit: 100 }).subscribe({
      next: (res) => {
        const payload = Array.isArray(res) ? res : (res?.data ?? []);
        const rows = Array.isArray(payload) ? payload : [];
        this.tenantIepsEnabled = rows.length
          ? rows.some((row) => isFiscalFlagOn(row.ieps_enabled, true))
          : true;
        this.iepsPolicyReady = true;
        if (!this.iepsLocked) this.showIeps = this.tenantIepsEnabled;
        this.cdr.detectChanges();
      },
      error: () => {
        this.tenantIepsEnabled = true;
        this.iepsPolicyReady = true;
        if (!this.iepsLocked) this.showIeps = true;
        this.cdr.detectChanges();
      },
    });
  }

  getUomName(uomId: string): string {
    if (!this.product || !this.product.uoms) return '';
    const uom = this.product.uoms.find(u => u.id === uomId);
    return uom?.name || '';
  }

  getPriceListName(priceListId: string): string {
    const list = this.priceLists.find(l => l.id === priceListId);
    return list?.name || '';
  }
}
