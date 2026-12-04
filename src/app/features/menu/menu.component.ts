import { Component, OnInit, OnDestroy, inject, effect, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { GameService } from '../../services/game.service';
import { GameStore } from '../../store/game.store';
import { SocketService } from '../../services/socket.service';
import { TranslationService } from '../../services/translation.service';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';
import { AiDifficulty } from '../../models/game.models';

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [CommonModule, ButtonComponent, ModalComponent, TranslatePipe],
  templateUrl: './menu.component.html',
  styleUrls: ['./menu.component.scss'],
})
export class MenuComponent implements OnInit, OnDestroy {
  private game   = inject(GameService);
  private store  = inject(GameStore);
  private socket = inject(SocketService);
  private router = inject(Router);
  private route  = inject(ActivatedRoute);
  private i18n   = inject(TranslationService);

  readonly connected    = this.store.connected;
  readonly searching    = this.socket.searchingMatch;
  readonly pendingMatch = this.socket.pendingMatch;
  readonly searchSec    = signal(0);
  readonly readySec     = signal(15);
  readonly elapsedText = computed(() => {
    const s = this.searchSec();
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  });

  showAiPicker = false;

  readonly aiLevels: { id: AiDifficulty; icon: string; labelKey: string; hintKey: string }[] = [
    { id: 'easy',   icon: '🌱', labelKey: 'ai.easy',   hintKey: 'ai.easyHint' },
    { id: 'medium', icon: '⚡', labelKey: 'ai.medium', hintKey: 'ai.mediumHint' },
    { id: 'hard',   icon: '🔥', labelKey: 'ai.hard',   hintKey: 'ai.hardHint' },
  ];

  typeText = '';
  private readonly phraseKeys = ['menu.phrase1', 'menu.phrase2', 'menu.phrase3', 'menu.phrase4'];
  private pi = 0;
  private ci = 0;
  private del = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private searchTimer: ReturnType<typeof setInterval> | null = null;
  private readyTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // Restart typewriter cleanly when user switches language
    effect(() => {
      this.i18n.lang();
      this.resetTypewriter();
    });

    effect(() => {
      const isSearching = this.socket.searchingMatch();
      if (this.searchTimer) {
        clearInterval(this.searchTimer);
        this.searchTimer = null;
      }
      if (isSearching) {
        this.searchSec.set(0);
        this.searchTimer = setInterval(() => {
          this.searchSec.update(v => v + 1);
        }, 1000);
      }
    }, { allowSignalWrites: true });

    effect(() => {
      const pm = this.socket.pendingMatch();
      if (this.readyTimer) {
        clearInterval(this.readyTimer);
        this.readyTimer = null;
      }
      if (pm) {
        this.readySec.set(Math.max(1, Math.ceil(pm.timeoutMs / 1000)));
        this.readyTimer = setInterval(() => {
          this.readySec.update(sec => (sec > 0 ? sec - 1 : 0));
        }, 1000);
      }
    }, { allowSignalWrites: true });
  }

  ngOnInit(): void {
    this.socket.connect().catch(() => {});
    if (this.route.snapshot.queryParamMap.get('autoMatch') === '1') {
      this.router.navigate([], { replaceUrl: true, queryParams: {} });
      this.findMatch();
    }
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.searchTimer) clearInterval(this.searchTimer);
    if (this.readyTimer) clearInterval(this.readyTimer);
    if (this.socket.searchingMatch()) {
      this.socket.cancelMatchSearch();
    }
    const pm = this.socket.pendingMatch();
    if (pm) {
      this.socket.declineMatch(pm.matchId);
    }
  }

  private resetTypewriter(): void {
    if (this.timer) clearTimeout(this.timer);
    this.pi = 0;
    this.ci = 0;
    this.del = false;
    this.typeText = '';
    this.tick();
  }

  private tick(): void {
    const phrase = this.i18n.t(this.phraseKeys[this.pi]);
    const chars = Array.from(phrase);
    if (!this.del) {
      this.ci = Math.min(chars.length, this.ci + 1);
      this.typeText = chars.slice(0, this.ci).join('');
      if (this.ci >= chars.length) {
        this.timer = setTimeout(() => { this.del = true; this.tick(); }, 2200);
        return;
      }
    } else {
      this.ci = Math.max(0, this.ci - 1);
      this.typeText = chars.slice(0, this.ci).join('');
      if (this.ci === 0) {
        this.del = false;
        this.pi = (this.pi + 1) % this.phraseKeys.length;
      }
    }
    this.timer = setTimeout(() => this.tick(), this.del ? 35 : 75);
  }

  openAiPicker(): void {
    this.showAiPicker = true;
  }

  closeAiPicker(): void {
    this.showAiPicker = false;
  }

  startAI(difficulty: AiDifficulty = 'medium'): void {
    this.showAiPicker = false;
    const nick = this.game.loadNickname() || this.i18n.t('common.you');
    this.game.startGame('ai', nick, this.i18n.t('common.ai'), 'X', difficulty);
  }

  async findMatch(): Promise<void> {
    const saved = this.game.loadNickname().trim();
    if (saved.length < 2) {
      this.router.navigate(['/auth'], { queryParams: { next: 'match' } });
      return;
    }
    this.store.patch({ nickname: saved });
    if (this.searching()) return;
    await this.socket.searchMatch(saved);
  }

  cancelSearch(): void {
    this.socket.cancelMatchSearch();
  }

  enterMatchedGame(): void {
    const pm = this.pendingMatch();
    if (!pm || pm.accepted) return;
    this.socket.acceptMatch(pm.matchId);
  }

  declineMatchedGame(): void {
    const pm = this.pendingMatch();
    if (!pm) return;
    this.socket.declineMatch(pm.matchId);
  }

  goFriend(): void {
    const saved = this.game.loadNickname().trim();
    if (saved.length >= 2) {
      this.store.patch({ nickname: saved });
      this.router.navigate(['/lobby']);
    } else {
      this.router.navigate(['/auth']);
    }
  }

  openGuide(): void {
    this.router.navigate(['/guide']);
  }
}
