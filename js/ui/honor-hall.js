/**
 * 荣誉殿堂：全季 20 集打卡墙 + 四大篇章分辑趣味投票 + 词库图鉴进度 + 可打印大满贯证书
 */
import { storage } from '../core/storage.js';
import { audioEngine } from '../core/audio-engine.js';

const VOLUME_POLLS = [
  {
    key: 'vol1',
    title: '第一辑 · 水之章（E01–E04）',
    qTitle: '我最想一起去冒险的角色：',
    options: ['安昂 Aang', '卡塔拉 Katara', '索卡 Sokka', '飞天蛮牛 Appa', '狐猴 Momo', '素琪 Suki']
  },
  {
    key: 'vol2',
    title: '第二辑 · 土之章（E05–E10）',
    qTitle: '最想亲身体验的超级名场面：',
    options: ['坐奥玛舒石头快递滑道飙车', '用煤炭打飞铁监狱士兵', '骑着巨龙范穿越云海', '用水鞭大战海盗']
  },
  {
    key: 'vol3',
    title: '第三辑 · 火之章（E11–E16）',
    qTitle: '最喜欢分享的金句：',
    options: ['Do you think we could have been friends?', 'You can shape your own destiny.', 'I trust you.']
  },
  {
    key: 'vol4',
    title: '第四辑 · 气与平衡（E17–E20）',
    qTitle: '心目中第一季的 MVP 英雄：',
    options: ['安昂 Aang', '卡塔拉 Katara', '索卡 Sokka', '祖寇 Zuko', '艾洛伯伯 Iroh', '月公主 Yue']
  }
];

export class HonorHallView {
  constructor({ container, allLexicon = [], onBack, onOpenNight }) {
    this.container = container;
    this.allLexicon = allLexicon;
    this.onBack = onBack;
    this.onOpenNight = onOpenNight;
    this.activeTab = 'cert'; // cert | wall | lexicon
  }

  render() {
    let dayCleared = 0;
    let scenesRead = 0;
    let voiceDone = 0;
    for (let i = 1; i <= 20; i++) {
      const st = storage.getEpisodeState(i);
      if (st.dayStageCleared) dayCleared += 1;
      if (st.dayVoiceCleared) voiceDone += 1;
      scenesRead += st.nightScenesRead.length;
    }

    const uniqueLemmas = new Map();
    this.allLexicon.forEach((w) => {
      if (!uniqueLemmas.has(w.lemmaId)) uniqueLemmas.set(w.lemmaId, w);
    });
    const masteredCount = [...uniqueLemmas.keys()].filter(
      (lid) => (storage.state.masteryByLemma[lid]?.boxLevel || 0) >= 1
    ).length;
    const lvl = storage.getLevelInfo();

    let bodyHtml = '';
    if (this.activeTab === 'cert') {
      bodyHtml = `
        <div style="border:4px double #D4A147;border-radius:20px;padding:24px;background:linear-gradient(135deg,#FFFDF7,#F0F9FF);">
          <div style="text-align:center;margin-bottom:16px;">
            <div style="font-size:0.95rem;color:#B45309;font-weight:800;">AVATAR: THE LAST AIRBENDER · BOOK ONE: WATER</div>
            <h2 style="margin:6px 0;">★ 第一季《水之书》小小神通荣誉证书 ★</h2>
            <div>授予：<strong style="font-size:1.2rem;border-bottom:2px solid #1E78B4;padding:0 12px;">${storage.state.playerName}</strong></div>
            <div style="margin-top:6px;color:var(--text-muted);">当前称号：${lvl.icon} Lv.${lvl.level} ${lvl.title} ｜ 累计真气：${storage.state.chi}</div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:16px 0;text-align:center;">
            <div style="background:#fff;padding:12px;border-radius:12px;border:1px solid #CBD5E1;">
              <div style="font-size:1.4rem;font-weight:800;color:#1E78B4;">${dayCleared}/20</div>
              <small>冒险关卡通关</small>
            </div>
            <div style="background:#fff;padding:12px;border-radius:12px;border:1px solid #CBD5E1;">
              <div style="font-size:1.4rem;font-weight:800;color:#2E8B57;">${scenesRead}/120</div>
              <small>双语故事幕数</small>
            </div>
            <div style="background:#fff;padding:12px;border-radius:12px;border:1px solid #CBD5E1;">
              <div style="font-size:1.4rem;font-weight:800;color:#D97706;">${masteredCount}/${uniqueLemmas.size || 156}</div>
              <small>寻宝词库点亮</small>
            </div>
            <div style="background:#fff;padding:12px;border-radius:12px;border:1px solid #CBD5E1;">
              <div style="font-size:1.4rem;font-weight:800;color:#991B1B;">${voiceDone * 2}/40</div>
              <small>原声配音打卡</small>
            </div>
          </div>

          <!-- 四大篇章趣味投票 -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin-top:14px;">
            ${VOLUME_POLLS.map((vp) => {
              const savedChoice = storage.state.volumeHonors[vp.key]?.choice || '';
              return `
                <div style="background:#fff;border:1.5px solid #E2E8F0;border-radius:14px;padding:12px;">
                  <div style="font-weight:800;font-size:0.95rem;margin-bottom:4px;">${vp.title}</div>
                  <div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:8px;">${vp.qTitle}</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    ${vp.options
                      .map(
                        (opt) => `
                      <button class="btn btn-sm poll-opt-btn ${savedChoice === opt ? 'btn-primary' : 'btn-soft'}"
                              data-vol="${vp.key}" data-opt="${opt}" style="min-height:34px;font-size:0.82rem;">
                        ${savedChoice === opt ? '☑ ' : '☐ '}${opt}
                      </button>`
                      )
                      .join('')}
                  </div>
                </div>`;
            }).join('')}
          </div>

          <div style="background:rgba(46,139,87,0.08);border-radius:14px;padding:14px;margin-top:16px;">
            <strong>🪨 第二季《土之书》彩蛋预告：</strong>
            <span style="color:var(--text-muted);">
              安昂已经掌握了御水术，接下来神通小队将重返广袤的土强国，寻找用双脚“看”世界的十二岁御土天才少女——<strong>托芙（Toph）</strong>！
            </span>
          </div>

          <div style="display:flex;justify-content:space-between;margin-top:18px;font-size:0.95rem;color:var(--text-muted);">
            <span>开启日期：${storage.state.startDate}</span>
            <span>家长印章：[ 已认证 🌟 ]</span>
          </div>
        </div>
      `;
    } else if (this.activeTab === 'wall') {
      bodyHtml = `
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;">
          ${Array.from({ length: 20 }, (_, i) => i + 1)
            .map((ep) => {
              const st = storage.getEpisodeState(ep);
              const done = st.dayStageCleared && st.nightScenesRead.length >= 6;
              return `
                <button class="ep-node-card wall-ep-btn" data-ep="${ep}" style="text-align:left;">
                  <div style="display:flex;justify-content:space-between;">
                    <strong>第 ${String(ep).padStart(2, '0')} 集</strong>
                    <span>${done ? '☑' : '☐'}</span>
                  </div>
                  <div style="font-size:0.85rem;color:var(--text-muted);">
                    闯关:${st.dayStageCleared ? '✅' : '—'} ｜ 阅读:${st.nightScenesRead.length}/6
                  </div>
                  <div style="color:#D97706;">${'★'.repeat(st.stars)}${'☆'.repeat(5 - st.stars)}</div>
                </button>`;
            })
            .join('')}
        </div>`;
    } else {
      bodyHtml = `
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          ${[...uniqueLemmas.values()]
            .map((w) => {
              const lvlBox = storage.state.masteryByLemma[w.lemmaId]?.boxLevel || 0;
              const cls = w.tier === 'star_skill' ? 'hl-star' : 'hl-diamond';
              return `
                <button class="hl-word ${cls} lex-speak-btn" data-word="${w.word}" style="border:none;padding:6px 10px;opacity:${lvlBox > 0 ? 1 : 0.55};">
                  ${w.word} (${w.meaningZh}) ${'●'.repeat(Math.min(3, lvlBox))}
                </button>`;
            })
            .join('')}
        </div>`;
    }

    this.container.innerHTML = `
      <div class="play-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;" class="no-print">
          <h2 style="margin:0;">🏆 《水之书》冒险荣誉殿堂</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-tab-cert" class="btn btn-sm ${this.activeTab === 'cert' ? 'btn-primary' : 'btn-soft'}">📜 荣誉证书与投票</button>
            <button id="btn-tab-wall" class="btn btn-sm ${this.activeTab === 'wall' ? 'btn-primary' : 'btn-soft'}">🧱 20集打卡墙</button>
            <button id="btn-tab-lex"  class="btn btn-sm ${this.activeTab === 'lex'  ? 'btn-primary' : 'btn-soft'}">📖 156词图鉴</button>
            <button id="btn-print-cert" class="btn btn-accent btn-sm">🖨️ 打印证书</button>
            <button id="btn-honor-back" class="btn btn-soft btn-sm">← 返回地图</button>
          </div>
        </div>
        ${bodyHtml}
      </div>
    `;

    this.container.querySelector('#btn-tab-cert').onclick = () => { this.activeTab = 'cert'; this.render(); };
    this.container.querySelector('#btn-tab-wall').onclick = () => { this.activeTab = 'wall'; this.render(); };
    this.container.querySelector('#btn-tab-lex').onclick = () => { this.activeTab = 'lex'; this.render(); };
    this.container.querySelector('#btn-honor-back').onclick = () => this.onBack();
    this.container.querySelector('#btn-print-cert').onclick = () => window.print();

    this.container.querySelectorAll('.poll-opt-btn').forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.vol;
        storage.state.volumeHonors[key] = { ...(storage.state.volumeHonors[key] || {}), choice: btn.dataset.opt };
        storage.save();
        audioEngine.playSfx('success');
        this.render();
      };
    });

    this.container.querySelectorAll('.wall-ep-btn').forEach((btn) => {
      btn.onclick = () => {
        if (this.onOpenNight) this.onOpenNight(parseInt(btn.dataset.ep, 10));
      };
    });

    this.container.querySelectorAll('.lex-speak-btn').forEach((btn) => {
      btn.onclick = () => audioEngine.speak(btn.dataset.word);
    });
  }
}
