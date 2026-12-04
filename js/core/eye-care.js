/**
 * 15 分钟“阿帕云端小憩”护眼定时提醒系统
 */
import { storage } from './storage.js';
import { audioEngine } from './audio-engine.js';

class EyeCareManager {
  constructor() {
    this.activeSeconds = 0;
    this.paused = false;
    this.timer = null;
    this.onTrigger = null;
  }

  start(onTriggerCallback) {
    this.onTrigger = onTriggerCallback;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      if (this.paused) return;
      const limitMin = storage.state.parentSettings.eyeCareIntervalMin || 0;
      if (limitMin <= 0) return;
      this.activeSeconds += 1;
      if (this.activeSeconds >= limitMin * 60) {
        this.activeSeconds = 0;
        this.paused = true;
        audioEngine.playSfx('gentle_hint');
        if (this.onTrigger) this.onTrigger();
      }
    }, 1000);
  }

  resumeAfterRest() {
    this.activeSeconds = 0;
    this.paused = false;
  }
}

export const eyeCare = new EyeCareManager();
