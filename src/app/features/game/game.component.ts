import { Component, OnInit, OnDestroy, HostListener, inject, ViewChild, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { GameStore }   from '../../store/game.store';
import { QuickPlayKind } from '../../models/game.models';
import { GameService } from '../../services/game.service';
import { SocketService } from '../../services/socket.service';
import { SoundService }  from '../../services/sound.service';
import { ToastService }  from '../../services/toast.service';
import { TranslationService } from '../../services/translation.service';
import { BoardComponent }         from './components/board/board.component';
import { ScoreboardComponent }    from './components/scoreboard/scoreboard.component';
import { TurnIndicatorComponent } from './components/turn-indicator/turn-indicator.component';
import { ResultOverlayComponent } from './components/result-overlay/result-overlay.component';
import { ConfettiComponent }      from '../../layout/components/confetti/confetti.component';
import { BadgeComponent }         from '../../shared/components/badge/badge.component';
import { ButtonComponent }        from '../../shared/components/button/button.component';
import { ModalComponent }         from '../../shared/components/modal/modal.component';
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
    ButtonComponent,
    ModalComponent,
    LangToggleComponent,
    TranslatePipe,
  ],
  templateUrl: './game.component.html',
  styleUrls:   ['./game.component.scss'],
})
export class GameComponent implements OnInit, OnDestroy {
  @ViewChild(ResultOverlayComponent) resultOverlay?: ResultOverlayComponent;
  @ViewChild(BoardComponent) boardComp?: BoardComponent;

  private store  = inject(GameStore);
  private game   = inject(GameService);
  private socket = inject(SocketService);
  private sound  = inject(SoundService);
  private toast  = inject(ToastService);
  private router = inject(Router);
  private i18n   = inject(TranslationService);

  readonly state     = this.store.state;
  readonly mode      = this.store.mode;
  readonly aiDifficulty = this.store.aiDifficulty;
  readonly myMark    = this.store.myMark;
  readonly connected = this.store.connected;
  readonly opponentReconnecting = this.socket.opponentReconnecting;
  soundOn            = this.sound.enabled;
  voiceChatOn        = true;
  activeQuickPanel: QuickPlayKind | null = null;
  customMessage = '';
  myLastMessage = signal<string | null>(null);
  reconnectSeconds = signal<number>(30);
  showExitConfirm = false;
  showOpponentLeftModal = false;
  private myMsgTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      const ev = this.socket.opponentLeftEvent();
      this.showOpponentLeftModal = !!ev;
    });

    effect(() => {
      const rec = this.socket.opponentReconnecting();
      if (this.reconnectTimer) {
        clearInterval(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (rec) {
        this.activeQuickPanel = null;
        this.reconnectSeconds.set(Math.max(1, Math.ceil(rec.graceMs / 1000)));
        this.reconnectTimer = setInterval(() => {
          this.reconnectSeconds.update(sec => (sec > 0 ? sec - 1 : 0));
        }, 1000);
      }
    }, { allowSignalWrites: true });
  }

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

  ngOnInit(): void {
    const s = this.store.state();
    if (s.mode === 'mp' && s.room.code && !this.socket.isAvailable()) {
      this.socket.rejoinRoom(s.room.code, s.nickname || this.game.loadNickname());
    }
  }

  ngOnDestroy(): void {
    if (this.myMsgTimer) clearTimeout(this.myMsgTimer);
    if (this.reconnectTimer) clearInterval(this.reconnectTimer);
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

  toggleVoiceChat(): void {
    this.voiceChatOn = !this.voiceChatOn;
  }

  sendPresetMessage(key: string): void {
    const message = this.i18n.t(key);
    const s = this.store.state();
    if (s.mode !== 'mp' || !s.room.code || !this.socket.isAvailable()) return;
    const lang = this.i18n.lang();
    this.socket.sendQuickPlay(s.room.code, 'message', message, this.voiceChatOn, lang);
    if (this.voiceChatOn) this.sound.speak(message, lang);
    this.showMyMessage(message);
    this.activeQuickPanel = null;
  }

  sendCustomMessage(): void {
    const message = this.customMessage.trim();
    if (!message) return;
    const s = this.store.state();
    if (s.mode !== 'mp' || !s.room.code || !this.socket.isAvailable()) return;
    const lang = this.i18n.lang();
    this.socket.sendQuickPlay(s.room.code, 'message', message, this.voiceChatOn, lang);
    if (this.voiceChatOn) this.sound.speak(message, lang);
    this.showMyMessage(message);
    this.customMessage = '';
    this.activeQuickPanel = null;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    const s = this.store.state();
    if (s.gameActive && !s.winner) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  requestExit(): void {
    const s = this.store.state();
    if (s.gameActive && !s.winner) {
      this.activeQuickPanel = null;
      this.showExitConfirm = true;
      return;
    }
    this.goMenu();
  }

  cancelExit(): void {
    this.showExitConfirm = false;
  }

  confirmExit(): void {
    this.showExitConfirm = false;
    this.goMenu();
  }

  continueVsAi(): void {
    const s = this.store.state();
    if (s.room.code) this.socket.leaveRoom(s.room.code);
    this.socket.opponentLeftEvent.set(null);
    this.showOpponentLeftModal = false;

    const aiLabel = this.i18n.t('common.ai');
    this.store.patch({
      mode: 'ai',
      room: { code: null, role: null, rejoinToken: null },
      p1Name: s.myMark === 'X' ? s.p1Name : aiLabel,
      p2Name: s.myMark === 'O' ? s.p2Name : aiLabel,
      gameActive: true,
    });
    this.toast.show(this.i18n.t('toast.continuedAi'), 'success');

    // If it was the disconnected opponent's turn, let AI move immediately
    if (this.store.currentTurn() !== s.myMark) {
      this.boardComp?.triggerAIMove();
    }
  }

  goMenu(): void {
    const s = this.store.state();
    if (s.mode === 'mp' && s.room.code) this.socket.leaveRoom(s.room.code);
    this.socket.opponentLeftEvent.set(null);
    this.showOpponentLeftModal = false;
    this.store.patch({ room: { code: null, role: null, rejoinToken: null }, mode: null, gameActive: false });
    this.router.navigate(['/menu']);
  }

  onPlayAgain(): void {
    const s = this.store.state();
    if (s.mode === 'ai') {
      const nextFirst: 'X' | 'O' = s.winner === 'X'
        ? 'O'
        : s.winner === 'O'
          ? 'X'
          : s.myMark;
      this.game.resetBoard(false, nextFirst);
      if (nextFirst !== s.myMark) {
        this.boardComp?.triggerAIMove();
      }
    } else if (s.mode === 'mp' && s.room.code) {
      this.resultOverlay?.setWaiting(true);
      this.socket.requestRematch(s.room.code);
    }
  }
}
