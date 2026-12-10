import { Component, Inject, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { WAREHOUSE_CONTROL_PERMISSIONS } from '../../config/permissions.config';
import {
  allTasksClosed,
  assemblyLane,
  ASSEMBLY_STAGE_TIP,
  buildAssemblyColumns,
  buildAssemblySteps,
  deskOrderStatus,
  DESK_ORDER_STATUS_LABEL,
  DESK_ORDER_STATUS_TOOLTIP,
  jobCustomerName,
  AssemblyStage,
  WarehouseControlJob,
  WarehouseControlPosition,
  WarehouseControlView,
} from '../../models/warehouse-control.model';
import { WarehouseControlService } from '../../services/warehouse-control.service';
import { AddToShippingDialogComponent } from '../add-to-shipping-dialog/add-to-shipping-dialog.component';
import { PalletVerifyDialogComponent, PalletVerifyResult } from '../pallet-verify-dialog/pallet-verify-dialog.component';

export interface WarehouseControlDetailPanelData {
  jobId: string;
  view?: WarehouseControlView;
  hasPositions?: boolean;
  billingBranchId?: string;
}

@Component({
  selector: 'app-warehouse-control-detail-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, MatDialogModule, MatTooltipModule, SpinnerComponent],
  templateUrl: './warehouse-control-detail-panel.component.html',
  styleUrl: './warehouse-control-detail-panel.component.scss',
})
export class WarehouseControlDetailPanelComponent implements OnInit {
  job = signal<WarehouseControlJob | null>(null);
  loading = signal(true);
  acting = signal(false);
  missingOpen = signal(false);
  notes = '';
  selectedPositionId = '';
  freePositions = signal<WarehouseControlPosition[]>([]);
  changed = false;

  isAdminView = computed(() => (this.data.view ?? 'admin') !== 'warehouse');
  canManageDesk = computed(
    () =>
      this.isAdminView() &&
      (this.authService.hasAdminRole() ||
        this.authService.hasPermission(WAREHOUSE_CONTROL_PERMISSIONS.update))
  );

  columns = computed(() => buildAssemblyColumns(this.job()?.tasks));
  orderSteps = computed(() => buildAssemblySteps(this.job()));

  missing = computed(() => this.job()?.missing ?? []);
  allClosed = computed(() => allTasksClosed(this.job()?.tasks));
  hasPosition = computed(() => !!(this.job()?.position?.id || this.job()?.position?.code));
  hasPositionsCatalog = computed(
    () => this.data.hasPositions === true || this.freePositions().length > 0 || this.hasPosition()
  );

  canAssign = computed(() => this.canManageDesk() && !this.hasPosition());
  canClearPosition = computed(() => {
    const job = this.job();
    if (!this.canManageDesk() || !job || !this.hasPosition()) return false;
    if (deskOrderStatus(job) !== 'selecting') return false;
    return (job.tasks ?? []).every((task) => task.status === 'pending' || task.status === 'cancelled');
  });
  canAssemble = computed(() => {
    if (!this.canManageDesk() || !this.allClosed()) return false;
    const status = this.job()?.status;
    return status === 'waiting_assembly' || status === 'assembling';
  });
  canFinishAssembly = computed(() => {
    if (!this.canManageDesk() || !this.allClosed()) return false;
    const status = this.job()?.status;
    return status === 'assembling' || status === 'waiting_assembly';
  });
  canCorroborate = computed(() => this.canFinishAssembly());
  canAddToShipping = computed(() => {
    const job = this.job();
    if (!job) return false;
    // Solo corroboradas: "Lista para envío" (o el nombre anterior "Lista para entrega").
    const orderStatus = job.sales_order?.general_status;
    return orderStatus === 'Lista para envío' || orderStatus === 'Lista para entrega';
  });

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: WarehouseControlDetailPanelData,
    private dialogRef: MatDialogRef<WarehouseControlDetailPanelComponent, boolean>,
    private warehouseControlService: WarehouseControlService,
    private toast: ToastService,
    private authService: AuthService,
    private dialog: MatDialog,
  ) {}

  ngOnInit(): void {
    this.loadDetail();
    if (this.data.billingBranchId && this.canManageDesk()) {
      this.warehouseControlService.listPositions(this.data.billingBranchId).subscribe({
        next: (positions) => this.freePositions.set(positions.filter((p) => !p.occupied)),
        error: () => this.freePositions.set([]),
      });
    }
  }

  loadDetail(): void {
    this.loading.set(true);
    this.warehouseControlService.getJob(this.data.jobId).subscribe({
      next: (job) => {
        this.job.set(job);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.toast.error(err?.error?.message || 'No se pudo cargar el detalle');
        this.dialogRef.close(this.changed);
      },
    });
  }

  customerName(): string {
    return jobCustomerName(this.job());
  }

  branchLabel(): string {
    const b = this.job()?.billing_branch;
    if (!b) return '—';
    if (b.display_name && b.code) return `${b.display_name} (${b.code})`;
    return b.display_name || b.code || '—';
  }

  jobStatusLabel(): string {
    const job = this.job();
    return job ? DESK_ORDER_STATUS_LABEL[deskOrderStatus(job)] : '—';
  }

  statusTooltip(): string {
    const job = this.job();
    return job ? DESK_ORDER_STATUS_TOOLTIP[deskOrderStatus(job)] : '';
  }

  statusPillClass(status?: string | null): string {
    const job = this.job();
    switch (job ? deskOrderStatus(job) : status) {
      case 'peps':
        return 'dt-status-pill--info';
      case 'selecting':
        return 'dt-status-pill--warning';
      case 'ready':
        return 'dt-status-pill--success';
      case 'truck':
        return 'dt-status-pill--sky';
      default:
        return 'dt-status-pill--neutral';
    }
  }

  lane(stage: AssemblyStage) {
    return assemblyLane(stage);
  }

  stageTip(stage: AssemblyStage): string {
    return ASSEMBLY_STAGE_TIP[stage];
  }

  formatQty(value: number | string | null | undefined): string {
    if (value == null || value === '') return '—';
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return String(value);
    return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 4 }).format(n);
  }

  missingLabel(item: { product_name?: string; warehouse_name?: string }): string {
    return `${item.product_name || 'Producto'} · ${item.warehouse_name || 'Almacén'}`;
  }

  missingPreview(): string {
    const items = this.missing();
    if (!items.length) return '';
    if (items.length === 1) return this.missingLabel(items[0]);
    const shown = items.slice(0, 2).map((item) => item.product_name || 'Producto');
    const extra = items.length - shown.length;
    return extra > 0 ? `${shown.join(', ')} +${extra}` : shown.join(', ');
  }

  toggleMissing(): void {
    if (this.missing().length < 2) return;
    this.missingOpen.update((open) => !open);
  }

  close(): void {
    this.dialogRef.close(this.changed);
  }

  clearPosition(): void {
    this.run(
      () => this.warehouseControlService.clearPosition(this.data.jobId),
      'Volvió a Reservada',
    );
  }

  assignNextFree(): void {
    this.run(() => this.warehouseControlService.assignPosition(this.data.jobId), 'Posición asignada');
  }

  assignSelected(): void {
    if (!this.selectedPositionId) return;
    this.run(
      () =>
        this.warehouseControlService.assignPosition(this.data.jobId, {
          position_id: this.selectedPositionId,
        }),
      'Posición asignada'
    );
  }

  assemble(): void {
    this.run(() => this.warehouseControlService.assemble(this.data.jobId), 'Orden marcada en armado');
  }

  /** Abre la verificación de tarima (producto por producto); de ahí queda armada o se regresa. */
  corroborate(): void {
    const job = this.job();
    if (!job) return;
    this.dialog
      .open<PalletVerifyDialogComponent, { job: typeof job }, PalletVerifyResult>(PalletVerifyDialogComponent, {
        width: '860px',
        maxWidth: 'calc(100vw - 1.5rem)',
        panelClass: 'wc-pick-lines-panel',
        autoFocus: false,
        data: { job },
      })
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        this.toast.success(result === 'verified' ? 'Tarima verificada: lista para envío' : 'Regresada al almacén para corregir');
        this.dialogRef.close(true);
      });
  }

  addToShipping(): void {
    const job = this.job();
    const salesOrderId = job?.sales_order_id || job?.sales_order?.id;
    if (!salesOrderId) return;
    this.dialog.open(AddToShippingDialogComponent, {
      width: '480px',
      maxWidth: '96vw',
      data: {
        salesOrderId,
        billingBranchId: this.data.billingBranchId || job?.billing_branch?.id,
      },
    });
  }

  private run(
    factory: () => ReturnType<WarehouseControlService['assemble']>,
    success: string,
    closeOnSuccess = false
  ): void {
    if (this.acting()) return;
    this.acting.set(true);
    factory().subscribe({
      next: (job) => {
        this.acting.set(false);
        this.changed = true;
        this.job.set(job);
        this.toast.success(success);
        if (closeOnSuccess) {
          this.dialogRef.close(true);
        }
      },
      error: (err) => {
        this.acting.set(false);
        this.toast.error(err?.error?.message || 'No se pudo completar la acción');
      },
    });
  }
}
