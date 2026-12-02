import { ChangeDetectionStrategy, Component, HostListener, OnInit, signal } from '@angular/core';
import { Download, LucideAngularModule, Share, SquarePlus, X } from 'lucide-angular';

type Mode = 'android' | 'ios' | null;

/**
 * Aviso discreto para instalar Pólux como app.
 * - Android / escritorio (Chrome, Edge): botón "Instalar" con el diálogo nativo.
 * - iPhone / iPad (Safari): instrucciones "Compartir → Agregar a inicio" (iOS no tiene diálogo).
 * No aparece si ya está instalada o si el usuario lo cerró (se recuerda 30 días).
 */
@Component({
  selector: 'app-install-app-hint',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode(); as m) {
      <div class="iah" role="dialog" aria-label="Instalar Pólux">
        <img class="iah__icon" src="icons/icon-192.png" alt="" width="36" height="36">
        <div class="iah__text">
          <strong>Instala Pólux</strong>
          @if (m === 'ios') {
            <span>
              Toca <lucide-icon [img]="Share" [size]="13"></lucide-icon> Compartir y luego
              <lucide-icon [img]="SquarePlus" [size]="13"></lucide-icon> «Agregar a inicio».
            </span>
          } @else {
            <span>Ábrela desde tu pantalla de inicio, a pantalla completa.</span>
          }
        </div>
        @if (m === 'android') {
          <button type="button" class="iah__install" (click)="install()">
            <lucide-icon [img]="Download" [size]="14"></lucide-icon>
            Instalar
          </button>
        }
        <button type="button" class="iah__close" aria-label="Cerrar" (click)="dismiss()">
          <lucide-icon [img]="X" [size]="15"></lucide-icon>
        </button>
      </div>
    }
  `,
  styles: [`
    :host { display: contents; }
    .iah {
      position: fixed;
      left: 50%;
      bottom: calc(12px + env(safe-area-inset-bottom, 0px));
      z-index: 1300;
      display: flex;
      align-items: center;
      gap: 0.6rem;
      width: min(440px, calc(100vw - 24px));
      padding: 0.6rem 0.6rem 0.6rem 0.7rem;
      transform: translateX(-50%);
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      background: #fff;
      box-shadow: 0 14px 36px -12px rgba(15, 23, 42, 0.3);
      font-family: inherit;
    }
    .iah__icon { flex-shrink: 0; border-radius: 9px; }
    .iah__text { display: flex; flex: 1 1 auto; flex-direction: column; gap: 0.1rem; min-width: 0; }
    .iah__text strong { font-size: 0.85rem; color: #0f172a; }
    .iah__text span { font-size: 0.75rem; line-height: 1.35; color: #64748b; }
    .iah__text lucide-icon { display: inline-flex; vertical-align: -2px; color: #2563eb; }
    .iah__install {
      display: inline-flex; align-items: center; gap: 0.3rem; flex-shrink: 0;
      height: 34px; padding: 0 0.8rem; border: 0; border-radius: 9px;
      background: #2563eb; color: #fff; font-size: 0.8rem; font-weight: 650; cursor: pointer;
    }
    .iah__close {
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
      width: 30px; height: 30px; border: 0; border-radius: 8px;
      background: transparent; color: #94a3b8; cursor: pointer;
    }
    .iah__close:hover { background: #f1f5f9; color: #0f172a; }
  `],
})
export class InstallAppHintComponent implements OnInit {
  private static readonly DISMISS_KEY = 'pollux.installHint.dismissedAt';
  private static readonly DISMISS_DAYS = 30;

  readonly Download = Download;
  readonly Share = Share;
  readonly SquarePlus = SquarePlus;
  readonly X = X;

  readonly mode = signal<Mode>(null);
  private deferredPrompt: any = null;

  ngOnInit(): void {
    if (this.isStandalone() || this.recentlyDismissed()) return;
    if (this.isIosSafari()) {
      // Pequeña espera: que no tape la pantalla mientras carga.
      setTimeout(() => this.mode.set('ios'), 4000);
    }
  }

  /** Chrome/Edge avisan cuando la app se puede instalar. */
  @HostListener('window:beforeinstallprompt', ['$event'])
  onBeforeInstallPrompt(event: Event): void {
    event.preventDefault();
    if (this.isStandalone() || this.recentlyDismissed()) return;
    this.deferredPrompt = event;
    this.mode.set('android');
  }

  @HostListener('window:appinstalled')
  onInstalled(): void {
    this.deferredPrompt = null;
    this.mode.set(null);
  }

  async install(): Promise<void> {
    const prompt = this.deferredPrompt;
    if (!prompt) return;
    this.deferredPrompt = null;
    prompt.prompt();
    const choice = await prompt.userChoice.catch(() => null);
    if (choice?.outcome !== 'accepted') this.remember();
    this.mode.set(null);
  }

  dismiss(): void {
    this.remember();
    this.mode.set(null);
  }

  private isStandalone(): boolean {
    return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  }

  private isIosSafari(): boolean {
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return ios && safari;
  }

  private recentlyDismissed(): boolean {
    try {
      const at = Number(localStorage.getItem(InstallAppHintComponent.DISMISS_KEY));
      return !!at && Date.now() - at < InstallAppHintComponent.DISMISS_DAYS * 86_400_000;
    } catch {
      return false;
    }
  }

  private remember(): void {
    try {
      localStorage.setItem(InstallAppHintComponent.DISMISS_KEY, String(Date.now()));
    } catch {
      // Sin almacenamiento: solo dura esta sesión.
    }
  }
}
