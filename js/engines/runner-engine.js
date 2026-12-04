/**
 * E3 · 听音选道极速酷跑引擎（寓教于乐升级版）
 * - 语音播报本集目标词，三条跑道同步飞来 3 道像素词门（1 正确 + 2 干扰）
 * - 滑进正确赛道触发御术加速、+10 真气与 SM-2 熟练度记录；撞错不扣血，慢速重读纠音
 * - 保留卷心菜小车彩蛋（E05/E09）、画布点触变道、键盘 ↑↓/W/S 与 Space 重听
 */
import { audioEngine } from '../core/audio-engine.js';
import { storage } from '../core/storage.js';
import { recordWordAttempt } from '../core/sm2-engine.js';

export class RunnerEngine {
  constructor({ container, episode, words = [], allLexicon = [], renderer, onComplete }) {
    this.container = container;
    this.episode = episode;
    this.words = words.length ? words : [];
    this.allLexicon = allLexicon.length ? allLexicon : this.words;
    this.renderer = renderer;
    this.onComplete = onComplete;

    const epNum = episode.episodeNum;
    this.wordQueue = [...this.words].sort(() => Math.random() - 0.5);
    this.wordCursor = 0;
    this.waveId = 0;
    this.currentTarget = this.wordQueue[0] || null;
    this.peekChinese = false;

    this.state = {
      playerLane: 1,
      items: [],
      score: 0,
      goal: Math.min(6, Math.max(4, this.words.length || 6)),
      combo: 0,
      targetCue: '',
      collectEmoji: epNum === 1 ? '❄️' : epNum === 5 ? '💎' : epNum === 17 ? '🪶' : '✨',
      collectSprite: epNum === 1 ? 'waterLotus' : epNum === 5 ? 'shellGem' : epNum === 17 ? 'airFeather' : 'tideOrb',
      obstacleSprite: epNum === 1 ? 'iceBlock' : epNum === 5 ? 'earthStone' : epNum === 17 ? 'iceCrystal' : 'fireScale'
    };
    this.loopTimer = null;
    this.keyHandler = null;
    this.canvasPointerHandler = null;
  }

  pickNextTarget() {
    if (!this.wordQueue.length) return null;
    const w = this.wordQueue[this.wordCursor % this.wordQueue.length];
    this.wordCursor += 1;
    this.currentTarget = w;
    this.peekChinese = false;
    this.updateTargetCue();
    audioEngine.speak(w.word);
    return w;
  }

  isMasteredWord(w) {
    if (!w) return false;
    const m = storage.state.masteryByLemma?.[w.lemmaId];
    return Boolean(m && m.repetitions >= 2);
  }

  updateTargetCue() {
    const w = this.currentTarget;
    if (!w) {
      this.state.targetCue = '冲刺收集元素宝物！';
      return;
    }
    const hideZh = this.isMasteredWord(w) && !this.peekChinese;
    this.state.targetCue = hideZh
      ? '🔊 盲听选道（按 Space 重听 / Tab 看中文）'
      : `🔊 听音选道：找到「${w.meaningZh}」`;

    const cueEl = this.container.querySelector('#runner-word-cue');
    if (cueEl) {
      cueEl.innerHTML = hideZh
        ? `<span>🎧 <strong>盲听挑战</strong>：听清发音冲进正确赛道！</span>`
        : `<span>🎧 听音找词：<strong>${w.meaningZh}</strong></span>`;
    }
  }

  spawnWordWave() {
    const target = this.currentTarget || this.pickNextTarget();
    if (!target) return;

    this.waveId += 1;
    const pool = this.words.length >= 3 ? this.words : this.allLexicon;
    const distractors = pool
      .filter((x) => x.lemmaId !== target.lemmaId)
      .sort(() => Math.random() - 0.5)
      .slice(0, 2);

    const choices = [target, ...distractors].sort(() => Math.random() - 0.5);
    choices.forEach((choice, lane) => {
      this.state.items.push({
        x: 790,
        lane,
        kind: 'word_gate',
        waveId: this.waveId,
        wordObj: choice,
        label: choice.word,
        isCorrect: choice.lemmaId === target.lemmaId,
        tier: choice.tier
      });
    });
  }

  start() {
    this.renderer.setSceneState({
      element: this.episode.element,
      episodeNum: this.episode.episodeNum,
      enemyName: '',
      puzzle: null,
      breath: null,
      runner: this.state
    });
    this.renderControls();
    this.bindInputs();

    this.spawnTick = 0;
    if (this.words.length) {
      this.pickNextTarget();
      setTimeout(() => {
        if (this.loopTimer) this.spawnWordWave();
      }, 450);
    }

    this.loopTimer = setInterval(() => {
      this.spawnTick += 1;

      const hasActiveWave = this.state.items.some((it) => it.kind === 'word_gate');

      // 当前没有词门波次时，生成下一波“三道听音词门”
      if (this.words.length && !hasActiveWave && this.spawnTick % 18 === 0) {
        this.spawnWordWave();
      } else if (this.spawnTick % 26 === 13 && !this.state.items.some((it) => it.kind === 'word_gate' && it.x > 610)) {
        // 词门间隙穿插趣味障碍 / 卷心菜彩蛋
        const lane = Math.floor(Math.random() * 3);
        const isCabbage = (this.episode.episodeNum === 5 || this.episode.episodeNum === 9) && Math.random() < 0.65;
        this.state.items.push({ x: 785, lane, kind: 'obstacle', cabbage: isCabbage });
      }

      const laneY = [428 * 0.32, 428 * 0.56, 428 * 0.80];

      for (let i = this.state.items.length - 1; i >= 0; i--) {
        const it = this.state.items[i];
        it.x -= it.kind === 'word_gate' ? 7.2 : 11.5;

        const hitZone = it.kind === 'word_gate' ? it.x > 78 && it.x < 170 : it.x > 82 && it.x < 152;
        if (hitZone && it.lane === this.state.playerLane) {
          if (it.kind === 'word_gate') {
            const waveId = it.waveId;
            // 移除本波所有三道词门
            this.state.items = this.state.items.filter((x) => x.waveId !== waveId);
            const py = laneY[this.state.playerLane];

            if (it.isCorrect) {
              this.state.score += 1;
              this.state.combo += 1;
              recordWordAttempt(it.wordObj.lemmaId, true, 'day');
              storage.addChi(10);
              audioEngine.playSfx(this.episode.element);
              this.renderer.emitBurst(148, py, this.episode.element, 24);
              this.renderer.showEmote('hero', 'emoteStar', 45);
              this.renderer.addFloatingText(175, py - 24, `✨ ${it.label.toUpperCase()}! +10`, '#FEF08A', 20);
              this.setMsg(`⚡ 太棒了！准确冲过 “${it.label}”（${it.wordObj.meaningZh}）！`);
              this.updateHud();

              if (this.state.score >= this.state.goal) {
                this.finish();
                return;
              }
              this.pickNextTarget();
            } else {
              this.state.combo = 0;
              if (this.currentTarget) recordWordAttempt(this.currentTarget.lemmaId, false, 'day');
              this.renderer.triggerShake(5, 9);
              this.renderer.showEmote('hero', 'emoteDrops', 45);
              audioEngine.playSfx('gentle_hint');
              const rightWord = this.currentTarget ? this.currentTarget.word : '';
              this.renderer.addFloatingText(175, py - 24, `再听一遍: ${rightWord}`, '#FCA5A5', 18);
              this.setMsg(`🌊 刚才撞到的是 “${it.label}”，没关系！再听一遍目标词 “${rightWord}”～`);
              if (rightWord) audioEngine.speak(rightWord, 0.75);
            }
            break;
          } else {
            this.state.items.splice(i, 1);
            const py = laneY[this.state.playerLane];
            this.renderer.triggerShake(6, 10);
            this.renderer.showEmote('hero', 'emoteDrops', 40);
            if (it.cabbage) {
              const cnt = storage.triggerCabbageEasterEgg();
              audioEngine.playSfx('cabbage');
              this.renderer.addFloatingText(160, py - 26, 'MY CABBAGES!', '#86EFAC', 19);
              this.setMsg(`🥬 "My cabbages!" 撞翻卷心菜小车彩蛋 (${cnt}/3)！`);
            } else {
              audioEngine.playSfx('gentle_hint');
              this.renderer.addFloatingText(145, py - 24, '打滑一下~', '#FCA5A5', 18);
              this.setMsg('🐧 哇哦打滑了一下！没关系，继续听音冲刺～');
            }
            continue;
          }
        }

        if (it.x < -90) {
          this.state.items.splice(i, 1);
        }
      }
    }, 50);
  }

  destroy() {
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
    if (this.canvasPointerHandler && this.renderer?.canvas) {
      this.renderer.canvas.removeEventListener('pointerdown', this.canvasPointerHandler);
      this.canvasPointerHandler = null;
    }
    this.renderer.setSceneState({ runner: null });
  }

  bindInputs() {
    this.keyHandler = (e) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        this.state.playerLane = Math.max(0, this.state.playerLane - 1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        this.state.playerLane = Math.min(2, this.state.playerLane + 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        if (this.currentTarget) audioEngine.speak(this.currentTarget.word);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        this.peekChinese = true;
        this.updateTargetCue();
      }
    };
    window.addEventListener('keydown', this.keyHandler);

    // 直接点按 Canvas 对应上/中/下赛道即可变道（对 iPad 触屏极友好）
    if (this.renderer?.canvas) {
      this.canvasPointerHandler = (e) => {
        const rect = this.renderer.canvas.getBoundingClientRect();
        const relY = (e.clientY - rect.top) / rect.height;
        if (relY < 0.42) this.state.playerLane = 0;
        else if (relY < 0.68) this.state.playerLane = 1;
        else this.state.playerLane = 2;
      };
      this.renderer.canvas.addEventListener('pointerdown', this.canvasPointerHandler);
    }
  }

  setMsg(text) {
    const el = this.container.querySelector('#runner-msg');
    if (el) el.textContent = text;
  }

  updateHud() {
    const el = this.container.querySelector('#runner-score');
    if (el) el.textContent = `${this.state.score}/${this.state.goal}`;
  }

  renderControls() {
    this.container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <strong>🐧 听音选道酷跑 · ${this.episode.gameplay.stageTitle}</strong>
        <span>吃词进度：<strong id="runner-score">0/${this.state.goal}</strong> ${this.state.collectEmoji}</span>
      </div>
      <div style="background:var(--el-surface);border-radius:14px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
        <div id="runner-word-cue" style="font-size:1.1rem;">🎧 准备听音出发…</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="btn-runner-speak" class="btn btn-primary btn-sm">🔊 重听单词 (Space)</button>
          <button id="btn-runner-peek" class="btn btn-soft btn-sm">💡 看中文 (Tab)</button>
        </div>
      </div>
      <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;margin:8px 0;">
        <button id="btn-lane-up" class="btn btn-primary">⬆ 上移跑道 (↑)</button>
        <button id="btn-lane-down" class="btn btn-primary">⬇ 下移跑道 (↓)</button>
        <button id="btn-runner-skip" class="btn btn-soft btn-sm">✨ 跳过练习直接进入配音</button>
      </div>
      <p id="runner-msg" style="text-align:center;color:var(--text-muted);margin:6px 0;">
        听清英文发音，直接点击画布上/中/下赛道（或按 ↑↓）冲进正确的单词门！
      </p>
    `;
    this.container.querySelector('#btn-lane-up').onclick = () => {
      this.state.playerLane = Math.max(0, this.state.playerLane - 1);
    };
    this.container.querySelector('#btn-lane-down').onclick = () => {
      this.state.playerLane = Math.min(2, this.state.playerLane + 1);
    };
    this.container.querySelector('#btn-runner-speak').onclick = () => {
      if (this.currentTarget) audioEngine.speak(this.currentTarget.word);
    };
    this.container.querySelector('#btn-runner-peek').onclick = () => {
      this.peekChinese = true;
      this.updateTargetCue();
    };
    this.container.querySelector('#btn-runner-skip').onclick = () => this.finish();
  }

  finish() {
    this.destroy();
    storage.markDayStageComplete(this.episode.episodeNum, this.episode.gameplay.rewardPartner);
    this.onComplete();
  }
}
