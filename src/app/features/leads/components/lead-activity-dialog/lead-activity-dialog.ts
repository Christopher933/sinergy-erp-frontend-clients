import { Component, Inject, signal, ViewEncapsulation } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators, ɵInternalFormsSharedModule } from '@angular/forms';
import { LucideAngularModule, X } from 'lucide-angular';

import { InputComponent } from '../../../../core/components/input/input.component';
import { ActivatedRoute } from '@angular/router';
import { LeadService } from '../../../../core/services/leads.service';
import { InterceptorService } from '../../../../core/services/interceptor.service';

@Component({
  selector: 'app-lead-activity-dialog',
  standalone: true,
  styleUrls: ['./lead-activity-dialog.scss'],
  encapsulation: ViewEncapsulation.None,
  imports: [
    CommonModule,
    LucideAngularModule,
    InputComponent,
    ɵInternalFormsSharedModule,
    ReactiveFormsModule,
],
  templateUrl: 'lead-activity-dialog.html',
})
export class LeadActivityDialog {

  readonly X = X;

  loading = signal(false);
  form: FormGroup;
  update = signal<boolean>(false)

  // Opciones de tipo de actividad
  activityTypes = [
    { label: 'Llamada', value: 'call' },
    { label: 'Correo', value: 'email' },
    { label: 'Reunión', value: 'meeting' },
    { label: 'Nota', value: 'note' },
    { label: 'Tarea', value: 'task' },
    { label: 'Seguimiento', value: 'follow_up' },
  ];

  lead_id:any = signal(null)

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<LeadActivityDialog>,
    @Inject(MAT_DIALOG_DATA) public data: { lead_id: number },
    public route: ActivatedRoute,
    public leads_service:LeadService,
    public interceptor_service:InterceptorService
  ) {
    this.lead_id.set(data.lead_id);
    this.form = this.fb.group({
      type: [null, Validators.required],
      title: ['', Validators.required],
      description: [''],
      notes: [''],
      duration_minutes: ['']
    });
  }

  closeDialog(): void {
    console.log(this.loading())
    if (!this.loading()) {
      this.dialogRef.close(this.update());
    }
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    const payload = {
      lead_id: this.lead_id(),
      ...this.form.value,
    };
    this.leads_service.createActivity(payload).subscribe(res=>{
      this.update.set(true)
      this.loading.set(false)
      this.interceptor_service.openSnackbar({
        type: 'success',
        title: 'Listo',
        message: 'Actividad creada.'
      });
      this.closeDialog()
    },error=>{
      this.interceptor_service.openSnackbar({
        type: 'error',
        title: 'Error',
        message: 'No pudimos guardar. Intenta de nuevo.'
      });
      this.loading.set(false)
    })
  }
}
