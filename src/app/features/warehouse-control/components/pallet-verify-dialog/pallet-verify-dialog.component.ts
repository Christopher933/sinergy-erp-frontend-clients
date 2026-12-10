import { Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { forkJoin } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import {
  jobCustomerName,
  taskLinePickedQty,
  taskLineSalesOrderedQty,
  VerifyIssue,
  WarehouseControlJob,
  WarehouseControlTask,
  WarehouseControlTaskLine,
} from '../../models/warehouse-control.model';
import { WarehouseControlService } from '../../services/warehouse-control.service';

export interface PalletVerifyDialogData {
  job: WarehouseControlJob;
}

/** Resultado: 'verified' (quedó armada) o 'returned' (se regresó a algún almacén). */
export type PalletVerifyResult = 'verified' | 'returned' | undefined;

/** Estado de cada producto al verificar: ok o el problema que se vio. */
type LineMark = 'ok' | VerifyIssue;

export const VERIFY_ISSUE_LABEL: Record<VerifyIssue, string> = {
  missing: 'Falta',
  excess: 'Sobra',
  qty: 'Cantidad distinta',
};

/**
 * Verificación de tarima: el verificador revisa cada producto contra lo pedido y lo surtido.
 * Si todo coincide, la tarima queda armada (Lista para envío). Si algo no coincide, se regresa
 * la tarea al almacén (frío/seco) con los productos marcados y una nota.
 */
@Component({
  selector: 'app-pallet-verify-dialog',
  standalone: true,
  imports: [MatDialogModule],
  templateUrl: './pallet-verify-dialog.component.html',
  styleUrl: './pallet-verify-dialog.component.scss',
})
export class PalletVerifyDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<PalletVerifyDialogComponent, PalletVerifyResult>);
  private readonly data = inject<PalletVerifyDialogData>(MAT_DIALOG_DATA);
  private readonly service = inject(WarehouseControlService);
  private readonly toast = inject(ToastService);

  readonly job = this.data.job;
  readonly issueLabels = VERIFY_ISSUE_LABEL;
  readonly issues: VerifyIssue[] = ['missing', 'excess', 'qty'];
  readonly marks = signal<Record<string, LineMark>>({});
  readonly notes = signal<Record<string, string>>({});
  readonly acting = signal(false);

  readonly tasks = computed<WarehouseControlTask[]>(() =>
    [...(this.job.tasks ?? [])]
      .filter((task) => task.status !== 'cancelled')
      .sort((a, b) => this.kindRank(a) - this.kindRank(b)),
  );
  private readonly allLines = computed(() => this.tasks().flatMap((task) => task.lines ?? []));
  readonly checkedCount = computed(() => this.allLines().filter((line) => this.marks()[line.id]).length);
  readonly issueCount = computed(
    () => this.allLines().filter((line) => (this.marks()[line.id] ?? 'ok') !== 'ok').length,
  );
  /** Almacenes con algo marcado: son los que se regresan. */
  readonly tasksWithIssues = computed(() =>
    this.tasks().filter(
      (task) =>
        (task.lines ?? []).some((line) => (this.marks()[line.id] ?? 'ok') !== 'ok') ||
        !!this.notes()[task.id]?.trim(),
    ),
  );
  readonly allChecked = computed(() => this.allLines().length > 0 && this.checkedCount() === this.allLines().length);

  customerName(): string {
    return jobCustomerName(this.job);
  }

  warehouseLabel(task: WarehouseControlTask): string {
    const kind = task.warehouse?.storage_kind;
    const name = task.warehouse?.name || task.warehouse_name || 'Almacén';
    return kind === 'cold' ? `Frío · ${name}` : kind === 'dry' ? `Seco · ${name}` : name;
  }

  kindClass(task: WarehouseControlTask): string {
    return task.warehouse?.storage_kind === 'cold' ? 'pv-wh--cold' : task.warehouse?.storage_kind === 'dry' ? 'pv-wh--dry' : '';
  }

  ordered(line: WarehouseControlTaskLine): string {
    return this.fmt(taskLineSalesOrderedQty(line));
  }

  picked(line: WarehouseControlTaskLine): string {
    return this.fmt(taskLinePickedQty(line));
  }

  /** Con peso, se muestra la diferencia (5 → 4.88 = −0.12). */
  weightDiff(line: WarehouseControlTaskLine): string | null {
    if (!line.weighed) return null;
    const diff = taskLinePickedQty(line) - taskLineSalesOrderedQty(line);
    if (Math.abs(diff) < 0.0005) return null;
    return `${diff > 0 ? '+' : '−'}${this.fmt(Math.abs(diff))}`;
  }

  differs(line: WarehouseControlTaskLine): boolean {
    return !line.weighed && taskLinePickedQty(line) + 0.0005 < taskLineSalesOrderedQty(line);
  }

  markOf(line: WarehouseControlTaskLine): LineMark | undefined {
    return this.marks()[line.id];
  }

  setMark(line: WarehouseControlTaskLine, mark: LineMark): void {
    this.marks.update((current) => {
      const next = { ...current };
      if (next[line.id] === mark) delete next[line.id];
      else next[line.id] = mark;
      return next;
    });
  }

  markTaskOk(task: WarehouseControlTask): void {
    this.marks.update((current) => {
      const next = { ...current };
      for (const line of task.lines ?? []) {
        if (!next[line.id]) next[line.id] = 'ok';
      }
      return next;
    });
  }

  setNote(task: WarehouseControlTask, event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.notes.update((current) => ({ ...current, [task.id]: value }));
  }

  taskHasIssue(task: WarehouseControlTask): boolean {
    return this.tasksWithIssues().some((item) => item.id === task.id);
  }

  close(): void {
    this.dialogRef.close(undefined);
  }

  /** Todo coincide: la tarima queda verificada y armada. */
  approve(): void {
    if (this.acting() || !this.allChecked() || this.issueCount() > 0) return;
    this.acting.set(true);
    this.service.corroborate(this.job.id).subscribe({
      next: () => {
        this.acting.set(false);
        this.dialogRef.close('verified');
      },
      error: (err) => {
        this.acting.set(false);
        this.toast.error(err?.error?.message || 'No se pudo verificar la tarima');
      },
    });
  }

  /** Regresa a cada almacén con algo marcado sus productos y la nota. */
  sendBack(): void {
    const tasks = this.tasksWithIssues();
    if (this.acting() || !tasks.length) return;
    this.acting.set(true);
    const requests = tasks.map((task) =>
      this.service.returnTask(this.job.id, task.id, {
        notes: this.notes()[task.id]?.trim() || undefined,
        lines: (task.lines ?? [])
          .filter((line) => (this.marks()[line.id] ?? 'ok') !== 'ok')
          .map((line) => ({ id: line.id, issue: this.marks()[line.id] as VerifyIssue })),
      }),
    );
    forkJoin(requests).subscribe({
      next: () => {
        this.acting.set(false);
        this.dialogRef.close('returned');
      },
      error: (err) => {
        this.acting.set(false);
        this.toast.error(err?.error?.message || 'No se pudo regresar al almacén');
      },
    });
  }

  private kindRank(task: WarehouseControlTask): number {
    const kind = task.warehouse?.storage_kind;
    return kind === 'cold' ? 0 : kind === 'dry' ? 1 : 2;
  }

  private fmt(value: number): string {
    return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 }).format(value || 0);
  }
}
