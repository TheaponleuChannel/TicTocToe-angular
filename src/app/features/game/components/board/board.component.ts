import {
  Component, OnInit, OnDestroy, inject, computed, TrackByFunction,
  ChangeDetectionStrategy, HostListener, signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { GameStore }   from '../../../../store/game.store';
import { GameService } from '../../../../services/game.service';
import { SocketService } from '../../../../services/socket.service';
import { SoundService }  from '../../../../services/sound.service';
import { ToastService }  from '../../../../services/toast.service';
import { TranslationService } from '../../../../services/translation.service';
import { Cell } from '../../../../models/game.models';
import { RippleDirective } from '../../../../shared/directives/ripple.directive';
import { TranslatePipe } from '../../../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-board',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RippleDirective, TranslatePipe],
  templateUrl: './board.component.html',
  styleUrls:   ['./board.component.scss'],
})
export class BoardComponent implements OnInit, OnDestroy {
  private store  = inject(GameStore);
  private game   = inject(GameService);
  private socket = inject(SocketService);
  private sound  = inject(SoundService);
  private toast  = inject(ToastService);
  private i18n   = inject(TranslationService);

  readonly cells         = this.store.cells;
  readonly gridSize      = this.store.gridSize;
  readonly isExpanding   = this.store.expanding;
  readonly lastMoveIndex = this.store.lastMoveIndex;
  private readonly viewport = signal(this.getViewport());
  private aiTimer: ReturnType<typeof setTimeout> | null = null;

  readonly nextSize = computed(() => this.store.gridSize() * 2);

  /** Dynamic cell size: shrinks as grid grows */
  readonly cellPx = computed(() => {
    const sz = this.store.gridSize();
    const vp = this.viewport();
    const gap = this.cellGap();
    const boardPadding = 12;
    const maxBoard = Math.min(vp.width - 20, vp.height - 235, 572);
    const fitCell = Math.floor((Math.max(maxBoard, 260) - boardPadding - (sz - 1) * gap) / sz);

    if (sz <= 12) return Math.max(20, Math.min(44, fitCell));
    if (sz <= 24) return 26;
    if (sz <= 48) return 18;
    return 14;
  });

  readonly cellGap = computed(() => this.store.gridSize() <= 12 ? 4 : 3);

  /** Total board pixel size for the grid container */
  readonly boardPx = computed(() => {
    const sz   = this.store.gridSize();
    const cell = this.cellPx();
    return sz * cell + (sz - 1) * this.cellGap();
  });

  /** CSS grid columns string */
  readonly gridCols = computed(() => `repeat(${this.store.gridSize()}, 1fr)`);

  @HostListener('window:resize')
  onResize(): void {
    this.viewport.set(this.getViewport());
  }

  ngOnInit(): void {
    // If the user refreshed while it was the AI's turn, resume AI move automatically
    const s = this.store.state();
    const aiMark = s.myMark === 'X' ? 'O' : 'X';
    if (s.mode === 'ai' && s.gameActive && !s.winner && !s.expanding && s.currentTurn === aiMark) {
      this.scheduleAIMove();
    }
  }

  ngOnDestroy(): void {
    if (this.aiTimer) clearTimeout(this.aiTimer);
  }

  trackCell: TrackByFunction<Cell> = (_, c) => c.index;

  canClick(): boolean {
    const s = this.store.state();
    return s.gameActive && !s.expanding && !s.winner && this.store.isMyTurn();
  }

  onClick(cell: Cell): void {
    const s = this.store.state();
    if (!s.gameActive || s.expanding || s.winner || cell.mark) return;

    if (s.mode === 'ai') {
      if (s.currentTurn !== s.myMark) return;
      const aiMark: 'X' | 'O' = s.myMark === 'X' ? 'O' : 'X';
      this.sound.playPlace(s.myMark);
      const result = this.game.placeMarkLocal(cell.index, () => {
        this.sound.playExpand();
        this.toast.show(this.i18n.t('toast.gridExpanded', { size: this.store.gridSize() }), 'warning', 3200);
        this.scheduleAIMove();
      });
      if (result?.winner) {
        result.winner === 'draw'
          ? this.sound.playDraw()
          : (result.winner === s.myMark ? this.sound.playWin() : this.sound.playLose());
        return;
      }
      // Trigger AI move after brief delay if not expanding
      const st = this.store.state();
      if (st.gameActive && !st.expanding && st.currentTurn === aiMark) {
        this.scheduleAIMove();
      }

    } else if (s.mode === 'mp') {
      if (!this.store.isMyTurn()) {
        this.toast.show(this.i18n.t('game.waitOpponent'), 'warning');
        return;
      }
      if (!this.socket.isAvailable()) {
        if (s.room.code) {
          this.socket.rejoinRoom(s.room.code, s.nickname || this.game.loadNickname());
        }
        return;
      }
      this.sound.playPlace(s.currentTurn);
      if (s.room.code) this.socket.sendMove(s.room.code, cell.index);
    }
  }

  triggerAIMove(): void {
    this.scheduleAIMove();
  }

  private scheduleAIMove(): void {
    if (this.aiTimer) clearTimeout(this.aiTimer);
    this.aiTimer = setTimeout(() => this.doAIMove(), 360);
  }

  private doAIMove(): void {
    const s = this.store.state();
    const aiMark: 'X' | 'O' = s.myMark === 'X' ? 'O' : 'X';
    if (!s.gameActive || s.expanding || s.mode !== 'ai' || s.currentTurn !== aiMark) return;
    const board = this.store.boardFlat();
    const idx   = this.game.getBestMove([...board], s.gridSize, aiMark, s.aiDifficulty);
    if (idx === -1) return;
    this.sound.playPlace(aiMark);
    const result = this.game.placeMarkLocal(idx, () => {
      this.sound.playExpand();
      this.toast.show(this.i18n.t('toast.gridExpanded', { size: this.store.gridSize() }), 'warning', 3200);
    });
    if (result?.winner) {
      result.winner === 'draw'
        ? this.sound.playDraw()
        : (result.winner === s.myMark ? this.sound.playWin() : this.sound.playLose());
    }
  }

  private getViewport(): { width: number; height: number } {
    if (typeof window === 'undefined') return { width: 640, height: 720 };
    return { width: window.innerWidth, height: window.innerHeight };
  }
}
