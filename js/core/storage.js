/**
 * 本地存档与 10 级神通修行阶梯管理器
 */
export const STORAGE_KEY = 'avatar_water_save_v1';

export const LEVEL_TABLE = [
  { level: 1, minChi: 0,    icon: '🧊', title: '冰山初醒者' },
  { level: 2, minChi: 120,  icon: '🐧', title: '企鹅冲浪手' },
  { level: 3, minChi: 260,  icon: '💨', title: '气和寺少僧' },
  { level: 4, minChi: 420,  icon: '🪭', title: '京岛见习生' },
  { level: 5, minChi: 620,  icon: '🥬', title: '奥玛舒快递侠' },
  { level: 6, minChi: 880,  icon: '⚫', title: '黑煤反抗者' },
  { level: 7, minChi: 1180, icon: '🌀', title: '灵界通行使' },
  { level: 8, minChi: 1520, icon: '🎭', title: '蓝面双刀客' },
  { level: 9, minChi: 1920, icon: '🔥', title: '御火自律师' },
  { level: 10, minChi: 2400, icon: '🌕', title: '平衡大宗师' }
];

export function createDefaultSave() {
  return {
    version: 1,
    playerName: '小小神通',
    startDate: new Date().toISOString().slice(0, 10),
    difficulty: 'adventure', // explore | adventure | master
    readerMode: 'bilingual', // bilingual | en_peek | en_only
    readerTheme: 'warm_paper', // warm_paper | dark_charcoal
    speechRate: 0.85,
    chi: 0,
    level: 1,
    unlockedEpisodeMax: 1,
    cabbageEasterEggCount: 0,
    partners: ['aang', 'katara', 'sokka', 'appa'],
    episodes: {},
    masteryByLemma: {},
    volumeHonors: {},
    parentSettings: {
      eyeCareIntervalMin: 15,
      bgmEnabled: true,
      bgmVolume: 0.35,
      bedtimeLullaby: true,
      allowFreeEpisodeJump: false
    }
  };
}

class StorageManager {
  constructor() {
    this.state = this.load();
    this.listeners = new Set();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw);
      return {
        ...createDefaultSave(),
        ...parsed,
        parentSettings: {
          ...createDefaultSave().parentSettings,
          ...(parsed.parentSettings || {})
        }
      };
    } catch (err) {
      console.warn('Failed to parse save state:', err);
      return createDefaultSave();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (err) {
      console.warn('Failed to write save state:', err);
    }
    this.listeners.forEach((cb) => cb(this.state));
  }

  subscribe(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  getEpisodeState(epNum) {
    const key = `ep${String(epNum).padStart(2, '0')}`;
    if (!this.state.episodes[key]) {
      this.state.episodes[key] = {
        dayHuntCleared: false,
        dayStageCleared: false,
        dayVoiceCleared: false,
        nightScenesRead: [],
        stars: 0,
        favoriteWordId: null
      };
    }
    return this.state.episodes[key];
  }

  addChi(amount) {
    this.state.chi = Math.max(0, (this.state.chi || 0) + amount);
    const prevLevel = this.state.level || 1;
    let newInfo = LEVEL_TABLE[0];
    for (const row of LEVEL_TABLE) {
      if (this.state.chi >= row.minChi) newInfo = row;
    }
    this.state.level = newInfo.level;
    this.save();
    return { leveledUp: newInfo.level > prevLevel, levelInfo: newInfo };
  }

  getLevelInfo() {
    return LEVEL_TABLE.find((r) => r.level === (this.state.level || 1)) || LEVEL_TABLE[0];
  }

  unlockEpisodeUpTo(epNum) {
    if (epNum > (this.state.unlockedEpisodeMax || 1)) {
      this.state.unlockedEpisodeMax = Math.min(20, epNum);
    }
    this.save();
  }

  unlockPartner(partnerId) {
    if (!partnerId) return;
    if (!this.state.partners.includes(partnerId)) {
      this.state.partners.push(partnerId);
      this.save();
    }
  }

  markDayStageComplete(epNum, rewardPartner = null) {
    const epState = this.getEpisodeState(epNum);
    epState.dayStageCleared = true;
    if (rewardPartner) {
      rewardPartner.split(',').forEach((p) => this.unlockPartner(p.trim()));
    }
    this.unlockEpisodeUpTo(Math.min(20, epNum + 1));
    return this.addChi(60);
  }

  markSceneRead(epNum, sceneNum) {
    const epState = this.getEpisodeState(epNum);
    if (!epState.nightScenesRead.includes(sceneNum)) {
      epState.nightScenesRead.push(sceneNum);
      epState.nightScenesRead.sort((a, b) => a - b);
      this.addChi(15);
    } else {
      this.save();
    }
  }

  triggerCabbageEasterEgg() {
    this.state.cabbageEasterEggCount = Math.min(3, (this.state.cabbageEasterEggCount || 0) + 1);
    this.addChi(25);
    return this.state.cabbageEasterEggCount;
  }

  exportJSON() {
    return JSON.stringify(this.state, null, 2);
  }

  importJSON(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object' || !('chi' in parsed)) {
      throw new Error('存档格式无效');
    }
    this.state = {
      ...createDefaultSave(),
      ...parsed,
      parentSettings: {
        ...createDefaultSave().parentSettings,
        ...(parsed.parentSettings || {})
      }
    };
    this.save();
  }
}

export const storage = new StorageManager();
