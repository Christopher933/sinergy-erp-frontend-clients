import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, Subscription, debounceTime, takeUntil } from 'rxjs';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { AuthService } from '../../../../core/services/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { RealtimeService } from '../../../../core/services/realtime.service';
import { BranchService } from '../../../settings/services/branch.service';
import { AddToShippingDialogComponent } from '../../components/add-to-shipping-dialog/add-to-shipping-dialog.component';
import {
  DispatchDialogComponent,
  DispatchDialogResult,
} from '../../components/dispatch-dialog/dispatch-dialog.component';
import { WarehouseControlDetailPanelComponent } from '../../components/warehouse-control-detail-panel/warehouse-control-detail-panel.component';
import { PalletVerifyDialogComponent, PalletVerifyResult, VERIFY_ISSUE_LABEL } from '../../components/pallet-verify-dialog/pallet-verify-dialog.component';
import { WarehousePickLinesDialogComponent } from '../../components/warehouse-pick-lines-dialog/warehouse-pick-lines-dialog.component';
import { WAREHOUSE_CONTROL_PERMISSIONS } from '../../config/permissions.config';
import {
  AssignedWarehouse,
  ControlDeskSettings,
  DEFAULT_CONTROL_DESK_SETTINGS,
  PlannedShipment,
  allTasksClosed,
  bayPhase,
  jobCustomerName,
  BayPhase,
  DeskOrderStatus,
  deskOrderStatus,
  DESK_ORDER_STATUS_LABEL,
  DESK_ORDER_STATUS_TOOLTIP,
  EMPTY_WAREHOUSE_CONTROL_STATS,
  matchesPickPosition,
  matchesPickStatus,
  readCachedWarehouseControlBranchId,
  resolveWarehouseControlView,
  writeCachedWarehouseControlBranchId,
  taskLineSalesOrderedQty,
  WarehouseControlTaskLine,
  taskProgress,
  WarehousePickStatusFilter,
  warehouseKindFromLabel,
  warehouseKindLabel as warehouseKindLabelOf,
  warehouseKindOf,
  WarehouseControlBillingBranch,
  warehouseNameOf,
  WarehouseControlBoardResponse,
  WarehouseControlJob,
  WarehouseControlPosition,
  WarehouseControlStats,
  WarehouseControlTask,
  WarehouseControlView,
  salesQtyToBase,
  taskLineBaseOrderedQty,
} from '../../models/warehouse-control.model';
import { WarehouseControlService } from '../../services/warehouse-control.service';

interface FloorCell {
  key: string;
  position: WarehouseControlPosition | null;
  row: number;
  col: number;
}

interface PickRow {
  job: WarehouseControlJob;
  task: WarehouseControlTask;
}

@Component({
  selector: 'app-warehouse-control-board',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    EmptyStageComponent,
    SpinnerComponent,
    MatTooltipModule,
  ],
  templateUrl: './warehouse-control-board.component.html',
  styleUrl: './warehouse-control-board.component.scss',
})
export class WarehouseControlBoardComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  branches = signal<WarehouseControlBillingBranch[]>([]);
  billingBranches = signal<WarehouseControlBillingBranch[]>([]);
  scopeLabel = signal('');
  loading = signal(false);
  acting = signal(false);
  stats = signal<WarehouseControlStats>({ ...EMPTY_WAREHOUSE_CONTROL_STATS });
  jobs = signal<WarehouseControlJob[]>([]);
  positions = signal<WarehouseControlPosition[]>([]);
  queue = signal<WarehouseControlJob[]>([]);
  view = signal<WarehouseControlView>('admin');
  adminPane = signal<'desk' | 'progress'>('desk');
  assignedWarehouses = signal<AssignedWarehouse[]>([]);
  pickStatusFilter = signal<WarehousePickStatusFilter>('all');
  pickPositionFilter = signal('all');
  deskFilter = signal<DeskOrderStatus | ''>('');
  selectedDay = signal(boardTodayIso());
  queueOpen = signal(false);
  /** Filtro por unidad (camión del envío): 'all', 'none' (sin unidad) o el id del camión. */
  truckFilter = signal<string>('all');
  /** Interruptores del proceso (Configuración → Proceso de Mesa de Control). */
  settings = signal<ControlDeskSettings>({ ...DEFAULT_CONTROL_DESK_SETTINGS });
  plannedShipments = signal<PlannedShipment[]>([]);
  shipmentById = computed(() => new Map(this.plannedShipments().map((s) => [s.id, s])));

  searchControl = new FormControl('', { nonNullable: true });
  branchControl = new FormControl('', { nonNullable: true });

  floorGrid = computed(() => this.buildFloorGrid(this.positions()));
  dayJobs = computed(() => {
    const day = this.selectedDay();
    const seen = new Set<string>();
    const rows: WarehouseControlJob[] = [];
    for (const job of [...this.jobs(), ...this.queue()]) {
      if (!job?.id || seen.has(job.id) || jobIso(job) !== day) continue;
      if (deskOrderStatus(job) === 'created') continue;
      seen.add(job.id);
      rows.push(job);
    }
    return rows;
  });
  visibleJobs = computed(() => {
    const filter = this.deskFilter();
    const rows = this.dayJobs();
    if (!filter) return rows;
    return rows.filter((job) => deskOrderStatus(job) === filter);
  });
  /** Unidades de los envíos del día con cuántas órdenes lleva cada una (para el filtro). */
  truckOptions = computed(() => {
    const byTruck = new Map<string, { id: string; name: string; count: number }>();
    let none = 0;
    for (const job of this.dayJobs()) {
      const shipment = this.plannedShipment(job);
      if (!shipment?.truck_id) {
        none += 1;
        continue;
      }
      const entry = byTruck.get(shipment.truck_id) ?? {
        id: shipment.truck_id,
        name: shipment.truck_name || 'Unidad',
        count: 0,
      };
      entry.count += 1;
      byTruck.set(shipment.truck_id, entry);
    }
    return {
      trucks: [...byTruck.values()].sort((a, b) => a.name.localeCompare(b.name, 'es')),
      none,
      all: this.dayJobs().length,
    };
  });
  selectedQueue = computed(() =>
    this.dayJobs()
      .filter((job) => this.matchesTruck(job))
      .filter((job) => !job.position?.id && !job.position?.code && bayPhase(job) !== 'ready')
      .slice()
      .sort(
        (a, b) =>
          this.shipmentOrder(a) - this.shipmentOrder(b) ||
          (a.planner_seq ?? 9999) - (b.planner_seq ?? 9999) ||
          (a.folio || '').localeCompare(b.folio || '', 'es'),
      ),
  );
  /** Cola agrupada por envío (en el orden del Planificador); las sueltas van al final. */
  queueGroups = computed(() => {
    const groups: { key: string; title: string; truck: string; driver: string; trip: string; jobs: WarehouseControlJob[] }[] = [];
    const byKey = new Map<string, (typeof groups)[number]>();
    for (const job of this.selectedQueue()) {
      const shipment = this.plannedShipment(job);
      const key = shipment?.id ?? 'none';
      let group = byKey.get(key);
      if (!group) {
        group = {
          key,
          title: shipment ? shipment.name || 'Envío' : 'Sin envío',
          truck: shipment?.truck_name || '',
          driver: shipment?.driver_name || '',
          trip: shipment?.shipping_status || '',
          jobs: [],
        };
        byKey.set(key, group);
        groups.push(group);
      }
      group.jobs.push(job);
    }
    return groups;
  });
  assembledJobs = computed(() =>
    this.dayJobs().filter((job) => bayPhase(job) === 'ready' && this.matchesTruck(job)),
  );
  floorCounts = computed(() => {
    const counts = { idle: 0, working: 0, ready: 0 };
    for (const cell of this.floorGrid().cells) {
      const job = this.dayCellJob(cell);
      if (!job) continue;
      counts[bayPhase(job)] += 1;
    }
    return counts;
  });
  deskCounts = computed(() => {
    const counts: Record<DeskOrderStatus, number> = {
      created: 0,
      peps: 0,
      selecting: 0,
      ready: 0,
      truck: 0,
    };
    for (const job of this.dayJobs()) counts[deskOrderStatus(job)] += 1;
    return counts;
  });
  pickRows = computed<PickRow[]>(() => {
    const rows: PickRow[] = [];
    for (const job of this.jobs()) {
      for (const task of job.pick_tasks ?? []) {
        rows.push({ job, task });
      }
    }
    return rows;
  });
  /**
   * Almacén: solo lo que va a una tarima del día (Mesa ya inició el armado), ordenado por tarima.
   * Sin tarima todavía no le toca al almacén.
   */
  whPending = computed(() =>
    this.pickRows()
      .filter((row) => jobIso(row.job) === this.selectedDay())
      .filter((row) => !!row.job.position?.code || !this.settings().confirm_assembly_start)
      .filter((row) => row.task.status === 'pending' || row.task.status === 'in_progress')
      .sort((a, b) => (a.job.position?.code || 'ZZ').localeCompare(b.job.position?.code || 'ZZ', 'es', { numeric: true })),
  );
  whDone = computed(() =>
    this.pickRows()
      .filter((row) => jobIso(row.job) === this.selectedDay())
      .filter((row) => row.task.status === 'picked' || row.task.status === 'short')
      .sort((a, b) => (a.job.position?.code || '').localeCompare(b.job.position?.code || '', 'es', { numeric: true })),
  );
  filteredPickRows = computed(() =>
    this.pickRows().filter(
      (row) =>
        matchesPickStatus(row.task.status, this.pickStatusFilter()) &&
        matchesPickPosition(row.job.position?.code, this.pickPositionFilter())
    )
  );
  pickStatusCounts = computed(() => {
    const counts: Record<WarehousePickStatusFilter, number> = {
      all: 0,
      pending: 0,
      in_progress: 0,
      picked: 0,
      short: 0,
    };
    for (const row of this.pickRows()) {
      if (!matchesPickPosition(row.job.position?.code, this.pickPositionFilter())) continue;
      counts.all += 1;
      if (row.task.status === 'pending') counts.pending += 1;
      else if (row.task.status === 'in_progress') counts.in_progress += 1;
      else if (row.task.status === 'picked') counts.picked += 1;
      else if (row.task.status === 'short') counts.short += 1;
    }
    return counts;
  });
  pickPositionOptions = computed(() => {
    const counts = new Map<string, number>();
    const known = new Set<string>();
    let none = 0;
    let all = 0;
    let hasUnassigned = false;
    for (const row of this.pickRows()) {
      const code = row.job.position?.code?.trim() || '';
      if (!code) hasUnassigned = true;
      else known.add(code);
      if (!matchesPickStatus(row.task.status, this.pickStatusFilter())) continue;
      all += 1;
      if (!code) none += 1;
      else counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    const codes = [...known].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
    return { all, none, codes, counts, hasUnassigned };
  });
  /** Tarimas de armado libres (las de resguardo no se usan para iniciar armado). */
  freePositions = computed(() =>
    this.positions().filter((p) => !p.occupied && (p.kind ?? 'assembly') === 'assembly'),
  );
  storagePositions = computed(() => this.positions().filter((p) => p.kind === 'storage'));
  hasPositionsCatalog = computed(() => this.positions().length > 0);
  canConfigure = computed(
    () =>
      this.view() === 'admin' &&
      (this.authService.hasAdminRole() ||
        this.authService.hasPermission(WAREHOUSE_CONTROL_PERMISSIONS.create))
  );
  canSwitchView = computed(
    () => this.authService.hasAdminRole() && this.assignedWarehouses().length > 0
  );
  warehouseStats = computed(() => this.stats().warehouse ?? { pending: 0, in_progress: 0, picked_today: 0 });
  branchOptions = computed<WarehouseControlBillingBranch[]>(() =>
    this.view() === 'warehouse' ? this.billingBranches() : this.branches()
  );
  showBranchCombo = computed(() => this.branchOptions().length > 1);
  scopeChip = computed(() => {
    const label =
      this.scopeLabel() ||
      this.assignedWarehouses()[0]?.name ||
      '';
    const branch =
      this.branchOptions().find((item) => item.id === this.branchControl.value) ||
      this.branchOptions()[0];
    const code = branch?.code || '';
    if (label && code) return `${label} · ${code}`;
    return label || code;
  });
  scopeKindClass = computed(
    () => `wc-wh wc-wh--${warehouseKindFromLabel(this.scopeLabel() || this.assignedWarehouses()[0]?.name)}`
  );

  readonly statusRows: Array<{
    key: DeskOrderStatus;
    label: string;
    fill: string;
  }> = [
    { key: 'peps', label: DESK_ORDER_STATUS_LABEL.peps, fill: 'sky' },
    { key: 'selecting', label: DESK_ORDER_STATUS_LABEL.selecting, fill: 'amber' },
    { key: 'ready', label: DESK_ORDER_STATUS_LABEL.ready, fill: 'emerald' },
    { key: 'truck', label: DESK_ORDER_STATUS_LABEL.truck, fill: 'violet' },
  ];

  readonly emptyParams = { icon_size: 28, width: 56, height: 56, row_gap: 10 };

  constructor(
    private warehouseControlService: WarehouseControlService,
    private branchService: BranchService,
    private dialog: MatDialog,
    private toast: ToastService,
    private authService: AuthService,
    private route: ActivatedRoute,
    private router: Router,
    private realtime: RealtimeService
  ) {}

  private liveSub: Subscription | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.assignedWarehouses.set(this.authService.getAssignedWarehouses());
    this.scopeLabel.set(this.assignedWarehouses()[0]?.name || '');
    this.view.set(
      resolveWarehouseControlView(
        this.assignedWarehouses(),
        this.authService.hasAdminRole(),
        this.route.snapshot.queryParamMap.get('view')
      )
    );

    const branchFromQuery = this.route.snapshot.queryParamMap.get('billing_branch_id')?.trim() || '';
    const assignedBranchIds = this.assignedWarehouses()
      .map((item) => item.billing_branch_id)
      .filter((id): id is string => !!id);
    const cached = readCachedWarehouseControlBranchId();
    const cacheOk =
      !!cached &&
      (this.view() === 'admin' || assignedBranchIds.length === 0 || assignedBranchIds.includes(cached));
    const defaultBranch =
      branchFromQuery ||
      (cacheOk ? cached : '') ||
      this.assignedWarehouses()[0]?.billing_branch_id ||
      this.authService.user_info?.billing_branch_id ||
      '';
    if (defaultBranch) {
      this.branchControl.setValue(defaultBranch, { emitEvent: false });
      writeCachedWarehouseControlBranchId(defaultBranch);
    }

    if (this.view() === 'admin') {
      this.loadBranches();
    }
    this.loadBoard();

    const jobId = this.route.snapshot.queryParamMap.get('jobId');
    if (jobId) {
      this.openJob(jobId);
    }

    this.branchControl.valueChanges.pipe(takeUntil(this.destroy$)).subscribe((branchId) => {
      writeCachedWarehouseControlBranchId(branchId);
      this.loadBoard();
    });
  }

  ngOnDestroy(): void {
    this.stopLive();
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Tiempo real: recarga en silencio cuando otro usuario mueve algo (respaldo cada 30 s). */
  private syncLive(enabled: boolean): void {
    if (enabled && !this.liveSub) {
      this.liveSub = this.realtime
        .on('control-desk:changed')
        .pipe(debounceTime(700), takeUntil(this.destroy$))
        .subscribe(() => this.loadBoard(true));
      this.pollTimer = setInterval(() => {
        if (document.visibilityState === 'visible') this.loadBoard(true);
      }, 30000);
    } else if (!enabled) {
      this.stopLive();
    }
  }

  private stopLive(): void {
    this.liveSub?.unsubscribe();
    this.liveSub = null;
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
  }

  loadBranches(): void {
    this.branchService.getAllBranches().subscribe({
      next: (branches) => {
        const list = (branches || []).map((branch) => ({
          id: branch.id,
          display_name: branch.display_name || branch.name,
          name: branch.name,
          code: branch.code,
        }));
        this.branches.set(list);
        const current = this.branchControl.value;
        const currentOk = !!current && list.some((branch) => branch.id === current);
        if (!currentOk && list[0]) {
          this.branchControl.setValue(list[0].id);
        }
      },
      error: () => this.branches.set([]),
    });
  }

  loadBoard(silent = false): void {
    if (silent && (this.loading() || this.acting())) return;
    if (!silent) this.loading.set(true);
    this.warehouseControlService
      .getBoard({
        billing_branch_id: this.branchControl.value || undefined,
        view: this.view(),
        page: 1,
        limit: 200,
      })
      .subscribe({
        next: (board) => {
          const sentBranch = this.branchControl.value;
          this.applyBoard(board);
          this.settings.set(board.settings ?? { ...DEFAULT_CONTROL_DESK_SETTINGS });
          this.plannedShipments.set(board.planned_shipments ?? []);
          this.syncLive(!!board.settings?.realtime);
          this.syncWarehouseScope(board, sentBranch);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          if (silent) return;
          this.stats.set({ ...EMPTY_WAREHOUSE_CONTROL_STATS });
          this.jobs.set([]);
          this.positions.set([]);
          this.queue.set([]);
          this.toast.error(err?.error?.message || 'No se pudo cargar Mesa de Control');
        },
      });
  }

  setView(view: WarehouseControlView): void {
    if (this.view() === view) return;
    this.view.set(view);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    if (view === 'admin') {
      this.loadBranches();
    }
    this.loadBoard();
  }

  openJob(jobId: string): void {
    this.dialog
      .open(WarehouseControlDetailPanelComponent, {
        width: '1080px',
        maxWidth: 'calc(100vw - 1.5rem)',
        maxHeight: '88dvh',
        panelClass: 'warehouse-control-progress-modal',
        autoFocus: false,
        data: {
          jobId,
          view: this.view(),
          hasPositions: this.hasPositionsCatalog(),
          billingBranchId: this.branchControl.value || undefined,
        },
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed) this.loadBoard();
      });
  }

  canMarkAssembled(job: WarehouseControlJob): boolean {
    const status = job.status;
    return (
      (status === 'assembling' || status === 'waiting_assembly') && allTasksClosed(job.tasks)
    );
  }

  canAddToShipping(job: WarehouseControlJob): boolean {
    // Solo órdenes corroboradas (Armada); "armada" sin corroborar no puede subir.
    const orderStatus = job.sales_order?.general_status;
    return orderStatus === 'Lista para entrega' || orderStatus === 'Lista para envío';
  }

  /** Con resguardo o envíos activos, el botón abre la decisión subir / guardar. */
  usesDispatch(): boolean {
    const s = this.settings();
    return s.storage_positions || s.planner_shipments;
  }

  plannedShipment(job: WarehouseControlJob): PlannedShipment | null {
    return job.planned_shipment_id ? this.shipmentById().get(job.planned_shipment_id) ?? null : null;
  }

  shipmentLabel(job: WarehouseControlJob): string {
    const shipment = this.plannedShipment(job);
    if (!shipment) return '';
    return [shipment.name || 'Envío', shipment.truck_name].filter(Boolean).join(' · ');
  }

  /** Envío y camión en una línea corta (tarjeta del mapa). */
  shipmentShort(job: WarehouseControlJob): string {
    const shipment = this.plannedShipment(job);
    if (!shipment) return '';
    return [shipment.name || 'Envío', shipment.truck_name || 'sin unidad'].join(' · ');
  }

  matchesTruck(job: WarehouseControlJob): boolean {
    const filter = this.truckFilter();
    if (filter === 'all') return true;
    const truckId = this.plannedShipment(job)?.truck_id ?? null;
    return filter === 'none' ? !truckId : truckId === filter;
  }

  setTruckFilter(value: string): void {
    this.truckFilter.set(this.truckFilter() === value ? 'all' : value);
  }

  private shipmentOrder(job: WarehouseControlJob): number {
    const shipment = this.plannedShipment(job);
    return shipment ? shipment.sort_order : 9999;
  }

  isStored(job: WarehouseControlJob): boolean {
    return !!job.stored_at || job.position?.kind === 'storage';
  }

  dispatchJob(job: WarehouseControlJob, event?: Event): void {
    event?.stopPropagation();
    this.dialog
      .open<DispatchDialogComponent, unknown, DispatchDialogResult>(DispatchDialogComponent, {
        width: '520px',
        maxWidth: '96vw',
        autoFocus: false,
        data: {
          job,
          shipment: this.plannedShipment(job),
          storagePositions: this.storagePositions(),
          storageEnabled: this.settings().storage_positions,
          billingBranchId: this.branchControl.value || job.billing_branch?.id,
        },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result === 'other') {
          this.addToShipping(job);
          return;
        }
        if (result === 'loaded') this.toast.success('Orden arriba de la unidad');
        if (result === 'stored') this.toast.success('Orden guardada en resguardo');
        if (result) this.loadBoard();
      });
  }

  /** Verificador: revisa la tarima producto por producto antes de dejarla armada. */
  markAssembled(job: WarehouseControlJob, event?: Event): void {
    event?.stopPropagation();
    this.dialog
      .open<PalletVerifyDialogComponent, { job: WarehouseControlJob }, PalletVerifyResult>(PalletVerifyDialogComponent, {
        width: '860px',
        maxWidth: 'calc(100vw - 1.5rem)',
        panelClass: 'wc-pick-lines-panel',
        autoFocus: false,
        data: { job },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result === 'verified') this.toast.success('Tarima verificada: lista para envío');
        if (result === 'returned') this.toast.success('Regresada al almacén para corregir');
        if (result) this.loadBoard();
      });
  }

  addToShipping(job: WarehouseControlJob, event?: Event): void {
    event?.stopPropagation();
    const salesOrderId = job.sales_order_id || job.sales_order?.id;
    if (!salesOrderId) return;
    this.dialog
      .open(AddToShippingDialogComponent, {
        width: '480px',
        maxWidth: '96vw',
        data: {
          salesOrderId,
          billingBranchId: this.branchControl.value || job.billing_branch?.id,
        },
      })
      .afterClosed()
      .subscribe((added) => {
        if (added) {
          this.toast.success('Orden agregada al viaje');
          this.loadBoard();
        }
      });
  }

  assignNextFree(jobId: string, event?: Event): void {
    event?.stopPropagation();
    this.runAction(
      () => this.warehouseControlService.assignPosition(jobId),
      this.settings().confirm_assembly_start ? 'Armado iniciado: ya les llegó a los almacenes' : 'Posición asignada',
    );
  }

  assignPosition(jobId: string, positionId: string, event?: Event): void {
    event?.stopPropagation();
    if (!positionId) return;
    this.runAction(
      () => this.warehouseControlService.assignPosition(jobId, { position_id: positionId }),
      this.settings().confirm_assembly_start ? 'Armado iniciado: ya les llegó a los almacenes' : 'Posición asignada'
    );
  }

  startTask(job: WarehouseControlJob, task: WarehouseControlTask, event?: Event): void {
    event?.stopPropagation();
    this.runAction(() => this.warehouseControlService.startTask(job.id, task.id), 'Picking iniciado');
  }

  completeTask(job: WarehouseControlJob, task: WarehouseControlTask, event?: Event): void {
    event?.stopPropagation();
    const lines = task.lines ?? [];
    // Con productos pesados se mandan los kilos reales; lo demás sale completo.
    const payload = lines.some((line) => line.weighed)
      ? {
          lines: lines.map((line) => ({
            id: line.id,
            quantity_base_picked: line.weighed
              ? salesQtyToBase(line, this.weightOf(line))
              : taskLineBaseOrderedQty(line),
          })),
        }
      : undefined;
    this.runAction(
      () => this.warehouseControlService.completeTask(job.id, task.id, payload),
      'Almacén surtido'
    );
    const ids = new Set(lines.map((line) => line.id));
    this.checkedLines.update((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => !ids.has(id))) as Record<string, true>
    );
    this.weights.update((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => !ids.has(id)))
    );
  }

  /** Kilos reales capturados por el almacén (lo que marcó la báscula). */
  readonly weights = signal<Record<string, string>>({});

  weightOf(line: WarehouseControlTaskLine): number {
    const value = Number((this.weights()[line.id] ?? '').replace(',', '.'));
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  weightText(line: WarehouseControlTaskLine): string {
    return this.weights()[line.id] ?? '';
  }

  onWeightFocus(task: WarehouseControlTask, job: WarehouseControlJob): void {
    // Igual que tocar el primer producto: arranca el surtido.
    if (task.status === 'pending' && !this.acting()) this.startTask(job, task);
  }

  onWeightInput(line: WarehouseControlTaskLine, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.weights.update((current) => ({ ...current, [line.id]: value }));
  }

  verifyIssueLabel(line: WarehouseControlTaskLine): string {
    const issue = line.verify_issue;
    return issue ? VERIFY_ISSUE_LABEL[issue] : '';
  }

  openPickLines(job: WarehouseControlJob, task: WarehouseControlTask, event?: Event): void {
    event?.stopPropagation();
    this.dialog
      .open(WarehousePickLinesDialogComponent, {
        width: '720px',
        maxWidth: 'calc(100vw - 1.5rem)',
        maxHeight: '86vh',
        panelClass: 'wc-pick-lines-panel',
        autoFocus: false,
        data: { job, task },
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed) this.loadBoard();
      });
  }

  setPickStatus(status: WarehousePickStatusFilter): void {
    this.pickStatusFilter.set(status);
  }

  setPickPosition(code: string): void {
    this.pickPositionFilter.set(code);
  }

  positionCount(code: string): number {
    return this.pickPositionOptions().counts.get(code) ?? 0;
  }

  setAdminPane(pane: 'desk' | 'progress'): void {
    this.adminPane.set(pane);
  }

  activeStageLabel(): string {
    const filter = this.deskFilter();
    return filter ? DESK_ORDER_STATUS_LABEL[filter] : '';
  }

  /** Checklist del almacenista: líneas que ya puso en la tarima (solo en pantalla hasta cerrar). */
  readonly checkedLines = signal<Record<string, true>>({});

  isLineChecked(line: WarehouseControlTaskLine): boolean {
    return this.checkedLines()[line.id] === true;
  }

  toggleLine(task: WarehouseControlTask, line: WarehouseControlTaskLine, event?: Event, job?: WarehouseControlJob): void {
    event?.stopPropagation();
    // Tocar el primer producto arranca el surtido: no hay botón "Iniciar" aparte.
    if (task.status === 'pending' && job) {
      this.startTask(job, task);
      this.checkedLines.update((current) => ({ ...current, [line.id]: true }));
      return;
    }
    if (task.status !== 'in_progress') return;
    this.checkedLines.update((current) => {
      const next = { ...current };
      if (next[line.id]) delete next[line.id];
      else next[line.id] = true;
      return next;
    });
  }

  checkedCount(task: WarehouseControlTask): number {
    const checked = this.checkedLines();
    return (task.lines ?? []).filter((line) => (line.weighed ? this.weightOf(line) > 0 : checked[line.id])).length;
  }

  allLinesChecked(task: WarehouseControlTask): boolean {
    const lines = task.lines ?? [];
    return lines.length > 0 && this.checkedCount(task) === lines.length;
  }

  /** "4 Canasta" en la unidad de la orden. */
  lineQtyLabel(line: WarehouseControlTaskLine): string {
    return `${this.formatLineQty(taskLineSalesOrderedQty(line))} ${line.uom_name || ''}`.trim();
  }

  pickSummary(task: WarehouseControlTask): string {
    const lines = task.lines ?? [];
    const count = lines.length || Number(task.lines_count ?? task.lines_total ?? 0);
    const qty = lines.length
      ? lines.reduce((sum, line) => sum + taskLineSalesOrderedQty(line), 0)
      : Number(task.quantity_requested_total ?? 0);
    const products = count === 1 ? '1 producto' : `${count} productos`;
    return `${products} · Pedido ${this.formatLineQty(qty)}`;
  }

  customerName(job: WarehouseControlJob): string {
    return jobCustomerName(job);
  }

  plannerSeq(job: WarehouseControlJob, index: number): number {
    const seq = Number(job.planner_seq);
    return Number.isInteger(seq) && seq > 0 ? seq : index + 1;
  }

  orderTotal(job: WarehouseControlJob): string {
    const amount = Number(job.sales_order?.total);
    if (!Number.isFinite(amount)) return '';
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  }

  warehouseLabel(task: WarehouseControlTask): string {
    return warehouseNameOf(task);
  }

  warehouseKindLabel(task: WarehouseControlTask): string {
    return warehouseKindLabelOf(task);
  }

  taskChip(task: WarehouseControlTask): string {
    const progress = taskProgress(task);
    return `${warehouseKindLabelOf(task)} ${progress.closed}/${progress.total}`;
  }

  warehouseKindClass(task: WarehouseControlTask): string {
    return `wc-wh wc-wh--${warehouseKindOf(task)}`;
  }

  positionCode(job: WarehouseControlJob): string {
    return job.position?.code || 'Sin posición';
  }

  branchLabel(branch: WarehouseControlBillingBranch): string {
    if (branch.display_name && branch.code) return `${branch.display_name} (${branch.code})`;
    return branch.display_name || branch.name || branch.code || branch.id;
  }

  selectedBranchName(): string {
    const branch = this.branchOptions().find((item) => item.id === this.branchControl.value);
    return branch ? this.branchLabel(branch) : '';
  }

  get hasActiveFilters(): boolean {
    return !!(this.searchControl.value.trim() || this.deskFilter());
  }

  hasBoardData(): boolean {
    return this.jobs().length > 0 || this.queue().length > 0 || this.positions().length > 0;
  }

  statValue(key: keyof WarehouseControlStats): number {
    const value = this.stats()[key];
    return typeof value === 'number' ? value : 0;
  }

  jobTasks(job: WarehouseControlJob): WarehouseControlTask[] {
    return job.tasks ?? job.pick_tasks ?? [];
  }

  jobProgress(job: WarehouseControlJob): { closed: number; total: number; pct: number } {
    let closed = 0;
    let total = 0;
    for (const task of this.jobTasks(job)) {
      const progress = taskProgress(task);
      closed += progress.closed;
      total += progress.total;
    }
    return { closed, total, pct: total > 0 ? Math.round((closed / total) * 100) : 0 };
  }

  statusPillClass(job: WarehouseControlJob): string {
    switch (deskOrderStatus(job)) {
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

  listTitle(): string {
    return 'Armadas del día';
  }

  dayCellJob(cell: FloorCell): WarehouseControlJob | null {
    const job = this.cellJob(cell);
    if (!job || deskOrderStatus(job) === 'created') return null;
    if (jobIso(job) !== this.selectedDay()) return null;
    return job;
  }

  cellPhase(cell: FloorCell): BayPhase | '' {
    const job = this.dayCellJob(cell);
    return job ? bayPhase(job) : '';
  }

  filterByStatus(status: DeskOrderStatus): void {
    this.deskFilter.set(this.deskFilter() === status ? '' : status);
  }

  showAllJobs(): void {
    this.deskFilter.set('');
  }

  deskCount(key: DeskOrderStatus): number {
    return this.deskCounts()[key] || 0;
  }

  deskLabel(job: WarehouseControlJob): string {
    return DESK_ORDER_STATUS_LABEL[deskOrderStatus(job)];
  }

  deskTip(job: WarehouseControlJob): string {
    return DESK_ORDER_STATUS_TOOLTIP[deskOrderStatus(job)];
  }

  statusChipTip(key: DeskOrderStatus): string {
    return DESK_ORDER_STATUS_TOOLTIP[key];
  }

  dayLabel(): string {
    return boardDayLabel(this.selectedDay());
  }

  shiftDay(days: number): void {
    this.selectedDay.set(shiftIso(this.selectedDay(), days));
  }

  goTodayDay(): void {
    this.selectedDay.set(boardTodayIso());
  }

  isSelectedToday(): boolean {
    return this.selectedDay() === boardTodayIso();
  }

  toggleQueue(): void {
    this.queueOpen.update((open) => !open);
  }

  closeQueue(): void {
    this.queueOpen.set(false);
  }

  cellDesk(cell: FloorCell): string {
    const job = this.cellJob(cell);
    return job ? deskOrderStatus(job) : '';
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.deskFilter.set('');
    this.loadBoard();
  }

  formatLineQty(value: number | string | null | undefined): string {
    if (value == null || value === '') return '0';
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return String(value);
    return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(n);
  }

  isKpiActive(status: DeskOrderStatus): boolean {
    return this.deskFilter() === status;
  }

  cellJob(cell: FloorCell): WarehouseControlJob | null {
    const job = cell.position?.job ?? null;
    if (!job?.id) return job;
    const full = this.jobs().find((item) => item.id === job.id);
    if (!full) return job;
    return {
      ...job,
      ...full,
      customer: full.customer ?? job.customer,
      customer_name: full.customer_name || job.customer_name,
      customer_display_name: full.customer_display_name || job.customer_display_name,
    };
  }

  bayFocused(cell: FloorCell): boolean {
    const filter = this.pickPositionFilter();
    return this.view() === 'warehouse' && filter !== 'all' && filter !== 'none' && cell.position?.code === filter;
  }

  bayDimmed(cell: FloorCell): boolean {
    if (this.view() !== 'warehouse') {
      // Admin: con filtro de unidad se atenúan las tarimas de otras unidades.
      if (this.truckFilter() === 'all') return false;
      const job = this.dayCellJob(cell);
      return !job || !this.matchesTruck(job);
    }
    const filter = this.pickPositionFilter();
    if (!filter || filter === 'all') return false;
    if (filter === 'none') return Boolean(cell.position?.occupied);
    return cell.position?.code !== filter;
  }

  onCellClick(cell: FloorCell): void {
    if (this.view() === 'warehouse') return;
    const job = this.dayCellJob(cell);
    if (job?.id) this.openJob(job.id);
  }

  trackCell(_index: number, cell: FloorCell): string {
    return cell.key;
  }

  private applyBoard(board: WarehouseControlBoardResponse): void {
    const jobs = (board.jobs ?? []).filter((job) => deskOrderStatus(job) !== 'created');
    const byId = new Map(jobs.map((job) => [job.id, job]));
    this.stats.set(board.stats ?? { ...EMPTY_WAREHOUSE_CONTROL_STATS });
    this.jobs.set(jobs);
    this.positions.set(
      (board.positions ?? []).map((position) => {
        const raw = position.job?.id ? byId.get(position.job.id) ?? position.job : null;
        if (raw && deskOrderStatus(raw) === 'created') {
          return { ...position, occupied: false, job: null };
        }
        const full = position.job?.id ? byId.get(position.job.id) : undefined;
        if (!full) return position;
        return {
          ...position,
          job: {
            ...position.job,
            ...full,
            customer: full.customer ?? position.job?.customer,
            customer_name: full.customer_name || position.job?.customer_name,
            customer_display_name: full.customer_display_name || position.job?.customer_display_name,
          },
        };
      })
    );
    this.queue.set((board.queue ?? []).filter((job) => deskOrderStatus(job) !== 'created'));
    if (board.scope_label) {
      this.scopeLabel.set(board.scope_label);
    }
    if (board.assigned_warehouses?.length) {
      this.assignedWarehouses.set(board.assigned_warehouses);
    }
    if (board.billing_branches?.length) {
      this.billingBranches.set(board.billing_branches);
    }
  }

  private syncWarehouseScope(board: WarehouseControlBoardResponse, sentBranchId: string): void {
    if (this.view() !== 'warehouse') return;
    const scoped = board.billing_branches?.length ? board.billing_branches : this.billingBranches();
    const allowed = scoped.map((item) => item.id);
    const serverId =
      board.billing_branch_id?.trim() || (allowed.length === 1 ? allowed[0] : '');
    if (!serverId) return;
    const current = this.branchControl.value;
    if (current === serverId) return;
    this.branchControl.setValue(serverId, { emitEvent: false });
    writeCachedWarehouseControlBranchId(serverId);
    const sentWrong = !!sentBranchId && sentBranchId !== serverId && allowed.includes(serverId);
    if (sentWrong) {
      this.loadBoard();
    }
  }

  private buildFloorGrid(positions: WarehouseControlPosition[]): {
    columns: number;
    cells: FloorCell[];
  } {
    if (!positions.length) {
      return { columns: 0, cells: [] };
    }
    const maxRow = Math.max(...positions.map((p) => Number(p.row) || 0));
    const maxCol = Math.max(...positions.map((p) => Number(p.col) || 0));
    const byKey = new Map<string, WarehouseControlPosition>();
    for (const position of positions) {
      byKey.set(`${Number(position.row) || 0}:${Number(position.col) || 0}`, position);
    }
    const cells: FloorCell[] = [];
    for (let row = 0; row <= maxRow; row += 1) {
      for (let col = 0; col <= maxCol; col += 1) {
        const position = byKey.get(`${row}:${col}`) ?? null;
        cells.push({
          key: `${row}:${col}`,
          position,
          row,
          col,
        });
      }
    }
    return { columns: maxCol + 1, cells };
  }

  private runAction(factory: () => ReturnType<WarehouseControlService['corroborate']>, success: string): void {
    if (this.acting()) return;
    this.acting.set(true);
    factory().subscribe({
      next: () => {
        this.acting.set(false);
        this.toast.success(success);
        this.loadBoard();
      },
      error: (err) => {
        this.acting.set(false);
        this.toast.error(err?.error?.message || 'No se pudo completar la acción');
      },
    });
  }
}

const BOARD_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;
const BOARD_DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const;

function boardTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function shiftIso(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(year, (month || 1) - 1, day || 1);
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function boardDayLabel(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(year, (month || 1) - 1, day || 1);
  const weekday = BOARD_DAYS[date.getDay()] || '';
  const monthName = BOARD_MONTHS[date.getMonth()] || '';
  return `${weekday} ${date.getDate()} ${monthName}`;
}

function jobIso(job: WarehouseControlJob): string {
  const raw = job.desk_date || job.expected_delivery_date || '';
  const text = String(raw);
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] || '';
}
