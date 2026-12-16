import { AfterViewInit, Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  LucideAngularModule,
  LayoutGrid,
  ShoppingCart,
  Banknote,
} from 'lucide-angular';
import { AuthService } from '../../../../core/services/auth.service';
import { SUBMODULES } from '../../../../core/config/submodules';
import { PosOverlayHostDirective } from '../../directives/pos-overlay-host.directive';
import { PosBranchSessionService } from '../../services/pos-branch-session.service';

@Component({
  selector: 'app-pos-home',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, PosOverlayHostDirective],
  templateUrl: './pos-home.component.html',
  styleUrls: ['./pos-home.component.scss'],
})
export class POSHomeComponent implements AfterViewInit {
  readonly LayoutGrid = LayoutGrid;
  readonly ShoppingCart = ShoppingCart;
  readonly Banknote = Banknote;

  constructor(
    private router: Router,
    private authService: AuthService,
    private posBranchSession: PosBranchSessionService
  ) {}

  ngAfterViewInit(): void {
    // Venta directa: no hay caja; se entra directo a Ventas.
    if (this.isDirectSale() && this.canSell()) {
      this.router.navigate(['/pos/ventas'], { replaceUrl: true });
      return;
    }
    this.posBranchSession.ensureSelected().subscribe();
  }

  private isDirectSale(): boolean {
    return this.authService.hasFeature(SUBMODULES.posDirectSale);
  }

  canSell(): boolean {
    return this.authService.canPosSell();
  }

  canCollect(): boolean {
    return this.authService.canPosCollect() && !this.isDirectSale();
  }

  navigateToVentas(): void {
    this.router.navigate(['/pos/ventas']);
  }

  navigateToCobranza(): void {
    this.router.navigate(['/pos/cobranza']);
  }
}
