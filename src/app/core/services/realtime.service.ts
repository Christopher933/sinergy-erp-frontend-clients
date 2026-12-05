import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

/**
 * Avisos en tiempo real (Socket.IO, `/api/socket.io`). Una sola conexión por pestaña,
 * autenticada con el token de la sesión; el servidor la mete al cuarto de la organización.
 * Si el proxy no deja websockets, Socket.IO cae solo a long-polling.
 */
@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private readonly auth = inject(AuthService);
  private socket: Socket | null = null;
  private subscribers = 0;

  /** Escucha un evento; la conexión se abre con el primer suscriptor y se cierra con el último. */
  on<T = unknown>(event: string): Observable<T> {
    return new Observable<T>((observer) => {
      const socket = this.connect();
      if (!socket) {
        observer.complete();
        return undefined;
      }
      const handler = (payload: T) => observer.next(payload);
      socket.on(event, handler);
      this.subscribers += 1;
      return () => {
        socket.off(event, handler);
        this.subscribers = Math.max(0, this.subscribers - 1);
        if (this.subscribers === 0) this.disconnect();
      };
    });
  }

  private connect(): Socket | null {
    if (this.socket) return this.socket;
    const token = this.auth.token;
    if (!token) return null;
    let origin: string;
    try {
      origin = new URL(environment.api, window.location.origin).origin;
    } catch {
      return null;
    }
    this.socket = io(origin, {
      path: '/api/socket.io',
      auth: (cb) => cb({ token: this.auth.token }),
      transports: ['websocket', 'polling'],
      reconnectionDelayMax: 15000,
    });
    return this.socket;
  }

  private disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
  }
}
