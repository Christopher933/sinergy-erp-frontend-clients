import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ShippingService } from '../../services/shipping.service';
import { ToastService } from '../../../../core/services/toast.service';

export interface DriverFormModalData {
  branches: { id: string; label: string }[];
  defaultBranchId: string;
}

const RFC_PATTERN = /^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/;

/**
 * Agregar chofer desde Logística: crea un usuario que solo es chofer (rol "Chofer", Portal del chofer).
 * No permite administrador ni otros perfiles; pide lo que la carta porte necesita (licencia y RFC).
 */
@Component({
  selector: 'app-driver-form-modal',
  standalone: true,
  imports: [ReactiveFormsModule, LucideAngularModule],
  templateUrl: './driver-form-modal.component.html',
  styleUrl: './driver-form-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DriverFormModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ShippingService);
  private readonly toast = inject(ToastService);
  private readonly ref = inject(MatDialogRef<DriverFormModalComponent>);
  readonly data = inject<DriverFormModalData>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly saving = signal(false);
  readonly showPassword = signal(false);

  readonly form = this.fb.nonNullable.group({
    first_name: ['', [Validators.required, Validators.maxLength(80)]],
    last_name: ['', [Validators.maxLength(80)]],
    phone: ['', [Validators.pattern(/^[\d\s()+-]{7,20}$/)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    billing_branch_id: [this.data.defaultBranchId ?? ''],
    driver_license_number: ['', [Validators.required, Validators.maxLength(30)]],
    driver_rfc: ['', [Validators.required, Validators.pattern(RFC_PATTERN)]],
  });

  invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  onRfcInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const clean = input.value.toUpperCase().replace(/[^A-ZÑ&0-9]/g, '').slice(0, 13);
    if (clean !== input.value) input.value = clean;
    this.form.controls.driver_rfc.setValue(clean);
  }

  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.toast.warning('Revisa los campos marcados');
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.api
      .createDriver({
        first_name: v.first_name.trim(),
        last_name: v.last_name.trim() || undefined,
        phone: v.phone.trim() || undefined,
        email: v.email.trim().toLowerCase(),
        password: v.password,
        billing_branch_id: v.billing_branch_id || undefined,
        driver_license_number: v.driver_license_number.trim().toUpperCase(),
        driver_rfc: v.driver_rfc,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.toast.success('Chofer agregado. Ya puede entrar a su portal con su correo y contraseña.');
          this.ref.close(true);
        },
        error: (err) => {
          this.saving.set(false);
          const message = err?.error?.message;
          this.toast.error(Array.isArray(message) ? message[0] : message || 'No se pudo agregar el chofer');
        },
      });
  }

  close(): void {
    this.ref.close(false);
  }
}
