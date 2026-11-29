import { Component } from '@angular/core';
import { LogisticsRoutesPanelComponent } from '../../components/logistics-routes-panel/logistics-routes-panel.component';

@Component({
  selector: 'app-logistics-routes-page',
  standalone: true,
  imports: [LogisticsRoutesPanelComponent],
  template: `<app-logistics-routes-panel />`,
})
export class LogisticsRoutesPageComponent {}
