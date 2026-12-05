import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/services/toast.service';
import { AuthService } from '../../../../core/services/auth.service';
import { WAREHOUSE_CONTROL_PERMISSIONS } from '../../../warehouse-control/config/permissions.config';
import {
  ControlDeskSettingKey,
  ControlDeskSettings,
  ControlDeskSettingsService,
  DEFAULT_CONTROL_DESK_SETTINGS,
} from '../../services/control-desk-settings.service';

interface SettingRow {
  key: ControlDeskSettingKey;
  label: string;
  hint: string;
}

/** Configuración › Proceso de Mesa de Control: interruptores del flujo de armado. */
@Component({
  selector: 'app-control-desk-process-settings',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './control-desk-process-settings.component.html',
  styleUrl: './control-desk-process-settings.component.scss',
})
export class ControlDeskProcessSettingsComponent implements OnInit {
  private readonly settingsService = inject(ControlDeskSettingsService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  readonly rows: SettingRow[] = [
    {
      key: 'planner_shipments',
      label: 'Envíos en el planificador',
      hint: 'Agrupa las órdenes de cada día en envíos.',
    },
    {
      key: 'confirm_assembly_start',
      label: 'Confirmar inicio de armado',
      hint: 'Los almacenes ven la orden hasta que Mesa le asigna tarima.',
    },
    {
      key: 'storage_positions',
      label: 'Posiciones de resguardo',
      hint: 'Al terminar el armado, subir a la unidad o guardar en resguardo.',
    },
    {
      key: 'realtime',
      label: 'Tiempo real',
      hint: 'La mesa y los almacenes se actualizan solos.',
    },
  ];

  readonly settings = signal<ControlDeskSettings>({ ...DEFAULT_CONTROL_DESK_SETTINGS });
  private readonly saved = signal<ControlDeskSettings>({ ...DEFAULT_CONTROL_DESK_SETTINGS });
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly canEdit = signal(false);

  /** Hay cambios sin guardar. */
  readonly dirty = computed(() => {
    const current = this.settings();
    const saved = this.saved();
    return this.rows.some((row) => current[row.key] !== saved[row.key]);
  });

  ngOnInit(): void {
    this.canEdit.set(this.auth.hasPermission(WAREHOUSE_CONTROL_PERMISSIONS.create));
    this.settingsService.get().subscribe({
      next: (settings) => {
        this.settings.set(settings);
        this.saved.set(settings);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.toast.error('No se pudo cargar la configuración de Mesa de Control');
      },
    });
  }

  onToggle(key: ControlDeskSettingKey, value: boolean): void {
    if (!this.canEdit()) return;
    this.settings.update((current) => ({ ...current, [key]: value }));
  }

  save(): void {
    if (!this.canEdit() || this.saving()) return;
    this.saving.set(true);
    this.settingsService.update(this.settings()).subscribe({
      next: (settings) => {
        this.settings.set(settings);
        this.saved.set(settings);
        this.saving.set(false);
        this.toast.success('Configuración de Mesa de Control guardada');
      },
      error: (error) => {
        this.saving.set(false);
        this.toast.error(error?.error?.message || error?.message || 'No se pudo guardar la configuración');
      },
    });
  }
}
