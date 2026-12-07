import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { InputComponent } from "../../../../core/components/input/input.component";
import { PasswordComponent } from "../../../../core/components/password/password.component";
import { ButtonComponent } from "../../../../core/components/button/button.component";
import { AuthService } from '../../../../core/services/auth.service';
import { PolluxBrandTextComponent } from '../../../../core/components/pollux-brand-text/pollux-brand-text.component';
// import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, InputComponent, PasswordComponent, ButtonComponent, ButtonComponent, PolluxBrandTextComponent],
  templateUrl: './login.html',
  styleUrls: ['./login.scss'],
})
export class Login{

  private readonly rememberedEmailKey = 'sinergy_erp_remembered_email';

  private readonly lastOrganizationKey = 'sinergy_erp_last_organization';

  form: FormGroup;
  loading:any = signal(false);
  error = signal<string | null>(null);
  /** Organizaciones para elegir cuando el usuario tiene acceso a varias. */
  readonly organizations = signal<{ id: string; name: string }[]>([]);
  readonly lastOrganizationId = signal<string | null>(this.getLastOrganizationId());
  readonly pendingOrganizationId = signal<string | null>(null);

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private route: ActivatedRoute,
    private authService: AuthService
  ) {
    const rememberedEmail = this.getRememberedEmail();

    this.form = this.fb.group({
      email: [rememberedEmail, [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(3)]],
      rememberUser: [!!rememberedEmail],
    });

    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (reason === 'no-access') {
      this.error.set('Tu cuenta no tiene módulos asignados. Contacta al administrador.');
    }
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.authenticate(null);
  }

  /** Paso 2: entra a la organización elegida. */
  selectOrganization(organizationId: string): void {
    if (this.loading()) return;
    this.authenticate(organizationId);
  }

  backToCredentials(): void {
    this.organizations.set([]);
    this.error.set(null);
  }

  private authenticate(organizationId: string | null): void {
    this.loading.set(true);
    this.pendingOrganizationId.set(organizationId);
    this.error.set(null);

    const { email, password, rememberUser } = this.form.value;
    const payload = organizationId ? { email, password, organization_id: organizationId } : { email, password };

    this.authService.login(payload).subscribe({
      next: (response: any) => {
        if (response?.requires_organization) {
          this.loading.set(false);
          this.organizations.set(Array.isArray(response.organizations) ? response.organizations : []);
          return;
        }
        if (organizationId) this.persistLastOrganization(organizationId);
        this.organizations.set([]);
        this.persistRememberedEmail(email, rememberUser);
        const isPosTerminal = this.authService.isPosTerminalUser();
        const route = this.authService.resolvePostLoginRoute();
        this.loading.set(false);
        if (!route) {
          this.authService.clearSession();
          if (isPosTerminal) {
            this.error.set('Tipo de terminal POS no configurado. Contacta al administrador.');
          } else {
            this.error.set('Tu cuenta no tiene módulos asignados. Contacta al administrador.');
          }
          return;
        }
        void this.router.navigateByUrl(route, { replaceUrl: true });
      },
      error: (err: any) => {
        this.loading.set(false);
        const message = String(err?.error?.message ?? '');
        this.error.set(
          organizationId && /organizaci/i.test(message)
            ? 'No tienes acceso a esa organización'
            : 'Usuario o contraseña incorrectos',
        );
      },
    });
  }

  private getLastOrganizationId(): string | null {
    try {
      return localStorage.getItem(this.lastOrganizationKey);
    } catch {
      return null;
    }
  }

  private persistLastOrganization(organizationId: string): void {
    try {
      localStorage.setItem(this.lastOrganizationKey, organizationId);
      this.lastOrganizationId.set(organizationId);
    } catch {
      // Sin almacenamiento solo se pierde la sugerencia de la última organización.
    }
  }

  private getRememberedEmail(): string {
    try {
      return localStorage.getItem(this.rememberedEmailKey)?.trim() ?? '';
    } catch {
      return '';
    }
  }

  private persistRememberedEmail(email: string, rememberUser: boolean): void {
    try {
      if (rememberUser && email) {
        localStorage.setItem(this.rememberedEmailKey, email.trim());
      } else {
        localStorage.removeItem(this.rememberedEmailKey);
      }
    } catch {
      // Storage puede estar bloqueado (modo privado); el login no debe fallar.
    }
  }

}
