import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CUSTOMER_BILLING_CLASS_LABELS } from '../../../customers/models/customer-billing-class.model';
import { DatePipe, DecimalPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { LucideAngularModule, Printer, X } from 'lucide-angular';
import { firstValueFrom, merge } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { AuthService } from '../../../../core/services/auth.service';
import { RealtimeService } from '../../../../core/services/realtime.service';
import { ToastService } from '../../../../core/services/toast.service';
import { PdfOpening } from '../../../../core/utils/pdf-opening.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import { ConfirmDialogComponent } from '../../../rbac-tenant-ui/components/confirm-dialog/confirm-dialog.component';
import { DocumentSeriesDialogComponent } from '../../components/document-series-dialog/document-series-dialog.component';
import { LogisticsTabsComponent } from '../../components/logistics-tabs/logistics-tabs.component';
import {
  OrderDocumentDialogComponent,
  OrderDocumentDialogData,
} from '../../components/order-document-dialog/order-document-dialog.component';
import { DELIVERY_BILLING_PERMISSIONS } from '../../config/permissions.config';
import { SHIPPING_DELIVERY_EVENT } from '../../models/delivery.model';
import {
  BillingDocument,
  BillingOrder,
  BillingShipment,
  DELIVERY_BILLING_EVENT,
  DOCUMENT_KIND_LABELS,
  DocumentSeries,
  documentCounts,
} from '../../models/delivery-billing.model';
import { DeliveryBillingService } from '../../services/delivery-billing.service';
import { LogisticsBranchScopeService } from '../../services/logistics-branch-scope.service';
import { printPdfs } from '../../utils/print-pdfs.util';
import { addDays, isoDay, weekOf } from '../../utils/week.util';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

type OrderFilter = 'all' | 'assembling' | 'todo' | 'done';

const stageOf = (order: BillingOrder): Exclude<OrderFilter, 'all'> =>
  order.document ? 'done' : order.assembled ? 'todo' : 'assembling';

/** Facturación de envíos: cada orden armada recibe factura o remisión antes de iniciar el viaje. */
@Component({
  selector: 'app-delivery-billing',
  standalone: true,
  imports: [DatePipe, DecimalPipe, LucideAngularModule, LogisticsTabsComponent, PageHeaderComponent, StatStripComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './delivery-billing.component.html',
  styleUrl: './delivery-billing.component.scss',
})
export class DeliveryBillingComponent {
  readonly opening = new PdfOpening();
  private readonly api = inject(DeliveryBillingService);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  readonly branchScope = inject(LogisticsBranchScopeService);

  readonly Printer = Printer;
  readonly X = X;
  readonly kindLabels = DOCUMENT_KIND_LABELS;
  readonly classLabels = CUSTOMER_BILLING_CLASS_LABELS;
  readonly stageOf = stageOf;
  readonly today = isoDay(new Date());

  readonly canCreate = this.auth.hasPermission(DELIVERY_BILLING_PERMISSIONS.create);
  readonly day = signal(this.today);
  readonly filter = signal<OrderFilter>('all');
  readonly shipments = signal<BillingShipment[]>([]);
  readonly series = signal<DocumentSeries | null>(null);
  readonly loading = signal(true);
  readonly failed = signal('');
  /** Envío que se está imprimiendo y en qué documento va. */
  readonly printing = signal<{ id: string; label: string } | null>(null);

  readonly week = computed(() => weekOf(this.day()));
  /** Por facturar de cada día, para el calendario. */
  readonly days = computed(() =>
    this.week().map((date, index) => {
      const orders = this.shipments().filter((item) => item.date === date).flatMap((item) => item.orders);
      return { date, weekday: WEEKDAYS[index], total: orders.length, pending: orders.filter((order) => !order.document).length };
    }),
  );
  private readonly dayShipments = computed(() => this.shipments().filter((item) => item.date === this.day()));
  readonly visible = computed(() => {
    const filter = this.filter();
    return this.dayShipments()
      .map((shipment) => ({
        shipment,
        orders: shipment.orders.filter((order) => filter === 'all' || stageOf(order) === filter),
        summary: documentCounts(shipment.orders.map((order) => order.document?.kind ?? null)),
      }))
      .filter((item) => item.orders.length);
  });

  readonly stats = computed<StatStripItem[]>(() => {
    const shipments = this.dayShipments();
    const orders = shipments.flatMap((item) => item.orders);
    const count = (stage: OrderFilter) => String(orders.filter((order) => stageOf(order) === stage).length);
    return [
      { key: 'todo', label: 'Por facturar', count: count('todo'), meta: 'Ya armadas' },
      { key: 'assembling', label: 'En armado', count: count('assembling'), meta: 'En Mesa de control' },
      { key: 'done', label: 'Con documento', count: count('done'), meta: 'Factura o remisión', tone: 'good' },
      {
        key: 'ready',
        label: 'Envíos listos',
        count: `${shipments.filter((item) => item.ready === item.total).length}/${shipments.length}`,
        meta: 'Pueden iniciar viaje',
        clickable: false,
      },
    ];
  });

  private request = 0;

  constructor() {
    this.branchScope
      .ensureLoaded()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());
    const realtime = inject(RealtimeService);
    merge(realtime.on(DELIVERY_BILLING_EVENT), realtime.on('control-desk:changed'), realtime.on(SHIPPING_DELIVERY_EVENT))
      .pipe(debounceTime(800), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload(true));
  }

  reload(quiet = false): void {
    const request = ++this.request;
    const week = this.week();
    if (!quiet) this.loading.set(true);
    this.api
      .shipments({ from: week[0], to: week[6], billing_branch_id: this.branchScope.selectedId() || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (shipments) => {
          if (request !== this.request) return;
          this.shipments.set(shipments);
          this.failed.set('');
          this.loading.set(false);
        },
        error: (error) => {
          if (request !== this.request) return;
          this.loading.set(false);
          if (quiet) return;
          this.shipments.set([]);
          this.failed.set(resolveHttpErrorMessage(error, 'No se pudieron cargar los envíos'));
        },
      });
    this.api
      .series()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (series) => this.series.set(series), error: () => undefined });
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

  onBranchChange(id: string): void {
    if (!id || id === this.branchScope.selectedId()) return;
    this.branchScope.setSelected(id);
    this.reload();
  }

  onStat(key: string | null): void {
    const next = (key ?? 'all') as OrderFilter;
    this.filter.update((current) => (current === next ? 'all' : next));
  }

  bill(order: BillingOrder, document: BillingDocument): void {
    this.dialog
      .open<OrderDocumentDialogComponent, OrderDocumentDialogData, boolean>(OrderDocumentDialogComponent, {
        width: '480px',
        maxWidth: '95vw',
        autoFocus: false,
        data: { order, document, series: this.series() },
      })
      .afterClosed()
      .subscribe((done) => done && this.reload(true));
  }

  editSeries(): void {
    const series = this.series();
    if (!series) return;
    this.dialog
      .open<DocumentSeriesDialogComponent, DocumentSeries, DocumentSeries | null>(DocumentSeriesDialogComponent, {
        width: '420px',
        maxWidth: '95vw',
        autoFocus: false,
        data: series,
      })
      .afterClosed()
      .subscribe((saved) => saved && this.series.set(saved));
  }

  cancel(order: BillingOrder): void {
    const document = order.document;
    if (!document) return;
    this.dialog
      .open(ConfirmDialogComponent, {
        width: '420px',
        data: {
          title: `Cancelar ${document.folio}`,
          message: `${order.folio} vuelve a quedar por facturar. El folio ${document.folio} ya no se usa.`,
          confirmText: 'Cancelar documento',
          cancelText: 'Volver',
          isDangerous: true,
        },
      })
      .afterClosed()
      .subscribe((ok) => {
        if (!ok) return;
        this.api.cancel(document.id).subscribe({
          next: () => this.reload(true),
          error: (error) => this.fail(error, 'No se pudo cancelar'),
        });
      });
  }

  view(order: BillingOrder, shippingId: string): void {
    const folio = order.document?.folio ?? order.folio;
    this.opening.run(order.id, this.api.documentPdf(order.id, shippingId)).subscribe({
      next: (blob) => openInvoicePdfViewer(this.dialog, URL.createObjectURL(blob), folio, `${folio}.pdf`),
      error: (error) => this.fail(error, 'No se pudo abrir el documento'),
    });
  }

  /** La hoja del chofer y, detrás, cada factura y remisión en el orden de entrega. */
  async printAll(shipment: BillingShipment): Promise<void> {
    if (this.printing()) return;
    const total = shipment.orders.length + 1;
    const step = (index: number) => this.printing.set({ id: shipment.id, label: `Preparando ${index} de ${total}…` });
    try {
      step(1);
      const files = [await firstValueFrom(this.api.driverSheet(shipment.id))];
      for (const [index, order] of shipment.orders.entries()) {
        step(index + 2);
        files.push(await firstValueFrom(this.api.documentPdf(order.id, shipment.id)));
      }
      await printPdfs(files);
    } catch (error) {
      this.fail(error, 'No se pudo preparar la impresión');
    } finally {
      this.printing.set(null);
    }
  }

  private fail(error: unknown, fallback: string): void {
    this.toast.notify({ message: resolveHttpErrorMessage(error as never, fallback), type: 'error', duration: 6000 });
  }
}
