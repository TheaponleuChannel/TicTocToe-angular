import { Component, inject, computed, signal, effect, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameStore } from '../../../../store/game.store';
import { TranslationService } from '../../../../services/translation.service';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { TranslatePipe } from '../../../../shared/pipes/translate.pipe';
import { Mark } from '../../../../models/game.models';

interface PreviewCell {
  mark: Mark;
  isWinner: boolean;
}

interface WinPreview {
  rows: number;
  cols: number;
  cells: PreviewCell[];
  viewBox: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

@Component({
  selector: 'app-result-overlay',
  standalone: true,
  imports: [CommonModule, ButtonComponent, TranslatePipe],
  template: `
    <div class="result-overlay" [class.visible]="!!store.winner()" role="dialog" aria-modal="true">
      <div class="result-box"
           [class.is-victory]="outcome() === 'victory'"
           [class.is-defeat]="outcome() === 'defeat'"
           [class.is-draw]="outcome() === 'draw'">
        <div class="result-icon">{{ icon() }}</div>
        <h2 class="result-title" [style.color]="titleColor()">{{ heading() }}</h2>
        <p  class="result-sub">{{ sub() }}</p>

        <!-- Winning line mini-board preview -->
        <div class="win-preview-wrap" *ngIf="winPreview() as pv">
          <span class="win-preview-label">{{ 'result.winLine' | t }}</span>
          <div class="win-preview-board"
               [style.grid-template-columns]="'repeat(' + pv.cols + ', 1fr)'">
            <div *ngFor="let c of pv.cells"
                 class="pv-cell"
                 [class.pv-win]="c.isWinner"
                 [class.pv-dim]="!!c.mark && !c.isWinner">
              <span *ngIf="c.mark"
                    class="pv-mark"
                    [class.x-color]="c.mark === 'X'"
                    [class.o-color]="c.mark === 'O'">
                {{ c.mark }}
              </span>
            </div>

            <svg class="pv-line-svg" [attr.viewBox]="pv.viewBox" preserveAspectRatio="none" aria-hidden="true">
              <line
                class="pv-line"
                [attr.x1]="pv.x1"
                [attr.y1]="pv.y1"
                [attr.x2]="pv.x2"
                [attr.y2]="pv.y2" />
            </svg>
          </div>
        </div>

        <div class="result-scores">
          <span class="rs-chip x-color">X: {{ store.scores().p1 }}</span>
          <span class="rs-chip draw-color">{{ 'game.draws' | t }}: {{ store.scores().draw }}</span>
          <span class="rs-chip o-color">O: {{ store.scores().p2 }}</span>
        </div>
        <div class="result-btns">
          <app-button [variant]="outcome() === 'defeat' ? 'secondary' : 'primary'" [loading]="waiting()" (clicked)="playAgain.emit()">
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

  readonly outcome = computed<'victory' | 'defeat' | 'draw' | null>(() => {
    const w = this.store.winner();
    if (!w) return null;
    if (w === 'draw') return 'draw';
    return w === this.store.myMark() ? 'victory' : 'defeat';
  });

  icon = computed(() => {
    const out = this.outcome();
    if (out === 'victory') return '🏆';
    if (out === 'defeat')  return '💔';
    return '🤝';
  });

  titleColor = computed(() => {
    const out = this.outcome();
    if (out === 'victory') return 'var(--x-color)';
    if (out === 'defeat')  return '#ff5c8a';
    return 'var(--draw)';
  });

  heading = computed(() => {
    this.i18n.lang();
    const out = this.outcome();
    if (out === 'victory') return this.i18n.t('result.victory');
    if (out === 'defeat')  return this.i18n.t('result.defeat');
    if (out === 'draw')    return this.i18n.t('result.draw');
    return '';
  });

  sub = computed(() => {
    this.i18n.lang();
    const out = this.outcome();
    const s = this.store.state();
    if (out === 'victory') return this.i18n.t('result.victorySub');
    if (out === 'defeat') {
      const winnerName = s.winner === 'X' ? s.p1Name : s.p2Name;
      return this.i18n.t('result.defeatSub', { name: winnerName });
    }
    if (out === 'draw') return this.i18n.t('result.drawSub');
    return '';
  });

  readonly winPreview = computed<WinPreview | null>(() => {
    const s = this.store.state();
    if (!s.winner || s.winner === 'draw' || !s.winCombo.length) return null;

    const size = s.gridSize;
    const winSet = new Set(s.winCombo);
    const coords = s.winCombo.map(idx => ({
      r: Math.floor(idx / size),
      c: idx % size,
    }));

    let minR = Math.min(...coords.map(p => p.r));
    let maxR = Math.max(...coords.map(p => p.r));
    let minC = Math.min(...coords.map(p => p.c));
    let maxC = Math.max(...coords.map(p => p.c));

    // Add 1-cell padding around winning line
    minR = Math.max(0, minR - 1);
    maxR = Math.min(size - 1, maxR + 1);
    minC = Math.max(0, minC - 1);
    maxC = Math.min(size - 1, maxC + 1);

    // Ensure at least a 5x5 square-ish window so horizontal/vertical lines look balanced
    while (maxR - minR + 1 < 5 && (minR > 0 || maxR < size - 1)) {
      if (minR > 0) minR--;
      if (maxR - minR + 1 < 5 && maxR < size - 1) maxR++;
    }
    while (maxC - minC + 1 < 5 && (minC > 0 || maxC < size - 1)) {
      if (minC > 0) minC--;
      if (maxC - minC + 1 < 5 && maxC < size - 1) maxC++;
    }

    const rows = maxR - minR + 1;
    const cols = maxC - minC + 1;
    const cells: PreviewCell[] = [];

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const idx = r * size + c;
        cells.push({
          mark: s.cells[idx]?.mark ?? null,
          isWinner: winSet.has(idx),
        });
      }
    }

    const first = coords[0];
    const last  = coords[coords.length - 1];

    return {
      rows,
      cols,
      cells,
      viewBox: `0 0 ${cols * 100} ${rows * 100}`,
      x1: (first.c - minC + 0.5) * 100,
      y1: (first.r - minR + 0.5) * 100,
      x2: (last.c - minC + 0.5) * 100,
      y2: (last.r - minR + 0.5) * 100,
    };
  });

  setWaiting(isWaiting: boolean): void {
    this.waiting.set(isWaiting);
  }
}
