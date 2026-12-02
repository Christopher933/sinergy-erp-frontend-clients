import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Header estándar de una vista (barra blanca con línea inferior).
 *
 * <app-page-header title="Leads" subtitle="Prospectos y seguimiento">
 *   <nav pageTabs class="list-tabs">…</nav>          ← opcional
 *   <button pageActions class="lp-btn">Exportar</button>
 *   <button pageActions class="lp-btn lp-btn--primary">Crear</button>
 * </app-page-header>
 *
 * Guía: src/app/core/docs/UI_LIST_PAGE_STANDARD.md
 */
@Component({
  selector: 'app-page-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="list-head">
      <div class="list-head__lead">
        <h2>{{ title }}</h2>
        @if (subtitle) {
          <span class="list-head__sub">{{ subtitle }}</span>
        }
        <ng-content select="[pageTabs]"></ng-content>
      </div>
      <div class="list-head__actions">
        <ng-content select="[pageActions]"></ng-content>
      </div>
    </header>
  `,
  styles: [':host { display: block; }'],
})
export class PageHeaderComponent {
  @Input({ required: true }) title = '';
  @Input() subtitle: string | null = null;
}
