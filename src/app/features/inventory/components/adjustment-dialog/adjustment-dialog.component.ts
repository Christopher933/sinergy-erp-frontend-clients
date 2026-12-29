import { Component, ElementRef, Inject, OnInit, ViewChild, computed, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, debounceTime, of, switchMap, tap } from 'rxjs';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Camera, Pencil, Plus, Search, Trash2, X } from 'lucide-angular';
import { LucideAngularModule } from 'lucide-angular';
import { InventoryAdjustmentService } from '../../services/inventory-adjustment.service';
import { InventoryService } from '../../services/inventory.service';
import {
  ADJUSTMENT_REASON_OPTIONS,
  AdjustmentProductOption,
  InventoryAdjustment,
  InventoryAdjustmentLine,
  InventoryAdjustmentLinePayload,
  InventoryAdjustmentLineType,
  InventoryAdjustmentReason,
  InventoryAdjustmentSourceBatch,
  InventoryAdjustmentUser,
} from '../../models/inventory-adjustment.model';
import { InventoryLocationFiscal } from '../../models/inventory-location.model';
import { INVENTORY_ADJUSTMENT_PERMISSIONS } from '../../config/permissions.config';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { RemoveTrailingZerosPipe } from '../../../../core/pipes/remove-trailing-zeros.pipe';
import { formatBusinessDateTime, formatCompactBusinessDate } from '../../../../core/utils/api-datetime.util';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { BATCH_DETAIL_DIALOG_OPTIONS } from '../../../../core/config/batch-detail-dialog.config';
import { fiscalOptionLabel } from '../../utils/transfer-location.util';
import { adjustmentMoney, adjustmentStatusTone, inheritedUnitCost } from '../../utils/inventory-adjustment.util';

export interface AdjustmentDialogData {
  /** Ajuste existente. Sin id se abre "Nuevo ajuste". */
  adjustmentId?: string;
  /** Almacén preseleccionado (p. ej. desde una auditoría). */
  warehouseId?: string;
  /** Al crear, abre de una vez el formulario de ese tipo de renglón. */
  startWith?: InventoryAdjustmentLineType;
}

type ActionPanel = 'authorize' | 'reject' | 'cancel' | null;

/** Formulario de renglón (alta o edición). */
interface LineDraft {
  id: string | null;
  line_type: InventoryAdjustmentLineType;
  reason: InventoryAdjustmentReason;
  notes: string;
  source: InventoryAdjustmentSourceBatch | null;
  source_quantity: string;
  product: AdjustmentProductOption | null;
  uom_id: string;
  quantity: string;
  unit_cost_mxn: string;
}

@Component({
  selector: 'app-adjustment-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, RemoveTrailingZerosPipe, SpinnerComponent],
  templateUrl: './adjustment-dialog.component.html',
  styleUrl: './adjustment-dialog.component.scss',
})
export class AdjustmentDialogComponent implements OnInit {
  @ViewChild('evidenceInput') evidenceInput?: ElementRef<HTMLInputElement>;

  readonly X = X;
  readonly Plus = Plus;
  readonly Search = Search;
  readonly Trash2 = Trash2;
  readonly Pencil = Pencil;
  readonly Camera = Camera;
  readonly reasons = ADJUSTMENT_REASON_OPTIONS;

  adjustment = signal<InventoryAdjustment | null>(null);
  loading = signal(false);
  saving = signal(false);
  acting = signal(false);

  // Nuevo ajuste
  locations = signal<InventoryLocationFiscal[]>([]);
  fiscalId = signal('');
  branchId = signal('');
  warehouseId = signal('');
  newNotes = signal('');
  branches = computed(() => this.locations().find((fiscal) => fiscal.id === this.fiscalId())?.branches ?? []);
  warehouses = computed(() => this.branches().find((branch) => branch.id === this.branchId())?.warehouses ?? []);

  // Renglón
  draft = signal<LineDraft | null>(null);
  sourceSearch = signal('');
  sourceCandidates = signal<InventoryAdjustmentSourceBatch[]>([]);
  searchingSource = signal(false);
  productSearch = signal('');
  productCandidates = signal<AdjustmentProductOption[]>([]);
  searchingProduct = signal(false);
  /** Ya hubo al menos una búsqueda (para mostrar "sin resultados" sin toast). */
  sourceSearched = signal(false);
  productSearched = signal(false);
  private readonly sourceQuery$ = new Subject<{ term: string; immediate: boolean }>();
  private readonly productQuery$ = new Subject<string>();

  // Acciones
  actionPanel = signal<ActionPanel>(null);
  actionNotes = signal('');
  evidenceLineId: string | null = null;

  status = computed(() => this.adjustment()?.status ?? null);
  isDraft = computed(() => this.status() === 'draft');
  lines = computed(() => this.adjustment()?.lines ?? []);

  /** Costo que heredará el lote nuevo (vista previa en el formulario). */
  draftInheritedCost = computed(() => {
    const draft = this.draft();
    if (!draft || draft.line_type !== 'reclassification' || !draft.source) return null;
    return inheritedUnitCost(draft.source.unit_cost_mxn, draft.source_quantity, draft.quantity);
  });

  draftUoms = computed(() => this.draft()?.product?.uoms ?? []);

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: AdjustmentDialogData,
    private dialogRef: MatDialogRef<AdjustmentDialogComponent, boolean>,
    private dialog: MatDialog,
    private adjustments: InventoryAdjustmentService,
    private inventoryService: InventoryService,
    private auth: AuthService,
    private toast: ToastService,
  ) {
    this.dialogRef.addPanelClass('aud-modal-panel');

    // Búsquedas en vivo: al escribir (con pausa) o al abrir el formulario; switchMap descarta respuestas viejas.
    this.sourceQuery$
      .pipe(
        switchMap(({ term, immediate }) =>
          (immediate ? of(term) : of(term).pipe(debounceTime(300))).pipe(
            switchMap((value) => this.fetchSources(value)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((batches) => {
        this.searchingSource.set(false);
        this.sourceSearched.set(true);
        this.sourceCandidates.set(batches);
      });

    this.productQuery$
      .pipe(
        debounceTime(300),
        tap((term) => {
          if (term.length < 2) {
            this.productCandidates.set([]);
            this.productSearched.set(false);
            this.searchingProduct.set(false);
          }
        }),
        switchMap((term) => (term.length < 2 ? of(null) : this.fetchProducts(term))),
        takeUntilDestroyed(),
      )
      .subscribe((products) => {
        if (!products) return;
        this.searchingProduct.set(false);
        this.productSearched.set(true);
        this.productCandidates.set(products);
      });
  }

  get canCreate(): boolean {
    return this.auth.hasAdminRole() || this.auth.hasPermission(INVENTORY_ADJUSTMENT_PERMISSIONS.create);
  }

  get canAuthorize(): boolean {
    return this.auth.hasAdminRole() || this.auth.hasPermission(INVENTORY_ADJUSTMENT_PERMISSIONS.authorize);
  }

  get canEdit(): boolean {
    return this.isDraft() && this.canCreate;
  }

  ngOnInit(): void {
    if (this.data?.adjustmentId) {
      this.load(this.data.adjustmentId);
      return;
    }
    this.inventoryService.getLocations().subscribe({
      next: (locations) => {
        this.locations.set(locations);
        this.applyInitialWarehouse();
      },
      error: (err) => this.toast.error(err?.message || 'No se pudo cargar el catálogo de almacenes'),
    });
  }

  // ---------------------------------------------------------------------------
  // Nuevo ajuste
  // ---------------------------------------------------------------------------

  fiscalLabel(fiscal: InventoryLocationFiscal): string {
    return fiscalOptionLabel(fiscal);
  }

  onFiscalChange(id: string): void {
    this.fiscalId.set(id);
    this.branchId.set('');
    this.warehouseId.set('');
  }

  onBranchChange(id: string): void {
    this.branchId.set(id);
    this.warehouseId.set('');
  }

  createDraft(): void {
    const warehouseId = this.warehouseId();
    if (!warehouseId || this.saving()) return;
    this.saving.set(true);
    this.adjustments.create(warehouseId, this.newNotes().trim()).subscribe({
      next: (adjustment) => {
        this.saving.set(false);
        this.adjustment.set(adjustment);
        this.toast.success(`${adjustment.folio} creado`);
        if (this.data?.startWith) this.startLine(this.data.startWith);
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(err?.message || 'No se pudo crear el ajuste');
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Renglones
  // ---------------------------------------------------------------------------

  startLine(type: InventoryAdjustmentLineType): void {
    this.resetSearches();
    this.draft.set({
      id: null,
      line_type: type,
      reason: type === 'reclassification' ? 'capture_error' : 'count_surplus',
      notes: '',
      source: null,
      source_quantity: '',
      product: null,
      uom_id: '',
      quantity: '',
      unit_cost_mxn: '',
    });
    if (type === 'reclassification') this.loadSources();
  }

  editLine(line: InventoryAdjustmentLine): void {
    this.resetSearches();
    this.draft.set({
      id: line.id,
      line_type: line.line_type,
      reason: line.reason,
      notes: line.notes ?? '',
      source: line.source_batch,
      source_quantity: line.source_quantity ?? '',
      product: {
        id: line.product_id,
        name: line.product_name,
        sku: line.product_sku,
        uoms: [{ uom_id: line.uom_id, name: line.uom_name, is_base: true }],
      },
      uom_id: line.uom_id,
      quantity: line.quantity,
      unit_cost_mxn: line.line_type === 'manual_entry' ? line.unit_cost_mxn ?? '' : '',
    });
    // Trae todas las unidades del producto para poder cambiarla.
    this.adjustments.searchProducts(line.product_sku || line.product_name).subscribe({
      next: (products) => {
        const match = products.find((product) => product.id === line.product_id);
        if (match) this.patchDraft({ product: match });
      },
    });
  }

  cancelLine(): void {
    this.draft.set(null);
    this.resetSearches();
  }

  patchDraft(patch: Partial<LineDraft>): void {
    const current = this.draft();
    if (current) this.draft.set({ ...current, ...patch });
  }

  setLineType(type: InventoryAdjustmentLineType): void {
    const current = this.draft();
    if (!current || current.line_type === type) return;
    this.patchDraft({
      line_type: type,
      reason: type === 'reclassification' ? 'capture_error' : 'count_surplus',
      source: null,
      source_quantity: '',
      unit_cost_mxn: '',
    });    if (type === 'reclassification') this.loadSources();
  }

  onSourceSearch(term: string): void {
    this.sourceSearch.set(term);
    this.searchingSource.set(true);
    this.sourceQuery$.next({ term: term.trim(), immediate: false });
  }

  /** Lotes con existencia del almacén (sin texto: los primeros). */
  loadSources(): void {
    this.searchingSource.set(true);
    this.sourceQuery$.next({ term: this.sourceSearch().trim(), immediate: true });
  }

  changeSource(): void {
    this.patchDraft({ source: null });
    this.loadSources();
  }

  private fetchSources(term: string): Observable<InventoryAdjustmentSourceBatch[]> {
    const adjustment = this.adjustment();
    if (!adjustment) return of([]);
    return this.adjustments.searchSourceBatches(adjustment.warehouse.id, term).pipe(
      catchError((err) => {
        this.toast.error(err?.message || 'No se pudieron buscar lotes');
        return of([]);
      }),
    );
  }

  pickSource(batch: InventoryAdjustmentSourceBatch): void {
    this.patchDraft({ source: batch, source_quantity: this.draft()?.source_quantity || batch.available_quantity || '' });
    this.sourceCandidates.set([]);
  }

  onProductSearch(term: string): void {
    this.productSearch.set(term);
    this.searchingProduct.set(term.trim().length >= 2);
    this.productQuery$.next(term.trim());
  }

  private fetchProducts(term: string): Observable<AdjustmentProductOption[]> {
    return this.adjustments.searchProducts(term).pipe(
      catchError((err) => {
        this.toast.error(err?.message || 'No se pudieron buscar productos');
        return of([]);
      }),
    );
  }

  pickProduct(product: AdjustmentProductOption): void {
    const base = product.uoms.find((uom) => uom.is_base) ?? product.uoms[0];
    this.patchDraft({ product, uom_id: base?.uom_id ?? '' });
    this.productCandidates.set([]);
    if (!product.uoms.length) {
      this.toast.error(`${product.name} no tiene unidad de medida configurada; configúrala en el producto`);
    }
  }

  uomNames(product: AdjustmentProductOption): string {
    return product.uoms.length ? product.uoms.map((uom) => uom.name).join(', ') : 'Sin unidad';
  }

  draftUomName(): string {
    const draft = this.draft();
    return draft?.product?.uoms.find((uom) => uom.uom_id === draft.uom_id)?.name ?? '';
  }

  draftError(): string | null {
    const draft = this.draft();
    if (!draft) return null;
    if (draft.line_type === 'reclassification') {
      if (!draft.source) return 'Elige el lote de origen';
      const out = Number(draft.source_quantity);
      if (!(out > 0)) return 'Captura cuánto sale del lote';
      if (out > Number(draft.source.available_quantity ?? 0) + 0.0005) return 'Sale más de lo que tiene el lote';
    }
    if (!draft.product) return 'Elige el producto que entra';
    if (!draft.uom_id) return 'El producto no tiene unidad';
    if (!(Number(draft.quantity) > 0)) return 'Captura la cantidad que entra';
    if (draft.line_type === 'reclassification' && draft.source?.product_id === draft.product.id && draft.source.uom_id === draft.uom_id) {
      return 'El lote ya es de ese producto y unidad';
    }
    if (draft.line_type === 'manual_entry' && !(Number(draft.unit_cost_mxn) > 0)) return 'Captura el costo unitario';
    if (draft.reason === 'other' && !draft.notes.trim()) return 'Escribe una nota para el motivo "Otro"';
    return null;
  }

  saveLine(): void {
    const adjustment = this.adjustment();
    const draft = this.draft();
    if (!adjustment || !draft || this.saving() || this.draftError()) return;
    const isReclass = draft.line_type === 'reclassification';
    const payload: InventoryAdjustmentLinePayload = {
      line_type: draft.line_type,
      reason: draft.reason,
      notes: draft.notes.trim() || null,
      source_batch_id: isReclass ? draft.source?.id ?? null : null,
      source_quantity: isReclass ? Number(draft.source_quantity) : null,
      product_id: draft.product!.id,
      uom_id: draft.uom_id,
      quantity: Number(draft.quantity),
      unit_cost_mxn: isReclass ? null : Number(draft.unit_cost_mxn),
    };
    this.saving.set(true);
    const request = draft.id
      ? this.adjustments.updateLine(adjustment.id, draft.id, payload)
      : this.adjustments.addLine(adjustment.id, payload);
    request.subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.adjustment.set(updated);
        this.cancelLine();
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(err?.message || 'No se pudo guardar el renglón');
      },
    });
  }

  removeLine(line: InventoryAdjustmentLine): void {
    const adjustment = this.adjustment();
    if (!adjustment || this.saving()) return;
    this.saving.set(true);
    this.adjustments.removeLine(adjustment.id, line.id).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.adjustment.set(updated);
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(err?.message || 'No se pudo quitar el renglón');
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Evidencia
  // ---------------------------------------------------------------------------

  pickEvidence(line: InventoryAdjustmentLine): void {
    this.evidenceLineId = line.id;
    const input = this.evidenceInput?.nativeElement;
    if (!input) return;
    input.value = '';
    input.click();
  }

  onEvidenceSelected(event: Event): void {
    const adjustment = this.adjustment();
    const file = (event.target as HTMLInputElement).files?.[0];
    const lineId = this.evidenceLineId;
    if (!adjustment || !file || !lineId) return;
    if (file.size > 10 * 1024 * 1024) {
      this.toast.error('La foto no debe pasar de 10 MB');
      return;
    }
    this.saving.set(true);
    this.adjustments.uploadEvidence(adjustment.id, lineId, file).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.adjustment.set(updated);
        this.toast.success('Foto guardada');
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(err?.message || 'No se pudo subir la foto');
      },
    });
  }

  openEvidence(line: InventoryAdjustmentLine): void {
    const adjustment = this.adjustment();
    if (!adjustment) return;
    // Se abre la pestaña antes de la llamada para que el navegador no la bloquee.
    const tab = window.open('', '_blank');
    this.adjustments.evidenceUrl(adjustment.id, line.id).subscribe({
      next: (url) => {
        if (tab && url) tab.location.href = url;
        else if (url) window.open(url, '_blank');
      },
      error: (err) => {
        tab?.close();
        this.toast.error(err?.message || 'No se pudo abrir la foto');
      },
    });
  }

  removeEvidence(line: InventoryAdjustmentLine): void {
    const adjustment = this.adjustment();
    if (!adjustment || this.saving()) return;
    this.saving.set(true);
    this.adjustments.removeEvidence(adjustment.id, line.id).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.adjustment.set(updated);
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(err?.message || 'No se pudo quitar la foto');
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Flujo
  // ---------------------------------------------------------------------------

  submit(): void {
    const adjustment = this.adjustment();
    if (!adjustment || this.acting()) return;
    if (!adjustment.lines.length) {
      this.toast.error('Agrega al menos un renglón');
      return;
    }
    this.acting.set(true);
    this.adjustments.submit(adjustment.id).subscribe({
      next: (updated) => {
        this.acting.set(false);
        this.adjustment.set(updated);
        this.toast.success(`${updated.folio} enviado a autorización`);
      },
      error: (err) => {
        this.acting.set(false);
        this.toast.error(err?.message || 'No se pudo enviar');
      },
    });
  }

  openAction(panel: ActionPanel): void {
    this.actionNotes.set('');
    this.actionPanel.set(panel);
  }

  closeAction(): void {
    this.actionPanel.set(null);
    this.actionNotes.set('');
  }

  confirmAction(): void {
    const adjustment = this.adjustment();
    const panel = this.actionPanel();
    if (!adjustment || !panel || this.acting()) return;
    const notes = this.actionNotes().trim();
    if (panel === 'reject' && notes.length < 3) {
      this.toast.error('Escribe el motivo del rechazo');
      return;
    }
    const request =
      panel === 'authorize'
        ? this.adjustments.authorize(adjustment.id, notes)
        : panel === 'reject'
          ? this.adjustments.reject(adjustment.id, notes)
          : this.adjustments.cancel(adjustment.id, notes);
    this.acting.set(true);
    request.subscribe({
      next: (updated) => {
        this.acting.set(false);
        this.adjustment.set(updated);
        this.closeAction();
        if (panel === 'authorize') this.toast.success(`${updated.folio} autorizado: existencia aplicada`);
        else if (panel === 'reject') this.toast.success(`${updated.folio} regresó a borrador`);
        else this.toast.success(`${updated.folio} cancelado`);
      },
      error: (err) => {
        this.acting.set(false);
        this.toast.error(err?.message || 'No se pudo completar la acción');
      },
    });
  }

  openBatch(batchId: string | undefined): void {
    if (!batchId) return;
    void import('../batch-detail-dialog/batch-detail-dialog.component').then(({ BatchDetailDialogComponent }) => {
      this.dialog.open(BatchDetailDialogComponent, { ...BATCH_DETAIL_DIALOG_OPTIONS, data: { batchId } });
    });
  }

  close(): void {
    this.dialogRef.close(!!this.adjustment());
  }

  // ---------------------------------------------------------------------------
  // Vista
  // ---------------------------------------------------------------------------

  statusTone(): string {
    return adjustmentStatusTone(this.status());
  }

  money(value: string | number | null | undefined): string {
    return adjustmentMoney(value);
  }

  userName(user: InventoryAdjustmentUser | null | undefined): string {
    return user?.name?.trim() || user?.email || '—';
  }

  formatDate(value?: string | null): string {
    const parts = formatBusinessDateTime(value);
    if (!parts) return '—';
    return `${formatCompactBusinessDate(value)} · ${parts.time}`;
  }

  warehouseLabel(adjustment: InventoryAdjustment): string {
    const wh = adjustment.warehouse;
    return [wh.name, wh.billing_branch_code, wh.fiscal_razon_social].filter(Boolean).join(' · ');
  }

  private load(id: string): void {
    this.loading.set(true);
    this.adjustments.get(id).subscribe({
      next: (adjustment) => {
        this.adjustment.set(adjustment);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.toast.error(err?.message || 'No se pudo cargar el ajuste');
      },
    });
  }

  private applyInitialWarehouse(): void {
    const warehouseId = this.data?.warehouseId;
    if (!warehouseId) return;
    for (const fiscal of this.locations()) {
      for (const branch of fiscal.branches ?? []) {
        if ((branch.warehouses ?? []).some((wh) => wh.id === warehouseId)) {
          this.fiscalId.set(fiscal.id);
          this.branchId.set(branch.id);
          this.warehouseId.set(warehouseId);
          return;
        }
      }
    }
  }

  private resetSearches(): void {
    this.sourceSearch.set('');
    this.sourceCandidates.set([]);
    this.productSearch.set('');
    this.productCandidates.set([]);
    this.sourceSearched.set(false);
    this.productSearched.set(false);
    this.searchingSource.set(false);
    this.searchingProduct.set(false);
  }
}
