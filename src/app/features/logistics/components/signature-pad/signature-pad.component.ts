import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  signal,
  viewChild,
} from '@angular/core';

/**
 * Firma con el dedo o el mouse (canvas). `toBlob()` devuelve PNG o null si está vacía.
 * Uso: <app-signature-pad #pad /> … pad.toBlob()
 */
@Component({
  selector: 'app-signature-pad',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sp">
      <canvas
        #canvas
        class="sp__canvas"
        aria-label="Área de firma"
        (pointerdown)="start($event)"
        (pointermove)="move($event)"
        (pointerup)="end()"
        (pointercancel)="end()"
        (pointerleave)="end()"
      ></canvas>
      @if (empty()) {
        <span class="sp__hint">Firma del cliente</span>
      }
      <button type="button" class="sp__clear" (click)="clear()" [disabled]="empty()">Borrar</button>
    </div>
  `,
  styles: [
    `
      :host { display: block; }
      .sp {
        position: relative;
        border: 1px dashed #cbd5e1;
        border-radius: 10px;
        background: #fff;
        height: 160px;
        touch-action: none;
      }
      .sp__canvas { display: block; width: 100%; height: 100%; border-radius: 10px; cursor: crosshair; }
      .sp__hint {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #94a3b8;
        font-size: 0.8rem;
        pointer-events: none;
      }
      .sp__clear {
        position: absolute;
        top: 6px;
        right: 6px;
        height: 26px;
        padding: 0 0.6rem;
        border: 1px solid #e5e7eb;
        border-radius: 6px;
        background: #fff;
        color: #475569;
        font-size: 0.72rem;
        cursor: pointer;
      }
      .sp__clear:disabled { opacity: 0.4; cursor: default; }
    `,
  ],
})
export class SignaturePadComponent {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  readonly empty = signal(true);
  private drawing = false;
  private ctx: CanvasRenderingContext2D | null = null;

  constructor() {
    afterNextRender(() => this.setup());
  }

  private setup(): void {
    const canvas = this.canvasRef().nativeElement;
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) return;
    this.ctx.scale(ratio, ratio);
    this.ctx.lineWidth = 2.2;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.strokeStyle = '#0f172a';
  }

  private point(event: PointerEvent): { x: number; y: number } {
    const rect = this.canvasRef().nativeElement.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  start(event: PointerEvent): void {
    if (!this.ctx) this.setup();
    if (!this.ctx) return;
    event.preventDefault();
    this.canvasRef().nativeElement.setPointerCapture?.(event.pointerId);
    const { x, y } = this.point(event);
    this.drawing = true;
    this.ctx.beginPath();
    this.ctx.moveTo(x, y);
  }

  move(event: PointerEvent): void {
    if (!this.drawing || !this.ctx) return;
    event.preventDefault();
    const { x, y } = this.point(event);
    this.ctx.lineTo(x, y);
    this.ctx.stroke();
    if (this.empty()) this.empty.set(false);
  }

  end(): void {
    this.drawing = false;
  }

  clear(): void {
    const canvas = this.canvasRef().nativeElement;
    this.ctx?.clearRect(0, 0, canvas.width, canvas.height);
    this.empty.set(true);
  }

  toBlob(): Promise<Blob | null> {
    if (this.empty()) return Promise.resolve(null);
    return new Promise((resolve) => this.canvasRef().nativeElement.toBlob((blob) => resolve(blob), 'image/png'));
  }
}
