import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { forkJoin, merge } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { PageHeaderComponent } from '../../../../core/components/list-page';
import { AuthService } from '../../../../core/services/auth.service';
import { RealtimeService } from '../../../../core/services/realtime.service';
import { ToastService } from '../../../../core/services/toast.service';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { UnitReturnProcessDialogComponent } from '../../components/unit-return-process-dialog/unit-return-process-dialog.component';
import { LogisticsTabsComponent } from '../../components/logistics-tabs/logistics-tabs.component';
import { DRIVER_RETURN_PERMISSIONS, UNIT_RETURN_PERMISSIONS } from '../../config/permissions.config';
import { SHIPPING_DELIVERY_EVENT } from '../../models/delivery.model';
import {
  DELIVERY_BILLING_EVENT,
  DriverReturn,
  documentCounts,
} from '../../models/delivery-billing.model';
import { DeliveryBillingService } from '../../services/delivery-billing.service';
import { LogisticsBranchScopeService } from '../../services/logistics-branch-scope.service';
import { addDays, isoDay, weekOf } from '../../utils/week.util';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** Termina cuando se revisó la mercancía y Caja recibió las facturas y el efectivo. */
const isDone = (row: DriverReturn) => row.status !== 'En Ruta';

function toView(row: DriverReturn) {
  const done = isDone(row);
  const orders = row.documents.length;
  return {
    row,
    orders: `${orders} ${orders === 1 ? 'orden' : 'órdenes'}`,
    summary: documentCounts(row.documents.map((item) => item.kind)),
    folios: row.documents.map((item) => item.folio).filter(Boolean).join(', '),
    done,
    tone: done ? 'good' : row.missing ? 'bad' : row.started_at ? 'info' : 'warn',
    left: done || !row.started_at ? '' : row.closed_at ? 'Falta mercancía' : row.goods_reviewed ? 'Falta Caja' : 'Faltan mercancía y Caja',
    state: done ? 'Terminado' : row.missing ? 'Faltan facturas' : row.started_at ? 'Recibiendo' : 'En camino',
  };
}

/** Retorno de unidad con Caja, día por día: qué envíos siguen en camino y cuáles ya terminaron. Un retorno por envío. */
@Component({
  selector: 'app-driver-returns',
  standalone: true,
  imports: [DatePipe, DecimalPipe, LogisticsTabsComponent, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './driver-returns.component.html',
  styleUrl: './driver-returns.component.scss',
})
export class DriverReturnsComponent {
  private readonly api = inject(DeliveryBillingService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly branchScope = inject(LogisticsBranchScopeService);

  readonly today = isoDay(new Date());
  private readonly auth = inject(AuthService);
  readonly canUpdate =
    this.auth.hasPermission(DRIVER_RETURN_PERMISSIONS.update) || this.auth.hasPermission(UNIT_RETURN_PERMISSIONS.update);
  readonly day = signal(this.today);
  /** Envíos de la semana, en camino o recibidos. */
  private readonly weekRows = signal<DriverReturn[]>([]);
  /** Todo lo que falta recibir, de cualquier fecha: lo atrasado no se pierde al cambiar de día. */
  private readonly pendingRows = signal<DriverReturn[]>([]);
  readonly loading = signal(true);
  readonly failed = signal('');
  readonly reporting = signal(false);

  readonly week = computed(() => weekOf(this.day()));
  readonly days = computed(() =>
    this.week().map((date, index) => {
      const rows = this.weekRows().filter((row) => row.date === date);
      return { date, weekday: WEEKDAYS[index], total: rows.length, pending: rows.filter((row) => !isDone(row)).length };
    }),
  );
  readonly dayRows = computed(() => this.weekRows().filter((row) => row.date === this.day()));
  readonly views = computed(() => this.dayRows().map(toView));
  /** Días anteriores a hoy sin recibir; el día que se está viendo ya sale en su lista. */
  readonly late = computed(() =>
    this.pendingRows()
      .filter((row) => row.date < this.today && row.date !== this.day())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(toView),
  );
  readonly groups = computed(() => [
    { key: 'day', title: '', views: this.views() },
    { key: 'late', title: 'Pendientes de días anteriores', views: this.late() },
  ]);

  private request = 0;

  constructor() {
    this.branchScope
      .ensureLoaded()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
    const realtime = inject(RealtimeService);
    merge(realtime.on(SHIPPING_DELIVERY_EVENT), realtime.on(DELIVERY_BILLING_EVENT))
      .pipe(debounceTime(800), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload(true));
  }

  reload(quiet = false): void {
    const request = ++this.request;
    if (!quiet) this.loading.set(true);
    const week = this.week();
    const billing_branch_id = this.branchScope.selectedId() || undefined;
    forkJoin({
      week: this.api.driverReturns({ status: 'all', billing_branch_id, date_from: week[0], date_to: week[6] }),
      pending: this.api.driverReturns({ status: 'pending', billing_branch_id }),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ week: rows, pending }) => {
          if (request !== this.request) return;
          this.weekRows.set(rows ?? []);
          this.pendingRows.set(pending ?? []);
          this.failed.set('');
          this.loading.set(false);
        },
        error: (error) => {
          if (request !== this.request) return;
          this.loading.set(false);
          if (quiet) return;
          this.weekRows.set([]);
          this.pendingRows.set([]);
          this.failed.set(resolveHttpErrorMessage(error, 'No se pudieron cargar los retornos'));
        },
      });
  }

  onBranchChange(id: string): void {
    if (!id || id === this.branchScope.selectedId()) return;
    this.branchScope.setSelected(id);
    this.reload();
  }

  goDay(day: string): void {
    if (!day) return;
    const sameWeek = this.week().includes(day);
    this.day.set(day);
    if (!sameWeek) this.reload();
  }

  moveWeek(step: number): void {
    this.goDay(addDays(this.day(), step * 7));
  }

  action(row: DriverReturn): string {
    if (isDone(row) || !this.canUpdate) return 'Ver';
    return row.started_at ? 'Continuar' : 'Iniciar retorno';
  }

  /** `start`: abre e inicia el retorno en un solo clic. */
  open(row: DriverReturn, start = false): void {
    this.dialog
      .open(UnitReturnProcessDialogComponent, {
        panelClass: 'unit-return-panel',
        width: '1100px',
        maxWidth: '100vw',
        maxHeight: '100dvh',
        autoFocus: false,
        data: { shippingId: row.id, start: start && !isDone(row) && !row.started_at },
      })
      .afterClosed()
      .subscribe(() => this.reload(true));
  }

  report(): void {
    if (this.reporting()) return;
    this.reporting.set(true);
    this.api.reportPdf({
      status: 'all',
      billing_branch_id: this.branchScope.selectedId() || undefined,
      date_from: this.day(),
      date_to: this.day(),
    }).subscribe({
      next: (blob) => {
        this.reporting.set(false);
        openInvoicePdfViewer(this.dialog, URL.createObjectURL(blob), 'Choferes y folios', 'Choferes y folios.pdf');
      },
      error: (error) => {
        this.reporting.set(false);
        this.toast.notify({ message: resolveHttpErrorMessage(error, 'No se pudo generar el reporte'), type: 'error', duration: 6000 });
      },
    });
  }
}
