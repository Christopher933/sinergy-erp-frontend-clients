import { signal } from '@angular/core';
import { defer, EMPTY, finalize, Observable } from 'rxjs';

/** Un PDF a la vez: mientras se pide uno, los demás clics no hacen nada. `id` dice cuál se está abriendo. */
export class PdfOpening {
  readonly id = signal('');

  run<T>(id: string, request: Observable<T>): Observable<T> {
    return defer(() => {
      if (this.id()) return EMPTY;
      this.id.set(id);
      return request.pipe(finalize(() => this.id.set('')));
    });
  }
}
