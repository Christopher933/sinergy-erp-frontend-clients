import { CommonModule } from '@angular/common';
import { Component, computed, OnDestroy, OnInit, signal, TemplateRef, ViewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { DatatableWrapperComponent } from '../../../../core/components/datatable-wrapper/datatable-wrapper.component';
import { IDatatableConfig } from '../../../../core/components/datatable-wrapper/datatable-wrapper.interface';
import { MailerConfiguration } from '../../models/mailer-configuration.model';
import { MailerConfigurationService } from '../../services/mailer-configuration.service';
import { MailerConfigurationModalComponent } from '../../components/mailer-configuration-modal/mailer-configuration-modal.component';
import { ArrowLeft, Edit2, Mail, Plus, Power, Trash2 } from 'lucide-angular';
import { LucideAngularModule } from 'lucide-angular';
import { InterceptorService } from '../../../../core/services/interceptor.service';

@Component({
  selector: 'app-mailer-configurations-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    PageHeaderComponent,
    StatStripComponent,
    DatatableWrapperComponent,
    LucideAngularModule
  ],
  templateUrl: './mailer-configurations-list.component.html',
  styleUrl: './mailer-configurations-list.component.scss'
})
export class MailerConfigurationsListComponent implements OnInit, OnDestroy {
  @ViewChild('tableTemplate') tableTemplate: TemplateRef<any>;

  // Estado que lee la plantilla (sin zone.js): signals.
  readonly configurations = signal<MailerConfiguration[]>([]);
  private destroy$ = new Subject<void>();

  table_config = signal<IDatatableConfig>({
    rows: [],
    columns: [
      { name: 'Nombre', prop: 'name', sortable: true, canAutoResize: true, width: 220 },
      { name: 'Remitente', prop: 'from', sortable: false, canAutoResize: true, width: 220 },
      { name: 'Proveedor', prop: 'vendor', sortable: true, canAutoResize: true, width: 110 },
      { name: 'Estado', prop: 'is_active', sortable: true, canAutoResize: true, width: 110 },
      { name: 'Creado', prop: 'created_at', sortable: true, canAutoResize: true, width: 110 },
      { name: '', prop: 'actions', sortable: false, canAutoResize: false, width: 120 },
    ],
    externalPaging: false,
    externalSorting: false,
    page: 1,
    limit: 20,
    totalResults: 0,
    loading: false,
    emptyState: { title: 'Sin resultados', subtitle: 'No se encontraron configuraciones de correo' },
    columnMode: 'force',
    reorderable: false,
  });

  readonly ArrowLeft = ArrowLeft;
  readonly Mail = Mail;
  readonly Plus = Plus;
  readonly Edit2 = Edit2;
  readonly Power = Power;
  readonly Trash2 = Trash2;

  /** Configuración que hoy envía los correos (solo una puede estar activa). */
  readonly activeConfiguration = computed(() =>
    this.configurations().find(configuration => this.isConfigurationActive(configuration)) ?? null
  );

  /** Stats con lo ya cargado (sin llamadas extra al API). */
  readonly stats = computed<StatStripItem[]>(() => {
    const rows = this.configurations();
    const active = this.activeConfiguration();
    return [
      { key: 'total', label: 'Configuraciones', count: rows.length, meta: 'Proveedores registrados', clickable: false },
      {
        key: 'active',
        label: 'En uso',
        count: active ? 1 : 0,
        meta: active ? active.name : 'Ninguna activa: no se envían correos',
        tone: active ? 'good' : 'late',
        clickable: false,
      },
      {
        key: 'from',
        label: 'Remitente',
        amount: active ? (this.fromEmail(active) || '—') : '—',
        meta: active ? (this.fromName(active) || 'Sin nombre de remitente') : 'Activa una configuración',
        clickable: false,
      },
    ];
  });

  constructor(
    private mailerConfigurationService: MailerConfigurationService,
    private dialog: MatDialog,
    private interceptorService: InterceptorService
  ) {}

  ngOnInit() {
    this.loadConfigurations();
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadConfigurations() {
    this.updateTableConfig({ loading: true });

    this.mailerConfigurationService.getMailerConfigurations().subscribe({
      next: (res) => {
        const configurations = (Array.isArray(res) ? res : res?.data ?? [])
          .map(configuration => this.normalizeConfiguration(configuration));
        this.configurations.set(configurations);
        this.updateTableConfig({
          rows: configurations,
          totalResults: Array.isArray(res) ? configurations.length : res?.total ?? configurations.length,
          loading: false
        });
      },
      error: (err) => {
        console.error('Error loading mailer configurations:', err);
        this.updateTableConfig({ loading: false });
      }
    });
  }

  openCreateModal() {
    const dialogRef = this.dialog.open(MailerConfigurationModalComponent, {
      width: '640px',
      maxWidth: '100vw',
      panelClass: 'stm-modal-panel',
      disableClose: false
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadConfigurations();
      }
    });
  }

  editConfiguration(configuration: MailerConfiguration) {
    const dialogRef = this.dialog.open(MailerConfigurationModalComponent, {
      width: '640px',
      maxWidth: '100vw',
      panelClass: 'stm-modal-panel',
      disableClose: false,
      data: { configuration }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadConfigurations();
      }
    });
  }

  activateConfiguration(configuration: MailerConfiguration) {
    if (this.isConfigurationActive(configuration)) {
      return;
    }

    this.updateTableConfig({ loading: true });
    this.mailerConfigurationService.activateMailerConfiguration(configuration.id).subscribe({
      next: () => {
        this.interceptorService.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: 'Configuración activada correctamente'
        });
        this.loadConfigurations();
      },
      error: (err) => {
        this.updateTableConfig({ loading: false });
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: err.error?.message || 'Error al activar configuración'
        });
      }
    });
  }

  deleteConfiguration(configuration: MailerConfiguration) {
    if (!confirm(`¿Eliminar la configuración "${configuration.name}"?`)) return;

    this.mailerConfigurationService.deleteMailerConfiguration(configuration.id).subscribe({
      next: () => {
        this.loadConfigurations();
      },
      error: (err) => {
        console.error('Error deleting mailer configuration:', err);
      }
    });
  }

  /** Tono de `.lp-status`: verde activa, gris inactiva. */
  statusTone(isActive: boolean): string {
    return isActive ? 'good' : 'neutral';
  }

  fromEmail(configuration: MailerConfiguration): string {
    const config = configuration.vendorConfig ?? configuration.vendor_config ?? {};
    return typeof config.fromEmail === 'string' ? config.fromEmail : '';
  }

  fromName(configuration: MailerConfiguration): string {
    const config = configuration.vendorConfig ?? configuration.vendor_config ?? {};
    return typeof config.fromName === 'string' ? config.fromName : '';
  }

  vendorLabel(configuration: MailerConfiguration): string {
    const vendor = String(configuration.vendor ?? '');
    return vendor ? vendor.charAt(0).toUpperCase() + vendor.slice(1) : '—';
  }

  getStatusLabel(isActive: boolean): string {
    return isActive ? 'Activa' : 'Inactiva';
  }

  isConfigurationActive(configuration: MailerConfiguration): boolean {
    return Boolean(configuration.is_active ?? configuration.isActive);
  }

  private normalizeConfiguration(configuration: MailerConfiguration): MailerConfiguration {
    return {
      ...configuration,
      is_active: this.isConfigurationActive(configuration),
      // El API responde en camelCase (createdAt); se acepta también snake_case.
      created_at: configuration.created_at ?? configuration.createdAt
    };
  }

  private updateTableConfig(config: Partial<IDatatableConfig>) {
    this.table_config.update(current => ({
      ...current,
      ...config
    }));
  }
}
