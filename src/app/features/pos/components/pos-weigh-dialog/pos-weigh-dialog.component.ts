import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogConfig, MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, Scale, X, CircleAlert } from 'lucide-angular';
import { PosScaleService } from '../../services/pos-scale.service';
import { formatUnitCurrency } from '../../../../core/utils/unit-money.util';

export interface PosWeighDialogData {
  product_name: string;
  uom_name: string;
  /** Precio por kilo (para mostrar el importe mientras pesa). */
  unit_price: number;
  /** Cantidad actual de la línea (al pesar desde el carrito). */
  current_quantity?: number | null;
}

export const POS_WEIGH_DIALOG_CONFIG: MatDialogConfig = {
  width: '440px',
  maxWidth: '96vw',
  panelClass: 'pos-dialog-panel',
  autoFocus: false,
};

/**
 * "Pesar": muestra en vivo lo que marca la báscula y lo captura como cantidad (kg).
 * Sin báscula configurada queda como captura manual de kilos.
 */
@Component({
  selector: 'app-pos-weigh-dialog',
  standalone: true,
  imports: [FormsModule, LucideAngularModule],
  templateUrl: './pos-weigh-dialog.component.html',
  styleUrl: './pos-weigh-dialog.component.scss',
})
export class PosWeighDialogComponent implements AfterViewInit, OnDestroy {
  @ViewChild('manualInput') private manualInput?: ElementRef<HTMLInputElement>;
  readonly data = inject<PosWeighDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<PosWeighDialogComponent, number | undefined>);
  readonly scale = inject(PosScaleService);

  readonly Scale = Scale;
  readonly X = X;
  readonly CircleAlert = CircleAlert;

  readonly useScale = this.scale.isReady();
  /** Kilos escritos a mano (null = se usa lo que marca la báscula). */
  readonly manual = signal<number | null>(this.useScale ? null : this.data.current_quantity ?? null);

  readonly kilos = computed(() => {
    const typed = this.manual();
    if (typed !== null) return typed;
    return this.useScale ? this.scale.weight() : null;
  });
  readonly amount = computed(() => Math.round((this.kilos() ?? 0) * Number(this.data.unit_price || 0) * 100) / 100);
  readonly canCapture = computed(() => (this.kilos() ?? 0) > 0);

  constructor() {
    if (this.useScale) void this.scale.start();
  }

  /** Sin báscula el cursor queda listo para escribir los kilos. */
  ngAfterViewInit(): void {
    if (!this.useScale) setTimeout(() => this.manualInput?.nativeElement.focus(), 50);
  }

  ngOnDestroy(): void {
    if (this.useScale) void this.scale.stop();
  }

  @HostListener('document:keydown.enter', ['$event'])
  onEnter(event: Event): void {
    event.preventDefault();
    this.capture();
  }

  setManual(value: string | number): void {
    const n = Number(String(value).replace(',', '.'));
    this.manual.set(String(value).trim() === '' || !Number.isFinite(n) ? null : Math.max(0, n));
  }

  capture(): void {
    const kg = this.kilos();
    if (!kg || kg <= 0) return;
    this.dialogRef.close(Math.round(kg * 1000) / 1000);
  }

  cancel(): void {
    this.dialogRef.close(undefined);
  }

  formatKg(value: number | null): string {
    return value === null ? '0.000' : value.toFixed(3);
  }

  formatMoney(value: number): string {
    return formatUnitCurrency(value);
  }
}
