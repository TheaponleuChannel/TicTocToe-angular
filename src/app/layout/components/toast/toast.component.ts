import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService } from '../../../services/toast.service';
import { trigger, transition, style, animate } from '@angular/animations';

@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [CommonModule],
  animations: [
    trigger('toastAnim', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(12px) scale(.95)' }),
        animate('280ms cubic-bezier(.3,1.5,.5,1)', style({ opacity: 1, transform: 'none' })),
      ]),
      transition(':leave', [
        animate('220ms ease', style({ opacity: 0, transform: 'translateY(8px) scale(.95)' })),
      ]),
    ]),
  ],
  template: `
    <div class="toast-container" aria-live="polite">
      <div *ngFor="let t of svc.toasts(); trackBy: trackToast"
           @toastAnim
           class="toast"
           [ngClass]="t.type ? 'toast--' + t.type : ''"
           (click)="svc.dismiss(t.id)">
        {{ t.message }}
      </div>
    </div>`,
  styles: [`
    .toast-container {
      position: fixed; bottom: calc(1.25rem + env(safe-area-inset-bottom));
      left: 50%; transform: translateX(-50%);
      display: flex; flex-direction: column; gap: .5rem; align-items: center;
      z-index: 9999; pointer-events: none;
      width: min(92vw, 460px);
    }
    .toast {
      font-family: var(--font-display); font-size: .72rem; letter-spacing: .08em;
      background: rgba(10, 18, 34, .96);
      border: 1px solid rgba(0, 220, 255, .5);
      border-radius: 999px; padding: .68rem 1.35rem; color: #fff;
      max-width: 100%; white-space: normal; text-align: center; line-height: 1.35;
      pointer-events: all; cursor: pointer;
      backdrop-filter: blur(12px);
      box-shadow: 0 0 22px rgba(0, 220, 255, .22), 0 8px 24px rgba(0, 0, 0, .55);
    }
    .toast--error   { border-color: rgba(255, 77, 166, .68); color: #ff6eb6; }
    .toast--warning { border-color: rgba(255, 209, 102, .68); color: #ffd166; }
    .toast--success { border-color: rgba(0, 220, 255, .75); }
    .toast--info    { border-color: rgba(100, 180, 255, .65); color: #7ec4ff; }
  `]
})
export class ToastComponent {
  svc = inject(ToastService);
  trackToast = (_: number, t: any) => t.id;
}
