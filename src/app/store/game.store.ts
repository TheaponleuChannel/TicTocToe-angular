/**
 * game.store.ts
 * ─────────────────────────────────────────────────────────────
 * Single reactive store built with Angular 18 Signals.
 * All game state lives here — components read via computed()
 * and update via the GameService API, never directly.
 *
 * Includes automatic session persistence so refreshing the page
 * mid-game restores the current board, scores, and room state.
 */
import { Injectable, signal, computed, effect } from '@angular/core';
import { GameState, Cell, Mark, AiDifficulty } from '../models/game.models';
import { environment } from '../../environments/environment';

const GRID_START    = environment.gridStart;
const SESSION_KEY   = 'ttt_active_session_v1';
const PLAYER_ID_KEY = 'ttt_player_id';
const SESSION_TTL   = 1000 * 60 * 60 * 12; // 12 hours

interface PersistedSession {
  savedAt:       number;
  mode:          GameState['mode'];
  aiDifficulty?: AiDifficulty;
  nickname:      string;
  myMark:        'X' | 'O';
  gridSize:      number;
  board:         Mark[];
  currentTurn:   'X' | 'O';
  gameActive:    boolean;
  winner:        GameState['winner'];
  winCombo:      number[];
  p1Name:        string;
  p2Name:        string;
  scores:        GameState['scores'];
  room:          GameState['room'];
  lastMoveIndex: number | null;
}

@Injectable({ providedIn: 'root' })
export class GameStore {

  /* ── Stable per-browser player ID (for MP reconnect) ───── */
  readonly playerId: string = this.loadOrCreatePlayerId();

  /* ── Private writable signal (hydrates from storage) ───── */
  private readonly _state = signal<GameState>(this.loadInitialState());

  /* ── Public read-only surface ──────────────────────────── */
  readonly state         = this._state.asReadonly();
  readonly screen        = computed(() => this._state().screen);
  readonly cells         = computed(() => this._state().cells);
  readonly gridSize      = computed(() => this._state().gridSize);
  readonly currentTurn   = computed(() => this._state().currentTurn);
  readonly gameActive    = computed(() => this._state().gameActive);
  readonly winner        = computed(() => this._state().winner);
  readonly scores        = computed(() => this._state().scores);
  readonly p1Name        = computed(() => this._state().p1Name);
  readonly p2Name        = computed(() => this._state().p2Name);
  readonly myMark        = computed(() => this._state().myMark);
  readonly mode          = computed(() => this._state().mode);
  readonly aiDifficulty  = computed(() => this._state().aiDifficulty);
  readonly room          = computed(() => this._state().room);
  readonly expanding     = computed(() => this._state().expanding);
  readonly connected     = computed(() => this._state().connected);
  readonly nickname      = computed(() => this._state().nickname);
  readonly lastMoveIndex = computed(() => this._state().lastMoveIndex);

  /* ── Derived computed ──────────────────────────────────── */
  readonly isMyTurn = computed(() => {
    const s = this._state();
    if (s.mode === 'ai' || s.mode === 'mp') return s.currentTurn === s.myMark;
    return false;
  });

  readonly turnPlayerName = computed(() => {
    const s = this._state();
    return s.currentTurn === 'X' ? s.p1Name : s.p2Name;
  });

  readonly boardFlat = computed(() => this._state().cells.map(c => c.mark));

  constructor() {
    effect(() => {
      const s = this._state();
      if (s.mode !== null || s.room.code !== null) {
        this.persistSession(s);
      } else {
        this.clearSavedSession();
      }
    });
  }

  /* ── State mutations (all go through patch) ────────────── */
  patch(partial: Partial<GameState>): void {
    this._state.update(s => ({ ...s, ...partial }));
  }

  /* ── Board helpers ─────────────────────────────────────── */
  buildCells(size: number): Cell[] {
    return Array.from({ length: size * size }, (_, i) => ({
      mark: null, isWinner: false, isNew: false, index: i,
    }));
  }

  clearSavedSession(): void {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore storage restrictions
    }
  }

  private persistSession(s: GameState): void {
    const payload: PersistedSession = {
      savedAt:       Date.now(),
      mode:          s.mode,
      aiDifficulty:  s.aiDifficulty,
      nickname:      s.nickname,
      myMark:        s.myMark,
      gridSize:      s.gridSize,
      board:         s.cells.map(c => c.mark),
      currentTurn:   s.currentTurn,
      gameActive:    s.gameActive,
      winner:        s.winner,
      winCombo:      s.winCombo,
      p1Name:        s.p1Name,
      p2Name:        s.p2Name,
      scores:        s.scores,
      room:          s.room,
      lastMoveIndex: s.lastMoveIndex,
    };
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota/restrictions
    }
  }

  private loadInitialState(): GameState {
    const base = this.createInitialState();
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return base;
      const saved = JSON.parse(raw) as Partial<PersistedSession>;
      if (!saved || typeof saved.savedAt !== 'number' || Date.now() - saved.savedAt > SESSION_TTL) {
        this.clearSavedSession();
        return base;
      }
      if (saved.mode !== 'ai' && saved.mode !== 'mp' && !saved.room?.code) {
        return base;
      }

      const size = typeof saved.gridSize === 'number' && saved.gridSize >= GRID_START
        ? saved.gridSize
        : GRID_START;
      const winSet = new Set(Array.isArray(saved.winCombo) ? saved.winCombo : []);
      const cells = this.buildCells(size);
      if (Array.isArray(saved.board) && saved.board.length === size * size) {
        saved.board.forEach((m, i) => {
          if (m === 'X' || m === 'O') {
            cells[i] = { index: i, mark: m, isWinner: winSet.has(i), isNew: false };
          }
        });
      }

      return {
        ...base,
        screen:        saved.mode ? 'game' : 'waiting',
        mode:          saved.mode ?? null,
        aiDifficulty:  (saved.aiDifficulty === 'easy' || saved.aiDifficulty === 'hard') ? saved.aiDifficulty : 'medium',
        nickname:      saved.nickname || base.nickname,
        myMark:        saved.myMark === 'O' ? 'O' : 'X',
        gridSize:      size,
        cells,
        currentTurn:   saved.currentTurn === 'O' ? 'O' : 'X',
        gameActive:    Boolean(saved.gameActive),
        winner:        saved.winner ?? null,
        winCombo:      Array.isArray(saved.winCombo) ? saved.winCombo : [],
        p1Name:        saved.p1Name || base.p1Name,
        p2Name:        saved.p2Name || base.p2Name,
        scores:        saved.scores ?? base.scores,
        room:          saved.room ?? base.room,
        expanding:     false,
        lastMoveIndex: typeof saved.lastMoveIndex === 'number' ? saved.lastMoveIndex : null,
      };
    } catch {
      this.clearSavedSession();
      return base;
    }
  }

  private loadOrCreatePlayerId(): string {
    try {
      const existing = sessionStorage.getItem(PLAYER_ID_KEY);
      if (existing && existing.length >= 8) return existing;
      const id = 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      sessionStorage.setItem(PLAYER_ID_KEY, id);
      return id;
    } catch {
      return 'p_' + Math.random().toString(36).slice(2, 10);
    }
  }

  private createInitialState(): GameState {
    let savedNick = '';
    try {
      savedNick = localStorage.getItem('ttt_nick') || '';
    } catch {
      savedNick = '';
    }
    return {
      screen:        'loading',
      mode:          null,
      aiDifficulty:  'medium',
      nickname:      savedNick,
      myMark:        'X',
      gridSize:      GRID_START,
      cells:         this.buildCells(GRID_START),
      currentTurn:   'X',
      gameActive:    false,
      winner:        null,
      winCombo:      [],
      p1Name:        'YOU',
      p2Name:        'AI',
      scores:        { p1: 0, draw: 0, p2: 0 },
      connected:     false,
      room:          { code: null, role: null },
      expanding:     false,
      lastMoveIndex: null,
    };
  }

  resetToInitial(): void {
    this.clearSavedSession();
    this._state.set(this.createInitialState());
  }
}
