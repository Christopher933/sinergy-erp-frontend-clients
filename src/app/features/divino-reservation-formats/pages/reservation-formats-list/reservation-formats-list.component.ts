import { AfterViewInit, Component, ElementRef, inject, OnDestroy, signal, TemplateRef, ViewChild } from '@angular/core';
import { AuthService } from '../../../../core/services/auth.service';
import { divinoSuiteBrand } from '../../../../core/config/organizations.constants';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { openInvoicePdfViewer } from '../../../accounting/components/invoice-pdf-viewer-dialog/invoice-pdf-viewer-dialog.component';
import {
  Download,
  FileText,
  LucideAngularModule,
  Mail,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-angular';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import {
  IDatatableConfig,
  IPaginationEvent,
} from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { DivinoReservationFormatService } from '../../services/divino-reservation-format.service';
import {
  DivinoReservationFormat,
  DivinoReservationFormatStatus,
} from '../../models/divino-reservation-format.model';
import { DIVINO_RESERVATION_FORMAT_PERMISSIONS } from '../../config/permissions.config';
import { ReservationFormatModalComponent } from '../../components/reservation-format-modal/reservation-format-modal.component';
import { SendReservationFormatModalComponent } from '../../components/send-reservation-format-modal/send-reservation-format-modal.component';
import { DeleteReservationFormatModalComponent } from '../../components/delete-reservation-format-modal/delete-reservation-format-modal.component';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';

@Component({
  selector: 'app-reservation-formats-list',
  standalone: true,
  imports: [
    CommonModule,
    DatatableWrapperComponent,
    SearchComponent,
    LucideAngularModule,
    HasPermissionDirective,
    EmptyStageComponent,
  ],
  templateUrl: './reservation-formats-list.component.html',
  styleUrls: ['./reservation-formats-list.component.scss'],
})
export class ReservationFormatsListComponent implements AfterViewInit, OnDestroy {
  /** Nombre del proyecto según la organización (la copia no dice "Divino"). */
  readonly brand = divinoSuiteBrand(inject(AuthService).user_info?.tenant_id);

  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;

  readonly permissions = DIVINO_RESERVATION_FORMAT_PERMISSIONS;
  readonly FileText = FileText;
  readonly Download = Download;
  readonly Mail = Mail;
  readonly Pencil = Pencil;
  readonly Trash2 = Trash2;
  readonly Plus = Plus;
  readonly X = X;
  readonly Math = Math;

  readonly statusOptions: { value: DivinoReservationFormatStatus; label: string }[] = [
    { value: 'draft', label: 'Borrador' },
    { value: 'sent', label: 'Enviado' },
  ];
  readonly cardSkeletonSlots = [0, 1, 2, 3];

  /** Optional columns, dropped in this order when the table runs out of room. */
  private static readonly COLLAPSE_ORDER = ['created_by_name', 'created_at'];

  private static readonly ALL_COLUMNS = [
    { name: 'Folio', prop: 'folio', sortable: false, canAutoResize: true, width: 130 },
    { name: 'Comprador', prop: 'buyer_name', sortable: false, canAutoResize: true, width: 220 },
    { name: 'Lote', prop: 'property', sortable: false, canAutoResize: true, width: 95 },
    { name: 'Estatus', prop: 'status', sortable: false, canAutoResize: true, width: 100 },
    { name: 'Creado por', prop: 'created_by_name', sortable: false, canAutoResize: true, width: 150 },
    { name: 'Fecha', prop: 'created_at', sortable: false, canAutoResize: true, width: 90 },
    { name: '', prop: 'actions', sortable: false, canAutoResize: false, width: 130 },
  ];

  /** Rendered cells are wider than the declared widths (padding, borders). */
  private static readonly RENDER_SLACK = 1.14;

  private readonly host = inject(ElementRef<HTMLElement>);
  private resizeObserver?: ResizeObserver;
  readonly hiddenColumns = signal<ReadonlySet<string>>(new Set());

  showColumn(prop: string): boolean {
    return !this.hiddenColumns().has(prop);
  }

  ngAfterViewInit(): void {
    const body = this.host.nativeElement.querySelector('.list-body') as HTMLElement | null;
    if (!body || typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => this.fitColumns(body.clientWidth));
    this.resizeObserver.observe(body);
  }

  private fitColumns(available: number): void {
    if (!available) return;
    const hidden = new Set<string>();
    const widthOf = () => ReservationFormatsListComponent.ALL_COLUMNS
      .filter((column) => !hidden.has(column.prop))
      .reduce((sum, column) => sum + column.width, 0) * ReservationFormatsListComponent.RENDER_SLACK;
    for (const prop of ReservationFormatsListComponent.COLLAPSE_ORDER) {
      if (widthOf() <= available - 24) break;
      hidden.add(prop);
    }
    const current = this.hiddenColumns();
    if (hidden.size === current.size && [...hidden].every((prop) => current.has(prop))) return;
    this.hiddenColumns.set(hidden);
    this.table_config.update((config) => ({
      ...config,
      columns: ReservationFormatsListComponent.ALL_COLUMNS.filter((column) => !hidden.has(column.prop)),
    }));
  }

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: ReservationFormatsListComponent.ALL_COLUMNS,
    externalPaging: true,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin formatos', subtitle: 'Aún no se han creado formatos de reservación' },
    columnMode: 'force',
    reorderable: false,
  });

  search = '';
  selectedStatus: DivinoReservationFormatStatus | null = null;
  downloadingId = signal<string | null>(null);

  private destroy$ = new Subject<void>();
  private lastQueryParams = '';

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private service: DivinoReservationFormatService,
    private dialog: MatDialog,
    private interceptor: InterceptorService,
  ) {
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe((query) => {
      const queryString = JSON.stringify(query);
      if (queryString === this.lastQueryParams) {
        return;
      }
      this.lastQueryParams = queryString;

      this.search = query?.search ?? '';
      this.selectedStatus = query?.status ?? null;
      const page = query?.page ? Number(query.page) : 1;
      const limit = query?.limit ? Number(query.limit) : 20;

      this.table_config.update((c) => ({
        ...c,
        page: isNaN(page) ? 1 : page,
        limit: isNaN(limit) ? 20 : limit,
      }));

      this.load();
    });
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.destroy$.next();
    this.destroy$.complete();
  }

  load(): void {
    this.table_config.update((c) => ({ ...c, loading: true }));
    const config = this.table_config();

    this.service
      .list({
        page: config.page,
        limit: config.limit,
        ...(this.search && { search: this.search }),
        ...(this.selectedStatus && { status: this.selectedStatus }),
      })
      .subscribe({
        next: (res) => {
          this.table_config.update((c) => ({
            ...c,
            rows: res?.data ?? [],
            totalResults: res?.total ?? 0,
            hasNext: res?.hasNext ?? false,
            loading: false,
          }));
        },
        error: () => {
          this.table_config.update((c) => ({ ...c, loading: false }));
          this.interceptor.openSnackbar({
            type: 'error',
            title: 'Error',
            message: 'No pudimos cargar los formatos de reservación.',
          });
        },
      });
  }

  onSearchChange(term: string): void {
    this.search = term;
    this.navigate({ page: 1, search: term || undefined });
  }

  onStatusChange(status: DivinoReservationFormatStatus | null): void {
    this.selectedStatus = status;
    this.navigate({ page: 1, status: status || undefined });
  }

  onPageChange(event: IPaginationEvent): void {
    this.navigate({ page: event.page, limit: event.limit });
  }

  private navigate(params: Record<string, unknown>): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        search: this.search || undefined,
        status: this.selectedStatus || undefined,
        ...params,
      },
      queryParamsHandling: 'merge',
    });
  }

  get hasActiveFilters(): boolean {
    return !!(this.search || this.selectedStatus);
  }

  get activeChips(): { type: 'search' | 'status'; label: string }[] {
    const chips: { type: 'search' | 'status'; label: string }[] = [];
    if (this.search.trim()) chips.push({ type: 'search', label: `Búsqueda: ${this.search.trim()}` });
    if (this.selectedStatus) chips.push({ type: 'status', label: `Estatus: ${this.getStatusLabel(this.selectedStatus)}` });
    return chips;
  }

  onFilterClear(type: 'search' | 'status'): void {
    if (type === 'search') {
      this.search = '';
      this.navigate({ page: 1, search: undefined });
      return;
    }
    this.selectedStatus = null;
    this.navigate({ page: 1, status: undefined });
  }

  clearFilters(): void {
    this.selectedStatus = null;
    this.search = '';
    this.navigate({ page: 1, search: undefined, status: undefined });
  }

  createFormat(): void {
    this.dialog
      .open(ReservationFormatModalComponent, {
        width: '880px',
        maxWidth: '95vw',
        maxHeight: '90vh',
        panelClass: 'reservation-format-dialog',
        data: { format: null },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result) {
          this.load();
        }
      });
  }

  editFormat(format: DivinoReservationFormat): void {
    this.dialog
      .open(ReservationFormatModalComponent, {
        width: '880px',
        maxWidth: '95vw',
        maxHeight: '90vh',
        panelClass: 'reservation-format-dialog',
        data: { format },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result) {
          this.load();
        }
      });
  }

  sendFormat(format: DivinoReservationFormat): void {
    this.dialog
      .open(SendReservationFormatModalComponent, {
        width: '520px',
        maxWidth: '95vw',
        maxHeight: '90vh',
        panelClass: 'reservation-format-dialog',
        data: { format },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result) {
          this.load();
        }
      });
  }

  downloadPdf(format: DivinoReservationFormat): void {
    if (this.downloadingId()) {
      return;
    }
    this.downloadingId.set(format.id);
    this.service.downloadPdf(format.id).subscribe({
      next: (blob) => {
        this.downloadingId.set(null);
        const url = URL.createObjectURL(blob);
        openInvoicePdfViewer(this.dialog, url, format.folio || 'Formato');
      },
      error: () => {
        this.downloadingId.set(null);
        this.interceptor.openSnackbar({
          type: 'error',
          title: 'Error',
          message: 'No pudimos generar el PDF.',
        });
      },
    });
  }

  deleteFormat(format: DivinoReservationFormat): void {
    this.dialog
      .open(DeleteReservationFormatModalComponent, {
        width: '420px',
        maxWidth: '92vw',
        autoFocus: false,
        ariaLabel: 'Eliminar formato',
        panelClass: 'delete-reservation-format-dialog',
        data: { format },
      })
      .afterClosed()
      .subscribe((deleted) => {
        if (deleted) {
          this.load();
        }
      });
  }

  onRowClick(event: any): void {
    const row = event?.data || event;
    this.downloadPdf(row);
  }

  getStatusLabel(status: string): string {
    return status === 'sent' ? 'Enviado' : 'Borrador';
  }

  getCreatorName(format: DivinoReservationFormat): string {
    if (format.created_by_name) {
      return format.created_by_name;
    }
    const creator = format.creator;
    if (creator?.first_name || creator?.last_name) {
      return `${creator.first_name ?? ''} ${creator.last_name ?? ''}`.trim();
    }
    return '—';
  }
}
