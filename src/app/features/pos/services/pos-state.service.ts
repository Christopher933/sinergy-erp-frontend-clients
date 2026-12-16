import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { SUBMODULES } from '../../../core/config/submodules';
import {
  CurrentDailyShiftResponse,
  PosDailyShiftDetail,
  UnclosedShiftAlert,
  dailyShiftIsOpen,
  dailyShiftMatchesBranch,
  normalizeDailyShiftDetail,
  unclosedAlertFromShift,
} from '../models/pos-daily-shift.model';

export interface PosSellerUser {
  id: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  pos_user_code?: number | null;
}

const SELLER_STORAGE_KEY = 'pos_active_seller';
/** Venta directa: el vendedor sobrevive a cerrar la app o recargar (una sola terminal por tienda). */
const DIRECT_SALE_SELLER_KEY = 'pos_direct_sale_seller';
const CASHIER_STORAGE_KEY = 'pos_active_cashier';

/** Vendedor/cajero guardado en la pestaña junto con la organización a la que pertenece. */
interface StoredPosPerson {
  organization_id: string | null;
  person: PosSellerUser;
}

@Injectable({ providedIn: 'root' })
export class PosStateService {
  dailyShift = signal<PosDailyShiftDetail | null>(null);
  unclosedShiftAlert = signal<UnclosedShiftAlert | null>(null);
  /** Organización de la sesión; el vendedor/cajero guardado solo vale para ella. */
  private organizationId: string | null = null;
  seller = signal<PosSellerUser | null>(this.readStoredSeller());
  cashier = signal<PosSellerUser | null>(this.readStoredCashier());
  fiscalConfigurationId = signal<string | null>(null);
  checkingShift = signal(false);

  // AuthService depende de este servicio: se pide al usarlo (no en el constructor) para no hacer un ciclo.
  private readonly injector = inject(Injector);
  /** Venta directa (submódulo): sin caja ni cortes; Registrar venta cobra en efectivo e imprime. */
  isDirectSale(): boolean {
    return this.injector.get(AuthService).hasFeature(SUBMODULES.posDirectSale);
  }

  readonly hasOpenShiftRecord = computed(() => dailyShiftIsOpen(this.dailyShift()));
  readonly requiresPreviousClose = computed(() => !this.isDirectSale() && !!this.unclosedShiftAlert());
  // Venta directa: el corte se maneja solo en el servidor; para la pantalla siempre está abierto.
  readonly shiftOpen = computed(
    () => this.isDirectSale() || (this.hasOpenShiftRecord() && !this.requiresPreviousClose())
  );
  readonly canCaptureSales = computed(() => !!this.seller());
  readonly needsSellerCode = computed(() => !this.seller());
  readonly salesQueueMode = computed(() => !this.shiftOpen());

  applyCurrentDailyShift(
    response: CurrentDailyShiftResponse,
    _billingBranchId?: string | null
  ): PosDailyShiftDetail | null {
    const openShift =
      response.daily_shift && dailyShiftIsOpen(response.daily_shift)
        ? response.daily_shift
        : null;
    const shift =
      openShift && dailyShiftMatchesBranch(openShift, _billingBranchId) ? openShift : null;

    this.setDailyShift(shift);

    const alert = shift
      ? response.unclosed_shift_alert ??
        (response.requires_previous_close || shift.is_previous_day
          ? unclosedAlertFromShift(shift)
          : null)
      : null;
    this.unclosedShiftAlert.set(alert);
    return shift;
  }

  setDailyShift(shift: PosDailyShiftDetail | null): void {
    const normalized = shift ? normalizeDailyShiftDetail(shift) : null;
    this.dailyShift.set(normalized);
    if (normalized?.billing_branch) {
      const branch = normalized.billing_branch as {
        fiscal_configuration_id?: string;
        fiscal_configuration?: { id?: string };
      };
      const fiscalId =
        branch.fiscal_configuration_id ?? branch.fiscal_configuration?.id ?? null;
      if (fiscalId) {
        this.fiscalConfigurationId.set(String(fiscalId));
      }
    }
    this.syncUnclosedAlert(normalized);
  }

  setUnclosedShiftAlert(alert: UnclosedShiftAlert | null): void {
    this.unclosedShiftAlert.set(alert);
  }

  /**
   * Fija la organización de la sesión (login, cambio de organización o cierre de sesión).
   * Si el vendedor o cajero guardado es de otra organización se olvida: si no, el POS mandaría
   * un vendedor ajeno y el servidor responde «Vendedor no válido para venta POS».
   */
  bindOrganization(organizationId: string | null): void {
    const next = organizationId || null;
    const sellerOrg = this.readStoredEntry(SELLER_STORAGE_KEY)?.organization_id ?? null;
    const cashierOrg = this.readStoredEntry(CASHIER_STORAGE_KEY)?.organization_id ?? null;
    const changed = this.organizationId !== null && this.organizationId !== next;
    this.organizationId = next;
    if (changed || !next || (this.seller() && sellerOrg !== next)) {
      this.clearSeller();
    }
    if (changed || !next || (this.cashier() && cashierOrg !== next)) {
      this.clearCashier();
    }
    if (changed || !next) {
      this.dailyShift.set(null);
      this.unclosedShiftAlert.set(null);
      this.fiscalConfigurationId.set(null);
    }
  }

  setSeller(seller: PosSellerUser | null): void {
    this.seller.set(seller);
    if (seller) {
      const entry = this.serializePerson(seller);
      sessionStorage.setItem(SELLER_STORAGE_KEY, entry);
      if (this.isDirectSale()) localStorage.setItem(DIRECT_SALE_SELLER_KEY, entry);
    } else {
      sessionStorage.removeItem(SELLER_STORAGE_KEY);
      localStorage.removeItem(DIRECT_SALE_SELLER_KEY);
    }
  }

  clearSeller(): void {
    this.setSeller(null);
  }

  setCashier(cashier: PosSellerUser | null): void {
    this.cashier.set(cashier);
    if (cashier) {
      sessionStorage.setItem(CASHIER_STORAGE_KEY, this.serializePerson(cashier));
    } else {
      sessionStorage.removeItem(CASHIER_STORAGE_KEY);
    }
  }

  clearCashier(): void {
    this.setCashier(null);
  }

  clearAll(): void {
    this.dailyShift.set(null);
    this.unclosedShiftAlert.set(null);
    this.clearSeller();
    this.clearCashier();
    this.fiscalConfigurationId.set(null);
  }

  cashierDisplayName(): string {
    return this.personDisplayName(this.cashier());
  }

  sellerDisplayName(): string {
    return this.personDisplayName(this.seller());
  }

  private personDisplayName(person: PosSellerUser | null): string {
    if (!person) {
      return '';
    }
    const name = `${person.first_name ?? ''} ${person.last_name ?? ''}`.trim();
    return name || person.email || (person.pos_user_code ? `Código ${person.pos_user_code}` : '');
  }

  private syncUnclosedAlert(shift: PosDailyShiftDetail | null): void {
    if (!dailyShiftIsOpen(shift) || !shift) {
      this.unclosedShiftAlert.set(null);
      return;
    }

    const current = this.unclosedShiftAlert();
    if (current?.daily_shift_id === shift.id) {
      return;
    }

    if (shift.is_previous_day) {
      this.unclosedShiftAlert.set(unclosedAlertFromShift(shift));
      return;
    }

    this.unclosedShiftAlert.set(null);
  }

  private readStoredSeller(): PosSellerUser | null {
    return this.readStoredPerson(SELLER_STORAGE_KEY);
  }

  private readStoredCashier(): PosSellerUser | null {
    return this.readStoredPerson(CASHIER_STORAGE_KEY);
  }

  private readStoredPerson(key: string): PosSellerUser | null {
    return this.readStoredEntry(key)?.person ?? null;
  }

  private serializePerson(person: PosSellerUser): string {
    const entry: StoredPosPerson = { organization_id: this.organizationId, person };
    return JSON.stringify(entry);
  }

  /** Lee lo guardado; el formato viejo (sin organización) cuenta como de organización desconocida. */
  private readStoredEntry(key: string): StoredPosPerson | null {
    try {
      // El vendedor de venta directa se guarda también en localStorage (ver DIRECT_SALE_SELLER_KEY).
      const raw =
        sessionStorage.getItem(key) ??
        (key === SELLER_STORAGE_KEY ? localStorage.getItem(DIRECT_SALE_SELLER_KEY) : null);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<StoredPosPerson> & PosSellerUser;
      if (parsed && typeof parsed === 'object' && 'person' in parsed && parsed.person) {
        return { organization_id: parsed.organization_id ?? null, person: parsed.person as PosSellerUser };
      }
      return parsed?.id ? { organization_id: null, person: parsed as PosSellerUser } : null;
    } catch {
      return null;
    }
  }
}
