import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslationService, Lang } from '../../../services/translation.service';

@Component({
  selector: 'app-lang-toggle',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="lang-toggle" [class.compact]="compact" role="group" aria-label="Language switcher">
      <button
        type="button"
        class="lang-btn"
        [class.active]="i18n.lang() === 'en'"
        (click)="select('en')">
        EN
      </button>
      <button
        type="button"
        class="lang-btn lang-km-btn"
        [class.active]="i18n.lang() === 'km'"
        (click)="select('km')">
        ខ្មែរ
      </button>
    </div>
  `,
  styles: [`
    .lang-toggle {
      display: inline-flex;
      align-items: center;
      padding: 3px;
      gap: 2px;
      background: rgba(13, 21, 38, 0.85);
      border: 1px solid var(--border);
      border-radius: 999px;
      backdrop-filter: blur(12px);
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.35);
    }
    .lang-btn {
      border: none;
      background: transparent;
      color: var(--dim);
      font-family: 'Orbitron', sans-serif;
      font-size: 0.62rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      padding: 0.34rem 0.68rem;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.2s ease;
      line-height: 1.1;
      white-space: nowrap;
    }
    .lang-km-btn {
      font-family: 'Noto Sans Khmer', 'Rajdhani', sans-serif;
      font-size: 0.74rem;
      letter-spacing: 0 !important;
      padding: 0.28rem 0.66rem;
    }
    .lang-btn:hover:not(.active) {
      color: var(--text);
    }
    .lang-btn.active {
      background: linear-gradient(135deg, rgba(0, 220, 255, 0.25), rgba(255, 77, 166, 0.18));
      color: var(--white);
      box-shadow: 0 0 12px rgba(0, 220, 255, 0.35);
      border: 1px solid rgba(0, 220, 255, 0.45);
    }
    .lang-toggle.compact .lang-btn {
      padding: 0.26rem 0.52rem;
      font-size: 0.56rem;
    }
    .lang-toggle.compact .lang-km-btn {
      font-size: 0.68rem;
      padding: 0.22rem 0.5rem;
    }
  `],
})
export class LangToggleComponent {
  @Input() compact = false;
  readonly i18n = inject(TranslationService);

  select(lang: Lang): void {
    this.i18n.setLang(lang);
  }
}
