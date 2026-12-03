import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LogisticsRoutesPanelComponent } from '../../components/logistics-routes-panel/logistics-routes-panel.component';

/**
 * Página "Rutas" de Logística (`/logistics/routes`). El contenido es el panel de rutas
 * en modo página (header, números, catálogo y detalle).
 */
@Component({
  selector: 'app-logistics-routes-page',
  standalone: true,
  imports: [LogisticsRoutesPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-logistics-routes-panel [asPage]="true" />`,
  styleUrl: './logistics-routes-page.component.scss',
})
export class LogisticsRoutesPageComponent {}
