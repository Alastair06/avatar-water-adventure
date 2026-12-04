/**
 * 像素风素材驱动 Canvas 2D 渲染引擎 (Asset-Driven Pixel Art Renderer)
 * - 接入本地 meowa-game-assets 与 Kenney CC0 像素素材（背景 / 角色 / 敌人 / 道具 / 表情气泡）
 * - 支持视差滚动、元素大气光影、角色待机呼吸/突进受击动画、元素弹道、飘字、震屏与四大玩法专属画面
 */

const ASSET_MANIFEST = {
  // 场景背景
  bgCoast: './assets/bg/bg-coast.png',
  bgEarth: './assets/bg/bg-earth.png',
  bgMountain: './assets/bg/bg-mountain.png',
  bgSpirit: './assets/bg/bg-spirit.png',
  bgAir: './assets/bg/bg-air.png',
  // 主角与伙伴
  heroAang: './assets/sprites/hero-aang.webp',
  heroKatara: './assets/sprites/hero-katara.webp',
  heroSuki: './assets/sprites/hero-suki.webp',
  // 各集/各元素强敌
  enemyFire: './assets/sprites/enemy-fire.webp',
  enemySoldier: './assets/sprites/enemy-soldier.webp',
  enemyRonin: './assets/sprites/enemy-ronin.webp',
  enemyEarth: './assets/sprites/enemy-earth.webp',
  enemyShadow: './assets/sprites/enemy-shadow.webp',
  enemyDragon: './assets/sprites/enemy-dragon.webp',
  enemyWind: './assets/sprites/enemy-wind.webp',
  // 道具与元素图腾
  waterLotus: './assets/props/water-lotus.png',
  iceCrystal: './assets/props/ice-crystal.png',
  airFeather: './assets/props/air-feather.png',
  earthStone: './assets/props/earth-stone.png',
  tideOrb: './assets/props/tide-orb.png',
  iceBlock: './assets/props/ice-block.png',
  shellGem: './assets/props/shell-gem.png',
  ancientCoin: './assets/props/ancient-coin.png',
  taichiOrb: './assets/props/taichi-orb.png',
  inkLotus: './assets/props/ink-lotus.png',
  inkBurst: './assets/props/ink-burst.png',
  fireScale: './assets/props/fire-scale.png',
  // Kenney 像素表情气泡
  emoteExclamation: './assets/emotes/exclamation.png',
  emoteHeart: './assets/emotes/heart.png',
  emoteStar: './assets/emotes/star.png',
  emoteAnger: './assets/emotes/anger.png',
  emoteQuestion: './assets/emotes/question.png',
  emoteDrops: './assets/emotes/drops.png'
};

const ELEMENT_THEME = {
  water: {
    skyTop: '#0B2B46',
    skyMid: '#1A6BA0',
    skyBot: '#89D4F5',
    tint: 'rgba(14, 92, 148, 0.24)',
    ground: '#134066',
    groundLine: '#7FD8F8',
    particles: ['#7FD8F8', '#38BDF8', '#E0F2FE', '#FFFFFF'],
    projectile: 'tideOrb',
    collectible: 'waterLotus',
    obstacle: 'iceBlock'
  },
  earth: {
    skyTop: '#1A2E22',
    skyMid: '#2D6A4F',
    skyBot: '#95D5B2',
    tint: 'rgba(20, 62, 38, 0.14)',
    ground: '#3E2F21',
    groundLine: '#A3E635',
    particles: ['#84CC16', '#D4A147', '#FDE047', '#4ADE80'],
    projectile: 'earthStone',
    collectible: 'shellGem',
    obstacle: 'earthStone'
  },
  fire: {
    skyTop: '#2E0A0A',
    skyMid: '#9B2226',
    skyBot: '#EE9B00',
    tint: 'rgba(180, 38, 22, 0.36)',
    ground: '#3A1815',
    groundLine: '#F59E0B',
    particles: ['#F97316', '#EF4444', '#FDE047', '#FFF7ED'],
    projectile: 'fireScale',
    collectible: 'ancientCoin',
    obstacle: 'fireScale'
  },
  air: {
    skyTop: '#1E3A5F',
    skyMid: '#4E7AA8',
    skyBot: '#FDE68A',
    tint: 'rgba(255, 240, 200, 0.12)',
    ground: '#334155',
    groundLine: '#FDE68A',
    particles: ['#FFFFFF', '#E0F2FE', '#FDE68A', '#BAE6FD'],
    projectile: 'airFeather',
    collectible: 'airFeather',
    obstacle: 'iceCrystal'
  }
};

function pickBgKey(element, epNum) {
  if (element === 'water') {
    if (epNum === 1 || epNum === 2 || epNum === 18 || epNum === 19 || epNum === 20) return 'bgCoast';
    return 'bgMountain';
  }
  if (element === 'earth') {
    return epNum === 5 || epNum === 7 ? 'bgMountain' : 'bgEarth';
  }
  if (element === 'fire') {
    return epNum === 13 || epNum === 15 ? 'bgSpirit' : 'bgMountain';
  }
  return 'bgAir';
}

function pickEnemyKey(element, epNum) {
  if (epNum === 4 || epNum === 20) return 'enemyDragon';
  if (epNum === 5 || epNum === 6 || epNum === 11) return 'enemyEarth';
  if (epNum === 7 || epNum === 13) return 'enemyShadow';
  if (epNum === 2 || epNum === 9 || epNum === 12) return 'enemyRonin';
  if (epNum === 15 || epNum === 19) return 'enemySoldier';
  if (epNum === 17 || epNum === 18) return 'enemyWind';
  if (element === 'fire') return 'enemyFire';
  if (element === 'earth') return 'enemyEarth';
  if (element === 'air') return 'enemyWind';
  return 'enemyRonin';
}

class SpriteBank {
  constructor() {
    this.images = {};
    this.loaded = false;
  }

  preload() {
    if (this.loaded) return;
    this.loaded = true;
    Object.entries(ASSET_MANIFEST).forEach(([key, src]) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      this.images[key] = img;
    });
  }

  get(key) {
    const img = this.images[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }
}

const spriteBank = new SpriteBank();

export class AvatarCanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    spriteBank.preload();

    this.particles = [];
    this.ambient = [];
    this.projectiles = [];
    this.floatingTexts = [];
    this.tick = 0;
    this.rafId = null;

    // 动效状态
    this.shakeTime = 0;
    this.shakeAmp = 0;
    this.heroLunge = 0;
    this.enemyHitFlash = 0;
    this.enemyKnockback = 0;
    this.displayEnemyHp = 1;
    this.heroEmote = null; // { key, ttl }
    this.enemyEmote = null; // { key, ttl }
    this.runnerSmoothY = null;

    this.sceneState = {
      element: 'water',
      episodeNum: 1,
      stageLabel: '',
      avatarState: false,
      enemyName: '',
      enemyHpRatio: 1,
      fullMoon: false,
      combo: 0,
      runner: null,
      puzzle: null, // { stepIdx, totalSteps, title }
      breath: null  // { progress, holding }
    };

    this.initAmbient();
  }

  initAmbient() {
    this.ambient = [];
    for (let i = 0; i < 28; i++) {
      this.ambient.push({
        x: Math.random() * 760,
        y: Math.random() * 428,
        r: 1.5 + Math.random() * 3,
        vx: -0.4 - Math.random() * 0.9,
        vy: 0.25 + Math.random() * 0.7,
        alpha: 0.25 + Math.random() * 0.5
      });
    }
  }

  setSceneState(patch) {
    Object.assign(this.sceneState, patch);
    if (patch.runner === null) {
      this.runnerSmoothY = null;
    }
    if (typeof patch.enemyHpRatio === 'number' && patch.enemyHpRatio === 1) {
      this.displayEnemyHp = 1;
    }
  }

  triggerShake(amp = 7, frames = 14) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTime = Math.max(this.shakeTime, frames);
  }

  showEmote(who, emoteKey, ttl = 55) {
    if (who === 'hero') this.heroEmote = { key: emoteKey, ttl };
    else this.enemyEmote = { key: emoteKey, ttl };
  }

  addFloatingText(x, y, text, color = '#FEF08A', size = 20) {
    this.floatingTexts.push({ x, y, text, color, size, vy: -1.4, life: 1 });
  }

  /**
   * 发射一颗带像素图标与尾迹的元素法术弹道（用于寻宝答对、御术对决命中）
   */
  launchProjectile({ fromX = 210, fromY = 250, toX = 560, toY = 245, element = this.sceneState.element, text = '', onImpact = null } = {}) {
    this.heroLunge = 1;
    const theme = ELEMENT_THEME[element] || ELEMENT_THEME.water;
    this.projectiles.push({
      x: fromX,
      y: fromY,
      startX: fromX,
      startY: fromY,
      toX,
      toY,
      t: 0,
      speed: 0.065,
      element,
      spriteKey: theme.projectile,
      text,
      onImpact
    });
  }

  emitBurst(x, y, element = 'water', count = 20) {
    const theme = ELEMENT_THEME[element] || ELEMENT_THEME.water;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = 1.8 + Math.random() * 4.8;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.0,
        r: 3.5 + Math.random() * 5.5,
        life: 1,
        decay: 0.022 + Math.random() * 0.018,
        color: theme.particles[i % theme.particles.length]
      });
    }
  }

  start() {
    if (this.rafId) return;
    const loop = () => {
      this.tick += 1;
      this.update();
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  update() {
    if (this.shakeTime > 0) this.shakeTime -= 1;
    if (this.heroLunge > 0) this.heroLunge = Math.max(0, this.heroLunge - 0.07);
    if (this.enemyHitFlash > 0) this.enemyHitFlash = Math.max(0, this.enemyHitFlash - 0.08);
    if (this.enemyKnockback > 0) this.enemyKnockback = Math.max(0, this.enemyKnockback - 0.09);

    // 平滑血条衰减
    const targetHp = Math.max(0, Math.min(1, this.sceneState.enemyHpRatio ?? 1));
    this.displayEnemyHp += (targetHp - this.displayEnemyHp) * 0.14;

    if (this.heroEmote) {
      this.heroEmote.ttl -= 1;
      if (this.heroEmote.ttl <= 0) this.heroEmote = null;
    }
    if (this.enemyEmote) {
      this.enemyEmote.ttl -= 1;
      if (this.enemyEmote.ttl <= 0) this.enemyEmote = null;
    }

    // 更新元素弹道
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.t += p.speed;
      const ease = 1 - Math.pow(1 - Math.min(1, p.t), 2);
      p.x = p.startX + (p.toX - p.startX) * ease;
      const arc = Math.sin(Math.min(1, p.t) * Math.PI) * -42;
      p.y = p.startY + (p.toY - p.startY) * ease + arc;

      // 弹道尾迹粒子
      const theme = ELEMENT_THEME[p.element] || ELEMENT_THEME.water;
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 8,
        y: p.y + (Math.random() - 0.5) * 8,
        vx: -0.8 + (Math.random() - 0.5),
        vy: (Math.random() - 0.5),
        r: 3 + Math.random() * 3,
        life: 0.75,
        decay: 0.05,
        color: theme.particles[this.tick % theme.particles.length]
      });

      if (p.t >= 1) {
        this.projectiles.splice(i, 1);
        this.enemyHitFlash = 1;
        this.enemyKnockback = 1;
        this.triggerShake(7, 12);
        this.emitBurst(p.toX, p.toY, p.element, 26);
        if (p.text) this.addFloatingText(p.toX, p.toY - 54, p.text, '#FEF08A', 22);
        if (p.onImpact) p.onImpact();
      }
    }

    // 更新粒子
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.05;
      p.life -= p.decay;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // 更新飘字
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.y += f.vy;
      f.life -= 0.022;
      if (f.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // 更新环境微粒（雪花/火星/萤火/云絮）
    const isFire = this.sceneState.element === 'fire';
    const isRunner = Boolean(this.sceneState.runner);
    for (const a of this.ambient) {
      a.x += isRunner ? a.vx * 4.5 : a.vx;
      a.y += isFire ? -Math.abs(a.vy) * 1.1 : a.vy;
      if (a.x < -10) a.x = 770;
      if (a.y > 438) a.y = -10;
      if (a.y < -10) a.y = 438;
    }
  }

  drawSpriteCrisp(img, dx, dy, dw, dh, { flipX = false, alpha = 1, rotate = 0, flashWhite = false } = {}) {
    const { ctx } = this;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = alpha;
    ctx.translate(dx + dw / 2, dy + dh / 2);
    if (rotate) ctx.rotate(rotate);
    if (flipX) ctx.scale(-1, 1);
    if (flashWhite) {
      ctx.filter = 'brightness(2.4) saturate(0.2)';
    }
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  }

  drawBackdrop(w, h) {
    const { ctx } = this;
    const el = this.sceneState.element || 'water';
    const theme = ELEMENT_THEME[el] || ELEMENT_THEME.water;
    const bgKey = pickBgKey(el, this.sceneState.episodeNum || 1);
    const bgImg = spriteBank.get(bgKey);

    if (bgImg) {
      // 保持像素锐度，cover 铺满画布并带轻微呼吸/视差偏移
      const imgAspect = bgImg.naturalWidth / bgImg.naturalHeight;
      const canvasAspect = w / h;
      let sx = 0;
      let sy = 0;
      let sw = bgImg.naturalWidth;
      let sh = bgImg.naturalHeight;
      if (imgAspect < canvasAspect) {
        sh = bgImg.naturalWidth / canvasAspect;
        sy = (bgImg.naturalHeight - sh) * (bgKey === 'bgAir' ? 0.42 : 0.56);
      } else {
        sw = bgImg.naturalHeight * canvasAspect;
        sx = (bgImg.naturalWidth - sw) * 0.5;
      }

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (this.sceneState.runner) {
        const scroll = (this.tick * 2.5) % w;
        ctx.drawImage(bgImg, sx, sy, sw, sh, -scroll, 0, w, h);
        ctx.drawImage(bgImg, sx, sy, sw, sh, w - scroll, 0, w, h);
      } else {
        const sway = Math.sin(this.tick * 0.012) * 5;
        ctx.drawImage(bgImg, sx, sy, sw, sh, sway - 6, 0, w + 12, h);
      }
      ctx.restore();

      // 元素氛围色调与底部战台压暗（保证角色与前景 UI 高可读性）
      ctx.fillStyle = theme.tint;
      ctx.fillRect(0, 0, w, h);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, theme.skyTop);
      g.addColorStop(0.65, theme.skyMid);
      g.addColorStop(1, theme.skyBot);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // 底部柔和暗角，让地面战台稳重扎实
    const vig = ctx.createLinearGradient(0, h * 0.55, 0, h);
    vig.addColorStop(0, 'rgba(10, 18, 30, 0)');
    vig.addColorStop(1, 'rgba(10, 18, 30, 0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, h * 0.55, w, h * 0.45);

    // 满月 / 日出天象（E19/E20 及水之章）
    if (this.sceneState.fullMoon || el === 'water') {
      ctx.save();
      const mx = w * 0.85;
      const my = h * 0.2;
      const mr = this.sceneState.fullMoon ? 34 : 22;
      const glow = ctx.createRadialGradient(mx, my, 4, mx, my, mr * 2.3);
      glow.addColorStop(0, this.sceneState.fullMoon ? 'rgba(224,242,254,0.9)' : 'rgba(254,249,195,0.55)');
      glow.addColorStop(1, 'rgba(224,242,254,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(mx, my, mr * 2.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = this.sceneState.fullMoon ? '#F8FAFC' : 'rgba(255,251,235,0.85)';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 飘落环境微粒
    for (const a of this.ambient) {
      ctx.fillStyle = el === 'fire' ? `rgba(253, 186, 116, ${a.alpha})` : `rgba(255, 255, 255, ${a.alpha})`;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 非酷跑模式绘制地面光带
    if (!this.sceneState.runner) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.fillRect(0, h * 0.82, w, h * 0.18);
      ctx.fillStyle = theme.groundLine;
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, h * 0.82, w, 3);
      ctx.globalAlpha = 1;
    }
  }

  drawShadow(x, y, rx = 38, ry = 10) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawEmoteBubble(x, y, emoteObj) {
    if (!emoteObj) return;
    const img = spriteBank.get(emoteObj.key);
    if (!img) return;
    const bob = Math.sin(this.tick * 0.2) * 3;
    const alpha = Math.min(1, emoteObj.ttl / 12);
    this.drawSpriteCrisp(img, x - 20, y - 20 + bob, 40, 40, { alpha });
  }

  drawHeroSquad(w, h) {
    const { ctx } = this;
    const bob = Math.sin(this.tick * 0.08) * 3.5;
    const lungeX = Math.sin(this.heroLunge * Math.PI) * 38;
    const aangX = w * 0.25 + lungeX;
    const groundY = h * 0.84;

    // 神通状态：旋转太极图腾光环
    if (this.sceneState.avatarState) {
      const taichi = spriteBank.get('taichiOrb');
      ctx.save();
      const grad = ctx.createRadialGradient(aangX, groundY - 72, 10, aangX, groundY - 72, 92);
      grad.addColorStop(0, 'rgba(224, 242, 254, 0.85)');
      grad.addColorStop(0.6, 'rgba(56, 189, 248, 0.35)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(aangX, groundY - 72, 92, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (taichi) {
        this.drawSpriteCrisp(taichi, aangX - 58, groundY - 130, 116, 116, {
          alpha: 0.55,
          rotate: this.tick * 0.05
        });
      }
    }

    // 伙伴卡塔拉/素琪（后排站位）
    const partnerKey = this.sceneState.episodeNum === 4 ? 'heroSuki' : 'heroKatara';
    const partnerImg = spriteBank.get(partnerKey);
    const px = w * 0.12;
    this.drawShadow(px, groundY, 32, 9);
    if (partnerImg) {
      const pBob = Math.sin(this.tick * 0.08 + 1.2) * 3;
      this.drawSpriteCrisp(partnerImg, px - 58, groundY - 118 + pBob, 116, 116);
    }

    // 主角安昂（前排主力）
    const aangImg = spriteBank.get('heroAang');
    this.drawShadow(aangX, groundY + 4, 42, 11);
    if (aangImg) {
      this.drawSpriteCrisp(aangImg, aangX - 70, groundY - 138 + bob, 140, 140, {
        flashWhite: this.sceneState.avatarState && this.tick % 10 < 3
      });
    }

    // 英雄脚下名牌
    this.drawNameplate(aangX, groundY + 18, '神通小队 · 安昂', '#0284C7');
    this.drawEmoteBubble(aangX + 18, groundY - 148, this.heroEmote);
  }

  drawEnemyUnit(w, h) {
    if (!this.sceneState.enemyName) return;
    const el = this.sceneState.element || 'water';
    const enemyKey = pickEnemyKey(el, this.sceneState.episodeNum || 1);
    const enemyImg = spriteBank.get(enemyKey);

    const bob = Math.cos(this.tick * 0.075) * 4;
    const kb = Math.sin(this.enemyKnockback * Math.PI) * 24;
    const ex = w * 0.76 + kb;
    const groundY = h * 0.84;

    this.drawShadow(ex, groundY + 4, 48, 12);
    if (enemyImg) {
      this.drawSpriteCrisp(enemyImg, ex - 78, groundY - 156 + bob, 156, 156, {
        flipX: true,
        flashWhite: this.enemyHitFlash > 0.25
      });
    }

    // Boss 血条与名字
    const { ctx } = this;
    const bw = 140;
    const bx = ex - bw / 2;
    const by = groundY - 178;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(bx - 4, by - 4, bw + 8, 20, 8);
    ctx.fill();

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 12, 5);
    ctx.fill();

    const hpW = Math.max(0, bw * this.displayEnemyHp);
    const hpGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
    hpGrad.addColorStop(0, '#EF4444');
    hpGrad.addColorStop(1, '#F59E0B');
    ctx.fillStyle = hpGrad;
    ctx.beginPath();
    ctx.roundRect(bx, by, hpW, 12, 5);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.sceneState.enemyName, ex, by - 9);
    ctx.restore();

    this.drawEmoteBubble(ex - 20, by - 36, this.enemyEmote);
  }

  drawNameplate(x, y, text, color) {
    const { ctx } = this;
    ctx.save();
    ctx.font = 'bold 12px -apple-system, sans-serif';
    const tw = ctx.measureText(text).width + 18;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, y - 10, tw, 22, 11);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
    ctx.restore();
  }

  renderRunner(w, h, runner) {
    const { ctx } = this;
    const laneY = [h * 0.32, h * 0.56, h * 0.80];
    const el = this.sceneState.element || 'water';
    const theme = ELEMENT_THEME[el] || ELEMENT_THEME.water;

    // 酷跑半透明冰道/土道赛道带
    laneY.forEach((ly, i) => {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(15, 23, 42, 0.24)' : 'rgba(15, 23, 42, 0.34)';
      ctx.fillRect(0, ly - 38, w, 76);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 2;
      ctx.setLineDash([18, 16]);
      ctx.lineDashOffset = (this.tick * 7) % 34;
      ctx.beginPath();
      ctx.moveTo(0, ly + 38);
      ctx.lineTo(w, ly + 38);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // 道具与障碍（使用真实像素素材！）
    const collectImg = spriteBank.get(runner.collectSprite || theme.collectible);
    const obstacleImg = spriteBank.get(runner.obstacleSprite || theme.obstacle);
    const cabbageImg = spriteBank.get('inkLotus');

    for (const item of runner.items) {
      const iy = laneY[item.lane];
      const bob = Math.sin(this.tick * 0.14 + item.x * 0.03) * 4;
      this.drawShadow(item.x, iy + 22, 20, 6);

      if (item.kind === 'word_gate') {
        // 像素发光词门卡片（高对比度，iPad 一眼可读）
        ctx.save();
        ctx.font = '900 17px -apple-system, sans-serif';
        const label = item.label || '';
        const textW = ctx.measureText(label).width;
        const boxW = Math.max(106, textW + 46);
        const boxH = 48;
        const bx = item.x - boxW / 2;
        const by = iy - boxH / 2 + bob * 0.5;

        const isStar = item.tier === 'star_skill';
        ctx.fillStyle = isStar ? 'rgba(29, 78, 216, 0.92)' : 'rgba(194, 65, 12, 0.92)';
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 14);
        ctx.fill();

        ctx.strokeStyle = isStar ? '#93C5FD' : '#FDBA74';
        ctx.lineWidth = 3;
        ctx.stroke();

        if (collectImg) {
          this.drawSpriteCrisp(collectImg, bx + 6, by + 8, 32, 32);
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx + 40, by + boxH / 2 + 1);
        ctx.restore();
      } else if (item.kind === 'obstacle') {
        if (item.cabbage) {
          ctx.save();
          ctx.fillStyle = 'rgba(22, 163, 74, 0.85)';
          ctx.beginPath();
          ctx.arc(item.x, iy, 24, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          if (cabbageImg) this.drawSpriteCrisp(cabbageImg, item.x - 22, iy - 22, 44, 44);
          else {
            ctx.font = '24px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🥬', item.x, iy);
          }
        } else if (obstacleImg) {
          this.drawSpriteCrisp(obstacleImg, item.x - 26, iy - 26, 52, 52);
        }
      } else {
        // 发光能量光晕
        ctx.save();
        const glow = ctx.createRadialGradient(item.x, iy + bob, 4, item.x, iy + bob, 28);
        glow.addColorStop(0, 'rgba(254, 240, 138, 0.75)');
        glow.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(item.x, iy + bob, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (collectImg) {
          this.drawSpriteCrisp(collectImg, item.x - 24, iy - 24 + bob, 48, 48);
        }
      }
    }

    // 玩家平滑变道滑行
    const targetY = laneY[runner.playerLane];
    if (this.runnerSmoothY === null) this.runnerSmoothY = targetY;
    this.runnerSmoothY += (targetY - this.runnerSmoothY) * 0.28;
    const tilt = (targetY - this.runnerSmoothY) * 0.004;

    const px = w * 0.16;
    this.drawShadow(px, this.runnerSmoothY + 28, 34, 9);

    // 速度尾流线
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
    ctx.lineWidth = 3;
    for (let s = 0; s < 3; s++) {
      const sy = this.runnerSmoothY - 12 + s * 14;
      const len = 24 + ((this.tick * 5 + s * 13) % 28);
      ctx.beginPath();
      ctx.moveTo(px - 38, sy);
      ctx.lineTo(px - 38 - len, sy);
      ctx.stroke();
    }
    ctx.restore();

    const heroImg = spriteBank.get('heroAang');
    if (heroImg) {
      this.drawSpriteCrisp(heroImg, px - 48, this.runnerSmoothY - 54, 96, 96, { rotate: tilt });
    }
    this.drawEmoteBubble(px + 20, this.runnerSmoothY - 62, this.heroEmote);

    // 顶部赛道听音提示条
    ctx.save();
    const cue = runner.targetCue || `⚡ 冲刺收集：${runner.score} / ${runner.goal}`;
    ctx.font = 'bold 14px -apple-system, sans-serif';
    const cueW = Math.min(w - 170, Math.max(240, ctx.measureText(cue).width + 28));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(14, 12, cueW, 32, 16);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.textBaseline = 'middle';
    ctx.fillText(cue, 26, 28);

    // 右上角吃词进度
    ctx.fillStyle = 'rgba(2, 132, 199, 0.88)';
    ctx.beginPath();
    ctx.roundRect(w - 134, 12, 120, 32, 16);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(`🎯 ${runner.score} / ${runner.goal} 词`, w - 74, 28);
    ctx.restore();
  }

  renderPuzzleOverlay(w, h, puzzle) {
    const { ctx } = this;
    const total = puzzle.totalSteps || 3;
    const done = puzzle.stepIdx || 0;
    const cx = w * 0.56;
    const cy = h * 0.44;
    const spacing = 96;
    const startX = cx - ((total - 1) * spacing) / 2;

    const orbImg = spriteBank.get('taichiOrb');
    const burstImg = spriteBank.get('inkBurst');

    // 连线能量光束
    for (let i = 0; i < total - 1; i++) {
      const x1 = startX + i * spacing;
      const x2 = startX + (i + 1) * spacing;
      ctx.save();
      ctx.strokeStyle = i < done ? '#38BDF8' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = i < done ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(x1, cy);
      ctx.lineTo(x2, cy);
      ctx.stroke();
      ctx.restore();
    }

    // 机关节点法阵
    for (let i = 0; i < total; i++) {
      const nx = startX + i * spacing;
      const isLit = i < done;
      const isCurrent = i === done;
      const pulse = isCurrent ? 1 + Math.sin(this.tick * 0.12) * 0.08 : 1;

      ctx.save();
      ctx.fillStyle = isLit ? 'rgba(56, 189, 248, 0.35)' : isCurrent ? 'rgba(250, 204, 21, 0.35)' : 'rgba(15, 23, 42, 0.55)';
      ctx.beginPath();
      ctx.arc(nx, cy, 32 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isLit ? '#7FD8F8' : isCurrent ? '#FDE047' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      if (isLit && burstImg) {
        this.drawSpriteCrisp(burstImg, nx - 26, cy - 26, 52, 52, { rotate: this.tick * 0.04 });
      } else if (orbImg) {
        this.drawSpriteCrisp(orbImg, nx - 22, cy - 22, 44, 44, {
          alpha: isCurrent ? 1 : 0.45,
          rotate: isCurrent ? this.tick * 0.03 : 0
        });
      }

      const label = puzzle.nodeLabels?.[i];
      if (label) {
        this.drawNameplate(nx, cy + 46, label, isLit ? '#10B981' : isCurrent ? '#F59E0B' : '#64748B');
      }
    }
  }

  renderBreathOverlay(w, h, breath) {
    const { ctx } = this;
    const cx = w * 0.58;
    const cy = h * 0.46;
    const pct = (breath.progress || 0) / 100;
    const meter = (breath.meter || 0) / 100;
    const inSweet = Boolean(breath.inSweetSpot);
    const baseR = 44 + meter * 46 + (breath.holding ? Math.sin(this.tick * 0.18) * 5 : Math.sin(this.tick * 0.05) * 3);

    ctx.save();
    // 翠绿甜区目标虚线圈（65%~95%）
    ctx.strokeStyle = inSweet ? 'rgba(52, 211, 153, 0.95)' : 'rgba(52, 211, 153, 0.45)';
    ctx.lineWidth = inSweet ? 5 : 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, 44 + 0.78 * 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 同心呼吸能量波纹
    for (let r = 0; r < 3; r++) {
      const rad = baseR + r * 16;
      ctx.strokeStyle = inSweet
        ? `rgba(110, 231, 183, ${0.85 - r * 0.22})`
        : breath.holding
        ? `rgba(125, 211, 252, ${0.65 - r * 0.18})`
        : `rgba(255, 255, 255, ${0.32 - r * 0.08})`;
      ctx.lineWidth = inSweet ? 4 : 3;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 总进度圆弧
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
    ctx.stroke();
    ctx.restore();

    if (inSweet) {
      this.drawNameplate(cx, cy + 114, '✨ 翠绿甜区 · 松手听词！', '#10B981');
    } else if (breath.phase === 'harmonize') {
      this.drawNameplate(cx, cy + 114, '🪷 呼气共鸣 · 点选听到的词', '#38BDF8');
    }

    const taichi = spriteBank.get('taichiOrb');
    const lotus = spriteBank.get('inkLotus');
    if (taichi) {
      this.drawSpriteCrisp(taichi, cx - 42, cy - 42, 84, 84, {
        rotate: this.tick * (breath.holding ? 0.06 : 0.015),
        alpha: 0.92
      });
    }
    if (lotus && pct > 0.3) {
      this.drawSpriteCrisp(lotus, cx - 22, cy - 22, 44, 44, { alpha: Math.min(1, pct) });
    }
  }

  renderProjectiles() {
    for (const p of this.projectiles) {
      const img = spriteBank.get(p.spriteKey);
      if (img) {
        this.drawSpriteCrisp(img, p.x - 24, p.y - 24, 48, 48, { rotate: this.tick * 0.18 });
      }
    }
  }

  renderTopHud(w) {
    const { ctx } = this;
    if (this.sceneState.runner) return;
    if (!this.sceneState.stageLabel && !this.sceneState.combo) return;

    ctx.save();
    if (this.sceneState.stageLabel) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.66)';
      ctx.beginPath();
      ctx.roundRect(14, 12, 260, 30, 15);
      ctx.fill();
      ctx.fillStyle = '#E0F2FE';
      ctx.font = 'bold 13px -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.sceneState.stageLabel, 26, 27);
    }
    if (this.sceneState.combo >= 2) {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.9)';
      ctx.beginPath();
      ctx.roundRect(w - 134, 12, 120, 30, 15);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 14px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`🔥 ${this.sceneState.combo} 连击！`, w - 74, 27);
    }
    ctx.restore();
  }

  render() {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    if (this.shakeTime > 0) {
      const sx = (Math.random() - 0.5) * this.shakeAmp * 2;
      const sy = (Math.random() - 0.5) * this.shakeAmp * 2;
      ctx.translate(sx, sy);
    }

    this.drawBackdrop(w, h);

    if (this.sceneState.runner) {
      this.renderRunner(w, h, this.sceneState.runner);
    } else {
      this.drawHeroSquad(w, h);
      this.drawEnemyUnit(w, h);
      if (this.sceneState.puzzle) this.renderPuzzleOverlay(w, h, this.sceneState.puzzle);
      if (this.sceneState.breath) this.renderBreathOverlay(w, h, this.sceneState.breath);
    }

    this.renderProjectiles();

    // 渲染粒子
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 渲染飘字
    for (const f of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.font = `900 ${f.size}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    this.renderTopHud(w);
    ctx.restore();
  }
}
