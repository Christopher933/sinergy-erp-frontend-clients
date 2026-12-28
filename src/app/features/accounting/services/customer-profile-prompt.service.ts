import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { AlertDialogComponent, AlertDialogData } from '../../../core/components/alert-dialog/alert-dialog.component';

/** Clic en el nombre del cliente: pregunta antes de salir de cobranza hacia su perfil. */
@Injectable({ providedIn: 'root' })
export class CustomerProfilePromptService {
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  ask(customerId: number, name: string): void {
    const data: AlertDialogData = {
      type: 'question',
      title: '¿Ir al perfil del cliente?',
      message: `Sales de Cobranza y se abre el perfil de ${name}.`,
      text_accept: 'Ir al perfil',
      text_cancel: 'Quedarme aquí',
    };
    this.dialog
      .open<AlertDialogComponent, AlertDialogData, boolean>(AlertDialogComponent, { width: '420px', data })
      .afterClosed()
      .subscribe((accepted) => {
        if (accepted) void this.router.navigate(['/customers/detail', customerId]);
      });
  }
}
