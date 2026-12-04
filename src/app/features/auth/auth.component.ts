import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { GameService } from '../../services/game.service';
import { ToastService } from '../../services/toast.service';
import { TranslationService } from '../../services/translation.service';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { AutofocusDirective } from '../../shared/directives/autofocus.directive';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonComponent, AutofocusDirective, TranslatePipe],
  template: `
    <div class="panel">
      <button class="btn-back" type="button" (click)="back()">‹ {{ 'common.back' | t }}</button>
      <div class="auth-emblem" aria-hidden="true">⚡</div>
      <h2 class="panel-title">{{ 'auth.title' | t }}</h2>
      <p  class="panel-sub">{{ 'auth.sub' | t }}</p>
      <div class="input-group">
        <input class="neon-input" [(ngModel)]="name" appAutofocus
               [placeholder]="'auth.placeholder' | t" maxlength="16"
               (keydown.enter)="login()" autocomplete="off" />
        <span class="char-count">{{ name.trim().length }}/16</span>
      </div>
      <app-button variant="primary" style="width:100%" (clicked)="login()">
        {{ 'auth.continue' | t }}
      </app-button>
    </div>`,
  styleUrls: ['./auth.component.scss'],
})
export class AuthComponent implements OnInit {
  private game  = inject(GameService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private route  = inject(ActivatedRoute);
  private i18n   = inject(TranslationService);
  name = '';

  ngOnInit(): void {
    this.name = this.game.loadNickname();
  }

  login(): void {
    const n = this.name.trim();
    if (!n || n.length < 2) {
      this.toast.show(this.i18n.t('auth.errorMin'), 'error');
      return;
    }
    this.game.saveNickname(n);
    if (this.route.snapshot.queryParamMap.get('next') === 'match') {
      this.router.navigate(['/menu'], { queryParams: { autoMatch: '1' } });
    } else {
      this.router.navigate(['/lobby']);
    }
  }

  back(): void {
    this.router.navigate(['/menu']);
  }
}
