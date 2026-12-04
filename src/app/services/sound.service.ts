import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class SoundService {
  private ctx: AudioContext | null = null;
  private _enabled = true;
  private voices: SpeechSynthesisVoice[] = [];
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private speakTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const loadVoices = () => {
        this.voices = window.speechSynthesis.getVoices();
      };
      loadVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    }
  }

  private get audioCtx(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  get enabled(): boolean { return this._enabled; }
  toggle(): void {
    this._enabled = !this._enabled;
    if (!this._enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  }

  playChatPop(): void {
    if (!this._enabled) return;
    try {
      const ctx = this.audioCtx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(580, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(920, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.start();
      osc.stop(ctx.currentTime + 0.14);
    } catch {
      // ignore autoplay restriction
    }
  }

  speak(text: string, lang?: 'en' | 'km'): void {
    if (!this._enabled) return;
    this.playChatPop();

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = text.trim();
    if (!clean) return;

    try {
      const synth = window.speechSynthesis;
      if (this.voices.length === 0) {
        this.voices = synth.getVoices();
      }

      const hasKhmer = /[\u1780-\u17FF]/.test(clean);
      const wantKm = hasKhmer || lang === 'km';
      const prefix = wantKm ? 'km' : 'en';

      // Prefer a natural/Google/Microsoft voice matching the language
      const matched =
        this.voices.find(v => v.lang.toLowerCase().startsWith(prefix) && /natural|google|online/i.test(v.name)) ||
        this.voices.find(v => v.lang.toLowerCase().startsWith(prefix)) ||
        (!wantKm ? this.voices.find(v => v.default) : undefined);

      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = matched?.lang || (wantKm ? 'km-KH' : 'en-US');
      if (matched) utter.voice = matched;
      utter.rate = 1.0;
      utter.pitch = 1.0;
      utter.volume = 1.0;
      utter.onend = () => { if (this.activeUtterance === utter) this.activeUtterance = null; };
      utter.onerror = () => { if (this.activeUtterance === utter) this.activeUtterance = null; };

      // Keep reference to prevent Chromium GC from killing speech mid-utterance
      this.activeUtterance = utter;

      if (this.speakTimer) clearTimeout(this.speakTimer);
      const needsCancel = synth.speaking || synth.pending;
      if (needsCancel) {
        synth.cancel();
      }
      // Small delay after cancel prevents Chromium/Windows from silently dropping the utterance
      this.speakTimer = setTimeout(() => {
        try {
          synth.resume();
          synth.speak(utter);
        } catch {
          // ignore
        }
      }, needsCancel ? 60 : 10);
    } catch {
      // ignore unsupported TTS environments
    }
  }

  playPlace(mark: 'X' | 'O'): void {
    if (!this._enabled) return;
    const ctx  = this.audioCtx;
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(mark === 'X' ? 660 : 440, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(mark === 'X' ? 880 : 330, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.type = 'sine';
    osc.start(); osc.stop(ctx.currentTime + 0.18);
  }

  playWin(): void {
    if (!this._enabled) return;
    const ctx = this.audioCtx;
    [523, 659, 784, 1047].forEach((freq, i) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = freq; osc.type = 'triangle';
      const t = ctx.currentTime + i * 0.12;
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.start(t); osc.stop(t + 0.25);
    });
  }

  playDraw(): void {
    if (!this._enabled) return;
    const ctx = this.audioCtx; const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(440, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(220, ctx.currentTime + 0.4);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.type = 'sawtooth'; osc.start(); osc.stop(ctx.currentTime + 0.4);
  }

  playExpand(): void {
    if (!this._enabled) return;
    const ctx = this.audioCtx; const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.5);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.start(); osc.stop(ctx.currentTime + 0.5);
  }

  playError(): void {
    if (!this._enabled) return;
    const ctx = this.audioCtx; const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.value = 160; osc.type = 'square';
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
    osc.start(); osc.stop(ctx.currentTime + 0.15);
  }
}
