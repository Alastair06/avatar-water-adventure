/**
 * 阿帕四国飞天大地图界面（像素风景横幅 + 8词预览胶囊 + 艾洛茶馆待温故提醒）
 */
import { storage } from '../core/storage.js';
import { audioEngine } from '../core/audio-engine.js';
import { getDueReviewWords } from '../core/sm2-engine.js';

const VOLUMES = [
  { id: 1, element: 'water', bg: './assets/bg/bg-coast.png',    name: '第一辑 · 水之章', range: 'E01–E04', eps: [1, 2, 3, 4], desc: '破冰起航 · 南极至京岛' },
  { id: 2, element: 'earth', bg: './assets/bg/bg-earth.png',    name: '第二辑 · 土之章', range: 'E05–E10', eps: [5, 6, 7, 8, 9, 10], desc: '历险练功 · 奥玛舒至灵界' },
  { id: 3, element: 'fire',  bg: './assets/bg/bg-mountain.png', name: '第三辑 · 火之章', range: 'E11–E16', eps: [11, 12, 13, 14, 15, 16], desc: '试炼成长 · 大峡谷至火焰节' },
  { id: 4, element: 'air',   bg: './assets/bg/bg-air.png',      name: '第四辑 · 气与平衡', range: 'E17–E20', eps: [17, 18, 19, 20], desc: '北极决战 · 守护银月与大海' }
];

const EP_TITLES = [
  '',
  '冰山里的男孩 · The Boy in the Iceberg',
  '神通归来 · The Avatar Returns',
  '南气和寺 · The Southern Air Temple',
  '京岛勇士 · The Warriors of Kyoshi',
  '奥玛舒之王 · The King of Omashu',
  '囚徒 · Imprisoned',
  '冬至上：灵界 · Winter Solstice Pt.1',
  '冬至下：神通罗库 · Winter Solstice Pt.2',
  '御水卷轴 · The Waterbending Scroll',
  '杰特 · Jet',
  '大峡谷 · The Great Divide',
  '暴风雨 · The Storm',
  '蓝面恶灵 · The Blue Spirit',
  '预言家 · The Fortuneteller',
  '水族的巴托 · Bato of the Water Tribe',
  '逃兵 · The Deserter',
  '北气和寺 · The Northern Air Temple',
  '御水大师 · The Waterbending Master',
  '北极围城战上 · Siege of the North Pt.1',
  '北极围城战下 · Siege of the North Pt.2'
];

export class WorldMapView {
  constructor({ container, allLexicon = [], onStartDay, onStartNight, onOpenTeahouse }) {
    this.container = container;
    this.allLexicon = allLexicon;
    this.onStartDay = onStartDay;
    this.onStartNight = onStartNight;
    this.onOpenTeahouse = onOpenTeahouse;
    this.activeVolume = 1;
    this.selectedEp = storage.state.unlockedEpisodeMax || 1;
    const initVol = VOLUMES.find((v) => v.eps.includes(this.selectedEp));
    if (initVol) this.activeVolume = initVol.id;
  }

  render() {
    const volObj = VOLUMES.find((v) => v.id === this.activeVolume) || VOLUMES[0];
    document.documentElement.setAttribute('data-element', volObj.element);

    const maxUnlocked = storage.state.parentSettings.allowFreeEpisodeJump
      ? 20
      : storage.state.unlockedEpisodeMax || 1;
    const epState = storage.getEpisodeState(this.selectedEp);
    const epWords = this.allLexicon.filter((w) => w.episodeNum === this.selectedEp);
    const dueWords = getDueReviewWords(this.allLexicon, 8);
    const resumeEp = Math.min(20, maxUnlocked);

    const cometBanner =
      maxUnlocked >= 8
        ? `<div class="badge-pill" style="background:#FEE2E2;color:#991B1B;">☄️ 索辛彗星倒计时：已通关 ${Object.values(storage.state.episodes).filter((e) => e.dayStageCleared).length}/20 集</div>`
        : '';

    this.container.innerHTML = `
      <div class="map-stage">
        <!-- 四国像素风横幅 -->
        <div style="position:relative;border-radius:16px;overflow:hidden;margin-bottom:14px;padding:16px 18px;color:#fff;background:linear-gradient(90deg,rgba(15,23,42,0.82),rgba(15,23,42,0.45)),url('${volObj.bg}') center/cover no-repeat;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
            <div style="display:flex;align-items:center;gap:12px;">
              <img src="./assets/sprites/hero-aang.webp" alt="Aang" style="width:54px;height:54px;object-fit:contain;image-rendering:pixelated;background:rgba(255,255,255,0.16);border-radius:12px;padding:4px;" />
              <div>
                <h2 style="margin:0;font-size:1.3rem;">🦬 骑上阿帕 · 四国飞天冒险地图</h2>
                <div style="font-size:0.9rem;opacity:0.92;margin-top:2px;">${volObj.name} · ${volObj.desc}</div>
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              ${cometBanner}
              <button id="btn-map-due" class="btn btn-soft btn-sm">🍵 待温故 ${dueWords.length} 词</button>
              <button id="btn-map-resume" class="btn btn-accent btn-sm">⚡ 续玩第 ${String(resumeEp).padStart(2, '0')} 集</button>
            </div>
          </div>
        </div>

        <div class="volume-tabs">
          ${VOLUMES.map(
            (v) => `
            <button class="vol-tab ${v.id === this.activeVolume ? 'active' : ''}" data-vol="${v.id}">
              <div>${v.name}</div>
              <small style="opacity:0.85;">${v.range}</small>
            </button>`
          ).join('')}
        </div>

        <div class="episode-grid">
          ${volObj.eps
            .map((epNum) => {
              const locked = epNum > maxUnlocked;
              const st = storage.getEpisodeState(epNum);
              const readCnt = st.nightScenesRead.length;
              const [zh, en] = EP_TITLES[epNum].split(' · ');
              return `
                <button class="ep-node-card ${epNum === this.selectedEp ? 'selected' : ''} ${locked ? 'locked' : ''}"
                        data-ep="${epNum}" style="text-align:left;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong>第 ${String(epNum).padStart(2, '0')} 集</strong>
                    <span>${locked ? '🔒 未解锁' : st.dayStageCleared ? '✅ 已通关' : '✨ 可出发'}</span>
                  </div>
                  <div style="font-weight:800;font-size:1.05rem;">${zh}</div>
                  <div style="font-size:0.85rem;color:var(--text-muted);">${en}</div>
                  <div style="font-size:0.82rem;color:var(--el-primary);margin-top:4px;">
                    白昼:${st.dayHuntCleared ? '🎧' : '○'}${st.dayStageCleared ? '🌀' : '○'}${st.dayVoiceCleared ? '🎙️' : '○'}
                    ｜ 故事:${readCnt}/6幕 ${st.stars ? '★'.repeat(st.stars) : ''}
                  </div>
                </button>`;
            })
            .join('')}
        </div>

        <div class="selected-ep-panel">
          <div style="flex:1;min-width:260px;">
            <div style="font-size:0.88rem;color:var(--text-muted);">当前选中集数</div>
            <div style="font-size:1.2rem;font-weight:800;">第 ${String(this.selectedEp).padStart(2, '0')} 集 · ${EP_TITLES[this.selectedEp]}</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
              ${epWords
                .map((w) => {
                  const mastered = (storage.state.masteryByLemma[w.lemmaId]?.boxLevel || 0) >= 1;
                  const cls = w.tier === 'star_skill' ? 'hl-star' : 'hl-diamond';
                  return `<span class="hl-word ${cls} map-preview-word" data-word="${w.word}" title="点击试听 ${w.meaningZh}" style="font-size:0.82rem;">
                    ${w.tier === 'star_skill' ? '★' : '◆'} ${w.word}${mastered ? ' ✓' : ''}
                  </span>`;
                })
                .join('')}
            </div>
            <div style="font-size:0.88rem;color:var(--text-muted);margin-top:8px;">
              已入队伙伴：${storage.state.partners.map((p) => ({ aang: '💨安昂', katara: '💧卡塔拉', sokka: '🪃索卡', appa: '🦬阿帕', momo: '🐒莫莫', suki: '🪭素琪', iroh_teahouse: '🍵艾洛' }[p] || p)).join(' ')}
            </div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button id="btn-start-day" class="btn btn-primary" ${this.selectedEp > maxUnlocked ? 'disabled' : ''}>
              ☀️ 白昼·开始冒险任务卡
            </button>
            <button id="btn-start-night-1" class="btn btn-soft">
              🌙 睡前·第一晚(1–3幕)
            </button>
            <button id="btn-start-night-2" class="btn btn-soft">
              🌙 第二晚(4–6幕) ${epState.nightScenesRead.length >= 6 ? '✅' : ''}
            </button>
          </div>
        </div>
      </div>
    `;

    this.container.querySelectorAll('.vol-tab').forEach((btn) => {
      btn.onclick = () => {
        this.activeVolume = parseInt(btn.dataset.vol, 10);
        const v = VOLUMES.find((x) => x.id === this.activeVolume);
        if (v && !v.eps.includes(this.selectedEp)) this.selectedEp = v.eps[0];
        this.render();
      };
    });

    this.container.querySelectorAll('.ep-node-card').forEach((btn) => {
      btn.onclick = () => {
        this.selectedEp = parseInt(btn.dataset.ep, 10);
        this.render();
      };
    });

    this.container.querySelectorAll('.map-preview-word').forEach((el) => {
      el.onclick = () => audioEngine.speak(el.dataset.word);
    });

    const dueBtn = this.container.querySelector('#btn-map-due');
    if (dueBtn && this.onOpenTeahouse) dueBtn.onclick = () => this.onOpenTeahouse();

    const resumeBtn = this.container.querySelector('#btn-map-resume');
    if (resumeBtn) resumeBtn.onclick = () => this.onStartDay(resumeEp);

    const dayBtn = this.container.querySelector('#btn-start-day');
    if (dayBtn) dayBtn.onclick = () => this.onStartDay(this.selectedEp);
    this.container.querySelector('#btn-start-night-1').onclick = () => this.onStartNight(this.selectedEp, 1);
    this.container.querySelector('#btn-start-night-2').onclick = () => this.onStartNight(this.selectedEp, 4);
  }
}
