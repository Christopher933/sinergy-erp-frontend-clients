import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { LucideAngularModule, X } from 'lucide-angular';
import { ToastService } from '../../../../../core/services/toast.service';
import { LogisticsRoute, LogisticsRouteService } from '../../../services/logistics-route.service';
import { routeCodeFromName } from '../route-code.util';

/**
 * Modal "Nueva ruta" (formato de "Crear cliente"). Crea la ruta con la misma llamada
 * de siempre y cierra devolviendo la ruta creada para que el panel la seleccione.
 */
@Component({
  selector: 'app-route-create-dialog',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './route-create-dialog.component.html',
  styleUrl: './route-create-dialog.component.scss',
})
export class RouteCreateDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<RouteCreateDialogComponent, LogisticsRoute | undefined>);
  private readonly routesApi = inject(LogisticsRouteService);
  private readonly toast = inject(ToastService);

  readonly X = X;
  readonly name = signal('');
  readonly code = signal('');
  readonly saving = signal(false);

  readonly canSave = computed(() => !!this.name().trim() && !this.saving());
  /** Código que se guardará si el campo queda vacío. */
  readonly codePreview = computed(() => routeCodeFromName(this.name().trim()).slice(0, 40));

  close(): void {
    if (this.saving()) return;
    this.dialogRef.close();
  }

  save(): void {
    const name = this.name().trim();
    if (!name || this.saving()) return;
    const code = (this.code().trim() || routeCodeFromName(name)).slice(0, 40);
    this.saving.set(true);
    this.routesApi.create({ name, code }).subscribe({
      next: (route) => {
        this.saving.set(false);
        this.toast.success('Ruta creada');
        this.dialogRef.close(route);
      },
      error: (error) => {
        this.saving.set(false);
        this.toast.error(error?.error?.message || 'No se pudo crear la ruta');
      },
    });
  }
}
