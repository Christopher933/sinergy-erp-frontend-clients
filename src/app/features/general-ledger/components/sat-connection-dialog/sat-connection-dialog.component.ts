import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { Observable } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import type { SatConnection } from '../../models/general-ledger.model';
import { GeneralLedgerService } from '../../services/general-ledger.service';
import type { LedgerContextService } from '../../services/ledger-context.service';
import { formatDay } from '../../utils/ledger-format.util';

/** Conecta la razón social con el SAT usando su e.firma. La llave y la contraseña no vuelven a mostrarse. */
@Component({
  selector: 'app-sat-connection-dialog',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sat-connection-dialog.component.html',
  styleUrl: './sat-connection-dialog.component.scss',
})
export class SatConnectionDialogComponent {
  private readonly api = inject(GeneralLedgerService);
  private readonly toast = inject(ToastService);
  readonly ref = inject(MatDialogRef<SatConnectionDialogComponent, boolean>);
  readonly data = inject<{ context: LedgerContextService; connection: SatConnection | null }>(MAT_DIALOG_DATA);

  readonly X = X;
  readonly formatDay = formatDay;
  readonly connection = this.data.connection;
  readonly company = this.data.context.fiscal();
  /** Ya conectada solo se ven las opciones, hasta que se pida cambiar la e.firma. */
  readonly editing = signal(!this.connection || this.connection.status === 'rejected');
  readonly certificate = signal<File | null>(null);
  readonly privateKey = signal<File | null>(null);
  readonly password = signal('');
  readonly since = signal(this.connection?.since ?? `${new Date().getFullYear()}-01-01`);
  readonly autoDraft = signal(this.connection?.auto_draft ?? false);
  readonly confirming = signal(false);
  readonly busy = signal(false);

  constructor() {
    this.ref.addPanelClass('acc-modal-panel');
  }

  save(): void {
    const fiscalId = this.data.context.fiscalId();
    if (!this.editing()) {
      this.run(this.api.setSatOptions(fiscalId, this.autoDraft()), 'Cambios guardados');
      return;
    }
    const certificate = this.certificate();
    const privateKey = this.privateKey();
    if (!certificate || !privateKey || !this.password()) return;
    this.run(
      this.api.connectSat(fiscalId, {
        certificate,
        private_key: privateKey,
        password: this.password(),
        since: this.since(),
        auto_draft: this.autoDraft(),
      }),
      'Listo. Las facturas van a ir llegando solas',
    );
  }

  disconnect(): void {
    if (!this.confirming()) {
      this.confirming.set(true);
      return;
    }
    this.run(this.api.disconnectSat(this.data.context.fiscalId()), 'La e.firma se borró del sistema');
  }

  private run(request: Observable<unknown>, message: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.toast.success(message);
        this.ref.close(true);
      },
      error: (error) => {
        this.busy.set(false);
        this.data.context.showError(error, 'No se pudo conectar con el SAT');
      },
    });
  }
}
