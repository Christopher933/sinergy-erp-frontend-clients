import { Component, effect, HostListener, TemplateRef, ViewChild, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TagModule } from 'primeng/tag';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { LeadService } from '../../../../core/services/leads.service';
import { signal } from '@angular/core';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { LEAD_FORM_DIALOG_CONFIG, LeadEditDialog } from '../../components/lead-edit-dialog/lead-edit-dialog';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IDatatableConfig, IColumn, IPaginationEvent, ISortEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { LeadsStatsComponent } from '../../components/leads-stats/leads-stats.component';
import { StatusBadgeComponent } from '../../components/status-badge/status-badge.component';
import { SelectComponent, ISelect } from '../../../../core/components/select/select.component';
import { FilterChip, FilterChipsComponent, PageHeaderComponent } from '../../../../core/components/list-page';
import { ExternalLink, LucideAngularModule, PanelRight, Plus } from 'lucide-angular';
import { LeadQuickViewComponent } from '../../components/lead-quick-view/lead-quick-view.component';
import { CommunicationStatus } from '../../models/lead-group.model';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PhoneComponent } from '../../../../core/components/phone/phone.component';
import { GroupFetchService } from '../../services/group-fetch.service';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';

@Component({
  selector: 'app-leads-list',
  imports: [
    CommonModule,
    FormsModule,
    TagModule,
    ButtonModule,
    DatatableWrapperComponent,
    SearchComponent,
    LeadsStatsComponent,
    StatusBadgeComponent,
    SelectComponent,
    PageHeaderComponent,
    FilterChipsComponent,
    LucideAngularModule,
    PhoneComponent,
    EmptyStageComponent,
  ],
  templateUrl: './leads-list.html',
  styleUrl: './leads-list.scss',
})
export class LeadsList implements OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;

  readonly Math = Math;
  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: [
      { name: 'Lead', prop: 'name', sortable: true, canAutoResize: true, width: 240 },
      { name: 'Etapa', prop: 'status', sortable: false, canAutoResize: true, width: 120 },
      { name: 'Contacto', prop: 'contact_status', sortable: false, canAutoResize: true, width: 130 },
      { name: 'Grupo', prop: 'group', sortable: false, canAutoResize: true, width: 150 },
      { name: 'Teléfono', prop: 'phone', sortable: true, canAutoResize: true, width: 150 },
      { name: 'Creado', prop: 'created_at', sortable: true, canAutoResize: true, width: 100 },
    ],
    externalPaging: true,
    externalSorting: true,
    page: 1,
    limit: 15,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin resultados', subtitle: 'No se encontraron leads' },
    columnMode: 'force',
    reorderable: false,
  });

  search = '';
  readonly PlusIcon = Plus;
  readonly QuickIcon = PanelRight;
  readonly DetailIcon = ExternalLink;
  /** Menú "¿cómo abrir?" que aparece donde se hizo clic en una fila. */
  readonly openChooser = signal<{ lead: any; x: number; y: number } | null>(null);
  private lastPointer = { x: 0, y: 0 };
  private destroy$ = new Subject<void>();
  private lastQueryParams: string = '';
  activeFilter: string | null = null;
  activeStatusFilter: CommunicationStatus | null = null;
  activeGroupId: string | null = null;
  activeGroupName: string | null = null;
  
  groupSelectConfig: ISelect = {
    placeholder: 'Filtrar por grupo',
    data: [],
    value: 'id',
    option: 'name',
    all: true,
    all_message: 'Ver Todos',
    loading: false,
    error: false,
    value_default: null
  };

  constructor(private router: Router, public leads_service: LeadService, public route: ActivatedRoute, public dialog: MatDialog, private groupFetchService: GroupFetchService) {
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe((query) => {
      const queryString = JSON.stringify(query);
      
      // Only process if query params actually changed
      if (queryString === this.lastQueryParams) {
        return;
      }
      this.lastQueryParams = queryString;

      this.search = query?.search ?? '';

      const page = query?.page ? Number(query.page) : 1;
      const limit = query?.limit ? Number(query.limit) : 15;

      this.table_config.update(c => ({
        ...c,
        page: isNaN(page) ? 1 : page,
        limit: isNaN(limit) ? 15 : limit,
      }));

      // Handle status filter from query params
      if (query?.email_contacted === 'false') {
        this.activeStatusFilter = CommunicationStatus.NOT_CONTACTED;
        this.activeFilter = 'not_contacted';
      } else if (query?.email_contacted === 'true' && query?.customer_answered === 'false') {
        this.activeStatusFilter = CommunicationStatus.CONTACTED;
        this.activeFilter = 'contacted_no_response';
      } else if (query?.email_contacted === 'true' && query?.customer_answered === 'true') {
        this.activeStatusFilter = CommunicationStatus.RESPONDED;
        this.activeFilter = 'customer_responded';
      } else {
        this.activeStatusFilter = null;
        this.activeFilter = null;
      }

      // Handle group filter from query params
      if (query?.group_id) {
        this.activeGroupId = query.group_id;
      } else {
        this.activeGroupId = null;
      }

      this.getLeads();
    });
    
    // Load groups for the select
    this.loadGroups();
  }

  /**
   * Load groups for the select dropdown
   */
  loadGroups() {
    this.groupSelectConfig.loading = true;
    this.groupSelectConfig.error = false;

    this.groupFetchService.fetchGroups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (groups) => {
          this.groupSelectConfig.data = groups.map(group => ({
            id: group.id,
            name: `${group.name} (${group.lead_count || 0})`,
            lead_count: group.lead_count || 0
          }));
          this.groupSelectConfig.loading = false;
        },
        error: (error) => {
          this.groupSelectConfig.loading = false;
          this.groupSelectConfig.error = true;
          console.error('Error loading groups:', error);
        }
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  getLeads() {
    this.table_config.update(c => ({ ...c, loading: true }));
    const config = this.table_config();
    const page = isNaN(config.page) ? 1 : config.page;
    const limit = isNaN(config.limit) ? 15 : config.limit;
    
    let data: any = {
      search: this.search,
      page: page,
      limit: limit
    };

    // Add status filter if active
    if (this.activeFilter === 'not_contacted') {
      data.email_contacted = false;
    } else if (this.activeFilter === 'contacted_no_response') {
      data.email_contacted = true;
      data.customer_answered = false;
    } else if (this.activeFilter === 'customer_responded') {
      data.email_contacted = true;
      data.customer_answered = true;
    }

    // Add group filter if active
    if (this.activeGroupId) {
      data.group_id = this.activeGroupId;
    }

    this.leads_service.getLeads(data).subscribe(res => {
      this.table_config.update(c => ({
        ...c,
        rows: res?.data ?? [],
        totalResults: res?.total ?? 0,
        hasNext: res?.hasNext ?? false,
        loading: false,
      }));
    });
  }

  onPageChange(event: IPaginationEvent) {
    this.table_config.update(c => ({
      ...c,
      page: event.page,
      limit: event.limit,
    }));
    this.updateUrlParams();
  }

  onSortChange(event: ISortEvent) {
    // Handle sort change - for now just log it
    // In a real scenario, you might pass sort parameters to the API
    console.log('Sort changed:', event);
  }

  updateUrlParams() {
    const config = this.table_config();
    const params: any = {
      page: config.page,
      limit: config.limit,
    };

    // Add search if present
    if (this.search) {
      params.search = this.search;
    }

    // Add status filter if active
    if (this.activeFilter === 'not_contacted') {
      params.email_contacted = 'false';
    } else if (this.activeFilter === 'contacted_no_response') {
      params.email_contacted = 'true';
      params.customer_answered = 'false';
    } else if (this.activeFilter === 'customer_responded') {
      params.email_contacted = 'true';
      params.customer_answered = 'true';
    }

    // Add group filter if active
    if (this.activeGroupId) {
      params.group_id = this.activeGroupId;
    }

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      replaceUrl: true
    });
  }

  getSeverity(status: string): 'success' | 'warn' | 'danger' | 'info' {
    switch (status) {
      case 'Al corriente': return 'success';
      case 'Atrasado': return 'danger';
      case 'Sin iniciar': return 'info';
      default: return 'warn';
    }
  }

  viewDetail(row: any) {
    const lead = row?.data ?? row;
    if (!lead?.id) return;
    this.router.navigate(['/leads/detail', lead.id]);
  }

  @HostListener('document:pointerdown', ['$event'])
  rememberPointer(event: PointerEvent): void {
    this.lastPointer = { x: event.clientX, y: event.clientY };
  }

  @HostListener('document:keydown.escape')
  closeChooser(): void {
    this.openChooser.set(null);
  }

  /** Clic en un lead: pregunta si abrir la vista rápida o el detalle. Ctrl/⌘ + clic va directo al detalle. */
  onLeadClick(row: any, event?: MouseEvent): void {
    const lead = row?.data ?? row;
    if (!lead?.id) return;
    const ev = event ?? (window.event as MouseEvent | undefined);
    if (ev && (ev.ctrlKey || ev.metaKey)) {
      this.viewDetail(lead);
      return;
    }
    const menuW = 210;
    const menuH = 96;
    const x = Math.min(this.lastPointer.x || window.innerWidth / 2, window.innerWidth - menuW - 8);
    const y = Math.min(this.lastPointer.y || window.innerHeight / 2, window.innerHeight - menuH - 8);
    this.openChooser.set({ lead, x: Math.max(8, x), y: Math.max(8, y) });
  }

  openQuickView(lead: any): void {
    this.openChooser.set(null);
    this.dialog.open(LeadQuickViewComponent, {
      data: { lead },
      width: '720px',
      maxWidth: '96vw',
      panelClass: 'lead-quick-view-panel',
      autoFocus: false,
    }).afterClosed().subscribe((changed) => {
      if (changed) this.getLeads();
    });
  }

  openDetailFromChooser(lead: any): void {
    this.openChooser.set(null);
    this.viewDetail(lead);
  }

  createLead() {
    this.dialog.open(LeadEditDialog, {
      ...LEAD_FORM_DIALOG_CONFIG,
      data: {},
    }).afterClosed().subscribe(res => {
      if (res) {
        this.getLeads();
      }
    });
  }

  onFilterChange(filter: string | null) {
    // Clear all previous filters first
    this.activeFilter = filter;
    this.activeStatusFilter = null;
    
    this.table_config.update(c => ({ ...c, page: 1 }));
    
    // Update the status filter based on the selected filter
    if (filter === 'not_contacted') {
      this.activeStatusFilter = CommunicationStatus.NOT_CONTACTED;
    } else if (filter === 'contacted_no_response') {
      this.activeStatusFilter = CommunicationStatus.CONTACTED;
    } else if (filter === 'customer_responded') {
      this.activeStatusFilter = CommunicationStatus.RESPONDED;
    }
    
    // Update URL parameters and trigger data reload
    this.updateUrlParams();
  }

  /**
   * Handle status badge filter change
   */
  onStatusFilterChange(status: CommunicationStatus) {
    if (this.activeStatusFilter === status) {
      // Toggle off if already active
      this.activeStatusFilter = null;
    } else {
      // Set new status filter
      this.activeStatusFilter = status;
    }
    
    this.table_config.update(c => ({ ...c, page: 1 }));
    this.updateUrlParams();
  }

  /**
   * Handle group dropdown selection
   */
  onGroupDropdownSelect(event: { groupId: string | null; groupName: string | null }) {
    this.activeGroupId = event.groupId;
    this.activeGroupName = event.groupName;
    this.table_config.update(c => ({ ...c, page: 1 }));
    this.updateUrlParams();
  }

  /**
   * Handle group select change (new method for app-select)
   */
  onGroupSelectChange(event: any) {
    const selectedGroupId = event.value;
    const selectedGroup = this.groupSelectConfig.data.find(g => g.id === selectedGroupId);
    const groupName = selectedGroup?.name?.split(' (')[0] || null; // Remove count from name
    
    this.activeGroupId = selectedGroupId;
    this.activeGroupName = groupName;
    this.table_config.update(c => ({ ...c, page: 1 }));
    this.updateUrlParams();
  }

  /**
   * Handle filter clearing
   */
  onFilterClear(filterType: 'status' | 'group' | 'search' | 'all') {
    if (filterType === 'status' || filterType === 'all') {
      this.activeStatusFilter = null;
      this.activeFilter = null;
    }
    if (filterType === 'group' || filterType === 'all') {
      this.activeGroupId = null;
      this.activeGroupName = null;
    }
    if (filterType === 'all' || filterType === 'search') {
      this.search = '';
    }
    
    this.table_config.update(c => ({ ...c, page: 1 }));
    
    // Navigate to clean URL without filters
    const params: any = { 
      page: 1, 
      limit: this.table_config().limit 
    };
    
    if (this.search) {
      params.search = this.search;
    }

    // Keep only non-cleared filters
    if (filterType !== 'status' && filterType !== 'all' && this.activeFilter) {
      // Re-apply status filter if not clearing status
      if (this.activeFilter === 'not_contacted') {
        params.email_contacted = 'false';
      } else if (this.activeFilter === 'contacted_no_response') {
        params.email_contacted = 'true';
        params.customer_answered = 'false';
      } else if (this.activeFilter === 'customer_responded') {
        params.email_contacted = 'true';
        params.customer_answered = 'true';
      }
    }

    if (filterType !== 'group' && filterType !== 'all' && this.activeGroupId) {
      params.group_id = this.activeGroupId;
    }

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      replaceUrl: true
    });
  }

  get hasActiveFilters(): boolean {
    return !!(this.search || this.activeStatusFilter || this.activeGroupId || this.activeFilter);
  }

  /** Chips de filtros activos (estructura base). */
  get activeChips(): FilterChip[] {
    const chips: FilterChip[] = [];
    if (this.search?.trim()) chips.push({ key: 'search', label: `Búsqueda: ${this.search.trim()}` });
    const statusLabels: Record<string, string> = {
      [CommunicationStatus.NOT_CONTACTED]: 'No contactado',
      [CommunicationStatus.CONTACTED]: 'Contactado',
      [CommunicationStatus.RESPONDED]: 'Respondió',
    };
    if (this.activeStatusFilter) chips.push({ key: 'status', label: `Contacto: ${statusLabels[this.activeStatusFilter] ?? this.activeStatusFilter}` });
    if (this.activeGroupId) chips.push({ key: 'group', label: `Grupo: ${this.activeGroupName || 'Seleccionado'}` });
    return chips;
  }

  removeChip(key: string): void {
    this.onFilterClear(key as 'status' | 'group' | 'search');
  }

  clearToolbarFilters(): void {
    this.onFilterClear('all');
  }

  /**
   * Check if a status is the active filter
   */
  isStatusFilterActive(leadId: string): boolean {
    return this.activeStatusFilter !== null;
  }

  /** Lugares del esqueleto de tarjetas móviles. */
  readonly cardSkeletonSlots = [0, 1, 2, 3, 4];

  /** Estado de comunicación del lead (misma lógica que app-status-badge). */
  leadContactLabel(lead: any): string {
    if (lead?.email_contacted && lead?.customer_answered) return 'Respondido';
    if (lead?.email_contacted) return 'Contactado';
    return 'No contactado';
  }

  /** Tono de lp-status para el estado de comunicación. */
  leadContactTone(lead: any): 'good' | 'info' | 'neutral' {
    if (lead?.email_contacted && lead?.customer_answered) return 'good';
    if (lead?.email_contacted) return 'info';
    return 'neutral';
  }

  /** Línea gris de la tarjeta móvil: correo · grupo · teléfono. */
  leadCardMeta(lead: any): string {
    const code = lead?.phone_code ? `+${String(lead.phone_code).replace(/^\+/, '')} ` : '';
    const phone = lead?.phone ? `${code}${lead.phone}` : '';
    const parts = [lead?.email || 'Sin correo', lead?.group?.name || 'Sin grupo', phone].filter(Boolean);
    return parts.join(' · ');
  }
}
