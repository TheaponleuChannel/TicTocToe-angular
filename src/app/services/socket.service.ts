import { Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { GameService } from './game.service';
import { ToastService } from './toast.service';
import { SoundService } from './sound.service';
import { TranslationService } from './translation.service';
import { Mark, MoveResult, QuickPlayEvent, ServerRoom } from '../models/game.models';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SocketService {
  private socket: any = null;
  private socketClientLoading: Promise<void> | null = null;
  private connecting: Promise<void> | null = null;
  readonly quickPlayEvent = signal<QuickPlayEvent | null>(null);
  readonly lastError = signal<number>(0);

  constructor(
    private game:  GameService,
    private toast: ToastService,
    private sound: SoundService,
    private router: Router,
    private i18n: TranslationService,
  ) {}

  connect(): Promise<void> {
    if (this.socket?.connected) return Promise.resolve();
    if (this.connecting) return this.connecting;

    if (typeof (window as any)['io'] === 'undefined') {
      this.connecting = this.loadSocketClient()
        .then(() => {
          this.connecting = null;
          return this.connect();
        })
        .catch(err => {
          this.connecting = null;
          this.game.store.patch({ connected: false });
          throw err;
        });
      return this.connecting;
    }

    // Clean up any stale disconnected socket before creating a new one
    if (this.socket) {
      try {
        this.socket.removeAllListeners();
        this.socket.disconnect();
      } catch {
        // ignore cleanup errors
      }
      this.socket = null;
    }

    this.connecting = new Promise((resolve, reject) => {
      this.socket = (window as any)['io'](environment.socketUrl, {
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
      });
      this.socket.once('connect', () => {
        this.connecting = null;
        this.game.store.patch({ connected: true });
        resolve();
      });
      this.socket.once('connect_error', (err: unknown) => {
        this.connecting = null;
        this.game.store.patch({ connected: false });
        reject(err);
      });
      this.socket.on('connect', () => this.game.store.patch({ connected: true }));
      this.socket.on('disconnect', () => this.game.store.patch({ connected: false }));
      this.socket.on('connect_error', () => this.game.store.patch({ connected: false }));
      this._registerHandlers();
    });

    return this.connecting.catch(e => {
      console.warn('[Socket]', e);
      throw e;
    });
  }

  private loadSocketClient(): Promise<void> {
    if (this.socketClientLoading) return this.socketClientLoading;
    this.socketClientLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${environment.socketUrl}/socket.io/socket.io.js`;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        this.socketClientLoading = null;
        script.remove();
        (window as any)._noServer = true;
        reject(new Error('Socket.IO client failed to load'));
      };
      document.head.appendChild(script);
    });
    return this.socketClientLoading;
  }

  isAvailable(): boolean { return !!this.socket?.connected; }

  private _registerHandlers(): void {
    const s = this.socket;

    s.on('room:created', (d: { room: ServerRoom }) => {
      this.game.store.patch({ room: { code: d.room.code, role: 'host' }, screen: 'waiting' });
      this.router.navigate(['/waiting']);
      this.toast.show(this.i18n.t('toast.roomCreated'), 'success');
    });

    s.on('room:joined', (d: { room: ServerRoom }) => {
      this.game.store.patch({ room: { code: d.room.code, role: 'guest' } });
    });

    s.on('game:start', (d: { room: ServerRoom }) => {
      const hp     = d.room.players.find(p => p.mark === 'X');
      const gp     = d.room.players.find(p => p.mark === 'O');
      const myMark = this.game.store.state().room.role === 'host' ? 'X' : 'O';
      this.game.startGame(
        'mp',
        hp?.nickname || this.i18n.t('common.host'),
        gp?.nickname || this.i18n.t('common.guest'),
        myMark as 'X'|'O'
      );
      this.game.applyFullServerState(d.room);
      this.toast.show(this.i18n.t('toast.gameStart'), 'success');
    });

    s.on('game:move', (d: { board: Mark[]; turn: 'X'|'O'; result: MoveResult|null; scores?: any; index?: number; mark?: 'X'|'O' }) => {
      const myMark = this.game.store.myMark();
      this.game.applyServerMove(d.board, d.turn, d.result, d.scores, d.index);
      if (d.result?.winner === 'draw') {
        this.sound.playDraw();
      } else if (d.result?.winner) {
        this.sound.playWin();
      } else if (d.mark && d.mark !== myMark) {
        this.sound.playPlace(d.mark);
      }
    });

    s.on('game:expand', (d: { gridSize: number; board: Mark[]; turn: 'X'|'O' }) => {
      this.sound.playExpand();
      this.toast.show(this.i18n.t('toast.gridExpanded', { size: d.gridSize }), 'warning', 3500);
      this.game.applyServerExpand(d.gridSize, d.board, d.turn);
    });

    s.on('game:rematch', (d: { room: ServerRoom }) => {
      this.game.applyFullServerState(d.room);
      this.toast.show(this.i18n.t('toast.rematch'), 'success');
    });

    s.on('game:rematch-waiting', () =>
      this.toast.show(this.i18n.t('toast.rematchWaiting'), '')
    );
    s.on('game:rematch-requested', () =>
      this.toast.show(this.i18n.t('toast.rematchRequested'), 'success', 4000)
    );
    s.on('room:opponent-left', (d: { nickname?: string; reason?: string; message?: string }) => {
      const key = d.reason === 'disconnected' ? 'toast.opponentDisconnected' : 'toast.opponentLeft';
      const msg = d.nickname
        ? this.i18n.t(key, { name: d.nickname })
        : (d.message || this.i18n.t('toast.opponentLeft', { name: '' }));
      this.toast.show(msg, 'warning', 4000);
      this.game.store.patch({ gameActive: false });
    });
    s.on('room:error', (d: { code?: string; message?: string }) => {
      this.lastError.set(Date.now());
      const msg = this.translateServerError(d);
      this.toast.show('⚠ ' + msg, 'error');
      this.sound.playError();
    });
    s.on('quick:play', (d: QuickPlayEvent) => this.quickPlayEvent.set(d));
  }

  private translateServerError(d: { code?: string; message?: string }): string {
    switch (d.code) {
      case 'ROOM_NOT_FOUND': return this.i18n.t('toast.roomNotFound');
      case 'ROOM_UNAVAILABLE': return this.i18n.t('toast.roomUnavailable');
      case 'NOT_YOUR_TURN': return this.i18n.t('toast.notYourTurn');
      case 'INVALID_MOVE': return this.i18n.t('toast.invalidMove');
      default: return d.message || this.i18n.t('toast.connectError');
    }
  }

  async createRoom(nickname: string): Promise<boolean> {
    try {
      await this.connect();
      this.socket.emit('room:create', { nickname });
      return true;
    } catch {
      this.toast.show(this.i18n.t('toast.connectError'), 'error', 5000);
      return false;
    }
  }

  async joinRoom(nickname: string, code: string): Promise<boolean> {
    try {
      await this.connect();
      this.socket.emit('room:join', { nickname, code: code.toUpperCase().trim() });
      return true;
    } catch {
      this.toast.show(this.i18n.t('toast.connectError'), 'error', 5000);
      return false;
    }
  }

  sendMove(code: string, index: number): void { this.socket?.emit('game:move', { code, index }); }
  sendQuickPlay(code: string, kind: 'sticker' | 'message', content: string): void {
    this.socket?.emit('quick:play', { code, kind, content });
  }
  requestRematch(code: string): void           { this.socket?.emit('game:rematch', { code }); }
  leaveRoom(code: string): void                { this.socket?.emit('room:leave', { code }); }
}
