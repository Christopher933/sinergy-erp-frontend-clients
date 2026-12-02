import { CommonModule } from '@angular/common';
import { Component, DestroyRef, Inject, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Eye, EyeOff, LucideAngularModule, X } from 'lucide-angular';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { MailerConfiguration, CreateMailerConfigurationDto, UpdateMailerConfigurationDto } from '../../models/mailer-configuration.model';
import { MailerConfigurationService } from '../../services/mailer-configuration.service';

@Component({
  selector: 'app-mailer-configuration-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LucideAngularModule],
  templateUrl: './mailer-configuration-modal.component.html',
  styleUrls: ['./mailer-configuration-modal.component.scss']
})
export class MailerConfigurationModalComponent implements OnInit {
  readonly X = X;
  readonly Eye = Eye;
  readonly EyeOff = EyeOff;

  form: FormGroup;
  // Estado que lee la plantilla (la app no usa zone.js): siempre signals.
  readonly loading = signal(false);
  readonly isEdit = signal(false);
  readonly formValid = signal(false);
  /** Muestra u oculta el API key mientras se escribe. */
  readonly showApiKey = signal(false);

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private fb: FormBuilder,
    private mailerConfigurationService: MailerConfigurationService,
    private interceptorService: InterceptorService,
    public dialogRef: MatDialogRef<MailerConfigurationModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { configuration?: MailerConfiguration }
  ) {
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(3)]],
      apiKey: ['', [Validators.required]],
      fromEmail: ['', [Validators.required, Validators.email]],
      fromName: [''],
      replyTo: ['', [Validators.email]],
      isActive: [true]
    });
    this.dialogRef.addPanelClass('stm-modal-panel');
  }

  ngOnInit() {
    if (this.data?.configuration) {
      const vendorConfig = this.getVendorConfig(this.data.configuration);
      this.isEdit.set(true);
      this.form.get('apiKey')?.clearValidators();
      this.form.get('apiKey')?.updateValueAndValidity();
      this.form.patchValue({
        name: this.data.configuration.name,
        apiKey: '',
        fromEmail: vendorConfig.fromEmail ?? '',
        fromName: vendorConfig.fromName ?? '',
        replyTo: vendorConfig.replyTo ?? '',
        isActive: this.isConfigurationActive(this.data.configuration)
      });
    }

    this.formValid.set(this.form.valid);
    this.form.statusChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.formValid.set(this.form.valid));
  }

  toggleApiKey() {
    this.showApiKey.update(value => !value);
  }

  /** Error visible de un control (tocado e inválido). */
  hasError(name: string): boolean {
    const control = this.form.get(name);
    return Boolean(control?.invalid && control?.touched);
  }

  submit() {
    if (this.form.invalid) {
      this.interceptorService.openSnackbar({
        type: 'error',
        title: 'Error',
        message: 'Completa los campos requeridos'
      });
      return;
    }

    this.loading.set(true);
    const formValue = this.form.value;
    const request$ = this.isEdit() && this.data?.configuration
      ? this.mailerConfigurationService.updateMailerConfiguration(this.data.configuration.id, this.buildUpdatePayload())
      : this.mailerConfigurationService.createMailerConfiguration(this.buildCreatePayload(formValue));

    request$.subscribe({
      next: (result) => {
        if (formValue.isActive) {
          this.activateAndClose(result);
          return;
        }

        this.finishSuccessfully(result);
      },
      error: (err) => {
        this.loading.set(false);
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: err.error?.message || 'Error al guardar configuración'
        });
      }
    });
  }

  close() {
    this.dialogRef.close();
  }

  private buildCreatePayload(formValue: any): CreateMailerConfigurationDto {
    return {
      name: formValue.name,
      vendor: 'resend',
      vendorConfig: this.buildVendorConfig(formValue, true),
      apiKey: formValue.apiKey,
      isActive: formValue.isActive
    };
  }

  private buildUpdatePayload(): UpdateMailerConfigurationDto {
    const formValue = this.form.value;
    const payload: UpdateMailerConfigurationDto = {
      name: formValue.name,
      vendorConfig: this.buildVendorConfig(formValue, Boolean(formValue.apiKey?.trim())),
      isActive: formValue.isActive
    };

    if (formValue.apiKey?.trim()) {
      payload.apiKey = formValue.apiKey.trim();
    }

    return payload;
  }

  private buildVendorConfig(formValue: any, includeApiKey: boolean) {
    return {
      ...(includeApiKey && { apiKey: formValue.apiKey.trim() }),
      fromEmail: formValue.fromEmail.trim(),
      ...(formValue.fromName?.trim() && { fromName: formValue.fromName.trim() }),
      ...(formValue.replyTo?.trim() && { replyTo: formValue.replyTo.trim() })
    };
  }

  private activateAndClose(configuration: MailerConfiguration) {
    const configurationId = configuration?.id ?? this.data?.configuration?.id;

    if (!configurationId) {
      this.finishSuccessfully(configuration);
      return;
    }

    this.mailerConfigurationService.activateMailerConfiguration(configurationId).subscribe({
      next: (activatedConfiguration) => {
        this.finishSuccessfully(activatedConfiguration);
      },
      error: (err) => {
        this.loading.set(false);
        this.interceptorService.openSnackbar({
          type: 'error',
          title: 'Error',
          message: err.error?.message || 'La configuración se guardó, pero no se pudo activar'
        });
      }
    });
  }

  private finishSuccessfully(configuration: MailerConfiguration) {
    this.loading.set(false);
    this.interceptorService.openSnackbar({
      type: 'success',
      title: 'Éxito',
      message: this.isEdit() ? 'Configuración actualizada correctamente' : 'Configuración creada correctamente'
    });
    this.dialogRef.close(configuration);
  }

  private isConfigurationActive(configuration: MailerConfiguration): boolean {
    return Boolean(configuration.is_active ?? configuration.isActive);
  }

  private getVendorConfig(configuration: MailerConfiguration) {
    return configuration.vendorConfig ?? configuration.vendor_config ?? {};
  }
}
