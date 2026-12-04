/**
 * E5 · 呼吸心境与节奏听词引擎（寓教于乐升级版）
 * - 3 轮太极白莲吐纳试炼：按住深呼吸让光环扩张到“翠绿发光甜区（65%–95%）”后松手
 * - 呼气瞬间朗读本集核心英文词，点中对应白莲词卡即可完成本轮圆满蓄力（+34% 进度 & +15 真气）
 * - 零挫败鼓励：提早松手或选错均温和提示并慢速重读，支持触控与空格键按住呼吸
 */
import { audioEngine } from '../core/audio-engine.js';
import { storage } from '../core/storage.js';
import { recordWordAttempt } from '../core/sm2-engine.js';

export class BreathEngine {
  constructor({ container, episode, words = [], allLexicon = [], renderer, onComplete }) {
    this.container = container;
    this.episode = episode;
    this.words = words.length ? words : [];
    this.allLexicon = allLexicon.length ? allLexicon : this.words;
    this.renderer = renderer;
    this.onComplete = onComplete;

    this.totalRounds = 3;
    this.round = 0;
    this.breathMeter = 0; // 当前轮吸气值 0..100（甜区 65..95）
    this.holding = false;
    this.phase = 'inhale'; // 'inhale' | 'harmonize'
    this.roundWords = [];
    this.timer = null;
    this.keyDownHandler = null;
    this.keyUpHandler = null;
  }

  getFlavorText() {
    const ep = this.episode.episodeNum;
    if (ep === 7) return { title: '🌰 用小橡果融化黑百灵的怒火', tip: '按住吸气直到太极光环泛起翠绿甜区光晕，松手并听音点选安抚咒语！' };
    if (ep === 12) return { title: '⚡ 艾洛伯伯指尖引雷入海', tip: '按住稳住呼吸能量流进入甜区，松手后听音选词将闪电导流进大海！' };
    if (ep === 16) return { title: '🍃 郑郑大师的树叶火星课', tip: '按住平稳吸气让光环停在翠绿甜区，松手并听音点词护住绿叶火星！' };
    return { title: '🍃 太极心境与节奏听词试炼', tip: '按住深呼吸至翠绿甜区后松手，再听音点选本集核心词完成吐纳！' };
  }

  syncRenderer() {
    const overall = Math.min(100, Math.round((this.round / this.totalRounds) * 100 + (this.phase === 'inhale' ? (this.breathMeter / 100) * (100 / this.totalRounds) : 0)));
    this.renderer.setSceneState({
      element: this.episode.element,
      episodeNum: this.episode.episodeNum,
      stageLabel: `${this.getFlavorText().title} (${this.round}/${this.totalRounds})`,
      enemyName: '',
      runner: null,
      puzzle: null,
      breath: {
        progress: overall,
        meter: this.breathMeter,
        inSweetSpot: this.breathMeter >= 65 && this.breathMeter <= 95,
        holding: this.holding,
        phase: this.phase
      }
    });
  }

  start() {
    this.round = 0;
    this.breathMeter = 0;
    this.holding = false;
    this.phase = 'inhale';
    const shuffled = [...this.words].sort(() => Math.random() - 0.5);
    this.roundWords = Array.from({ length: this.totalRounds }, (_, i) => shuffled[i % shuffled.length] || null);
    this.syncRenderer();
    this.renderInhale();
  }

  destroy() {
    this.stopTimer();
    this.unbindKeys();
    this.renderer.setSceneState({ breath: null });
  }

  stopTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  unbindKeys() {
    if (this.keyDownHandler) {
      window.removeEventListener('keydown', this.keyDownHandler);
      this.keyDownHandler = null;
    }
    if (this.keyUpHandler) {
      window.removeEventListener('keyup', this.keyUpHandler);
      this.keyUpHandler = null;
    }
  }

  renderInhale() {
    this.phase = 'inhale';
    this.breathMeter = 0;
    this.holding = false;
    this.stopTimer();
    this.unbindKeys();
    this.syncRenderer();

    const { title, tip } = this.getFlavorText();
    this.container.innerHTML = `
      <div style="text-align:center;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <strong>${title}</strong>
          <span class="badge-pill" style="background:var(--el-surface);color:var(--el-deep);">吐纳回合：${this.round + 1} / ${this.totalRounds}</span>
        </div>
        <p style="color:var(--text-muted);margin:0 0 12px;">${tip}</p>

        <div style="position:relative;width:100%;max-width:460px;height:28px;background:#E2E8F0;border-radius:999px;margin:0 auto 14px;overflow:hidden;">
          <!-- 翠绿发光甜区 65% ~ 95% -->
          <div style="position:absolute;left:65%;width:30%;top:0;bottom:0;background:rgba(16,185,129,0.28);border-left:2px dashed #059669;border-right:2px dashed #059669;"></div>
          <div id="breath-bar" style="position:relative;z-index:2;width:0%;height:100%;background:linear-gradient(90deg,var(--el-primary),#10B981);transition:width 0.06s linear;"></div>
        </div>

        <button id="btn-breath-hold" class="btn btn-primary" style="min-width:260px;min-height:62px;font-size:1.1rem;">
          🌬️ 按住深呼吸至翠绿甜区 (<span id="breath-pct">0</span>%)
        </button>
        <div id="breath-hint" style="margin-top:8px;min-height:20px;color:var(--text-muted);font-size:0.92rem;">
          💡 也可按住键盘 Space 键深呼吸，到达 65%–95% 翠绿区间时松手！
        </div>
      </div>
    `;

    const btn = this.container.querySelector('#btn-breath-hold');
    const bar = this.container.querySelector('#breath-bar');
    const pct = this.container.querySelector('#breath-pct');
    const hint = this.container.querySelector('#breath-hint');

    const beginHold = () => {
      if (this.holding || this.phase !== 'inhale') return;
      audioEngine.unlock();
      this.holding = true;
      this.timer = setInterval(() => {
        this.breathMeter = Math.min(100, this.breathMeter + 4);
        bar.style.width = `${this.breathMeter}%`;
        pct.textContent = String(this.breathMeter);
        this.syncRenderer();

        if (this.breathMeter >= 65 && this.breathMeter <= 95) {
          hint.innerHTML = '<strong style="color:#059669;">✨ 进入翠绿甜区啦！现在松手听词吐纳！</strong>';
        } else if (this.breathMeter > 95) {
          // 满格自动温和进入听词阶段，避免挫败
          endHold(true);
        }
      }, 65);
    };

    const endHold = (autoTrigger = false) => {
      if (!this.holding) return;
      this.holding = false;
      this.stopTimer();
      this.syncRenderer();

      if (autoTrigger || this.breathMeter >= 65) {
        audioEngine.playSfx(this.episode.element);
        this.renderer.emitBurst(440, 205, this.episode.element, 20);
        this.renderHarmonizeWord();
      } else {
        this.breathMeter = 0;
        bar.style.width = '0%';
        pct.textContent = '0';
        this.syncRenderer();
        audioEngine.playSfx('gentle_hint');
        hint.textContent = '🌿 再多吸一口气，等进度条进入 65%–95% 翠绿发光区再松手哦～';
      }
    };

    btn.addEventListener('pointerdown', beginHold);
    btn.addEventListener('pointerup', () => endHold(false));
    btn.addEventListener('pointerleave', () => endHold(false));

    this.keyDownHandler = (e) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        beginHold();
      }
    };
    this.keyUpHandler = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        endHold(false);
      }
    };
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  renderHarmonizeWord() {
    this.phase = 'harmonize';
    this.unbindKeys();
    this.syncRenderer();

    const w = this.roundWords[this.round];
    if (!w) {
      this.completeRound();
      return;
    }

    const pool = this.words.length >= 3 ? this.words : this.allLexicon;
    const distractors = pool
      .filter((x) => x.lemmaId !== w.lemmaId)
      .sort(() => Math.random() - 0.5)
      .slice(0, 2);
    const options = [w, ...distractors].sort(() => Math.random() - 0.5);

    this.container.innerHTML = `
      <div style="text-align:center;">
        <div style="background:linear-gradient(135deg,#065F46,#0F766E);color:#fff;padding:14px;border-radius:14px;margin-bottom:12px;">
          <div style="font-size:0.9rem;opacity:0.88;">🪷 呼气共鸣 (${this.round + 1}/${this.totalRounds})</div>
          <div style="font-size:1.18rem;font-weight:800;margin:4px 0 8px;">
            听清真气咒语，点亮表示「<strong>${w.meaningZh}</strong>」的白莲词卡！
          </div>
          <button id="btn-breath-speak" class="btn btn-soft btn-sm">🔊 再听一遍</button>
          <div id="breath-word-fb" style="margin-top:6px;min-height:20px;color:#FDE047;font-size:0.92rem;"></div>
        </div>
        <div class="hunt-options-grid">
          ${options
            .map(
              (o) => `
            <button class="word-choice-btn ${o.tier === 'star_skill' ? 'star' : 'diamond'}" data-lemma="${o.lemmaId}" data-word="${o.word}">
              🪷 ${o.word}
            </button>`
            )
            .join('')}
        </div>
      </div>
    `;

    audioEngine.speak(w.word, 0.82);
    this.container.querySelector('#btn-breath-speak').onclick = () => audioEngine.speak(w.word, 0.8);

    this.container.querySelectorAll('.word-choice-btn').forEach((btn) => {
      btn.onclick = () => {
        if (btn.dataset.lemma === w.lemmaId) {
          recordWordAttempt(w.lemmaId, true, 'day');
          storage.addChi(15);
          this.renderer.showEmote('hero', 'emoteHeart', 45);
          this.renderer.addFloatingText(440, 155, `🪷 ${w.word.toUpperCase()} +15`, '#6EE7B7', 22);
          this.renderer.emitBurst(440, 205, this.episode.element, 26);
          audioEngine.playSfx('success');
          this.completeRound();
        } else {
          recordWordAttempt(w.lemmaId, false, 'day');
          audioEngine.playSfx('gentle_hint');
          btn.classList.add('shake');
          const fb = this.container.querySelector('#breath-word-fb');
          if (fb) fb.textContent = `🍵 艾洛伯伯微笑提醒：不着急，再听一遍 “${w.meaningZh}”！`;
          audioEngine.speak(w.word, 0.72);
        }
      };
    });
  }

  completeRound() {
    this.round += 1;
    if (this.round >= this.totalRounds) {
      this.syncRenderer();
      this.renderer.addFloatingText(440, 130, '✨ 心境圆满！', '#FEF08A', 26);
      this.renderer.emitBurst(440, 205, 'air', 40);
      storage.markDayStageComplete(this.episode.episodeNum, this.episode.gameplay.rewardPartner);
      setTimeout(() => {
        this.destroy();
        this.onComplete();
      }, 650);
    } else {
      setTimeout(() => this.renderInhale(), 450);
    }
  }
}
