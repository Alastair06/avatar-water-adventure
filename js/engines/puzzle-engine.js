/**
 * E4 · 英文指令机关解谜引擎（寓教于乐升级版）
 * - 每一步由神通伙伴发出英文行动指令并朗读，孩子从 3 枚符文机关中点选正确英文词激活法阵
 * - 熟悉词（掌握 ≥2 次）自动进入盲听模式，可按 Tab / 点击按钮掀看中文
 * - 联动 Canvas 像素法阵逐节点点亮、发射元素弹道与 SM-2 熟练度记录
 */
import { audioEngine } from '../core/audio-engine.js';
import { storage } from '../core/storage.js';
import { recordWordAttempt } from '../core/sm2-engine.js';

const PUZZLE_SCRIPTS = {
  3: {
    title: '💨 南气和寺风管石门机关',
    desc: '听清伙伴的英文口令，选出对应符文拨正风管、吹开气和圣殿石门！',
    steps: [
      { label: '左风管调向', icon: '🌬️', cmdPrefix: 'Turn the left wind pipe with' },
      { label: '右风管调向', icon: '🌀', cmdPrefix: 'Align the right wind pipe using' },
      { label: '双掌催动疾风开石门', icon: '⛩️', cmdPrefix: 'Open the temple gate with' }
    ]
  },
  8: {
    title: '🔥 索卡妙计：骗开五火龙门',
    desc: '听懂索卡的英文暗号，配合莫莫触发烟雾机关骗开金色圣殿！',
    steps: [
      { label: '派莫莫门缝闪身吸引注意', icon: '🐒', cmdPrefix: 'Signal Momo now with' },
      { label: '门锁缝隙放出假烟雾', icon: '💨', cmdPrefix: 'Release the smoke trap using' },
      { label: '乘风滑进金色圣殿！', icon: '🔥', cmdPrefix: 'Dash into the sanctuary with' }
    ]
  },
  10: {
    title: '🌲 森林侦察与水坝救民',
    desc: '听清英文侦察指令，识破阴谋、解开绳索并疏散全镇村民！',
    steps: [
      { label: '悄悄跟踪至水坝发现炸药', icon: '🧨', cmdPrefix: 'Scout the dam quietly for' },
      { label: '机智骗过守卫挣脱绳索', icon: '🪢', cmdPrefix: 'Break free from the ropes with' },
      { label: '敲响警钟带全村人登上高坡', icon: '🔔', cmdPrefix: 'Warn the whole village using' }
    ]
  },
  13: {
    title: '🎭 蓝面恶灵夜闯要塞',
    desc: '听清夜袭英文暗号，避开探照灯、斩断铁链救出安昂！',
    steps: [
      { label: '飞爪翻越外墙躲避探照灯', icon: '🌙', cmdPrefix: 'Climb the fortress wall with' },
      { label: '双刀闪光斩断地下室铁链', icon: '⚔️', cmdPrefix: 'Cut the dungeon chains using' },
      { label: '背靠背竹竿×双刀突围', icon: '💨', cmdPrefix: 'Fight your way out with' }
    ]
  },
  14: {
    title: '☁️ 天空水气雕塑：骷髅云警告',
    desc: '听清高空御术英文指令，与卡塔拉联手雕出骷髅警报云！',
    steps: [
      { label: '卡塔拉汇聚高空水汽云团', icon: '💧', cmdPrefix: 'Gather the sky clouds with' },
      { label: '安昂用气旋雕出骷髅形状', icon: '💀', cmdPrefix: 'Shape the warning cloud using' },
      { label: '号召全村挖沟渠并吹冷岩浆', icon: '🌋', cmdPrefix: 'Protect the village with' }
    ]
  }
};

export class PuzzleEngine {
  constructor({ container, episode, words = [], allLexicon = [], renderer, onComplete }) {
    this.container = container;
    this.episode = episode;
    this.words = words.length ? words : [];
    this.allLexicon = allLexicon.length ? allLexicon : this.words;
    this.renderer = renderer;
    this.onComplete = onComplete;
    this.stepIdx = 0;
    this.stepWords = [];
    this.peekZh = false;
    this.keyHandler = null;
  }

  getConfig() {
    return (
      PUZZLE_SCRIPTS[this.episode.episodeNum] || {
        title: `🗝️ ${this.episode.gameplay.stageTitle}`,
        desc: '听清英文行动口令，按顺序激活三枚元素符文破解机关！',
        steps: [
          { label: '观察地形发现线索', icon: '🔍', cmdPrefix: 'Inspect the clue using' },
          { label: '施展御术破解机关', icon: '✨', cmdPrefix: 'Unlock the mechanism with' },
          { label: '带着伙伴顺利脱险', icon: '🎉', cmdPrefix: 'Lead the team to safety with' }
        ]
      }
    );
  }

  isMasteredWord(w) {
    if (!w) return false;
    const m = storage.state.masteryByLemma?.[w.lemmaId];
    return Boolean(m && m.repetitions >= 2);
  }

  start() {
    this.stepIdx = 0;
    this.peekZh = false;
    const cfg = this.getConfig();
    const shuffled = [...this.words].sort(() => Math.random() - 0.5);
    this.stepWords = cfg.steps.map((_, i) => shuffled[i % shuffled.length] || null);

    this.syncRenderer(cfg);
    this.bindKeyboard();
    this.render();
  }

  destroy() {
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
    this.renderer.setSceneState({ puzzle: null });
  }

  bindKeyboard() {
    if (this.keyHandler) window.removeEventListener('keydown', this.keyHandler);
    this.keyHandler = (e) => {
      const w = this.stepWords[this.stepIdx];
      if (!w) return;
      if (e.key === ' ') {
        e.preventDefault();
        this.speakCurrentCommand();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        this.peekZh = true;
        this.render();
      } else if (/^[1-3]$/.test(e.key)) {
        const btns = this.container.querySelectorAll('.puzzle-rune-btn');
        const target = btns[parseInt(e.key, 10) - 1];
        if (target) target.click();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
  }

  speakCurrentCommand() {
    const cfg = this.getConfig();
    const st = cfg.steps[this.stepIdx];
    const w = this.stepWords[this.stepIdx];
    if (!w) return;
    if (st?.cmdPrefix) {
      audioEngine.speak(`${st.cmdPrefix} ${w.word}!`, 0.85);
    } else {
      audioEngine.speak(w.word, 0.85);
    }
  }

  syncRenderer(cfg) {
    this.renderer.setSceneState({
      element: this.episode.element,
      episodeNum: this.episode.episodeNum,
      stageLabel: cfg.title,
      enemyName: '',
      runner: null,
      breath: null,
      puzzle: {
        stepIdx: this.stepIdx,
        totalSteps: cfg.steps.length,
        title: cfg.title,
        nodeLabels: this.stepWords.map((w, i) => (i < this.stepIdx && w ? w.word : `符文 ${i + 1}`))
      }
    });
  }

  render() {
    const cfg = this.getConfig();
    const st = cfg.steps[this.stepIdx] || cfg.steps[0];
    const w = this.stepWords[this.stepIdx];

    if (!w) {
      storage.markDayStageComplete(this.episode.episodeNum, this.episode.gameplay.rewardPartner);
      this.destroy();
      this.onComplete();
      return;
    }

    const hideZh = this.isMasteredWord(w) && !this.peekZh;
    const pool = this.words.length >= 3 ? this.words : this.allLexicon;
    const distractors = pool
      .filter((x) => x.lemmaId !== w.lemmaId)
      .sort(() => Math.random() - 0.5)
      .slice(0, 2);
    const options = [w, ...distractors].sort(() => Math.random() - 0.5);

    this.container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <strong>${cfg.title}</strong>
        <span class="badge-pill" style="background:var(--el-surface);color:var(--el-deep);">机关进度：${this.stepIdx} / ${cfg.steps.length}</span>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        ${cfg.steps
          .map((item, i) => {
            const done = i < this.stepIdx;
            const active = i === this.stepIdx;
            return `
              <div style="flex:1;min-width:140px;padding:8px 10px;border-radius:12px;border:2px solid ${
                done ? '#10B981' : active ? 'var(--el-primary)' : '#CBD5E1'
              };background:${done ? '#ECFDF5' : active ? 'var(--el-surface)' : '#F8FAFC'};font-size:0.88rem;font-weight:700;opacity:${
              done || active ? 1 : 0.6
            };">
                ${done ? '✅' : item.icon} 步骤 ${i + 1}：${item.label}
              </div>`;
          })
          .join('')}
      </div>

      <div style="background:var(--el-surface);border-radius:14px;padding:14px;text-align:center;margin-bottom:12px;">
        <div style="font-size:1.12rem;font-weight:800;margin-bottom:6px;">
          ${st.icon} 英文暗号：<em>“${st.cmdPrefix} <span style="color:var(--el-primary);text-decoration:underline;">______</span> !”</em>
        </div>
        <div style="color:var(--text-muted);font-size:0.95rem;margin-bottom:8px;">
          ${hideZh ? '🎧 盲听解谜：听清口令并激活对应的英文符文！' : `线索：找到表示「<strong>${w.meaningZh}</strong>」的英文符文机关`}
        </div>
        <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
          <button id="btn-puzzle-speak" class="btn btn-primary btn-sm">🔊 重听英文口令 (Space)</button>
          ${hideZh ? `<button id="btn-puzzle-peek" class="btn btn-soft btn-sm">💡 看中文线索 (Tab)</button>` : ''}
        </div>
        <div id="puzzle-fb" style="margin-top:6px;min-height:20px;font-size:0.92rem;color:var(--text-muted);"></div>
      </div>

      <div class="hunt-options-grid">
        ${options
          .map(
            (o, idx) => `
          <button class="word-choice-btn puzzle-rune-btn ${o.tier === 'star_skill' ? 'star' : 'diamond'}" data-lemma="${o.lemmaId}" data-word="${o.word}">
            <small style="opacity:0.6;">[${idx + 1}]</small> ${o.word}
          </button>`
          )
          .join('')}
      </div>
    `;

    this.speakCurrentCommand();
    this.container.querySelector('#btn-puzzle-speak').onclick = () => this.speakCurrentCommand();
    const peekBtn = this.container.querySelector('#btn-puzzle-peek');
    if (peekBtn) {
      peekBtn.onclick = () => {
        this.peekZh = true;
        this.render();
      };
    }

    this.container.querySelectorAll('.puzzle-rune-btn').forEach((btn) => {
      btn.onclick = () => {
        if (btn.dataset.lemma === w.lemmaId) {
          recordWordAttempt(w.lemmaId, true, 'day');
          storage.addChi(15);
          audioEngine.playSfx(this.episode.element);
          const nodeX = 425 + (this.stepIdx - 1) * 96;
          this.renderer.launchProjectile({
            toX: nodeX,
            toY: 188,
            element: this.episode.element,
            text: `✨ ${w.word.toUpperCase()} 激活！`
          });
          this.renderer.showEmote('hero', 'emoteStar', 45);
          this.stepIdx += 1;
          this.peekZh = false;
          this.syncRenderer(cfg);

          if (this.stepIdx >= cfg.steps.length) {
            storage.markDayStageComplete(this.episode.episodeNum, this.episode.gameplay.rewardPartner);
            setTimeout(() => {
              this.destroy();
              this.onComplete();
            }, 720);
          } else {
            setTimeout(() => this.render(), 460);
          }
        } else {
          recordWordAttempt(w.lemmaId, false, 'day');
          audioEngine.playSfx('gentle_hint');
          this.renderer.showEmote('hero', 'emoteQuestion', 45);
          btn.classList.add('shake');
          const fb = this.container.querySelector('#puzzle-fb');
          if (fb) fb.textContent = `🐒 莫莫提示：再听一遍 “${w.meaningZh}”，首字母是 ${w.word[0].toUpperCase()}！`;
          audioEngine.speak(w.word, 0.75);
        }
      };
    });
  }
}
