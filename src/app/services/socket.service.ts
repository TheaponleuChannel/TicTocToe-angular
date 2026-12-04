import { Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { GameService } from './game.service';
import { ToastService } from './toast.service';
import { SoundService } from './sound.service';
import { TranslationService } from './translation.service';
import { Mark, MoveResult, QuickPlayEvent, ServerRoom } from '../models/game.models';
import { environment } from '../../environments/environment';

export interface PendingMatch {
  matchId: string;
  myMark: 'X' | 'O';
  role: 'host' | 'guest';
  opponent: string;
  timeoutMs: number;
  accepted: boolean;
  opponentAccepted: boolean;
}

@Injectable({ providedIn: 'root' })
export class SocketService {
  private socket: any = null;
  private socketClientLoading: Promise<void> | null = null;
  private connecting: Promise<void> | null = null;
  readonly quickPlayEvent = signal<QuickPlayEvent | null>(null);
  readonly searchingMatch = signal<boolean>(false);
  readonly pendingMatch = signal<PendingMatch | null>(null);
  readonly opponentReconnecting = signal<{ nickname: string; graceMs: number } | null>(null);
  readonly opponentLeftEvent = signal<{ nickname: string; reason: string } | null>(null);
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
      this.socket.on('disconnect', () => {
        this.searchingMatch.set(false);
        this.pendingMatch.set(null);
        this.game.store.patch({ connected: false });
      });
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

    s.on('match:searching', () => {
      this.pendingMatch.set(null);
      this.searchingMatch.set(true);
    });

    s.on('match:cancelled', () => {
      this.searchingMatch.set(false);
      this.pendingMatch.set(null);
    });

    s.on('match:ready-check', (d: {
      matchId: string;
      myMark: 'X' | 'O';
      role: 'host' | 'guest';
      opponent: string;
      timeoutMs: number;
    }) => {
      this.searchingMatch.set(false);
      this.pendingMatch.set({
        ...d,
        accepted: false,
        opponentAccepted: false,
      });
      this.sound.playPlace(d.myMark);
    });

    s.on('match:ready-update', (d: {
      matchId: string;
      accepted: boolean;
      opponentAccepted: boolean;
    }) => {
      this.pendingMatch.update(pm =>
        pm && pm.matchId === d.matchId
          ? { ...pm, accepted: d.accepted, opponentAccepted: d.opponentAccepted }
          : pm
      );
    });

    s.on('match:declined', (d: { requeued?: boolean }) => {
      this.pendingMatch.set(null);
      if (d?.requeued) {
        this.searchingMatch.set(true);
        this.toast.show(this.i18n.t('toast.matchDeclinedRequeue'), 'warning', 3200);
      } else {
        this.searchingMatch.set(false);
      }
    });

    s.on('match:found', (d: { room: ServerRoom; role: 'host' | 'guest'; myMark: 'X' | 'O' }) => {
      this.searchingMatch.set(false);
      this.pendingMatch.set(null);
      this.opponentReconnecting.set(null);
      this.opponentLeftEvent.set(null);
      const hp = d.room.players.find(p => p.mark === 'X');
      const gp = d.room.players.find(p => p.mark === 'O');
      this.game.store.patch({ room: { code: d.room.code, role: d.role } });
      this.game.startGame(
        'mp',
        hp?.nickname || this.i18n.t('common.host'),
        gp?.nickname || this.i18n.t('common.guest'),
        d.myMark,
      );
      this.game.applyFullServerState(d.room);
      this.toast.show(this.i18n.t('toast.matchFound'), 'success');
    });

    s.on('room:created', (d: { room: ServerRoom }) => {
      this.game.store.patch({ room: { code: d.room.code, role: 'host' }, screen: 'waiting' });
      this.router.navigate(['/waiting']);
      this.toast.show(this.i18n.t('toast.roomCreated'), 'success');
    });

    s.on('room:joined', (d: { room: ServerRoom }) => {
      this.game.store.patch({ room: { code: d.room.code, role: 'guest' } });
    });

    s.on('game:start', (d: { room: ServerRoom }) => {
      this.opponentReconnecting.set(null);
      this.opponentLeftEvent.set(null);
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
        d.result.winner === myMark ? this.sound.playWin() : this.sound.playLose();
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
    s.on('room:opponent-reconnecting', (d: { nickname?: string; graceMs?: number }) => {
      this.opponentReconnecting.set({
        nickname: d.nickname || '',
        graceMs: d.graceMs || 30000,
      });
    });

    s.on('room:opponent-left', (d: { nickname?: string; reason?: string; message?: string }) => {
      this.opponentReconnecting.set(null);
      const key = d.reason === 'disconnected' ? 'toast.opponentDisconnected' : 'toast.opponentLeft';
      const msg = d.nickname
        ? this.i18n.t(key, { name: d.nickname })
        : (d.message || this.i18n.t('toast.opponentLeft', { name: '' }));
      this.toast.show(msg, 'warning', 4000);
      const st = this.game.store.state();
      this.game.store.patch({ gameActive: false });
      if (st.mode === 'mp' && !st.winner) {
        this.opponentLeftEvent.set({
          nickname: d.nickname || '',
          reason: d.reason || 'disconnected',
        });
      }
    });
    s.on('room:rejoined', (d: {
      room: ServerRoom;
      myMark: 'X' | 'O';
      role: 'host' | 'guest';
      lastMoveIndex?: number | null;
      result?: MoveResult | null;
    }) => {
      const hp = d.room.players.find(p => p.mark === 'X');
      const gp = d.room.players.find(p => p.mark === 'O');
      const size = d.room.gridSize || 12;
      const winSet = new Set(d.result?.combo ?? []);
      const cells = this.game.store.buildCells(size);
      d.room.board.forEach((m, i) => {
        if (m) cells[i] = { index: i, mark: m, isWinner: winSet.has(i), isNew: false };
      });
      this.game.store.patch({
        mode: d.room.status === 'waiting' ? null : 'mp',
        room: { code: d.room.code, role: d.role },
        myMark: d.myMark,
        p1Name: hp?.nickname || this.i18n.t('common.host'),
        p2Name: gp?.nickname || this.i18n.t('common.guest'),
        gridSize: size,
        cells,
        currentTurn: d.room.turn,
        gameActive: d.room.status === 'playing',
        winner: d.result?.winner ?? null,
        winCombo: d.result?.combo ?? [],
        expanding: false,
        scores: { p1: d.room.scores.X, draw: d.room.scores.draw, p2: d.room.scores.O },
        lastMoveIndex: typeof d.lastMoveIndex === 'number' ? d.lastMoveIndex : null,
      });
      this.toast.show(this.i18n.t('toast.rejoined'), 'success');
    });

    s.on('room:opponent-rejoined', (d: { nickname?: string; room: ServerRoom }) => {
      this.opponentReconnecting.set(null);
      this.opponentLeftEvent.set(null);
      this.game.store.patch({ gameActive: d.room.status === 'playing' });
      if (d.nickname) {
        this.toast.show(this.i18n.t('toast.opponentRejoined', { name: d.nickname }), 'success', 2500);
      }
    });

    s.on('room:rejoin-failed', () => {
      this.game.store.patch({ room: { code: null, role: null }, mode: null, gameActive: false });
      this.toast.show(this.i18n.t('toast.sessionExpired'), 'warning', 4000);
      this.router.navigate(['/menu']);
    });

    s.on('room:error', (d: { code?: string; message?: string }) => {
      this.lastError.set(Date.now());
      const msg = this.translateServerError(d);
      this.toast.show('⚠ ' + msg, 'error');
      this.sound.playError();
    });
    s.on('quick:play', (d: QuickPlayEvent) => {
      this.quickPlayEvent.set(d);
      if (d.kind === 'message' && d.voice !== false) {
        this.sound.speak(d.content, d.lang);
      } else {
        this.sound.playChatPop();
      }
    });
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

  async searchMatch(nickname: string): Promise<boolean> {
    try {
      await this.connect();
      this.searchingMatch.set(true);
      let acked = false;
      const ackTimeout = setTimeout(() => {
        if (!acked && this.searchingMatch()) {
          this.searchingMatch.set(false);
          this.toast.show(this.i18n.t('toast.connectError'), 'error', 5000);
        }
      }, 4500);
      this.socket.emit(
        'match:search',
        { nickname, playerId: this.game.store.playerId },
        () => {
          acked = true;
          clearTimeout(ackTimeout);
        },
      );
      return true;
    } catch {
      this.searchingMatch.set(false);
      this.toast.show(this.i18n.t('toast.connectError'), 'error', 5000);
      return false;
    }
  }

  cancelMatchSearch(): void {
    this.searchingMatch.set(false);
    this.pendingMatch.set(null);
    this.socket?.emit('match:cancel');
  }

  acceptMatch(matchId: string): void {
    this.pendingMatch.update(pm => pm && pm.matchId === matchId ? { ...pm, accepted: true } : pm);
    this.socket?.emit('match:accept', { matchId });
  }

  declineMatch(matchId: string): void {
    this.pendingMatch.set(null);
    this.searchingMatch.set(false);
    this.socket?.emit('match:decline', { matchId });
  }

  async createRoom(nickname: string): Promise<boolean> {
    try {
      await this.connect();
      this.socket.emit('room:create', { nickname, playerId: this.game.store.playerId });
      return true;
    } catch {
      this.toast.show(this.i18n.t('toast.connectError'), 'error', 5000);
      return false;
    }
  }

  async joinRoom(nickname: string, code: string): Promise<boolean> {
    try {
      await this.connect();
      this.socket.emit('room:join', {
        nickname,
        code: code.toUpperCase().trim(),
        playerId: this.game.store.playerId,
      });
      return true;
    } catch {
      this.toast.show(this.i18n.t('toast.connectError'), 'error', 5000);
      return false;
    }
  }

  async rejoinRoom(code: string, nickname: string): Promise<boolean> {
    try {
      await this.connect();
      this.socket.emit('room:rejoin', {
        code: code.toUpperCase().trim(),
        nickname,
        playerId: this.game.store.playerId,
        mark: this.game.store.myMark(),
      });
      return true;
    } catch {
      this.toast.show(this.i18n.t('toast.connectError'), 'error', 5000);
      return false;
    }
  }

  sendMove(code: string, index: number): void { this.socket?.emit('game:move', { code, index }); }
  sendQuickPlay(
    code: string,
    kind: 'sticker' | 'message',
    content: string,
    voice = true,
    lang: 'en' | 'km' = 'en',
  ): void {
    this.socket?.emit('quick:play', { code, kind, content, voice, lang });
  }
  requestRematch(code: string): void           { this.socket?.emit('game:rematch', { code }); }
  leaveRoom(code: string): void {
    this.opponentReconnecting.set(null);
    this.opponentLeftEvent.set(null);
    this.socket?.emit('room:leave', { code });
  }
}
