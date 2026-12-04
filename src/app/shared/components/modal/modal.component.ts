/**
 * ModalComponent — Overlay modal for confirmations/prompts.
 * Usage: <app-modal [visible]="showModal" title="Confirm" (closed)="showModal=false">
 */
import { Component, Input, Output, EventEmitter, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="modal-backdrop" [class.visible]="visible" (click)="onBackdrop($event)">
      <div class="modal-box" role="dialog" aria-modal="true" [attr.aria-label]="title">
        <div class="modal-header">
          <h3 class="modal-title">{{ title }}</h3>
          <button type="button" class="modal-close" aria-label="Close" (click)="closed.emit()">✕</button>
        </div>
        <div class="modal-body"><ng-content></ng-content></div>
      </div>
    </div>`,
  styles: [`
    .modal-backdrop {
      position: fixed; inset: 0;
      background: rgba(5, 9, 18, .86);
      backdrop-filter: blur(8px);
      display: flex; align-items: center; justify-content: center;
      z-index: 200;
      opacity: 0; pointer-events: none;
      transition: opacity .25s ease;
    }
    .modal-backdrop.visible { opacity: 1; pointer-events: all; }
    .modal-box {
      background: linear-gradient(160deg, rgba(16, 27, 48, .96), rgba(9, 15, 29, .96));
      border: 1px solid rgba(0, 220, 255, .32);
      border-top-color: rgba(0, 220, 255, .5);
      border-radius: 18px;
      padding: 1.75rem 1.65rem;
      width: min(410px, 90vw);
      box-shadow: 0 0 42px rgba(0, 220, 255, .12), 0 24px 64px rgba(0, 0, 0, .68);
      transform: scale(.94) translateY(8px);
      transition: transform .25s cubic-bezier(.22, 1, .36, 1);
    }
    .modal-backdrop.visible .modal-box { transform: scale(1) translateY(0); }
    .modal-header {
      display: flex; align-items: center; justify-content: space-between; gap: .75rem;
      margin-bottom: 1rem;
    }
    .modal-title {
      font-family: var(--font-display); font-size: 1rem; font-weight: 800;
      letter-spacing: .12em; color: var(--white);
    }
    .modal-close {
      background: rgba(255, 255, 255, .05);
      border: 1px solid var(--border); border-radius: 8px;
      color: var(--dim); font-size: .85rem;
      width: 30px; height: 30px;
      display: flex; align-items: center; justify-content: center;
      cursor: pointer; transition: all .2s; flex-shrink: 0;
    }
    .modal-close:hover { color: var(--white); border-color: var(--x-color); }
    .modal-body {
      color: var(--text); font-size: .95rem; line-height: 1.6;
    }
  `]
})
export class ModalComponent {
  @Input()  title   = '';
  @Input()  visible = false;
  @Output() closed  = new EventEmitter<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.visible) {
      this.closed.emit();
    }
  }

  onBackdrop(e: MouseEvent): void {
    if ((e.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.closed.emit();
    }
  }
}
