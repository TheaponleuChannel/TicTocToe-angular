import { Component, OnInit, OnDestroy, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { GameStore } from '../../store/game.store';
import { SocketService } from '../../services/socket.service';
import { ToastService } from '../../services/toast.service';
import { TranslationService } from '../../services/translation.service';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-lobby',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonComponent, TranslatePipe],
  templateUrl: './lobby.component.html',
  styleUrls: ['./lobby.component.scss'],
})
export class LobbyComponent implements OnInit, OnDestroy {
  private store  = inject(GameStore);
  private socket = inject(SocketService);
  private toast  = inject(ToastService);
  private router = inject(Router);
  private i18n   = inject(TranslationService);

  readonly nickname  = this.store.nickname;
  readonly connected = this.store.connected;
  code = '';
  creating = false;
  joining = false;
  private resetTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      if (this.socket.lastError() > 0) {
        this.creating = false;
        this.joining = false;
      }
    });
  }

  ngOnInit(): void {
    this.socket.connect().catch(() => {});
  }

  ngOnDestroy(): void {
    if (this.resetTimer) clearTimeout(this.resetTimer);
  }

  async create(): Promise<void> {
    if (this.creating) return;
    this.creating = true;
    const ok = await this.socket.createRoom(this.store.nickname());
    if (!ok) {
      this.creating = false;
      return;
    }
    this.resetTimer = setTimeout(() => { this.creating = false; }, 6000);
  }

  async join(): Promise<void> {
    const clean = this.code.trim().toUpperCase();
    if (clean.length !== 6) {
      this.toast.show(this.i18n.t('lobby.errorCode'), 'error');
      return;
    }
    if (this.joining) return;
    this.joining = true;
    const ok = await this.socket.joinRoom(this.store.nickname(), clean);
    if (!ok) {
      this.joining = false;
      return;
    }
    this.resetTimer = setTimeout(() => { this.joining = false; }, 6000);
  }

  changeName(): void {
    this.router.navigate(['/auth']);
  }

  back(): void {
    this.router.navigate(['/menu']);
  }
}
