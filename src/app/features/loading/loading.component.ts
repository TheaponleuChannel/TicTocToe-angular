import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { GameStore } from '../../store/game.store';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-loading',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="loading-wrap">
      <div class="logo-ring">
        <div class="loading-logo">
          <span class="load-x">X</span><span class="load-sep">·</span><span class="load-o">O</span>
        </div>
      </div>
      <div class="game-name">{{ 'app.title' | t }}</div>
      <div class="bar-wrap">
        <div class="bar" [style.width.%]="progress"></div>
      </div>
      <div class="status-row">
        <p class="status-text">{{ statusKey | t }}</p>
        <span class="pct">{{ progress | number:'1.0-0' }}%</span>
      </div>
    </div>`,
  styleUrls: ['./loading.component.scss'],
})
export class LoadingComponent implements OnInit, OnDestroy {
  private store  = inject(GameStore);
  private router = inject(Router);
  progress = 0;
  statusKey = 'loading.init';
  private readonly stepKeys = ['loading.assets', 'loading.neon', 'loading.ai', 'loading.ready'];
  private iv: ReturnType<typeof setInterval> | null = null;
  private navTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.iv = setInterval(() => {
      this.progress = Math.min(100, this.progress + Math.random() * 18 + 7);
      this.statusKey = this.stepKeys[Math.min(Math.floor(this.progress / 25), 3)];
      if (this.progress >= 100) {
        if (this.iv) { clearInterval(this.iv); this.iv = null; }
        this.navTimer = setTimeout(() => {
          this.store.patch({ screen: 'menu' });
          this.router.navigate(['/menu']);
        }, 320);
      }
    }, 75);
  }

  ngOnDestroy(): void {
    if (this.iv) clearInterval(this.iv);
    if (this.navTimer) clearTimeout(this.navTimer);
  }
}
