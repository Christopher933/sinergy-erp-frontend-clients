import { ChangeDetectionStrategy, Component, OnDestroy, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, ScanLine, Sparkles, X } from 'lucide-angular';
import { ShippingService } from '../../services/shipping.service';
import { ToastService } from '../../../../core/services/toast.service';
import { AiService, DriverLicenseReading } from '../../../../core/services/ai.service';
import { downscaleImage } from '../../../../core/utils/image-downscale.util';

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
  imports: [ReactiveFormsModule, LucideAngularModule, DatePipe],
  templateUrl: './driver-form-modal.component.html',
  styleUrl: './driver-form-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DriverFormModalComponent implements OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ShippingService);
  private readonly toast = inject(ToastService);
  private readonly ai = inject(AiService);
  private readonly ref = inject(MatDialogRef<DriverFormModalComponent>);
  readonly data = inject<DriverFormModalData>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly ScanLine = ScanLine;
  readonly Sparkles = Sparkles;
  /** Licencia leída con la IA de la organización (Configuración › Inteligencia artificial). */
  readonly reading = signal(false);
  readonly license = signal<DriverLicenseReading | null>(null);
  readonly licensePreview = signal<string | null>(null);
  readonly rfcNeedsHomoclave = signal(false);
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

  ngOnDestroy(): void {
    this.clearPreview();
  }

  /** Sube la foto de la licencia, la IA la lee y llena los campos que encontró. */
  async onLicensePhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.reading()) return;
    if (!file.type.startsWith('image/')) {
      this.toast.warning('Sube una foto (JPG o PNG) de la licencia');
      return;
    }
    this.clearPreview();
    this.licensePreview.set(URL.createObjectURL(file));
    this.license.set(null);
    this.reading.set(true);
    try {
      const image = await downscaleImage(file);
      this.ai.readDriverLicense(image).subscribe({
        next: (result) => {
          this.reading.set(false);
          this.applyLicense(result);
        },
        error: (err) => {
          this.reading.set(false);
          const message = err?.error?.message;
          this.toast.error(Array.isArray(message) ? message[0] : message || 'No se pudo leer la licencia');
        },
      });
    } catch {
      this.reading.set(false);
      this.toast.error('No se pudo abrir la foto');
    }
  }

  private applyLicense(result: DriverLicenseReading): void {
    this.license.set(result);
    if (!result.is_license) {
      this.toast.warning('La foto no parece una licencia de conducir. Revisa los datos.');
    }
    const controls = this.form.controls;
    const filled: string[] = [];
    if (result.first_name) {
      controls.first_name.setValue(result.first_name);
      filled.push('nombre');
    }
    if (result.last_name) {
      controls.last_name.setValue(result.last_name);
      filled.push('apellidos');
    }
    if (result.license_number) {
      controls.driver_license_number.setValue(result.license_number);
      filled.push('licencia');
    }
    this.rfcNeedsHomoclave.set(false);
    if (result.rfc) {
      controls.driver_rfc.setValue(result.rfc);
      filled.push('RFC');
    } else if (result.rfc_prefix && !controls.driver_rfc.value) {
      // El CURP da las primeras 10 letras del RFC; falta la homoclave.
      controls.driver_rfc.setValue(result.rfc_prefix);
      this.rfcNeedsHomoclave.set(true);
    }
    if (filled.length) {
      this.toast.success(`Se llenó: ${filled.join(', ')}. Revisa que esté bien.`);
    } else if (result.is_license) {
      this.toast.warning('No se pudieron leer los datos. Toma otra foto con más luz o llénalos a mano.');
    }
  }

  private clearPreview(): void {
    const url = this.licensePreview();
    if (url) URL.revokeObjectURL(url);
    this.licensePreview.set(null);
  }

  invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  onRfcInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const clean = input.value.toUpperCase().replace(/[^A-ZÑ&0-9]/g, '').slice(0, 13);
    if (clean !== input.value) input.value = clean;
    this.form.controls.driver_rfc.setValue(clean);
    if (clean.length === 13) this.rfcNeedsHomoclave.set(false);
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
