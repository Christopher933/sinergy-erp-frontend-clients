import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../../core/services/auth.service';
import { SALES_ORDER_PERMISSIONS } from '../../config/permissions.config';

interface SalesTab {
  label: string;
  route: string;
  exact: boolean;
}

/**
 * Pestañas de Órdenes de venta en el header: la lista y "Crear orden con IA".
 * Uso: <app-page-header ...><app-sales-tabs pageTabs /></app-page-header>
 */
@Component({
  selector: 'app-sales-tabs',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'list-tabs', role: 'navigation', 'aria-label': 'Secciones de Órdenes de venta' },
  template: `
    @for (tab of tabs(); track tab.route) {
      <a [routerLink]="tab.route" routerLinkActive="is-on" [routerLinkActiveOptions]="{ exact: tab.exact }">{{ tab.label }}</a>
    }
  `,
  styles: [
    `
      :host {
        min-width: 0;
        overflow-x: auto;
        scrollbar-width: none;
      }
      :host::-webkit-scrollbar {
        display: none;
      }
    `,
  ],
})
export class SalesTabsComponent {
  private readonly auth = inject(AuthService);
  private readonly permissionsTick = toSignal(this.auth.permissions$, { initialValue: null });

  readonly tabs = computed<SalesTab[]>(() => {
    this.permissionsTick();
    const tabs: SalesTab[] = [{ label: 'Órdenes', route: '/sales-orders', exact: true }];
    if (this.auth.hasPermission(SALES_ORDER_PERMISSIONS.create)) {
      tabs.push({ label: 'Crear orden con IA', route: '/sales-orders/ai', exact: false });
    }
    return tabs;
  });
}
