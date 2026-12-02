import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ShippingListItem } from '../../models/shipping.model';
import { TripTone, buildTripCard } from '../../utils/trip-card.util';

/** Tono del viaje → tono de .lp-status. */
const STATUS_TONE: Record<TripTone, string> = {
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
  templateUrl: './trip-card.component.html',
  styleUrl: './trip-card.component.scss',
})
export class TripCardComponent {
  @Input({ required: true }) shipping!: ShippingListItem;
  @Output() selected = new EventEmitter<ShippingListItem>();

  get card() {
    return buildTripCard(this.shipping);
  }

  get statusTone(): string {
    return STATUS_TONE[this.card.tone] ?? 'neutral';
  }

  open(): void {
    this.selected.emit(this.shipping);
  }
}
