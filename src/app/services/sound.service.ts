import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SoundService {
  private ctx: AudioContext | null = null;
  private _enabled = true;
  private voices: SpeechSynthesisVoice[] = [];
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private speakTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      if ('speechSynthesis' in window) {
        const loadVoices = () => {
          this.voices = window.speechSynthesis.getVoices();
        };
        loadVoices();
        window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
      }

      // Unlock AudioContext on the first user gesture so incoming opponent voice always plays
      const unlock = () => {
        try {
          const ctx = this.audioCtx;
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        } catch {}
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
  }

  private get audioCtx(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  get enabled(): boolean { return this._enabled; }
  toggle(): void {
    this._enabled = !this._enabled;
    if (!this._enabled) {
      this.stopSpeech();
    }
  }

  private stopSpeech(): void {
    if (this.speakTimer) {
      clearTimeout(this.speakTimer);
      this.speakTimer = null;
    }
    if (this.activeBufferSource) {
      try { this.activeBufferSource.stop(); } catch {}
      this.activeBufferSource = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {}
      this.activeAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    this.activeUtterance = null;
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

    if (typeof window === 'undefined') return;
    const clean = text.trim();
    if (!clean) return;

    const hasKhmer = /[\u1780-\u17FF]/.test(clean);
    const wantKm = hasKhmer || lang === 'km';
    const targetLang: 'en' | 'km' = wantKm ? 'km' : 'en';

    // Use server /tts decoded through unlocked Web Audio API so BOTH sender & opponent
    // hear crystal-clear Khmer and English voice without HTMLAudio/SpeechSynthesis blocking.
    this.speakViaServerTts(clean, targetLang).then(ok => {
      if (!ok) {
        this.speakViaBrowserSynth(clean, targetLang);
      }
    });
  }

  private async speakViaServerTts(text: string, lang: 'en' | 'km'): Promise<boolean> {
    try {
      this.stopSpeech();
      const base = environment.socketUrl.replace(/\/$/, '');
      const url = `${base}/tts?lang=${lang}&q=${encodeURIComponent(text)}`;

      // Decode through the already-unlocked AudioContext so opponent tab always plays
      const res = await fetch(url);
      if (!res.ok) return false;
      const arrayBuf = await res.arrayBuffer();
      const ctx = this.audioCtx;
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      src.connect(ctx.destination);
      this.activeBufferSource = src;
      src.onended = () => {
        if (this.activeBufferSource === src) this.activeBufferSource = null;
      };
      src.start(0);
      return true;
    } catch {
      // Fallback to HTMLAudioElement
      try {
        const base = environment.socketUrl.replace(/\/$/, '');
        const url = `${base}/tts?lang=${lang}&q=${encodeURIComponent(text)}`;
        const audio = new Audio(url);
        audio.volume = 1.0;
        this.activeAudio = audio;
        audio.onended = () => { if (this.activeAudio === audio) this.activeAudio = null; };
        await audio.play();
        return true;
      } catch {
        return false;
      }
    }
  }

  private speakViaBrowserSynth(clean: string, lang: 'en' | 'km'): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (this.voices.length === 0) {
        this.voices = synth.getVoices();
      }
      const prefix = lang === 'km' ? 'km' : 'en';
      const matched =
        this.voices.find(v => v.lang.toLowerCase().startsWith(prefix) && /natural|google|online/i.test(v.name)) ||
        this.voices.find(v => v.lang.toLowerCase().startsWith(prefix));

      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = matched?.lang || (lang === 'km' ? 'km-KH' : 'en-US');
      if (matched) utter.voice = matched;
      utter.rate = 1.0;
      utter.pitch = 1.0;
      utter.volume = 1.0;
      utter.onend = () => { if (this.activeUtterance === utter) this.activeUtterance = null; };
      utter.onerror = () => { if (this.activeUtterance === utter) this.activeUtterance = null; };
      this.activeUtterance = utter;

      const needsCancel = synth.speaking || synth.pending;
      if (needsCancel) synth.cancel();
      this.speakTimer = setTimeout(() => {
        try {
          synth.resume();
          synth.speak(utter);
        } catch {}
      }, needsCancel ? 60 : 10);
    } catch {
      // ignore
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

  playLose(): void {
    if (!this._enabled) return;
    const ctx = this.audioCtx;
    [392, 349, 311, 261].forEach((freq, i) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = freq; osc.type = 'sawtooth';
      const t = ctx.currentTime + i * 0.14;
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.start(t); osc.stop(t + 0.26);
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
