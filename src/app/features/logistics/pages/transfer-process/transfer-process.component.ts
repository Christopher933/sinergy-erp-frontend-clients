import { LogisticsTabsComponent } from '../../components/logistics-tabs/logistics-tabs.component';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ArrowLeftRight, CalendarDays, ClipboardCheck, Info, LucideAngularModule, MapPin, Package, RotateCcw, Route, Truck, Users } from 'lucide-angular';
import { PageHeaderComponent } from '../../../../core/components/list-page';

/**
 * Instrucciones de Logística (`/logistics/transfer-process`): página explicativa, sin
 * llamadas al API. Flujo general + paso a paso por tipo de viaje + datos de carta porte.
 */
@Component({
  selector: 'app-transfer-process',
  standalone: true,
  imports: [
    LogisticsTabsComponent,RouterLink, LucideAngularModule, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './transfer-process.component.html',
  styleUrl: './transfer-process.component.scss',
})
export class TransferProcessComponent {
  readonly Package = Package;
  readonly ArrowLeftRight = ArrowLeftRight;
  readonly Truck = Truck;
  readonly Info = Info;
  readonly ClipboardCheck = ClipboardCheck;
  readonly CalendarDays = CalendarDays;
  readonly RotateCcw = RotateCcw;
  readonly MapPin = MapPin;
  readonly Route = Route;
  readonly Users = Users;
}
