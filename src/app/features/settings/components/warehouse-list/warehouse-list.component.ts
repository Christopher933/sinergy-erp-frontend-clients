import { Component, signal, TemplateRef, ViewChild, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { WarehouseService } from '../../services/warehouse.service';
import { Warehouse } from '../../models/warehouse.model';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IDatatableConfig, IPaginationEvent, ISortEvent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { SearchComponent } from '../../../../core/components/search/search.component';
import { ButtonComponent } from '../../../../core/components/button/button.component';
import { WarehouseDetailModalComponent } from '../warehouse-detail-modal/warehouse-detail-modal.component';
import { WAREHOUSE_DETAIL_DIALOG_CONFIG } from '../../../../core/config/form-dialog.config';
import { FilterClearButtonComponent } from '../../../../core/components/filter-clear-button/filter-clear-button.component';

@Component({
  selector: 'app-warehouse-list',
  standalone: true,
  imports: [
    CommonModule,
    DatatableWrapperComponent,
    SearchComponent,
    ButtonComponent,
    FilterClearButtonComponent
  ],
  templateUrl: './warehouse-list.component.html',
  styleUrl: './warehouse-list.component.scss'
})
export class WarehouseListComponent implements OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: [
      { name: 'Nombre', prop: 'name', sortable: true, canAutoResize: true, width: 160 },
      { name: 'Prefijo', prop: 'prefix', sortable: false, canAutoResize: true, width: 90 },
      { name: 'Razón social', prop: 'fiscal_razon_social', sortable: false, canAutoResize: true, width: 180 },
      { name: 'Sucursal', prop: 'billing_branch_code', sortable: false, canAutoResize: true, width: 140 },
      { name: 'Status', prop: 'status', sortable: true, canAutoResize: true, width: 90 },
    ],
    externalPaging: false,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin resultados', subtitle: 'No se encontraron almacenes' },
    columnMode: 'force',
    reorderable: false,
  });

  search = '';
  private destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private warehouseService: WarehouseService,
    private dialog: MatDialog
  ) {
    this.loadWarehouses();
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadWarehouses() {
    this.table_config.update(c => ({ ...c, loading: true }));
    
    const params: any = {};
    if (this.search && this.search.trim()) {
      params.search = this.search;
    }
    
    this.warehouseService.getWarehouses({ ...params, limit: 100 }).subscribe({
      next: (res) => {
        this.table_config.update(c => ({
          ...c,
          rows: res.data,
          totalResults: res.total,
          loading: false,
        }));
      },
      error: (error) => {
        console.error('Error loading warehouses:', error);
        this.table_config.update(c => ({ ...c, loading: false }));
      }
    });
  }

  onSearchChange(searchTerm: string) {
    this.search = searchTerm;
    this.loadWarehouses();
  }

  get hasActiveFilters(): boolean {
    return !!this.search?.trim();
  }

  clearFilters(): void {
    this.onSearchChange('');
  }

  openCreateWarehouseModal() {
    const dialogRef = this.dialog.open(WarehouseDetailModalComponent, {
      ...WAREHOUSE_DETAIL_DIALOG_CONFIG,
      data: { warehouse: null }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadWarehouses();
      }
    });
  }

  viewDetail(warehouse: Warehouse) {
    const dialogRef = this.dialog.open(WarehouseDetailModalComponent, {
      ...WAREHOUSE_DETAIL_DIALOG_CONFIG,
      data: { warehouse }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadWarehouses();
      }
    });
  }

  getStatusClass(status: string): string {
    return status === 'active'
      ? 'settings-badge--status-active'
      : 'settings-badge--status-inactive';
  }

  getStatusLabel(status: string): string {
    return status === 'active' ? 'Activo' : 'Inactivo';
  }

  warehouseFiscalName(warehouse: Warehouse): string {
    return warehouse.billing_branch?.fiscal_configuration?.razon_social?.trim() || '—';
  }

  warehouseBranchName(warehouse: Warehouse): string {
    return warehouse.billing_branch?.code?.trim() || '—';
  }
}
