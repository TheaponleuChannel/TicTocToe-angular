/**
 * ButtonComponent — Shared reusable neon button.
 * Usage: <app-button variant="primary" [disabled]="loading" (clicked)="doSomething()">Label</app-button>
 */
import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

@Component({
  selector: 'app-button',
  standalone: true,
  imports: [CommonModule],
  template: `
    <button
      type="button"
      class="btn"
      [ngClass]="['btn-' + variant, loading ? 'loading' : '']"
      [disabled]="disabled || loading"
      (click)="!disabled && !loading && clicked.emit($event)">
      <span *ngIf="loading" class="spinner"></span>
      <ng-content></ng-content>
    </button>`,
  styles: [`
    :host { display: inline-flex; }
    .btn {
      width: 100%;
      display: flex; align-items: center; justify-content: center; gap: .6rem;
      font-family: var(--font-display); font-size: .78rem; font-weight: 700; letter-spacing: .12em;
      border: none; border-radius: 12px; padding: .88rem 1.4rem; cursor: pointer;
      text-transform: uppercase; transition: all .22s cubic-bezier(.22, 1, .36, 1);
      position: relative; overflow: hidden;
      -webkit-tap-highlight-color: transparent;
    }
    .btn:disabled { opacity: .45; cursor: not-allowed; transform: none !important; }
    .btn:not(:disabled):active { transform: translateY(0) scale(.98); }
    .btn-primary {
      background: linear-gradient(135deg, rgba(0, 220, 255, .18), rgba(0, 220, 255, .06));
      border: 1px solid rgba(0, 220, 255, .55); color: var(--x-color);
      box-shadow: 0 0 20px rgba(0, 220, 255, .24);
    }
    .btn-primary:not(:disabled):hover {
      background: linear-gradient(135deg, rgba(0, 220, 255, .26), rgba(0, 220, 255, .1));
      border-color: var(--x-color);
      box-shadow: 0 0 28px rgba(0, 220, 255, .52);
      transform: translateY(-2px);
    }
    .btn-secondary {
      background: linear-gradient(135deg, rgba(255, 77, 166, .16), rgba(255, 77, 166, .05));
      border: 1px solid rgba(255, 77, 166, .5); color: var(--o-color);
      box-shadow: 0 0 20px rgba(255, 77, 166, .2);
    }
    .btn-secondary:not(:disabled):hover {
      background: linear-gradient(135deg, rgba(255, 77, 166, .24), rgba(255, 77, 166, .09));
      border-color: var(--o-color);
      box-shadow: 0 0 28px rgba(255, 77, 166, .48);
      transform: translateY(-2px);
    }
    .btn-ghost {
      background: rgba(255, 255, 255, .04);
      border: 1px solid rgba(0, 220, 255, .2);
      color: var(--text);
    }
    .btn-ghost:not(:disabled):hover {
      background: rgba(255, 255, 255, .08);
      border-color: rgba(255, 255, 255, .36);
      color: var(--white);
      transform: translateY(-1px);
    }
    .btn-danger {
      background: rgba(255, 77, 77, .1);
      border: 1px solid rgba(255, 77, 77, .45);
      color: #ff6b6b;
    }
    .spinner {
      width: 14px; height: 14px;
      border: 2px solid rgba(255, 255, 255, .22);
      border-top-color: currentColor;
      border-radius: 50%; animation: spin .6s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  `]
})
export class ButtonComponent {
  @Input() variant:  ButtonVariant = 'primary';
  @Input() disabled  = false;
  @Input() loading   = false;
  @Output() clicked  = new EventEmitter<MouseEvent>();
}
