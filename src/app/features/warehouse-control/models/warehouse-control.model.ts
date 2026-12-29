export type WarehouseControlView = 'admin' | 'warehouse';

export type WarehouseControlJobStatus =
  | 'released'
  | 'picking'
  | 'waiting_assembly'
  | 'assembling'
  | 'assembled';

export type WarehouseControlTaskStatus = 'pending' | 'in_progress' | 'picked' | 'short';

export interface AssignedWarehouse {
  id: string;
  name?: string;
  code?: string;
  billing_branch_id?: string | null;
}

export interface WarehouseControlUserSummary {
  id?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
}

export interface WarehouseControlCustomerSummary {
  id?: string | number;
  display_name?: string;
  name?: string;
  lastname?: string;
  company_name?: string;
  customer_name?: string;
  customer_display_name?: string;
}

export interface WarehouseControlBranchSummary {
  id?: string;
  display_name?: string;
  code?: string;
}

export interface WarehouseControlWarehouseSummary {
  id?: string;
  name?: string;
  code?: string;
  /** `cold` (frío) / `dry` (seco). */
  storage_kind?: string | null;
}

export interface WarehouseControlMissingItem {
  product_name?: string;
  warehouse_name?: string;
  warehouse_id?: string;
  product_id?: string;
}

export interface WarehouseControlTaskLine {
  id: string;
  /** Línea de la OV (para decidir el faltante al verificar). */
  sales_order_detail_id?: string;
  product_id?: string;
  product_name?: string;
  product_sku?: string;
  uom_name?: string;
  /** Cantidad pedida en la UOM de la OV. */
  quantity?: number | string;
  /** Cantidad ya surtida en la UOM de la OV. */
  quantity_picked?: number | string;
  quantity_base_uom?: number | string;
  quantity_base_ordered?: number | string;
  quantity_base_picked?: number | string;
  quantity_base_short?: number | string;
  warehouse_id?: string;
  warehouse_name?: string;
  /** Unidad de peso (kg): el almacén captura los kilos reales de la báscula. */
  weighed?: boolean;
  /** Pedido sin cantidad: vale lo que capture el almacén. */
  open_quantity?: boolean;
  /** Unidades base por cada unidad de la orden. */
  uom_factor?: number;
  line_status?: string;
  /** Lo que marcó el verificador al regresarla. */
  verify_issue?: VerifyIssue | null;
  /** Cuánto falta o sobra según el verificador (unidad de la orden). */
  verify_qty?: number | null;
}

/** Problema visto al verificar la tarima: falta, sobra o cantidad/peso distinto. */
export type VerifyIssue = 'missing' | 'excess' | 'qty';

export interface WarehouseControlTask {
  id: string;
  status: WarehouseControlTaskStatus | string;
  warehouse_id?: string;
  warehouse?: WarehouseControlWarehouseSummary;
  warehouse_name?: string;
  lines?: WarehouseControlTaskLine[];
  lines_closed?: number;
  lines_total?: number;
  lines_count?: number;
  quantity_requested_total?: number;
  /** Verificación: nota y veces que se regresó a este almacén. */
  return_note?: string | null;
  returned_at?: string | null;
  return_count?: number;
}

export interface WarehouseControlPositionRef {
  id?: string;
  code?: string;
  name?: string;
  row?: number;
  col?: number;
  /** `assembly` = tarima de armado; `storage` = resguardo. */
  kind?: WarehousePositionKind;
}

export type WarehousePositionKind = 'assembly' | 'storage';

/** Interruptores del proceso de Mesa de Control (Configuración → Proceso de Mesa de Control). */
export interface ControlDeskSettings {
  planner_shipments: boolean;
  confirm_assembly_start: boolean;
  storage_positions: boolean;
  realtime: boolean;
  /** Faltante al verificar → otra OV relacionada con lo que no había. */
  backorder_on_shortage: boolean;
  /** Retorno de unidad: reponer en otra entrega o bajar el total. */
  redelivery_on_return: boolean;
  /** Cada orden necesita factura o remisión antes de iniciar el viaje. */
  billing_before_departure: boolean;
  /** Caja recibe documentos y efectivo del chofer antes de liberar la unidad. */
  cash_return: boolean;
  /** Crédito vencido o sobre el límite: Cobranza autoriza antes de surtir y salir. */
  credit_hold: boolean;
}

export const DEFAULT_CONTROL_DESK_SETTINGS: ControlDeskSettings = {
  planner_shipments: false,
  confirm_assembly_start: false,
  storage_positions: false,
  realtime: false,
  backorder_on_shortage: false,
  redelivery_on_return: false,
  billing_before_departure: false,
  cash_return: false,
  credit_hold: false,
};

/** Envío planeado del Planificador (agrupa órdenes de un día). */
export interface PlannedShipment {
  id: string;
  planned_date: string;
  name: string | null;
  sort_order: number;
  billing_branch_id: string | null;
  truck_id: string | null;
  truck_name: string | null;
  driver_id: string | null;
  driver_name: string | null;
  shipping_id: string | null;
  shipping_status: string | null;
}

export interface DispatchPayload {
  action: 'load' | 'store';
  position_id?: string;
  truck_id?: string;
  driver_id?: string;
}

export interface WarehouseControlJob {
  id: string;
  folio?: string;
  status: WarehouseControlJobStatus | string;
  has_shortage?: boolean;
  sales_order_id?: string;
  /** Reposición en curso (el folio ya trae -R1). */
  redelivery_number?: number | null;
  /** Falta (o se negó) la autorización de crédito: no se puede iniciar. */
  credit_hold?: 'pending' | 'rejected';
  sales_order?: { id?: string; general_status?: string; folio?: string; total?: number | string | null };
  expected_delivery_date?: string | null;
  /** Día del planificador: placement, o la fecha tentativa si no está acomodada. */
  desk_date?: string | null;
  /** Lugar en la columna de ese día del planificador. */
  planner_seq?: number | null;
  /** Inicio de armado confirmado (tarima asignada). */
  assembly_started_at?: string | null;
  /** Guardada en posición de resguardo esperando envío. */
  stored_at?: string | null;
  /** Envío planeado del Planificador. */
  planned_shipment_id?: string | null;
  notes?: string | null;
  created_at?: string;
  customer?: WarehouseControlCustomerSummary;
  customer_name?: string;
  customer_display_name?: string;
  billing_branch?: WarehouseControlBranchSummary;
  billing_branch_id?: string;
  position?: WarehouseControlPositionRef | null;
  position_id?: string | null;
  tasks?: WarehouseControlTask[];
  pick_tasks?: WarehouseControlTask[];
  missing?: WarehouseControlMissingItem[];
  created_by_user?: WarehouseControlUserSummary | null;
  progress?: {
    warehouses_done?: number;
    warehouses_total?: number;
  };
}

export interface WarehouseControlPosition {
  id: string;
  billing_branch_id?: string;
  code: string;
  name?: string;
  row: number;
  col: number;
  sort_order?: number;
  kind?: WarehousePositionKind;
  occupied?: boolean;
  job?: WarehouseControlJob | null;
}

export interface WarehouseControlWarehouseStats {
  pending?: number;
  in_progress?: number;
  picked_today?: number;
}

export interface WarehouseControlStats {
  in_desk?: number;
  created?: number;
  created_peps?: number;
  selecting?: number;
  ready_to_ship?: number;
  on_truck?: number;
  released?: number;
  picking?: number;
  waiting_assembly?: number;
  assembling?: number;
  assembled?: number;
  queue?: number;
  assembled_today?: number;
  with_shortage?: number;
  positions_free?: number;
  positions_occupied?: number;
  warehouse?: WarehouseControlWarehouseStats;
}

export interface WarehouseControlBoardFilters {
  billing_branch_id?: string;
  search?: string;
  status?: string;
  stage?: string;
  view?: WarehouseControlView;
  page?: number;
  limit?: number;
}

export interface WarehouseControlBillingBranch {
  id: string;
  display_name?: string;
  name?: string;
  code?: string;
}

export interface WarehouseControlBoardResponse {
  stats: WarehouseControlStats;
  jobs: WarehouseControlJob[];
  positions: WarehouseControlPosition[];
  queue: WarehouseControlJob[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext?: boolean;
  hasPrev?: boolean;
  scope_label?: string;
  assigned_warehouses?: AssignedWarehouse[];
  billing_branches?: WarehouseControlBillingBranch[];
  billing_branch_id?: string;
  settings?: ControlDeskSettings;
  planned_shipments?: PlannedShipment[];
}

export interface WarehouseControlPositionPayload {
  billing_branch_id: string;
  code: string;
  name?: string;
  row: number;
  col: number;
  sort_order?: number;
}

export interface CompleteTaskPayload {
  lines?: Array<{
    id: string;
    quantity_base_picked: number;
  }>;
}

export interface CorroboratePayload {
  notes?: string;
  /** Faltantes: por línea de la OV, si todo ese producto se va en la otra orden. */
  shortages?: { sales_order_detail_id: string; move_all: boolean }[];
}

export interface AssignPositionPayload {
  position_id?: string;
}

export const WAREHOUSE_CONTROL_JOB_STATUS_LABEL: Record<string, string> = {
  released: 'Por surtir',
  picking: 'Picking',
  waiting_assembly: 'Armando',
  assembling: 'Armando',
  assembled: 'Lista para envío',
};

export const WAREHOUSE_CONTROL_JOB_STATUS_TOOLTIP: Record<string, string> = {
  released: 'En la cola, sin posición. Pasa a picking al asignarle piso.',
  picking: 'Ya tiene posición. Sigue aquí hasta que cada almacén surta lo suyo.',
  waiting_assembly: 'Todos los almacenes surtieron. Se arma en la caja.',
  assembling: 'Todos los almacenes surtieron. Se arma en la caja.',
  assembled: 'Armada. Se puede agregar a un viaje en Creado.',
  queue: 'En la cola, sin posición. Pasa a picking al asignarle piso.',
  today: 'Armadas hoy. Desde aquí se agregan a un viaje en Creado.',
};

export type DeskOrderStatus = 'created' | 'peps' | 'selecting' | 'ready' | 'truck';

export const DESK_ORDER_STATUS_LABEL: Record<DeskOrderStatus, string> = {
  created: 'Creada',
  peps: 'Reservada',
  selecting: 'En selección',
  ready: 'Lista para envío',
  truck: 'En camión',
};

export const DESK_ORDER_STATUS_TOOLTIP: Record<DeskOrderStatus, string> = {
  created:
    'La orden está creada, pero algún producto no tiene inventario seleccionado. Si se quita una selección, vuelve aquí.',
  peps:
    'Todos los productos quedaron seleccionados por PEPS: primero en entrar, primero en salir. Todavía no está en una tarima.',
  selecting:
    'Ya está en una tarima y se está armando. Para editarla hay que quitarla de la tarima; vuelve a Reservada.',
  ready: 'El pedido ya está armado y listo para subirse a una unidad. No se puede regresar.',
  truck: 'Ya se subió a una unidad. No se puede regresar.',
};

export type BayPhase = 'idle' | 'working' | 'ready';

/** Azul: en tarima y nadie ha empezado. Amarillo: se está armando. Verde: lista para el camión. */
export function bayPhase(job: {
  status?: string | null;
  sales_order?: { general_status?: string | null } | null;
  tasks?: Array<{ status?: string | null }> | null;
  pick_tasks?: Array<{ status?: string | null }> | null;
}): BayPhase {
  const desk = deskOrderStatus(job);
  if (desk === 'ready' || desk === 'truck' || job.status === 'assembled') return 'ready';
  const tasks = [...(job.tasks ?? []), ...(job.pick_tasks ?? [])].filter(
    (task) => task.status !== 'cancelled',
  );
  const started = tasks.some((task) => !!task.status && task.status !== 'pending');
  if (started || job.status === 'assembling' || job.status === 'waiting_assembly') return 'working';
  return 'idle';
}

export function deskOrderStatus(job: {
  status?: string | null;
  sales_order?: { general_status?: string | null } | null;
  position?: { id?: string } | null;
  position_id?: string | null;
}): DeskOrderStatus {
  const status = job.sales_order?.general_status || '';
  const hasPosition = !!(job.position?.id || job.position_id);
  if (status === 'En camión' || status === 'En Camino') return 'truck';
  if (status === 'Lista para envío' || status === 'Lista para entrega' || job.status === 'assembled') {
    return 'ready';
  }
  if (status === 'Reservada' || status === 'En Selección') return hasPosition ? 'selecting' : 'peps';
  if (hasPosition) return 'selecting';
  return 'created';
}

export function warehouseControlJobStatusTooltip(status?: string | null): string {
  if (!status) return '';
  return WAREHOUSE_CONTROL_JOB_STATUS_TOOLTIP[status] || '';
}

export const WAREHOUSE_CONTROL_TASK_STATUS_LABEL: Record<string, string> = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  picked: 'Surtida',
  short: 'Faltante',
};

export const EMPTY_WAREHOUSE_CONTROL_STATS: WarehouseControlStats = {
  in_desk: 0,
  released: 0,
  queue: 0,
  picking: 0,
  waiting_assembly: 0,
  assembling: 0,
  assembled: 0,
  assembled_today: 0,
  with_shortage: 0,
  positions_free: 0,
  positions_occupied: 0,
  warehouse: { pending: 0, in_progress: 0, picked_today: 0 },
};

export function warehouseControlJobStatusLabel(status?: string | null): string {
  if (!status) return '—';
  return WAREHOUSE_CONTROL_JOB_STATUS_LABEL[status] || status;
}

export function warehouseControlTaskStatusLabel(status?: string | null): string {
  if (!status) return '—';
  return WAREHOUSE_CONTROL_TASK_STATUS_LABEL[status] || status;
}

export function toWarehouseControlNumber(value: number | string | null | undefined): number {
  if (value == null || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function firstPositiveQty(...values: Array<number | string | null | undefined>): number {
  for (const value of values) {
    if (value == null || value === '') continue;
    const n = toWarehouseControlNumber(value);
    if (n > 0) return n;
  }
  return 0;
}

export function taskLineOrderedQty(line: WarehouseControlTaskLine): number {
  return firstPositiveQty(
    line.quantity,
    line.quantity_base_ordered,
    line.quantity_base_uom
  );
}

/** Pedido en la UOM que ve el jefe (la de la OV). */
export function taskLineSalesOrderedQty(line: WarehouseControlTaskLine): number {
  return firstPositiveQty(line.quantity, line.quantity_base_ordered, line.quantity_base_uom);
}

/** Pedido en UOM base, que es lo que recibe `complete`. */
export function taskLineBaseOrderedQty(line: WarehouseControlTaskLine): number {
  return firstPositiveQty(line.quantity_base_ordered, line.quantity_base_uom, line.quantity);
}

export function salesQtyToBase(line: WarehouseControlTaskLine, salesQty: number): number {
  const salesOrdered = firstPositiveQty(line.quantity);
  const baseOrdered = firstPositiveQty(line.quantity_base_ordered, line.quantity_base_uom);
  const qty = Number.isFinite(salesQty) ? Math.max(0, salesQty) : 0;
  if (salesOrdered > 0 && baseOrdered > 0) {
    return parseFloat(((qty * baseOrdered) / salesOrdered).toFixed(3));
  }
  return parseFloat(qty.toFixed(3));
}

export type WarehousePickStatusFilter = 'all' | WarehouseControlTaskStatus;

export function matchesPickStatus(
  status: string | null | undefined,
  filter: WarehousePickStatusFilter
): boolean {
  if (filter === 'all') return true;
  return status === filter;
}

export function matchesPickPosition(code: string | null | undefined, filter: string): boolean {
  if (!filter || filter === 'all') return true;
  const value = String(code ?? '').trim();
  if (filter === 'none') return !value;
  return value === filter;
}

export function taskLinePickedQty(line: WarehouseControlTaskLine): number {
  if (line.quantity_picked != null && line.quantity_picked !== '') {
    return toWarehouseControlNumber(line.quantity_picked);
  }
  const basePicked = toWarehouseControlNumber(line.quantity_base_picked);
  const salesOrdered = firstPositiveQty(line.quantity);
  const baseOrdered = firstPositiveQty(line.quantity_base_ordered, line.quantity_base_uom);
  if (salesOrdered > 0 && baseOrdered > 0 && basePicked > 0) {
    return parseFloat(((basePicked * salesOrdered) / baseOrdered).toFixed(3));
  }
  return basePicked;
}

export function taskLineShortQty(line: WarehouseControlTaskLine): number {
  const explicit = line.quantity_base_short;
  if (explicit != null && explicit !== '') {
    return toWarehouseControlNumber(explicit);
  }
  return Math.max(0, taskLineOrderedQty(line) - taskLinePickedQty(line));
}

export function isTaskClosed(status?: string | null): boolean {
  return status === 'picked' || status === 'short';
}

export function taskProgress(task: WarehouseControlTask): { closed: number; total: number } {
  const lines = task.lines ?? [];
  if (lines.length > 0) {
    const closed = isTaskClosed(task.status)
      ? lines.length
      : lines.filter((line) => taskLinePickedQty(line) > 0 || taskLineShortQty(line) > 0).length;
    return { closed, total: lines.length };
  }
  const total = toWarehouseControlNumber(task.lines_total);
  const closed = toWarehouseControlNumber(task.lines_closed);
  if (total > 0) {
    return { closed, total };
  }
  return { closed: isTaskClosed(task.status) ? 1 : 0, total: 1 };
}

export function allTasksClosed(tasks: WarehouseControlTask[] | undefined): boolean {
  const list = tasks ?? [];
  return list.length > 0 && list.every((task) => isTaskClosed(task.status));
}

export function warehouseNameOf(task: WarehouseControlTask): string {
  return task.warehouse?.name || task.warehouse_name || 'Almacén';
}

export type WarehouseKind = 'frio' | 'seco' | 'other';

export function warehouseKindFromLabel(value?: string | null): WarehouseKind {
  const raw = String(value ?? '').toLowerCase();
  if (/(fr[ií]o|cold)/.test(raw)) return 'frio';
  if (/sec[oa]s?|dry/.test(raw)) return 'seco';
  return 'other';
}

export function warehouseKindOf(task: WarehouseControlTask): WarehouseKind {
  // Dato del almacén (Configurar → Almacenes); si falta, se deduce del nombre.
  const stored = task.warehouse?.storage_kind;
  if (stored === 'cold') return 'frio';
  if (stored === 'dry') return 'seco';
  return warehouseKindFromLabel(`${task.warehouse?.code || ''} ${warehouseNameOf(task)}`);
}

export function warehouseKindLabel(task: WarehouseControlTask): string {
  const kind = warehouseKindOf(task);
  if (kind === 'frio') return 'Frío';
  if (kind === 'seco') return 'Seco';
  return warehouseNameOf(task);
}

export type AssemblyStage = 'pending' | 'in_progress' | 'picked' | 'short';

export const ASSEMBLY_STAGE_LABEL: Record<AssemblyStage, string> = {
  pending: 'Pendiente',
  in_progress: 'En surtido',
  picked: 'Surtido',
  short: 'Faltante',
};

export const ASSEMBLY_STAGE_TIP: Record<AssemblyStage, string> = {
  pending: 'Este almacén todavía no empieza a surtir.',
  in_progress: 'Ya están sacando producto de este almacén.',
  picked: 'Este almacén ya cerró su lista.',
  short: 'Cerró con producto que no alcanzó.',
};

export interface AssemblyLineView {
  id: string;
  name: string;
  sku: string;
  ordered: number;
  picked: number;
  remaining: number;
  shortage: boolean;
}

export interface AssemblyBlockView {
  warehouseId?: string;
  warehouseName: string;
  kind: WarehouseKind;
  stage: AssemblyStage;
  stageLabel: string;
  productsDone: number;
  productsTotal: number;
  piecesPicked: number;
  piecesOrdered: number;
  lines: AssemblyLineView[];
}

export interface AssemblyColumnView {
  kind: WarehouseKind;
  title: string;
  blocks: AssemblyBlockView[];
  stage: AssemblyStage;
  stageLabel: string;
  productsDone: number;
  productsTotal: number;
  piecesPicked: number;
  piecesOrdered: number;
}

export interface AssemblyStepView {
  key: string;
  label: string;
  detail: string;
  state: 'done' | 'current' | 'todo';
  tip: string;
}

export interface AssemblyLaneStep {
  label: string;
  state: 'done' | 'current' | 'todo';
}

export function assemblyStageOf(statuses: Array<string | null | undefined>): AssemblyStage {
  const list = statuses.filter((status): status is string => !!status);
  if (!list.length) return 'pending';
  if (list.some((status) => status === 'in_progress')) return 'in_progress';
  const closed = list.filter((status) => isTaskClosed(status)).length;
  if (closed > 0 && closed < list.length) return 'in_progress';
  if (closed === 0) return 'pending';
  if (list.some((status) => status === 'short')) return 'short';
  return 'picked';
}

function assemblyLineDone(line: WarehouseControlTaskLine, taskStatus?: string | null): boolean {
  if (taskStatus === 'picked') return true;
  const ordered = taskLineOrderedQty(line);
  const picked = taskLinePickedQty(line);
  return ordered > 0 && picked + 0.0001 >= ordered;
}

function assemblyLineShortage(line: WarehouseControlTaskLine, taskStatus?: string | null): boolean {
  const explicit = line.quantity_base_short;
  if (explicit != null && explicit !== '' && toWarehouseControlNumber(explicit) > 0) return true;
  if (taskStatus !== 'short') return false;
  return Math.max(0, taskLineOrderedQty(line) - taskLinePickedQty(line)) > 0;
}

function columnFromBlocks(
  kind: WarehouseKind,
  title: string,
  blocks: AssemblyBlockView[],
): AssemblyColumnView {
  const stage = assemblyStageOf(blocks.map((block) => block.stage));
  return {
    kind,
    title,
    blocks,
    stage,
    stageLabel: ASSEMBLY_STAGE_LABEL[stage],
    productsDone: blocks.reduce((sum, block) => sum + block.productsDone, 0),
    productsTotal: blocks.reduce((sum, block) => sum + block.productsTotal, 0),
    piecesPicked: blocks.reduce((sum, block) => sum + block.piecesPicked, 0),
    piecesOrdered: blocks.reduce((sum, block) => sum + block.piecesOrdered, 0),
  };
}

/** Frío a la izquierda y Seco a la derecha. El avance es lo surtido, no lo que falta. */
export function buildAssemblyColumns(tasks: WarehouseControlTask[] | undefined): AssemblyColumnView[] {
  const groups = new Map<string, WarehouseControlTask[]>();
  for (const task of tasks ?? []) {
    const key = task.warehouse_id || task.warehouse?.id || warehouseNameOf(task);
    const list = groups.get(key) ?? [];
    list.push(task);
    groups.set(key, list);
  }

  const blocks: AssemblyBlockView[] = [...groups.values()].map((groupTasks) => {
    const first = groupTasks[0];
    const lines: AssemblyLineView[] = [];
    let productsDone = 0;
    let piecesPicked = 0;
    let piecesOrdered = 0;
    for (const task of groupTasks) {
      for (const [index, line] of (task.lines ?? []).entries()) {
        const ordered = taskLineOrderedQty(line);
        const picked = taskLinePickedQty(line);
        if (assemblyLineDone(line, task.status)) productsDone += 1;
        piecesOrdered += ordered;
        piecesPicked += picked;
        lines.push({
          id: line.id || `${task.id}-${index}`,
          name: line.product_name || '—',
          sku: line.product_sku || '',
          ordered,
          picked,
          remaining: Math.max(0, ordered - picked),
          shortage: assemblyLineShortage(line, task.status),
        });
      }
    }
    const stage = assemblyStageOf(groupTasks.map((task) => task.status));
    return {
      warehouseId: first.warehouse_id || first.warehouse?.id,
      warehouseName: warehouseNameOf(first),
      kind: warehouseKindOf(first),
      stage,
      stageLabel: ASSEMBLY_STAGE_LABEL[stage],
      productsDone,
      productsTotal: lines.length,
      piecesPicked,
      piecesOrdered,
      lines,
    };
  });

  const columns: AssemblyColumnView[] = [];
  const frio = blocks.filter((block) => block.kind === 'frio');
  const seco = blocks.filter((block) => block.kind === 'seco');
  if (frio.length) columns.push(columnFromBlocks('frio', 'Frío', frio));
  if (seco.length) columns.push(columnFromBlocks('seco', 'Seco', seco));
  for (const block of blocks.filter((item) => item.kind === 'other')) {
    columns.push(columnFromBlocks('other', block.warehouseName, [block]));
  }
  return columns;
}

export function assemblyLane(stage: AssemblyStage): AssemblyLaneStep[] {
  const last = stage === 'short' ? 'Faltante' : 'Surtido';
  if (stage === 'pending') {
    return [
      { label: 'Pendiente', state: 'current' },
      { label: 'En surtido', state: 'todo' },
      { label: last, state: 'todo' },
    ];
  }
  if (stage === 'in_progress') {
    return [
      { label: 'Pendiente', state: 'done' },
      { label: 'En surtido', state: 'current' },
      { label: last, state: 'todo' },
    ];
  }
  return [
    { label: 'Pendiente', state: 'done' },
    { label: 'En surtido', state: 'done' },
    { label: last, state: stage === 'short' ? 'current' : 'done' },
  ];
}

export function buildAssemblySteps(job: {
  status?: string | null;
  sales_order?: { general_status?: string | null } | null;
  position?: { id?: string; code?: string } | null;
  position_id?: string | null;
  tasks?: WarehouseControlTask[];
} | null): AssemblyStepView[] {
  const groups = new Map<string, WarehouseControlTask[]>();
  for (const task of job?.tasks ?? []) {
    const key = task.warehouse_id || task.warehouse?.id || warehouseNameOf(task);
    const list = groups.get(key) ?? [];
    list.push(task);
    groups.set(key, list);
  }
  const total = groups.size;
  let done = 0;
  for (const group of groups.values()) {
    if (group.length && group.every((task) => isTaskClosed(task.status))) done += 1;
  }
  const onPallet = !!(job?.position?.id || job?.position?.code || job?.position_id);
  const warehousesDone = total > 0 && done === total;
  const desk = job ? deskOrderStatus(job) : 'created';
  const ready = desk === 'ready' || desk === 'truck' || job?.status === 'assembled';
  const onTruck = desk === 'truck';

  return [
    {
      key: 'pallet',
      label: 'En tarima',
      detail: onPallet ? job?.position?.code || 'Asignada' : 'Sin tarima',
      state: onPallet ? 'done' : 'current',
      tip: 'La orden ya tiene una posición en el piso.',
    },
    {
      key: 'pick',
      label: 'Surtido',
      detail: `${done}/${total || 0}`,
      state: !onPallet ? 'todo' : warehousesDone || ready ? 'done' : 'current',
      tip: 'Almacenes que ya cerraron su lista.',
    },
    {
      key: 'pack',
      label: 'Armado',
      detail: ready ? 'Armado' : warehousesDone ? 'En armado' : 'Espera surtido',
      state: ready ? 'done' : warehousesDone ? 'current' : 'todo',
      tip: 'Se arma el pedido cuando todos los almacenes cerraron.',
    },
    {
      key: 'ship',
      label: 'Lista para envío',
      detail: onTruck ? 'En camión' : ready ? 'Lista' : 'Pendiente',
      state: onTruck ? 'done' : ready ? 'current' : 'todo',
      tip: 'Ya se puede subir a una unidad.',
    },
  ];
}

function firstNonEmpty(...values: Array<string | null | undefined>): string {
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (text) return text;
  }
  return '';
}

export function customerDisplayName(customer?: WarehouseControlCustomerSummary | null): string {
  if (!customer) return '—';
  const person = [customer.name, customer.lastname].filter(Boolean).join(' ').trim();
  return (
    firstNonEmpty(
      person,
      customer.customer_name,
      customer.customer_display_name,
      customer.display_name,
      customer.company_name
    ) || '—'
  );
}

export function jobCustomerName(job?: WarehouseControlJob | null): string {
  if (!job) return '—';
  const nested = customerDisplayName(job.customer);
  if (nested !== '—') return nested;
  return firstNonEmpty(job.customer_name, job.customer_display_name) || '—';
}

export const WAREHOUSE_CONTROL_BRANCH_STORAGE_KEY = 'warehouse_control_billing_branch_id';

export function readCachedWarehouseControlBranchId(): string {
  try {
    return localStorage.getItem(WAREHOUSE_CONTROL_BRANCH_STORAGE_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function writeCachedWarehouseControlBranchId(branchId: string | null | undefined): void {
  try {
    const value = String(branchId ?? '').trim();
    if (!value) {
      localStorage.removeItem(WAREHOUSE_CONTROL_BRANCH_STORAGE_KEY);
      return;
    }
    localStorage.setItem(WAREHOUSE_CONTROL_BRANCH_STORAGE_KEY, value);
  } catch {
    return;
  }
}

export function resolveWarehouseControlView(
  assignedWarehouses: AssignedWarehouse[] | null | undefined,
  isAdmin: boolean,
  requested?: string | null
): WarehouseControlView {
  const assigned = Array.isArray(assignedWarehouses) ? assignedWarehouses : [];
  if (requested === 'warehouse' && assigned.length > 0) {
    return 'warehouse';
  }
  if (requested === 'admin' && isAdmin) {
    return 'admin';
  }
  if (assigned.length === 0 || isAdmin) {
    return 'admin';
  }
  return 'warehouse';
}

export function normalizeAssignedWarehouses(raw: unknown): AssignedWarehouse[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }
      const row = item as Record<string, unknown>;
      const id = row['id'] ?? row['warehouse_id'];
      if (id == null || String(id).trim() === '') {
        return null;
      }
      return {
        id: String(id),
        name: row['name'] != null ? String(row['name']) : undefined,
        code: row['code'] != null ? String(row['code']) : undefined,
        billing_branch_id:
          row['billing_branch_id'] != null ? String(row['billing_branch_id']) : null,
      } as AssignedWarehouse;
    })
    .filter((item): item is AssignedWarehouse => item != null);
}
