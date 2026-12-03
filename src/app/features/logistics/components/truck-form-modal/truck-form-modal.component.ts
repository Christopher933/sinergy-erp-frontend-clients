import { Component, Inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ButtonComponent } from '../../../../core/components/button/button.component';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { TabComponent, TabItem } from '../../../../core/components/tab/tab.component';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { AuthService } from '../../../../core/services/auth.service';
import { TRUCK_PERMISSIONS } from '../../config/permissions.config';
import { GPS_TRACKING_PERMISSIONS } from '../../config/permissions.config';
import { CreateTruckDto, Truck } from '../../models/truck.model';
import { GpsCatalogUnit } from '../../models/gps-unit.model';
import { TruckService } from '../../services/truck.service';
import { BranchService } from '../../../settings/services/branch.service';
import { Branch } from '../../../settings/models/branch.model';
import { GpsTrackingService } from '../../services/gps-tracking.service';
import {
  SAT_CONFIG_AUTOTRANSPORTE,
  SAT_SUBTIPO_REMOLQUE,
  SAT_TIPO_PERMISO,
  SatCatalogItem,
  catalogOrphan,
} from '../../models/carta-porte-catalogs';
import { CartaPorteTruckHelpDialogComponent } from '../carta-porte-truck-help-dialog/carta-porte-truck-help-dialog.component';
import { ToastService } from '../../../../core/services/toast.service';

export interface TruckFormDialogData {
  truck: Truck | null;
}

const PHOTO_ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];

@Component({
  selector: 'app-truck-form-modal',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    ButtonComponent,
    LucideAngularModule,
    TabComponent,
    HasPermissionDirective,
    SpinnerComponent,
  ],
  templateUrl: './truck-form-modal.component.html',
  styleUrl: './truck-form-modal.component.scss',
})
export class TruckFormModalComponent implements OnInit {
  readonly X = X;
  readonly permissions = TRUCK_PERMISSIONS;
  readonly tipoPermiso = SAT_TIPO_PERMISO;
  readonly configVehicular = SAT_CONFIG_AUTOTRANSPORTE;
  readonly subtipoRemolque = SAT_SUBTIPO_REMOLQUE;

  form: FormGroup;
  saving = signal(false);
  loading = signal(false);
  uploadingPhoto = signal(false);
  isNew = true;
  activeTab = 'general';
  truckId: string | null = null;
  photoUrl: string | null = null;
  cartaPorteMissing: string[] = [];
  gpsUnits = signal<GpsCatalogUnit[]>([]);
  gpsHint = signal<string | null>(null);
  /** Si se creó/actualizó/subió foto, al cerrar devolvemos el camión para refrescar lista */
  private resultTruck: Truck | null = null;

  tabs: TabItem[] = [
    { id: 'general', title: 'General' },
    { id: 'carta', title: 'Carta porte' },
    { id: 'fotos', title: 'Fotos', disabled: true },
  ];

  branches: Branch[] = [];

  constructor(
    private fb: FormBuilder,
    private truckService: TruckService,
    private branchService: BranchService,
    private gpsTracking: GpsTrackingService,
    private toast: ToastService,
    private authService: AuthService,
    private dialog: MatDialog,
    public dialogRef: MatDialogRef<TruckFormModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: TruckFormDialogData
  ) {
    this.isNew = !data.truck;
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      placa: ['', [Validators.required, Validators.minLength(3)]],
      serial_number: ['', [Validators.maxLength(50)]],
      anio: [''],
      permiso_sct: [''],
      numero_permiso_sct: [''],
      tipo_auto_transporte: [''],
      aseguradora_rc: [''],
      poliza_rc: [''],
      peso_bruto_vehicular: [''],
      subtipo_remolque1: [''],
      placa_remolque1: [''],
      gps_unit_uid: [''],
      default_billing_branch_id: [''],
    });
  }

  ngOnInit(): void {
    this.branchService.getAllBranches().subscribe({
      next: (rows) => {
        this.branches = rows ?? [];
      },
      error: () => {
        this.branches = [];
      },
    });
    if (this.canLinkGps) this.loadGpsUnits();
    if (this.data.truck) {
      this.truckId = this.data.truck.id;
      this.photoUrl = this.data.truck.photo?.trim() || null;
      this.setFotosEnabled(true);
      this.loadTruckDetail(this.data.truck.id);
    }
  }

  get canSaveGeneral(): boolean {
    return this.isNew
      ? this.authService.hasPermission(TRUCK_PERMISSIONS.create)
      : this.authService.hasPermission(TRUCK_PERMISSIONS.update);
  }

  get canUploadPhoto(): boolean {
    return !!this.truckId && this.authService.hasPermission(TRUCK_PERMISSIONS.update);
  }

  get canLinkGps(): boolean {
    return this.authService.hasPermission(GPS_TRACKING_PERMISSIONS.read);
  }

  onTabChange(tabId: string): void {
    if (tabId === 'fotos' && !this.truckId) return;
    this.activeTab = tabId;
  }

  openCartaPorteHelp(): void {
    this.dialog.open(CartaPorteTruckHelpDialogComponent, {
      width: '480px',
      maxWidth: '95vw',
      maxHeight: '90vh',
    });
  }

  orphanOption(items: SatCatalogItem[], control: string): string {
    return catalogOrphan(items, this.form.get(control)?.value);
  }

  close(): void {
    this.dialogRef.close(this.resultTruck);
  }

  save(): void {
    if (!this.canSaveGeneral) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.activeTab = 'general';
      return;
    }

    const payload = this.buildPayload();
    this.saving.set(true);

    const request$ =
      this.isNew || !this.truckId
        ? this.truckService.createTruck(payload)
        : this.truckService.updateTruck(this.truckId, payload);

    request$.subscribe({
      next: (res) => {
        this.saving.set(false);
        const saved = res.truck;
        this.resultTruck = saved;
        this.applyTruck(saved);
        this.form.patchValue({ serial_number: saved.serial_number ?? '' });
        this.truckId = saved.id;
        const wasNew = this.isNew;
        this.isNew = false;
        this.setFotosEnabled(true);

        this.toast.notify({
          message: res.message || (wasNew ? 'Camión creado' : 'Camión actualizado'),
          type: 'success',
          duration: 4000,
        });

        // Tras crear: habilitar Fotos y quedarse en el modal
        if (wasNew) {
          this.activeTab = 'fotos';
        }
      },
      error: (err) => {
        this.saving.set(false);
        const message =
          err?.error?.message ||
          err?.message ||
          (err?.status === 404 ? 'No encontrado' : 'Error al guardar el camión');
        this.toast.notify({ message, type: 'error', duration: 6000 });
      },
    });
  }

  openPhotoPicker(input: HTMLInputElement): void {
    if (this.uploadingPhoto() || !this.canUploadPhoto) return;
    input.click();
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';

    if (!file || !this.truckId || !this.canUploadPhoto) return;

    if (!PHOTO_ACCEPT.includes(file.type)) {
      this.toast.notify({
        message: 'Solo se permiten imágenes JPG, PNG o WebP',
        type: 'error',
        duration: 5000,
      });
      return;
    }

    this.uploadingPhoto.set(true);
    this.truckService.uploadTruckPhoto(this.truckId, file).subscribe({
      next: (truck) => {
        this.uploadingPhoto.set(false);
        this.resultTruck = this.resultTruck ? { ...this.resultTruck, ...truck } : truck;
        this.photoUrl = truck.photo?.trim() || null;
        this.toast.notify({
          message: 'Foto del camión actualizada',
          type: 'success',
          duration: 4000,
        });
      },
      error: (err) => {
        this.uploadingPhoto.set(false);
        const message =
          err?.error?.message || err?.message || 'No se pudo subir la foto del camión';
        this.toast.notify({ message, type: 'error', duration: 6000 });
      },
    });
  }

  private loadTruckDetail(id: string): void {
    this.loading.set(true);
    this.truckService.getTruck(id).subscribe({
      next: (truck) => {
        this.loading.set(false);
        this.applyTruck(truck);
      },
      error: () => {
        this.loading.set(false);
        if (this.data.truck) this.applyTruck(this.data.truck);
      },
    });
  }

  private applyTruck(truck: Truck): void {
    const serial = truck.serial_number;
    this.form.patchValue({
      name: truck.name ?? '',
      placa: truck.placa ?? '',
      serial_number: serial == null ? '' : String(serial),
      anio: truck.anio ?? '',
      permiso_sct: truck.permiso_sct ?? '',
      numero_permiso_sct: truck.numero_permiso_sct ?? '',
      tipo_auto_transporte: truck.tipo_auto_transporte ?? '',
      aseguradora_rc: truck.aseguradora_rc ?? '',
      poliza_rc: truck.poliza_rc ?? '',
      peso_bruto_vehicular: truck.peso_bruto_vehicular ?? '',
      subtipo_remolque1: truck.subtipo_remolque1 ?? '',
      placa_remolque1: truck.placa_remolque1 ?? '',
      gps_unit_uid: truck.gps_unit_uid ?? '',
      default_billing_branch_id: truck.default_billing_branch_id ?? '',
    });
    this.photoUrl = truck.photo?.trim() || null;
    this.cartaPorteMissing = truck.carta_porte_ready ? [] : (truck.carta_porte_missing ?? []);
  }

  private setFotosEnabled(enabled: boolean): void {
    this.tabs = this.tabs.map((tab) =>
      tab.id === 'fotos' ? { ...tab, disabled: !enabled } : tab
    );
  }

  private buildPayload(): CreateTruckDto {
    const raw = this.form.getRawValue();
    const serial = String(raw.serial_number ?? '').trim();
    const payload: CreateTruckDto = {
      name: String(raw.name).trim(),
      placa: String(raw.placa).trim().toUpperCase(),
      serial_number: serial || null,
    };

    payload.default_billing_branch_id =
      String(raw.default_billing_branch_id ?? '').trim() || null;

    const optionalKeys = [
      'anio',
      'permiso_sct',
      'numero_permiso_sct',
      'tipo_auto_transporte',
      'aseguradora_rc',
      'poliza_rc',
      'subtipo_remolque1',
      'placa_remolque1',
    ] as const;
    for (const key of optionalKeys) {
      const value = raw[key];
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        payload[key] = String(value).trim();
      }
    }
    const peso = Number(raw.peso_bruto_vehicular);
    if (Number.isFinite(peso) && peso > 0) {
      payload.peso_bruto_vehicular = peso;
    }
    if (this.canLinkGps) {
      const uid = String(raw.gps_unit_uid ?? '').trim();
      const unit = this.gpsUnits().find((row) => row.uid === uid);
      payload.gps_unit_uid = uid || null;
      payload.gps_unit_name = uid ? unit?.name || this.data.truck?.gps_unit_name || null : null;
    }
    return payload;
  }

  private loadGpsUnits(): void {
    this.gpsTracking.getUnits().subscribe({
      next: (response) => {
        this.gpsUnits.set(response.units ?? []);
        this.gpsHint.set(
          response.ok
            ? 'Si no eliges una unidad, el rastreo usa la placa cuando coincida con el nombre en 3D Tracking.'
            : response.message || null
        );
      },
      error: () => {
        this.gpsUnits.set([]);
        this.gpsHint.set('No se pudieron cargar las unidades GPS. Puedes guardar el camión y enlazarlo después.');
      },
    });
  }
}
