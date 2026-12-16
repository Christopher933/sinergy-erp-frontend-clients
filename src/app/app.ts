import { Component, OnInit, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, take } from 'rxjs';
import { ToastHostComponent } from './core/components/toast-host/toast-host.component';
import { AppUpdateService } from './core/services/app-update.service';
import { ToastService } from './core/services/toast.service';
import { PosReceiptPrintService } from './features/pos/services/pos-receipt-print.service';
import { PassPrntResult, describePassPrntCode, readPassPrntResult, stripPassPrntParams } from './features/pos/utils/passprnt.util';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastHostComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit {
  protected readonly title = signal('sinergy-erp-frontend-clients');
  private readonly appUpdateService = inject(AppUpdateService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly receiptPrint = inject(PosReceiptPrintService);

  ngOnInit(): void {
    this.appUpdateService.init();
    this.listenPassPrntReturn();
    // Venta directa: si quedó una copia del ticket por imprimir (cada copia se corta aparte),
    // se pide un toque para mandarla, en la pestaña que sea a la que regrese PassPRNT.
    this.receiptPrint.watchPendingPassPrntCopies();
    setTimeout(() => this.receiptPrint.resumePendingPassPrntCopies(), 1200);
  }

  /**
   * Al regresar de Star PassPRNT (Android/iPad) la URL trae `passprnt_code`: se avisa si falló
   * y se quitan los parámetros al terminar la primera navegación (si no, el router los vuelve a poner).
   */
  private listenPassPrntReturn(): void {
    // Se lee antes de que el router o un guard cambien la URL; se quita al terminar la navegación.
    const result = readPassPrntResult();
    if (!result) return;
    this.showPassPrntResult(result);
    if (this.router.navigated) {
      stripPassPrntParams();
      return;
    }
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        take(1),
      )
      .subscribe(() => stripPassPrntParams());
  }

  private showPassPrntResult(result: PassPrntResult): void {
    if (result.code === 0) {
      this.toast.success('Ticket impreso');
      return;
    }
    this.receiptPrint.clearPendingPassPrntCopies();
    this.toast.error(
      `No se imprimió el ticket: ${describePassPrntCode(result.code)} (PassPRNT código ${result.code})`,
      { duration: 0 },
    );
  }
}
