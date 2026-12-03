import { Component, Output, EventEmitter, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { RoleService } from '../../services/role.service';
import { LucideAngularModule, X } from 'lucide-angular';
import { Role } from '../../models';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  selector: 'app-role-create-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LucideAngularModule],
  template: `
    <!-- Capa propia (no MatDialog): mismo formato que los modales estándar -->
    <div class="rcd-backdrop">
      <div class="rcd-panel stm-modal" role="dialog" aria-modal="true" aria-labelledby="rcd-title">
        <div class="stm-modal__head">
          <h2 id="rcd-title" class="stm-modal__title">Crear nuevo rol</h2>
          <button type="button" class="stm-modal__close" aria-label="Cerrar" (click)="cancel()">
            <lucide-icon [img]="XIcon" [size]="18"></lucide-icon>
          </button>
        </div>

        <form [formGroup]="roleForm" (ngSubmit)="createRole()" class="rcd-form" novalidate>
          <div class="stm-modal__body">
            <div class="stm-grid">
              <label class="stm-field stm-field--full">
                <span class="stm-field__label">Nombre del rol *</span>
                <input type="text" class="stm-input" formControlName="name" placeholder="Ej: Gerente de ventas"
                  [class.stm-input--invalid]="roleForm.get('name')?.invalid && roleForm.get('name')?.touched">
                @if (roleForm.get('name')?.invalid && roleForm.get('name')?.touched) {
                  <p class="stm-field__error">El nombre es requerido (2 a 50 caracteres)</p>
                }
              </label>

              <label class="stm-field stm-field--full">
                <span class="stm-field__label">Descripción</span>
                <textarea class="stm-input" formControlName="description" rows="3"
                  placeholder="Descripción del rol (opcional)"></textarea>
              </label>
            </div>
          </div>

          <div class="stm-modal__foot">
            <button type="button" class="stm-btn stm-btn--ghost" (click)="cancel()">Cancelar</button>
            <button type="submit" class="stm-btn stm-btn--primary" [disabled]="roleForm.invalid || saving()">
              @if (saving()) { <span class="stm-spinner" aria-hidden="true"></span> }
              Crear rol
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
  styleUrl: './role-create-dialog.component.scss',
})
export class RoleCreateDialogComponent {
  @Output() roleCreated = new EventEmitter<Role>();
  @Output() cancelled = new EventEmitter<void>();

  readonly XIcon = X;
  roleForm: FormGroup;
  // Estado que lee la plantilla: signal (la app no usa zone.js).
  readonly saving = signal(false);

  constructor(
    private fb: FormBuilder,
    private roleService: RoleService,
    private toast: ToastService
  ) {
    this.roleForm = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      description: ['', [Validators.maxLength(200)]]
    });
  }

  createRole() {
    if (this.roleForm.invalid || this.saving()) return;

    this.saving.set(true);

    const formValue = this.roleForm.value;
    const roleDefinition = {
      name: formValue.name.trim(),
      description: formValue.description?.trim() || '',
      permission_ids: []
    };

    this.roleService.createRole(roleDefinition).subscribe({
      next: (newRole) => {
        this.toast.notify({ message: 'Rol creado correctamente', type: 'success', duration: 3000 });
        
        this.saving.set(false);
        this.roleCreated.emit(newRole);
      },
      error: (error) => {
        console.error('Error creating role:', error);
        this.toast.notify({
          message: error.error?.message || 'Error al crear el rol',
          type: 'error',
          duration: 5000,
        });
        this.saving.set(false);
      }
    });
  }

  cancel() {
    this.cancelled.emit();
  }
}
