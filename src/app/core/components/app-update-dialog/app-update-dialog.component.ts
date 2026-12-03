import { Component, Inject, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, ArrowRight, CircleArrowUp, Sparkles } from 'lucide-angular';
import { AuthService } from '../../services/auth.service';
import { SETTINGS_PERMISSIONS } from '../../../features/settings/config/permissions.config';

export interface AppUpdateChange {
  scope?: 'frontend' | 'backend' | string;
  message?: string;
  module?: string;
  moduleLabel?: string;
}

export interface AppUpdateDialogData {
  version?: string;
  buildId?: string;
  changes?: AppUpdateChange[];
}

interface UpdateGroup {
  key: string;
  label: string;
  tone: string;
  items: string[];
}

/** Tonos de los módulos (punto y etiqueta); se asignan por orden de aparición. */
const GROUP_TONES = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#ef4444'];

@Component({
  selector: 'app-update-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, LucideAngularModule],
  template: `
    <div class="px-upd" (animationend)="settleAnimation($event)">
      <!-- Lado izquierdo: identidad, resumen y módulos (filtro) -->
      <aside class="px-upd__side">
        <div class="px-upd__glow" aria-hidden="true"></div>

        <div class="px-upd__brand">
          <span class="px-upd__icon" aria-hidden="true">
            <lucide-icon [img]="Sparkles" [size]="20" [strokeWidth]="2.1"></lucide-icon>
          </span>
          <div class="px-upd__brand-text">
            <span class="px-upd__meta">
              Pólux
              @if (data.version) {
                <span class="px-upd__ver">v{{ data.version }}</span>
              }
            </span>
            <h2 class="px-upd__title">Hay una nueva actualización</h2>
          </div>
        </div>

        @if (total()) {
          <p class="px-upd__summary">
            <strong>{{ total() }}</strong> {{ total() === 1 ? 'cambio' : 'cambios' }}
            @if (groups().length > 1) {
              en <strong>{{ groups().length }}</strong> módulos
            }
          </p>

          @if (groups().length > 1) {
            <nav class="px-upd__nav" aria-label="Módulos con cambios">
              <button type="button" class="px-upd__nav-item" [class.is-on]="!filter()" (click)="filter.set(null)">
                <span class="px-upd__nav-dot px-upd__nav-dot--all" aria-hidden="true"></span>
                <span class="px-upd__nav-label">Todos</span>
                <span class="px-upd__nav-count">{{ total() }}</span>
              </button>
              @for (group of groups(); track group.key) {
                <button
                  type="button"
                  class="px-upd__nav-item"
                  [class.is-on]="filter() === group.key"
                  (click)="filter.set(filter() === group.key ? null : group.key)">
                  <span class="px-upd__nav-dot" [style.background]="group.tone" aria-hidden="true"></span>
                  <span class="px-upd__nav-label">{{ group.label }}</span>
                  <span class="px-upd__nav-count">{{ group.items.length }}</span>
                </button>
              }
            </nav>
          }
        }

        <div class="px-upd__side-foot">
          <p class="px-upd__hint">Al actualizar se recarga la página. Guarda lo que estés capturando.</p>
          @if (canOpenHistory) {
            <button type="button" class="px-upd__history" (click)="openHistory()">
              Ver todas las versiones
              <lucide-icon [img]="ArrowRight" [size]="14" [strokeWidth]="2.2"></lucide-icon>
            </button>
          }
        </div>
      </aside>

      <!-- Panel de detalle: cambios agrupados por módulo -->
      <section class="px-upd__main">
        <header class="px-upd__main-head">
          <h3>Qué cambió</h3>
          @if (filter()) {
            <button type="button" class="px-upd__clear" (click)="filter.set(null)">Ver todos</button>
          }
        </header>

        <div class="px-upd__list">
          @for (group of visibleGroups(); track group.key) {
            <div class="px-upd__group">
              @if (groups().length > 1 || group.label !== 'General') {
                <p class="px-upd__group-title">
                  <span class="px-upd__nav-dot" [style.background]="group.tone" aria-hidden="true"></span>
                  {{ group.label }}
                </p>
              }
              <ul>
                @for (item of group.items; track $index) {
                  <li [style.--tone]="group.tone">{{ item }}</li>
                }
              </ul>
            </div>
          } @empty {
            <div class="px-upd__empty">
              <strong>Mejoras de estabilidad y rendimiento</strong>
              <span>Esta versión trae ajustes internos para que Pólux funcione mejor.</span>
            </div>
          }
        </div>

        <footer class="px-upd__footer">
          <button type="button" class="px-upd__btn px-upd__btn--ghost" (click)="close(false)">Más tarde</button>
          <button type="button" class="px-upd__btn px-upd__btn--go" (click)="close(true)">
            <lucide-icon [img]="CircleArrowUp" [size]="16" [strokeWidth]="2.3"></lucide-icon>
            Actualizar ahora
          </button>
        </footer>
      </section>
    </div>
  `,
  styles: [`
    :host { display: block; }

    .px-upd {
      display: grid;
      grid-template-columns: 17rem minmax(0, 1fr);
      height: min(34rem, 86vh);
      background: #fff;
      animation: px-upd-in 0.36s cubic-bezier(0.16, 1, 0.3, 1) both;
    }

    /* ---------- Lado izquierdo ---------- */
    .px-upd__side {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 1rem;
      min-height: 0;
      padding: 1.35rem 1rem 1rem 1.25rem;
      overflow: hidden;
      color: #e0e7ff;
      background: linear-gradient(165deg, #312e81 0%, #4338ca 55%, #5b21b6 100%);
    }

    .px-upd__glow {
      position: absolute;
      inset: -30% -40% auto auto;
      width: 16rem;
      height: 16rem;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(167, 139, 250, 0.45), transparent 65%);
      pointer-events: none;
    }

    .px-upd__brand {
      position: relative;
      display: flex;
      align-items: center;
      gap: 0.7rem;
    }

    .px-upd__icon {
      flex: none;
      display: grid;
      place-items: center;
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 0.8rem;
      color: #fff;
      background: rgba(255, 255, 255, 0.14);
      border: 1px solid rgba(255, 255, 255, 0.22);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2);
    }

    .px-upd__brand-text { min-width: 0; }

    .px-upd__meta {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.6875rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #c7d2fe;
    }

    .px-upd__ver {
      padding: 0.05rem 0.4rem;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      font-size: 0.625rem;
      letter-spacing: 0.02em;
      text-transform: none;
      color: #fff;
      font-variant-numeric: tabular-nums;
    }

    .px-upd__title {
      margin: 0.15rem 0 0;
      font-size: 1rem;
      font-weight: 600;
      line-height: 1.25;
      letter-spacing: -0.02em;
      color: #fff;
    }

    .px-upd__summary {
      position: relative;
      margin: 0;
      font-size: 0.8125rem;
      color: #c7d2fe;
    }

    .px-upd__summary strong { color: #fff; font-weight: 600; }

    .px-upd__nav {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-height: 0;
      margin: 0 -0.35rem;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.25) transparent;
    }

    .px-upd__nav-item {
      display: flex;
      align-items: center;
      gap: 0.55rem;
      width: 100%;
      min-height: 2rem;
      padding: 0.3rem 0.5rem;
      border: 0;
      border-radius: 0.55rem;
      background: transparent;
      color: #e0e7ff;
      font: inherit;
      font-size: 0.8125rem;
      text-align: left;
      cursor: pointer;
      transition: background 0.15s ease;
    }

    .px-upd__nav-item:hover { background: rgba(255, 255, 255, 0.08); }
    .px-upd__nav-item.is-on { background: rgba(255, 255, 255, 0.16); color: #fff; font-weight: 600; }
    .px-upd__nav-item:focus-visible { outline: 2px solid #c7d2fe; outline-offset: -2px; }

    .px-upd__nav-dot {
      flex: none;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
    }

    .px-upd__nav-dot--all { background: linear-gradient(135deg, #a5b4fc, #f0abfc); }

    .px-upd__nav-label {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .px-upd__nav-count {
      min-width: 1.25rem;
      padding: 0 0.35rem;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      font-size: 0.6875rem;
      font-weight: 600;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }

    .px-upd__side-foot {
      position: relative;
      margin-top: auto;
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }

    .px-upd__hint {
      margin: 0;
      font-size: 0.75rem;
      line-height: 1.45;
      color: #a5b4fc;
    }

    .px-upd__history {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      align-self: flex-start;
      padding: 0;
      border: 0;
      background: none;
      color: #fff;
      font: inherit;
      font-size: 0.8125rem;
      font-weight: 600;
      cursor: pointer;
    }

    .px-upd__history:hover { text-decoration: underline; text-underline-offset: 3px; }
    .px-upd__history:focus-visible { outline: 2px solid #c7d2fe; outline-offset: 2px; border-radius: 4px; }

    /* ---------- Panel de detalle ---------- */
    .px-upd__main {
      display: flex;
      flex-direction: column;
      min-height: 0;
      min-width: 0;
    }

    .px-upd__main-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      min-height: 3.25rem;
      padding: 0 1.35rem;
      border-bottom: 1px solid #eef0f4;
    }

    .px-upd__main-head h3 {
      margin: 0;
      font-size: 0.875rem;
      font-weight: 600;
      color: #0f172a;
    }

    .px-upd__clear {
      padding: 0.2rem 0.55rem;
      border: 1px solid #e2e8f0;
      border-radius: 999px;
      background: #fff;
      color: #4338ca;
      font: inherit;
      font-size: 0.75rem;
      font-weight: 600;
      cursor: pointer;
    }

    .px-upd__list {
      flex: 1;
      min-height: 0;
      padding: 0.9rem 1.35rem 1rem;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .px-upd__group + .px-upd__group { margin-top: 1rem; }

    .px-upd__group-title {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      margin: 0 0 0.45rem;
      font-size: 0.6875rem;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #64748b;
    }

    .px-upd__group ul {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .px-upd__group li {
      padding: 0.55rem 0.75rem;
      border: 1px solid #eef0f4;
      border-left: 3px solid var(--tone, #6366f1);
      border-radius: 0.55rem;
      background: #fafbfd;
      font-size: 0.8125rem;
      line-height: 1.45;
      color: #334155;
    }

    .px-upd__empty {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
      padding: 1rem;
      border: 1px dashed #e2e8f0;
      border-radius: 0.75rem;
      font-size: 0.8125rem;
      color: #64748b;
    }

    .px-upd__empty strong { color: #0f172a; font-weight: 600; }

    .px-upd__footer {
      display: flex;
      justify-content: flex-end;
      gap: 0.6rem;
      padding: 0.85rem 1.35rem;
      border-top: 1px solid #eef0f4;
      background: #fff;
    }

    .px-upd__btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.4rem;
      height: 2.25rem;
      padding: 0 1rem;
      border-radius: 0.6rem;
      font: inherit;
      font-size: 0.8125rem;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
    }

    .px-upd__btn:focus-visible { outline: 2px solid #6366f1; outline-offset: 2px; }

    .px-upd__btn--ghost {
      color: #334155;
      background: #fff;
      border: 1px solid #e2e8f0;
    }

    .px-upd__btn--ghost:hover { background: #f8fafc; border-color: #cbd5e1; }

    .px-upd__btn--go {
      color: #fff;
      border: 0;
      background: linear-gradient(135deg, #4338ca 0%, #6366f1 55%, #7c3aed 100%);
      box-shadow: 0 8px 18px -6px rgba(79, 70, 229, 0.55);
    }

    .px-upd__btn--go:hover { box-shadow: 0 10px 22px -6px rgba(79, 70, 229, 0.7); }

    @keyframes px-upd-in {
      from { opacity: 0; translate: 0 8px; }
      to { opacity: 1; translate: 0 0; }
    }

    /* Tablet angosta: el lado izquierdo se hace más estrecho. */
    @media (max-width: 860px) {
      .px-upd { grid-template-columns: 14.5rem minmax(0, 1fr); }
    }

    /* Celular: hoja inferior. Arriba la identidad y los módulos como chips con scroll lateral. */
    @media (max-width: 640px) {
      .px-upd {
        display: flex;
        flex-direction: column;
        height: auto;
        max-height: 88dvh;
      }

      .px-upd__side {
        flex: none;
        gap: 0.7rem;
        padding: 1rem 1rem 0.85rem;
      }

      .px-upd__summary { display: none; }

      .px-upd__nav {
        flex-direction: row;
        gap: 0.35rem;
        margin: 0 -1rem;
        padding: 0 1rem;
        overflow-x: auto;
        overflow-y: hidden;
        scrollbar-width: none;
      }

      .px-upd__nav::-webkit-scrollbar { display: none; }

      .px-upd__nav-item {
        flex: none;
        width: auto;
        min-height: 1.85rem;
        padding: 0.2rem 0.6rem;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.1);
      }

      .px-upd__nav-label { overflow: visible; }

      .px-upd__side-foot { display: none; }

      .px-upd__main { flex: 1; min-height: 0; }

      .px-upd__main-head { min-height: 2.75rem; padding: 0 1rem; }

      .px-upd__list { padding: 0.75rem 1rem; max-height: 46dvh; }

      .px-upd__footer {
        padding: 0.75rem 1rem calc(0.75rem + env(safe-area-inset-bottom, 0px));
      }

      .px-upd__btn { flex: 1; height: 2.75rem; font-size: 0.875rem; }
    }

    @media (prefers-reduced-motion: reduce) {
      .px-upd { animation: none; }
    }
  `]
})
export class AppUpdateDialogComponent {
  readonly Sparkles = Sparkles;
  readonly CircleArrowUp = CircleArrowUp;
  readonly ArrowRight = ArrowRight;

  /** Módulo seleccionado en el lado izquierdo; null = todos. */
  readonly filter = signal<string | null>(null);

  /** Cambios agrupados por módulo, en el orden en que aparecen. */
  readonly groups = computed<UpdateGroup[]>(() => {
    const raw = Array.isArray(this.data?.changes) ? this.data.changes : [];
    const cleaned = raw
      .map((change) => ({
        scope: change?.scope === 'backend' ? 'backend' : 'frontend',
        message: String(change?.message ?? '').trim(),
        label: String(change?.moduleLabel ?? '').trim(),
      }))
      .filter((change) => change.message);
    const mixedScopes = new Set(cleaned.map((c) => c.scope)).size > 1;

    const byKey = new Map<string, UpdateGroup>();
    for (const change of cleaned) {
      const label = change.label || (mixedScopes ? (change.scope === 'backend' ? 'Servidor' : 'Aplicación') : 'General');
      let group = byKey.get(label);
      if (!group) {
        group = { key: label, label, tone: GROUP_TONES[byKey.size % GROUP_TONES.length], items: [] };
        byKey.set(label, group);
      }
      group.items.push(change.message);
    }
    return [...byKey.values()];
  });

  readonly total = computed(() => this.groups().reduce((sum, g) => sum + g.items.length, 0));

  readonly visibleGroups = computed(() => {
    const key = this.filter();
    return key ? this.groups().filter((g) => g.key === key) : this.groups();
  });

  constructor(
    private dialogRef: MatDialogRef<AppUpdateDialogComponent, boolean>,
    private authService: AuthService,
    @Inject(MAT_DIALOG_DATA) public data: AppUpdateDialogData
  ) {}

  get canOpenHistory(): boolean {
    if (!this.authService.token) {
      return false;
    }
    const canReadVersions =
      this.authService.hasGrantedPermission(SETTINGS_PERMISSIONS.systemVersions.viewMenu) ||
      this.authService.hasGrantedPermission(SETTINGS_PERMISSIONS.systemVersions.view);
    return canReadVersions && this.authService.hasPermission(SETTINGS_PERMISSIONS.viewMenu);
  }

  openHistory(): void {
    const url = new URL('settings/versions', document.baseURI);
    url.searchParams.set('v', String(Date.now()));
    window.location.assign(url.toString());
  }

  close(reload: boolean): void {
    this.dialogRef.close(reload);
  }

  /** Firefox puede repetir la animación de entrada; al terminar se quita. */
  settleAnimation(event: AnimationEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.classList?.contains('px-upd')) {
      target.style.animation = 'none';
    }
  }
}
