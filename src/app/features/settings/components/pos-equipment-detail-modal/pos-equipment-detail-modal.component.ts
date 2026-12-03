import { Component, Inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
} from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { PosEquipmentService } from '../../services/pos-equipment.service';
import { BranchService } from '../../services/branch.service';
import {
  PosConfiguration,
  CreatePosConfigurationDto,
} from '../../models/pos-equipment.model';
import { Branch } from '../../models/branch.model';
import { LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  selector: 'app-pos-equipment-detail-modal',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LucideAngularModule,
  ],
  templateUrl: './pos-equipment-detail-modal.component.html',
  styleUrl: './pos-equipment-detail-modal.component.scss',
})
export class PosEquipmentDetailModalComponent implements OnInit {
  readonly XIcon = X;
  form: FormGroup;
  // Estado que lee la plantilla: signals (la app no usa zone.js).
  readonly isLoading = signal(false);
  readonly isEditMode = signal(false);
  branches = signal<Branch[]>([]);

  statusOptions = [
    { id: 1, name: 'Activo' },
    { id: 0, name: 'Inactivo' },
  ];
  typeOptions = [
    { id: 'VENTAS', name: 'VENTAS' },
    { id: 'COBRANZA', name: 'COBRANZA' },
  ];

  constructor(
    private fb: FormBuilder,
    private posEquipmentService: PosEquipmentService,
    private branchService: BranchService,
    private toast: ToastService,
    public dialogRef: MatDialogRef<PosEquipmentDetailModalComponent>,
    @Inject(MAT_DIALOG_DATA)
    public data: { configuration: PosConfiguration | null }
  ) {
    this.dialogRef.addPanelClass('stm-modal-panel');
    this.form = this.fb.group({
      code: ['', [Validators.required, Validators.minLength(2)]],
      type: ['VENTAS', Validators.required],
      sucursal: ['', Validators.required],
      modelo: ['', [Validators.required, Validators.minLength(1)]],
      status: [1, Validators.required],
    });

  }

  ngOnInit(): void {
    this.isEditMode.set(!!this.data.configuration);
    this.loadBranches();
  }

  loadBranches(): void {
    this.branchService.getAllBranches().subscribe({
      next: (branches) => {
        this.branches.set(branches);
        if (this.data.configuration) {
          this.populateForm(this.data.configuration);
        }
      },
      error: () => {
        if (this.data.configuration) {
          this.populateForm(this.data.configuration);
        }
        this.toast.notify({ message: 'Error al cargar sucursales', type: 'error', duration: 3000 });
      },
    });
  }

  populateForm(configuration: PosConfiguration): void {
    const selectedBranchId =
      configuration.branch?.id ?? configuration.sucursal;

    this.form.patchValue({
      code: configuration.code,
      type: (configuration.type || 'VENTAS').toUpperCase(),
      sucursal: selectedBranchId,
      modelo: configuration.modelo,
      status: configuration.status,
    });
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.toast.notify({
        message: 'Por favor completa todos los campos requeridos',
        type: 'error',
        duration: 3000,
      });
      return;
    }

    this.isLoading.set(true);
    const v = this.form.value;
    const dto: CreatePosConfigurationDto = {
      code: v.code,
      type: String(v.type || '').toUpperCase() as 'VENTAS' | 'COBRANZA',
      sucursal: v.sucursal,
      modelo: v.modelo,
      status: Number(v.status),
    };

    if (this.isEditMode()) {
      this.posEquipmentService
        .updatePosConfiguration(this.data.configuration!.id, dto)
        .subscribe({
          next: (configuration) => {
            this.isLoading.set(false);
            this.toast.notify({
              message: 'Equipo actualizado correctamente',
              type: 'success',
              duration: 3000,
            });
            this.dialogRef.close(configuration);
          },
          error: (error) => {
            this.isLoading.set(false);
            this.toast.notify({
              message: error.error?.message || 'Error al actualizar equipo',
              type: 'error',
              duration: 5000,
            });
          },
        });
    } else {
      this.posEquipmentService.createPosConfiguration(dto).subscribe({
        next: (configuration) => {
          this.isLoading.set(false);
          this.toast.notify({
            message: 'Equipo creado correctamente',
            type: 'success',
            duration: 3000,
          });
          this.dialogRef.close(configuration);
        },
        error: (error) => {
          this.isLoading.set(false);
          this.toast.notify({
            message: error.error?.message || 'Error al crear equipo',
            type: 'error',
            duration: 5000,
          });
        },
      });
    }
  }

  onCancel(): void {
    this.dialogRef.close();
  }
}
