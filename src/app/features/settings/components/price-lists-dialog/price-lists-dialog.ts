import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogRef } from '@angular/material/dialog';
import { ToastService } from '../../../../core/services/toast.service';
import { ToastType } from '../../../../core/models/toast.model';
import { ProductService } from '../../services/product.service';
import { PriceList } from '../../models/product.model';

/** Borrador del formulario en línea. Los números van como texto hasta validar. */
interface PriceListDraft {
  name: string;
  list_number: string;
  margin_percent: string;
  description: string;
  is_margin_default: boolean;
}

type PriceListEditor = { mode: 'create' } | { mode: 'edit'; id: string };

const EMPTY_DRAFT: PriceListDraft = {
  name: '',
  list_number: '',
  margin_percent: '',
  description: '',
  is_margin_default: false
};

@Component({
  selector: 'app-price-lists-dialog',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './price-lists-dialog.html',
  styleUrls: ['./price-lists-dialog.scss']
})
export class PriceListsDialogComponent implements OnInit {
  private readonly productService = inject(ProductService);
  private readonly dialogRef = inject(MatDialogRef<PriceListsDialogComponent>);
  private readonly toast = inject(ToastService);
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly priceLists = signal<PriceList[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly marginSaving = signal(false);
  readonly search = signal('');
  readonly editor = signal<PriceListEditor | null>(null);
  readonly draft = signal<PriceListDraft>({ ...EMPTY_DRAFT });
  readonly confirmingId = signal<string | null>(null);

  readonly isCreating = computed(() => this.editor()?.mode === 'create');
  readonly editingId = computed(() => {
    const editor = this.editor();
    return editor?.mode === 'edit' ? editor.id : null;
  });

  /** Número que toma una lista nueva si no se escribe otro (al final). */
  readonly nextNumber = computed(() => this.priceLists().length + 1);

  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const lists = this.priceLists();
    if (!term) return lists;
    return lists.filter((list) =>
      [list.name, list.description, list.list_number]
        .some((value) => String(value ?? '').toLowerCase().includes(term))
    );
  });

  constructor() {
    this.dialogRef.addPanelClass('catalog-modal-panel');
  }

  ngOnInit(): void {
    this.loadPriceLists();
  }

  loadPriceLists(): void {
    this.loading.set(true);
    this.productService.getPriceLists().subscribe({
      next: (lists) => {
        this.priceLists.set(lists.map((list) => ({
          ...list,
          list_number: list.list_number ?? null,
          margin_percent: list.margin_percent ?? null
        })));
        this.loading.set(false);
      },
      error: (error) => {
        console.error('Error loading price lists:', error);
        this.loading.set(false);
        this.showNotification('Error al cargar las listas de precios', 'error');
      }
    });
  }

  addNew(): void {
    this.confirmingId.set(null);
    this.draft.set({ ...EMPTY_DRAFT });
    this.editor.set({ mode: 'create' });
    this.focusForm();
  }

  edit(list: PriceList): void {
    this.confirmingId.set(null);
    this.draft.set({
      name: list.name ?? '',
      list_number: list.list_number == null ? '' : String(list.list_number),
      margin_percent: list.margin_percent == null ? '' : String(Number(list.margin_percent)),
      description: list.description ?? '',
      is_margin_default: list.is_margin_default === true
    });
    this.editor.set({ mode: 'edit', id: list.id });
    this.focusForm();
  }

  cancel(): void {
    this.editor.set(null);
  }

  updateDraft<K extends keyof PriceListDraft>(field: K, value: PriceListDraft[K]): void {
    this.draft.update((draft) => ({ ...draft, [field]: value }));
  }

  save(): void {
    const editor = this.editor();
    if (!editor || this.saving()) return;
    const list = this.draft();

    if (!list.name || !list.name.trim()) {
      this.showNotification('El nombre es requerido', 'error');
      return;
    }

    const listNumber = this.parseListNumber(list.list_number);
    const margin = this.parseMargin(list.margin_percent);
    const maxNumber = editor.mode === 'create' ? this.nextNumber() : this.priceLists().length;
    if (listNumber === 'invalid' || (listNumber != null && listNumber > maxNumber)) {
      this.showNotification(`El número debe ser del 1 al ${maxNumber}`, 'error');
      return;
    }
    if (margin === 'invalid') {
      this.showNotification('El margen debe ser un porcentaje válido', 'error');
      return;
    }

    const data: {
      name: string;
      description: string;
      list_number: number | null;
      margin_percent: number | null;
      is_margin_default?: boolean;
    } = {
      name: list.name.trim(),
      description: list.description?.trim() || '',
      list_number: listNumber,
      margin_percent: margin,
    };
    if (editor.mode === 'create') {
      data.is_margin_default = list.is_margin_default === true;
    }

    this.saving.set(true);
    if (editor.mode === 'create') {
      // Crear nueva lista
      this.productService.createPriceList(data).subscribe({
        next: () => {
          this.saving.set(false);
          this.editor.set(null);
          this.showNotification('Lista creada correctamente', 'success');
          this.loadPriceLists();
        },
        error: (error) => {
          console.error('Error creating price list:', error);
          this.saving.set(false);
          const errorMessage = error.error?.message || 'Error al crear la lista';
          this.showNotification(errorMessage, 'error');
        }
      });
    } else {
      // Actualizar lista existente
      this.productService.updatePriceList(editor.id, data).subscribe({
        next: () => {
          this.saving.set(false);
          this.editor.set(null);
          this.showNotification('Lista actualizada correctamente', 'success');
          this.loadPriceLists();
        },
        error: (error) => {
          console.error('Error updating price list:', error);
          this.saving.set(false);
          const errorMessage = error.error?.message || 'Error al actualizar la lista';
          this.showNotification(errorMessage, 'error');
        }
      });
    }
  }

  askDelete(list: PriceList): void {
    this.editor.set(null);
    this.confirmingId.set(list.id);
  }

  delete(list: PriceList): void {
    this.saving.set(true);
    this.productService.deletePriceList(list.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.confirmingId.set(null);
        this.showNotification('Lista eliminada correctamente', 'success');
        this.loadPriceLists();
      },
      error: (error) => {
        console.error('Error deleting price list:', error);
        this.saving.set(false);
        const errorMessage = error.error?.message || 'Error al eliminar la lista';
        this.showNotification(errorMessage, 'error');
      }
    });
  }

  toggleMarginDefault(list: PriceList): void {
    if (!list.id || this.marginSaving()) return;
    const next = !list.is_margin_default;
    this.marginSaving.set(true);
    this.productService.updatePriceList(list.id, { is_margin_default: next }).subscribe({
      next: () => {
        this.priceLists.update((rows) => rows.map((row) => ({
          ...row,
          is_margin_default: next && row.id === list.id,
        })));
        this.marginSaving.set(false);
        this.showNotification(
          next
            ? 'Esta lista se usa en los márgenes'
            : 'Los márgenes vuelven a la lista activa más antigua',
          'success',
        );
      },
      error: (error) => {
        this.marginSaving.set(false);
        this.showNotification(error.error?.message || 'No se pudo marcar la lista', 'error');
      },
    });
  }

  /** Regla de precio: el margen se aplica sobre el costo promedio; sin margen, el precio es manual. */
  ruleLabel(list: { margin_percent?: number | string | null }): string {
    if (list.margin_percent == null || list.margin_percent === '') return 'Precio manual';
    return `${this.marginLabel(list)} sobre costo`;
  }

  marginLabel(list: { margin_percent?: number | string | null }): string {
    if (list.margin_percent == null || list.margin_percent === '') return '—';
    return `${Number(list.margin_percent)}%`;
  }

  isActive(list: PriceList): boolean {
    return list.is_active !== false;
  }

  private parseListNumber(value: unknown): number | null | 'invalid' {
    if (value == null || String(value).trim() === '') return null;
    const text = String(value).trim();
    if (!/^\d+$/.test(text)) return 'invalid';
    const number = Number(text);
    if (number < 1 || number > 9999) return 'invalid';
    return number;
  }

  private parseMargin(value: unknown): number | null | 'invalid' {
    if (value == null || String(value).trim() === '') return null;
    const text = String(value).trim().replace(',', '.');
    if (!/^-?\d+(\.\d{1,2})?$/.test(text)) return 'invalid';
    const number = Number(text);
    if (number < -100 || number > 999.99) return 'invalid';
    return number;
  }

  close(): void {
    this.dialogRef.close();
  }

  private focusForm(): void {
    setTimeout(() => this.host.nativeElement.querySelector('.cd-form input')?.focus());
  }

  showNotification(message: string, type: ToastType | 'info' = 'success'): void {
    const toastType: ToastType = type === 'info' ? 'info' : type;
    this.toast.show(message, toastType);
  }
}
