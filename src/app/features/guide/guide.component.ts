import { Component, inject, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { GameStore } from '../../store/game.store';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-guide',
  standalone: true,
  imports: [CommonModule, ButtonComponent, TranslatePipe],
  templateUrl: './guide.component.html',
  styleUrls: ['./guide.component.scss'],
})
export class GuideComponent {
  private router = inject(Router);
  private store  = inject(GameStore);

  readonly hasActiveGame = computed(() => this.store.mode() !== null);

  back(): void {
    this.router.navigate([this.hasActiveGame() ? '/game' : '/menu']);
  }
}
