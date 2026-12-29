import { Subject, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { PdfOpening } from './pdf-opening.util';

describe('PdfOpening', () => {
  it('muchos clics abren uno solo y al terminar se puede volver a abrir', () => {
    const opening = new PdfOpening();
    const request = new Subject<string>();
    const opened: string[] = [];
    for (let click = 0; click < 5; click++) opening.run('a', request).subscribe((url) => opened.push(url));
    expect(opening.id()).toBe('a');
    request.next('pdf');
    request.complete();
    expect(opened).toEqual(['pdf']);
    expect(opening.id()).toBe('');
  });

  it('si falla, el botón se libera', () => {
    const opening = new PdfOpening();
    opening.run('a', throwError(() => new Error('x'))).subscribe({ error: () => undefined });
    expect(opening.id()).toBe('');
  });
});
