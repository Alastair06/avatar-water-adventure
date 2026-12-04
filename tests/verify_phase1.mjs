import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '/Users/l/.npm-global/lib/node_modules/playwright/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp'
};

function startServer(port = 8899) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function run() {
  const server = await startServer(8899);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  const page = await context.newPage();

  const errors = [];
  page.on('pageerror', (err) => errors.push(`PAGEERROR: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`CONSOLE_ERROR: ${msg.text()}`);
  });

  try {
    await page.goto('http://127.0.0.1:8899/', { waitUntil: 'networkidle' });
    await page.waitForSelector('#btn-start-day');

    // 1. 验证 iPad 横屏无溢出
    const overflowLand = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (overflowLand) throw new Error('Horizontal overflow in 1024x768');

    // 2. 启动第 01 集白昼任务卡（寻宝 -> 酷跑 -> 配音）
    await page.click('#btn-start-day');
    await page.waitForSelector('#hunt-diff-select');

    // 切换大师档测试智能盲打 watchout -> Watch out!
    await page.selectOption('#hunt-diff-select', 'master');
    await page.waitForSelector('#master-spell-input');
    await page.fill('#master-spell-input', 'watchout');
    await page.click('#btn-master-submit');
    await page.waitForTimeout(550);

    // 切换探索档完成剩余 7 词，其中故意错选一次验证零扣血不卡死
    await page.selectOption('#hunt-diff-select', 'explore');
    for (let step = 1; step < 8; step++) {
      const targetWord = await page.evaluate(() => window.avatarApp.activeEngine.currentWord().word);
      if (step === 1) {
        const wrongBtn = page.locator(`.word-choice-btn:not([data-word="${targetWord}"])`).first();
        await wrongBtn.click();
        const hintTxt = await page.locator('#hunt-hint-msg').textContent();
        if (!hintTxt.includes('没关系')) throw new Error('Expected gentle miss hint');
      }
      await page.click(`.word-choice-btn[data-word="${targetWord}"]`);
      await page.waitForTimeout(480);
    }

    // 进入第 2 阶段：企鹅滑雪酷跑，点击跳过进入配音
    await page.waitForSelector('#btn-runner-skip');
    await page.click('#btn-runner-skip');

    // 进入第 3 阶段：原声配音秀 2 句
    for (let v = 0; v < 2; v++) {
      await page.waitForSelector('#btn-voice-pass');
      await page.click('#btn-voice-pass');
      await page.waitForTimeout(1050);
    }

    // 确认通关卡片并进入睡前故事书
    await page.waitForSelector('#btn-go-night');
    await page.click('#btn-go-night');
    await page.waitForSelector('.scene-title-zh');

    // 3. 测试睡前阅读器：翻到第3幕，点读蓝色词 alive，切换暖炭主题与英文优先
    await page.click('#btn-next-scene');
    await page.click('#btn-next-scene');
    await page.waitForSelector('.hl-word[data-wid="ep01_04"]');
    await page.click('.hl-word[data-wid="ep01_04"]');
    await page.waitForSelector('#word-popover:not(.hidden)');
    const popText = await page.locator('#word-popover').textContent();
    if (!popText.includes('alive')) throw new Error('Popover missing alive');

    await page.click('#btn-toggle-theme');
    const themeAttr = await page.locator('#view-reader').getAttribute('data-reader-theme');
    if (themeAttr !== 'dark_charcoal') throw new Error('Dark charcoal theme toggle failed');

    await page.selectOption('#sel-reader-mode', 'en_peek');
    await page.waitForSelector('.zh-peek-btn');

    // 翻到第6幕测试“读后聊一聊”和5星涂色
    await page.click('#btn-next-scene');
    await page.click('#btn-next-scene');
    await page.click('#btn-next-scene');
    await page.waitForSelector('.chat-box-card');
    await page.click('.star-btn[data-star="5"]');
    await page.click('#btn-finish-book');

    // 4. 测试大地图 8词预览胶囊 & 待温故按钮
    await page.waitForSelector('.map-preview-word');
    const previewCount = await page.locator('.map-preview-word').count();
    if (previewCount !== 8) throw new Error(`Expected 8 preview words on map, got ${previewCount}`);

    // 测试艾洛茶馆与荣誉殿堂（证书投票 + 20集打卡墙 + 156词图鉴）
    await page.click('#btn-map-due');
    await page.waitForSelector('#btn-tea-exit');
    await page.click('#btn-tea-exit');

    await page.click('#btn-nav-honor');
    await page.waitForSelector('#btn-print-cert');
    const honorText = await page.locator('#view-honor').textContent();
    if (!honorText.includes('1/20') || !honorText.includes('6/120')) {
      throw new Error(`Honor stats mismatch: ${honorText}`);
    }
    await page.locator('.poll-opt-btn').first().click();
    await page.click('#btn-tab-wall');
    const wallCount = await page.locator('.wall-ep-btn').count();
    if (wallCount !== 20) throw new Error(`Expected 20 episodes in wall, got ${wallCount}`);
    await page.click('#btn-tab-lex');
    const lexCount = await page.locator('.lex-speak-btn').count();
    if (lexCount !== 156) throw new Error(`Expected 156 unique lemmas in lexicon tab, got ${lexCount}`);
    await page.click('#btn-honor-back');

    // 5. 测试竖屏 768x1024 响应式无溢出
    await page.setViewportSize({ width: 768, height: 1024 });
    const overflowPort = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (overflowPort) throw new Error('Horizontal overflow in 768x1024');

    if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`);
    console.log('✅ ALL PHASE 1 E2E CHECKS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error('❌ E2E FAILED:', err);
  process.exit(1);
});
