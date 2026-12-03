import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { NavigationEnd, Router } from '@angular/router';
import { filter, interval } from 'rxjs';
import { environment } from '../../../environments/environment';
import { APP_BUILD_ID } from '../constants/app-version.generated';
import {
  AppUpdateDialogComponent,
  AppUpdateChange,
  AppUpdateDialogData
} from '../components/app-update-dialog/app-update-dialog.component';

interface AppVersionFile {
  version?: string;
  buildId?: string;
  builtAt?: string;
  channel?: string;
  changes?: AppUpdateDialogData['changes'];
}

@Injectable({
  providedIn: 'root'
})
export class AppUpdateService {
  private static readonly dismissedBuildKey = 'pollux.update.dismissedBuildId';

  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private dialogOpen = false;
  private reloading = false;
  private checkInFlight: Promise<void> | null = null;

  init(): void {
    if (!environment.production || !APP_BUILD_ID || APP_BUILD_ID.endsWith('-dev')) {
      return;
    }

    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => {
      void this.checkForUpdate();
    });

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void this.checkForUpdate();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    });

    interval(3 * 60 * 1000).pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => {
      void this.checkForUpdate();
    });

    setTimeout(() => {
      void this.checkForUpdate();
    }, 5000);
  }

  private checkForUpdate(): Promise<void> {
    if (this.dialogOpen || this.reloading) {
      return Promise.resolve();
    }
    if (!this.checkInFlight) {
      this.checkInFlight = this.detectUpdate().finally(() => {
        this.checkInFlight = null;
      });
    }
    return this.checkInFlight;
  }

  private async detectUpdate(): Promise<void> {
    try {
      const versionUrl = new URL('app-version.json', document.baseURI);
      versionUrl.searchParams.set('v', String(Date.now()));

      const response = await fetch(versionUrl.toString(), { cache: 'no-store' });
      if (!response.ok) {
        return;
      }

      const serverVersion = await response.json() as AppVersionFile;
      if (!serverVersion.buildId || serverVersion.buildId === APP_BUILD_ID) {
        return;
      }
      if (this.isDismissed(serverVersion.buildId) || this.dialogOpen || this.reloading) {
        return;
      }

      this.promptUpdate({
        version: serverVersion.version,
        buildId: serverVersion.buildId,
        changes: this.notesFromVersionFile(serverVersion),
      });
    } catch {
      // Ignora fallos de red al consultar la versión.
    }
  }

  /** Notas publicadas con esa compilación. No consulta el historial. */
  private notesFromVersionFile(serverVersion: AppVersionFile): AppUpdateChange[] {
    if (!Array.isArray(serverVersion.changes)) {
      return [];
    }
    return serverVersion.changes
      .map((change) => ({
        scope: change?.scope === 'backend' ? 'backend' as const : 'frontend' as const,
        message: String(change?.message ?? '').replace(/\s+/g, ' ').trim(),
        // Módulo de cada cambio ("Contratos", "POS Ventas"…) para la etiqueta del aviso.
        module: change?.module ? String(change.module) : undefined,
        moduleLabel: change?.moduleLabel ? String(change.moduleLabel) : undefined,
      }))
      .filter((change) => change.message);
  }

  private promptUpdate(versionInfo: AppUpdateDialogData): void {
    if (this.dialogOpen) {
      return;
    }

    this.dialogOpen = true;

    const dialogRef = this.dialog.open(AppUpdateDialogComponent, {
      data: versionInfo,
      disableClose: true,
      autoFocus: false,
      restoreFocus: false,
      panelClass: 'px-upd-panel',
      backdropClass: 'px-upd-backdrop',
      width: '760px',
      maxWidth: '94vw',
      enterAnimationDuration: 1,
      exitAnimationDuration: 120
    });

    dialogRef.afterClosed().subscribe((reload) => {
      this.dialogOpen = false;
      if (reload) {
        this.reloading = true;
        void this.reloadForUpdate();
        return;
      }
      if (versionInfo.buildId) {
        this.rememberDismissal(versionInfo.buildId);
      }
    });
  }

  /**
   * Firefox repite `visibilitychange` al cerrar el diálogo y al recuperar la
   * ventana. Sin esto, «Más tarde» volvía a abrir el aviso enseguida.
   */
  private isDismissed(buildId: string): boolean {
    try {
      return sessionStorage.getItem(AppUpdateService.dismissedBuildKey) === buildId;
    } catch {
      return false;
    }
  }

  private rememberDismissal(buildId: string): void {
    try {
      sessionStorage.setItem(AppUpdateService.dismissedBuildKey, buildId);
    } catch {
      // Modo privado: el aviso puede volver en esta sesión.
    }
  }

  /**
   * Firefox puede seguir sirviendo el HTML anterior en una recarga normal.
   * Se limpia la caché y se entra por una URL nueva.
   */
  private async reloadForUpdate(): Promise<void> {
    const url = new URL(window.location.href);
    url.searchParams.set('v', String(Date.now()));

    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
      if (navigator.serviceWorker?.getRegistrations) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((registration) => registration.unregister()));
      }
      await fetch(url.toString(), { cache: 'reload', credentials: 'same-origin' });
    } catch {
      // La navegación siguiente igual usa otra clave de caché.
    }

    window.location.replace(url.toString());
  }
}
