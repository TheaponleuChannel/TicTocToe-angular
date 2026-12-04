import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameStore } from '../../../../store/game.store';
import { TranslationService } from '../../../../services/translation.service';
import { TranslatePipe } from '../../../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-turn-indicator',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="turn-bar"
         [class.x-turn]="store.currentTurn() === 'X'"
         [class.o-turn]="store.currentTurn() === 'O'">
      <span class="turn-mark"
            [class.x-color]="store.currentTurn() === 'X'"
            [class.o-color]="store.currentTurn() === 'O'">
        {{ store.currentTurn() }}
      </span>
      <span class="turn-label">{{ turnLabel() }}</span>
      <span *ngIf="store.mode() === 'mp'" class="my-mark-badge">
        {{ 'game.youLabel' | t }}&nbsp;
        <b [class.x-color]="store.myMark() === 'X'"
           [class.o-color]="store.myMark() === 'O'">
          {{ store.myMark() }}
        </b>
      </span>
    </div>`,
  styleUrls: ['./turn-indicator.component.scss'],
})
export class TurnIndicatorComponent {
  readonly store = inject(GameStore);
  private readonly i18n = inject(TranslationService);

  turnLabel(): string {
    const s = this.store.state();
    if (s.mode === 'mp') {
      return s.myMark === s.currentTurn
        ? this.i18n.t('game.yourTurn')
        : this.i18n.t('game.opponentTurn', { name: this.store.turnPlayerName() });
    }
    return s.currentTurn === s.myMark
      ? this.i18n.t('game.yourTurn')
      : this.i18n.t('game.aiThinking');
  }
}
