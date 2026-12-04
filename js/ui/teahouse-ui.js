/**
 * 艾洛伯伯茉莉花茶馆（百肖棋听音配对 · 艾宾浩斯遗忘曲线温故 · 接入像素老茶馆插画）
 */
import { audioEngine } from '../core/audio-engine.js';
import { storage } from '../core/storage.js';
import { getDueReviewWords, recordWordAttempt } from '../core/sm2-engine.js';

export class TeahouseView {
  constructor({ container, allLexicon, onBack }) {
    this.container = container;
    this.allLexicon = allLexicon;
    this.onBack = onBack;
    this.queue = [];
    this.idx = 0;
  }

  open() {
    this.queue = getDueReviewWords(this.allLexicon, 4);
    this.idx = 0;
    audioEngine.startBgm('earth');
    this.render();
  }

  render() {
    const bannerHtml = `
      <div style="border-radius:16px;overflow:hidden;margin-bottom:14px;background:#2C241E;position:relative;max-height:210px;display:flex;align-items:center;justify-content:center;">
        <img src="./assets/bg/bg-teahouse.png" alt="艾洛伯伯茉莉花茶馆" style="width:100%;max-height:210px;object-fit:cover;image-rendering:pixelated;display:block;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,16,12,0.12),rgba(20,16,12,0.72));display:flex;align-items:flex-end;padding:12px 16px;color:#FEF3C7;">
          <strong>🍵 艾洛伯伯茉莉花茶馆 · 百肖棋温故</strong>
        </div>
      </div>
    `;

    if (!this.queue.length || this.idx >= this.queue.length) {
      this.container.innerHTML = `
        <div class="play-card" style="text-align:center;">
          ${bannerHtml}
          <p style="font-size:1.1rem;color:var(--text-muted);">
            “喝杯暖暖的茉莉花茶，今天待复习的百肖棋词都温故完啦！休息一下再继续冒险吧。”
          </p>
          <button id="btn-tea-back" class="btn btn-primary">🗺️ 返回阿帕大地图</button>
        </div>`;
      this.container.querySelector('#btn-tea-back').onclick = () => this.onBack();
      return;
    }

    const w = this.queue[this.idx];
    const distractors = this.allLexicon
      .filter((x) => x.lemmaId !== w.lemmaId)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    const opts = [w, ...distractors].sort(() => Math.random() - 0.5);

    this.container.innerHTML = `
      <div class="play-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <strong>♟️ 艾洛伯伯百肖棋温故 (${this.idx + 1}/${this.queue.length})</strong>
          <button id="btn-tea-exit" class="btn btn-soft btn-sm">返回地图</button>
        </div>
        ${bannerHtml}
        <div style="background:#FEF5E7;border:2px solid #D4A147;border-radius:16px;padding:18px;text-align:center;margin-bottom:14px;">
          <div style="font-size:1.25rem;font-weight:800;margin-bottom:8px;">请把棋子落到正确的英文上：<strong>${w.meaningZh}</strong></div>
          <button id="btn-tea-speak" class="btn btn-primary btn-sm">🔊 听茶香读音</button>
          <div id="tea-msg" style="margin-top:8px;min-height:20px;color:#7E5109;"></div>
        </div>
        <div class="hunt-options-grid">
          ${opts
            .map(
              (o) => `<button class="word-choice-btn ${o.tier === 'star_skill' ? 'star' : 'diamond'}" data-word="${o.word}">${o.word}</button>`
            )
            .join('')}
        </div>
      </div>
    `;

    audioEngine.speak(w.word);
    this.container.querySelector('#btn-tea-exit').onclick = () => this.onBack();
    this.container.querySelector('#btn-tea-speak').onclick = () => audioEngine.speak(w.word);
    this.container.querySelectorAll('.word-choice-btn').forEach((btn) => {
      btn.onclick = () => {
        if (btn.dataset.word === w.word) {
          recordWordAttempt(w.lemmaId, true, 'day');
          storage.addChi(15);
          audioEngine.playSfx('success');
          this.idx += 1;
          setTimeout(() => this.render(), 320);
        } else {
          recordWordAttempt(w.lemmaId, false, 'day');
          audioEngine.playSfx('gentle_hint');
          btn.classList.add('shake');
          this.container.querySelector('#tea-msg').textContent = '🍵 没关系，品口茶再听一遍吧！';
          audioEngine.speak(w.word, 0.75);
        }
      };
    });
  }
}
