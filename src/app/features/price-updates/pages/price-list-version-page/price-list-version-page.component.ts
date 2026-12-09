import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  OnDestroy,
  OnInit,
  afterNextRender,
  computed,
  signal,
  HostListener,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ProductDetailModalComponent } from '../../../settings/components/product-detail-modal/product-detail-modal.component';
import { PRODUCT_DETAIL_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import {
  FilterChip,
  FilterChipsComponent,
  PageHeaderComponent,
  StatStripComponent,
  StatStripItem,
} from '../../../../core/components/list-page';
import { AuthService } from '../../../../core/services/auth.service';
import { ListAddEvent, ListSaveEvent } from '../../components/list-picker/list-picker.component';
import { ToastService } from '../../../../core/services/toast.service';
import { ConfirmDialogComponent } from '../../components/confirm-dialog/confirm-dialog.component';
import { ListPickerComponent } from '../../components/list-picker/list-picker.component';
import { PublishDialogComponent } from '../../components/publish-dialog/publish-dialog.component';
import { VersionSendsPanelComponent } from '../../components/version-sends-panel/version-sends-panel.component';
import { PRICE_UPDATE_PERMISSIONS } from '../../config/permissions.config';
import { SheetFilter, VersionDetail, VersionList } from '../../models/price-list-version.model';
import { PriceListVersionService } from '../../services/price-list-version.service';
import {
  ViewRow,
  ViewSlot,
  applyMarginPrices,
  editorValue,
  meanCost,
  parseAmount,
  refreshView,
  toView,
  validityText,
} from '../../utils/price-update-calc';
import { VERSION_STATUS } from '../../utils/version-status';

type CostField = 'c1' | 'c2' | 'pc';
type Tab = 'prices' | 'sends';
type Confirm = 'discard' | 'margins' | null;

interface EditState {
  productId: string;
  field: CostField | 'price';
  slotKey?: string;
  initial: string;
}

const VISIBLE_KEY = 'pu.visibleLists';

const FILTER_LABELS: Record<SheetFilter, string> = {
  all: 'Todos',
  cost_changed: 'Costo cambió',
  price_changed: 'Precio cambió',
  no_purchase: 'Sin compra',
  no_price: 'Sin precio',
};

/** Hoja de una versión: borrador editable o publicada de solo lectura, y pestaña de envíos. */
@Component({
  selector: 'app-price-list-version-page',
  standalone: true,
  imports: [
    PageHeaderComponent,
    StatStripComponent,
    FilterChipsComponent,
    ListPickerComponent,
    PublishDialogComponent,
    ConfirmDialogComponent,
    VersionSendsPanelComponent,
  ],
  templateUrl: './price-list-version-page.component.html',
  styleUrl: './price-list-version-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceListVersionPageComponent implements OnInit, OnDestroy {
  readonly detail = signal<VersionDetail | null>(null);
  readonly rows = signal<ViewRow[]>([]);
  readonly loading = signal(true);
  readonly sheetLoading = signal(false);
  readonly page = signal(1);
  readonly total = signal(0);
  readonly search = signal('');
  readonly filter = signal<SheetFilter>('all');
  readonly tab = signal<Tab>('prices');
  readonly editing = signal<EditState | null>(null);
  readonly savingIds = signal<ReadonlySet<string>>(new Set());
  readonly visibleIds = signal<ReadonlySet<string>>(new Set());
  readonly savingLists = signal(false);
  readonly busy = signal<'refresh' | 'margins' | 'discard' | null>(null);
  readonly showPublish = signal(false);
  readonly confirm = signal<Confirm>(null);
  readonly editingName = signal(false);
  readonly limit = signal(40);
  readonly pageSizes = [20, 40, 80, 100];
  readonly statusMap = VERSION_STATUS;

  readonly canEdit: boolean;
  readonly canPublish: boolean;
  readonly canSend: boolean;

  readonly version = computed(() => this.detail()?.version ?? null);
  readonly isDraft = computed(() => this.version()?.status === 'draft');
  readonly lists = computed(() => this.detail()?.lists ?? []);
  readonly visibleLists = computed(() => {
    const visible = this.visibleIds();
    const shown = this.lists().filter((list) => visible.has(list.id));
    return shown.length ? shown : this.lists();
  });
  readonly editableLists = computed(() => this.lists().filter((list) => list.editable));
  readonly marginTargets = computed(() => this.editableLists().filter((list) => list.margin_percent != null));
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.limit())));
  readonly hiddenEditable = computed(() => {
    const visible = new Set(this.visibleLists().map((list) => list.id));
    return this.editableLists().filter((list) => !visible.has(list.id)).length;
  });

  readonly stats = computed<StatStripItem[]>(() => {
    const stats = this.detail()?.stats;
    if (!stats) return [];
    return [
      { key: 'all', label: 'Productos', count: stats.products, meta: `${this.lists().length} listas en la versión` },
      {
        key: 'cost_changed',
        label: 'Costo cambió',
        count: stats.cost_changed,
        meta: 'PC distinto al de la vigente',
        tone: stats.cost_changed ? 'late' : 'default',
      },
      {
        key: 'price_changed',
        label: 'Precio cambió',
        count: stats.price_changed,
        meta: `${this.version()?.changed_prices ?? 0} precios en total`,
        tone: stats.price_changed ? 'good' : 'default',
      },
      { key: 'no_purchase', label: 'Sin compra', count: stats.no_purchase, meta: 'Sin C1 ni C2' },
      { key: 'no_price', label: 'Sin precio', count: stats.no_price, meta: 'Sin precio en ninguna lista' },
    ];
  });

  readonly chips = computed<FilterChip[]>(() => {
    const chips: FilterChip[] = [];
    if (this.filter() !== 'all') chips.push({ key: 'filter', label: FILTER_LABELS[this.filter()] });
    if (this.search().trim()) chips.push({ key: 'search', label: `"${this.search().trim()}"` });
    return chips;
  });

  private versionId = '';
  private searchTimer?: ReturnType<typeof setTimeout>;
  private skipCommit = false;
  private alive = true;

  constructor(
    private readonly api: PriceListVersionService,
    private readonly toast: ToastService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly injector: Injector,
    private readonly dialog: MatDialog,
    auth: AuthService,
  ) {
    this.canEdit = auth.hasPermission(PRICE_UPDATE_PERMISSIONS.update);
    this.canPublish = auth.hasPermission(PRICE_UPDATE_PERMISSIONS.publish);
    this.canSend = auth.hasPermission(PRICE_UPDATE_PERMISSIONS.send);
  }

  ngOnInit(): void {
    this.versionId = this.route.snapshot.paramMap.get('id') ?? '';
    if (this.route.snapshot.queryParamMap.get('tab') === 'sends') this.tab.set('sends');
    this.loadDetail(true);
  }

  ngOnDestroy(): void {
    this.alive = false;
    clearTimeout(this.searchTimer);
  }

  // ---------------------------------------------------------------------------
  // Navegación, filtros y listas
  // ---------------------------------------------------------------------------

  back(): void {
    this.router.navigate(['/price-updates']);
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'sends' ? 'sends' : null },
      replaceUrl: true,
    });
  }

  applyFilter(key: string | null): void {
    const next = (key ?? 'all') as SheetFilter;
    this.filter.set(this.filter() === next ? 'all' : next);
    this.page.set(1);
    this.loadSheet();
  }

  onSearch(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page.set(1);
      this.loadSheet();
    }, 280);
  }

  clearChip(key: string): void {
    if (key === 'filter') this.filter.set('all');
    if (key === 'search') this.search.set('');
    this.page.set(1);
    this.loadSheet();
  }

  clearAll(): void {
    this.filter.set('all');
    this.search.set('');
    this.page.set(1);
    this.loadSheet();
  }

  /** Rango visible en la paginación web ("41–80"). */
  readonly rangeStart = computed(() => (this.total() ? (this.page() - 1) * this.limit() + 1 : 0));
  readonly rangeEnd = computed(() => Math.min(this.page() * this.limit(), this.total()));

  setLimit(value: string): void {
    const size = Number(value);
    if (!this.pageSizes.includes(size) || size === this.limit()) return;
    this.limit.set(size);
    this.page.set(1);
    this.loadSheet();
  }

  prev(): void {
    if (this.page() <= 1) return;
    this.page.update((page) => page - 1);
    this.loadSheet();
  }

  next(): void {
    if (this.page() >= this.pageCount()) return;
    this.page.update((page) => page + 1);
    this.loadSheet();
  }

  onVisibleChange(ids: ReadonlySet<string>): void {
    this.visibleIds.set(ids);
    try {
      localStorage.setItem(VISIBLE_KEY, JSON.stringify([...ids]));
    } catch {
      /* sin almacenamiento local */
    }
    this.rebuildRows();
  }

  onEditableChange(ids: string[]): void {
    const current = this.detail();
    if (!current || !this.isDraft()) return;
    this.savingLists.set(true);
    // Optimista: el engrane responde al instante.
    this.detail.set({
      ...current,
      lists: current.lists.map((list) => ({ ...list, editable: ids.includes(list.id) })),
    });
    this.rebuildRows();
    this.api.update(current.version.id, { editable_list_ids: ids }).subscribe({
      next: (detail) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        this.detail.set(detail);
        this.rebuildRows();
      },
      error: (err) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        this.detail.set(current);
        this.rebuildRows();
        this.toast.show(err?.error?.message || 'No se pudo guardar', 'error');
      },
    });
  }

  /** Nombre o margen de una lista desde el engrane "Listas". */
  onListSave(event: ListSaveEvent): void {
    const current = this.detail();
    if (!current || !this.isDraft()) return event.done(false);
    this.savingLists.set(true);
    this.api.updateList(current.version.id, event.id, event.changes).subscribe({
      next: (detail) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        this.detail.set(detail);
        this.rebuildRows();
        event.done(true);
        const marginChanged = event.changes.margin_percent !== undefined;
        this.toast.show(marginChanged ? 'Margen guardado. Usa Aplicar márgenes para recalcular precios.' : 'Lista guardada', 'success');
      },
      error: (err) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        event.done(false);
        this.toast.show(err?.error?.message || 'No se pudo guardar la lista', 'error');
      },
    });
  }

  /** Agrega al borrador una lista existente o una nueva; queda visible y editable. */
  onListAdd(event: ListAddEvent): void {
    const current = this.detail();
    if (!current || !this.isDraft()) return event.done(false);
    const before = new Set(current.lists.map((list) => list.id));
    this.savingLists.set(true);
    this.api.addList(current.version.id, event.body).subscribe({
      next: (detail) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        this.detail.set(detail);
        const added = detail.lists.filter((list) => !before.has(list.id)).map((list) => list.id);
        this.onVisibleChange(new Set([...this.visibleIds(), ...added]));
        this.loadSheet();
        event.done(true);
        this.toast.show('Lista agregada al borrador', 'success');
      },
      error: (err) => {
        if (!this.alive) return;
        this.savingLists.set(false);
        event.done(false);
        this.toast.show(err?.error?.message || 'No se pudo agregar la lista', 'error');
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Acciones del borrador
  // ---------------------------------------------------------------------------

  saveName(raw: string): void {
    this.editingName.set(false);
    const name = raw.trim();
    const current = this.version();
    if (!current || !name || name === current.name) return;
    this.api.update(current.id, { name }).subscribe({
      next: (detail) => this.detail.set(detail),
      error: (err) => this.toast.show(err?.error?.message || 'No se pudo renombrar', 'error'),
    });
  }

  refreshCosts(): void {
    if (this.busy()) return;
    this.busy.set('refresh');
    this.api.refresh(this.versionId).subscribe({
      next: (result) => {
        if (!this.alive) return;
        this.busy.set(null);
        this.detail.set(result.detail);
        const extra =
          result.added_products || result.added_prices
            ? ` · ${result.added_products} productos y ${result.added_prices} precios nuevos`
            : '';
        this.toast.show(`Costos actualizados${extra}`, 'success');
        this.loadSheet();
      },
      error: (err) => {
        if (!this.alive) return;
        this.busy.set(null);
        this.toast.show(err?.error?.message || 'No se pudieron actualizar los costos', 'error');
      },
    });
  }

  askMargins(): void {
    if (!this.marginTargets().length) {
      this.toast.show('Las listas que modificas no tienen margen. Asígnalo en el engrane Listas.', 'info');
      return;
    }
    this.confirm.set('margins');
  }

  marginsDetail(): string {
    const labels = this.marginTargets()
      .map((list) => `${list.label} (${Number(list.margin_percent)}%)`)
      .join(', ');
    return `Listas: ${labels}. Los precios capturados a mano en esas listas se reemplazan.`;
  }

  runMargins(): void {
    if (this.busy()) return;
    this.busy.set('margins');
    this.api.applyMargins(this.versionId, this.marginTargets().map((list) => list.id)).subscribe({
      next: (result) => {
        if (!this.alive) return;
        this.busy.set(null);
        this.confirm.set(null);
        this.detail.set(result.detail);
        this.toast.show('Márgenes aplicados a todo el borrador', 'success');
        this.loadSheet();
      },
      error: (err) => {
        if (!this.alive) return;
        this.busy.set(null);
        this.toast.show(err?.error?.message || 'No se pudieron aplicar los márgenes', 'error');
      },
    });
  }

  runDiscard(): void {
    if (this.busy()) return;
    this.busy.set('discard');
    this.api.discard(this.versionId).subscribe({
      next: () => {
        this.busy.set(null);
        this.toast.show('Borrador descartado', 'success');
        this.router.navigate(['/price-updates']);
      },
      error: (err) => {
        this.busy.set(null);
        this.toast.show(err?.error?.message || 'No se pudo descartar', 'error');
      },
    });
  }

  onPublished(detail: VersionDetail): void {
    this.showPublish.set(false);
    this.detail.set(detail);
    this.toast.show(`${detail.version.name} publicada`, 'success');
    this.rebuildRows();
    this.setTab('sends');
  }

  currentVersionName(): string | null {
    // La versión de la que salió este borrador es la vigente al crearlo.
    return this.version()?.base_version?.name ?? null;
  }

  // ---------------------------------------------------------------------------
  // Edición en celdas
  // ---------------------------------------------------------------------------

  isSaving(productId: string): boolean {
    return this.savingIds().has(productId);
  }

  canEditCells(): boolean {
    return this.canEdit && this.isDraft();
  }

  isEditingCost(productId: string, field: CostField): boolean {
    const edit = this.editing();
    return edit?.productId === productId && edit.field === field;
  }

  isEditingPrice(productId: string, slotKey: string): boolean {
    const edit = this.editing();
    return edit?.productId === productId && edit.field === 'price' && edit.slotKey === slotKey;
  }

  beginCost(row: ViewRow, field: CostField): void {
    if (!this.canEditCells() || this.isSaving(row.id)) return;
    const value = field === 'c1' ? row.cost1 : field === 'c2' ? row.cost2 : row.average;
    this.editing.set({ productId: row.id, field, initial: editorValue(value) });
    this.focusEditor();
  }

  beginPrice(row: ViewRow, slot: ViewSlot): void {
    if (!this.canEditCells() || !slot.editable || !slot.uomId || this.isSaving(row.id)) return;
    this.editing.set({
      productId: row.id,
      field: 'price',
      slotKey: slot.key,
      initial: editorValue(slot.price ?? slot.calculated ?? slot.current),
    });
    this.focusEditor();
  }

  onEditorKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      (event.target as HTMLInputElement).blur();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.skipCommit = true;
      this.editing.set(null);
      (event.target as HTMLInputElement).blur();
    }
  }

  commitCost(row: ViewRow, field: CostField, raw: string): void {
    const edit = this.editing();
    if (this.skipCommit || !edit || edit.productId !== row.id || edit.field !== field) {
      this.skipCommit = false;
      return;
    }
    this.editing.set(null);
    const parsed = parseAmount(raw);
    if (parsed === 'invalid') {
      this.toast.show('Escribe un costo válido', 'error');
      return;
    }
    if (field === 'c1' && parsed === row.cost1) return;
    if (field === 'c2' && parsed === row.cost2) return;
    if (field === 'pc' && parsed === row.average) return;

    const cost1 = field === 'c1' ? parsed : row.cost1;
    const cost2 = field === 'c2' ? parsed : row.cost2;
    // PC vacío = regresa al promedio de C1 y C2.
    const averageManual = field === 'pc' ? parsed != null : row.averageManual;
    const average =
      field === 'pc' ? (parsed ?? meanCost([cost1, cost2])) : averageManual ? row.average : meanCost([cost1, cost2]);

    const previous = row;
    let next: ViewRow = { ...row, cost1, cost2, average, averageManual };
    next = applyMarginPrices(next, this.editableLists());
    this.replaceRow(refreshView(next, this.visibleLists()));

    const body =
      field === 'c1' ? { cost_1: parsed } : field === 'c2' ? { cost_2: parsed } : { average_cost: parsed };
    this.saveRow(row.id, body, previous);
  }

  commitPrice(row: ViewRow, slot: ViewSlot, raw: string): void {
    const edit = this.editing();
    if (this.skipCommit || !edit || edit.slotKey !== slot.key || !slot.uomId) {
      this.skipCommit = false;
      return;
    }
    this.editing.set(null);
    const parsed = parseAmount(raw);
    if (parsed === 'invalid' || parsed == null) {
      this.toast.show('Escribe un precio válido', 'error');
      return;
    }
    if (slot.price != null && parsed === slot.price) return;

    const previous = row;
    const prices = row.prices.map((price) =>
      price.price_list_id === slot.listId && price.product_uom_id === slot.uomId ? { ...price, price: parsed } : price,
    );
    if (!prices.some((price) => price.price_list_id === slot.listId && price.product_uom_id === slot.uomId)) {
      prices.push({ price_list_id: slot.listId, product_uom_id: slot.uomId, price: parsed, previous_price: null });
    }
    this.replaceRow(refreshView({ ...row, prices }, this.visibleLists()));
    this.saveRow(
      row.id,
      { prices: [{ price_list_id: slot.listId, product_uom_id: slot.uomId, price: parsed }] },
      previous,
    );
  }

  /** Lista cuyo nombre se ve en el encabezado (toque en iPad o clic). */
  readonly openListTip = signal<string | null>(null);

  toggleListTip(listId: string, event: Event): void {
    event.stopPropagation();
    this.openListTip.update((current) => (current === listId ? null : listId));
  }

  @HostListener('document:click')
  closeListTip(): void {
    if (this.openListTip()) this.openListTip.set(null);
  }

  listTip(list: VersionList): string {
    const margin = list.margin_percent == null ? 'Sin margen' : `Margen ${Number(list.margin_percent)}%`;
    const state = this.isDraft() ? (list.editable ? 'Se modifica en este borrador' : 'Bloqueada en este borrador') : '';
    return [list.name, margin, state].filter(Boolean).join(' · ');
  }

  marginText(list: VersionList): string {
    return list.margin_percent == null ? 'Sin margen' : `${Number(list.margin_percent)}%`;
  }

  validity(): string {
    const version = this.version();
    return version ? validityText(version.valid_from, version.valid_to) : '';
  }

  /** Menú al dar clic en el nombre del producto (igual que en Inventario). */
  readonly productMenu = signal<{ productId: string; x: number; y: number } | null>(null);

  openProductMenu(event: MouseEvent, row: ViewRow): void {
    event.stopPropagation();
    const menuWidth = 240;
    const x = Math.min(event.clientX, window.innerWidth - menuWidth - 8);
    const y = Math.min(event.clientY + 6, window.innerHeight - 60);
    const current = this.productMenu();
    this.productMenu.set(current?.productId === row.id ? null : { productId: row.id, x, y });
  }

  openProductConfig(productId: string): void {
    this.productMenu.set(null);
    this.dialog
      .open(ProductDetailModalComponent, {
        ...PRODUCT_DETAIL_DIALOG_CONFIG,
        data: { product: { id: productId }, isNew: false },
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed === true) this.loadSheet();
      });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClickMenu(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.pv-row-menu, .name-btn')) return;
    this.productMenu.set(null);
  }

  slotTitle(slot: ViewSlot): string {
    const parts = [slot.uomTitle];
    if (slot.price == null && slot.current != null) parts.push(`Precio actual del catálogo: ${slot.currentText}. Esta versión aún no lo cambia`);
    if (slot.changed) parts.push(`Vigente: ${slot.previousText}`);
    if (slot.manual) parts.push(`Capturado a mano · por margen sería ${slot.calculated?.toFixed(2)}`);
    if (this.isDraft() && !slot.editable) parts.push('Lista bloqueada en este borrador');
    return parts.join(' · ');
  }

  // ---------------------------------------------------------------------------
  // Carga
  // ---------------------------------------------------------------------------

  private loadDetail(withSheet: boolean): void {
    this.loading.set(true);
    this.api.detail(this.versionId).subscribe({
      next: (detail) => {
        if (!this.alive) return;
        this.detail.set(detail);
        this.initVisible(detail);
        this.loading.set(false);
        if (withSheet) this.loadSheet();
      },
      error: (err) => {
        if (!this.alive) return;
        this.loading.set(false);
        this.toast.show(err?.status === 404 ? 'La versión no existe' : 'No se pudo cargar la versión', 'error');
        if (err?.status === 404) this.router.navigate(['/price-updates']);
      },
    });
  }

  private loadSheet(): void {
    this.sheetLoading.set(true);
    this.editing.set(null);
    this.api
      .sheet(this.versionId, { page: this.page(), limit: this.limit(), search: this.search(), filter: this.filter() })
      .subscribe({
        next: (sheet) => {
          if (!this.alive) return;
          this.rows.set(sheet.data.map((row) => toView(row, this.visibleLists())));
          this.total.set(sheet.meta.total);
          this.sheetLoading.set(false);
        },
        error: () => {
          if (!this.alive) return;
          this.sheetLoading.set(false);
          this.toast.show('No se pudo cargar la hoja', 'error');
        },
      });
  }

  /** Recarga solo los conteos (después de guardar celdas). */
  private refreshStats(): void {
    this.api.detail(this.versionId).subscribe({
      next: (detail) => {
        if (!this.alive) return;
        const current = this.detail();
        // Conserva las listas editables locales si el engrane está guardando.
        this.detail.set(this.savingLists() && current ? { ...detail, lists: current.lists } : detail);
      },
    });
  }

  private initVisible(detail: VersionDetail): void {
    const ids = new Set(detail.lists.map((list) => list.id));
    let stored: string[] = [];
    try {
      stored = JSON.parse(localStorage.getItem(VISIBLE_KEY) || '[]');
    } catch {
      stored = [];
    }
    const kept = stored.filter((id) => ids.has(id));
    // En un borrador, lo que se modifica siempre se ve.
    for (const list of detail.lists) if (list.editable && !kept.includes(list.id)) kept.push(list.id);
    this.visibleIds.set(new Set(kept.length ? kept : [...ids]));
  }

  private rebuildRows(): void {
    const lists = this.visibleLists();
    this.rows.update((rows) => rows.map((row) => refreshView(row, lists)));
  }

  private saveRow(
    productId: string,
    body: Parameters<PriceListVersionService['updateRow']>[2],
    previous: ViewRow,
  ): void {
    this.markSaving(productId, true);
    this.api.updateRow(this.versionId, productId, body).subscribe({
      next: (saved) => {
        if (!this.alive) return;
        this.markSaving(productId, false);
        this.replaceRow(toView(saved, this.visibleLists()));
        this.refreshStats();
      },
      error: (err) => {
        if (!this.alive) return;
        this.markSaving(productId, false);
        this.replaceRow(previous);
        this.toast.show(err?.error?.message || 'No se pudo guardar', 'error');
      },
    });
  }

  private replaceRow(row: ViewRow): void {
    this.rows.update((rows) => rows.map((item) => (item.id === row.id ? row : item)));
  }

  private markSaving(productId: string, saving: boolean): void {
    this.savingIds.update((current) => {
      const next = new Set(current);
      if (saving) next.add(productId);
      else next.delete(productId);
      return next;
    });
  }

  /** Enfoca el editor visible (la tabla y las tarjetas existen a la vez; una está oculta). */
  private focusEditor(): void {
    afterNextRender(
      () => {
        const editors = Array.from(document.querySelectorAll<HTMLInputElement>('.pv-editor'));
        const editor = editors.find((item) => item.offsetParent !== null) ?? editors[0];
        editor?.focus();
        editor?.select();
      },
      { injector: this.injector },
    );
  }
}
