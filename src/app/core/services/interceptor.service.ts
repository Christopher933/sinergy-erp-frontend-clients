import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { MatDialog } from "@angular/material/dialog";
import { Observable, catchError, tap, throwError } from "rxjs";

import { AuthService } from "./auth.service";
import { ToastService } from "./toast.service";
import { AlertDialogComponent } from "../components/alert-dialog/alert-dialog.component";
import { isPublicApiRequest } from "../http/skip-auth.context";


@Injectable({ providedIn: "root" })
export class InterceptorService implements HttpInterceptor {
  constructor(
    private router: Router,
    private auth_service: AuthService,
    public dialog: MatDialog,
    private toast: ToastService,
    public route: ActivatedRoute
  ) {}

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const token = window.localStorage.getItem(this.auth_service.name_token);
    console.log()

    let request = req;
    const publicRequest = isPublicApiRequest(req);

    if (publicRequest) {
      if (request.headers.has("Authorization")) {
        request = request.clone({ headers: request.headers.delete("Authorization") });
      }
    } else if (token) {
      request = req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`, // si tu API usa Bearer, usa: `Bearer ${token}`
        },
      });
    }

    return next.handle(request).pipe(
      tap((event: any) => {
        if (!publicRequest && event?.body?.errormessage === "Token Not Valid") {
          this.auth_service.logout();
        }
      }),
      catchError((error: HttpErrorResponse) => {
        const permissionsChanged =
          error.status === 401 &&
          (error.error?.error === 'PERMISSIONS_CHANGED' ||
            error.error?.code === 'PERMISSIONS_CHANGED' ||
            error.error?.message === 'PERMISSIONS_CHANGED');

        // Descargas (blob): el cuerpo no se puede leer aquí; authInterceptor decide si renueva la sesión.
        const blobBody = error.error instanceof Blob;
        if (error.status === 401 && !publicRequest && !permissionsChanged && !blobBody) {
          this.auth_service.logout();
        }
        // ✅ RxJS 7+
        return throwError(() => error);
      })
    );
  }

  alertDialog(params: AlertDialog) {
    return new Promise((resolve) => {
      this.dialog
        .open(AlertDialogComponent, {
          panelClass: "alert_dialog",
          data: params,
        })
        .afterClosed()
        .subscribe((res: any) => resolve(res));
    });
  }

  /** API heredada: delega en el sistema único de avisos (ToastService). */
  openSnackbar(options: Snackbar) {
    this.toast.notify({
      message: options.message,
      title: options.title,
      type: options.type,
      duration: options.duration,
    });
  }
}

interface Snackbar {
  title: string;
  message: string;
  type: string;
  duration?: number;
  /** Ignorado: todos los avisos salen abajo al centro. */
  vertical_position?: string;
  /** Ignorado: todos los avisos salen abajo al centro. */
  horizontal_position?: string;
}

interface AlertDialog {
  message: string;
  type: "success" | "warning" | "message" | "error";
  title?: string;
  text_accept?: string;
  text_cancel?: string;
}
