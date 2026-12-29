import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LedgerContextService } from '../../services/ledger-context.service';

const SLIDES = [
  'Inicio',
  'Qué es una póliza',
  'De dónde salen',
  'Facturas de proveedores',
  'Borradores',
  'Cierre del mes',
  'Qué se entrega y cuándo',
  'El IVA',
  'Impuesto sobre la renta',
  'Qué significa cada aviso',
  'Palabras que vas a ver',
];

/** Guía visual de Contabilidad. Se avanza con botones o flechas del teclado. */
@Component({
  selector: 'app-ledger-guide',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './guide.component.html',
  styleUrl: './guide.component.scss',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class GuideComponent {
  readonly context = inject(LedgerContextService);
  readonly slides = SLIDES;
  readonly index = signal(0);
  readonly progress = computed(() => `${((this.index() + 1) / SLIDES.length) * 100}%`);
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');

  go(index: number): void {
    if (index < 0 || index >= SLIDES.length) return;
    this.index.set(index);
    this.stage().nativeElement.scrollTop = 0;
  }

  onKey(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, select, textarea, [role="dialog"]')) return;
    if (event.key === 'ArrowRight') this.go(this.index() + 1);
    if (event.key === 'ArrowLeft') this.go(this.index() - 1);
  }
}
