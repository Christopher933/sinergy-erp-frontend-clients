import { Component, Inject, signal, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { WarehouseService } from '../../services/warehouse.service';
import { BranchService } from '../../services/branch.service';
import { Warehouse } from '../../models/warehouse.model';
import { Branch, BranchWarehouse } from '../../models/branch.model';
import { SelectComponent } from '../../../../core/components/select/select.component';
import { CustomSnackbarComponent } from '../../../../core/components/custom-snackbar/custom-snackbar.component';
import { LocationMapFieldsComponent } from '../../../../core/components/location-map-fields/location-map-fields.component';
import {
  DOCUMENT_PREFIX_ERROR,
  DOCUMENT_PREFIX_MAX_LENGTH,
  documentPrefixValidator,
  normalizeDocumentPrefix,
  uppercasePrefixControl,
} from '../../utils/document-prefix.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { describeWarehouseLocationIssue } from '../../utils/warehouse-address.util';
import { X } from 'lucide-angular';
import { LucideAngularModule } from 'lucide-angular';

export interface WarehouseBranchLocationSeed {
  street?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  zip_code?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

@Component({
  selector: 'app-warehouse-detail-modal',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    SelectComponent,
    LucideAngularModule,
    LocationMapFieldsComponent,
  ],
  templateUrl: './warehouse-detail-modal.component.html',
  styleUrl: './warehouse-detail-modal.component.scss',
})
export class WarehouseDetailModalComponent implements OnInit {
  @ViewChild(LocationMapFieldsComponent) locationMap?: LocationMapFieldsComponent;

  X = X;
  form: FormGroup;
  saving = signal(false);
  isNew = true;
  nested = false;
  readonly mapActive = signal(false);
  branches = signal<Branch[]>([]);
  loadingBranches = signal(false);
  branchLocationSeed: WarehouseBranchLocationSeed | null = null;

  statusOptions = [
    { id: 'active', name: 'Activo' },
    { id: 'inactive', name: 'Inactivo' },
  ];

  statusSelectConfig: any;
  branchSelectConfig: any;
  readonly prefixMaxLength = DOCUMENT_PREFIX_MAX_LENGTH;
  readonly prefixErrorMessage = DOCUMENT_PREFIX_ERROR;

  constructor(
    private fb: FormBuilder,
    private warehouseService: WarehouseService,
    private branchService: BranchService,
    private snackBar: MatSnackBar,
    public dialogRef: MatDialogRef<WarehouseDetailModalComponent>,
    @Inject(MAT_DIALOG_DATA)
    public data: {
      warehouse: Warehouse | BranchWarehouse | null;
      nested?: boolean;
      branchLocation?: WarehouseBranchLocationSeed | null;
    }
  ) {
    // Spec de modales (panel 14px, pantalla completa en celular): ver _fiscal-dialog.scss.
    this.dialogRef.addPanelClass('fd-dialog-panel');
    this.nested = !!data.nested;
    this.isNew = !data.warehouse;
    this.branchLocationSeed = data.branchLocation ?? null;
    this.form = this.createForm();
  }

  get locationIssue(): string | null {
    return describeWarehouseLocationIssue(this.form.getRawValue());
  }

  get canCopyBranchAddress(): boolean {
    if (this.nested) {
      return this.hasUsableBranchLocation(this.branchLocationSeed);
    }
    return this.hasUsableBranchLocation(this.resolveSelectedBranchLocation());
  }

  ngOnInit(): void {
    this.initializeSelectConfigs();
    this.dialogRef.afterOpened().subscribe(() => {
      this.mapActive.set(true);
    });
    setTimeout(() => {
      this.mapActive.set(true);
    }, 200);

    if (this.nested) {
      if (this.data.warehouse) {
        this.form.patchValue(this.data.warehouse);
      }
      return;
    }

    const incoming = this.data.warehouse as Warehouse | null;
    if (incoming?.id && incoming.status == null) {
      this.warehouseService.getWarehouse(incoming.id).subscribe({
        next: (warehouse) => {
          this.data.warehouse = warehouse;
          this.loadBranches();
        },
        error: () => this.loadBranches(),
      });
      return;
    }

    this.loadBranches();
  }

  private initializeSelectConfigs(): void {
    this.statusSelectConfig = {
      placeholder: 'Selecciona status',
      data: this.statusOptions,
      value: 'id',
      option: 'name',
      form_control: this.form.get('status'),
      name_select: 'status',
    };

    this.branchSelectConfig = {
      placeholder: 'Selecciona una sucursal (opcional)',
      data: this.branches(),
      value: 'id',
      option: 'display_name',
      form_control: this.form.get('billing_branch_id'),
      name_select: 'billing_branch_id',
    };
  }

  private loadBranches(): void {
    this.loadingBranches.set(true);
    this.branchService.getAllBranches().subscribe({
      next: (branches) => {
        this.branches.set(branches);
        this.loadingBranches.set(false);
        this.branchSelectConfig = {
          ...this.branchSelectConfig,
          data: branches,
        };
        if (this.data.warehouse) {
          this.form.patchValue(this.data.warehouse);
          setTimeout(() => this.locationMap?.refreshMap(), 100);
        }
      },
      error: () => {
        this.loadingBranches.set(false);
        if (this.data.warehouse) {
          this.form.patchValue(this.data.warehouse);
        }
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: 'Error al cargar sucursales', type: 'error' },
          duration: 3000,
        });
      },
    });
  }

  private createForm(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      prefix: ['', [documentPrefixValidator()]],
      description: [''],
      street: [''],
      city: [''],
      state: [''],
      zip_code: [''],
      country: ['México'],
      latitude: [null as number | null],
      longitude: [null as number | null],
      billing_branch_id: [''],
      status: ['active'],
    });
  }

  private normalizeCoords(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  private buildPayload() {
    const raw = this.form.getRawValue();
    const status: 'active' | 'inactive' = raw.status === 'inactive' ? 'inactive' : 'active';
    return {
      name: String(raw.name).trim(),
      prefix: normalizeDocumentPrefix(raw.prefix),
      description: raw.description?.trim() || undefined,
      street: raw.street?.trim() || undefined,
      city: raw.city?.trim() || undefined,
      state: raw.state?.trim() || undefined,
      zip_code: raw.zip_code?.trim() || undefined,
      country: raw.country?.trim() || undefined,
      latitude: this.normalizeCoords(raw.latitude),
      longitude: this.normalizeCoords(raw.longitude),
      billing_branch_id: raw.billing_branch_id || undefined,
      status,
    };
  }

  save() {
    if (this.saving()) return;

    const locationIssue = this.locationIssue;
    if (this.form.invalid || locationIssue) {
      this.form.markAllAsTouched();
      if (locationIssue) {
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: locationIssue, type: 'error' },
          duration: 7000,
        });
      }
      return;
    }

    const formValue = this.buildPayload();

    if (this.nested) {
      const previous = (this.data.warehouse ?? {}) as BranchWarehouse;
      const { code: _legacyCode, ...withoutCode } = previous;
      const result: BranchWarehouse = {
        ...withoutCode,
        ...formValue,
      };
      this.dialogRef.close(result);
      return;
    }

    this.saving.set(true);

    if (this.isNew) {
      this.warehouseService.createWarehouse(formValue).subscribe({
        next: (warehouse) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: { message: 'Almacén creado correctamente', type: 'success' },
            duration: 3000,
          });
          this.saving.set(false);
          this.dialogRef.close(warehouse);
        },
        error: (error) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: { message: resolveHttpErrorMessage(error, 'Error al crear almacén'), type: 'error' },
            duration: 5000,
          });
          this.saving.set(false);
        },
      });
    } else {
      this.warehouseService.updateWarehouse((this.data.warehouse as Warehouse).id, formValue).subscribe({
        next: (warehouse) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: { message: 'Almacén actualizado correctamente', type: 'success' },
            duration: 3000,
          });
          this.saving.set(false);
          this.dialogRef.close(warehouse);
        },
        error: (error) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: {
              message: resolveHttpErrorMessage(error, 'Error al actualizar almacén'),
              type: 'error',
            },
            duration: 5000,
          });
          this.saving.set(false);
        },
      });
    }
  }

  close() {
    this.dialogRef.close();
  }

  onPrefixBlur(): void {
    uppercasePrefixControl(this.form.get('prefix'));
  }

  onStatusChange(event: any): void {
    this.form.get('status')?.setValue(event.value, { emitEvent: false });
  }

  onBranchChange(event: any): void {
    this.form.get('billing_branch_id')?.setValue(event.value, { emitEvent: false });
  }

  copyBranchAddress(): void {
    const source = this.nested
      ? this.branchLocationSeed
      : this.resolveSelectedBranchLocation();

    if (!this.hasUsableBranchLocation(source)) {
      this.snackBar.openFromComponent(CustomSnackbarComponent, {
        data: {
          message: this.nested
            ? 'La sucursal aún no tiene dirección capturada'
            : 'Selecciona una sucursal con dirección',
          type: 'error',
        },
        duration: 4000,
      });
      return;
    }

    this.form.patchValue({
      street: String(source?.street ?? '').trim(),
      city: String(source?.city ?? '').trim(),
      state: String(source?.state ?? '').trim(),
      zip_code: String(source?.postal_code ?? source?.zip_code ?? '').trim(),
      country: String(source?.country ?? 'México').trim() || 'México',
      latitude: this.normalizeCoords(source?.latitude),
      longitude: this.normalizeCoords(source?.longitude),
    });

    setTimeout(() => this.locationMap?.refreshMap(), 80);

    this.snackBar.openFromComponent(CustomSnackbarComponent, {
      data: { message: 'Dirección de la sucursal aplicada', type: 'success' },
      duration: 2500,
    });
  }

  private resolveSelectedBranchLocation(): WarehouseBranchLocationSeed | null {
    const branchId = String(this.form.get('billing_branch_id')?.value ?? '').trim();
    if (!branchId) return null;
    const branch = this.branches().find((item) => item.id === branchId);
    if (!branch) return null;
    return {
      street: branch.address,
      city: branch.city,
      state: branch.state,
      postal_code: branch.postal_code,
      country: branch.country,
      latitude: branch.latitude,
      longitude: branch.longitude,
    };
  }

  private hasUsableBranchLocation(source: WarehouseBranchLocationSeed | null | undefined): boolean {
    if (!source) return false;
    const street = String(source.street ?? '').trim();
    const city = String(source.city ?? '').trim();
    const hasCoords =
      this.normalizeCoords(source.latitude) != null &&
      this.normalizeCoords(source.longitude) != null;
    return !!street || !!city || hasCoords;
  }
}
