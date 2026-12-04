/**
 * 睡前双语互动故事书阅读器（升级版：白天已驯服词汇金星徽章 + 真实翻页音效）
 * - 护眼羊皮暖纸 / 深夜暖炭主题
 * - 三档阅读模式：双语对照 / 英文优先点掀中文 / 纯英挑战
 * - 蓝/橙高亮词点读弹窗 + SM-2 复习加权 + 白天驯服金星徽章（⭐/🌟）
 * - 暗红原声台词支持“听我的配音 / 听原声示范”
 * - 第6幕结尾呈现2道“读后聊一聊”+5星涂色+最喜欢英文词
 */
import { storage } from '../core/storage.js';
import { audioEngine } from '../core/audio-engine.js';
import { recorderDB } from '../core/recorder-db.js';
import { recordWordAttempt } from '../core/sm2-engine.js';

export class StorybookReader {
  constructor({ container, lexiconMap, voiceLinesMap, onBack, onOpenWordPopover }) {
    this.container = container;
    this.lexiconMap = lexiconMap;
    this.voiceLinesMap = voiceLinesMap;
    this.onBack = onBack;
    this.onOpenWordPopover = onOpenWordPopover;
    this.episode = null;
    this.sceneNum = 1;
    this.recordedSet = new Set();
  }

  async open(episode, startScene = 1) {
    this.episode = episode;
    this.sceneNum = startScene;
    const ids = await recorderDB.getAllIds();
    this.recordedSet = new Set(ids);
    audioEngine.startBgm('bedtime');
    this.render();
  }

  getMasteryTier(wObj) {
    if (!wObj) return 0;
    const m = storage.state.masteryByLemma?.[wObj.lemmaId];
    if (!m || !m.repetitions) return 0;
    return m.repetitions >= 3 ? 2 : 1; // 2=大师金星🌟, 1=已驯服⭐
  }

  renderMarkedSegment(text) {
    // 递归替换 [[v:id|...]] 和 [[w:id|...]]
    const renderWords = (str) => {
      return str.replace(/\[\[w:([^|\]]+)\|([^\]]+)\]\]/g, (_, wid, label) => {
        const wObj = this.lexiconMap.get(wid);
        const cls = wObj?.tier === 'star_skill' ? 'hl-star' : 'hl-diamond';
        const mastery = this.getMasteryTier(wObj);
        const starBadge = mastery === 2 ? '<span class="tamed-star" title="已精通御术词">🌟</span>' : mastery === 1 ? '<span class="tamed-star" title="白天已驯服">⭐</span>' : '';
        const tamedCls = mastery > 0 ? 'hl-tamed' : '';
        return `<span class="hl-word ${cls} ${tamedCls}" tabindex="0" role="button" data-wid="${wid}">${label}${starBadge}</span>`;
      });
    };

    const parts = [];
    let idx = 0;
    while (idx < text.length) {
      const start = text.indexOf('[[v:', idx);
      if (start === -1) {
        parts.push(renderWords(text.slice(idx)));
        break;
      }
      if (start > idx) parts.push(renderWords(text.slice(idx, start)));
      const bar = text.indexOf('|', start);
      const vid = text.slice(start + 4, bar);
      let cursor = bar + 1;
      let depth = 1;
      while (cursor < text.length && depth > 0) {
        if (text.startsWith('[[', cursor)) {
          depth++;
          cursor += 2;
        } else if (text.startsWith(']]', cursor)) {
          depth--;
          if (depth === 0) break;
          cursor += 2;
        } else {
          cursor++;
        }
      }
      const inner = text.slice(bar + 1, cursor);
      parts.push(`<span class="hl-voice" data-vid="${vid}">${renderWords(inner)}</span>`);
      idx = cursor + 2;
    }
    return parts.join('');
  }

  async playMyRecording(voiceLineId) {
    const rec = await recorderDB.getRecording(voiceLineId);
    if (!rec || !rec.audioBlob) {
      const vl = this.voiceLinesMap.get(voiceLineId);
      if (vl) audioEngine.speak(vl.textEn);
      return;
    }
    const url = URL.createObjectURL(rec.audioBlob);
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    audio.play().catch(() => {});
  }

  render() {
    const ep = this.episode;
    const sc = ep.scenes.find((s) => s.sceneNum === this.sceneNum) || ep.scenes[0];
    storage.markSceneRead(ep.episodeNum, sc.sceneNum);
    const epState = storage.getEpisodeState(ep.episodeNum);
    const mode = storage.state.readerMode || 'bilingual';
    const theme = storage.state.readerTheme || 'warm_paper';
    this.container.setAttribute('data-reader-theme', theme);

    const epWords = ep.wordIds.map((id) => this.lexiconMap.get(id)).filter(Boolean);
    const tamedCount = epWords.filter((w) => this.getMasteryTier(w) > 0).length;

    this.container.innerHTML = `
      <div class="reader-topbar no-print">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <button id="btn-reader-back" class="btn btn-soft btn-sm">← 大地图</button>
          <strong>第 ${String(ep.episodeNum).padStart(2, '0')} 集 · ${ep.titleZh}</strong>
          <span class="badge-pill" style="background:rgba(0,0,0,0.08);color:inherit;">
            ${sc.nightGroup === 1 ? '🌙 第一晚' : '🌙 第二晚'} (${sc.sceneNum}/6幕)
          </span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <select id="sel-reader-mode" class="btn btn-soft btn-sm">
            <option value="bilingual" ${mode === 'bilingual' ? 'selected' : ''}>双语对照</option>
            <option value="en_peek" ${mode === 'en_peek' ? 'selected' : ''}>英文优先·点掀中文</option>
            <option value="en_only" ${mode === 'en_only' ? 'selected' : ''}>纯英挑战</option>
          </select>
          <button id="btn-toggle-theme" class="btn btn-soft btn-sm">
            ${theme === 'warm_paper' ? '🌙 深夜暖炭' : '☀️ 羊皮暖纸'}
          </button>
        </div>
      </div>

      <div class="reader-container">
        <div class="scene-header-card">
          <h2 class="scene-title-zh">${sc.titleZh}</h2>
          <p class="scene-title-en">${sc.titleEn}</p>
        </div>

        <div class="tamed-words-strip no-print">
          <div class="tamed-strip-head">
            <span>⭐ 本集御术词驯服图鉴：<strong>${tamedCount} / ${epWords.length}</strong></span>
            <small style="color:var(--paper-sub);">点任意词卡可朗读并点亮金星</small>
          </div>
          <div class="tamed-pill-row">
            ${epWords
              .map((w) => {
                const tier = this.getMasteryTier(w);
                const icon = tier === 2 ? '🌟' : tier === 1 ? '⭐' : '💧';
                return `
                  <button class="tamed-word-pill ${tier > 0 ? 'lit' : ''}" data-wid="${w.wordInstanceId}">
                    <span>${icon}</span>
                    <span>${w.word}</span>
                  </button>`;
              })
              .join('')}
          </div>
        </div>

        ${sc.paragraphs
          .map((p, idx) => {
            const voiceBar = (p.voiceLineRefs || [])
              .map((vid) => {
                const vl = this.voiceLinesMap.get(vid);
                const hasRec = this.recordedSet.has(vid);
                return `
                  <div class="voice-inline-bar">
                    <button class="btn btn-soft btn-sm btn-demo-voice" data-vid="${vid}">
                      🔊 听原声示范 (${vl?.speaker || '角色'})
                    </button>
                    ${
                      hasRec
                        ? `<button class="btn btn-accent btn-sm btn-my-voice" data-vid="${vid}">🎙️ 听我的配音</button>`
                        : `<span style="font-size:0.85rem;color:var(--paper-sub);align-self:center;">💡 白天去配音秀录制后，这里可回放你的声音！</span>`
                    }
                  </div>`;
              })
              .join('');

            return `
              <article class="story-para-card">
                <p class="story-para-en">${this.renderMarkedSegment(p.en)}</p>
                <p class="story-para-zh ${mode !== 'bilingual' ? 'hidden-zh' : ''}" id="zh-para-${idx}">
                  ${this.renderMarkedSegment(p.zh)}
                </p>
                ${
                  mode === 'en_peek'
                    ? `<button class="zh-peek-btn" data-zh-idx="${idx}">👁 点我翻看中文</button>`
                    : ''
                }
                ${voiceBar}
              </article>`;
          })
          .join('')}

        ${
          sc.sceneNum === 6
            ? `
          <div class="chat-box-card">
            <h3 style="margin:0 0 10px;">★ 第 ${String(ep.episodeNum).padStart(2, '0')} 集读后聊一聊（不用写答案，和爸爸妈妈聊着玩！）</h3>
            <ol style="margin:0 0 14px;padding-left:20px;line-height:1.7;">
              ${ep.parentChats.map((q) => `<li>${q}</li>`).join('')}
            </ol>
            <div><strong>给本集故事涂上精彩度小星星：</strong></div>
            <div class="star-rating-row">
              ${[1, 2, 3, 4, 5]
                .map(
                  (n) => `
                <button class="star-btn ${epState.stars >= n ? 'lit' : ''}" data-star="${n}" aria-label="${n}星">
                  ${epState.stars >= n ? '★' : '☆'}
                </button>`
                )
                .join('')}
            </div>
            <div style="margin-top:10px;">
              <label for="sel-fav-word"><strong>最喜欢的一个英文词：</strong></label>
              <select id="sel-fav-word" class="btn btn-soft btn-sm">
                <option value="">-- 点选收藏 --</option>
                ${epWords
                  .map(
                    (w) => `
                  <option value="${w.wordInstanceId}" ${epState.favoriteWordId === w.wordInstanceId ? 'selected' : ''}>
                    ${w.word} (${w.meaningZh})
                  </option>`
                  )
                  .join('')}
              </select>
            </div>
          </div>`
            : ''
        }

        <div class="reader-nav-footer no-print">
          <button id="btn-prev-scene" class="btn btn-soft" ${this.sceneNum <= 1 ? 'disabled' : ''}>◀ 上一幕</button>
          <span>第 ${this.sceneNum} / 6 幕</span>
          ${
            this.sceneNum < 6
              ? `<button id="btn-next-scene" class="btn btn-primary">下一幕 ▶</button>`
              : `<button id="btn-finish-book" class="btn btn-accent">🎉 读完本集回大地图</button>`
          }
        </div>
      </div>
    `;

    this.container.querySelector('#btn-reader-back').onclick = () => this.onBack();
    this.container.querySelector('#sel-reader-mode').onchange = (e) => {
      storage.state.readerMode = e.target.value;
      storage.save();
      this.render();
    };
    this.container.querySelector('#btn-toggle-theme').onclick = () => {
      storage.state.readerTheme = theme === 'warm_paper' ? 'dark_charcoal' : 'warm_paper';
      storage.save();
      this.render();
    };

    const handleWordTap = (wid) => {
      const wObj = this.lexiconMap.get(wid);
      if (!wObj) return;
      const wasUntamed = this.getMasteryTier(wObj) === 0;
      audioEngine.speak(wObj.word);
      recordWordAttempt(wObj.lemmaId, true, 'story');
      if (this.onOpenWordPopover) this.onOpenWordPopover(wObj);
      if (wasUntamed) {
        audioEngine.playSfx('click');
        this.render();
      }
    };

    // 蓝/橙高亮词 + 顶部驯服词条点击点读
    this.container.querySelectorAll('.hl-word, .tamed-word-pill').forEach((el) => {
      el.onclick = () => handleWordTap(el.dataset.wid);
    });

    // 原声示范 & 孩子自己配音回放
    this.container.querySelectorAll('.btn-demo-voice').forEach((btn) => {
      btn.onclick = () => {
        const vl = this.voiceLinesMap.get(btn.dataset.vid);
        if (vl) audioEngine.speak(vl.textEn);
      };
    });
    this.container.querySelectorAll('.btn-my-voice').forEach((btn) => {
      btn.onclick = () => this.playMyRecording(btn.dataset.vid);
    });

    // 点掀中文
    this.container.querySelectorAll('.zh-peek-btn').forEach((btn) => {
      btn.onclick = () => {
        const target = this.container.querySelector(`#zh-para-${btn.dataset.zhIdx}`);
        if (target) target.classList.toggle('hidden-zh');
      };
    });

    // 5星涂色与最喜欢词
    this.container.querySelectorAll('.star-btn').forEach((btn) => {
      btn.onclick = () => {
        epState.stars = parseInt(btn.dataset.star, 10);
        storage.save();
        audioEngine.playSfx('success');
        this.render();
      };
    });
    const favSel = this.container.querySelector('#sel-fav-word');
    if (favSel) {
      favSel.onchange = (e) => {
        epState.favoriteWordId = e.target.value || null;
        storage.save();
      };
    }

    const prevBtn = this.container.querySelector('#btn-prev-scene');
    if (prevBtn) {
      prevBtn.onclick = () => {
        if (this.sceneNum > 1) {
          audioEngine.playSfx('page_flip');
          this.sceneNum -= 1;
          this.render();
          window.scrollTo(0, 0);
        }
      };
    }
    const nextBtn = this.container.querySelector('#btn-next-scene');
    if (nextBtn) {
      nextBtn.onclick = () => {
        if (this.sceneNum < 6) {
          audioEngine.playSfx('page_flip');
          this.sceneNum += 1;
          this.render();
          window.scrollTo(0, 0);
        }
      };
    }
    const finishBtn = this.container.querySelector('#btn-finish-book');
    if (finishBtn) {
      finishBtn.onclick = () => {
        audioEngine.playSfx('success');
        this.onBack();
      };
    }
  }
}
