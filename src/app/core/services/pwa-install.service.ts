import { Injectable, computed, signal } from '@angular/core';

/** Evento de Chrome/Edge (Android y escritorio) para mostrar el diálogo nativo de instalación. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    /** Lo guarda main.ts antes de arrancar Angular (el evento puede llegar muy temprano). */
    __pwaInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export type PwaPlatform = 'native' | 'ios' | null;

/**
 * Instalación de la app (PWA).
 * - Android / Chrome / Edge: guarda `beforeinstallprompt` y abre el diálogo nativo con `install()`.
 * - iPhone / iPad: Apple no permite abrir la instalación desde código; se muestran instrucciones.
 * El evento se captura en main.ts desde el arranque: si llega en el login, antes de que
 * exista el aviso, no se pierde.
 */
@Injectable({ providedIn: 'root' })
export class PwaInstallService {
  private readonly prompt = signal<BeforeInstallPromptEvent | null>(window.__pwaInstallPrompt ?? null);
  readonly installed = signal(this.detectStandalone());

  /** 'native' = hay diálogo nativo; 'ios' = solo instrucciones; null = no aplica. */
  readonly platform = computed<PwaPlatform>(() => {
    if (this.installed()) return null;
    if (this.prompt()) return 'native';
    return this.isIosSafari() ? 'ios' : null;
  });

  readonly canInstall = computed(() => this.platform() !== null);

  /** iPhone: el usuario pidió ver las instrucciones desde el menú. */
  readonly showIosHelp = signal(false);

  constructor() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      window.__pwaInstallPrompt = event as BeforeInstallPromptEvent;
      this.prompt.set(event as BeforeInstallPromptEvent);
    });
    window.addEventListener('appinstalled', () => {
      window.__pwaInstallPrompt = null;
      this.prompt.set(null);
      this.installed.set(true);
    });
  }

  /** Abre el diálogo nativo. Devuelve true si el usuario aceptó. */
  async install(): Promise<boolean> {
    const event = this.prompt();
    if (!event) return false;
    // El evento solo se puede usar una vez.
    this.prompt.set(null);
    window.__pwaInstallPrompt = null;
    await event.prompt();
    const choice = await event.userChoice.catch(() => null);
    return choice?.outcome === 'accepted';
  }

  private detectStandalone(): boolean {
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  }

  private isIosSafari(): boolean {
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return ios && safari;
  }
}
