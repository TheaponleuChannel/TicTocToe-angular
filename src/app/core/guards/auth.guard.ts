/**
 * auth.guard.ts
 * Prevents access to multiplayer lobby if no nickname is saved.
 * Redirects to /auth if nickname is missing.
 */
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { GameStore } from '../../store/game.store';

export const authGuard: CanActivateFn = () => {
  const store  = inject(GameStore);
  const router = inject(Router);

  let saved = '';
  try {
    saved = localStorage.getItem('ttt_nick') || '';
  } catch {
    saved = '';
  }

  const nick = (store.nickname() || saved).trim();
  if (nick.length >= 2) {
    if (!store.nickname()) store.patch({ nickname: nick });
    return true;
  }

  return router.createUrlTree(['/auth']);
};
