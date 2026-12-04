# ⬡ NEON GOMOKU — Angular 18

> Cross-device **5-in-a-row** Gomoku with a neon cyberpunk theme, **English & Khmer (`EN` / `ខ្មែរ`)** localization, **3-level AI**, **Auto Matchmaking**, and **Voice Quick Chat**.  
> Built with **Angular 18 Signals · Lazy-loaded Routes · Socket.IO · Web Audio & Speech API**

---

## ✨ Key Features

- **🌐 Bilingual UI (`EN` / `ខ្មែរ`)** — Instant language switcher across every screen, modal, toast, and guide with `Noto Sans Khmer` typography tuning and `localStorage` persistence.
- **🤖 3 AI Difficulty Levels** — Choose **Easy** (`ងាយស្រួល`), **Medium** (`មធ្យម`), or **Hard** (`ពិបាក`, with open-3 / open-4 / double-threat fork detection) from the Main Menu.
- **⚡ Auto Matchmaking + Ready-Check** — Find a random online opponent directly from the Main Menu with an animated radar modal, followed by a 15-second **Match Found** confirmation (`Enter Game` / `Decline`) before the round begins.
- **🎮 Private Online Rooms** — Create a 6-character room code or join a friend's room across devices.
- **🔄 Refresh Persistence & Reconnect Loader** — Active game state (board, scores, AI level, room) survives page refresh via per-tab `sessionStorage`. In multiplayer, a 30-second disconnect grace period shows a live reconnecting loader to the opponent and automatically resumes play when reconnected (or offers **Continue vs AI** if the opponent leaves).
- **⚖️ Fair Rematch First-Move Rule** — In the next match (both VS AI and Online Multiplayer), the player who lost the previous round gets the first move.
- **🏆 Winning Line Preview** — Victory/defeat popups render a cropped mini-board around the winning 5-in-a-row with an animated glowing SVG strike-through line.
- **🗣️ Quick Chat Stickers & Voice Read-Aloud** — Send stickers, preset phrases, or custom messages with receiver-only voice playback (native Web Speech API + `/tts` MP3 fallback in `server.js` for Khmer & English on all browsers).
- **🛡️ Exit Confirmation** — In-game confirmation modal and `beforeunload` warning prevent accidental exits mid-match.
- **⊞ Dynamic Grid Expansion** — Starts on a **12×12** grid and automatically expands (`12×12 → 24×24 → 48×48`) if the board fills with no winner.

---

## 🚀 Quick Start

```bash
npm install

# Development (hot reload — two terminals)
npm run server   # Terminal 1: Socket.IO + TTS server on :3000
npm start        # Terminal 2: Angular dev server on :4200

# Or run both at once
npm run dev

# Production preview (build → serve on :3000)
npm run preview
```

Open **http://localhost:4200** in dev mode, or **http://localhost:3000** after `npm run preview`.

---

## 📁 Project Structure

```
neon-gomoku/
│
├── server.js                        ← Node.js + Socket.IO backend (rooms, matchmaking, rejoin, /tts)
├── proxy.conf.json                  ← Dev proxy: /socket.io → :3000
├── angular.json                     ← Build config + env file replacements
├── package.json
├── tsconfig.json / tsconfig.app.json
│
└── src/
    ├── main.ts                      ← bootstrapApplication() entry
    ├── index.html                   ← Shell HTML + Orbitron / Rajdhani / Noto Sans Khmer fonts
    ├── styles.scss                  ← Global design tokens, neon theme & Khmer typography rules
    │
    ├── environments/
    │   ├── environment.ts           ← Dev: http://localhost:3000 (gridStart:12, winLength:5)
    │   └── environment.production.ts← Prod: swapped in at build time by angular.json
    │
    └── app/
        ├── app.component.ts         ← Root shell: ambient orbs, router-outlet, global lang toggle, toast
        ├── app.component.scss
        ├── app.config.ts            ← provideRouter · provideAnimations · provideHttpClient
        ├── app.routes.ts            ← Lazy-loaded routes with canActivate guards
        │
        ├── models/
        │   └── game.models.ts       ← All TypeScript interfaces & types (incl. AiDifficulty, QuickPlayEvent)
        │
        ├── store/
        │   └── game.store.ts        ← Signal store + per-tab sessionStorage persistence
        │
        ├── services/
        │   ├── game.service.ts      ← Win detection · 3-level AI · board ops · grid expansion
        │   ├── socket.service.ts    ← Socket.IO client (matchmaking, ready-check, rejoin, quick chat)
        │   ├── sound.service.ts     ← Web Audio synth sounds + Web Speech / /tts voice playback
        │   ├── toast.service.ts     ← Signal-based toast notifications
        │   └── translation.service.ts ← Signal-based EN / KM i18n dictionary & switcher
        │
        ├── core/                    ← App-wide singletons (guards, interceptors, directives, pipes)
        │   ├── guards/
        │   │   ├── auth.guard.ts        ← Requires nickname → redirects /auth
        │   │   ├── game-active.guard.ts ← Requires active session → redirects /menu
        │   │   └── room.guard.ts        ← Requires room code → redirects /lobby
        │   ├── interceptors/
        │   │   ├── logging.interceptor.ts  ← Dev HTTP logging
        │   │   └── error.interceptor.ts    ← Global HTTP error → toast
        │   ├── directives/
        │   │   ├── neon-hover.directive.ts ← Glow on hover (X or O color)
        │   │   └── click-sound.directive.ts← UI click sound on any element
        │   └── pipes/
        │       ├── truncate.pipe.ts        ← Truncate string with ellipsis
        │       └── mark-color.pipe.ts      ← Mark → CSS var color string
        │
        ├── shared/                  ← Reusable UI components & utilities
        │   ├── components/
        │   │   ├── button/          ← <app-button variant="primary|secondary|ghost|danger">
        │   │   ├── input/           ← <app-input> — ControlValueAccessor neon input
        │   │   ├── panel/           ← <app-panel title="" subtitle=""> glassmorphism card
        │   │   ├── badge/           ← <app-badge color="x|o|draw|dim"> pill badge
        │   │   ├── modal/           ← <app-modal [visible]="" title="" (closed)=""> (ESC + backdrop)
        │   │   └── lang-toggle/     ← <app-lang-toggle> EN / ខ្មែរ pill switcher
        │   ├── directives/
        │   │   ├── autofocus.directive.ts  ← Focus after view init
        │   │   └── ripple.directive.ts     ← Material ripple on click
        │   └── pipes/
        │       ├── uppercase-mark.pipe.ts  ← Player name → uppercase truncated label
        │       └── translate.pipe.ts       ← {{ 'key' | t:{ param } }} reactive i18n pipe
        │
        ├── layout/                  ← Persistent UI
        │   └── components/
        │       ├── toast/           ← Animated Signal-driven toast notifications
        │       └── confetti/        ← Canvas confetti (fires via effect() on win)
        │
        └── features/                ← Lazy-loaded page components (1 per route)
            ├── loading/             ← /loading  — animated logo ring & progress bar
            ├── menu/                ← /menu     — Play vs AI (level picker), Find Match (radar + ready-check), Play with Friend, Guide
            ├── auth/                ← /auth     — nickname entry (guest login + auto-return to match)
            ├── lobby/               ← /lobby    — create or join private room + editable callsign
            ├── waiting/             ← /waiting  — room code copy + live connection status
            ├── guide/               ← /guide    — full localized How to Play reference
            └── game/                ← /game     — main game screen, exit confirm, reconnect loader, Continue vs AI, quick chat
                └── components/
                    ├── board/           ← NxN grid, last-move neon frame, expansion animation
                    ├── scoreboard/      ← P1 / Draws / P2 with active-turn glow & chat bubbles
                    ├── turn-indicator/  ← Current turn & player mark badge
                    └── result-overlay/  ← Win/draw popup with animated winning-line mini-board preview
```

---

## 🏗️ Angular 18 Patterns Used

| Pattern | Where | Detail |
|---|---|---|
| **Signals** (`signal`, `computed`, `effect`) | `GameStore`, `TranslationService`, `SocketService`, `ToastService` | Reactive state without boilerplate subscriptions |
| **Standalone components** | Every component | Zero NgModules |
| **Lazy-loaded routes** | `app.routes.ts` | Each screen bundle loads on demand |
| **Functional guards** | `core/guards/` | `CanActivateFn` returning `UrlTree` |
| **Functional interceptors** | `core/interceptors/` | `HttpInterceptorFn` registered in `app.config.ts` |
| **`inject()`** | Components & services | Clean functional dependency injection |
| **`ChangeDetectionStrategy.OnPush`** | `BoardComponent` | Fast rendering on large expandable grids |
| **`TrackByFunction`** | Board cell loop | Preserves DOM nodes across updates |
| **`withViewTransitions()`** | `app.config.ts` | Smooth browser view transitions between routes |

---

## 🎮 Gameplay Rules

| Rule | Detail |
|---|---|
| Win condition | **5 in a row** — horizontal, vertical, or diagonal |
| Starting grid | **12×12** (144 cells) |
| Grid expansion | Doubles when full (`12×12 → 24×24 → 48×48`), preserving pieces in the center |
| Next-match turn | The player who **lost** the previous round gets the first move (alternates on draw) |
| AI levels | **Easy** (relaxed), **Medium** (tactical), **Hard** (open-3/open-4 & fork detection) |
| Multiplayer | Auto matchmaking with ready-check, private rooms, 30s reconnect grace period, and voice quick chat |

---

## 🌐 Cross-Device Play & Deployment

**LAN:** Run `npm run preview`, find your IP (`ipconfig` / `ifconfig`), and share `http://YOUR_IP:3000`.

**Internet:**
- **Backend** ([Render.com](https://render.com) or [Railway.app](https://railway.app)):
  - Build command: `npm install && npm run build`
  - Start command: `node server.js`
  - Optional env var: `CLIENT_ORIGIN=https://your-frontend-domain.vercel.app,http://localhost:4200`
- **Frontend** (Vercel): update `socketUrl` in `src/environments/environment.production.ts` to point to your deployed `server.js` URL.
