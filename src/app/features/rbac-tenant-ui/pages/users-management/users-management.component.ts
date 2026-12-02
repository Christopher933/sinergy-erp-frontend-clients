import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { Observable, combineLatest, map, switchMap, of, BehaviorSubject, startWith, Subject, filter, catchError, EMPTY, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { User, Role, RoleModuleSummary, AvailablePermissionsResponse, CatalogStatus, UserListQuery, getPosUserTypeBadgeLabel, getUserStatusCode, getUserStatusLabel } from '../../models';
import { StateService } from '../../services/state.service';
import { UserService } from '../../services/user.service';
import { RoleService } from '../../services/role.service';
import { UserSearchFilterComponent } from '../../components/user-search-filter/user-search-filter.component';
import { UserDetailsComponent } from '../../components/user-details/user-details.component';
import { BackButtonComponent } from '../../../../core/components/back-button/back-button.component';
import { ButtonComponent } from '../../../../core/components/button/button.component';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CustomSnackbarComponent } from '../../../../core/components/custom-snackbar/custom-snackbar.component';
import { MatDialog } from '@angular/material/dialog';
import { UserDetailModalComponent } from '../../components/user-detail-modal/user-detail-modal.component';
import { PermissionSyncService } from '../../../../core/services/permission-sync.service';
import { InterceptorService } from '../../../../core/services/interceptor.service';
import { EmptyStageComponent } from '../../../../core/components/empty-stage/empty-stage.component';

/**
 * UsersManagementComponent
 * Container component for managing tenant users
 * Displays a two-column layout with user list on the left and user details on the right
 * 
 * Requirements: 2.1, 3.1, 4.1, 5.1
 */
@Component({
  selector: 'app-users-management',
  standalone: true,
  imports: [CommonModule, UserSearchFilterComponent, UserDetailsComponent, BackButtonComponent, ButtonComponent, EmptyStageComponent],
  templateUrl: './users-management.component.html',
  styleUrl: './users-management.component.scss'
})
export class UsersManagementComponent implements OnInit, OnDestroy {
  // Observable streams from state service
  users$: Observable<User[]>;
  filteredUsers$: Observable<User[]>;
  selectedUserId$: Observable<string | null>;
  selectedUser$: Observable<User | null>;
  selectedUserRoles$: Observable<Role[]>;
  isLoadingRoles$: Observable<boolean>;
  roles$: Observable<Role[]>;
  userSearchFilter$: Observable<string>;
  userStatusFilter$: Observable<string>;
  statuses: CatalogStatus[] = [];
  private statusesReady$ = new BehaviorSubject<boolean>(false);
  readonly isLoadingUsers$ = new BehaviorSubject<boolean>(true);
  readonly skeletonSlots = [0, 1, 2, 3, 4, 5];

  // Trigger for refreshing user roles
  private refreshUserRoles$ = new BehaviorSubject<number>(0);
  private destroy$ = new Subject<void>();

  constructor(
    private stateService: StateService,
    private userService: UserService,
    private roleService: RoleService,
    private snackBar: MatSnackBar,
    private router: Router,
    private activatedRoute: ActivatedRoute,
    private dialog: MatDialog,
    private permissionSyncService: PermissionSyncService,
    private interceptorService: InterceptorService
  ) {
    // Initialize observables from state service
    this.users$ = this.stateService.users$;
    // El API ya filtra por search/status/role; no volver a recortar en cliente.
    this.filteredUsers$ = this.stateService.users$;
    this.selectedUserId$ = this.stateService.selectedUserId$;
    this.roles$ = this.stateService.roles$;
    this.userSearchFilter$ = this.stateService.userSearchFilter$;
    this.userStatusFilter$ = this.stateService.userStatusFilter$;

    // Create selectedUser$ by combining selectedUserId$ with users$
    this.selectedUser$ = combineLatest([this.selectedUserId$, this.users$]).pipe(
      map(([selectedId, users]) => {
        if (!selectedId) return null;
        return users.find(u => u.id === selectedId) || null;
      })
    );

    // Create selectedUserRoles$ by fetching roles for the selected user
    // This will refresh whenever selectedUserId$ or refreshUserRoles$ changes
    this.selectedUserRoles$ = combineLatest([this.selectedUserId$, this.refreshUserRoles$]).pipe(
      switchMap(([userId]) => {
        if (!userId) return of([]);
        return this.userService.getUserRoles(userId).pipe(
          switchMap((roles) => this.withRoleModules(roles))
        );
      })
    );

    // Create isLoadingRoles$ to track loading state
    this.isLoadingRoles$ = combineLatest([this.selectedUserId$, this.refreshUserRoles$]).pipe(
      switchMap(([userId]) => {
        if (!userId) return of(false);
        return this.userService.getUserRoles(userId).pipe(
          map(() => false),
          startWith(true)
        );
      })
    );
  }

  ngOnInit(): void {
    this.stateService.resetFilters();
    this.stateService.clearUserSelection();
    this.stateService.updateUsers([]);
    const search = this.activatedRoute?.snapshot?.queryParamMap?.get('search')?.trim() ?? '';
    if (search) {
      this.stateService.setUserSearchFilter(search);
    }

    this.userService.getUserStatuses().subscribe({
      next: (statuses) => {
        this.statuses = statuses;
        this.statusesReady$.next(true);
      },
      error: (error) => {
        this.showApiError(error, 'No se pudo cargar el catálogo de estatus');
        this.statusesReady$.next(true);
      },
    });

    this.roleService.getRoles().subscribe((roles) => {
      this.stateService.updateRoles(roles);
    });

    combineLatest([
      this.stateService.userSearchFilter$,
      this.stateService.userStatusFilter$,
      this.stateService.userRoleFilter$,
      this.statusesReady$,
    ])
      .pipe(
        takeUntil(this.destroy$),
        filter(([, , , ready]) => ready),
        switchMap(([search, status, roleId]) => {
          this.isLoadingUsers$.next(true);
          return this.userService.refreshUsers(this.buildListQuery(search, status, roleId)).pipe(
            catchError((error) => {
              this.showApiError(error, 'No se pudieron cargar los usuarios');
              this.isLoadingUsers$.next(false);
              return EMPTY;
            })
          );
        })
      )
      .subscribe((users) => {
        this.stateService.updateUsers(users);
        this.isLoadingUsers$.next(false);
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.stateService.resetFilters();
    this.stateService.clearUserSelection();
  }

  /**
   * Handles user selection from the left panel
   * Updates the state service with the selected user ID
   * @param userId - The ID of the selected user
   */
  onUserSelected(userId: string): void {
    this.stateService.selectUser(userId);
  }

  closeMobileDetail(): void {
    this.stateService.clearUserSelection();
  }

  /**
   * Navigates back to Settings
   */
  goBackToSettings(): void {
    this.router.navigate(['../'], { relativeTo: this.activatedRoute });
  }

  /**
   * Opens the create user dialog
   */
  openCreateUserDialog(): void {
    this.dialog.open(UserDetailModalComponent, {
      width: '840px',
      maxWidth: 'calc(100vw - 1rem)',
      maxHeight: '90vh',
      disableClose: false,
      panelClass: 'custom-dialog-container',
      data: { user: null, isNew: true }
    }).afterClosed().subscribe(result => {
      if (result) {
        this.refreshUsersList();
      }
    });
  }

  private refreshUsersList(): void {
    this.reloadUsers();
  }

  private currentSearch = '';
  private currentStatus: string = 'all';
  private currentRoleId = '';

  private withRoleModules(roles: Role[]): Observable<Role[]> {
    if (!roles.length || roles.every((role) => Array.isArray(role.modules))) {
      return of(roles);
    }
    return forkJoin(
      roles.map((role) => {
        if (Array.isArray(role.modules)) {
          return of(role);
        }
        return this.roleService.getRolePermissionsAvailable(role.id).pipe(
          map((response) => ({ ...role, modules: this.modulesFromAvailable(response) })),
          catchError(() => of({ ...role, modules: [] as RoleModuleSummary[] }))
        );
      })
    );
  }

  private modulesFromAvailable(response: AvailablePermissionsResponse): RoleModuleSummary[] {
    const modules = response?.categories?.length
      ? response.categories.flatMap((category) => category.modules || [])
      : response?.modules || [];

    return modules
      .map((module) => ({
        id: module.id,
        name: module.name,
        code: module.code,
        permission_count: (module.permissions || []).filter((permission) => permission.assigned).length,
      }))
      .filter((module) => module.permission_count > 0)
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  }

  private buildListQuery(search: string, status: string, roleId: string): UserListQuery {
    this.currentSearch = search;
    this.currentStatus = status;
    this.currentRoleId = roleId;
    const query: UserListQuery = {};
    const trimmed = search?.trim();
    if (trimmed) {
      query.search = trimmed;
    }
    if (status && status !== 'all') {
      const wanted = status.toLowerCase();
      const statusId = this.statuses.find((item) => item.code?.toLowerCase() === wanted)?.id;
      if (statusId != null) {
        query.status_id = statusId;
      }
    }
    if (roleId) {
      query.role_id = roleId;
    }
    return query;
  }

  private reloadUsers(keepSelectedId?: string | null): void {
    this.isLoadingUsers$.next(true);
    this.userService.refreshUsers(
      this.buildListQuery(this.currentSearch, this.currentStatus, this.currentRoleId)
    ).subscribe({
      next: (users) => {
        this.stateService.updateUsers(users);
        if (keepSelectedId && users.some((user) => user.id === keepSelectedId)) {
          this.stateService.selectUser(keepSelectedId);
        }
        this.isLoadingUsers$.next(false);
      },
      error: (error) => {
        this.isLoadingUsers$.next(false);
        this.showApiError(error, 'No se pudieron cargar los usuarios');
      },
    });
  }

  /**
   * Handles role assignment to a user
   * @param event - The role assignment event containing userId and roleId
   */
  onRoleAssigned(event: { userId: string; roleId: string }): void {
    this.userService.assignRoleToUser(event.userId, event.roleId).subscribe({
      next: () => {
        this.refreshUserRoles$.next(this.refreshUserRoles$.value + 1);
        this.permissionSyncService.syncAfterRbacChange();
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: 'Rol asignado correctamente', type: 'success' },
          duration: 3000
        });
      },
      error: (error) => {
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: error.error?.message || 'No pudimos asignar el rol', type: 'error' },
          duration: 5000
        });
      }
    });
  }

  /**
   * Handles role replacement for a user
   * @param event - The role replacement event containing userId, oldRoleId, and newRoleId
   */
  onRoleReplaced(event: { userId: string; oldRoleId: string; newRoleId: string }): void {
    this.userService.replaceUserRole(event.userId, event.oldRoleId, event.newRoleId).subscribe({
      next: () => {
        this.refreshUserRoles$.next(this.refreshUserRoles$.value + 1);
        this.permissionSyncService.syncAfterRbacChange();
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: 'Rol reemplazado correctamente', type: 'success' },
          duration: 3000
        });
      },
      error: (error) => {
        // Error: Display error message
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: error.error?.message || 'No pudimos reemplazar el rol', type: 'error' },
          duration: 5000
        });
      }
    });
  }

  /**
   * Handles role deletion from a user
   * @param event - The role deletion event containing userId and roleId
   */
  onRoleDeleted(event: { userId: string; roleId: string }): void {
    this.userService.deleteRoleFromUser(event.userId, event.roleId).subscribe({
      next: () => {
        this.refreshUserRoles$.next(this.refreshUserRoles$.value + 1);
        this.permissionSyncService.syncAfterRbacChange();
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: 'Rol eliminado correctamente', type: 'success' },
          duration: 3000
        });
      },
      error: (error) => {
        // Error: Display error message
        this.snackBar.openFromComponent(CustomSnackbarComponent, {
          data: { message: error.error?.message || 'No pudimos eliminar el rol', type: 'error' },
          duration: 5000
        });
      }
    });
  }

  /**
   * Normalizes status from object or string format to string
   * @param status - The status (can be string or object)
   * @returns Normalized status string
   */
  getNormalizedStatus(status: any): string {
    return getUserStatusCode(status);
  }

  getStatusLabel(user: User): string {
    return getUserStatusLabel(user);
  }

  /**
   * Handles user update event
   * Refreshes the users list and maintains the selected user
   */
  onUserUpdated(): void {
    let currentSelectedId: string | null = null;
    this.selectedUserId$.subscribe(id => currentSelectedId = id).unsubscribe();
    this.reloadUsers(currentSelectedId);
  }

  onUserDeleted(event: { userId: string }): void {
    this.userService.deleteUser(event.userId).subscribe({
      next: (result) => {
        this.interceptorService.openSnackbar({
          type: 'success',
          title: 'Éxito',
          message: result.message || 'Usuario eliminado',
        });
        let selectedId: string | null = null;
        this.selectedUserId$.subscribe((id) => (selectedId = id)).unsubscribe();
        if (selectedId === event.userId) {
          this.stateService.clearUserSelection();
        }
        this.reloadUsers();
      },
      error: (error) => this.showApiError(error, 'No se pudo eliminar el usuario'),
    });
  }

  private showApiError(error: any, fallback: string): void {
    const raw = error?.error?.message ?? error?.message;
    const message = Array.isArray(raw) ? raw[0] : raw;
    this.interceptorService.openSnackbar({
      type: 'error',
      title: 'Error',
      message: message || fallback,
    });
  }

  /** Tono de .lp-status según el estado del usuario. */
  getStatusTone(status: any): 'good' | 'neutral' | 'warn' | 'bad' {
    switch (this.getNormalizedStatus(status)) {
      case 'active':
        return 'good';
      case 'pending':
        return 'warn';
      case 'deleted':
        return 'bad';
      default:
        return 'neutral';
    }
  }

  /** Línea gris de la tarjeta: código de POS · sucursal. */
  getCardMeta(user: User): string {
    const parts: string[] = [];
    if (user.pos_user_code) parts.push(`Código ${user.pos_user_code}`);
    const branch = this.getBillingBranchLabel(user);
    if (branch) parts.push(branch);
    return parts.join(' · ');
  }

  getUserDisplayName(user: User): string {
    const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim();
    return fullName || user.email;
  }

  getBillingBranchLabel(user: User): string | null {
    const branch = user.billing_branch;
    if (!branch) {
      return null;
    }
    const label = branch.display_name?.trim() || branch.code?.trim();
    return label || null;
  }

  getPosTypeBadge(user: User): string | null {
    return getPosUserTypeBadgeLabel(user.is_pos_user, user.pos_user_type);
  }
}
