import { MatDialog } from '@angular/material/dialog';
import { Observable, map } from 'rxjs';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../rbac-tenant-ui/components/confirm-dialog/confirm-dialog.component';

export type PaymentRowAction = 'reset' | 'cancel' | 'delete';

/**
 * Confirmación (ventana de la app, no `confirm()` del navegador) para las acciones de una
 * cuota: revertir, cancelar y eliminar. Nada se ejecuta sin que el usuario confirme.
 */
export function confirmPaymentAction(
  dialog: MatDialog,
  action: PaymentRowAction,
  label: string,
): Observable<boolean> {
  const texts: Record<PaymentRowAction, ConfirmDialogData> = {
    reset: {
      title: `Revertir ${label}`,
      message: 'La cuota vuelve a pendiente y se borra el cobro registrado (monto, fecha y forma de pago).',
      confirmText: 'Revertir',
      cancelText: 'Volver',
      isDangerous: true,
    },
    cancel: {
      title: `Cancelar ${label}`,
      message: 'La cuota queda cancelada: ya no se cobra ni cuenta en el saldo. Puedes revertirla después.',
      confirmText: 'Cancelar cuota',
      cancelText: 'Volver',
      isDangerous: true,
    },
    delete: {
      title: `Eliminar ${label}`,
      message: 'Se borra la cuota por completo. Esta acción no se puede deshacer.',
      confirmText: 'Eliminar',
      cancelText: 'Volver',
      isDangerous: true,
    },
  };
  return dialog
    .open(ConfirmDialogComponent, { width: '420px', maxWidth: '95vw', autoFocus: false, data: texts[action] })
    .afterClosed()
    .pipe(map((result) => result === true));
}
