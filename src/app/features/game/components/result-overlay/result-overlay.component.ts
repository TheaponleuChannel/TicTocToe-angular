import { Component, inject, computed, signal, effect, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameStore } from '../../../../store/game.store';
import { TranslationService } from '../../../../services/translation.service';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { TranslatePipe } from '../../../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-result-overlay',
  standalone: true,
  imports: [CommonModule, ButtonComponent, TranslatePipe],
  template: `
    <div class="result-overlay" [class.visible]="!!store.winner()" role="dialog" aria-modal="true">
      <div class="result-box" [class.win-x]="store.winner() === 'X'" [class.win-o]="store.winner() === 'O'">
        <div class="result-icon">{{ icon() }}</div>
        <h2 class="result-title" [style.color]="titleColor()">{{ heading() }}</h2>
        <p  class="result-sub">{{ sub() }}</p>
        <div class="result-scores">
          <span class="rs-chip x-color">X: {{ store.scores().p1 }}</span>
          <span class="rs-chip draw-color">{{ 'game.draws' | t }}: {{ store.scores().draw }}</span>
          <span class="rs-chip o-color">O: {{ store.scores().p2 }}</span>
        </div>
        <div class="result-btns">
          <app-button variant="primary" [loading]="waiting()" (clicked)="playAgain.emit()">
            {{ (waiting() ? 'result.waiting' : 'result.playAgain') | t }}
          </app-button>
          <app-button variant="ghost" (clicked)="menu.emit()">
            {{ 'common.mainMenu' | t }}
          </app-button>
        </div>
      </div>
    </div>`,
  styleUrls: ['./result-overlay.component.scss'],
})
export class ResultOverlayComponent {
  readonly store = inject(GameStore);
  private readonly i18n = inject(TranslationService);

  @Output() playAgain = new EventEmitter<void>();
  @Output() menu      = new EventEmitter<void>();

  readonly waiting = signal(false);

  constructor() {
    // Automatically reset rematch waiting state whenever a round starts or finishes
    effect(() => {
      this.store.winner();
      this.waiting.set(false);
    }, { allowSignalWrites: true });
  }

  icon       = computed(() => this.store.winner() === 'draw' ? '🤝' : '🏆');
  titleColor = computed(() => {
    const w = this.store.winner();
    return w === 'X' ? 'var(--x-color)' : w === 'O' ? 'var(--o-color)' : 'var(--draw)';
  });
  heading = computed(() => {
    this.i18n.lang();
    const w = this.store.winner();
    const s = this.store.state();
    if (w === 'draw') return this.i18n.t('result.draw');
    if (w === 'X')    return this.i18n.t('result.wins', { name: s.p1Name.slice(0, 12).toUpperCase() });
    if (w === 'O')    return this.i18n.t('result.wins', { name: s.p2Name.slice(0, 12).toUpperCase() });
    return '';
  });
  sub = computed(() => {
    this.i18n.lang();
    const w = this.store.winner();
    if (w === 'draw') return this.i18n.t('result.drawSub');
    if (w) return this.i18n.t('result.winSub');
    return '';
  });

  setWaiting(isWaiting: boolean): void {
    this.waiting.set(isWaiting);
  }
}
