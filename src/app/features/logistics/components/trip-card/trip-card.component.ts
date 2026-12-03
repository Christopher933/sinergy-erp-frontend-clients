import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ShippingListItem } from '../../models/shipping.model';
import { TripTone, buildTripCard } from '../../utils/trip-card.util';

/** Tono del viaje → tono de .lp-status. */
export const TRIP_STATUS_TONE: Record<TripTone, string> = {
  info: 'info',
  warning: 'warn',
  success: 'good',
  danger: 'bad',
  neutral: 'neutral',
};

@Component({
  selector: 'app-trip-card',
  standalone: true,
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-card.component.html',
  styleUrl: './trip-card.component.scss',
})
export class TripCardComponent {
  readonly shipping = input.required<ShippingListItem>();
  readonly selected = output<ShippingListItem>();

  readonly card = computed(() => buildTripCard(this.shipping()));
  readonly statusTone = computed(() => TRIP_STATUS_TONE[this.card().tone] ?? 'neutral');

  open(): void {
    this.selected.emit(this.shipping());
  }
}
