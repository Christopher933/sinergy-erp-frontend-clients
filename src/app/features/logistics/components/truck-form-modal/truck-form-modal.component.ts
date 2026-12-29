import { Component, Inject, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Image as ImageIcon, LucideAngularModule, Upload, X } from 'lucide-angular';
import { HasPermissionDirective } from '../../../../core/directives/has-permission.directive';
import { AuthService } from '../../../../core/services/auth.service';
import { TRUCK_PERMISSIONS } from '../../config/permissions.config';
import { GPS_TRACKING_PERMISSIONS } from '../../config/permissions.config';
import { CreateTruckDto, Truck, isExternalTruck } from '../../models/truck.model';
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

type TruckTab = 'general' | 'carta' | 'fotos';

interface TruckTabItem {
  id: TruckTab;
  title: string;
  disabled?: boolean;
  /** Pendientes de carta porte (punto/conteo en la pestaña). */
  badge?: number | null;
}

const PHOTO_ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];

@Component({
  selector: 'app-truck-form-modal',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LucideAngularModule,
    HasPermissionDirective,
  ],
  templateUrl: './truck-form-modal.component.html',
  styleUrl: './truck-form-modal.component.scss',
})
export class TruckFormModalComponent implements OnInit {
  readonly X = X;
  readonly ImageIcon = ImageIcon;
  readonly Upload = Upload;
  readonly permissions = TRUCK_PERMISSIONS;
  readonly tipoPermiso = SAT_TIPO_PERMISO;
  readonly configVehicular = SAT_CONFIG_AUTOTRANSPORTE;
  readonly subtipoRemolque = SAT_SUBTIPO_REMOLQUE;

  form: FormGroup;
  saving = signal(false);
  loading = signal(false);
  uploadingPhoto = signal(false);
  /** Estado que lee la plantilla: signals (la app no usa zone.js). */
  readonly isNew = signal(true);
  readonly activeTab = signal<TruckTab>('general');
  /** Unidad de un transportista contratado: sin datos SCT; la carta porte la emite el transportista. */
  readonly isExternal = signal(false);
  readonly truckId = signal<string | null>(null);
  readonly photoUrl = signal<string | null>(null);
  readonly cartaPorteMissing = signal<string[]>([]);
  /** C2/C3 (camión unitario): el SAT no admite remolque (CP184). */
  readonly configNoTrailer = signal(false);
  readonly branches = signal<Branch[]>([]);
  gpsUnits = signal<GpsCatalogUnit[]>([]);
  gpsHint = signal<string | null>(null);
  /** Si se creó/actualizó/subió foto, al cerrar devolvemos el camión para refrescar lista */
  private resultTruck: Truck | null = null;

  /** Fotos se habilita cuando el camión ya existe (tiene id). */
  readonly tabs = computed<TruckTabItem[]>(() => [
    { id: 'general', title: 'General' },
    {
      id: 'carta',
      title: 'Carta porte',
      badge: this.isExternal() ? null : this.cartaPorteMissing().length || null,
      disabled: this.isExternal(),
    },
    { id: 'fotos', title: 'Fotos', disabled: !this.truckId() },
  ]);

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
    this.isNew.set(!data.truck);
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
      is_external: [false],
      external_carrier_name: ['', [Validators.maxLength(150)]],
      external_carrier_rfc: ['', [Validators.maxLength(13)]],
    });
    this.form.get('is_external')!.valueChanges.subscribe((value) => this.onExternalChange(!!value));
    this.form.get('tipo_auto_transporte')!.valueChanges.subscribe((value) =>
      this.configNoTrailer.set(['C2', 'C3'].includes(String(value ?? '').trim().toUpperCase()))
    );
  }

  private onExternalChange(external: boolean): void {
    this.isExternal.set(external);
    const carrier = this.form.get('external_carrier_name')!;
    carrier.setValidators(external ? [Validators.required, Validators.maxLength(150)] : [Validators.maxLength(150)]);
    carrier.updateValueAndValidity({ emitEvent: false });
    // El transportista puede mandar distintos camiones: la placa es opcional.
    const placa = this.form.get('placa')!;
    placa.setValidators(external ? null : [Validators.required, Validators.minLength(3)]);
    placa.updateValueAndValidity({ emitEvent: false });
    if (external && this.activeTab() === 'carta') this.activeTab.set('general');
  }

  ngOnInit(): void {
    this.branchService.getAllBranches().subscribe({
      next: (rows) => {
        this.branches.set(rows ?? []);
      },
      error: () => {
        this.branches.set([]);
      },
    });
    if (this.canLinkGps) this.loadGpsUnits();
    if (this.data.truck) {
      this.truckId.set(this.data.truck.id);
      this.photoUrl.set(this.data.truck.photo?.trim() || null);
      this.loadTruckDetail(this.data.truck.id);
    }
  }

  get canSaveGeneral(): boolean {
    return this.isNew()
      ? this.authService.hasPermission(TRUCK_PERMISSIONS.create)
      : this.authService.hasPermission(TRUCK_PERMISSIONS.update);
  }

  get canUploadPhoto(): boolean {
    return !!this.truckId() && this.authService.hasPermission(TRUCK_PERMISSIONS.update);
  }

  get canLinkGps(): boolean {
    return this.authService.hasPermission(GPS_TRACKING_PERMISSIONS.read);
  }

  onTabChange(tabId: TruckTab): void {
    if (tabId === 'fotos' && !this.truckId()) return;
    this.activeTab.set(tabId);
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
      this.activeTab.set('general');
      return;
    }

    const payload = this.buildPayload();
    this.saving.set(true);

    const request$ =
      this.isNew() || !this.truckId()
        ? this.truckService.createTruck(payload)
        : this.truckService.updateTruck(this.truckId()!, payload);

    request$.subscribe({
      next: (res) => {
        this.saving.set(false);
        const saved = res.truck;
        this.resultTruck = saved;
        this.applyTruck(saved);
        this.form.patchValue({ serial_number: saved.serial_number ?? '' });
        this.truckId.set(saved.id);
        const wasNew = this.isNew();
        this.isNew.set(false);

        this.toast.notify({
          message: res.message || (wasNew ? 'Camión creado' : 'Camión actualizado'),
          type: 'success',
          duration: 4000,
        });

        // Tras crear: habilitar Fotos y quedarse en el modal
        if (wasNew) {
          this.activeTab.set('fotos');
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

    const truckId = this.truckId();
    if (!file || !truckId || !this.canUploadPhoto) return;

    if (!PHOTO_ACCEPT.includes(file.type)) {
      this.toast.notify({
        message: 'Solo se permiten imágenes JPG, PNG o WebP',
        type: 'error',
        duration: 5000,
      });
      return;
    }

    this.uploadingPhoto.set(true);
    this.truckService.uploadTruckPhoto(truckId, file).subscribe({
      next: (truck) => {
        this.uploadingPhoto.set(false);
        this.resultTruck = this.resultTruck ? { ...this.resultTruck, ...truck } : truck;
        this.photoUrl.set(truck.photo?.trim() || null);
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
      is_external: isExternalTruck(truck),
      external_carrier_name: truck.external_carrier_name ?? '',
      external_carrier_rfc: truck.external_carrier_rfc ?? '',
    });
    this.photoUrl.set(truck.photo?.trim() || null);
    this.cartaPorteMissing.set(truck.carta_porte_ready ? [] : (truck.carta_porte_missing ?? []));
  }

  private buildPayload(): CreateTruckDto {
    const raw = this.form.getRawValue();
    const serial = String(raw.serial_number ?? '').trim();
    const payload: CreateTruckDto = {
      name: String(raw.name).trim(),
      placa: String(raw.placa ?? '').trim().toUpperCase(),
      serial_number: serial || null,
      is_external: !!raw.is_external,
      external_carrier_name: raw.is_external ? String(raw.external_carrier_name ?? '').trim() : null,
      external_carrier_rfc: raw.is_external ? String(raw.external_carrier_rfc ?? '').trim().toUpperCase() || null : null,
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
    // El remolque se manda en null al quitarlo; si no, el backend conserva el anterior.
    // C2/C3 (camión unitario) no llevan remolque (SAT CP184).
    const config = String(raw.tipo_auto_transporte ?? '').trim().toUpperCase();
    if (['C2', 'C3'].includes(config)) {
      payload.subtipo_remolque1 = null;
      payload.placa_remolque1 = null;
    } else {
      payload.subtipo_remolque1 ??= null;
      payload.placa_remolque1 ??= null;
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
