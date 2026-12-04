/**
 * E6 · 原声配音秀引擎（实时声浪波形 + Web Speech 关键词点亮 + 试听重录 + 离线兜底）
 */
import { audioEngine } from '../core/audio-engine.js';
import { recorderDB } from '../core/recorder-db.js';
import { storage } from '../core/storage.js';

export class VoiceStudioEngine {
  constructor({ container, episode, voiceLines, onComplete }) {
    this.container = container;
    this.episode = episode;
    this.voiceLines = voiceLines;
    this.onComplete = onComplete;
    this.idx = 0;

    this.mediaRecorder = null;
    this.stream = null;
    this.chunks = [];
    this.recordStart = 0;
    this.isRecording = false;
    this.lastBlobUrl = null;
    this.hasRecordedCurrent = false;

    this.analyser = null;
    this.waveRaf = null;
    this.recognizer = null;
    this.matchedWords = new Set();
    this.keyHandler = null;
  }

  start() {
    this.idx = 0;
    this.hasRecordedCurrent = false;
    this.matchedWords.clear();
    this.bindKeys();
    this.render();
  }

  destroy() {
    this.stopMediaRecorder();
    this.stopWaveform();
    this.stopRecognizer();
    if (this.lastBlobUrl) {
      URL.revokeObjectURL(this.lastBlobUrl);
      this.lastBlobUrl = null;
    }
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
  }

  bindKeys() {
    if (this.keyHandler) window.removeEventListener('keydown', this.keyHandler);
    this.keyHandler = (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        audioEngine.speak(this.currentLine().textEn);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        this.toggleRecord();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
  }

  currentLine() {
    return this.voiceLines[this.idx];
  }

  stopWaveform() {
    if (this.waveRaf) {
      cancelAnimationFrame(this.waveRaf);
      this.waveRaf = null;
    }
  }

  stopRecognizer() {
    if (this.recognizer) {
      try {
        this.recognizer.stop();
      } catch {}
      this.recognizer = null;
    }
  }

  stopMediaRecorder() {
    this.stopRecognizer();
    this.stopWaveform();
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {}
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.isRecording = false;
  }

  startSpeechMatch(vl) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    try {
      this.recognizer = new SR();
      this.recognizer.lang = 'en-US';
      this.recognizer.interimResults = true;
      this.recognizer.continuous = true;
      this.recognizer.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += ' ' + event.results[i][0].transcript;
        }
        const spoken = transcript.toLowerCase().replace(/[^a-z0-9\s']/g, ' ');
        const tokens = vl.textEn.split(/\s+/);
        let updated = false;
        tokens.forEach((tok) => {
          const norm = tok.toLowerCase().replace(/[^a-z0-9']/g, '');
          if (norm.length >= 2 && spoken.includes(norm) && !this.matchedWords.has(norm)) {
            this.matchedWords.add(norm);
            updated = true;
          }
        });
        if (updated) this.refreshLineTokens();
      };
      this.recognizer.onerror = () => {};
      this.recognizer.start();
    } catch {}
  }

  startWaveform(stream) {
    try {
      const ctx = audioEngine.ensureContext();
      if (!ctx) return;
      const src = ctx.createMediaStreamSource(stream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 32;
      src.connect(this.analyser);
      const data = new Uint8Array(this.analyser.frequencyBinCount);
      const draw = () => {
        const bars = this.container.querySelectorAll('.voice-wave-bar');
        if (!bars.length || !this.isRecording) return;
        this.analyser.getByteFrequencyData(data);
        bars.forEach((bar, idx) => {
          const val = data[idx % data.length] || 0;
          const h = Math.max(8, Math.round((val / 255) * 44));
          bar.style.height = `${h}px`;
        });
        this.waveRaf = requestAnimationFrame(draw);
      };
      this.waveRaf = requestAnimationFrame(draw);
    } catch {}
  }

  refreshLineTokens() {
    const el = this.container.querySelector('#voice-line-tokens');
    if (!el) return;
    const vl = this.currentLine();
    el.innerHTML = vl.textEn
      .split(/\s+/)
      .map((tok) => {
        const norm = tok.toLowerCase().replace(/[^a-z0-9']/g, '');
        const hit = this.matchedWords.has(norm);
        return `<span style="display:inline-block;padding:2px 4px;border-radius:6px;transition:all 0.2s;${
          hit ? 'background:#DCFCE7;color:#15803D;transform:scale(1.06);' : ''
        }">${tok}</span>`;
      })
      .join(' ');
  }

  async toggleRecord() {
    const vl = this.currentLine();
    if (this.isRecording) {
      this.stopMediaRecorder();
      return;
    }

    const statusEl = this.container.querySelector('#voice-status');
    this.matchedWords.clear();
    this.refreshLineTokens();
    this.recordStart = Date.now();

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.stream = stream;
        this.chunks = [];
        this.mediaRecorder = new MediaRecorder(stream);
        this.isRecording = true;

        this.mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) this.chunks.push(e.data);
        };
        this.mediaRecorder.onstop = async () => {
          const durationMs = Date.now() - this.recordStart;
          const mimeType = this.mediaRecorder?.mimeType || 'audio/webm';
          const blob = new Blob(this.chunks, { type: mimeType });
          if (this.lastBlobUrl) URL.revokeObjectURL(this.lastBlobUrl);
          this.lastBlobUrl = URL.createObjectURL(blob);
          this.hasRecordedCurrent = true;

          const stars = durationMs >= 700 || this.matchedWords.size > 0 ? 3 : 2;
          await recorderDB.saveRecording({
            voiceLineId: vl.voiceLineId,
            episodeNum: vl.episodeNum,
            audioBlob: blob,
            mimeType,
            durationMs,
            stars
          });
          audioEngine.playSfx('success');
          storage.addChi(20);
          this.render();
          const st = this.container.querySelector('#voice-status');
          if (st) {
            st.textContent = `🎉 录好啦！获得 ${'⭐'.repeat(stars)} 原声演技勋章（睡前故事书已同步你的配音！）`;
          }
        };

        this.mediaRecorder.start();
        this.startWaveform(stream);
        this.startSpeechMatch(vl);

        const recBtn = this.container.querySelector('#btn-voice-rec');
        if (recBtn) recBtn.textContent = '⏹ 演完点我停止 (R)';
        const waveWrap = this.container.querySelector('#voice-wave-wrap');
        if (waveWrap) waveWrap.classList.remove('hidden');
        if (statusEl) statusEl.textContent = '🔴 正在收音中……像主角一样大声喊出来吧！';

        setTimeout(() => {
          if (this.isRecording) this.stopMediaRecorder();
        }, 15000);
        return;
      } catch (err) {
        console.info('Mic unavailable, fallback to guided acting:', err.message);
      }
    }

    // 离线无麦兜底
    if (statusEl) statusEl.textContent = '🌟 已进入无麦跟读演练模式！跟着语气大声喊出来～';
    setTimeout(() => this.completeLine(3), 900);
  }

  completeLine(stars = 3) {
    audioEngine.playSfx('success');
    storage.addChi(20);
    this.idx += 1;
    this.hasRecordedCurrent = false;
    this.matchedWords.clear();
    if (this.lastBlobUrl) {
      URL.revokeObjectURL(this.lastBlobUrl);
      this.lastBlobUrl = null;
    }
    if (this.idx >= this.voiceLines.length) {
      this.destroy();
      const epState = storage.getEpisodeState(this.episode.episodeNum);
      epState.dayVoiceCleared = true;
      storage.save();
      this.onComplete();
    } else {
      this.render();
    }
  }

  render() {
    const vl = this.currentLine();
    const barsHtml = Array.from({ length: 12 })
      .map(() => `<span class="voice-wave-bar" style="display:inline-block;width:6px;height:10px;border-radius:4px;background:var(--el-primary);transition:height 0.08s;"></span>`)
      .join('');

    this.container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <strong>🎙️ 第三关 · 原声配音秀 (${this.idx + 1}/${this.voiceLines.length})</strong>
        <span class="badge-pill" style="background:var(--el-surface);color:var(--el-deep);">🎭 角色：${vl.speaker}</span>
      </div>

      <div style="background:var(--el-surface);border-radius:16px;padding:18px;border-left:5px solid var(--hl-voice-bar);margin-bottom:14px;">
        <div id="voice-line-tokens" style="font-size:1.3rem;font-weight:800;color:var(--hl-voice-text);margin-bottom:8px;line-height:1.5;"></div>
        <div style="font-size:1.02rem;color:var(--text-main);margin-bottom:8px;">${vl.textZh}</div>
        <div style="font-size:0.92rem;color:var(--text-muted);">💡 表演语气提示：${vl.actingTip}</div>
      </div>

      <div id="voice-wave-wrap" class="hidden" style="display:flex;justify-content:center;align-items:flex-end;gap:6px;height:48px;margin-bottom:10px;">
        ${barsHtml}
      </div>

      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
        <button id="btn-voice-demo" class="btn btn-soft">🔊 听原声示范 (Space)</button>
        <button id="btn-voice-rec" class="btn btn-accent">${this.hasRecordedCurrent ? '🔁 重录一遍 (R)' : '🎙️ 开始录音配音 (R)'}</button>
        ${
          this.hasRecordedCurrent && this.lastBlobUrl
            ? `<button id="btn-voice-replay" class="btn btn-primary">▶ 试听我的配音</button>`
            : ''
        }
        <button id="btn-voice-pass" class="btn ${this.hasRecordedCurrent ? 'btn-primary' : 'btn-soft'}">
          ${this.idx + 1 >= this.voiceLines.length ? '🎉 演完通关！' : '大声演完啦 → 下一句'}
        </button>
      </div>
      <p id="voice-status" style="text-align:center;margin-top:12px;color:var(--text-muted);min-height:24px;"></p>
    `;

    this.refreshLineTokens();
    this.container.querySelector('#btn-voice-demo').onclick = () => audioEngine.speak(vl.textEn);
    this.container.querySelector('#btn-voice-rec').onclick = () => this.toggleRecord();
    const replayBtn = this.container.querySelector('#btn-voice-replay');
    if (replayBtn) {
      replayBtn.onclick = () => {
        const audio = new Audio(this.lastBlobUrl);
        audio.play().catch(() => {});
      };
    }
    this.container.querySelector('#btn-voice-pass').onclick = () => this.completeLine(3);
  }
}
