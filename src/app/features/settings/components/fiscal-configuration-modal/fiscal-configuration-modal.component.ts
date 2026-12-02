import { Component, Inject, signal, computed, OnInit, ChangeDetectorRef } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormsModule } from '@angular/forms';
import { MatDialog, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { finalize } from 'rxjs/operators';
import { FiscalConfigurationService } from '../../services/fiscal-configuration.service';
import { BranchService } from '../../services/branch.service';
import { AuthService } from '../../../../core/services/auth.service';
import { FiscalConfiguration, CreateFiscalConfigurationDto, fiscalRegimesForPersona } from '../../models/fiscal-configuration.model';
import {
  FinkokEnvironment,
  FinkokStatusResponse,
  getFinkokRegistrationStatusLabel,
} from '../../models/finkok-configuration.model';
import { Branch } from '../../models/branch.model';
import { fileToBase64, isCerFile, isKeyFile } from '../../utils/csd-file.util';
import {
  DOCUMENT_PREFIX_ERROR,
  DOCUMENT_PREFIX_MAX_LENGTH,
  documentPrefixValidator,
  normalizeDocumentPrefix,
  uppercasePrefixControl,
} from '../../utils/document-prefix.util';
import { resolveHttpErrorMessage } from '../../../../core/utils/http-error-message.util';
import { SpinnerComponent } from '../../../../core/components/spinner/spinner.component';
import { SelectComponent } from '../../../../core/components/select/select.component';
import { CustomSnackbarComponent } from '../../../../core/components/custom-snackbar/custom-snackbar.component';
import { BranchModalComponent } from '../branch-modal/branch-modal.component';
import { Eye, EyeOff, Plus, X } from 'lucide-angular';
import { LucideAngularModule } from 'lucide-angular';
import { SystemLogoService } from '../../../../core/services/system-logo.service';
import { SystemBrandService } from '../../../../core/services/system-brand.service';
import {
  BrandNavColors,
  BrandNavStop,
  DEFAULT_BRAND_NAV_COLORS,
  brandHexLuminance,
  isBrandHex,
  normalizeBrandHex,
} from '../../../../core/brand/brand-nav-colors';

type FiscalModalTab = 'configuracion' | 'csd' | 'impuestos' | 'cotizaciones' | 'publico' | 'sucursales' | 'logo';

@Component({
  selector: 'app-fiscal-configuration-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, SelectComponent, LucideAngularModule, SpinnerComponent],
  templateUrl: './fiscal-configuration-modal.component.html',
  styleUrl: './fiscal-configuration-modal.component.scss'
})
export class FiscalConfigurationModalComponent implements OnInit {
  X = X;
  readonly Plus = Plus;
  form: FormGroup;
  saving = signal(false);
  loading = signal(false);
  uploadingLogo = signal(false);
  savingSystemLogo = signal(false);
  savingBrand = signal(false);
  savingLogoMask = signal(false);
  isNew = true;
  logoUrl: string | null = null;
  useAsSystemLogo = false;
  logoMaskEnabled = false;
  logoMaskColor = '#ffffff';
  logoMaskText = '#ffffff';
  logoMaskPreview: string | null = null;
  logoMaskSkipped = false;
  private persistedLogoMask: string | null = null;
  private logoSourceBlob: Blob | null = null;
  private logoSourceKey: string | null = null;
  private maskPreviewToken = 0;
  private maskSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private maskSaveQueued = false;
  readonly brandStops: Array<{ id: BrandNavStop; name: string; hint: string }> = [
    {
      id: 'start',
      name: 'Arriba',
      hint: 'Inicio del degradado. En el celular pinta la barra y el fondo.',
    },
    { id: 'mid', name: 'Centro', hint: 'Mitad del degradado del menú.' },
    { id: 'end', name: 'Abajo', hint: 'Final del degradado del menú.' },
  ];
  brandColors: BrandNavColors = { ...DEFAULT_BRAND_NAV_COLORS };
  brandTexts: BrandNavColors = { ...DEFAULT_BRAND_NAV_COLORS };
  private persistedBrand: BrandNavColors = { ...DEFAULT_BRAND_NAV_COLORS };
  readonly posBars: Array<{ id: 'sales' | 'cash'; name: string; hint: string }> = [
    {
      id: 'sales',
      name: 'POS Ventas',
      hint: 'Barra de arriba. Puede igualar el menú o usar otro color.',
    },
    {
      id: 'cash',
      name: 'POS Caja',
      hint: 'Barra de arriba. Puede ser distinta para reconocer la pantalla.',
    },
  ];
  posBarEnabled: Record<'sales' | 'cash', boolean> = { sales: false, cash: false };
  posBarColors: Record<'sales' | 'cash', string> = {
    sales: DEFAULT_BRAND_NAV_COLORS.start,
    cash: DEFAULT_BRAND_NAV_COLORS.start,
  };
  posBarTexts: Record<'sales' | 'cash', string> = {
    sales: DEFAULT_BRAND_NAV_COLORS.start,
    cash: DEFAULT_BRAND_NAV_COLORS.start,
  };
  private persistedPosBars: Record<'sales' | 'cash', string | null> = { sales: null, cash: null };
  brandCustomized = false;
  logoFileName: string | null = null;
  digitalSealFileName: string | null = null;
  privateKeyFileName: string | null = null;
  hasDigitalSealStored = false;
  hasPrivateKeyStored = false;
  hasDigitalSealPasswordStored = false;

  // Tabs (subrayadas). Las de formulario muestran Guardar en el footer.
  readonly tabs: Array<{ id: FiscalModalTab; title: string }> = [
    { id: 'configuracion', title: 'Datos fiscales' },
    { id: 'csd', title: 'Sello y timbrado' },
    { id: 'impuestos', title: 'Impuestos' },
    { id: 'cotizaciones', title: 'Cotizaciones' },
    { id: 'publico', title: 'Público en general' },
    { id: 'sucursales', title: 'Sucursales' },
    { id: 'logo', title: 'Logo y color' }
  ];
  private readonly formTabs: FiscalModalTab[] = ['configuracion', 'csd', 'impuestos', 'cotizaciones', 'publico'];
  readonly activeTab = signal<FiscalModalTab>('configuracion');
  readonly isFormTab = computed(() => this.formTabs.includes(this.activeTab()));
  /** Zona de archivo bajo el cursor al arrastrar (.cer / .key). */
  readonly dragOver = signal<'cer' | 'key' | null>(null);

  // Branches
  readonly branches = signal<Branch[]>([]);
  readonly loadingBranches = signal(false);

  // Finkok registration
  finkokEnvironment: FinkokEnvironment = 'demo';
  finkokStatusLoading = false;
  finkokRegisterLoading = false;
  finkokRegisterMode: 'add' | 'link_only' | null = null;
  finkokStatusResult: FinkokStatusResponse | null = null;
  readonly canUpdateFinkok: boolean;
  readonly Eye = Eye;
  readonly EyeOff = EyeOff;
  readonly prefixMaxLength = DOCUMENT_PREFIX_MAX_LENGTH;
  showCsdPassword = false;
  readonly prefixErrorMessage = DOCUMENT_PREFIX_ERROR;
  readonly publicInvoiceHours = Array.from({ length: 24 }, (_, hour) => ({
    id: String(hour),
    label: `${String(hour).padStart(2, '0')}:00`,
  }));
  readonly publicInvoiceTimeZones = [
    { id: 'America/Tijuana', label: 'Tijuana' },
    { id: 'America/Hermosillo', label: 'Hermosillo' },
    { id: 'America/Mazatlan', label: 'Mazatlán' },
    { id: 'America/Chihuahua', label: 'Chihuahua' },
    { id: 'America/Mexico_City', label: 'Ciudad de México' },
    { id: 'America/Monterrey', label: 'Monterrey' },
    { id: 'America/Matamoros', label: 'Matamoros' },
    { id: 'America/Ojinaga', label: 'Ojinaga' },
    { id: 'America/Bahia_Banderas', label: 'Bahía de Banderas' },
    { id: 'America/Merida', label: 'Mérida' },
    { id: 'America/Cancun', label: 'Cancún' },
  ];

  personaTypeOptions = [
    { id: 'Persona Física', name: 'Persona Física' },
    { id: 'Persona Moral', name: 'Persona Moral' }
  ];

  statusOptions = [
    { id: 'active', name: 'Activo' },
    { id: 'inactive', name: 'Inactivo' }
  ];

  fiscalRegimes = fiscalRegimesForPersona('Persona Moral');

  // Select configurations
  personaTypeSelectConfig: any;
  fiscalRegimeSelectConfig: any;
  statusSelectConfig: any;

  constructor(
    private fb: FormBuilder,
    private fiscalConfigService: FiscalConfigurationService,
    private branchService: BranchService,
    private snackBar: MatSnackBar,
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef,
    private authService: AuthService,
    private systemLogoService: SystemLogoService,
    private systemBrand: SystemBrandService,
    public dialogRef: MatDialogRef<FiscalConfigurationModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { fiscalConfig: FiscalConfiguration | null }
  ) {
    this.isNew = !data.fiscalConfig;
    // Spec de modales (panel 14px, pantalla completa en celular): ver _fiscal-dialog.scss.
    this.dialogRef.addPanelClass('fd-dialog-panel');
    this.form = this.createForm();
    this.canUpdateFinkok = this.authService.hasEntityPermission('FiscalConfiguration', 'Update');
  }

  get editedRazonSocial(): string {
    const fromForm = String(this.form.get('razon_social')?.value || '').trim();
    const fromConfig = String(this.data.fiscalConfig?.razon_social || '').trim();
    return fromForm || fromConfig;
  }

  ngOnInit(): void {
    this.initializeSelectConfigs();
    if (this.data.fiscalConfig) {
      this.applyFiscalConfigToForm(this.data.fiscalConfig);
      this.logoUrl = this.data.fiscalConfig.logo || null;
      this.useAsSystemLogo = this.isEnabledFlag(this.data.fiscalConfig.use_as_system_logo);
      this.applyLogoMaskFromConfig(this.data.fiscalConfig);
      this.applyBrandFromConfig(this.data.fiscalConfig);
      this.clearStaleFinkokError();
      this.loadBranches();
      this.refreshFiscalConfigFromApi();
    }
  }

  private refreshFiscalConfigFromApi(): void {
    const id = this.data.fiscalConfig?.id;
    if (!id) return;

    this.fiscalConfigService.getFiscalConfiguration(id).subscribe({
      next: (config) => {
        this.data.fiscalConfig = config;
        this.applyFiscalConfigToForm(config);
        this.logoUrl = config.logo || null;
        this.useAsSystemLogo = this.isEnabledFlag(config.use_as_system_logo);
        if (!this.logoMaskDirty) {
          this.applyLogoMaskFromConfig(config);
        }
        if (!this.brandDirty) {
          this.applyBrandFromConfig(config);
        }
        this.clearStaleFinkokError();
        this.cdr.detectChanges();
      },
    });
  }

  private applyFiscalConfigToForm(config: FiscalConfiguration): void {
    this.hasDigitalSealStored = this.hasStoredCsdField(config, 'digital_seal', 'has_digital_seal');
    this.hasPrivateKeyStored = this.hasStoredCsdField(config, 'private_key', 'has_private_key');
    this.hasDigitalSealPasswordStored = !!(
      config.has_digital_seal_password ?? config.digital_seal_password
    );

    this.form.patchValue({
      razon_social: config.razon_social,
      rfc: config.rfc,
      prefix: config.prefix ?? '',
      quotation_expiration_days: config.quotation_expiration_days ?? '',
      advance_invoicing_enabled: !!config.advance_invoicing_enabled,
      iva_enabled: this.isEnabledFlag(config.iva_enabled ?? true),
      ieps_enabled: this.isEnabledFlag(config.ieps_enabled ?? true),
      multi_fiscal_transfers_enabled: this.isEnabledFlag(config.multi_fiscal_transfers_enabled ?? true),
      global_invoice_auto_enabled: this.isEnabledFlag(config.global_invoice_auto_enabled),
      global_invoice_block_after_month: this.isEnabledFlag(config.global_invoice_block_after_month),
      global_invoice_hour: String(config.global_invoice_hour ?? 9),
      global_invoice_timezone: config.global_invoice_timezone || 'America/Tijuana',
      persona_type: config.persona_type,
      fiscal_regime: config.fiscal_regime ?? '',
      status: config.status,
      digital_seal: '',
      private_key: '',
      digital_seal_password: '',
    });
    this.refreshFiscalRegimeSelect();
  }

  private hasStoredCsdField(
    config: FiscalConfiguration,
    valueKey: 'digital_seal' | 'private_key',
    flagKey: 'has_digital_seal' | 'has_private_key'
  ): boolean {
    if (config[flagKey] === true || config[flagKey] === 1) {
      return true;
    }
    const value = config[valueKey];
    return typeof value === 'string' && value.trim().length > 0;
  }

  private clearStaleFinkokError(): void {
    const config = this.data.fiscalConfig;
    if (!config?.finkok_registration_error || config.finkok_registration_status === 'registered') {
      return;
    }

    const currentRfc = String(config.rfc || '').trim().toUpperCase();
    const error = config.finkok_registration_error;
    if (currentRfc && !error.toUpperCase().includes(currentRfc)) {
      config.finkok_registration_error = null;
    }
  }

  openLogoPicker(input: HTMLInputElement): void {
    if (this.uploadingLogo() || this.isNew) return;
    input.click();
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const fiscalConfig = this.data.fiscalConfig;

    if (!file || !fiscalConfig) {
      return;
    }

    this.logoFileName = file.name;
    this.uploadingLogo.set(true);
    this.fiscalConfigService.uploadFiscalLogo(fiscalConfig.id, file).subscribe({
      next: () => {
        this.fiscalConfigService.getFiscalConfiguration(fiscalConfig.id).subscribe({
          next: (updatedConfig) => {
            this.data.fiscalConfig = updatedConfig;
            this.logoUrl = updatedConfig.logo || null;
            this.useAsSystemLogo = this.isEnabledFlag(updatedConfig.use_as_system_logo);
            this.logoSourceBlob = null;
            this.logoSourceKey = null;
            this.applyLogoMaskFromConfig(updatedConfig);
            this.uploadingLogo.set(false);
            if (this.useAsSystemLogo) {
              this.systemLogoService.refresh(true);
            }
            input.value = '';
            this.cdr.detectChanges();
            this.snackBar.openFromComponent(CustomSnackbarComponent, {
              data: { message: 'Logo subido correctamente', type: 'success' },
              duration: 3000
            });
          },
          error: (error) => {
            this.uploadingLogo.set(false);
            input.value = '';
            this.snackBar.openFromComponent(CustomSnackbarComponent, {
              data: { message: error.error?.message || 'Logo subido, pero no se pudo refrescar la vista', type: 'error' },
              duration: 4000
            });
          }
        });
      },
      error: (error) => {
        this.uploadingLogo.set(false);
        input.value = '';
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: error.error?.message || 'Error al subir logo', type: 'error' },
          duration: 5000
        });
      }
    });
  }

  onUseAsSystemLogoChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const fiscalConfig = this.data.fiscalConfig;
    const next = input.checked;

    if (!fiscalConfig || this.savingSystemLogo()) {
      input.checked = this.useAsSystemLogo;
      return;
    }

    if (next && !this.logoUrl) {
      input.checked = false;
      this.snackBar.openFromComponent(CustomSnackbarComponent, {
        data: { message: 'Sube un logo antes de usarlo como logo del sistema', type: 'error' },
        duration: 4000,
      });
      return;
    }

    this.savingSystemLogo.set(true);
    this.fiscalConfigService
      .updateFiscalConfiguration(fiscalConfig.id, { use_as_system_logo: next })
      .subscribe({
        next: (updated) => {
          this.useAsSystemLogo = this.isEnabledFlag(updated?.use_as_system_logo ?? next);
          input.checked = this.useAsSystemLogo;
          this.data.fiscalConfig = {
            ...fiscalConfig,
            ...updated,
            use_as_system_logo: this.useAsSystemLogo,
          };
          this.savingSystemLogo.set(false);
          this.systemLogoService.refresh(true);
          this.cdr.detectChanges();
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: {
              message: this.useAsSystemLogo
                ? 'Este logo se usa en el menú del sistema'
                : 'El menú vuelve a mostrar Pólux',
              type: 'success',
            },
            duration: 3000,
          });
        },
        error: (error) => {
          input.checked = this.useAsSystemLogo;
          this.savingSystemLogo.set(false);
          this.cdr.detectChanges();
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: {
              message: error.error?.message || 'No se pudo actualizar el logo del sistema',
              type: 'error',
            },
            duration: 4000,
          });
        },
      });
  }

  private isEnabledFlag(value: unknown): boolean {
    return value === true || value === 1 || value === '1' || value === 'true';
  }

  get logoMaskDirty(): boolean {
    const current = this.logoMaskEnabled && isBrandHex(this.logoMaskColor) ? this.logoMaskColor : null;
    return current !== this.persistedLogoMask;
  }

  onLogoMaskToggle(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!this.logoUrl || this.savingLogoMask()) {
      input.checked = this.logoMaskEnabled;
      return;
    }
    this.logoMaskEnabled = input.checked;
    if (this.logoMaskEnabled && !isBrandHex(this.logoMaskColor)) {
      this.logoMaskColor = '#ffffff';
      this.logoMaskText = '#ffffff';
    }
    void this.refreshMaskPreview();
    this.persistLogoMask(true);
  }

  onLogoMaskPicker(event: Event): void {
    const hex = String((event.target as HTMLInputElement).value || '').toLowerCase();
    if (!isBrandHex(hex)) {
      return;
    }
    this.logoMaskColor = hex;
    this.logoMaskText = hex;
    void this.refreshMaskPreview();
    this.scheduleMaskSave();
  }

  onLogoMaskText(value: string): void {
    const next = String(value ?? '').trim();
    this.logoMaskText = next;
    if (!isBrandHex(next)) {
      return;
    }
    const hex = next.toLowerCase();
    this.logoMaskText = hex;
    this.logoMaskColor = hex;
    void this.refreshMaskPreview();
    this.scheduleMaskSave();
  }

  private scheduleMaskSave(): void {
    if (this.maskSaveTimer) {
      clearTimeout(this.maskSaveTimer);
    }
    this.maskSaveTimer = setTimeout(() => this.persistLogoMask(false), 400);
  }

  private persistLogoMask(announce: boolean): void {
    const fiscalConfig = this.data.fiscalConfig;
    if (!fiscalConfig) {
      return;
    }
    const desired = this.logoMaskEnabled && isBrandHex(this.logoMaskColor) ? this.logoMaskColor : null;
    if (this.logoMaskEnabled && !desired) {
      return;
    }
    if (desired === this.persistedLogoMask) {
      return;
    }
    if (this.savingLogoMask()) {
      this.maskSaveQueued = true;
      return;
    }
    this.savingLogoMask.set(true);
    this.fiscalConfigService.updateFiscalConfiguration(fiscalConfig.id, { logo_mask_color: desired }).subscribe({
      next: (updated) => {
        this.persistedLogoMask = desired;
        this.data.fiscalConfig = {
          ...fiscalConfig,
          ...updated,
          logo_mask_color: desired,
        };
        this.savingLogoMask.set(false);
        if (this.useAsSystemLogo) {
          this.systemLogoService.refresh(true);
        }
        if (this.maskSaveQueued) {
          this.maskSaveQueued = false;
          this.persistLogoMask(announce);
          return;
        }
        if (announce) {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: { message: this.logoMaskSavedMessage(desired), type: 'success' },
            duration: 3000,
          });
        }
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.savingLogoMask.set(false);
        this.maskSaveQueued = false;
        this.logoMaskEnabled = !!this.persistedLogoMask;
        this.logoMaskColor = this.persistedLogoMask ?? '#ffffff';
        this.logoMaskText = this.logoMaskColor;
        void this.refreshMaskPreview();
        this.cdr.detectChanges();
        const raw = error?.error?.message;
        const message = Array.isArray(raw) ? raw[0] : raw;
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: message || 'No se pudo guardar la máscara del logo', type: 'error' },
          duration: 4000,
        });
      },
    });
  }

  private logoMaskSavedMessage(color: string | null): string {
    if (!color) {
      return this.useAsSystemLogo
        ? 'El logo del menú volvió a sus colores'
        : 'Se quitó la máscara de esta razón social';
    }
    return this.useAsSystemLogo
      ? 'El logo del menú ya usa esta máscara'
      : 'Máscara guardada. Se aplica cuando esta razón social es el logo del sistema';
  }

  private applyLogoMaskFromConfig(config: FiscalConfiguration): void {
    const stored = isBrandHex(config.logo_mask_color) ? String(config.logo_mask_color).toLowerCase() : null;
    this.persistedLogoMask = stored;
    this.logoMaskEnabled = !!stored;
    this.logoMaskColor = stored ?? '#ffffff';
    this.logoMaskText = this.logoMaskColor;
    void this.refreshMaskPreview();
  }

  private async refreshMaskPreview(): Promise<void> {
    const token = ++this.maskPreviewToken;
    const id = this.data.fiscalConfig?.id;
    if (!this.logoMaskEnabled || !id || !this.logoUrl) {
      this.logoMaskPreview = null;
      this.logoMaskSkipped = false;
      this.cdr.detectChanges();
      return;
    }
    try {
      const blob = await this.loadLogoBlob(id);
      if (token !== this.maskPreviewToken) {
        return;
      }
      const prepared = await this.systemLogoService.prepareMenuLogo(blob, this.logoMaskColor);
      if (token !== this.maskPreviewToken) {
        return;
      }
      this.logoMaskPreview = prepared.maskApplied ? prepared.dataUrl : null;
      this.logoMaskSkipped = !prepared.maskApplied;
    } catch {
      if (token !== this.maskPreviewToken) {
        return;
      }
      this.logoMaskPreview = null;
      this.logoMaskSkipped = false;
    }
    this.cdr.detectChanges();
  }

  private async loadLogoBlob(id: string): Promise<Blob> {
    if (this.logoSourceBlob && this.logoSourceKey === this.logoUrl) {
      return this.logoSourceBlob;
    }
    const blob = await firstValueFrom(this.fiscalConfigService.getFiscalLogoFile(id));
    this.logoSourceKey = this.logoUrl;
    this.logoSourceBlob = blob;
    return blob;
  }

  get brandGradient(): string {
    const { start, mid, end } = this.brandColors;
    return `linear-gradient(180deg, ${start} 0%, ${mid} 50%, ${end} 100%)`;
  }

  get brandDirty(): boolean {
    const gradient = (['start', 'mid', 'end'] as BrandNavStop[]).some(
      (stop) => this.brandColors[stop] !== this.persistedBrand[stop],
    );
    const bars = (['sales', 'cash'] as const).some((id) => this.desiredPosBar(id) !== this.persistedPosBars[id]);
    return gradient || bars;
  }

  get brandValid(): boolean {
    const menu = (['start', 'mid', 'end'] as BrandNavStop[]).every((stop) => isBrandHex(this.brandTexts[stop]));
    const bars = (['sales', 'cash'] as const).every(
      (id) => !this.posBarEnabled[id] || isBrandHex(this.posBarTexts[id]),
    );
    return menu && bars;
  }

  get brandHexError(): string | null {
    const broken = (['start', 'mid', 'end'] as BrandNavStop[]).some((stop) => {
      const value = this.brandTexts[stop].trim();
      return value.length >= 7 && !isBrandHex(value);
    });
    const barBroken = (['sales', 'cash'] as const).some((id) => {
      if (!this.posBarEnabled[id]) {
        return false;
      }
      const value = this.posBarTexts[id].trim();
      return value.length >= 7 && !isBrandHex(value);
    });
    return broken || barBroken ? 'Cada color lleva 6 dígitos, por ejemplo #1e1b4b.' : null;
  }

  get brandLooksLight(): boolean {
    const menu = (['start', 'mid', 'end'] as BrandNavStop[]).some(
      (stop) => brandHexLuminance(this.brandColors[stop]) > 0.4,
    );
    const bars = (['sales', 'cash'] as const).some(
      (id) => this.posBarEnabled[id] && brandHexLuminance(this.posBarColors[id]) > 0.4,
    );
    return menu || bars;
  }

  get canRestoreBrand(): boolean {
    const atDefault = (['start', 'mid', 'end'] as BrandNavStop[]).every(
      (stop) => this.brandColors[stop] === DEFAULT_BRAND_NAV_COLORS[stop],
    );
    return this.brandCustomized || !atDefault;
  }

  onBrandPicker(stop: BrandNavStop, event: Event): void {
    const hex = String((event.target as HTMLInputElement).value || '').toLowerCase();
    if (!isBrandHex(hex)) {
      return;
    }
    this.brandColors[stop] = hex;
    this.brandTexts[stop] = hex;
  }

  onBrandText(stop: BrandNavStop, value: string): void {
    const next = String(value ?? '').trim();
    this.brandTexts[stop] = next;
    if (!isBrandHex(next)) {
      return;
    }
    const hex = next.toLowerCase();
    this.brandTexts[stop] = hex;
    this.brandColors[stop] = hex;
  }

  saveBrandColors(): void {
    if (!this.brandValid || !this.brandDirty) {
      return;
    }
    this.persistBrand({
      brand_color_start: this.brandColors.start,
      brand_color_mid: this.brandColors.mid,
      brand_color_end: this.brandColors.end,
      pos_sales_bar_color: this.desiredPosBar('sales'),
      pos_cash_bar_color: this.desiredPosBar('cash'),
    });
  }

  onPosBarToggle(id: 'sales' | 'cash', event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.posBarEnabled[id] = checked;
    if (checked && !this.persistedPosBars[id]) {
      this.posBarColors[id] = this.brandColors.start;
      this.posBarTexts[id] = this.brandColors.start;
    }
  }

  onPosBarPicker(id: 'sales' | 'cash', event: Event): void {
    const hex = String((event.target as HTMLInputElement).value || '').toLowerCase();
    if (!isBrandHex(hex)) {
      return;
    }
    this.posBarColors[id] = hex;
    this.posBarTexts[id] = hex;
  }

  onPosBarText(id: 'sales' | 'cash', value: string): void {
    const next = String(value ?? '').trim();
    this.posBarTexts[id] = next;
    if (!isBrandHex(next)) {
      return;
    }
    const hex = next.toLowerCase();
    this.posBarTexts[id] = hex;
    this.posBarColors[id] = hex;
  }

  private desiredPosBar(id: 'sales' | 'cash'): string | null {
    return this.posBarEnabled[id] && isBrandHex(this.posBarColors[id]) ? this.posBarColors[id] : null;
  }

  restoreBrandColors(): void {
    this.persistBrand({
      brand_color_start: null,
      brand_color_mid: null,
      brand_color_end: null,
    });
  }

  private persistBrand(payload: {
    brand_color_start: string | null;
    brand_color_mid: string | null;
    brand_color_end: string | null;
    pos_sales_bar_color?: string | null;
    pos_cash_bar_color?: string | null;
  }): void {
    const fiscalConfig = this.data.fiscalConfig;
    if (!fiscalConfig || this.savingBrand()) {
      return;
    }
    this.savingBrand.set(true);
    this.fiscalConfigService.updateFiscalConfiguration(fiscalConfig.id, payload).subscribe({
      next: (updated) => {
        const next = { ...fiscalConfig, ...updated };
        this.data.fiscalConfig = next;
        this.applyBrandFromConfig(next);
        this.savingBrand.set(false);
        if (this.useAsSystemLogo) {
          this.systemBrand.apply({
            ...this.brandColors,
            posSales: this.desiredPosBar('sales'),
            posCash: this.desiredPosBar('cash'),
          });
          this.systemLogoService.refresh(true);
        }
        const restored = payload.brand_color_start === null;
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: {
            message: this.brandSavedMessage(restored),
            type: 'success',
          },
          duration: 3500,
        });
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.savingBrand.set(false);
        this.cdr.detectChanges();
        const raw = error?.error?.message;
        const message = Array.isArray(raw) ? raw[0] : raw;
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: {
            message: message || 'No se pudieron guardar los colores del menú',
            type: 'error',
          },
          duration: 4000,
        });
      },
    });
  }

  private brandSavedMessage(restored: boolean): string {
    if (restored) {
      return this.useAsSystemLogo
        ? 'El menú volvió a los colores de Pólux'
        : 'Se restauraron los colores de Pólux en esta razón social';
    }
    return this.useAsSystemLogo
      ? 'El menú ya usa estos colores'
      : 'Colores guardados. El menú los usa cuando esta razón social es el logo del sistema';
  }

  private applyBrandFromConfig(config: FiscalConfiguration): void {
    const colors: BrandNavColors = {
      start: normalizeBrandHex(config.brand_color_start, DEFAULT_BRAND_NAV_COLORS.start),
      mid: normalizeBrandHex(config.brand_color_mid, DEFAULT_BRAND_NAV_COLORS.mid),
      end: normalizeBrandHex(config.brand_color_end, DEFAULT_BRAND_NAV_COLORS.end),
    };
    this.brandColors = { ...colors };
    this.brandTexts = { ...colors };
    this.persistedBrand = { ...colors };
    this.brandCustomized = [config.brand_color_start, config.brand_color_mid, config.brand_color_end].some(
      (value) => isBrandHex(value),
    );
    this.applyPosBarsFromConfig(config);
  }

  private applyPosBarsFromConfig(config: FiscalConfiguration): void {
    const sales = isBrandHex(config.pos_sales_bar_color) ? String(config.pos_sales_bar_color).toLowerCase() : null;
    const cash = isBrandHex(config.pos_cash_bar_color) ? String(config.pos_cash_bar_color).toLowerCase() : null;
    this.persistedPosBars = { sales, cash };
    (['sales', 'cash'] as const).forEach((id) => {
      const stored = id === 'sales' ? sales : cash;
      this.posBarEnabled[id] = !!stored;
      this.posBarColors[id] = stored ?? this.brandColors.start;
      this.posBarTexts[id] = this.posBarColors[id];
    });
  }

  loadBranches(): void {
    if (!this.data.fiscalConfig) return;
    
    this.loadingBranches.set(true);
    this.branchService.getBranches(this.data.fiscalConfig.id).subscribe({
      next: (branches) => {
        this.branches.set(branches);
        this.loadingBranches.set(false);
        this.cdr.detectChanges();
      },
      error: (error) => {
        console.error('Error loading branches:', error);
        this.loadingBranches.set(false);
        this.cdr.detectChanges();
      }
    });
  }

  openBranchModal(branch?: Branch): void {
    if (!this.data.fiscalConfig) {
      this.snackBar.openFromComponent(CustomSnackbarComponent, {
        data: { message: 'Debes guardar la configuración fiscal antes de agregar sucursales', type: 'error' },
        duration: 3000
      });
      return;
    }

    const dialogRef = this.dialog.open(BranchModalComponent, {
      width: '860px',
      maxWidth: '96vw',
      data: {
        fiscalConfigId: this.data.fiscalConfig.id,
        branchId: branch?.id || null
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadBranches();
      }
    });
  }

  getWarehousesCount(branch: Branch): number {
    if (branch.warehouses_count != null) {
      return branch.warehouses_count;
    }
    return branch.warehouses?.length ?? 0;
  }

  getStatusLabel(status: number): string {
    return status === 1 ? 'Activo' : 'Inactivo';
  }

  getStatusClass(status: number): string {
    return status === 1 ? 'status-active' : 'status-inactive';
  }

  private initializeSelectConfigs(): void {
    this.personaTypeSelectConfig = {
      placeholder: 'Selecciona tipo de persona',
      data: this.personaTypeOptions,
      value: 'id',
      option: 'name',
      form_control: this.form.get('persona_type'),
      name_select: 'persona_type'
    };

    this.refreshFiscalRegimeSelect();

    this.statusSelectConfig = {
      placeholder: 'Selecciona status',
      data: this.statusOptions,
      value: 'id',
      option: 'name',
      form_control: this.form.get('status'),
      name_select: 'status'
    };
  }

  private createForm(): FormGroup {
    return this.fb.group({
      razon_social: ['', [Validators.required, Validators.minLength(2)]],
      rfc: ['', [Validators.required, Validators.pattern(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/)]],
      prefix: ['', [documentPrefixValidator()]],
      quotation_expiration_days: ['', [Validators.min(1), Validators.max(3650)]],
      advance_invoicing_enabled: [false],
      iva_enabled: [true],
      ieps_enabled: [true],
      multi_fiscal_transfers_enabled: [false],
      global_invoice_auto_enabled: [false],
      global_invoice_block_after_month: [false],
      global_invoice_hour: ['9'],
      global_invoice_timezone: ['America/Tijuana'],
      persona_type: ['Persona Moral', [Validators.required]],
      fiscal_regime: [''],
      digital_seal: [''],
      digital_seal_password: [''],
      private_key: [''],
      status: ['active']
    });
  }

  getFinkokRegistrationLabel(): string {
    if (this.data.fiscalConfig?.finkok_registration_status === 'registered') {
      return getFinkokRegistrationStatusLabel('registered');
    }
    if (this.finkokStatusResult?.exists_in_finkok) {
      return 'Verificado en Finkok';
    }
    return getFinkokRegistrationStatusLabel(this.data.fiscalConfig?.finkok_registration_status);
  }

  getFinkokRegistrationClass(): string {
    const status = this.data.fiscalConfig?.finkok_registration_status;
    if (status === 'registered') return 'finkok-badge--registered';
    if (this.finkokStatusResult?.exists_in_finkok) return 'finkok-badge--verified';
    if (status === 'failed') return 'finkok-badge--failed';
    return 'finkok-badge--pending';
  }

  getFinkokRegistrationError(): string | null {
    const error = this.data.fiscalConfig?.finkok_registration_error;
    if (!error) {
      return null;
    }

    if (this.data.fiscalConfig?.finkok_registration_status === 'registered') {
      return null;
    }

    if (this.finkokStatusResult?.exists_in_finkok) {
      return null;
    }

    const currentRfc = String(this.form.get('rfc')?.value || '').trim().toUpperCase();
    if (currentRfc && !error.toUpperCase().includes(currentRfc)) {
      return null;
    }

    return error;
  }

  onFinkokEnvironmentChange(): void {
    this.finkokStatusResult = null;
  }

  openCerPicker(input: HTMLInputElement): void {
    input.click();
  }

  openKeyPicker(input: HTMLInputElement): void {
    input.click();
  }

  async onDigitalSealSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    await this.applyCerFile(file, input);
  }

  /** Lee el .cer (de selector o arrastrado) y lo deja en el formulario en base64. */
  private async applyCerFile(file: File, input: HTMLInputElement | null): Promise<void> {
    if (!isCerFile(file)) {
      this.snackBar.openFromComponent(CustomSnackbarComponent, {
        data: { message: 'Selecciona un archivo .cer válido', type: 'error' },
        duration: 4000,
      });
      if (input) input.value = '';
      return;
    }

    try {
      const base64 = await fileToBase64(file);
      this.form.patchValue({ digital_seal: base64 });
      this.digitalSealFileName = file.name;
      this.hasDigitalSealStored = false;
      this.cdr.detectChanges();
    } catch {
      this.snackBar.openFromComponent(CustomSnackbarComponent, {
        data: { message: 'No se pudo leer el archivo .cer', type: 'error' },
        duration: 4000,
      });
      if (input) input.value = '';
    }
  }

  async onPrivateKeySelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    await this.applyKeyFile(file, input);
  }

  /** Lee la llave privada (de selector o arrastrada) y la deja en el formulario en base64. */
  private async applyKeyFile(file: File, input: HTMLInputElement | null): Promise<void> {
    if (!isKeyFile(file)) {
      this.snackBar.openFromComponent(CustomSnackbarComponent, {
        data: { message: 'Selecciona un archivo .key o .pem válido', type: 'error' },
        duration: 4000,
      });
      if (input) input.value = '';
      return;
    }

    try {
      const base64 = await fileToBase64(file);
      this.form.patchValue({ private_key: base64 });
      this.privateKeyFileName = file.name;
      this.hasPrivateKeyStored = false;
      this.cdr.detectChanges();
    } catch {
      this.snackBar.openFromComponent(CustomSnackbarComponent, {
        data: { message: 'No se pudo leer el archivo de llave privada', type: 'error' },
        duration: 4000,
      });
      if (input) input.value = '';
    }
  }

  // ---------- Arrastrar y soltar CSD ----------
  onCsdDragOver(kind: 'cer' | 'key', event: DragEvent): void {
    event.preventDefault();
    if (this.dragOver() !== kind) this.dragOver.set(kind);
  }

  onCsdDragLeave(kind: 'cer' | 'key'): void {
    if (this.dragOver() === kind) this.dragOver.set(null);
  }

  async onCsdDrop(kind: 'cer' | 'key', event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragOver.set(null);
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    if (kind === 'cer') {
      await this.applyCerFile(file, null);
    } else {
      await this.applyKeyFile(file, null);
    }
  }

  setActiveTab(tab: FiscalModalTab): void {
    this.activeTab.set(tab);
  }

  /** Punto rojo en la pestaña con campos tocados inválidos. */
  tabHasErrors(tab: FiscalModalTab): boolean {
    const fields: Record<string, string[]> = {
      configuracion: ['razon_social', 'rfc', 'prefix', 'persona_type'],
      cotizaciones: ['quotation_expiration_days'],
    };
    return (fields[tab] ?? []).some((name) => {
      const control = this.form.get(name);
      return !!control && control.invalid && control.touched;
    });
  }

  /** Estado del CSD para el resumen: completo / incompleto / sin sello. */
  csdSummary(): { label: string; tone: 'good' | 'warn' | 'bad' } {
    const value = this.form.getRawValue();
    const parts = [
      !!this.digitalSealFileName || this.hasDigitalSealStored,
      !!this.privateKeyFileName || this.hasPrivateKeyStored,
      !!String(value.digital_seal_password || '').trim() || this.hasDigitalSealPasswordStored,
    ].filter(Boolean).length;
    if (parts === 3) return { label: 'CSD completo', tone: 'good' };
    return parts ? { label: 'CSD incompleto', tone: 'warn' } : { label: 'Sin CSD', tone: 'bad' };
  }

  finkokTone(): 'good' | 'info' | 'bad' | 'neutral' {
    const cls = this.getFinkokRegistrationClass();
    if (cls === 'finkok-badge--registered') return 'good';
    if (cls === 'finkok-badge--verified') return 'info';
    if (cls === 'finkok-badge--failed') return 'bad';
    return 'neutral';
  }

  branchAddress(branch: Branch): string {
    return [branch.address, branch.city, branch.state].filter((part) => !!String(part || '').trim()).join(', ') || 'Sin dirección';
  }

  branchStatusTone(status: number): 'good' | 'neutral' {
    return Number(status) === 1 ? 'good' : 'neutral';
  }

  private buildSavePayload(): CreateFiscalConfigurationDto {
    const formValue = this.form.getRawValue();
    const payload: CreateFiscalConfigurationDto = {
      razon_social: String(formValue.razon_social).trim(),
      rfc: String(formValue.rfc).trim().toUpperCase(),
      prefix: normalizeDocumentPrefix(formValue.prefix),
      quotation_expiration_days: this.normalizeExpirationDays(formValue.quotation_expiration_days),
      advance_invoicing_enabled: !!formValue.advance_invoicing_enabled,
      iva_enabled: !!formValue.iva_enabled,
      ieps_enabled: !!formValue.ieps_enabled,
      multi_fiscal_transfers_enabled: !!formValue.multi_fiscal_transfers_enabled,
      global_invoice_auto_enabled: !!formValue.global_invoice_auto_enabled,
      global_invoice_block_after_month: !!formValue.global_invoice_block_after_month,
      global_invoice_hour: Number(formValue.global_invoice_hour),
      global_invoice_timezone: String(formValue.global_invoice_timezone || 'America/Tijuana'),
      persona_type: formValue.persona_type,
      fiscal_regime: formValue.fiscal_regime || undefined,
      status: formValue.status,
    };

    const digitalSeal = String(formValue.digital_seal || '').trim();
    const privateKey = String(formValue.private_key || '').trim();
    const password = String(formValue.digital_seal_password || '').trim();

    if (digitalSeal) {
      payload.digital_seal = digitalSeal;
    }
    if (privateKey) {
      payload.private_key = privateKey;
    }
    if (password) {
      payload.digital_seal_password = password;
    }

    return payload;
  }

  private normalizeExpirationDays(value: unknown): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const days = Number(value);
    if (!Number.isFinite(days) || days <= 0) {
      return null;
    }
    return Math.trunc(days);
  }

  checkFinkokStatus(): void {
    const config = this.data.fiscalConfig;
    if (!config?.id || this.finkokStatusLoading) return;

    this.finkokStatusLoading = true;
    this.finkokStatusResult = null;

    this.fiscalConfigService.getFinkokStatus(config.id, this.finkokEnvironment).subscribe({
      next: (result) => {
        this.finkokStatusResult = result;

        if (this.data.fiscalConfig) {
          if (result.exists_in_finkok) {
            this.data.fiscalConfig.finkok_registration_error = null;
          }
          if (result.finkok_registration_status) {
            this.data.fiscalConfig.finkok_registration_status = result.finkok_registration_status;
          }
        }

        this.finkokStatusLoading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.finkokStatusLoading = false;
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: error.error?.message || 'Error al consultar Finkok', type: 'error' },
          duration: 5000,
        });
        this.cdr.detectChanges();
      },
    });
  }

  linkFinkok(): void {
    this.registerFinkok('link_only');
  }

  registerInFinkok(): void {
    if (!this.hasStoredCsdForFinkokAlta()) {
      this.snackBar.openFromComponent(CustomSnackbarComponent, {
        data: {
          message: 'Guarda el CSD (.cer, .key y contraseña) en la razón antes de registrar en Finkok.',
          type: 'error',
        },
        duration: 6000,
      });
      return;
    }
    this.registerFinkok('add');
  }

  get isFinkokRfcInPortal(): boolean {
    return this.finkokStatusResult?.exists_in_finkok === true;
  }

  private hasStoredCsdForFinkokAlta(): boolean {
    const formValue = this.form.getRawValue();
    const hasCer = this.hasDigitalSealStored || !!String(formValue.digital_seal || '').trim();
    const hasKey = this.hasPrivateKeyStored || !!String(formValue.private_key || '').trim();
    const hasPassword =
      this.hasDigitalSealPasswordStored || !!String(formValue.digital_seal_password || '').trim();
    return hasCer && hasKey && hasPassword;
  }

  private registerFinkok(mode: 'add' | 'link_only'): void {
    const configId = this.data.fiscalConfig?.id;
    if (this.finkokRegisterLoading || !this.canUpdateFinkok) return;
    if (!configId) {
      this.snackBar.openFromComponent(CustomSnackbarComponent, {
        data: {
          message: 'No se encontró el id de la razón. Cierra el modal y ábrelo de nuevo.',
          type: 'error',
        },
        duration: 6000,
      });
      return;
    }

    this.finkokRegisterLoading = true;
    this.finkokRegisterMode = mode;

    this.fiscalConfigService
      .registerFinkok(configId, {
        mode,
        environment: this.finkokEnvironment,
      })
      .pipe(
        finalize(() => {
          this.finkokRegisterLoading = false;
          this.finkokRegisterMode = null;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (updated) => {
          this.mergeFiscalConfig(updated);
          this.finkokStatusResult = null;
          const registered = this.data.fiscalConfig?.finkok_registration_status === 'registered';
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: {
              message: registered
                ? 'Razón emisora registrada / vinculada con Finkok correctamente'
                : mode === 'link_only'
                  ? 'El RFC aún no está en Finkok. Usa Registrar en Finkok para darlo de alta.'
                  : 'Operación completada. El badge sigue pendiente; verifica o vuelve a registrar.',
              type: registered ? 'success' : 'warning',
            },
            duration: registered ? 4000 : 8000,
          });
        },
        error: (error) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: {
              message: resolveHttpErrorMessage(error, 'Error al registrar en Finkok'),
              type: 'error',
            },
            duration: 6000,
          });
        },
      });
  }

  private mergeFiscalConfig(updated: FiscalConfiguration): void {
    const current = this.data.fiscalConfig;
    if (!current) {
      this.data.fiscalConfig = updated;
      return;
    }
    this.data.fiscalConfig = {
      ...current,
      ...updated,
      id: updated?.id || current.id,
    };
  }

  save() {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    const payload = this.buildSavePayload();

    if (this.isNew) {
      this.fiscalConfigService.createFiscalConfiguration(payload).subscribe({
        next: (config) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: { message: 'Configuración fiscal creada correctamente', type: 'success' },
            duration: 3000
          });
          this.saving.set(false);
          this.dialogRef.close(config);
        },
        error: (error) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: { message: resolveHttpErrorMessage(error, 'Error al crear configuración fiscal'), type: 'error' },
            duration: 5000
          });
          this.saving.set(false);
        }
      });
    } else {
      this.fiscalConfigService.updateFiscalConfiguration(this.data.fiscalConfig!.id, payload).subscribe({
        next: (config) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: { message: 'Configuración fiscal actualizada correctamente', type: 'success' },
            duration: 3000
          });
          this.saving.set(false);
          this.data.fiscalConfig = config;
          this.applyFiscalConfigToForm(config);
          this.digitalSealFileName = null;
          this.privateKeyFileName = null;
          this.dialogRef.close(config);
        },
        error: (error) => {
          this.snackBar.openFromComponent(CustomSnackbarComponent, {
            data: { message: resolveHttpErrorMessage(error, 'Error al actualizar configuración fiscal'), type: 'error' },
            duration: 5000
          });
          this.saving.set(false);
        }
      });
    }
  }

  close() {
    this.dialogRef.close();
  }

  onPrefixBlur(): void {
    uppercasePrefixControl(this.form.get('prefix'));
  }

  onPersonaTypeChange(event: any): void {
    this.form.get('persona_type')?.setValue(event.value, { emitEvent: false });
    const allowed = fiscalRegimesForPersona(event.value);
    const current = this.form.get('fiscal_regime')?.value;
    if (current && !allowed.some((regime) => regime.id === current)) {
      this.form.get('fiscal_regime')?.setValue('', { emitEvent: false });
    }
    this.refreshFiscalRegimeSelect();
  }

  private refreshFiscalRegimeSelect(): void {
    const persona = this.form.get('persona_type')?.value;
    const allowed = fiscalRegimesForPersona(persona);
    const current = String(this.form.get('fiscal_regime')?.value || '');
    const data = current && !allowed.some((regime) => regime.id === current)
      ? [{ id: current, name: `${current} - Régimen guardado`, appliesTo: 'both' as const }, ...allowed]
      : allowed;
    this.fiscalRegimes = data;
    this.fiscalRegimeSelectConfig = {
      placeholder: 'Selecciona un régimen fiscal',
      data,
      value: 'id',
      option: 'name',
      form_control: this.form.get('fiscal_regime'),
      name_select: 'fiscal_regime',
    };
  }

  onFiscalRegimeChange(event: any): void {
    this.form.get('fiscal_regime')?.setValue(event.value, { emitEvent: false });
  }

  onStatusChange(event: any): void {
    this.form.get('status')?.setValue(event.value, { emitEvent: false });
  }
}
