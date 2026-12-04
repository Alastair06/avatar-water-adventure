/**
 * E2 · 御术对决引擎（寓教于乐升级版）
 * - 普攻：听音出招（已掌握 ≥2 次的词默认开启“盲听模式”，可按需掀看中文，培养英语直觉）
 * - 绝招：攒满真气觉醒「神通状态」时，自动从本集双语故事书提取真实英文原句挖空，填对释放全屏大招清场！
 */
import { audioEngine } from '../core/audio-engine.js';
import { storage } from '../core/storage.js';
import { recordWordAttempt } from '../core/sm2-engine.js';

function stripStoryTags(raw) {
  let text = raw || '';
  // 去掉 [[v:id|...]] 外壳保留内部文字
  while (text.includes('[[v:')) {
    const start = text.indexOf('[[v:');
    const bar = text.indexOf('|', start);
    if (bar === -1) break;
    let cursor = bar + 1;
    let depth = 1;
    while (cursor < text.length && depth > 0) {
      if (text.startsWith('[[', cursor)) {
        depth += 1;
        cursor += 2;
      } else if (text.startsWith(']]', cursor)) {
        depth -= 1;
        if (depth === 0) break;
        cursor += 2;
      } else {
        cursor += 1;
      }
    }
    text = text.slice(0, start) + text.slice(bar + 1, cursor) + text.slice(cursor + 2);
  }
  return text.replace(/\[\[w:[^|\]]+\|([^\]]+)\]\]/g, '$1');
}

function extractClozeChallenge(episode, words) {
  const wordById = new Map(words.map((w) => [w.wordInstanceId, w]));
  const candidates = [];

  for (const sc of episode.scenes || []) {
    for (const p of sc.paragraphs || []) {
      const en = p.en || '';
      const matches = [...en.matchAll(/\[\[w:([^|\]]+)\|([^\]]+)\]\]/g)];
      for (const m of matches) {
        const wid = m[1];
        const surface = m[2];
        const wObj = wordById.get(wid);
        if (!wObj) continue;

        // 定位包含该词的单个英文句子
        const token = m[0];
        const placeholder = '__AVATAR_BLANK__';
        const cleanWithBlank = stripStoryTags(en.replace(token, placeholder));
        const sentences = cleanWithBlank.split(/(?<=[.!?]["”']?)\s+/);
        const hitSentence = sentences.find((s) => s.includes(placeholder)) || cleanWithBlank;
        if (hitSentence.length > 180) continue;

        candidates.push({
          wordObj: wObj,
          surface,
          sceneTitle: sc.titleZh,
          sentenceWithBlank: hitSentence.replace(placeholder, '______'),
          fullSentenceEn: hitSentence.replace(placeholder, surface),
          hintZh: wObj.meaningZh
        });
      }
    }
  }

  if (candidates.length) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  const fallback = words[0];
  return {
    wordObj: fallback,
    surface: fallback.word,
    sceneTitle: episode.titleZh,
    sentenceWithBlank: `Use your bending power: ______ !`,
    fullSentenceEn: `Use your bending power: ${fallback.word}!`,
    hintZh: fallback.meaningZh
  };
}

export class DuelEngine {
  constructor({ container, episode, words, allLexicon, renderer, onComplete }) {
    this.container = container;
    this.episode = episode;
    this.words = words;
    this.allLexicon = allLexicon;
    this.renderer = renderer;
    this.onComplete = onComplete;
    this.enemyMaxHp = 100;
    this.enemyHp = 100;
    this.chi = 0;
    this.turn = 0;
    this.combo = 0;
    this.peekZh = false;
    this.isFullMoon = episode.episodeNum === 19 || episode.episodeNum === 20;
  }

  start() {
    this.enemyHp = 100;
    this.chi = 0;
    this.turn = 0;
    this.combo = 0;
    this.peekZh = false;
    this.renderer.setSceneState({
      runner: null,
      puzzle: null,
      breath: null,
      element: this.episode.element,
      episodeNum: this.episode.episodeNum,
      stageLabel: `⚔️ 御术对决 · ${this.episode.gameplay.stageTitle}`,
      enemyName: this.episode.gameplay.enemyName,
      enemyHpRatio: 1,
      fullMoon: this.isFullMoon,
      avatarState: false,
      combo: 0
    });
    this.renderTurn();
  }

  destroy() {}

  isMasteredWord(w) {
    const m = storage.state.masteryByLemma?.[w.lemmaId];
    return Boolean(m && m.repetitions >= 2);
  }

  renderTurn() {
    const w = this.words[this.turn % this.words.length];
    this.peekZh = false;
    const hideZh = this.isMasteredWord(w);

    const distractors = this.allLexicon
      .filter((x) => x.lemmaId !== w.lemmaId)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    const options = [w, ...distractors].sort(() => Math.random() - 0.5);

    const moonPhaseTip =
      this.episode.episodeNum >= 19
        ? this.enemyHp > 50
          ? '🌕 满月加持：御水术威力暴涨！'
          : '🌅 日出危机：强敌反扑，攒满真气开启神通状态！'
        : `⚔️ ${this.episode.gameplay.stageTitle}`;

    this.container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <strong>🌀 御术对决 · ${moonPhaseTip}</strong>
        <span>对手护盾：${Math.max(0, this.enemyHp)}% ｜ 真气：${'🟦'.repeat(Math.min(3, Math.floor(this.chi / 34)))}${'⬜'.repeat(Math.max(0, 3 - Math.floor(this.chi / 34)))}</span>
      </div>

      <div style="background:var(--el-surface);padding:14px;border-radius:14px;text-align:center;margin-bottom:12px;">
        <div id="duel-prompt" style="font-size:1.15rem;font-weight:800;">
          ${hideZh ? '🎧 盲听出招：听清咒语发音，点击正确英文！' : `听音出招：点击 “${w.meaningZh}” 释放御术！`}
        </div>
        <div style="margin-top:8px;display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
          <button id="btn-duel-speak" class="btn btn-primary btn-sm">🔊 听咒语读音</button>
          ${hideZh ? `<button id="btn-duel-peek" class="btn btn-soft btn-sm">💡 掀看中文</button>` : ''}
          ${this.chi >= 100 ? `<button id="btn-avatar-state" class="btn btn-accent btn-sm">⚡ 觉醒神通大招（故事原句挑战）！</button>` : ''}
        </div>
        <div id="duel-feedback" style="margin-top:6px;min-height:20px;font-size:0.95rem;color:var(--text-muted);"></div>
      </div>

      <div class="hunt-options-grid">
        ${options
          .map(
            (o) => `
          <button class="word-choice-btn ${o.tier === 'star_skill' ? 'star' : 'diamond'}" data-word="${o.word}">
            ${o.word}
          </button>`
          )
          .join('')}
      </div>
    `;

    audioEngine.speak(w.word);
    this.container.querySelector('#btn-duel-speak').onclick = () => audioEngine.speak(w.word);

    const peekBtn = this.container.querySelector('#btn-duel-peek');
    if (peekBtn) {
      peekBtn.onclick = () => {
        const pr = this.container.querySelector('#duel-prompt');
        if (pr) pr.textContent = `听音出招：点击 “${w.meaningZh}” 释放御术！`;
        peekBtn.classList.add('hidden');
      };
    }

    const avatarBtn = this.container.querySelector('#btn-avatar-state');
    if (avatarBtn) {
      avatarBtn.onclick = () => this.renderClozeFinisher();
    }

    this.container.querySelectorAll('.word-choice-btn').forEach((btn) => {
      btn.onclick = () => {
        if (btn.dataset.word === w.word) {
          this.combo += 1;
          recordWordAttempt(w.lemmaId, true, 'day');
          const dmg = this.isFullMoon && this.enemyHp > 50 ? 40 : 34;
          this.enemyHp = Math.max(0, this.enemyHp - dmg);
          this.chi = Math.min(100, this.chi + 35);
          this.renderer.setSceneState({ enemyHpRatio: this.enemyHp / 100, combo: this.combo });
          this.renderer.showEmote('hero', 'emoteStar', 45);
          this.renderer.showEmote('enemy', 'emoteAnger', 45);
          this.renderer.launchProjectile({
            element: this.episode.element,
            text: `-${dmg} 御术命中！`
          });
          audioEngine.playSfx(this.episode.element);

          if (this.enemyHp <= 0) {
            setTimeout(() => this.finishDuel(), 700);
          } else {
            this.turn += 1;
            setTimeout(() => this.renderTurn(), 520);
          }
        } else {
          this.combo = 0;
          recordWordAttempt(w.lemmaId, false, 'day');
          audioEngine.playSfx('gentle_hint');
          this.renderer.setSceneState({ combo: 0 });
          this.renderer.showEmote('hero', 'emoteQuestion', 45);
          btn.classList.add('shake');
          const fb = this.container.querySelector('#duel-feedback');
          if (fb) fb.textContent = `🪃 索卡回旋镖提醒：试试看首字母 ${w.word[0].toUpperCase()} 的词！`;
          audioEngine.speak(w.word, 0.75);
        }
      };
    });
  }

  /**
   * 故事原句挖空 · 神通状态终结大招
   */
  renderClozeFinisher() {
    const cloze = extractClozeChallenge(this.episode, this.words);
    const distractors = this.words
      .filter((x) => x.lemmaId !== cloze.wordObj.lemmaId)
      .sort(() => Math.random() - 0.5)
      .slice(0, 2);
    const choices = [cloze.wordObj, ...distractors].sort(() => Math.random() - 0.5);

    this.renderer.setSceneState({ avatarState: true });
    audioEngine.playSfx('avatar_state');

    this.container.innerHTML = `
      <div style="background:linear-gradient(135deg,#0F3554,#1E78B4);color:#fff;padding:16px;border-radius:16px;text-align:center;margin-bottom:12px;">
        <div style="font-size:0.9rem;opacity:0.85;margin-bottom:4px;">⚡ 神通状态终结技 · 来自《${cloze.sceneTitle}》原句</div>
        <div style="font-size:1.25rem;font-weight:800;line-height:1.5;margin:6px 0 10px;">
          “${cloze.sentenceWithBlank}”
        </div>
        <div style="font-size:0.95rem;color:#BAE6FD;margin-bottom:10px;">
          提示：填入表示「<strong>${cloze.hintZh}</strong>」的英文词，释放神通大招！
        </div>
        <button id="btn-cloze-speak" class="btn btn-soft btn-sm">🔊 听完整原句朗读</button>
        <div id="cloze-fb" style="margin-top:8px;min-height:20px;color:#FDE047;font-size:0.95rem;"></div>
      </div>

      <div class="hunt-options-grid">
        ${choices
          .map(
            (o) => `
          <button class="word-choice-btn ${o.tier === 'star_skill' ? 'star' : 'diamond'}" data-lemma="${o.lemmaId}" data-word="${o.word}">
            ${o.word}
          </button>`
          )
          .join('')}
      </div>
    `;

    audioEngine.speak(cloze.fullSentenceEn, 0.85);
    this.container.querySelector('#btn-cloze-speak').onclick = () => audioEngine.speak(cloze.fullSentenceEn, 0.82);

    this.container.querySelectorAll('.word-choice-btn').forEach((btn) => {
      btn.onclick = () => {
        if (btn.dataset.lemma === cloze.wordObj.lemmaId) {
          recordWordAttempt(cloze.wordObj.lemmaId, true, 'day');
          storage.addChi(30);
          audioEngine.playSfx('avatar_state');
          this.renderer.setSceneState({ avatarState: true, enemyHpRatio: 0 });
          this.renderer.triggerShake(12, 24);
          this.renderer.showEmote('hero', 'emoteStar', 70);
          this.renderer.showEmote('enemy', 'emoteExclamation', 70);
          this.renderer.launchProjectile({
            element: 'air',
            text: `⚡ ${cloze.wordObj.word.toUpperCase()}! +30`
          });
          this.renderer.emitBurst(560, 240, 'air', 44);
          this.enemyHp = 0;
          setTimeout(() => this.finishDuel(), 850);
        } else {
          recordWordAttempt(cloze.wordObj.lemmaId, false, 'day');
          audioEngine.playSfx('gentle_hint');
          btn.classList.add('shake');
          const fb = this.container.querySelector('#cloze-fb');
          if (fb) fb.textContent = `💧 卡塔拉提醒：再听一遍原句，找找「${cloze.hintZh}」对应的词！`;
          audioEngine.speak(cloze.fullSentenceEn, 0.78);
        }
      };
    });
  }

  finishDuel() {
    this.renderer.setSceneState({ avatarState: false, enemyName: '' });
    storage.markDayStageComplete(this.episode.episodeNum, this.episode.gameplay.rewardPartner);
    this.onComplete();
  }
}
