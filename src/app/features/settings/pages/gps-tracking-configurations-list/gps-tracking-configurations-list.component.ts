import { CommonModule } from '@angular/common';
import { Component, computed, OnInit, signal, TemplateRef, ViewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { LucideAngularModule, ArrowLeft, Edit2, MapPin, Plus, Power, Radio, Trash2 } from 'lucide-angular';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IDatatableConfig } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { GpsTrackingConfiguration } from '../../models/gps-tracking-configuration.model';
import { GpsTrackingConfigurationService } from '../../services/gps-tracking-configuration.service';
import { GpsTrackingConfigurationModalComponent } from '../../components/gps-tracking-configuration-modal/gps-tracking-configuration-modal.component';

@Component({
  selector: 'app-gps-tracking-configurations-list',
  standalone: true,
  imports: [CommonModule, RouterLink, PageHeaderComponent, StatStripComponent, DatatableWrapperComponent, LucideAngularModule],
  templateUrl: './gps-tracking-configurations-list.component.html',
  styleUrl: './gps-tracking-configurations-list.component.scss',
})
export class GpsTrackingConfigurationsListComponent implements OnInit {
  @ViewChild('tableTemplate') tableTemplate!: TemplateRef<unknown>;

  readonly ArrowLeft = ArrowLeft;
  readonly MapPin = MapPin;
  readonly Plus = Plus;
  readonly Edit2 = Edit2;
  readonly Power = Power;
  readonly Radio = Radio;
  readonly Trash2 = Trash2;

  // Estado que lee la plantilla (sin zone.js): signals.
  readonly configurations = signal<GpsTrackingConfiguration[]>([]);

  /** Stats con lo ya cargado (sin llamadas extra al API). */
  readonly stats = computed<StatStripItem[]>(() => {
    const rows = this.configurations();
    const active = rows.find((row) => row.is_active) ?? null;
    const lastOk = active?.last_test_result?.ok;
    return [
      { key: 'total', label: 'Cuentas', count: rows.length, meta: 'Configuraciones registradas', clickable: false },
      {
        key: 'active',
        label: 'En uso',
        count: active ? 1 : 0,
        meta: active ? active.name : 'Ninguna activa: no se ve la posición',
        tone: active ? 'good' : 'late',
        clickable: false,
      },
      {
        key: 'test',
        label: 'Última prueba',
        amount: !active || lastOk === undefined ? '—' : lastOk ? 'Conectada' : 'Sin conexión',
        meta: active?.last_test_result?.unit_count != null
          ? `${active.last_test_result.unit_count} camiones en la cuenta`
          : 'Prueba la conexión para verla',
        tone: lastOk === false ? 'late' : undefined,
        clickable: false,
      },
    ];
  });

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: [
      { name: 'Nombre', prop: 'name', sortable: true, canAutoResize: true, width: 200 },
      { name: 'Usuario', prop: 'username', sortable: true, canAutoResize: true, width: 180 },
      { name: 'Estado', prop: 'is_active', sortable: true, canAutoResize: true, width: 110 },
      { name: 'Última prueba', prop: 'last_test_result', sortable: false, canAutoResize: true, width: 260 },
      { name: '', prop: 'actions', sortable: false, canAutoResize: false, width: 150 },
    ],
    externalPaging: false,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: {
      title: 'Sin configuración',
      subtitle: 'Crea la cuenta de 3D Tracking para consultar los camiones',
    },
    columnMode: 'force',
    reorderable: false,
  });

  constructor(
    private gpsConfig: GpsTrackingConfigurationService,
    private dialog: MatDialog,
    private interceptor: InterceptorService
  ) {}

  ngOnInit(): void {
    this.load();
  }

  openCreate(): void {
    this.dialog
      .open(GpsTrackingConfigurationModalComponent, { width: '640px', maxWidth: '100vw', panelClass: 'stm-modal-panel', autoFocus: false, data: {} })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) this.load();
      });
  }

  edit(configuration: GpsTrackingConfiguration): void {
    this.dialog
      .open(GpsTrackingConfigurationModalComponent, { width: '640px', maxWidth: '100vw', panelClass: 'stm-modal-panel', autoFocus: false, data: { configuration } })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) this.load();
      });
  }

  activate(configuration: GpsTrackingConfiguration): void {
    if (configuration.is_active) return;
    this.gpsConfig.activate(configuration.id).subscribe({
      next: () => {
        this.interceptor.openSnackbar({
          type: 'success',
          title: 'Listo',
          message: 'Configuración de rastreo activada',
        });
        this.load();
      },
      error: (err) => this.toastError(err, 'No se pudo activar la configuración'),
    });
  }

  test(configuration: GpsTrackingConfiguration): void {
    this.gpsConfig.test({ configuration_id: configuration.id }).subscribe({
      next: (result) => {
        this.interceptor.openSnackbar({
          type: result.ok ? 'success' : 'error',
          title: result.ok ? 'Conexión correcta' : 'Sin conexión',
          message: result.message,
        });
        this.load();
      },
      error: (err) => this.toastError(err, 'No se pudo probar la conexión'),
    });
  }

  remove(configuration: GpsTrackingConfiguration): void {
    if (!confirm(`¿Eliminar la configuración "${configuration.name}"?`)) return;
    this.gpsConfig.remove(configuration.id).subscribe({
      next: () => this.load(),
      error: (err) => this.toastError(err, 'No se pudo eliminar la configuración'),
    });
  }

  statusClass(active: boolean): string {
    return active ? 'settings-badge--status-active' : 'settings-badge--status-inactive';
  }

  lastTest(configuration: GpsTrackingConfiguration): string {
    return configuration.last_test_result?.message || 'Sin prueba';
  }

  private load(): void {
    this.table_config.update((current) => ({ ...current, loading: true }));
    this.gpsConfig.list().subscribe({
      next: (rows) => {
        this.configurations.set(rows);
        this.table_config.update((current) => ({
          ...current,
          rows,
          totalResults: rows.length,
          loading: false,
        }));
      },
      error: (err) => {
        this.configurations.set([]);
        this.table_config.update((current) => ({ ...current, loading: false, rows: [] }));
        this.toastError(err, 'No se pudo cargar el rastreo GPS');
      },
    });
  }

  private toastError(err: { error?: { message?: string } }, fallback: string): void {
    this.interceptor.openSnackbar({
      type: 'error',
      title: 'Error',
      message: err?.error?.message || fallback,
    });
  }
}
