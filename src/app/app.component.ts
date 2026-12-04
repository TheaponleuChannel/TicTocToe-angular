/**
 * app.component.ts
 * ─────────────────────────────────────────────────────────────
 * Root shell component. Hosts:
 *  - <router-outlet> for all feature screens
 *  - Global floating language switcher (EN / ខ្មែរ) on non-game screens
 *  - Layout-level singletons: toast
 *  - Background decoration (nebula orbs, stars, scanlines)
 */
import { Component, inject, signal, OnDestroy } from '@angular/core';
import { Router, NavigationEnd, RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
import { Subscription, filter } from 'rxjs';
import { ToastComponent } from './layout/components/toast/toast.component';
import { LangToggleComponent } from './shared/components/lang-toggle/lang-toggle.component';
import { TranslationService } from './services/translation.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, CommonModule, ToastComponent, LangToggleComponent],
  template: `
    <!-- Background layers (always present) -->
    <div class="app-shell">
      <div class="bg-orb orb-x" aria-hidden="true"></div>
      <div class="bg-orb orb-o" aria-hidden="true"></div>
      <div class="bg-stars"     aria-hidden="true"></div>
      <div class="scanlines"    aria-hidden="true"></div>

      <!-- Floating language switcher (hidden on /game where topbar hosts it) -->
      <div class="global-lang-bar" *ngIf="!isGameRoute()">
        <app-lang-toggle></app-lang-toggle>
      </div>

      <!-- Feature screens rendered here by the router -->
      <main class="screen-host" role="main">
        <router-outlet></router-outlet>
      </main>
    </div>

    <!-- Layout-level singletons (outside router flow) -->
    <app-toast></app-toast>`,
  styleUrls: ['./app.component.scss'],
})
export class AppComponent implements OnDestroy {
  // Eagerly initialize TranslationService so <html lang> and body class sync on startup
  private readonly i18n = inject(TranslationService);
  private readonly router = inject(Router);
  readonly isGameRoute = signal(false);
  private sub: Subscription;

  constructor() {
    this.isGameRoute.set(this.router.url.startsWith('/game'));
    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(e => {
        this.isGameRoute.set(e.urlAfterRedirects.startsWith('/game'));
      });
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }
}
