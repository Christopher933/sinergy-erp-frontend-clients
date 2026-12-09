import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged, switchMap, catchError, of } from 'rxjs';
import { RemoveTrailingZerosPipe } from '../../../../core/pipes/remove-trailing-zeros.pipe';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import {
  WASTE_REASON_LABELS,
  WasteBatchOption,
  WasteReason,
  WasteRecord,
} from '../../models/waste.model';
import { WasteService } from '../../services/waste.service';

/** Registrar merma de un lote que ya está en inventario (o de una devolución). */
@Component({
  selector: 'app-create-waste-dialog',
  standalone: true,
  imports: [RemoveTrailingZerosPipe],
  templateUrl: './create-waste-dialog.component.html',
  styleUrl: './create-waste-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateWasteDialogComponent {
  private readonly api = inject(WasteService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly closed = output<void>();
  readonly created = output<WasteRecord>();

  readonly reasons = Object.entries(WASTE_REASON_LABELS).map(([value, label]) => ({
    value: value as WasteReason,
    label,
  }));

  readonly search = signal('');
  readonly searching = signal(false);
  readonly options = signal<WasteBatchOption[]>([]);
  readonly batch = signal<WasteBatchOption | null>(null);
  readonly quantity = signal<number | null>(null);
  readonly reason = signal<WasteReason>('quality');
  readonly source = signal<'inventory' | 'return'>('inventory');
  readonly notes = signal('');
  readonly evidenceUrl = signal('');
  readonly claimVendor = signal(false);
  readonly saving = signal(false);

  readonly overStock = computed(() => {
    const batch = this.batch();
    const qty = Number(this.quantity() || 0);
    return !!batch && qty > batch.available_quantity;
  });

  readonly canSave = computed(
    () => !!this.batch() && Number(this.quantity() || 0) > 0 && !this.overStock() && !this.saving(),
  );

  private readonly search$ = new Subject<string>();

  constructor() {
    this.search$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((term) => {
          this.searching.set(true);
          return this.api.searchBatches(term).pipe(catchError(() => of([] as WasteBatchOption[])));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((rows) => {
        this.options.set(rows ?? []);
        this.searching.set(false);
      });
    this.search$.next('');
  }

  onSearch(value: string): void {
    this.search.set(value);
    this.search$.next(value.trim());
  }

  pick(option: WasteBatchOption): void {
    this.batch.set(option);
    this.claimVendor.set(false);
  }

  clearBatch(): void {
    this.batch.set(null);
    this.quantity.set(null);
  }

  onQuantity(value: string): void {
    const parsed = Number(String(value).replace(',', '.'));
    this.quantity.set(value === '' || !Number.isFinite(parsed) ? null : parsed);
  }

  save(): void {
    const batch = this.batch();
    if (!batch || !this.canSave()) return;
    this.saving.set(true);
    this.api
      .create({
        inventory_batch_id: batch.id,
        quantity: Number(this.quantity()),
        reason: this.reason(),
        source: this.source(),
        notes: this.notes().trim() || null,
        evidence_url: this.evidenceUrl().trim() || null,
        claim_vendor: !!batch.purchase_order_id && this.claimVendor(),
      })
      .subscribe({
        next: (record) => {
          this.saving.set(false);
          this.toast.show(`Merma ${record.folio} registrada`, 'success');
          this.created.emit(record);
        },
        error: (err) => {
          this.saving.set(false);
          this.toast.show(resolveHttpErrorMessage(err, 'No se pudo registrar la merma'), 'error');
        },
      });
  }
}
