import {
  Component,
  Input,
  Output,
  EventEmitter,
  TemplateRef,
  HostListener,
  OnInit,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ElementRef,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { SpinnerComponent } from '../spinner/spinner.component';
import { EmptyStageComponent } from '../empty-stage/empty-stage.component';
import {
  IDatatableConfig,
  IColumn,
  IPaginationEvent,
  ISortEvent,
  DatatableVariant,
} from './datatable-wrapper.interface';

@Component({
  selector: 'app-datatable-wrapper',
  templateUrl: './datatable-wrapper.component.html',
  styleUrls: ['./datatable-wrapper.component.scss'],
  standalone: true,
  imports: [CommonModule, SpinnerComponent, EmptyStageComponent],
})
export class DatatableWrapperComponent implements OnInit, OnChanges, OnDestroy {
  @Input() config: IDatatableConfig;
  @Input() rowTemplate: TemplateRef<any>;
  /** Tema visual: `settings` alinea con listados tipo órdenes de venta */
  @Input() variant: DatatableVariant = 'default';
  /**
   * Listados de página completa: en la primera página pide tantas filas como quepan
   * en la pantalla, para no dejar espacio en blanco. Deja de hacerlo si el usuario
   * elige "Por página" a mano.
   */
  @Input() autoFitRows = false;

  @Output() pageChange = new EventEmitter<IPaginationEvent>();
  @Output() sortChange = new EventEmitter<ISortEvent>();
  @Output() rowClick = new EventEmitter<any>();

  @ViewChild('tableScroll')
  set tableScroll(ref: ElementRef<HTMLElement> | undefined) {
    this.scrollEl = ref?.nativeElement;
    this.bindScrollParent();
    this.scheduleFit();
  }

  // Internal state
  isMobile: boolean = false;
  currentSortColumn: IColumn | null = null;
  currentSortDirection: 'asc' | 'desc' | '' = '';
  sortCycleState: Map<string, number> = new Map(); // Track sort cycle state per column
  private lastEmittedPage: number = 0;
  private lastEmittedLimit: number = 0;
  private scrollEl?: HTMLElement;
  private scrollParent?: HTMLElement;
  private fitFrame = 0;
  private fitTimer?: ReturnType<typeof setTimeout>;
  private pageResize?: ResizeObserver;
  private userChoseLimit = false;
  private lastAutoLimit = 0;
  private readonly onParentScroll = () => this.scheduleFit();
  readonly defaultPageSizeOptions = [10, 20, 50, 100];

  // Default configuration
  private defaultConfig: Partial<IDatatableConfig> = {
    externalPaging: true,
    externalSorting: true,
    columnMode: 'force',
    reorderable: false,
    loading: false,
    emptyState: {
      title: 'Sin resultados',
      subtitle: '',
    },
  };

  // Empty state parameters for the empty-stage component
  emptyStateParams = {
    icon_size: 28,
    row_gap: 16,
    width: 72,
    height: 72,
    wrapper_icon_circle: true,
  };

  constructor() {
    this.checkMobileView();
  }

  ngOnInit(): void {
    this.mergeConfig();
    this.checkMobileView();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config']) {
      this.mergeConfig();
      this.scheduleFit();
    }
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.fitFrame);
    clearTimeout(this.fitTimer);
    this.pageResize?.disconnect();
    this.scrollParent?.removeEventListener('scroll', this.onParentScroll);
  }

  /**
   * Merge provided config with default config
   */
  private mergeConfig(): void {
    if (!this.config) {
      this.config = this.defaultConfig as IDatatableConfig;
    } else {
      this.config = {
        ...this.defaultConfig,
        ...this.config,
      } as IDatatableConfig;
    }
  }

  /**
   * Check if the current viewport is mobile
   */
  @HostListener('window:resize')
  onResize(): void {
    this.checkMobileView();
    this.scheduleFit();
  }

  /** La barra horizontal queda al borde visible, no al final de la lista. */
  private scheduleFit(): void {
    cancelAnimationFrame(this.fitFrame);
    clearTimeout(this.fitTimer);
    this.fitFrame = requestAnimationFrame(() => this.fitScroll());
    // Respaldo: el navegador pausa requestAnimationFrame en pestañas/paneles en segundo plano.
    this.fitTimer = setTimeout(() => this.fitScroll(), 120);
  }

  private bindScrollParent(): void {
    const next = this.scrollEl?.closest('.mat-mdc-dialog-content, .main-workspace, .page-body') as HTMLElement | null;
    if (next === this.scrollParent) return;
    this.scrollParent?.removeEventListener('scroll', this.onParentScroll);
    this.pageResize?.disconnect();
    this.scrollParent = next ?? undefined;
    this.scrollParent?.addEventListener('scroll', this.onParentScroll, { passive: true });

    // Listados de página completa: si la página cambia de alto (llegan las stats,
    // aparecen chips de filtros…) se recalcula para no dejar doble scroll.
    if (this.autoFitRows && this.scrollParent && typeof ResizeObserver !== 'undefined') {
      this.pageResize = new ResizeObserver(() => this.scheduleFit());
      Array.from(this.scrollParent.children).forEach((child) => this.pageResize!.observe(child));
      this.pageResize.observe(this.scrollParent);
    }
  }

  private fitScroll(): void {
    const scroll = this.scrollEl;
    if (!scroll) return;
    const top = scroll.getBoundingClientRect().top;
    const host = scroll.closest('.mat-mdc-dialog-content, .main-workspace, .page-body') as HTMLElement | null;
    const bottom = host ? host.getBoundingClientRect().bottom : window.innerHeight;
    const footer = scroll.parentElement?.querySelector('.pagination-controls');
    const footerHeight = footer ? footer.getBoundingClientRect().height : 52;
    let available = Math.max(220, Math.floor(bottom - top - footerHeight - 8));
    scroll.style.maxHeight = `${available}px`;

    // Lo que hay debajo de la tabla (padding de la página, bordes) no entra en la cuenta
    // anterior: si el contenedor todavía desborda, se lo quitamos a la tabla para que
    // solo haya un scroll (el de la tabla), no dos.
    if (this.autoFitRows && host && host.classList.contains('main-workspace')) {
      const overflow = host.scrollHeight - host.clientHeight;
      if (overflow > 0) {
        available = Math.max(220, Math.min(available, scroll.clientHeight) - overflow);
        scroll.style.maxHeight = `${available}px`;
      }
    }
    this.autoFitLimit(scroll, available);
  }

  /** Sube el límite de la primera página hasta llenar el alto disponible. */
  private autoFitLimit(scroll: HTMLElement, available: number): void {
    if (!this.autoFitRows || this.userChoseLimit || this.config?.loading) return;
    const page = Number(this.config?.page) || 1;
    const limit = Number(this.config?.limit) || 20;
    const total = Number(this.config?.totalResults) || 0;
    const rows = this.config?.rows?.length ?? 0;
    if (page !== 1 || rows < limit || total <= limit) return;

    const row = scroll.querySelector('tbody tr') as HTMLElement | null;
    const head = scroll.querySelector('thead') as HTMLElement | null;
    const rowHeight = row?.getBoundingClientRect().height ?? 0;
    if (rowHeight < 16) return;
    const headHeight = head?.getBoundingClientRect().height ?? 0;

    const fit = Math.min(200, Math.floor((available - headHeight) / rowHeight));
    if (fit <= limit || fit === this.lastAutoLimit) return;
    this.lastAutoLimit = fit;
    rememberAutoFitLimit(fit);
    this.pageChange.emit({ page: 1, limit: fit });
  }

  checkMobileView(): void {
    this.isMobile = window.innerWidth <= 768;
    if (this.isMobile) {
      this.emptyStateParams = {
        ...this.emptyStateParams,
        width: 56,
        height: 56,
        icon_size: 24,
        row_gap: 12,
      };
    } else {
      this.emptyStateParams = {
        ...this.emptyStateParams,
        width: 72,
        height: 72,
        icon_size: 28,
        row_gap: 16,
      };
    }
  }

  /**
   * Handle pagination change event from ngx-datatable
   */
  onPageChange(event: any): void {
    const page = event.pageIndex + 1; // ngx-datatable uses 0-based indexing
    const limit = event.pageSize;

    // Only emit if page or limit actually changed
    if (page === this.lastEmittedPage && limit === this.lastEmittedLimit) {
      return;
    }

    this.lastEmittedPage = page;
    this.lastEmittedLimit = limit;

    const paginationEvent: IPaginationEvent = {
      page: page,
      limit: limit,
    };
    this.pageChange.emit(paginationEvent);
  }

  /**
   * Handle sort change event from ngx-datatable
   */
  onSortChange(event: any): void {
    if (!event.column) {
      return;
    }

    const column = event.column;
    const columnProp = column.prop;

    // Get current cycle state for this column (0 = no sort, 1 = asc, 2 = desc)
    const currentState = this.sortCycleState.get(columnProp) || 0;
    const nextState = (currentState + 1) % 3;

    // Update cycle state
    this.sortCycleState.set(columnProp, nextState);

    // Reset other columns
    this.sortCycleState.forEach((_, key) => {
      if (key !== columnProp) {
        this.sortCycleState.set(key, 0);
      }
    });

    // Determine sort direction based on cycle state
    let direction: 'asc' | 'desc' | '' = '';
    if (nextState === 1) {
      direction = 'asc';
    } else if (nextState === 2) {
      direction = 'desc';
    }

    this.currentSortColumn = column;
    this.currentSortDirection = direction;

    const sortEvent: ISortEvent = {
      column: {
        name: column.name,
        prop: column.prop,
        width: column.width,
        sortable: column.sortable,
        canAutoResize: column.canAutoResize,
      },
      direction: direction,
    };

    this.sortChange.emit(sortEvent);
  }

  /**
   * Handle row click event
   */
  onRowClick(event: any): void {
    // Only emit if the click target is not a button or interactive element
    if (event.target && this.isInteractiveElement(event.target)) {
      return;
    }
    console.log('Row clicked:', event);
    this.rowClick.emit(event);
  }

  /**
   * Check if the clicked element is interactive (button, link, etc.)
   */
  private isInteractiveElement(element: HTMLElement): boolean {
    const interactiveSelectors = ['button', 'a', 'input', 'select', 'textarea'];
    if (interactiveSelectors.includes(element.tagName.toLowerCase())) {
      return true;
    }
    // Check if element has click handler or is inside an interactive element
    if (element.closest('button, a, [role="button"]')) {
      return true;
    }
    return false;
  }

  /**
   * Get the sort direction indicator for a column
   */
  getSortIndicator(column: IColumn): string {
    if (this.currentSortColumn?.prop !== column.prop) {
      return '';
    }
    if (this.currentSortDirection === 'asc') {
      return '↑';
    } else if (this.currentSortDirection === 'desc') {
      return '↓';
    }
    return '';
  }

  /**
   * Check if a column is currently sorted
   */
  isColumnSorted(column: IColumn): boolean {
    return this.currentSortColumn?.prop === column.prop && this.currentSortDirection !== '';
  }

  /**
   * Get the CSS class for the sort indicator
   */
  getSortIndicatorClass(column: IColumn): string {
    if (!this.isColumnSorted(column)) {
      return '';
    }
    if (this.currentSortDirection === 'asc') {
      return this.config?.cssClasses?.sortAscending || 'sort-asc';
    } else {
      return this.config?.cssClasses?.sortDescending || 'sort-desc';
    }
  }

  /**
   * Track by function for ngFor optimization
   */
  trackByIndex(index: number): number {
    return index;
  }

  get pageSizeOptions(): number[] {
    const options = this.config?.pageSizeOptions?.length
      ? [...this.config.pageSizeOptions]
      : [...this.defaultPageSizeOptions];
    const limit = Number(this.config?.limit);
    if (limit > 0 && !options.includes(limit)) {
      options.push(limit);
      options.sort((a, b) => a - b);
    }
    return options;
  }

  get totalPages(): number {
    const limit = Number(this.config?.limit) || 20;
    const total = Number(this.config?.totalResults) || 0;
    if (total <= 0) return 1;
    return Math.ceil(total / limit);
  }

  get canGoNext(): boolean {
    const page = Number(this.config?.page) || 1;
    const byTotal = (Number(this.config?.totalResults) || 0) > 0 && page < this.totalPages;
    return this.config?.hasNext === true || byTotal;
  }

  get rangeStart(): number {
    const total = Number(this.config?.totalResults) || 0;
    if (total <= 0) return 0;
    const page = Number(this.config?.page) || 1;
    const limit = Number(this.config?.limit) || 20;
    return (page - 1) * limit + 1;
  }

  get rangeEnd(): number {
    const total = Number(this.config?.totalResults) || 0;
    if (total <= 0) return 0;
    const page = Number(this.config?.page) || 1;
    const limit = Number(this.config?.limit) || 20;
    return Math.min(page * limit, total);
  }

  onLimitChange(event: Event): void {
    const limit = Number((event.target as HTMLSelectElement).value);
    if (!limit || limit === this.config?.limit) {
      return;
    }
    this.userChoseLimit = true;
    this.pageChange.emit({ page: 1, limit });
  }

  /**
   * Handle next page
   */
  onNextPage(): void {
    if (!this.canGoNext) return;
    const page = Number(this.config?.page) || 1;
    const limit = Number(this.config?.limit) || 15;
    this.pageChange.emit({ page: page + 1, limit });
  }

  /**
   * Handle previous page
   */
  onPrevPage(): void {
    const page = Number(this.config?.page) || 1;
    if (page <= 1) return;
    const limit = Number(this.config?.limit) || 15;
    this.pageChange.emit({ page: page - 1, limit });
  }
}

/**
 * Filas que caben, recordadas por vista y alto de pantalla. Las listas las usan como
 * límite inicial: así la primera carga ya pide las filas correctas y no recarga al ajustar.
 */
function autoFitKey(): string {
  return `pollux.autofit:${location.pathname}:${Math.round(window.innerHeight / 40)}`;
}

export function rememberAutoFitLimit(limit: number): void {
  try {
    localStorage.setItem(autoFitKey(), String(limit));
  } catch {
    // Sin almacenamiento: solo se pierde el atajo.
  }
}

/** Límite inicial para una lista con autoFitRows (o el valor por defecto si no hay dato). */
export function rememberedAutoFitLimit(fallback = 20): number {
  try {
    const value = Number(localStorage.getItem(autoFitKey()));
    return Number.isFinite(value) && value > fallback && value <= 200 ? value : fallback;
  } catch {
    return fallback;
  }
}
