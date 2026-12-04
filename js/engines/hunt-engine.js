/**
 * E1 · 听音寻宝引擎（支持探索档 / 冒险档自然拼读 / 大师档盲打容错）
 * - 零挫败设计：错选仅柔和朗读纠音，绝不扣血、绝不强退
 * - 自动检测跨集复现词（vanish / alive / glider / respect）弹出彩蛋
 */
import { audioEngine } from '../core/audio-engine.js';
import { storage } from '../core/storage.js';
import { recordWordAttempt, checkCrossEpisodeReunion, isSmartSpellingMatch } from '../core/sm2-engine.js';

export class HuntEngine {
  constructor({ container, episode, words, allLexicon, renderer, onComplete, onReunion }) {
    this.container = container;
    this.episode = episode;
    this.words = words; // 本集 8 词
    this.allLexicon = allLexicon;
    this.renderer = renderer;
    this.onComplete = onComplete;
    this.onReunion = onReunion;
    this.idx = 0;
    this.wrongStreak = 0;
    this.selectedPhonics = [];
    this.shuffledPhonics = [];
    this.keyHandler = null;
  }

  start() {
    this.idx = 0;
    this.combo = 0;
    if (this.renderer) {
      this.renderer.setSceneState({
        runner: null,
        puzzle: null,
        breath: null,
        enemyName: this.episode.gameplay.enemyName || '',
        enemyHpRatio: 1,
        combo: 0,
        stageLabel: `🎧 听音寻宝 · ${this.episode.titleZh}`
      });
    }
    this.prepareWord();
    this.bindKeyboard();
  }

  destroy() {
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
  }

  bindKeyboard() {
    this.destroy();
    this.keyHandler = (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        audioEngine.speak(this.currentWord().word);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        this.showHint();
      } else if (/^[1-4]$/.test(e.key) && storage.state.difficulty === 'explore') {
        const btns = this.container.querySelectorAll('.word-choice-btn');
        const target = btns[parseInt(e.key, 10) - 1];
        if (target) target.click();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
  }

  currentWord() {
    return this.words[this.idx];
  }

  prepareWord() {
    const w = this.currentWord();
    this.wrongStreak = 0;
    this.selectedPhonics = [];
    const parts = [...(w.phonics || [w.word])];
    // 补充 1–2 个混淆拼读块，增加趣味性
    const extras = ['ing', 'tion', 'er', 're', 'un', 'al'].filter((p) => !parts.includes(p));
    if (parts.length < 4 && extras.length) parts.push(extras[this.idx % extras.length]);
    this.shuffledPhonics = parts
      .map((text, idx) => ({ text, id: idx }))
      .sort(() => Math.random() - 0.5);

    this.render();
    setTimeout(() => audioEngine.speak(w.word), 200);
  }

  showHint() {
    const w = this.currentWord();
    audioEngine.playSfx('gentle_hint');
    audioEngine.speak(w.word, 0.72);
    const hintBox = this.container.querySelector('#hunt-hint-msg');
    if (hintBox) {
      hintBox.textContent = `💡 莫莫悄悄提示：${w.word}（${w.phonics.join(' · ')}）`;
    }
  }

  handleSuccess() {
    const w = this.currentWord();
    recordWordAttempt(w.lemmaId, true, 'day');
    storage.addChi(12);
    audioEngine.playSfx(this.episode.element);
    this.combo = (this.combo || 0) + 1;
    if (this.renderer) {
      const remaining = Math.max(0.08, 1 - (this.idx + 1) / this.words.length);
      this.renderer.setSceneState({ combo: this.combo, enemyHpRatio: remaining });
      this.renderer.showEmote('hero', 'emoteStar', 45);
      this.renderer.launchProjectile({
        element: this.episode.element,
        text: `${w.word.toUpperCase()}! +12`
      });
    }

    const reunion = checkCrossEpisodeReunion(w);
    if (reunion && this.onReunion) {
      this.onReunion(reunion);
    }

    this.idx += 1;
    if (this.idx >= this.words.length) {
      this.destroy();
      const epState = storage.getEpisodeState(this.episode.episodeNum);
      epState.dayHuntCleared = true;
      storage.save();
      this.onComplete();
    } else {
      setTimeout(() => this.prepareWord(), 420);
    }
  }

  handleGentleMiss(btnEl, wordText) {
    this.wrongStreak += 1;
    this.combo = 0;
    if (this.renderer) {
      this.renderer.setSceneState({ combo: 0 });
      this.renderer.showEmote('hero', 'emoteDrops', 45);
    }
    recordWordAttempt(this.currentWord().lemmaId, false, 'day');
    audioEngine.playSfx('gentle_hint');
    if (btnEl) {
      btnEl.classList.remove('shake');
      void btnEl.offsetWidth;
      btnEl.classList.add('shake');
    }
    const hintBox = this.container.querySelector('#hunt-hint-msg');
    if (hintBox) {
      hintBox.textContent =
        this.wrongStreak >= 2
          ? `💙 卡塔拉提示：再听一遍，意思“${this.currentWord().meaningZh}”，首字母是 ${this.currentWord().word[0].toUpperCase()}！`
          : `🌊 没关系！刚才点的是 “${wordText}”，再听听看～`;
    }
    audioEngine.speak(this.currentWord().word, 0.75);
  }

  render() {
    const w = this.currentWord();
    const diff = storage.state.difficulty || 'adventure';
    const isStar = w.tier === 'star_skill';
    const tagBadge = isStar
      ? `<span class="hl-word hl-star">★ 万能大招词（充能御术）</span>`
      : `<span class="hl-word hl-diamond">◆ 剧情冒险词（解锁道具）</span>`;

    let interactionHTML = '';
    if (diff === 'explore') {
      const distractors = this.allLexicon
        .filter((x) => x.lemmaId !== w.lemmaId)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);
      const options = [w, ...distractors].sort(() => Math.random() - 0.5);
      interactionHTML = `
        <div class="hunt-options-grid">
          ${options
            .map(
              (opt, i) => `
              <button class="word-choice-btn ${opt.tier === 'star_skill' ? 'star' : 'diamond'}" data-word="${opt.word}">
                <small style="opacity:0.6;">[${i + 1}]</small> ${opt.word}
              </button>`
            )
            .join('')}
        </div>`;
    } else if (diff === 'adventure') {
      interactionHTML = `
        <div style="text-align:center;">
          <div id="phonics-assembled" style="font-size:1.35rem;font-weight:800;min-height:38px;color:var(--el-primary);margin-bottom:8px;">
            ${this.selectedPhonics.map((p) => p.text).join(' ') || '请按发音顺序点击下方拼读块'}
          </div>
          <div class="phonics-tray">
            ${this.shuffledPhonics
              .map(
                (item) => `
              <button class="phonics-tile ${this.selectedPhonics.some((s) => s.id === item.id) ? 'used' : ''}" data-pid="${item.id}">
                ${item.text}
              </button>`
              )
              .join('')}
          </div>
          <button id="btn-phonics-reset" class="btn btn-soft btn-sm">↺ 清空重拼</button>
        </div>`;
    } else {
      interactionHTML = `
        <div style="text-align:center;">
          <input id="master-spell-input" class="spell-input-box" type="text" autocomplete="off" autocapitalize="off" placeholder="敲击键盘直接拼写英文..." />
          <div style="margin-top:10px;">
            <button id="btn-master-submit" class="btn btn-primary">⚡ 释放咒语 (Enter)</button>
          </div>
        </div>`;
    }

    this.container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <div><strong>🎧 第一关 · 听音寻宝</strong> (${this.idx + 1}/${this.words.length})</div>
        <div>
          ${tagBadge}
          <select id="hunt-diff-select" class="btn btn-soft btn-sm" aria-label="选择学习难度">
            <option value="explore" ${diff === 'explore' ? 'selected' : ''}>🌱 探索档</option>
            <option value="adventure" ${diff === 'adventure' ? 'selected' : ''}>🧭 冒险档</option>
            <option value="master" ${diff === 'master' ? 'selected' : ''}>⚡ 大师档</option>
          </select>
        </div>
      </div>

      <div style="background:var(--el-surface);border-radius:16px;padding:16px;text-align:center;margin-bottom:12px;">
        <div style="font-size:1.35rem;font-weight:800;margin-bottom:8px;">中文线索：${w.meaningZh}</div>
        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
          <button id="btn-hunt-speak" class="btn btn-primary">🔊 听美音 (Space)</button>
          <button id="btn-hunt-hint" class="btn btn-soft">💡 莫莫提示 (Tab)</button>
        </div>
        <div id="hunt-hint-msg" style="margin-top:8px;font-size:0.95rem;color:var(--text-muted);min-height:22px;"></div>
      </div>

      ${interactionHTML}
    `;

    this.container.querySelector('#btn-hunt-speak').onclick = () => audioEngine.speak(w.word);
    this.container.querySelector('#btn-hunt-hint').onclick = () => this.showHint();
    this.container.querySelector('#hunt-diff-select').onchange = (e) => {
      storage.state.difficulty = e.target.value;
      storage.save();
      this.prepareWord();
    };

    if (diff === 'explore') {
      this.container.querySelectorAll('.word-choice-btn').forEach((btn) => {
        btn.onclick = () => {
          if (btn.dataset.word === w.word) this.handleSuccess();
          else this.handleGentleMiss(btn, btn.dataset.word);
        };
      });
    } else if (diff === 'adventure') {
      this.container.querySelectorAll('.phonics-tile').forEach((btn) => {
        btn.onclick = () => {
          const pid = parseInt(btn.dataset.pid, 10);
          const item = this.shuffledPhonics.find((x) => x.id === pid);
          if (!item) return;
          this.selectedPhonics.push(item);
          const joined = this.selectedPhonics.map((s) => s.text).join('');
          if (isSmartSpellingMatch(joined, w.word)) {
            this.handleSuccess();
          } else if (this.selectedPhonics.length >= (w.phonics || [w.word]).length) {
            this.handleGentleMiss(null, joined);
            this.selectedPhonics = [];
            setTimeout(() => this.render(), 280);
          } else {
            this.render();
          }
        };
      });
      const resetBtn = this.container.querySelector('#btn-phonics-reset');
      if (resetBtn) {
        resetBtn.onclick = () => {
          this.selectedPhonics = [];
          this.render();
        };
      }
    } else {
      const input = this.container.querySelector('#master-spell-input');
      const submit = () => {
        if (isSmartSpellingMatch(input.value, w.word)) {
          this.handleSuccess();
        } else {
          this.handleGentleMiss(input, input.value || '空白');
        }
      };
      this.container.querySelector('#btn-master-submit').onclick = submit;
      input.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submit();
        }
      };
      setTimeout(() => input?.focus(), 60);
    }
  }
}
