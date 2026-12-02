import { Component, Inject, signal, OnInit, ChangeDetectorRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { MatDialog, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BranchService } from '../../services/branch.service';
import { Branch, BranchWarehouse } from '../../models/branch.model';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { SelectComponent } from '../../../../core/components/select/select.component';
import { CustomSnackbarComponent } from '../../../../core/components/custom-snackbar/custom-snackbar.component';
import { LocationMapFieldsComponent } from '../../../../core/components/location-map-fields/location-map-fields.component';
import { WarehouseDetailModalComponent } from '../warehouse-detail-modal/warehouse-detail-modal.component';
import {
  DOCUMENT_PREFIX_ERROR,
  DOCUMENT_PREFIX_MAX_LENGTH,
  documentPrefixValidator,
  normalizeDocumentPrefix,
  uppercasePrefixControl,
} from '../../utils/document-prefix.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { describeWarehouseLocationIssue } from '../../utils/warehouse-address.util';
import { Plus, X } from 'lucide-angular';
import { LucideAngularModule } from 'lucide-angular';

@Component({
  selector: 'app-branch-modal',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    SelectComponent,
    LucideAngularModule,
    LocationMapFieldsComponent,
    SpinnerComponent,
  ],
  templateUrl: './branch-modal.component.html',
  styleUrl: './branch-modal.component.scss',
})
export class BranchModalComponent implements OnInit {
  @ViewChild(LocationMapFieldsComponent) locationMap?: LocationMapFieldsComponent;

  X = X;
  readonly Plus = Plus;
  form: FormGroup;
  saving = signal(false);
  loading = signal(false);
  isNew = true;
  readonly mapActive = signal(false);

  readonly tabs: Array<{ id: 'sucursal' | 'almacenes'; title: string }> = [
    { id: 'sucursal', title: 'Sucursal' },
    { id: 'almacenes', title: 'Almacenes' },
  ];
  readonly activeTab = signal<'sucursal' | 'almacenes'>('sucursal');

  readonly warehouses = signal<BranchWarehouse[]>([]);

  statusOptions = [
    { id: 1, name: 'Activo' },
    { id: 0, name: 'Inactivo' },
  ];

  statusSelectConfig: any;
  readonly prefixMaxLength = DOCUMENT_PREFIX_MAX_LENGTH;
  readonly prefixErrorMessage = DOCUMENT_PREFIX_ERROR;

  constructor(
    private fb: FormBuilder,
    private branchService: BranchService,
    private snackBar: MatSnackBar,
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef,
    public dialogRef: MatDialogRef<BranchModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { fiscalConfigId: string; branchId: string | null }
  ) {
    this.isNew = !data.branchId;
    this.form = this.createForm();
    // Spec de modales (panel 14px, pantalla completa en celular): ver _fiscal-dialog.scss.
    this.dialogRef.addPanelClass('fd-dialog-panel');
  }

  /** Estado activo en el header (status 1/0 o '1'/'0'). */
  isActiveStatus(): boolean {
    const status = this.form.get('status')?.value;
    return !(status === 0 || status === '0');
  }

  /** Punto rojo en la pestaña Sucursal si hay campos tocados con error. */
  branchHasErrors(): boolean {
    return Object.values(this.form.controls).some((control) => control.invalid && control.touched);
  }

  ngOnInit(): void {
    this.initializeSelectConfigs();
    this.dialogRef.afterOpened().subscribe(() => {
      this.mapActive.set(true);
    });
    setTimeout(() => {
      this.mapActive.set(true);
    }, 200);

    if (this.data.branchId) {
      this.loadBranch();
    }
  }

  onTabChange(tabId: 'sucursal' | 'almacenes'): void {
    this.activeTab.set(tabId);
    if (tabId === 'sucursal') {
      setTimeout(() => this.locationMap?.refreshMap(), 80);
    }
  }

  private loadBranch(): void {
    if (!this.data.branchId) return;

    this.loading.set(true);
    this.branchService.getBranch(this.data.fiscalConfigId, this.data.branchId).subscribe({
      next: (branch) => {
        this.form.patchValue({
          ...branch,
          name: branch.name ?? branch.code ?? '',
        });
        this.warehouses.set(branch.warehouses ? [...branch.warehouses] : []);
        this.loading.set(false);
        this.cdr.detectChanges();
        setTimeout(() => this.locationMap?.refreshMap(), 100);
      },
      error: (error) => {
        this.loading.set(false);
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: error.error?.message || 'Error al cargar sucursal', type: 'error' },
          duration: 5000,
        });
      },
    });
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
  }

  private createForm(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      prefix: ['', [documentPrefixValidator()]],
      address: ['', [Validators.required, Validators.minLength(5)]],
      city: ['', [Validators.required, Validators.minLength(2)]],
      state: ['', [Validators.required, Validators.minLength(2)]],
      country: ['México', [Validators.required, Validators.minLength(2)]],
      postal_code: ['', [Validators.required, Validators.pattern(/^\d{5}$/)]],
      phone: ['', [Validators.maxLength(50)]],
      latitude: [null as number | null],
      longitude: [null as number | null],
      status: [1],
    });
  }

  openWarehouseModal(warehouse?: BranchWarehouse, index?: number): void {
    const branchRaw = this.form.getRawValue();
    const dialogRef = this.dialog.open(WarehouseDetailModalComponent, {
      width: '760px',
      maxWidth: '96vw',
      data: {
        warehouse: warehouse ? { ...warehouse } : null,
        nested: true,
        branchLocation: {
          street: branchRaw.address,
          city: branchRaw.city,
          state: branchRaw.state,
          postal_code: branchRaw.postal_code,
          country: branchRaw.country,
          latitude: branchRaw.latitude,
          longitude: branchRaw.longitude,
        },
      },
    });

    dialogRef.afterClosed().subscribe((result) => {
      if (!result) return;

      if (index !== undefined) {
        this.warehouses.update((list) => list.map((w, i) => (i === index ? result : w)));
      } else {
        this.warehouses.update((list) => [...list, result]);
      }
      this.cdr.detectChanges();
    });
  }

  removeWarehouse(index: number): void {
    this.warehouses.update((list) => list.filter((_, i) => i !== index));
  }

  getWarehouseStatusClass(status?: string): string {
    return status === 'active' ? 'status-active' : 'status-inactive';
  }

  getWarehouseStatusLabel(status?: string): string {
    return status === 'active' ? 'Activo' : 'Inactivo';
  }

  warehouseLocationIssue(warehouse: BranchWarehouse): string | null {
    return describeWarehouseLocationIssue(warehouse);
  }

  private normalizeCoords(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  private buildWarehousesPayload(): BranchWarehouse[] {
    return this.warehouses().map((warehouse) => ({
      ...(warehouse.id ? { id: warehouse.id } : {}),
      name: String(warehouse.name || '').trim(),
      prefix: normalizeDocumentPrefix(warehouse.prefix),
      street: warehouse.street?.trim() || undefined,
      city: warehouse.city?.trim() || undefined,
      state: warehouse.state?.trim() || undefined,
      zip_code: warehouse.zip_code?.trim() || undefined,
      country: warehouse.country?.trim() || undefined,
      latitude: this.normalizeCoords(warehouse.latitude),
      longitude: this.normalizeCoords(warehouse.longitude),
      status: warehouse.status === 'inactive' ? 'inactive' : 'active',
    }));
  }

  save() {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const warehouseIssue = this.warehouses()
      .map((warehouse) => this.warehouseLocationIssue(warehouse))
      .find((issue): issue is string => !!issue);
    if (warehouseIssue) {
      this.activeTab.set('almacenes');
      this.snackBar.openFromComponent(CustomSnackbarComponent, {
        data: { message: warehouseIssue, type: 'error' },
        duration: 7000,
      });
      return;
    }

    this.saving.set(true);
    const raw = this.form.getRawValue();
    const body = {
      name: String(raw.name).trim(),
      prefix: normalizeDocumentPrefix(raw.prefix),
      address: String(raw.address).trim(),
      city: String(raw.city).trim(),
      state: String(raw.state).trim(),
      country: String(raw.country).trim(),
      postal_code: String(raw.postal_code).trim(),
      phone: raw.phone?.trim() || null,
      latitude: this.normalizeCoords(raw.latitude),
      longitude: this.normalizeCoords(raw.longitude),
      status: raw.status === 0 || raw.status === '0' ? 0 : 1,
      warehouses: this.buildWarehousesPayload(),
    };

    if (this.isNew) {
      this.branchService.createBranch(this.data.fiscalConfigId, body).subscribe({
        next: (branch) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: { message: 'Sucursal creada correctamente', type: 'success' },
            duration: 3000,
          });
          this.saving.set(false);
          this.dialogRef.close(branch);
        },
        error: (error) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: { message: resolveHttpErrorMessage(error, 'Error al crear sucursal'), type: 'error' },
            duration: 5000,
          });
          this.saving.set(false);
        },
      });
    } else {
      this.branchService.updateBranch(this.data.fiscalConfigId, this.data.branchId!, body).subscribe({
        next: (branch) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: { message: 'Sucursal actualizada correctamente', type: 'success' },
            duration: 3000,
          });
          this.saving.set(false);
          this.dialogRef.close(branch);
        },
        error: (error) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: {
              message: resolveHttpErrorMessage(error, 'Error al actualizar sucursal'),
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
}
