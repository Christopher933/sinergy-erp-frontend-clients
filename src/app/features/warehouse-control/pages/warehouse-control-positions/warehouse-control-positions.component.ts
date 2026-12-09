import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import { PageHeaderComponent } from '../../../../core/components/list-page/page-header.component';
import { ToastService } from '../../../../core/services/toast.service';
import { Branch } from '../../../settings/models/branch.model';
import { BranchService } from '../../../settings/services/branch.service';
import {
  readCachedWarehouseControlBranchId,
  WarehouseControlPosition,
  writeCachedWarehouseControlBranchId,
} from '../../models/warehouse-control.model';
import { WarehouseControlService } from '../../services/warehouse-control.service';
import {
  ControlDeskPositionsService,
  ControlDeskWarehouse,
  PositionKind,
  WarehouseStorageKind,
} from './control-desk-positions.service';

@Component({
  selector: 'app-warehouse-control-positions',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, EmptyStageComponent, PageHeaderComponent],
  templateUrl: './warehouse-control-positions.component.html',
  styleUrl: './warehouse-control-positions.component.scss',
})
export class WarehouseControlPositionsComponent implements OnInit {
  private branchService = inject(BranchService);
  private warehouseControlService = inject(WarehouseControlService);
  private positionsService = inject(ControlDeskPositionsService);
  private toast = inject(ToastService);

  branches = signal<Branch[]>([]);
  positions = signal<WarehouseControlPosition[]>([]);
  loading = signal(false);
  saving = signal(false);
  editingId = signal<string | null>(null);
  /** Modal de nueva / editar posición (solo se abre a petición). */
  formOpen = signal(false);
  selectedBranchId = signal('');
  /** Almacenes de la sucursal con su tipo frío/seco. */
  warehouses = signal<ControlDeskWarehouse[]>([]);
  warehousesLoading = signal(false);
  /** Almacenes guardando su tipo (deshabilita su control). */
  savingWarehouseIds = signal<ReadonlySet<string>>(new Set());
  readonly kindOptions: Array<{ value: PositionKind; label: string }> = [
    { value: 'assembly', label: 'Armado' },
    { value: 'storage', label: 'Resguardo' },
  ];
  readonly storageKindOptions: Array<{ value: WarehouseStorageKind; label: string }> = [
    { value: 'cold', label: 'Frío' },
    { value: 'dry', label: 'Seco' },
  ];
  readonly emptyParams = { icon_size: 28, width: 56, height: 56, row_gap: 10 };

  form = inject(FormBuilder).nonNullable.group({
    code: ['', Validators.required],
    name: [''],
    row: [0, Validators.required],
    col: [0, Validators.required],
    sort_order: [0],
    kind: ['assembly' as PositionKind],
  });

  /** Tipo elegido en el formulario (signal para la plantilla). */
  readonly formKind = toSignal(this.form.controls.kind.valueChanges, {
    initialValue: this.form.controls.kind.value,
  });

  /** Arrastre en la vista previa: posición que se mueve y celda bajo el cursor. */
  draggingId = signal<string | null>(null);
  dropKey = signal<string | null>(null);

  /** Mapa por fila/columna. Al arrastrar suma una fila y una columna vacías para poder crecer. */
  previewGrid = computed(() => {
    type Cell = { key: string; row: number; col: number; position: WarehouseControlPosition | null };
    const positions = this.positions();
    if (!positions.length) {
      return { columns: 0, cells: [] as Cell[] };
    }
    const extra = this.draggingId() ? 1 : 0;
    const maxRow = Math.max(...positions.map((p) => Number(p.row) || 0)) + extra;
    const maxCol = Math.max(...positions.map((p) => Number(p.col) || 0)) + extra;
    const byKey = new Map(positions.map((p) => [`${Number(p.row) || 0}:${Number(p.col) || 0}`, p]));
    const cells: Cell[] = [];
    for (let row = 0; row <= maxRow; row += 1) {
      for (let col = 0; col <= maxCol; col += 1) {
        cells.push({ key: `${row}:${col}`, row, col, position: byKey.get(`${row}:${col}`) ?? null });
      }
    }
    return { columns: maxCol + 1, cells };
  });

  onDragStart(position: WarehouseControlPosition, event: DragEvent): void {
    event.dataTransfer?.setData('text/plain', position.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    // Diferido: si la cuadrícula crece en el mismo frame, el navegador cancela el arrastre.
    setTimeout(() => this.draggingId.set(position.id));
  }

  onDragEnd(): void {
    this.draggingId.set(null);
    this.dropKey.set(null);
  }

  onDragOver(key: string, event: DragEvent): void {
    if (!this.draggingId()) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    if (this.dropKey() !== key) this.dropKey.set(key);
  }

  onDragLeave(key: string): void {
    if (this.dropKey() === key) this.dropKey.set(null);
  }

  /** Suelta en una celda: si está libre la mueve; si hay otra posición, las intercambia. */
  onDrop(row: number, col: number, event: DragEvent): void {
    event.preventDefault();
    const movingId = this.draggingId();
    this.onDragEnd();
    const moving = this.positions().find((p) => p.id === movingId);
    if (!moving) return;
    const fromRow = Number(moving.row) || 0;
    const fromCol = Number(moving.col) || 0;
    if (fromRow === row && fromCol === col) return;
    const target = this.positions().find(
      (p) => p.id !== moving.id && (Number(p.row) || 0) === row && (Number(p.col) || 0) === col,
    );
    const moves = [{ id: moving.id, row, col }];
    if (target) moves.push({ id: target.id, row: fromRow, col: fromCol });

    this.positions.update((rows) =>
      rows.map((p) => {
        const move = moves.find((m) => m.id === p.id);
        return move ? { ...p, row: move.row, col: move.col, sort_order: this.sortOrderOf(move.row, move.col) } : p;
      }),
    );
    forkJoin(
      moves.map((m) =>
        this.positionsService.updatePosition(m.id, { row: m.row, col: m.col, sort_order: this.sortOrderOf(m.row, m.col) }),
      ),
    ).subscribe({
      next: () => this.toast.success(target ? `${moving.code} y ${target.code} intercambiadas` : `${moving.code} movida`),
      error: (err) => {
        this.toast.error(err?.error?.message || 'No se pudo mover la posición');
        this.loadPositions();
      },
    });
  }

  /** El orden sigue al mapa: de izquierda a derecha y de arriba abajo. */
  private sortOrderOf(row: number, col: number): number {
    return row * 100 + col;
  }

  /** Primera celda libre del mapa; si está lleno, abre una fila nueva. */
  private nextFreeCell(): { row: number; col: number } {
    const positions = this.positions();
    if (!positions.length) return { row: 0, col: 0 };
    const taken = new Set(positions.map((p) => `${Number(p.row) || 0}:${Number(p.col) || 0}`));
    const maxRow = Math.max(...positions.map((p) => Number(p.row) || 0));
    const maxCol = Math.max(...positions.map((p) => Number(p.col) || 0));
    for (let row = 0; row <= maxRow; row += 1) {
      for (let col = 0; col <= maxCol; col += 1) {
        if (!taken.has(`${row}:${col}`)) return { row, col };
      }
    }
    return { row: maxRow + 1, col: 0 };
  }

  ngOnInit(): void {
    this.branchService.getAllBranches().subscribe({
      next: (branches) => {
        const list = branches || [];
        this.branches.set(list);
        const cached = readCachedWarehouseControlBranchId();
        if (cached && list.some((branch) => branch.id === cached)) {
          this.selectedBranchId.set(cached);
          this.loadPositions();
          this.loadWarehouses();
        }
      },
      error: () => this.branches.set([]),
    });
  }

  onBranchChange(branchId: string): void {
    this.selectedBranchId.set(branchId);
    writeCachedWarehouseControlBranchId(branchId);
    this.resetForm();
    this.loadPositions();
    this.loadWarehouses();
  }

  loadPositions(): void {
    const branchId = this.selectedBranchId();
    if (!branchId) {
      this.positions.set([]);
      return;
    }
    this.loading.set(true);
    this.warehouseControlService.listPositions(branchId).subscribe({
      next: (rows) => {
        this.positions.set(rows);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.positions.set([]);
        this.toast.error(err?.error?.message || 'No se pudieron cargar las posiciones');
      },
    });
  }

  openCreate(): void {
    this.resetForm();
    const cell = this.nextFreeCell();
    this.form.patchValue({ row: cell.row, col: cell.col, sort_order: this.sortOrderOf(cell.row, cell.col) });
    this.formOpen.set(true);
  }

  closeForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
    this.resetForm();
  }

  startEdit(position: WarehouseControlPosition): void {
    this.editingId.set(position.id);
    this.formOpen.set(true);
    this.form.setValue({
      code: position.code || '',
      name: position.name || '',
      row: Number(position.row) || 0,
      col: Number(position.col) || 0,
      sort_order: Number(position.sort_order) || 0,
      kind: this.kindOf(position),
    });
  }

  resetForm(): void {
    this.editingId.set(null);
    this.form.reset({ code: '', name: '', row: 0, col: 0, sort_order: 0, kind: 'assembly' });
  }

  save(): void {
    const branchId = this.selectedBranchId();
    if (!branchId || this.form.invalid || this.saving()) return;
    this.saving.set(true);
    const value = this.form.getRawValue();
    const payload = {
      billing_branch_id: branchId,
      code: value.code.trim(),
      name: value.name.trim() || undefined,
      row: Number(value.row) || 0,
      col: Number(value.col) || 0,
      sort_order: Number(value.sort_order) || 0,
      kind: value.kind === 'storage' ? ('storage' as const) : ('assembly' as const),
    };
    const editingId = this.editingId();
    const request = editingId
      ? this.positionsService.updatePosition(editingId, payload)
      : this.positionsService.createPosition(payload);

    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success(editingId ? 'Posición actualizada' : 'Posición creada');
        this.formOpen.set(false);
        this.resetForm();
        this.loadPositions();
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(err?.error?.message || 'No se pudo guardar la posición');
      },
    });
  }

  remove(position: WarehouseControlPosition): void {
    if (position.occupied) {
      this.toast.error('No se puede borrar una posición ocupada');
      return;
    }
    if (!confirm(`¿Eliminar la posición ${position.code}?`)) return;
    this.warehouseControlService.deletePosition(position.id).subscribe({
      next: () => {
        this.toast.success('Posición eliminada');
        if (this.editingId() === position.id) this.resetForm();
        this.loadPositions();
      },
      error: (err) => {
        this.toast.error(err?.error?.message || 'No se pudo eliminar la posición');
      },
    });
  }

  /** Tipo de la posición; las anteriores al campo son de armado. */
  kindOf(position: WarehouseControlPosition): PositionKind {
    return (position as { kind?: string }).kind === 'storage' ? 'storage' : 'assembly';
  }

  setFormKind(kind: PositionKind): void {
    this.form.controls.kind.setValue(kind);
  }

  loadWarehouses(): void {
    const branchId = this.selectedBranchId();
    if (!branchId) {
      this.warehouses.set([]);
      return;
    }
    this.warehousesLoading.set(true);
    this.positionsService.listWarehouses(branchId).subscribe({
      next: (rows) => {
        // Ignora respuestas de una sucursal anterior.
        if (this.selectedBranchId() !== branchId) return;
        this.warehouses.set(rows);
        this.warehousesLoading.set(false);
      },
      error: (err) => {
        this.warehousesLoading.set(false);
        this.warehouses.set([]);
        this.toast.error(err?.error?.message || 'No se pudieron cargar los almacenes');
      },
    });
  }

  /** Guarda al instante el tipo frío/seco del almacén; revierte si falla. */
  setWarehouseKind(warehouse: ControlDeskWarehouse, kind: WarehouseStorageKind): void {
    if (warehouse.storage_kind === kind || this.savingWarehouseIds().has(warehouse.id)) return;
    const previous = warehouse.storage_kind;
    this.patchWarehouse(warehouse.id, kind);
    this.toggleSavingWarehouse(warehouse.id, true);
    this.positionsService.updateWarehouseKind(warehouse.id, kind).subscribe({
      next: () => {
        this.toggleSavingWarehouse(warehouse.id, false);
        this.toast.success(`${warehouse.name}: ${kind === 'cold' ? 'Frío' : 'Seco'}`);
      },
      error: (err) => {
        this.toggleSavingWarehouse(warehouse.id, false);
        this.patchWarehouse(warehouse.id, previous);
        this.toast.error(err?.error?.message || 'No se pudo guardar el tipo de almacén');
      },
    });
  }

  isSavingWarehouse(id: string): boolean {
    return this.savingWarehouseIds().has(id);
  }

  private patchWarehouse(id: string, kind: WarehouseStorageKind | null): void {
    this.warehouses.update((rows) => rows.map((row) => (row.id === id ? { ...row, storage_kind: kind } : row)));
  }

  private toggleSavingWarehouse(id: string, saving: boolean): void {
    this.savingWarehouseIds.update((current) => {
      const next = new Set(current);
      if (saving) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  branchLabel(branch: Branch): string {
    return branch.display_name || branch.code || branch.id;
  }
}
