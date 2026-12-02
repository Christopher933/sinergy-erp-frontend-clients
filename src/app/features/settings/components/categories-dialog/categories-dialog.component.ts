import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ProductService } from '../../services/product.service';
import { CustomSnackbarComponent } from '../../../../core/components/custom-snackbar/custom-snackbar.component';

type CatalogKind = 'category' | 'subcategory';

/** Formulario en línea abierto: crear/editar categoría o subcategoría. */
interface CategoryEditor {
  kind: CatalogKind;
  mode: 'create' | 'edit';
  /** Registro que se edita (modo edit). */
  id?: string;
  /** Categoría padre (subcategorías). */
  categoryId?: string;
}

interface CategoryDraft {
  name: string;
  description: string;
}

/** Fila visible del árbol: la categoría y las subcategorías que se muestran debajo. */
interface CategoryNode {
  category: any;
  open: boolean;
  loaded: boolean;
  children: any[];
}

@Component({
  selector: 'app-categories-dialog',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './categories-dialog.component.html',
  styleUrl: './categories-dialog.component.scss'
})
export class CategoriesDialogComponent implements OnInit {
  private readonly productService = inject(ProductService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly dialogRef = inject(MatDialogRef<CategoriesDialogComponent>);

  readonly categories = signal<any[]>([]);
  /** Subcategorías ya cargadas, por id de categoría. */
  readonly subsByCategory = signal<Record<string, any[]>>({});
  readonly loadingSubs = signal<ReadonlySet<string>>(new Set());
  readonly expanded = signal<ReadonlySet<string>>(new Set());
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly search = signal('');
  readonly editor = signal<CategoryEditor | null>(null);
  readonly draft = signal<CategoryDraft>({ name: '', description: '' });
  readonly confirming = signal<{ kind: CatalogKind; id: string } | null>(null);

  readonly isCreatingCategory = computed(() => {
    const editor = this.editor();
    return editor?.kind === 'category' && editor.mode === 'create';
  });
  readonly canSave = computed(() => !this.saving() && !!this.draft().name.trim());
  readonly submitLabel = computed(() => {
    const editor = this.editor();
    if (!editor || editor.mode === 'edit') return 'Guardar cambios';
    return editor.kind === 'category' ? 'Crear categoría' : 'Crear subcategoría';
  });

  /** Árbol filtrado por la búsqueda (busca también en subcategorías ya cargadas). */
  readonly nodes = computed<CategoryNode[]>(() => {
    const term = this.search().trim().toLowerCase();
    const subs = this.subsByCategory();
    const expanded = this.expanded();
    const matches = (item: any) =>
      [item.name, item.description].some((value) => String(value ?? '').toLowerCase().includes(term));

    const result: CategoryNode[] = [];
    for (const category of this.categories()) {
      const loaded = Object.prototype.hasOwnProperty.call(subs, category.id);
      const children = subs[category.id] ?? [];
      if (!term) {
        result.push({ category, open: expanded.has(category.id), loaded, children });
        continue;
      }
      const selfMatch = matches(category);
      const childMatches = children.filter(matches);
      if (!selfMatch && childMatches.length === 0) continue;
      result.push({
        category,
        open: expanded.has(category.id) || (!selfMatch && childMatches.length > 0),
        loaded,
        children: selfMatch ? children : childMatches
      });
    }
    return result;
  });

  constructor() {
    this.dialogRef.addPanelClass('catalog-modal-panel');
  }

  ngOnInit(): void {
    this.loadCategories();
  }

  private loadCategories(): void {
    this.productService.getCategories().subscribe({
      next: (res) => {
        this.categories.set(res.data);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.notify('Error al cargar categorías', 'error');
      }
    });
  }

  private loadSubcategories(categoryId: string): void {
    this.loadingSubs.update((set) => new Set(set).add(categoryId));
    this.productService.getSubCategories(categoryId).subscribe({
      next: (res) => {
        this.subsByCategory.update((map) => ({ ...map, [categoryId]: res.data }));
        this.doneLoadingSubs(categoryId);
      },
      error: () => {
        this.doneLoadingSubs(categoryId);
        this.notify('Error al cargar subcategorías', 'error');
      }
    });
  }

  private doneLoadingSubs(categoryId: string): void {
    this.loadingSubs.update((set) => {
      const next = new Set(set);
      next.delete(categoryId);
      return next;
    });
  }

  /** Abre/cierra la categoría; al abrir recarga sus subcategorías. */
  toggleCategory(category: any): void {
    const isOpen = this.expanded().has(category.id);
    this.expanded.update((set) => {
      const next = new Set(set);
      if (isOpen) next.delete(category.id);
      else next.add(category.id);
      return next;
    });
    if (!isOpen) this.loadSubcategories(category.id);
  }

  private ensureExpanded(categoryId: string): void {
    if (this.expanded().has(categoryId)) return;
    this.expanded.update((set) => new Set(set).add(categoryId));
    this.loadSubcategories(categoryId);
  }

  // ---------- Formulario en línea ----------

  startCreating(): void {
    this.openEditor({ kind: 'category', mode: 'create' }, { name: '', description: '' });
  }

  startEditingCategory(category: any): void {
    this.openEditor(
      { kind: 'category', mode: 'edit', id: category.id },
      { name: category.name ?? '', description: category.description ?? '' }
    );
  }

  startCreatingSubcategory(category: any): void {
    this.ensureExpanded(category.id);
    this.openEditor({ kind: 'subcategory', mode: 'create', categoryId: category.id }, { name: '', description: '' });
  }

  startEditingSubcategory(subcategory: any, categoryId: string): void {
    this.openEditor(
      { kind: 'subcategory', mode: 'edit', id: subcategory.id, categoryId },
      { name: subcategory.name ?? '', description: subcategory.description ?? '' }
    );
  }

  isEditing(kind: CatalogKind, id: string): boolean {
    const editor = this.editor();
    return editor?.kind === kind && editor.mode === 'edit' && editor.id === id;
  }

  isCreatingSubFor(categoryId: string): boolean {
    const editor = this.editor();
    return editor?.kind === 'subcategory' && editor.mode === 'create' && editor.categoryId === categoryId;
  }

  isConfirming(kind: CatalogKind, id: string): boolean {
    const confirming = this.confirming();
    return confirming?.kind === kind && confirming.id === id;
  }

  cancelEditor(): void {
    this.editor.set(null);
  }

  updateDraft(field: keyof CategoryDraft, value: string): void {
    this.draft.update((draft) => ({ ...draft, [field]: value }));
  }

  private openEditor(editor: CategoryEditor, draft: CategoryDraft): void {
    this.confirming.set(null);
    this.draft.set(draft);
    this.editor.set(editor);
    setTimeout(() => this.host.nativeElement.querySelector('.cd-form input')?.focus());
  }

  /** Guarda lo que esté abierto en el formulario en línea. */
  submit(): void {
    const editor = this.editor();
    if (!editor || !this.canSave()) return;
    if (editor.kind === 'category') {
      if (editor.mode === 'create') this.saveCategory();
      else this.saveEditCategory(editor.id!);
    } else {
      if (editor.mode === 'create') this.saveSubcategory(editor.categoryId!);
      else this.saveEditSubcategory(editor.id!, editor.categoryId);
    }
  }

  private payload(): CategoryDraft {
    const draft = this.draft();
    return { name: draft.name.trim(), description: draft.description.trim() || '' };
  }

  private saveCategory(): void {
    this.saving.set(true);
    this.productService.createCategory(this.payload()).subscribe({
      next: () => {
        this.notify('Categoría creada exitosamente', 'success');
        this.editor.set(null);
        this.loadCategories();
        this.saving.set(false);
      },
      error: () => {
        this.notify('Error al crear categoría', 'error');
        this.saving.set(false);
      }
    });
  }

  private saveEditCategory(id: string): void {
    this.saving.set(true);
    this.productService.updateCategory(id, this.payload()).subscribe({
      next: () => {
        this.notify('Categoría actualizada exitosamente', 'success');
        this.editor.set(null);
        this.loadCategories();
        this.saving.set(false);
      },
      error: () => {
        this.notify('Error al actualizar categoría', 'error');
        this.saving.set(false);
      }
    });
  }

  private saveSubcategory(categoryId: string): void {
    this.saving.set(true);
    this.productService.createSubCategory({ category_id: categoryId, ...this.payload() }).subscribe({
      next: () => {
        this.notify('Subcategoría creada exitosamente', 'success');
        this.editor.set(null);
        this.loadSubcategories(categoryId);
        this.saving.set(false);
      },
      error: () => {
        this.notify('Error al crear subcategoría', 'error');
        this.saving.set(false);
      }
    });
  }

  private saveEditSubcategory(id: string, categoryId?: string): void {
    this.saving.set(true);
    this.productService.updateSubCategory(id, this.payload()).subscribe({
      next: () => {
        this.notify('Subcategoría actualizada exitosamente', 'success');
        this.editor.set(null);
        if (categoryId) this.loadSubcategories(categoryId);
        this.saving.set(false);
      },
      error: () => {
        this.notify('Error al actualizar subcategoría', 'error');
        this.saving.set(false);
      }
    });
  }

  // ---------- Eliminar (confirmación en la fila) ----------

  askDelete(kind: CatalogKind, item: any): void {
    this.editor.set(null);
    this.confirming.set({ kind, id: item.id });
  }

  deleteCategory(category: any): void {
    this.saving.set(true);
    this.productService.deleteCategory(category.id).subscribe({
      next: () => {
        this.notify('Categoría eliminada exitosamente', 'success');
        this.confirming.set(null);
        this.loadCategories();
        this.saving.set(false);
      },
      error: () => {
        this.notify('Error al eliminar categoría', 'error');
        this.saving.set(false);
      }
    });
  }

  deleteSubcategory(subcategory: any, categoryId: string): void {
    this.saving.set(true);
    this.productService.deleteSubCategory(subcategory.id).subscribe({
      next: () => {
        this.notify('Subcategoría eliminada exitosamente', 'success');
        this.confirming.set(null);
        this.loadSubcategories(categoryId);
        this.saving.set(false);
      },
      error: () => {
        this.notify('Error al eliminar subcategoría', 'error');
        this.saving.set(false);
      }
    });
  }

  // ---------- Vista ----------

  isActive(item: any): boolean {
    return item?.status !== 'inactive' && item?.is_active !== false;
  }

  categoryMeta(node: CategoryNode): string {
    const parts: string[] = [];
    if (node.loaded) {
      const count = (this.subsByCategory()[node.category.id] ?? []).length;
      parts.push(count === 1 ? '1 subcategoría' : `${count} subcategorías`);
    }
    const description = String(node.category.description ?? '').trim();
    if (description) parts.push(description);
    return parts.join(' · ');
  }

  close(): void {
    this.dialogRef.close();
  }

  private notify(message: string, type: 'success' | 'error'): void {
    this.snackBar.openFromComponent(CustomSnackbarComponent, {
      data: { message, type },
      duration: 3000
    });
  }
}
