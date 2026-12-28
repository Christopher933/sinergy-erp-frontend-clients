  import { Injectable, inject, signal } from '@angular/core';
  import { HttpClient } from '@angular/common/http';
  import { Observable, BehaviorSubject, of } from 'rxjs';
  import { map, tap } from 'rxjs/operators';
  import { jwtDecode } from 'jwt-decode';
  import { ActivatedRoute, Router } from '@angular/router';
  import { environment } from '../../../environments/environment';
  import { isCostaCampestreDivino, isMadereriaZonaNorte, isVerduleria } from '../config/organizations.constants';
  import { SETTINGS_PERMISSIONS } from '../config/permissions.config';
  import { defaultListLocation } from '../utils/default-list-fiscal.util';
  import { PosStateService } from '../../features/pos/services/pos-state.service';


  @Injectable({
    providedIn: 'root',
  })
  export class AuthService {
    api = environment.api;

    user_info: UserInfoI;
    name_token = 'sinergy_erp_token'
    user_profile_key = 'sinergy_erp_user_profile'
    private readonly posActiveBranchKey = 'pos_billing_branch_id'
    token: string;
    permissions$ = new BehaviorSubject<Set<string>>(new Set());
    /** Cambia cada vez que se aplica la sesión (sucursal activa, sucursales asignadas). */
    readonly sessionTick = signal(0);

    /** Skip /auth/refresh briefly after login so refresh doesn't overwrite a fresh token. */
    private freshLoginUntil = 0;
    private readonly freshLoginGraceMs = 15_000;

    private posProfileLoaded = false;



    /** Estado del POS (vendedor/cajero de la pestaña); se limpia al cambiar de organización. */
    private readonly posState = inject(PosStateService);

    constructor(private router: Router, public http: HttpClient, public activated_route: ActivatedRoute) {
      this.BuildTokensToInit();
      this.posState.bindOrganization(this.user_info?.tenant_id ?? null);
    }


    BuildTokensToInit() {
      if (localStorage.getItem(this.name_token)) {
        this.user_info = jwtDecode(localStorage.getItem(this.name_token) || '{}');
        // console.log(this.user_info);
        this.token = localStorage.getItem(this.name_token) || '';
        
        // Extract and set permissions from stored token
        const permissions = this.decodeJWT(this.token);
        this.setPermissions(permissions);
        
        // Log permissions_version from token
        console.log('=== TOKEN INFO ===');
        console.log('permissions_version:', this.user_info.permissions_version);
        console.log('Total permissions:', permissions.length);
        this.restoreSessionUser();
      } else {
        localStorage.removeItem(this.name_token);
        // Clear permissions if no token
        this.permissions$.next(new Set());
      }
    }

    /** Clears session and sends user to login when they have no accessible modules. */
    redirectToLoginNoAccess(): void {
      this.clearSession();
      void this.router.navigate(['/login'], {
        queryParams: { reason: 'no-access' },
        replaceUrl: true
      });
    }

    logout() {
      this.clearSession();
      this.router.navigate(['/login']);
    }

    /** Clears in-memory session state and removes the stored token. */
    clearSession(): void {
      this.token = '';
      this.user_info = null as any;
      localStorage.removeItem(this.name_token);
      localStorage.removeItem(this.user_profile_key);
      localStorage.removeItem(this.posActiveBranchKey);
      sessionStorage.removeItem('pos_branch_session_confirmed');
      this.permissions$.next(new Set());
      this.resetPosProfileCache();
      this.posState.bindOrganization(null);
    }

    /** True right after login — avoid calling /auth/refresh over the new token. */
    isWithinFreshLoginGrace(): boolean {
      return Date.now() < this.freshLoginUntil;
    }

    /**
     * Logs JWT claims for debugging permission sync issues.
     * If permissions here are stale right after login, the bug is in POST /auth/login (backend).
     */
    logTokenDiagnostics(source: string): void {
      if (!this.token) {
        console.warn(`[JWT ${source}] No hay token`);
        return;
      }

      const decoded = jwtDecode<any>(this.token);
      const flatPermissions = this.decodeJWT(this.token);

      console.group(`=== JWT DIAGNOSTICS [${source}] ===`);
      console.log('user:', decoded.email || decoded.sub);
      console.log('permissions_version:', decoded.permissions_version);
      console.log('permissionCount (claim):', decoded.permissionCount);
      console.log('roles:', decoded.roles);
      console.log('permissions raw type:', Array.isArray(decoded.permissions) ? 'array' : typeof decoded.permissions);
      console.log('permissions flat count:', flatPermissions.length);
      console.log('permissions sample:', flatPermissions.slice(0, 15));
      console.groupEnd();
    }

    /** Re-reads token from localStorage (e.g. another tab updated it). */
    reloadFromStorage(): void {
      const storedToken = localStorage.getItem(this.name_token);
      if (storedToken) {
        this.setToken(storedToken);
      } else {
        this.clearSession();
      }
    }

    /**
     * Refresh the authentication token when permissions have changed.
     * Calls POST /auth/refresh with current token to get a new token with updated permissions.
     * 
     * @returns Observable with the refresh response containing new access_token and user info
     */
    refresh(): Observable<any> {
      return new Observable(observer => {
        this.http.post(`${this.api}/auth/refresh`, {}).subscribe(
          (response: any) => {
            console.log('=== AUTH SERVICE - REFRESH ===');
            console.log('Token refreshed due to permission changes');

            const { token, profile } = this.parseAuthResponse(response);

            if (token) {
              this.setToken(token);
              this.logTokenDiagnostics('REFRESH');
            } else {
              console.warn('[AuthService] Refresh response did not include a token');
            }

            if (profile) {
              this.applySessionUser(profile);
            } else {
              this.mergePosClaimsFromUserInfo();
            }
            
            observer.next(response);
            observer.complete();
          },
          (error) => {
            console.error('Error refreshing token:', error);
            observer.error(error);
          }
        );
      });
    }

    /**
     * Set a new authentication token and update permissions.
     * 
     * @param token - The new JWT token to store
     */
    setToken(token: string, fromLogin = false): void {
      localStorage.setItem(this.name_token, token);
      this.token = token;
      this.user_info = jwtDecode(token);
      this.posState.bindOrganization(this.user_info?.tenant_id ?? null);
      
      if (fromLogin) {
        this.freshLoginUntil = Date.now() + this.freshLoginGraceMs;
        localStorage.removeItem(this.user_profile_key);
      }

      // Decode and set new permissions
      const permissions = this.decodeJWT(token);
      this.setPermissions(permissions);

      if (!fromLogin) {
        this.restoreSessionUser();
      }

      this.mergePosClaimsFromUserInfo();
      
      // Log new permissions_version
      console.log('=== TOKEN UPDATED ===');
      console.log('New permissions_version:', this.user_info.permissions_version);
      console.log('New total permissions:', permissions.length);
    }

    login(data: any): Observable<any> {
      return new Observable(observer => {
        this.http.post(`${this.api}/auth/login`, data).subscribe(
          (response: any) => {
            console.log('=== AUTH SERVICE - LOGIN ===');
            console.log('Response completo:', response);

            const { token, profile } = this.parseAuthResponse(response);

            if (token) {
              this.setToken(token, true);
              if (profile) {
                this.applySessionUser(profile);
              } else {
                this.mergePosClaimsFromUserInfo();
              }
              this.logTokenDiagnostics('LOGIN');
              console.log('[AuthService] Perfil POS tras login:', {
                is_pos_user: this.user_info?.is_pos_user,
                pos_user_type: this.user_info?.pos_user_type,
                pos_can_sell: this.user_info?.pos_can_sell,
                pos_can_collect: this.user_info?.pos_can_collect,
                is_manager: this.user_info?.is_manager,
                is_crm_admin: this.user_info?.is_crm_admin,
                billing_branch_id: this.user_info?.billing_branch_id,
                fiscal_configuration_id: this.user_info?.fiscal_configuration_id,
                assigned_warehouses: this.user_info?.assigned_warehouses?.length ?? 0,
                route: this.resolvePostLoginRoute(),
              });
            } else {
              console.warn('No se encontró token en la respuesta');
            }
            
            observer.next(response);
            observer.complete();
          },
          (error) => {
            console.error('Error en login:', error);
            observer.error(error);
          }
        );
      });
    }

    setPassword(data: any): Observable<any> {
      return this.http.post(this.api + '/auth/user/login', data);
    }

    /**
     * Set permissions from a string array and normalize them to lowercase entity:PascalCase action format.
     * Updates the permissions$ observable with the normalized Set.
     * 
     * @param permissions - Array of permission strings in format "entity:Action"
     * 
     * Example normalization:
     * - "Customers:Create" → "customers:Create"
     * - "CUSTOMERS:CREATE" → "customers:Create"
     * - "customers:Create" → "customers:Create"
     */
    setPermissions(permissions: string[]): void {
      const normalizedPermissions = new Set<string>();
      
      if (Array.isArray(permissions)) {
        permissions.forEach(permission => {
          const normalized = this.normalizePermission(permission);
          normalizedPermissions.add(normalized);
        });
      }
      
      this.permissions$.next(normalizedPermissions);
    }

    /**
     * Normalize a permission string to lowercase entity:PascalCase action format.
     * Also converts underscores to camelCase (e.g., View_Menu -> ViewMenu)
     * 
     * @param permission - Permission string in format "entity:Action" or "entity:Action_Name"
     * @returns Normalized permission string
     */
    private normalizePermission(permission: string): string {
      if (!permission || typeof permission !== 'string') {
        return permission;
      }
      
      const parts = permission.split(':');
      if (parts.length < 2) {
        return permission;
      }

      const entity = parts[0].toLowerCase();
      const normalizedParts = parts.slice(1).map((part) => {
        if (part.includes('_')) {
          return part
            .split('_')
            .map((word, index) => {
              if (index === 0) {
                return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
              }
              return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
            })
            .join('');
        }
        return part.charAt(0).toUpperCase() + part.slice(1);
      });

      return `${entity}:${normalizedParts.join(':')}`;
    }

    /**
     * Permiso entity:Action. El JWT ya viene filtrado por módulos de ESTA organización.
     * Admin tiene todas las acciones de esos módulos, no de módulos de otras organizaciones.
     */
    /** ¿Está prendido este submódulo para la organización de la sesión? (ver core/config/submodules.ts) */
    hasFeature(code: string): boolean {
      return Array.isArray(this.user_info?.features) && this.user_info.features.includes(code);
    }

    /**
     * Venta directa en POS: submódulo pos_direct_sale prendido y la sucursal activa no usa
     * Ventas y Caja (sucursal sin la bandera = venta directa, como antes).
     */
    isPosDirectSale(): boolean {
      this.sessionTick();
      if (!this.hasFeature('pos_direct_sale')) return false; // SUBMODULES.posDirectSale
      const branchId = this.getBillingBranchId();
      const branch = this.getAssignedBranches().find((row) => row.id === branchId);
      return branch?.pos_direct_sale !== false;
    }

    hasPermission(permission: string): boolean {
      if (!permission || typeof permission !== 'string') {
        return false;
      }
      if (this.hasGrantedPermission(permission)) {
        return true;
      }
      if (!this.hasAdminRole()) {
        return false;
      }
      return this.hasGrantedEntity(permission);
    }

    /**
     * Permiso presente en el JWT (módulos habilitados de la organización).
     */
    hasGrantedPermission(permission: string): boolean {
      if (!permission || typeof permission !== 'string') {
        return false;
      }

      const granted = this.permissions$.getValue();
      return this.permissionAliases(this.normalizePermission(permission)).some((alias) =>
        granted.has(alias),
      );
    }

    /**
     * Vendor y vendors son la misma entidad en el token.
     * «Ver proveedores» llega como vendor:Read y el menú histórico pide vendors:ViewMenu.
     */
    private permissionAliases(normalized: string): string[] {
      const aliases = [normalized];
      const colon = normalized.indexOf(':');
      if (colon <= 0) {
        return aliases;
      }
      const entity = normalized.slice(0, colon);
      const action = normalized.slice(colon);
      const pairs: Record<string, string> = {
        vendor: 'vendors',
        vendors: 'vendor',
      };
      const other = pairs[entity];
      if (other) {
        aliases.push(`${other}${action}`);
      }
      return aliases;
    }

    /**
     * Admin de esta organización: cualquier acción si el JWT ya trae esa entidad.
     */
    private hasGrantedEntity(permission: string): boolean {
      const normalized = this.normalizePermission(permission);
      const colon = normalized.indexOf(':');
      if (colon <= 0) {
        return false;
      }
      const prefix = normalized.slice(0, colon + 1);
      for (const granted of this.permissions$.getValue()) {
        if (granted.startsWith(prefix)) {
          return true;
        }
      }
      return false;
    }

    /**
     * La organización tiene este módulo: el JWT trae algún permiso de esa entidad.
     * Usar para widgets de otro módulo (p. ej. OV en ficha de cliente).
     */
    hasEntityAccess(entity: string): boolean {
      if (!entity || typeof entity !== 'string') {
        return false;
      }
      return this.hasGrantedEntity(`${entity}:Read`);
    }

    /**
     * Whether the current user has the Admin role (bypasses permission checks in UI).
     */
    hasAdminRole(): boolean {
      return this.user_info?.hasAdminRole === true;
    }

    /** Rol Admin o cualquier rol marcado como administrador (p. ej. «Direccion»). */
    hasAnyAdminRole(): boolean {
      if (this.hasAdminRole()) return true;
      const roles = (this.user_info as { roles?: unknown[] })?.roles ?? [];
      return Array.isArray(roles) && roles.some((role) => (role as { isAdmin?: boolean })?.isAdmin === true);
    }

    /**
     * Check entity:action permission with case-insensitive entity matching.
     */
    hasEntityPermission(entity: string, action: string): boolean {
      if (!entity || !action) {
        return false;
      }
      return this.hasPermission(`${entity}:${action}`);
    }

    /**
     * Check if the user can perform an action on an entity.
     * Constructs the permission string in "entity:Action" format and delegates to hasPermission().
     * 
     * @param action - The action in PascalCase (e.g., "Create", "Read", "Update", "Delete")
     * @param entity - The entity name (e.g., "customers", "leads", "users")
     * @returns true if the user has the "entity:Action" permission, false otherwise
     * 
     * Example:
     * - can("Create", "customers") checks for "customers:Create" permission
     * - can("Update", "leads") checks for "leads:Update" permission
     */
    can(action: string, entity: string): boolean {
      if (!action || !entity || typeof action !== 'string' || typeof entity !== 'string') {
        return false;
      }
      
      const permission = `${entity}:${action}`;
      return this.hasPermission(permission);
    }

    /**
     * Check if the user can read an entity.
     * Convenience method that delegates to can("Read", entity).
     * 
     * @param entity - The entity name (e.g., "customers", "leads", "users")
     * @returns true if the user has the "entity:Read" permission, false otherwise
     * 
     * Example:
     * - canRead("customers") checks for "customers:Read" permission
     */
    canRead(entity: string): boolean {
      return this.can("Read", entity);
    }

    /**
     * Check if the user can create an entity.
     * Convenience method that delegates to can("Create", entity).
     * 
     * @param entity - The entity name (e.g., "customers", "leads", "users")
     * @returns true if the user has the "entity:Create" permission, false otherwise
     * 
     * Example:
     * - canCreate("customers") checks for "customers:Create" permission
     */
    canCreate(entity: string): boolean {
      return this.can("Create", entity);
    }

    /**
     * Check if the user can update an entity.
     * Convenience method that delegates to can("Update", entity).
     * 
     * @param entity - The entity name (e.g., "customers", "leads", "users")
     * @returns true if the user has the "entity:Update" permission, false otherwise
     * 
     * Example:
     * - canUpdate("customers") checks for "customers:Update" permission
     */
    canUpdate(entity: string): boolean {
      return this.can("Update", entity);
    }

    /**
     * Check if the user can delete an entity.
     * Convenience method that delegates to can("Delete", entity).
     * 
     * @param entity - The entity name (e.g., "customers", "leads", "users")
     * @returns true if the user has the "entity:Delete" permission, false otherwise
     * 
     * Example:
     * - canDelete("customers") checks for "customers:Delete" permission
     */
    canDelete(entity: string): boolean {
      return this.can("Delete", entity);
    }

    /**
     * Decode a JWT token without signature validation and extract the "permissions" claim.
     * This is UI-only validation - the token signature is not verified.
     * 
     * @param token - The JWT token string to decode
     * @returns The permissions array from the token, or an empty array if the token is invalid or missing the permissions claim
     * 
     * Error handling:
     * - If the token is invalid or cannot be decoded, returns an empty array
     * - If the token is missing the "permissions" claim, returns an empty array
     * - Errors are logged to console but do not throw exceptions
     * 
     * Example:
     * - Token with permissions claim: { permissions: ["customers:Create", "customers:Read"] } → returns ["customers:Create", "customers:Read"]
     * - Invalid token: "invalid.token.string" → returns []
     * - Token without permissions claim: { sub: "user123" } → returns []
     */
    private decodeJWT(token: string): string[] {
      try {
        if (!token || typeof token !== 'string') {
          return [];
        }

        const decoded = jwtDecode<any>(token);
        
        if (!decoded || typeof decoded !== 'object') {
          return [];
        }

        const permissions = decoded.permissions;
        const permissionsFlat = decoded.permissions_flat;

        if (Array.isArray(permissionsFlat)) {
          return permissionsFlat;
        }

        if (Array.isArray(permissions)) {
          return permissions;
        }

        if (permissions && typeof permissions === 'object') {
          const flat: string[] = [];
          for (const [module, actions] of Object.entries(permissions)) {
            if (Array.isArray(actions)) {
              actions.forEach((action: { action?: string } | string) => {
                const actionStr = typeof action === 'string' ? action : action.action;
                if (actionStr) {
                  flat.push(`${module}:${actionStr}`);
                }
              });
            }
          }
          return flat;
        }

        return [];
      } catch (error) {
        console.error('Error decoding JWT token:', error);
        return [];
      }
    }

    /**
     * Get the first accessible route based on user permissions.
     * Returns the path to navigate to, or null if no routes are accessible.
     */
    getFirstAccessibleRoute(): string | null {
      const posRoute = this.getPosEntryRoute();
      if (posRoute) {
        return posRoute;
      }

      const routes = [
        { path: '/customers', permissions: ['customers:Read', 'customers:ViewMenu', 'customers:Leer'] },
        { path: '/leads', permissions: ['leads:Read', 'leads:ViewMenu'] },
        { path: '/properties', permissions: ['properties:Read', 'properties:ViewMenu'] },
        { path: '/contracts', permissions: ['contracts:Read', 'contracts:ViewMenu'] },
        { path: '/purchase-orders', permissions: ['purchaseOrders:Read', 'purchase_orders:read', 'purchase_orders:ViewMenu'] },
        { path: '/inventory', permissions: ['inventory:Read', 'inventory:ViewMenu'] },
        { path: '/products', permissions: ['products:ViewMenu', 'Product:ViewMenu'] },
        { path: '/price-updates', permissions: ['price_updates:ViewMenu', 'price_updates:Read'] },
        { path: '/price-updates/costs', permissions: ['price_updates:Costs'] },
        { path: '/vendors', permissions: ['vendors:ViewMenu', 'Vendor:ViewMenu', 'vendors:Read', 'Vendor:Read'] },
        { path: '/sales-orders', permissions: ['salesOrders:Read', 'sales_orders:read', 'sales_orders:ViewMenu'] },
        { path: '/quotations', permissions: ['Quotation:Read', 'Quotation:ViewMenu', 'quotation:Read', 'quotation:ViewMenu'] },
        { path: '/planner', permissions: ['Planner:Read', 'Planner:ViewMenu', 'planner:Read', 'planner:ViewMenu'] },
        { path: '/warehouse-control', permissions: ['WarehouseControl:Read', 'WarehouseControl:ViewMenu', 'warehousecontrol:Read', 'warehousecontrol:ViewMenu'] },
        {
          path: '/logistics',
          permissions: [
            'shipping:Read',
            'shipping:ViewMenu',
            'truck:Read',
            'truck:ViewMenu',
            'UnitReturn:Read',
            'UnitReturn:ViewMenu',
            'DeliveryBilling:Read',
            'DeliveryBilling:ViewMenu',
            'DriverReturn:Read',
            'DriverReturn:ViewMenu',
          ],
        },
        { path: '/driver-portal', permissions: ['DriverPortal:ViewMenu', 'DriverPortal:Read'] },
        { path: '/employees', permissions: ['Employee:Read', 'Employee:ViewMenu', 'employee:Read', 'employee:ViewMenu'] },
        { path: '/settings/goals', permissions: ['goals:Read', 'goals:ViewMenu'] },
        {
          path: '/settings/global-discounts',
          permissions: [
            'global_discounts:Read',
            'global_discounts:ViewMenu',
            'globalDiscount:Read',
            'globalDiscount:ViewMenu',
          ],
        },
        { path: '/accounting', permissions: ['accounting:Read', 'Accounting:Read', 'accounting:ViewMenu', 'Accounting:ViewMenu'] },
        { path: '/general-ledger', permissions: ['general_ledger:Read'] },
        { path: '/customer-sales-reports', permissions: ['customer_sales_report:Read', 'customer_sales_report:ViewMenu'] },
        { path: '/reporte-requerimiento', permissions: ['stock_reports:Read', 'stock_reports:ViewMenu'] },

        { path: '/marketing', permissions: ['marketing:ViewDashboard', 'marketing:ViewMenu'] },
        { path: '/pos/ventas', permissions: ['pos:Create', 'pos:ViewMenu'] },
        { path: '/pos/cobranza', permissions: ['pos:Update', 'pos:Read', 'pos:ViewMenu'] },
        // Al final: solo cae aquí quien no tiene otro módulo (empleado con rol de portal)
        { path: '/employee-portal', permissions: ['EmployeePortal:ViewMenu', 'EmployeePortal:Read'] },
      ];

      const skipRealEstate = isMadereriaZonaNorte(this.user_info?.tenant_id);
      const skipDivinoOperations = isCostaCampestreDivino(this.user_info?.tenant_id);
      for (const route of routes) {
        if (skipRealEstate && (route.path === '/properties' || route.path === '/contracts')) {
          continue;
        }
        if (route.path === '/reporte-requerimiento' && !skipRealEstate) {
          continue;
        }
        if (route.path.startsWith('/price-updates') && !isVerduleria(this.user_info?.tenant_id)) {
          continue;
        }
        if (route.path.startsWith('/settings') && !this.hasPermission(SETTINGS_PERMISSIONS.viewMenu)) {
          continue;
        }
        if (
          skipDivinoOperations &&
          (route.path === '/inventory' ||
            route.path === '/quotations' ||
            route.path === '/pos' ||
            route.path === '/pos/ventas' ||
            route.path === '/pos/cobranza')
        ) {
          continue;
        }
        const hasPermission = route.permissions.some(p => this.hasPermission(p));
        if (hasPermission) {
          return route.path;
        }
      }

      return null;
    }

    /**
     * Ruta POS según tipo de terminal del usuario logueado.
     * Solo aplica si is_pos_user es true en la sesión.
     * Si puede vender y cobrar (gerente AMBOS), va al hub `/pos` — no a una sola app.
     */
    getPosEntryRoute(): string | null {
      if (!this.isPosTerminalUser() || isCostaCampestreDivino(this.user_info?.tenant_id)) {
        return null;
      }

      if (this.canPosSell() && this.canPosCollect()) {
        return '/pos';
      }
      if (this.canPosCollect()) {
        return '/pos/cobranza';
      }
      if (this.canPosSell()) {
        return '/pos/ventas';
      }

      const type = this.getPosUserType();
      if (type === 'AMBOS') {
        return '/pos';
      }
      if (type === 'COBRANZA') {
        return '/pos/cobranza';
      }
      if (type === 'VENTAS') {
        return '/pos/ventas';
      }

      return null;
    }

    /**
     * Ruta destino tras login según perfil POS o módulos ERP.
     */
    resolvePostLoginRoute(): string | null {
      if (this.isPosTerminalUser()) {
        return this.getPosEntryRoute();
      }
      const route = this.getFirstAccessibleRoute();
      if (route) {
        return route;
      }
      // Employee-only users (no ERP modules) land on their self-service portal.
      if (this.isEmployeeUser()) {
        return '/employee-portal';
      }
      return null;
    }

    isPosTerminalUser(): boolean {
      if (this.normalizePosFlag(this.user_info?.is_pos_user)) {
        return true;
      }
      return this.getPosUserType() != null;
    }

    /**
     * Perfil POS ya viene en login/refresh — no se consulta GET /tenant/users/:id.
     */
    ensurePosProfile(): Observable<void> {
      this.restoreSessionUser();
      this.posProfileLoaded = true;
      return of(void 0);
    }

    getBillingBranchId(): string | null {
      const stored = this.readStoredPosBranchId();
      const assigned = this.getAssignedBranches();
      if (stored && (assigned.length === 0 || this.isAssignedBranch(stored))) {
        return stored;
      }
      const id = this.user_info?.billing_branch_id;
      return id != null && String(id).trim() !== '' ? String(id) : null;
    }

    private readStoredPosBranchId(): string | null {
      const id = localStorage.getItem(this.posActiveBranchKey)?.trim();
      return id || null;
    }

    private persistPosActiveBranch(billingBranchId: string): void {
      const id = billingBranchId.trim();
      if (id) {
        localStorage.setItem(this.posActiveBranchKey, id);
      }
    }

    private isAssignedBranch(billingBranchId: string): boolean {
      return this.getAssignedBranches().some((row) => row.id === billingBranchId);
    }

    getPrimaryBillingBranchId(): string | null {
      const fromProfile = this.user_info?.primary_billing_branch_id;
      if (fromProfile != null && String(fromProfile).trim() !== '') {
        return String(fromProfile).trim();
      }
      const primary = this.getAssignedBranches().find((row) => row.is_primary);
      return primary?.id ?? null;
    }

    getAssignedBranches(): AssignedBranch[] {
      return this.normalizeAssignedBranches(this.user_info?.assigned_branches);
    }

    canSwitchBranch(): boolean {
      if (this.user_info?.can_switch_branch === true) {
        return true;
      }
      return this.getAssignedBranches().length > 1;
    }

    refreshMyBranches(): Observable<void> {
      return this.http.get<Record<string, unknown>>(`${this.api}/tenant/users/me/branches`).pipe(
        tap((response) => {
          const payload = this.unwrapObjectPayload(response);
          const incoming = this.normalizeAssignedBranches(payload['assigned_branches']);
          const lastId = this.readStoredPosBranchId();
          const serverId =
            payload['billing_branch_id'] != null
              ? String(payload['billing_branch_id'])
              : null;
          const keep =
            lastId && (incoming.length === 0 || incoming.some((row) => row.id === lastId))
              ? lastId
              : serverId;
          this.applySessionUser({
            ...(this.user_info as unknown as Record<string, unknown>),
            ...payload,
            billing_branch_id: keep,
          });
          if (keep) {
            this.persistPosActiveBranch(keep);
          }
          if (keep && serverId && keep !== serverId) {
            this.setActiveBranch(keep).subscribe({ error: () => undefined });
          }
        }),
        map(() => undefined)
      );
    }

    setActiveBranch(billingBranchId: string): Observable<Record<string, unknown>> {
      const nextId = String(billingBranchId).trim();
      return this.http
        .put<Record<string, unknown>>(`${this.api}/tenant/users/me/active-branch`, {
          billing_branch_id: nextId,
        })
        .pipe(
          tap((response) => {
            const payload = this.unwrapObjectPayload(response);
            this.persistPosActiveBranch(nextId);
            this.applySessionUser({
              ...(this.user_info as unknown as Record<string, unknown>),
              ...payload,
              billing_branch_id: nextId,
            });
            localStorage.removeItem('pos_warehouse_id');
          })
        );
    }

    getFiscalConfigurationId(): string | null {
      const id = this.user_info?.fiscal_configuration_id;
      return id != null && String(id).trim() !== '' ? String(id) : null;
    }

    /** Razón social de la sucursal principal, para el filtro inicial de los listados. */
    getDefaultListFiscalConfigurationId(): string | null {
      return this.defaultListLocation().fiscalConfigurationId;
    }

    /** Sucursal principal, para el filtro inicial de los listados. */
    getDefaultListBillingBranchId(): string | null {
      return this.defaultListLocation().billingBranchId;
    }

    private defaultListLocation() {
      return defaultListLocation(
        this.getAssignedBranches(),
        this.getPrimaryBillingBranchId(),
        this.getBillingBranchId(),
        this.getFiscalConfigurationId(),
      );
    }

    /** True when the logged-in user is flagged as an employee (RH portal access). */
    isEmployeeUser(): boolean {
      const value = (this.user_info as { is_employee?: unknown })?.is_employee;
      return value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true';
    }

    /** True when the user can see all CRM activities (flag or Admin role). */
    isCrmAdminUser(): boolean {
      if (this.user_info?.hasAdminRole) {
        return true;
      }
      const roles = this.user_info?.roles ?? [];
      const isAdminRole = Array.isArray(roles) && roles.some((role) => {
        const name = typeof role === 'string' ? role : (role as { name?: string })?.name;
        return String(name).toLowerCase() === 'admin';
      });
      if (isAdminRole) {
        return true;
      }
      const value = (this.user_info as { is_crm_admin?: unknown })?.is_crm_admin;
      return value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true';
    }

    applySessionUser(source: Record<string, unknown>): void {
      if (!source || typeof source !== 'object') {
        return;
      }

      const capabilities = this.derivePosCapabilities(source);
      const incomingBranches = this.normalizeAssignedBranches(source['assigned_branches']);
      const assignedBranches =
        incomingBranches.length > 0
          ? incomingBranches
          : this.normalizeAssignedBranches(this.user_info?.assigned_branches);
      const profile: PosSessionProfile = {
        is_pos_user: this.normalizePosFlag(source['is_pos_user']),
        pos_user_type: this.normalizePosUserType(source['pos_user_type']),
        pos_can_sell: capabilities.canSell,
        pos_can_collect: capabilities.canCollect,
        is_manager: this.normalizePosFlag(source['is_manager']),
        is_crm_admin: this.normalizePosFlag(source['is_crm_admin']),
        billing_branch_id:
          source['billing_branch_id'] != null ? String(source['billing_branch_id']) : null,
        primary_billing_branch_id:
          source['primary_billing_branch_id'] != null
            ? String(source['primary_billing_branch_id'])
            : null,
        assigned_branches: assignedBranches,
        can_switch_branch:
          this.normalizePosFlag(source['can_switch_branch']) || assignedBranches.length > 1,
        assigned_warehouses: this.normalizeAssignedWarehouses(source['assigned_warehouses']),
        fiscal_configuration_id: this.readOptionalId(
          source,
          'fiscal_configuration_id',
          'fiscalConfigurationId',
          'fiscal_configuration'
        ),
      };

      localStorage.setItem(this.user_profile_key, JSON.stringify(profile));
      this.mergePosProfile(source);
      this.posProfileLoaded = true;
      this.sessionTick.update((n) => n + 1);
    }

    private parseAuthResponse(response: any): {
      token: string | null;
      profile: Record<string, unknown> | null;
    } {
      const root =
        response?.data && typeof response.data === 'object' && !Array.isArray(response.data)
          ? response.data
          : response;

      const token =
        root?.access_token ??
        root?.token ??
        response?.access_token ??
        response?.token ??
        null;

      const userProfile =
        this.pickUserProfile(root?.user) ??
        this.pickUserProfile(response?.user) ??
        this.pickUserProfile(root) ??
        null;

      const profile = this.mergeAuthProfileFields(userProfile, root, response);

      return { token: token ? String(token) : null, profile };
    }

    private pickUserProfile(candidate: unknown): Record<string, unknown> | null {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        return null;
      }

      const obj = candidate as Record<string, unknown>;
      if (
        'is_pos_user' in obj ||
        'pos_user_type' in obj ||
        'pos_can_sell' in obj ||
        'pos_can_collect' in obj ||
        'billing_branch_id' in obj ||
        'assigned_branches' in obj ||
        'can_switch_branch' in obj ||
        'fiscal_configuration_id' in obj ||
        'fiscal_configuration' in obj ||
        'is_employee' in obj ||
        'is_manager' in obj ||
        'is_crm_admin' in obj ||
        'assigned_warehouses' in obj
      ) {
        return obj;
      }

      return null;
    }

    private mergeAuthProfileFields(
      profile: Record<string, unknown> | null,
      ...sources: unknown[]
    ): Record<string, unknown> | null {
      const merged: Record<string, unknown> = { ...(profile ?? {}) };
      for (const source of sources) {
        if (!source || typeof source !== 'object' || Array.isArray(source)) {
          continue;
        }
        const row = source as Record<string, unknown>;
        for (const key of [
          'billing_branch_id',
          'primary_billing_branch_id',
          'assigned_branches',
          'can_switch_branch',
          'fiscal_configuration_id',
          'fiscalConfigurationId',
          'fiscal_configuration',
          'is_pos_user',
          'pos_user_type',
          'pos_can_sell',
          'pos_can_collect',
          'is_manager',
          'is_crm_admin',
          'assigned_warehouses',
        ]) {
          if (merged[key] == null && row[key] != null) {
            merged[key] = row[key];
          }
        }
      }
      return Object.keys(merged).length > 0 ? merged : profile;
    }

    private readOptionalId(source: Record<string, unknown>, ...keys: string[]): string | null {
      for (const key of keys) {
        const value = source[key];
        if (value == null || value === '') {
          continue;
        }
        if (typeof value === 'object' && !Array.isArray(value) && 'id' in value) {
          const nested = (value as { id?: unknown }).id;
          if (nested != null && String(nested).trim()) {
            return String(nested).trim();
          }
          continue;
        }
        const id = String(value).trim();
        if (id) {
          return id;
        }
      }
      return null;
    }

    private normalizePosFlag(value: unknown): boolean {
      return value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true';
    }

    private normalizePosUserType(value: unknown): PosTerminalType | null {
      if (typeof value !== 'string') {
        return null;
      }
      const normalized = value.trim().toUpperCase();
      if (normalized === 'VENTAS' || normalized === 'COBRANZA' || normalized === 'AMBOS') {
        return normalized;
      }
      return null;
    }

    private derivePosCapabilities(source: Record<string, unknown>): {
      canSell: boolean;
      canCollect: boolean;
    } {
      const type = this.normalizePosUserType(source['pos_user_type']);
      if (type === 'AMBOS') {
        return { canSell: true, canCollect: true };
      }
      if (type === 'VENTAS') {
        return { canSell: true, canCollect: false };
      }
      if (type === 'COBRANZA') {
        return { canSell: false, canCollect: true };
      }

      const hasSellFlag = source['pos_can_sell'] != null;
      const hasCollectFlag = source['pos_can_collect'] != null;
      if (hasSellFlag || hasCollectFlag) {
        return {
          canSell: this.normalizePosFlag(source['pos_can_sell']),
          canCollect: this.normalizePosFlag(source['pos_can_collect']),
        };
      }
      return { canSell: false, canCollect: false };
    }

    private mergePosClaimsFromUserInfo(): void {
      if (!this.user_info) {
        return;
      }
      this.mergePosProfile(this.user_info as unknown as Record<string, unknown>);
    }

    private restoreSessionUser(): void {
      if (!this.user_info) {
        return;
      }

      try {
        const raw = localStorage.getItem(this.user_profile_key);
        if (!raw) {
          return;
        }
        const profile = JSON.parse(raw) as PosSessionProfile;
        this.mergePosProfile(profile as unknown as Record<string, unknown>);
      } catch (error) {
        console.warn('[AuthService] No se pudo restaurar perfil de sesión', error);
      }
    }

    getPosUserType(): PosTerminalType | null {
      return this.normalizePosUserType(this.user_info?.pos_user_type);
    }

    /** Login `pos_can_sell` (o derivado de `pos_user_type`). */
    canPosSell(): boolean {
      const type = this.getPosUserType();
      if (type === 'AMBOS' || type === 'VENTAS') {
        return true;
      }
      if (type === 'COBRANZA') {
        return false;
      }
      return this.normalizePosFlag(this.user_info?.pos_can_sell);
    }

    /** Login `pos_can_collect` (o derivado de `pos_user_type`). */
    canPosCollect(): boolean {
      const type = this.getPosUserType();
      if (type === 'AMBOS' || type === 'COBRANZA') {
        return true;
      }
      if (type === 'VENTAS') {
        return false;
      }
      return this.normalizePosFlag(this.user_info?.pos_can_collect);
    }

    /** Terminal solo cobranza (no ventas). AMBOS no aplica. */
    isPosCobranzaTerminal(): boolean {
      return this.canPosCollect() && !this.canPosSell();
    }

    /** Terminal solo ventas (no cobranza). AMBOS no aplica. */
    isPosVentasTerminal(): boolean {
      return this.canPosSell() && !this.canPosCollect();
    }

    mergePosProfile(source: Record<string, unknown>): void {
      if (!this.user_info || !source) {
        return;
      }
      if (source['is_pos_user'] != null) {
        this.user_info.is_pos_user = this.normalizePosFlag(source['is_pos_user']);
      }
      const type = this.normalizePosUserType(source['pos_user_type']);
      if (type) {
        this.user_info.pos_user_type = type;
      }
      if (source['billing_branch_id'] !== undefined) {
        const branchId = source['billing_branch_id'];
        this.user_info.billing_branch_id =
          branchId != null && String(branchId).trim() !== '' ? String(branchId) : null;
      }
      if (source['primary_billing_branch_id'] !== undefined) {
        const primary = source['primary_billing_branch_id'];
        this.user_info.primary_billing_branch_id =
          primary != null && String(primary).trim() !== '' ? String(primary) : null;
      }
      if (source['assigned_branches'] !== undefined) {
        const nextBranches = this.normalizeAssignedBranches(source['assigned_branches']);
        if (nextBranches.length > 0 || !this.user_info.assigned_branches?.length) {
          this.user_info.assigned_branches = nextBranches;
        }
      }
      if (source['can_switch_branch'] !== undefined) {
        this.user_info.can_switch_branch = this.normalizePosFlag(source['can_switch_branch']);
      }
      if (
        source['fiscal_configuration_id'] !== undefined ||
        source['fiscalConfigurationId'] !== undefined ||
        source['fiscal_configuration'] !== undefined
      ) {
        this.user_info.fiscal_configuration_id = this.readOptionalId(
          source,
          'fiscal_configuration_id',
          'fiscalConfigurationId',
          'fiscal_configuration'
        );
      }
      if (source['is_employee'] != null) {
        this.user_info.is_employee = this.normalizePosFlag(source['is_employee']);
      }
      if (source['is_manager'] != null) {
        this.user_info.is_manager = this.normalizePosFlag(source['is_manager']);
      }
      if (source['is_crm_admin'] != null) {
        this.user_info.is_crm_admin = this.normalizePosFlag(source['is_crm_admin']);
      }
      if (source['assigned_warehouses'] !== undefined) {
        this.user_info.assigned_warehouses = this.normalizeAssignedWarehouses(
          source['assigned_warehouses']
        );
      }

      const capabilities = this.derivePosCapabilities(source);
      if (
        source['pos_can_sell'] != null ||
        source['pos_can_collect'] != null ||
        source['pos_user_type'] != null
      ) {
        this.user_info.pos_can_sell = capabilities.canSell;
        this.user_info.pos_can_collect = capabilities.canCollect;
      }
    }

    getAssignedWarehouses(): AssignedWarehouse[] {
      return this.normalizeAssignedWarehouses(this.user_info?.assigned_warehouses);
    }

    private normalizeAssignedBranches(raw: unknown): AssignedBranch[] {
      if (!Array.isArray(raw)) {
        return [];
      }
      return raw
        .map((item) => {
          if (!item || typeof item !== 'object') {
            return null;
          }
          const row = item as Record<string, unknown>;
          const id = row['id'] ?? row['billing_branch_id'];
          if (id == null || String(id).trim() === '') {
            return null;
          }
          return {
            id: String(id),
            code: row['code'] != null ? String(row['code']) : undefined,
            city: row['city'] != null ? String(row['city']) : undefined,
            display_name:
              row['display_name'] != null
                ? String(row['display_name'])
                : row['name'] != null
                  ? String(row['name'])
                  : [row['code'], row['city']].filter(Boolean).join(' — ') || undefined,
            is_primary: this.normalizePosFlag(row['is_primary']),
            fiscal_configuration_id:
              row['fiscal_configuration_id'] != null
                ? String(row['fiscal_configuration_id'])
                : null,
            pos_direct_sale:
              row['pos_direct_sale'] == null
                ? undefined
                : !(row['pos_direct_sale'] === false || row['pos_direct_sale'] === 0 || row['pos_direct_sale'] === '0'),
          } as AssignedBranch;
        })
        .filter((item): item is AssignedBranch => item != null);
    }

    private normalizeAssignedWarehouses(raw: unknown): AssignedWarehouse[] {
      if (!Array.isArray(raw)) {
        return [];
      }
      return raw
        .map((item) => {
          if (!item || typeof item !== 'object') {
            return null;
          }
          const row = item as Record<string, unknown>;
          const id = row['id'] ?? row['warehouse_id'];
          if (id == null || String(id).trim() === '') {
            return null;
          }
          return {
            id: String(id),
            name: row['name'] != null ? String(row['name']) : undefined,
            code: row['code'] != null ? String(row['code']) : undefined,
            billing_branch_id:
              row['billing_branch_id'] != null ? String(row['billing_branch_id']) : null,
          } as AssignedWarehouse;
        })
        .filter((item): item is AssignedWarehouse => item != null);
    }

    private unwrapObjectPayload(response: unknown): Record<string, unknown> {
      if (!response || typeof response !== 'object' || Array.isArray(response)) {
        return {};
      }
      const root = response as Record<string, unknown>;
      const inner = root['data'];
      if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
        return inner as Record<string, unknown>;
      }
      return root;
    }

    private resetPosProfileCache(): void {
      this.posProfileLoaded = false;
    }

  }

  export type PosTerminalType = 'VENTAS' | 'COBRANZA' | 'AMBOS';

  export interface AssignedBranch {
    id: string;
    code?: string;
    city?: string;
    display_name?: string;
    is_primary?: boolean;
    fiscal_configuration_id?: string | null;
    /** false = la sucursal usa Ventas y Caja aunque la organización tenga venta directa. */
    pos_direct_sale?: boolean;
  }

  export interface AssignedWarehouse {
    id: string;
    name?: string;
    code?: string;
    billing_branch_id?: string | null;
  }

  export interface PosSessionProfile {
    is_pos_user?: boolean;
    pos_user_type?: PosTerminalType | null;
    pos_can_sell?: boolean;
    pos_can_collect?: boolean;
    is_manager?: boolean;
    is_crm_admin?: boolean;
    billing_branch_id?: string | null;
    primary_billing_branch_id?: string | null;
    assigned_branches?: AssignedBranch[];
    can_switch_branch?: boolean;
    fiscal_configuration_id?: string | null;
    assigned_warehouses?: AssignedWarehouse[];
  }

  export interface UserInfoI {
    /** Submódulos prendidos para la organización (ej. special_orders). */
    features?: string[];
    email: string;
    exp: number;
    hasAdminRole: boolean;
    iat: number;
    permissionCount: number;
    permissions: Record<string, PermissionObject[]> | string[];
    permissions_flat?: string[];
    permissions_version: number;
    roles: Role[] | string[];
    status: string;
    sub: string;        // user id (uuid)
    tenant_id: string;  // tenant id (uuid)
    is_pos_user?: boolean;
    pos_user_type?: PosTerminalType;
    pos_can_sell?: boolean;
    pos_can_collect?: boolean;
    billing_branch_id?: string | null;
    primary_billing_branch_id?: string | null;
    assigned_branches?: AssignedBranch[];
    can_switch_branch?: boolean;
    fiscal_configuration_id?: string | null;
    is_employee?: boolean;
    is_manager?: boolean;
    is_crm_admin?: boolean;
    assigned_warehouses?: AssignedWarehouse[];
  }

  interface PermissionObject {
    id: string;
    action: string;
    description: string;
  }

  interface Role {
    id?: string;
    name?: string;
    isSystemRole?: boolean;
    [key: string]: unknown;
  }
