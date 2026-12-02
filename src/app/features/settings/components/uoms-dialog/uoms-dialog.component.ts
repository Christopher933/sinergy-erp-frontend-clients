import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ProductService } from '../../services/product.service';
import { CustomSnackbarComponent } from '../../../../core/components/custom-snackbar/custom-snackbar.component';

/** Borrador del formulario en línea (crear o editar). */
interface UomDraft {
  name: string;
  description: string;
}

/** Qué está abierto en el formulario en línea: nueva unidad o una existente. */
type UomEditor = { mode: 'create' } | { mode: 'edit'; id: string };

@Component({
  selector: 'app-uoms-dialog',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './uoms-dialog.component.html',
  styleUrl: './uoms-dialog.component.scss'
})
export class UomsDialogComponent implements OnInit {
  private readonly productService = inject(ProductService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly dialogRef = inject(MatDialogRef<UomsDialogComponent>);

  readonly uoms = signal<any[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly search = signal('');
  readonly editor = signal<UomEditor | null>(null);
  readonly draft = signal<UomDraft>({ name: '', description: '' });
  readonly confirmingId = signal<string | null>(null);

  readonly isCreating = computed(() => this.editor()?.mode === 'create');
  readonly editingId = computed(() => {
    const editor = this.editor();
    return editor?.mode === 'edit' ? editor.id : null;
  });
  readonly canSave = computed(() => !this.saving() && !!this.draft().name.trim());

  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const list = this.uoms();
    if (!term) return list;
    return list.filter((uom) =>
      [uom.name, uom.abbreviation, uom.description]
        .some((value) => String(value ?? '').toLowerCase().includes(term))
    );
  });

  constructor() {
    this.dialogRef.addPanelClass('catalog-modal-panel');
  }

  ngOnInit(): void {
    this.loadUOMCatalog();
  }

  private loadUOMCatalog(): void {
    this.productService.getUOMCatalog({ limit: 500 }).subscribe({
      next: (data) => {
        this.uoms.set(data);
        this.loading.set(false);
      },
      error: (error) => {
        this.loading.set(false);
        this.notify(this.errorText(error, 'Error al cargar el catálogo de unidades'), 'error');
      }
    });
  }

  meta(uom: any): string {
    return [uom.abbreviation, uom.type, uom.description]
      .map((value) => String(value ?? '').trim())
      .filter(Boolean)
      .join(' · ');
  }

  isActive(uom: any): boolean {
    return uom?.is_active !== false && uom?.status !== 'inactive';
  }

  startCreating(): void {
    this.confirmingId.set(null);
    this.draft.set({ name: '', description: '' });
    this.editor.set({ mode: 'create' });
    this.focusForm();
  }

  startEditing(uom: any): void {
    this.confirmingId.set(null);
    this.draft.set({ name: uom.name ?? '', description: uom.description ?? '' });
    this.editor.set({ mode: 'edit', id: uom.id });
    this.focusForm();
  }

  cancelEditor(): void {
    this.editor.set(null);
  }

  updateDraft(field: keyof UomDraft, value: string): void {
    this.draft.update((draft) => ({ ...draft, [field]: value }));
  }

  /** Guarda lo que esté abierto (crear o editar). */
  submit(): void {
    const editor = this.editor();
    if (!editor || !this.canSave()) return;
    if (editor.mode === 'create') this.saveUOM();
    else this.saveEdit(editor.id);
  }

  private saveUOM(): void {
    const uomData = {
      name: this.draft().name.trim(),
      description: this.draft().description.trim()
    };
    if (!uomData.name) return;
    this.saving.set(true);

    this.productService.createUOMCatalogItem(uomData).subscribe({
      next: () => {
        this.notify('Unidad de medida creada', 'success');
        this.editor.set(null);
        this.loadUOMCatalog();
        this.saving.set(false);
      },
      error: (error) => {
        this.notify(this.errorText(error, 'Error al crear la unidad de medida'), 'error');
        this.saving.set(false);
      }
    });
  }

  private saveEdit(id: string): void {
    const draft = this.draft();
    const name = draft.name.trim();
    if (!name) return;
    this.saving.set(true);

    const updateData = {
      name,
      description: draft.description.trim()
    };

    this.productService.updateUOMCatalogItem(id, updateData).subscribe({
      next: () => {
        this.notify('Unidad de medida actualizada', 'success');
        this.editor.set(null);
        this.loadUOMCatalog();
        this.saving.set(false);
      },
      error: (error) => {
        this.notify(this.errorText(error, 'Error al actualizar la unidad de medida'), 'error');
        this.saving.set(false);
      }
    });
  }

  askDelete(uom: any): void {
    this.editor.set(null);
    this.confirmingId.set(uom.id);
  }

  deleteUOM(uom: any): void {
    this.saving.set(true);

    this.productService.deleteUOMCatalogItem(uom.id).subscribe({
      next: () => {
        this.notify('Unidad de medida eliminada', 'success');
        this.confirmingId.set(null);
        this.loadUOMCatalog();
        this.saving.set(false);
      },
      error: (error) => {
        this.notify(this.errorText(error, 'Error al eliminar la unidad de medida'), 'error');
        this.saving.set(false);
      }
    });
  }

  close(): void {
    this.dialogRef.close(true);
  }

  private focusForm(): void {
    setTimeout(() => this.host.nativeElement.querySelector('.cd-form input')?.focus());
  }

  private notify(message: string, type: 'success' | 'error'): void {
    this.snackBar.openFromComponent(CustomSnackbarComponent, {
      data: { message, type },
      duration: 4000
    });
  }

  private errorText(error: any, fallback: string): string {
    const message = error?.error?.message ?? error?.message;
    if (Array.isArray(message)) return message.join('. ');
    if (typeof message === 'string' && message.trim() && message !== 'Http failure response for') {
      return message;
    }
    return fallback;
  }
}
