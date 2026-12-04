/**
 * 《降世神通 · 水之书》总控入口 (App Controller)
 */
import { storage } from './core/storage.js';
import { audioEngine } from './core/audio-engine.js';
import { eyeCare } from './core/eye-care.js';
import { AvatarCanvasRenderer } from './engines/renderer-canvas.js';
import { HuntEngine } from './engines/hunt-engine.js';
import { DuelEngine } from './engines/duel-engine.js';
import { RunnerEngine } from './engines/runner-engine.js';
import { PuzzleEngine } from './engines/puzzle-engine.js';
import { BreathEngine } from './engines/breath-engine.js';
import { VoiceStudioEngine } from './engines/voice-studio.js';
import { WorldMapView } from './ui/world-map.js';
import { StorybookReader } from './ui/storybook-reader.js';
import { TeahouseView } from './ui/teahouse-ui.js';
import { HonorHallView } from './ui/honor-hall.js';
import { openParentConsole } from './ui/parent-console.js';

class AvatarApp {
  constructor() {
    this.lexicon = [];
    this.lexiconMap = new Map();
    this.voiceLines = [];
    this.voiceLinesMap = new Map();
    this.episodesCache = new Map();

    this.activeEngine = null;
    this.renderer = null;

    this.views = {
      map: document.getElementById('view-world-map'),
      play: document.getElementById('view-play'),
      reader: document.getElementById('view-reader'),
      teahouse: document.getElementById('view-teahouse'),
      honor: document.getElementById('view-honor')
    };
    this.topbar = document.getElementById('app-topbar');
    this.wordPopover = document.getElementById('word-popover');
    this.modalBackdrop = document.getElementById('modal-backdrop');
    this.modalCard = document.getElementById('modal-card');
  }

  async init() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    const [lexRes, vlRes] = await Promise.all([
      fetch('./data/lexicon-160.json').then((r) => r.json()),
      fetch('./data/voice-lines-40.json').then((r) => r.json())
    ]);

    this.lexicon = lexRes;
    this.lexicon.forEach((w) => this.lexiconMap.set(w.wordInstanceId, w));
    this.voiceLines = vlRes;
    this.voiceLines.forEach((v) => this.voiceLinesMap.set(v.voiceLineId, v));

    this.worldMap = new WorldMapView({
      container: this.views.map,
      allLexicon: this.lexicon,
      onStartDay: (epNum) => this.startDayEpisode(epNum),
      onStartNight: (epNum, sceneNum) => this.startNightEpisode(epNum, sceneNum),
      onOpenTeahouse: () => {
        this.showView('teahouse');
        this.teahouse.open();
      }
    });

    this.reader = new StorybookReader({
      container: this.views.reader,
      lexiconMap: this.lexiconMap,
      voiceLinesMap: this.voiceLinesMap,
      onBack: () => this.showView('map'),
      onOpenWordPopover: (wObj) => this.showWordPopover(wObj)
    });

    this.teahouse = new TeahouseView({
      container: this.views.teahouse,
      allLexicon: this.lexicon,
      onBack: () => this.showView('map')
    });

    this.honor = new HonorHallView({
      container: this.views.honor,
      allLexicon: this.lexicon,
      onBack: () => this.showView('map'),
      onOpenNight: (epNum) => this.startNightEpisode(epNum, 1)
    });

    this.bindNav();
    storage.subscribe(() => this.refreshHud());
    this.refreshHud();
    this.showView('map');

    eyeCare.start(() => this.showEyeCareModal());
  }

  bindNav() {
    const unlockOnce = () => audioEngine.unlock();
    document.body.addEventListener('pointerdown', unlockOnce, { once: true });

    document.getElementById('btn-nav-map').onclick = () => this.showView('map');
    document.getElementById('btn-nav-teahouse').onclick = () => {
      this.showView('teahouse');
      this.teahouse.open();
    };
    document.getElementById('btn-nav-honor').onclick = () => {
      this.showView('honor');
      this.honor.render();
    };
    document.getElementById('btn-nav-parent').onclick = () => {
      openParentConsole({
        modalBackdrop: this.modalBackdrop,
        modalCard: this.modalCard,
        onStateChanged: () => {
          this.refreshHud();
          this.worldMap.render();
        }
      });
    };

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.views.play.classList.contains('hidden')) {
        this.cleanupPlay();
        this.showView('map');
      }
    });
  }

  refreshHud() {
    const lvl = storage.getLevelInfo();
    document.getElementById('hud-level').textContent = `${lvl.icon} Lv.${lvl.level} ${lvl.title}`;
    document.getElementById('hud-chi').textContent = `✨ 真气 ${storage.state.chi}`;
    const cab = document.getElementById('hud-cabbage');
    if (storage.state.cabbageEasterEggCount > 0) {
      cab.classList.remove('hidden');
      cab.textContent = `🥬 ${storage.state.cabbageEasterEggCount}/3`;
    }
  }

  async loadEpisode(epNum) {
    if (this.episodesCache.has(epNum)) return this.episodesCache.get(epNum);
    const id = `ep${String(epNum).padStart(2, '0')}`;
    const ep = await fetch(`./data/episodes/${id}.json`).then((r) => r.json());
    this.episodesCache.set(epNum, ep);
    return ep;
  }

  cleanupPlay() {
    if (this.activeEngine && this.activeEngine.destroy) {
      this.activeEngine.destroy();
      this.activeEngine = null;
    }
    if (this.renderer) {
      this.renderer.stop();
      this.renderer = null;
    }
  }

  showView(name) {
    if (name !== 'play') this.cleanupPlay();
    this.wordPopover.classList.add('hidden');
    Object.entries(this.views).forEach(([k, el]) => {
      el.classList.toggle('hidden', k !== name);
    });
    // 睡前阅读器使用专属顶栏，隐藏主顶栏
    this.topbar.classList.toggle('hidden', name === 'reader');
    if (name === 'map') {
      this.worldMap.render();
      audioEngine.stopBgm();
    }
  }

  async startDayEpisode(epNum) {
    audioEngine.unlock();
    const ep = await this.loadEpisode(epNum);
    document.documentElement.setAttribute('data-element', ep.element);
    audioEngine.startBgm(ep.element);
    this.showView('play');

    this.views.play.innerHTML = `
      <div class="play-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <strong>第 ${String(ep.episodeNum).padStart(2, '0')} 集 · ${ep.titleZh}（${ep.titleEn}）</strong>
          <button id="btn-play-exit" class="btn btn-soft btn-sm">← 鸣金返回 (Esc)</button>
        </div>
        <div class="canvas-wrap">
          <canvas id="game-canvas" width="760" height="428"></canvas>
        </div>
        <div id="stage-panel"></div>
      </div>
    `;
    this.views.play.querySelector('#btn-play-exit').onclick = () => this.showView('map');

    const canvas = document.getElementById('game-canvas');
    this.renderer = new AvatarCanvasRenderer(canvas);
    this.renderer.setSceneState({
      element: ep.element,
      episodeNum: ep.episodeNum,
      stageLabel: `第 ${String(ep.episodeNum).padStart(2, '0')} 集 · ${ep.titleZh}`
    });
    this.renderer.start();

    const panel = document.getElementById('stage-panel');
    const epWords = ep.wordIds.map((id) => this.lexiconMap.get(id)).filter(Boolean);
    const epVoices = ep.voiceLineIds.map((id) => this.voiceLinesMap.get(id)).filter(Boolean);

    // 阶段 1：听音寻宝（8词）
    const startHunt = () => {
      this.activeEngine = new HuntEngine({
        container: panel,
        episode: ep,
        words: epWords,
        allLexicon: this.lexicon,
        renderer: this.renderer,
        onReunion: (reunion) => this.showReunionToast(reunion),
        onComplete: () => startMainStage()
      });
      this.activeEngine.start();
    };

    // 阶段 2：本集专属玩法引擎
    const startMainStage = () => {
      const kind = ep.gameplay.primaryEngine;
      const onStageDone = () => startVoiceStudio();
      if (kind === 'runner') {
        this.activeEngine = new RunnerEngine({ container: panel, episode: ep, words: epWords, allLexicon: this.lexicon, renderer: this.renderer, onComplete: onStageDone });
      } else if (kind === 'puzzle') {
        this.activeEngine = new PuzzleEngine({ container: panel, episode: ep, words: epWords, allLexicon: this.lexicon, renderer: this.renderer, onComplete: onStageDone });
      } else if (kind === 'breath') {
        this.activeEngine = new BreathEngine({ container: panel, episode: ep, words: epWords, allLexicon: this.lexicon, renderer: this.renderer, onComplete: onStageDone });
      } else {
        this.activeEngine = new DuelEngine({ container: panel, episode: ep, words: epWords, allLexicon: this.lexicon, renderer: this.renderer, onComplete: onStageDone });
      }
      this.activeEngine.start();
    };

    // 阶段 3：原声配音秀（2句）
    const startVoiceStudio = () => {
      this.activeEngine = new VoiceStudioEngine({
        container: panel,
        episode: ep,
        voiceLines: epVoices,
        onComplete: () => showCompleteCard()
      });
      this.activeEngine.start();
    };

    const showCompleteCard = () => {
      panel.innerHTML = `
        <div style="text-align:center;padding:12px 0;">
          <h2 style="margin:0 0 8px;">🎉 第 ${String(ep.episodeNum).padStart(2, '0')} 集白昼任务卡通关！</h2>
          <p style="color:var(--text-muted);">已获得奖励：<strong>${ep.gameplay.rewardTitle}</strong>！晚上睡前记得读第 ${ep.episodeNum} 集的双语故事书哦！</p>
          <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;margin-top:14px;">
            <button id="btn-go-night" class="btn btn-primary">🌙 立刻试看今晚双语故事</button>
            <button id="btn-go-map" class="btn btn-soft">🗺️ 返回阿帕大地图</button>
          </div>
        </div>
      `;
      panel.querySelector('#btn-go-night').onclick = () => this.startNightEpisode(ep.episodeNum, 1);
      panel.querySelector('#btn-go-map').onclick = () => this.showView('map');
    };

    startHunt();
  }

  async startNightEpisode(epNum, startScene = 1) {
    const ep = await this.loadEpisode(epNum);
    this.showView('reader');
    this.reader.open(ep, startScene);
  }

  showWordPopover(wObj) {
    const isStar = wObj.tier === 'star_skill';
    this.wordPopover.classList.remove('hidden');
    this.wordPopover.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span class="hl-word ${isStar ? 'hl-star' : 'hl-diamond'}">
          ${isStar ? '★ 万能大招词' : '◆ 剧情冒险词'}
        </span>
        <button id="btn-pop-close" class="btn btn-soft btn-sm" style="min-height:34px;">关闭</button>
      </div>
      <div style="font-size:1.35rem;font-weight:800;">${wObj.word}</div>
      <div style="color:var(--text-muted);margin:4px 0 8px;">释义：${wObj.meaningZh} ｜ 拼读：${(wObj.phonics || []).join(' · ')}</div>
      <button id="btn-pop-speak" class="btn btn-primary btn-sm">🔊 再听一遍</button>
    `;
    this.wordPopover.querySelector('#btn-pop-close').onclick = () => this.wordPopover.classList.add('hidden');
    this.wordPopover.querySelector('#btn-pop-speak').onclick = () => audioEngine.speak(wObj.word);
  }

  showReunionToast(reunion) {
    this.modalBackdrop.classList.remove('hidden');
    this.modalCard.innerHTML = `
      <div style="text-align:center;">
        <div style="font-size:2.4rem;">✨</div>
        <h3 style="margin:6px 0;">旧词新意跨集重逢！</h3>
        <p style="line-height:1.6;">
          你在第 ${String(reunion.firstEp).padStart(2, '0')} 集已经遇见过 <strong>${reunion.word}</strong>！<br/>
          在第 ${String(reunion.currentEp).padStart(2, '0')} 集里，它升华为新含义：<strong>${reunion.meaningZh}</strong>！
        </p>
        <button id="btn-reunion-ok" class="btn btn-primary">太酷啦，继续冒险！</button>
      </div>
    `;
    this.modalCard.querySelector('#btn-reunion-ok').onclick = () => this.modalBackdrop.classList.add('hidden');
  }

  showEyeCareModal() {
    this.modalBackdrop.classList.remove('hidden');
    this.modalCard.innerHTML = `
      <div style="text-align:center;">
        <div style="font-size:2.8rem;">🦬☁️</div>
        <h3 style="margin:6px 0;">阿帕云端小憩 · 护眼时间到</h3>
        <p style="color:var(--text-muted);line-height:1.6;">
          已经连续冒险了一会儿啦！站起来望望窗外远处，跟着艾洛伯伯做 3 次深呼吸吧～
        </p>
        <button id="btn-eyecare-ok" class="btn btn-primary">🌿 我休息好了，继续出发</button>
      </div>
    `;
    this.modalCard.querySelector('#btn-eyecare-ok').onclick = () => {
      eyeCare.resumeAfterRest();
      this.modalBackdrop.classList.add('hidden');
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new AvatarApp();
  window.avatarApp = app;
  app.init().catch((err) => console.error('App init error:', err));
});
