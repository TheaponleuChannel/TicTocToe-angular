import { Component, OnDestroy, inject, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { GameStore }   from '../../store/game.store';
import { QuickPlayKind } from '../../models/game.models';
import { GameService } from '../../services/game.service';
import { SocketService } from '../../services/socket.service';
import { SoundService }  from '../../services/sound.service';
import { TranslationService } from '../../services/translation.service';
import { BoardComponent }         from './components/board/board.component';
import { ScoreboardComponent }    from './components/scoreboard/scoreboard.component';
import { TurnIndicatorComponent } from './components/turn-indicator/turn-indicator.component';
import { ResultOverlayComponent } from './components/result-overlay/result-overlay.component';
import { ConfettiComponent }      from '../../layout/components/confetti/confetti.component';
import { BadgeComponent }         from '../../shared/components/badge/badge.component';
import { LangToggleComponent }    from '../../shared/components/lang-toggle/lang-toggle.component';
import { TranslatePipe }          from '../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-game',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    BoardComponent,
    ScoreboardComponent,
    TurnIndicatorComponent,
    ResultOverlayComponent,
    ConfettiComponent,
    BadgeComponent,
    LangToggleComponent,
    TranslatePipe,
  ],
  templateUrl: './game.component.html',
  styleUrls:   ['./game.component.scss'],
})
export class GameComponent implements OnDestroy {
  @ViewChild(ResultOverlayComponent) resultOverlay?: ResultOverlayComponent;

  private store  = inject(GameStore);
  private game   = inject(GameService);
  private socket = inject(SocketService);
  private sound  = inject(SoundService);
  private router = inject(Router);
  private i18n   = inject(TranslationService);

  readonly state     = this.store.state;
  readonly mode      = this.store.mode;
  readonly myMark    = this.store.myMark;
  readonly connected = this.store.connected;
  soundOn            = this.sound.enabled;
  activeQuickPanel: QuickPlayKind | null = null;
  customMessage = '';
  myLastMessage = signal<string | null>(null);
  private myMsgTimer: ReturnType<typeof setTimeout> | null = null;

  readonly stickers = ['😀','😂','😎','😮','😢','😡','👏','🔥','💯','🏆'];
  readonly quickMessageKeys = [
    'chat.q1',
    'chat.q2',
    'chat.q3',
    'chat.q4',
    'chat.q5',
    'chat.q6',
    'chat.q7',
    'chat.q8',
  ];

  ngOnDestroy(): void {
    if (this.myMsgTimer) clearTimeout(this.myMsgTimer);
  }

  toggleSound(): void { this.sound.toggle(); this.soundOn = this.sound.enabled; }

  openGuide(): void { this.router.navigate(['/guide']); }

  restart(): void {
    if (this.store.mode() === 'ai') {
      this.game.resetBoard();
    }
  }

  toggleQuickPanel(panel: QuickPlayKind): void {
    this.activeQuickPanel = this.activeQuickPanel === panel ? null : panel;
  }

  private showMyMessage(content: string): void {
    this.myLastMessage.set(content);
    if (this.myMsgTimer) clearTimeout(this.myMsgTimer);
    this.myMsgTimer = setTimeout(() => this.myLastMessage.set(null), 3000);
  }

  sendSticker(sticker: string): void {
    const s = this.store.state();
    if (s.mode !== 'mp' || !s.room.code || !this.socket.isAvailable()) return;
    this.socket.sendQuickPlay(s.room.code, 'sticker', sticker);
    this.showMyMessage(sticker);
    this.activeQuickPanel = null;
  }

  sendPresetMessage(key: string): void {
    const message = this.i18n.t(key);
    const s = this.store.state();
    if (s.mode !== 'mp' || !s.room.code || !this.socket.isAvailable()) return;
    this.socket.sendQuickPlay(s.room.code, 'message', message);
    this.showMyMessage(message);
    this.activeQuickPanel = null;
  }

  sendCustomMessage(): void {
    const message = this.customMessage.trim();
    if (!message) return;
    const s = this.store.state();
    if (s.mode !== 'mp' || !s.room.code || !this.socket.isAvailable()) return;
    this.socket.sendQuickPlay(s.room.code, 'message', message);
    this.showMyMessage(message);
    this.customMessage = '';
    this.activeQuickPanel = null;
  }

  goMenu(): void {
    const s = this.store.state();
    if (s.mode === 'mp' && s.room.code) this.socket.leaveRoom(s.room.code);
    this.store.patch({ room: { code: null, role: null }, mode: null, gameActive: false });
    this.router.navigate(['/menu']);
  }

  onPlayAgain(): void {
    const s = this.store.state();
    if (s.mode === 'ai') {
      this.game.resetBoard();
    } else if (s.mode === 'mp' && s.room.code) {
      this.resultOverlay?.setWaiting(true);
      this.socket.requestRematch(s.room.code);
    }
  }
}
