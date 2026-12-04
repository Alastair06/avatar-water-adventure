/**
 * 音频双引擎：Kenney CC0 真实音效 + Web Audio 四族民族乐器合成 BGM/SFX 兜底 + 美音朗读引擎
 */
import { storage } from './storage.js';

const PENTATONIC = {
  water: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25], // 卡林巴水灵柔音
  earth: [196.00, 220.00, 261.63, 293.66, 329.63, 392.00], // 五声浑厚弦音
  fire:  [220.00, 261.63, 293.66, 349.23, 440.00, 523.25], // 炽热铜角号调
  air:   [329.63, 392.00, 440.00, 523.25, 587.33, 659.25], // 空灵竹笛清音
  bedtime: [261.63, 329.63, 392.00, 440.00, 523.25]
};

const SFX_FILES = {
  success: './assets/sfx/success.ogg',
  water: './assets/sfx/water.ogg',
  earth: './assets/sfx/earth.ogg',
  fire: './assets/sfx/fire.ogg',
  air: './assets/sfx/air.ogg',
  gentle_hint: './assets/sfx/gentle_hint.ogg',
  page_flip: './assets/sfx/page_flip.ogg',
  click: './assets/sfx/click.ogg'
};

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.bgmTimer = null;
    this.currentTheme = 'water';
    this.selectedVoice = null;
    this.stepIdx = 0;
    this.sfxBuffers = new Map();
    this.sfxPreloaded = false;
    this.initVoices();
  }

  ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (ctx && !this.sfxPreloaded) {
      this.sfxPreloaded = true;
      this.preloadSfxBuffers(ctx);
    }
    if (this.unlocked) return;
    this.unlocked = true;
    try {
      if (window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance('');
        u.volume = 0;
        window.speechSynthesis.speak(u);
      }
    } catch {}
  }

  preloadSfxBuffers(ctx) {
    // 异步静默解码 Kenney .ogg 音效；若浏览器不支持 OGG（如部分 iOS Safari），自动回退到 Web Audio 合成音
    Object.entries(SFX_FILES).forEach(([kind, url]) => {
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) this.sfxBuffers.set(kind, decoded);
        })
        .catch(() => {});
    });
  }

  playBufferSfx(kind, volume = 0.45) {
    const ctx = this.ensureContext();
    const buf = this.sfxBuffers.get(kind);
    if (!ctx || !buf) return false;
    try {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buf;
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0);
      return true;
    } catch {
      return false;
    }
  }

  initVoices() {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const pick = () => {
      const voices = window.speechSynthesis.getVoices();
      this.selectedVoice =
        voices.find((v) => v.lang === 'en-US' && /Samantha|Alex|Google US|Natural/i.test(v.name)) ||
        voices.find((v) => v.lang.startsWith('en-US')) ||
        voices.find((v) => v.lang.startsWith('en')) ||
        null;
    };
    pick();
    if ('onvoiceschanged' in window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = pick;
    }
  }

  speak(text, rateOverride = null) {
    this.unlock();
    if (!text || typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      if (this.selectedVoice) u.voice = this.selectedVoice;
      u.lang = 'en-US';
      u.rate = rateOverride || storage.state.speechRate || 0.85;
      u.pitch = 1.02;
      window.speechSynthesis.speak(u);
    } catch (e) {
      console.warn('Speech failed:', e);
    }
  }

  playTone(freq, duration = 0.28, type = 'triangle', gainPeak = 0.12) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playSfx(kind = 'success') {
    this.unlock();
    const playedReal = this.playBufferSfx(kind, kind === 'page_flip' ? 0.35 : 0.48);

    // 真实音效成功播放时，对特殊技能叠一层轻和弦；若浏览器不支持 .ogg，完整走 Web Audio 合成兜底
    if (kind === 'avatar_state') {
      this.playBufferSfx('air', 0.5);
      [261.63, 392.00, 523.25, 783.99].forEach((f, i) => {
        setTimeout(() => this.playTone(f, 0.55, 'sine', 0.11), i * 75);
      });
      return;
    }
    if (kind === 'cabbage') {
      this.playBufferSfx('earth', 0.4);
      this.playTone(440, 0.12, 'sawtooth', 0.08);
      setTimeout(() => this.playTone(293.66, 0.35, 'sawtooth', 0.08), 110);
      return;
    }
    if (playedReal) return;

    if (kind === 'success') {
      this.playTone(523.25, 0.18, 'triangle', 0.14);
      setTimeout(() => this.playTone(659.25, 0.22, 'triangle', 0.14), 80);
      setTimeout(() => this.playTone(783.99, 0.3, 'sine', 0.14), 160);
    } else if (kind === 'water') {
      this.playTone(392, 0.16, 'sine', 0.12);
      setTimeout(() => this.playTone(587.33, 0.25, 'sine', 0.1), 70);
    } else if (kind === 'earth') {
      this.playTone(110, 0.24, 'triangle', 0.18);
      setTimeout(() => this.playTone(146.83, 0.22, 'sine', 0.12), 60);
    } else if (kind === 'fire') {
      this.playTone(220, 0.14, 'sawtooth', 0.07);
      setTimeout(() => this.playTone(330, 0.2, 'triangle', 0.1), 50);
    } else if (kind === 'air') {
      this.playTone(523.25, 0.2, 'sine', 0.1);
      setTimeout(() => this.playTone(659.25, 0.26, 'sine', 0.09), 65);
    } else if (kind === 'page_flip' || kind === 'click') {
      this.playTone(480, 0.07, 'sine', 0.05);
    } else if (kind === 'gentle_hint') {
      this.playTone(329.63, 0.18, 'sine', 0.08);
    }
  }

  startBgm(theme = 'water') {
    this.currentTheme = theme;
    this.stopBgm();
    if (!storage.state.parentSettings.bgmEnabled) return;
    if (theme === 'bedtime' && !storage.state.parentSettings.bedtimeLullaby) return;

    const intervalMs = theme === 'bedtime' ? 950 : 620;
    this.bgmTimer = setInterval(() => {
      if (!this.unlocked) return;
      const scale = PENTATONIC[this.currentTheme] || PENTATONIC.water;
      const note = scale[(this.stepIdx * 2 + (this.stepIdx % 3)) % scale.length];
      this.stepIdx++;
      const vol = (storage.state.parentSettings.bgmVolume || 0.35) * (theme === 'bedtime' ? 0.09 : 0.13);
      const wave = theme === 'fire' ? 'triangle' : 'sine';
      this.playTone(note, theme === 'bedtime' ? 0.85 : 0.45, wave, vol);
    }, intervalMs);
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const audioEngine = new AudioEngine();
