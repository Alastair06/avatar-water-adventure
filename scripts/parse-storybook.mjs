#!/usr/bin/env node
/**
 * 自动化解析《降世神通 · 水之书》全 20 集双语故事书 (.docx)
 * 零第三方依赖，直接解析 word/document.xml，保留原书蓝(E3F2FD)/橙(FEF5E7)/暗红(922B21)全部语义标记。
 * 输出：
 *   - data/lexicon-160.json
 *   - data/voice-lines-40.json
 *   - data/episodes/ep01.json .. ep20.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DOCX_PATH = path.join(ROOT, 'content/source/Avatar_Book1_Complete_Bilingual_Storybook_E01-E20.docx');
const DATA_DIR = path.join(ROOT, 'data');
const EP_DIR = path.join(DATA_DIR, 'episodes');

// ---------------------------------------------------------------------------
// 1. 轻量级零依赖 XML Parser（专为 WordprocessingML 设计）
// ---------------------------------------------------------------------------
function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseXml(xml) {
  const root = { tag: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const tokenRe = /<(\/?)([A-Za-z0-9:_-]+)([^>]*?)(\/?)>|([^<]+)/g;
  let match;
  while ((match = tokenRe.exec(xml)) !== null) {
    if (match[5] !== undefined) {
      stack[stack.length - 1].children.push({ tag: '#text', text: decodeXmlEntities(match[5]) });
      continue;
    }
    const isClose = match[1] === '/';
    const tag = match[2];
    const attrStr = match[3];
    const selfClose = match[4] === '/';
    if (tag.startsWith('?') || tag.startsWith('!')) continue;
    if (isClose) {
      if (stack.length > 1) stack.pop();
    } else {
      const attrs = {};
      const attrRe = /([A-Za-z0-9:_-]+)="([^"]*)"/g;
      let am;
      while ((am = attrRe.exec(attrStr)) !== null) {
        attrs[am[1]] = decodeXmlEntities(am[2]);
      }
      const node = { tag, attrs, children: [] };
      stack[stack.length - 1].children.push(node);
      if (!selfClose) stack.push(node);
    }
  }
  return root;
}

function findChild(node, tag) {
  return node?.children?.find((c) => c.tag === tag) || null;
}

function findChildren(node, tag) {
  return node?.children?.filter((c) => c.tag === tag) || [];
}

function collectNodes(node, tag, acc = []) {
  if (!node?.children) return acc;
  for (const ch of node.children) {
    if (ch.tag === tag) acc.push(ch);
    collectNodes(ch, tag, acc);
  }
  return acc;
}

function getText(node) {
  if (!node) return '';
  if (node.tag === '#text') return node.text;
  return (node.children || []).map(getText).join('');
}

function getParagraphRuns(pNode) {
  const runs = [];
  for (const r of collectNodes(pNode, 'w:r')) {
    const tNodes = collectNodes(r, 'w:t');
    const txt = tNodes.map(getText).join('');
    if (!txt) continue;
    const rPr = findChild(r, 'w:rPr');
    const shd = rPr ? findChild(rPr, 'w:shd') : null;
    const col = rPr ? findChild(rPr, 'w:color') : null;
    const bold = rPr ? Boolean(findChild(rPr, 'w:b')) : false;
    const fill = shd?.attrs['w:fill'] || null;
    const color = col?.attrs['w:val'] || null;
    runs.push({ text: txt, fill, color, bold });
  }
  return runs;
}

// ---------------------------------------------------------------------------
// 2. 拼读切分 & 20 集玩法元数据（忠实 docs/02 & docs/03）
// ---------------------------------------------------------------------------
const PHONICS_MAP = {
  'watch out!': ['watch', 'out'],
  'vanish': ['va', 'nish'],
  'lose hope': ['lose', 'hope'],
  'alive': ['a', 'live'],
  'chore': ['chore'],
  'capture': ['cap', 'ture'],
  'iceberg': ['ice', 'berg'],
  'waterbending': ['wa', 'ter', 'bend', 'ing'],
  'protect': ['pro', 'tect'],
  'surrender': ['sur', 'ren', 'der'],
  'promise': ['pro', 'mise'],
  'escape': ['es', 'cape'],
  'defeat': ['de', 'feat'],
  'honor': ['ho', 'nor'],
  'warship': ['war', 'ship'],
  'glider': ['gli', 'der'],
  'alone': ['a', 'lone'],
  'believe': ['be', 'lieve'],
  'calm down': ['calm', 'down'],
  'brave': ['brave'],
  'family': ['fa', 'mi', 'ly'],
  'avatar state': ['A', 'va', 'tar', 'State'],
  'lemur': ['le', 'mur'],
  'agni kai': ['Ag', 'ni', 'Kai'],
  'warrior': ['war', 'ri', 'or'],
  'proud': ['proud'],
  'show off': ['show', 'off'],
  'respect': ['re', 'spect'],
  'defend': ['de', 'fend'],
  'apologize': ['a', 'po', 'lo', 'gize'],
  'fan': ['fan'],
  'giant': ['gi', 'ant'],
  'delivery': ['de', 'li', 've', 'ry'],
  'challenge': ['chal', 'lenge'],
  'riddle': ['rid', 'dle'],
  'clever': ['cle', 'ver'],
  'genius': ['ge', 'nius'],
  'possibility': ['pos', 'si', 'bi', 'li', 'ty'],
  'crystal': ['crys', 'tal'],
  'cabbage': ['cab', 'bage'],
  'prisoner': ['pri', 'son', 'er'],
  'arrest': ['ar', 'rest'],
  'metal': ['me', 'tal'],
  'fight back': ['fight', 'back'],
  'give up': ['give', 'up'],
  'forbidden': ['for', 'bid', 'den'],
  'coal': ['coal'],
  'mine': ['mine'],
  'forest': ['fo', 'rest'],
  'bridge': ['bridge'],
  'monster': ['mon', 'ster'],
  'rescue': ['res', 'cue'],
  'grow back': ['grow', 'back'],
  'spirit': ['spi', 'rit'],
  'solstice': ['sol', 'stice'],
  'acorn': ['a', 'corn'],
  'sunset': ['sun', 'set'],
  'warn': ['warn'],
  'temple': ['tem', 'ple'],
  'arrive': ['ar', 'rive'],
  'master': ['mas', 'ter'],
  'comet': ['co', 'met'],
  'sage': ['sage'],
  'sanctuary': ['sanc', 'tu', 'a', 'ry'],
  'steal': ['steal'],
  'jealous': ['jea', 'lous'],
  'frustrated': ['frus', 'tra', 'ted'],
  'deal': ['deal'],
  'natural': ['na', 'tu', 'ral'],
  'scroll': ['scroll'],
  'pirate': ['pi', 'rate'],
  'whip': ['whip'],
  'freedom': ['free', 'dom'],
  'suspicious': ['sus', 'pi', 'cious'],
  'flood': ['flood'],
  'innocent': ['in', 'no', 'cent'],
  'instinct': ['in', 'stinct'],
  'trap': ['trap'],
  'village': ['vil', 'lage'],
  'dam': ['dam'],
  'guide': ['guide'],
  'neat': ['neat'],
  'sloppy': ['slop', 'py'],
  'forgive': ['for', 'give'],
  'past': ['past'],
  'canyon': ['can', 'yon'],
  'tribe': ['tribe'],
  'grudge': ['grudge'],
  'storm': ['storm'],
  'scar': ['scar'],
  'guilty': ['guil', 'ty'],
  'run away': ['run', 'a', 'way'],
  'safety': ['safe', 'ty'],
  'crew': ['crew'],
  'blame': ['blame'],
  'banish': ['ba', 'nish'],
  'fever': ['fe', 'ver'],
  'cure': ['cure'],
  'mask': ['mask'],
  'sneak': ['sneak'],
  'enemy': ['e', 'ne', 'my'],
  'friend': ['friend'],
  'archer': ['ar', 'cher'],
  'fortress': ['for', 'tress'],
  'predict': ['pre', 'dict'],
  'volcano': ['vol', 'ca', 'no'],
  'cloud': ['cloud'],
  'science': ['sci', 'ence'],
  'shape': ['shape'],
  'fortuneteller': ['for', 'tune', 'tel', 'ler'],
  'erupt': ['e', 'rupt'],
  'lava': ['la', 'va'],
  'hide': ['hide'],
  'trust': ['trust'],
  'track': ['track'],
  'scent': ['scent'],
  'left out': ['left', 'out'],
  'afraid': ['a', 'fraid'],
  'reunite': ['re', 'u', 'nite'],
  'paralyze': ['pa', 'ra', 'lyze'],
  'discipline': ['dis', 'ci', 'pline'],
  'breath': ['breath'],
  'impatient': ['im', 'pa', 'tient'],
  'burn': ['burn'],
  'heal': ['heal'],
  'destroy': ['des', 'troy'],
  'control': ['con', 'trol'],
  'deserter': ['de', 'ser', 'ter'],
  'invent': ['in', 'vent'],
  'weapon': ['wea', 'pon'],
  'balloon': ['bal', 'loon'],
  'rotten': ['rot', 'ten'],
  'adapt': ['a', 'dapt'],
  'glider': ['gli', 'der'],
  'refugee': ['re', 'fu', 'gee'],
  'tradition': ['tra', 'di', 'tion'],
  'stubborn': ['stub', 'born'],
  'unfair': ['un', 'fair'],
  'necklace': ['neck', 'lace'],
  'respect': ['re', 'spect'],
  'knock down': ['knock', 'down'],
  'princess': ['prin', 'cess'],
  'duel': ['du', 'el'],
  'full moon': ['full', 'moon'],
  'push and pull': ['push', 'and', 'pull'],
  'kidnap': ['kid', 'nap'],
  'meditate': ['me', 'di', 'tate'],
  'ocean': ['o', 'cean'],
  'siege': ['siege'],
  'fleet': ['fleet'],
  'oasis': ['o', 'a', 'sis'],
  'emotion': ['e', 'mo', 'tion'],
  'sacrifice': ['sa', 'cri', 'fice'],
  'balance': ['ba', 'lance'],
  'victory': ['vic', 'to', 'ry'],
  'tide': ['tide'],
  'mortal': ['mor', 'tal'],
  'merge': ['merge']
};

const EP_GAMEPLAY = {
  1:  { volume: 1, element: 'water', primaryEngine: 'runner', stageTitle: '企鹅滑雪与冰山破冰', enemyName: '冰崖浪潮与废舰陷阱', rewardPartner: 'aang,katara,sokka', rewardTitle: '冰山初醒者' },
  2:  { volume: 1, element: 'water', primaryEngine: 'duel',   stageTitle: '黑舰脱逃与海底觉醒', enemyName: '祖寇王子', rewardPartner: 'appa_fly', rewardTitle: '滑翔翼起飞' },
  3:  { volume: 1, element: 'water', primaryEngine: 'puzzle', stageTitle: '风管石门与烈火决斗', enemyName: '失控旋风 & 赵将军', rewardPartner: 'momo', rewardTitle: '莫莫入队' },
  4:  { volume: 1, element: 'water', primaryEngine: 'duel',   stageTitle: '京岛铁扇与巨鳗救火', enemyName: '祖寇犀牛骑兵', rewardPartner: 'suki', rewardTitle: '京岛友情徽章' },
  5:  { volume: 2, element: 'earth', primaryEngine: 'runner', stageTitle: '奥玛舒滑道与布米谜题', enemyName: '奥玛舒之王布米', rewardPartner: 'iroh_teahouse', rewardTitle: '艾洛茶馆开张' },
  6:  { volume: 2, element: 'earth', primaryEngine: 'duel',   stageTitle: '铁甲监狱煤炭大反攻', enemyName: '海上铁狱典狱长', rewardPartner: null, rewardTitle: '黑煤护盾' },
  7:  { volume: 2, element: 'earth', primaryEngine: 'breath', stageTitle: '灵界穿梭与橡果抚灵', enemyName: '暴走黑百灵', rewardPartner: null, rewardTitle: '灵龙飞行尾迹' },
  8:  { volume: 2, element: 'earth', primaryEngine: 'puzzle', stageTitle: '五火骗门与罗库显威', enemyName: '赵将军火船封锁线', rewardPartner: null, rewardTitle: '彗星预警印记' },
  9:  { volume: 2, element: 'earth', primaryEngine: 'duel',   stageTitle: '海盗混战与水鞭飞瀑', enemyName: '乌龙海盗 & 祖寇', rewardPartner: null, rewardTitle: '御水鞭觉醒' },
  10: { volume: 2, element: 'earth', primaryEngine: 'puzzle', stageTitle: '树屋侦察与水坝救民', enemyName: '杰特与自由斗士', rewardPartner: null, rewardTitle: '索卡直觉勋章' },
  11: { volume: 3, element: 'fire',  primaryEngine: 'runner', stageTitle: '骑巨虫冲出大峡谷', enemyName: '峡谷爬行虫群', rewardPartner: null, rewardTitle: '和平调解使' },
  12: { volume: 3, element: 'fire',  primaryEngine: 'breath', stageTitle: '暴风雨引雷与风眼护航', enemyName: '热带飓风与狂雷', rewardPartner: null, rewardTitle: '风雨同舟印记' },
  13: { volume: 3, element: 'fire',  primaryEngine: 'puzzle', stageTitle: '蓝面恶灵夜闯要塞', enemyName: '羽燕弓箭手军团', rewardPartner: null, rewardTitle: '蓝面双刀皮肤' },
  14: { volume: 3, element: 'fire',  primaryEngine: 'puzzle', stageTitle: '天空画云与寒风凝熔岩', enemyName: '马卡普火山喷发', rewardPartner: null, rewardTitle: '命运塑造者' },
  15: { volume: 3, element: 'fire',  primaryEngine: 'duel',   stageTitle: '修道院香水大混战', enemyName: '琼与穿山甲兽奈拉', rewardPartner: null, rewardTitle: '失而复得项链' },
  16: { volume: 3, element: 'fire',  primaryEngine: 'breath', stageTitle: '呼吸稳心与零攻制胜', enemyName: '暴躁赵上将四舰', rewardPartner: null, rewardTitle: '蓝光治愈术' },
  17: { volume: 4, element: 'air',   primaryEngine: 'runner', stageTitle: '热气球空投臭鸡蛋弹', enemyName: '爬崖铁甲坦克队', rewardPartner: null, rewardTitle: '热气球发明家' },
  18: { volume: 4, element: 'air',   primaryEngine: 'duel',   stageTitle: '卡塔拉冰场单挑宗师', enemyName: '帕库御水宗师', rewardPartner: null, rewardTitle: '冰轮破规印记' },
  19: { volume: 4, element: 'air',   primaryEngine: 'duel',   stageTitle: '满月灵泉守卫与日出危机', enemyName: '潜入灵泉的祖寇', rewardPartner: null, rewardTitle: '推与拉双鱼徽章' },
  20: { volume: 4, element: 'air',   primaryEngine: 'duel',   stageTitle: '盗脸灵扑克脸与海洋巨人', enemyName: '赵上将与百艘舰队', rewardPartner: null, rewardTitle: '平衡大宗师' }
};

// 全书 40 句原声台词精选（紧扣原书 922B21 暗红标注 + 缺位集补全）
const VOICE_LINES_SPEC = [
  { id: 'vl_01_01', ep: 1, scene: 3, speaker: 'Katara', matchEn: "He's alive! We have to help!", textZh: '他还活着！我们得帮他！', tip: '惊呼又焦急，重读 alive 冲上前帮忙的语气' },
  { id: 'vl_01_02', ep: 1, scene: 3, speaker: 'Aang',   matchEn: 'Will you go penguin sledding with me?', textZh: '你愿意陪我去骑企鹅滑雪吗？', tip: '刚醒来一脸憨笑、满眼期待、语调欢快上扬' },
  { id: 'vl_02_01', ep: 2, scene: 4, speaker: 'Katara', matchEn: 'Yip yip!', textZh: '驾！（Yip yip!）', tip: '抓紧缰绳冲着阿帕清脆响亮地呼喊' },
  { id: 'vl_02_02', ep: 2, scene: 6, speaker: 'Zuko',   matchEn: 'I will never give up!', textZh: '我绝不放弃！', tip: '站在雪堆埋住的甲板上咬牙切齿、不甘屈服' },
  { id: 'vl_03_01', ep: 3, scene: 5, speaker: 'Katara', matchEn: "You're not alone. We're your family now.", textZh: '你并不孤单，我们现在就是你的家人。', tip: '顶着狂风又无比温柔坚定，语速放缓充满关爱' },
  { id: 'vl_03_02', ep: 3, scene: 5, speaker: 'Aang',   matchEn: "Let's go, Momo!", textZh: '走吧，莫莫！', tip: '擦干眼泪露出微笑，充满朝气地呼唤新伙伴' },
  { id: 'vl_04_01', ep: 4, scene: 3, speaker: 'Sokka',  matchEn: "I was wrong. I'm sorry", textZh: '我错了，对不起。', tip: '放下大男子架子，鞠躬诚恳道歉的认真语气' },
  { id: 'vl_04_02', ep: 4, scene: 4, speaker: 'Sokka',  matchEn: "I'm a warrior, too!", textZh: '我也是一名勇士！', tip: '穿着绿战甲用铁扇挡住敌人后得意大喊' },
  { id: 'vl_05_01', ep: 5, scene: 2, speaker: 'Merchant', matchEn: 'My cabbages!', textZh: '我的卷心菜啊！', tip: '跪地抱头撕心裂肺惨叫，越夸张越搞笑' },
  { id: 'vl_05_02', ep: 5, scene: 5, speaker: 'Bumi',   matchEn: "You've got to open your brain to the possibilities, Aang!", textZh: '你得打开脑洞，看到更多可能性呀，安昂！', tip: '百岁老顽童边大笑边启发安昂的古怪口吻' },
  { id: 'vl_06_01', ep: 6, scene: 2, speaker: 'Soldier', matchEn: 'Earthbending is forbidden!', textZh: '御土术是被禁止的！', tip: '装出凶狠严厉的士兵口吻，重读 forbidden' },
  { id: 'vl_06_02', ep: 6, scene: 6, speaker: 'Katara', matchEn: 'Your fate is in your own hands!', textZh: '你的命运掌握在自己手里！', tip: '站在黑煤堆高处振臂高呼、热血鼓舞众人' },
  { id: 'vl_07_01', ep: 7, scene: 1, speaker: 'Katara', matchEn: 'When a forest burns down, it will grow back.', textZh: '当一片森林烧毁后，它还会重新长出来的。', tip: '捧着小橡果轻轻安慰，温柔又充满希望' },
  { id: 'vl_07_02', ep: 7, scene: 2, speaker: 'Elder',  matchEn: 'The Avatar is the bridge between our world and the Spirit World.', textZh: '神通是人界与灵界之间的桥梁。', tip: '老村长神秘又敬畏地压低声音叮嘱' },
  { id: 'vl_08_01', ep: 8, scene: 5, speaker: 'Roku',   matchEn: 'You must master all four elements before the comet arrives!', textZh: '你必须在彗星到达前掌握全部四种元素！', tip: '金色圣殿里沧桑浑厚的神通警示之声' },
  { id: 'vl_08_02', ep: 8, scene: 5, speaker: 'Aang',   matchEn: 'I am ready.', textZh: '我准备好了。', tip: '深吸一口气后挺直脊梁，平静却无比坚定' },
  { id: 'vl_09_01', ep: 9, scene: 1, speaker: 'Katara', matchEn: "You're a natural!", textZh: '你真是个有天赋的人！', tip: '嘴上惊叹赞美，心里带一点点羡慕和惊讶' },
  { id: 'vl_09_02', ep: 9, scene: 2, speaker: 'Pirate', matchEn: "That's not stealing, that's high-risk trading!", textZh: '那不叫偷，那叫高风险交易！', tip: '缺牙海盗狡黠眨眼、油腔滑调强词夺理' },
  { id: 'vl_10_01', ep: 10, scene: 2, speaker: 'Sokka', matchEn: "I'm going to follow my instincts,", textZh: '我得相信我的直觉，', tip: '警惕起疑时悄悄自言自语的侦探口吻' },
  { id: 'vl_10_02', ep: 10, scene: 4, speaker: 'Katara', matchEn: 'We have to warn the village!', textZh: '我们必须去警告村庄！', tip: '认清阴谋后又急又气，果断大声号召行动' },
  { id: 'vl_11_01', ep: 11, scene: 2, speaker: 'Guide', matchEn: 'No food in the canyon!', textZh: '大峡谷里绝对不准带食物！', tip: '竖起粗壮手指严肃宣布保命铁律' },
  { id: 'vl_11_02', ep: 11, scene: 6, speaker: 'Elder', matchEn: "Let's put the past behind us.", textZh: '让我们放下过去吧。', tip: '两位百年宿敌终于释怀大笑、主动握手' },
  { id: 'vl_12_01', ep: 12, scene: 2, speaker: 'Aang',  matchEn: 'I never wanted to be the Avatar!', textZh: '我从来没想当降世神通！', tip: '雨夜山洞里委屈内疚地喊出压抑百年的心声' },
  { id: 'vl_12_02', ep: 12, scene: 5, speaker: 'Katara', matchEn: 'Stop blaming yourself. The world needs you now.', textZh: '别再责怪自己了，世界现在需要你。', tip: '握紧安昂双手，用温暖而坚定的声音唤醒他' },
  { id: 'vl_13_01', ep: 13, scene: 1, speaker: 'Herbalist', matchEn: "Suck on these frogs, it'll cure you!", textZh: '含着这些冻青蛙，能治好你们！', tip: '古怪老奶奶傻笑着讲出搞笑治病偏方' },
  { id: 'vl_13_02', ep: 13, scene: 6, speaker: 'Aang',  matchEn: 'Do you think we could have been friends?', textZh: '你觉得，如果没有这场战争，我们本来能成为朋友吗？', tip: '日出林间轻声又真诚地发出一记灵魂提问' },
  { id: 'vl_14_01', ep: 14, scene: 2, speaker: 'Villager', matchEn: 'Can your science explain why it rains?', textZh: '你的科学能解释为什么会下雨吗？', tip: '淡定抬头瞅天，一本正经地把索卡问懵' },
  { id: 'vl_14_02', ep: 14, scene: 6, speaker: 'Aunt Wu',  matchEn: 'you can shape your own destiny.', textZh: '你可以自己塑造命运。', tip: '充满智慧的长者微笑，缓慢而意味深长' },
  { id: 'vl_15_01', ep: 15, scene: 6, speaker: 'Aang',  matchEn: "I was afraid you'd leave me.", textZh: '我害怕你们会离开我。', tip: '低下头声音微微发颤，坦白最怕孤单的心情' },
  { id: 'vl_15_02', ep: 15, scene: 6, speaker: 'Sokka', matchEn: 'I trust you.', textZh: '我信任你。', tip: '拍住安昂肩膀重重点头，沉稳可靠' },
  { id: 'vl_16_01', ep: 16, scene: 2, speaker: 'Jeong Jeong', matchEn: 'Without control, fire will destroy everything!', textZh: '如果不加控制，火会毁灭一切！', tip: '严厉的御火宗师肃穆警醒，重读 destroy' },
  { id: 'vl_16_02', ep: 16, scene: 4, speaker: 'Jeong Jeong', matchEn: 'You have healing abilities!', textZh: '你有治愈能力！', tip: '见证溪水发出圣洁蓝光时惊喜赞叹' },
  { id: 'vl_17_01', ep: 17, scene: 3, speaker: 'Aang',  matchEn: "Let's take to the skies!", textZh: '让我们冲上云霄！', tip: '抄起滑翔翼和提奥准备起飞时的爽朗欢呼' },
  { id: 'vl_17_02', ep: 17, scene: 6, speaker: 'Aang',  matchEn: "It's not the same, it's alive!", textZh: '虽然变了样，但这里重新充满生机！', tip: '仰望飞翔的孩子豁然开朗、由衷喜悦地笑' },
  { id: 'vl_18_01', ep: 18, scene: 2, speaker: 'Katara', matchEn: "I don't care if you're a master, that's unfair!", textZh: '不管你是不是大师，这都太不公平了！', tip: '毫不退缩大声反抗偏见，字字铿锵' },
  { id: 'vl_18_02', ep: 18, scene: 3, speaker: 'Katara', matchEn: "You can't knock me down!", textZh: '你打不倒我！', tip: '每次摔倒立刻爬起，充满爆发力的不屈喊声' },
  { id: 'vl_19_01', ep: 19, scene: 3, speaker: 'Yue',   matchEn: 'The moon is the first waterbender.', textZh: '月亮是第一位御水师。', tip: '月公主在灵泉绿洲里轻声讲述古老传说' },
  { id: 'vl_19_02', ep: 19, scene: 3, speaker: 'Aang',  matchEn: 'Push and pull, life and death, good and evil.', textZh: '推与拉，生与死，善与恶。', tip: '凝视太极双鱼敬畏而空灵地轻声诵念' },
  { id: 'vl_20_01', ep: 20, scene: 1, speaker: 'Roku',  matchEn: 'Show no emotion at all!', textZh: '绝对不能露出任何情绪！', tip: '面对盗脸灵科前无比紧张郑重的叮嘱' },
  { id: 'vl_20_02', ep: 20, scene: 5, speaker: 'Yue',   matchEn: 'She gave me life; maybe I can give it back.', textZh: '月亮灵给了我生命，或许我能把生命还给它。', tip: '银发微光、温柔又无比勇敢地轻声告别' }
];

// ---------------------------------------------------------------------------
// 3. 解析逻辑
// ---------------------------------------------------------------------------
function normalizeLookup(str) {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function buildEpWordLookup(epWords) {
  const map = [];
  for (const w of epWords) {
    const clean = w.word.replace(/[!?.]/g, '').toLowerCase();
    const forms = new Set([
      clean,
      clean + 's',
      clean + 'es',
      clean + 'ed',
      clean + 'd',
      clean + 'ing',
      clean.replace(/y$/, 'ies'),
      clean.replace(/e$/, 'ing'),
      clean.replace(/e$/, 'ed'),
      clean.replace(/!$/, '')
    ]);
    // 特殊词干
    if (clean === 'grow back') forms.add('grew back');
    if (clean === 'run away') forms.add('ran away');
    if (clean === 'fight back') forms.add('fought back');
    if (clean === 'give up') forms.add('gave up');
    if (clean === 'knock down') forms.add('knock me down');
    if (clean === 'possibility') forms.add('possibilities');
    if (clean === 'push and pull') forms.add('push and pull');
    if (clean === 'watch out') forms.add('watch out!');
    map.push({ wordObj: w, forms });
  }
  return map;
}

function matchEpisodeWord(text, epWordLookup, isZh = false) {
  if (isZh) {
    // 中文匹配释义片段
    const t = text.replace(/[！!？?。，“”"'\s]/g, '');
    for (const item of epWordLookup) {
      const parts = item.wordObj.meaningZh.split('/');
      for (const p of parts) {
        const cleanP = p.replace(/[的！!]/g, '');
        if (cleanP.length >= 2 && (t.includes(cleanP) || cleanP.includes(t))) {
          return item.wordObj;
        }
      }
      // 特殊中文映射
      if (item.wordObj.word === 'Avatar State' && t.includes('神通状态')) return item.wordObj;
      if (item.wordObj.word === 'Agni Kai' && t.includes('烈火决斗')) return item.wordObj;
      if (item.wordObj.word === 'knock down' && (t.includes('打倒') || t.includes('打不倒'))) return item.wordObj;
      if (item.wordObj.word === 'cabbage' && t.includes('卷心菜')) return item.wordObj;
      if (item.wordObj.word === 'Watch out!' && t.includes('小心')) return item.wordObj;
      if (item.wordObj.word === 'alive' && (t.includes('活着') || t.includes('充满生机'))) return item.wordObj;
    }
    return null;
  }

  const clean = text.trim().toLowerCase().replace(/[.,!?;:'"()]+/g, ' ').trim();
  const compact = normalizeLookup(text);
  for (const item of epWordLookup) {
    if (item.forms.has(clean)) return item.wordObj;
    for (const f of item.forms) {
      if (normalizeLookup(f) === compact) return item.wordObj;
    }
  }
  // 回退子串匹配
  for (const item of epWordLookup) {
    const base = item.wordObj.word.replace(/[!?.]/g, '').toLowerCase();
    if (clean.includes(base)) return item.wordObj;
  }
  return null;
}

function runsToMarkedText(runs, epWordLookup, isZh, epVoiceSpecs) {
  // 先把每个 run 按填色/字体分类转换为片段，支持 922B21 跨越多 run（如中间夹蓝/橙词）
  let out = '';
  let inVoiceSpan = false;
  let voiceBuf = '';

  const flushVoice = () => {
    if (!inVoiceSpan) return;
    out += voiceBuf;
    voiceBuf = '';
    inVoiceSpan = false;
  };

  for (const r of runs) {
    const isBlue = r.fill === 'E3F2FD';
    const isOrange = r.fill === 'FEF5E7';
    const isRed = r.color === '922B21';

    let seg = r.text;
    if (isBlue || isOrange) {
      const matched = matchEpisodeWord(r.text, epWordLookup, isZh);
      if (matched) {
        seg = `[[w:${matched.wordInstanceId}|${r.text}]]`;
      }
    }

    if (isRed || (inVoiceSpan && (isBlue || isOrange))) {
      if (!inVoiceSpan) {
        inVoiceSpan = true;
        voiceBuf = '';
      }
      voiceBuf += seg;
    } else {
      flushVoice();
      out += seg;
    }
  }
  flushVoice();

  // 使用纯文本坐标映射，精确包裹 40 句台词（支持内部嵌套 [[w:...]] 以及复数/标点在 ]] 之外）
  const wrapInMarkedText = (marked, plainNeedle, voiceId) => {
    // 构造字符序列（只追踪可见纯文本字符在 marked 中的位置）
    const charPositions = []; // { start, end } for each plain char
    for (let i = 0; i < marked.length; ) {
      if (marked.startsWith('[[w:', i)) {
        const bar = marked.indexOf('|', i);
        const close = marked.indexOf(']]', bar);
        if (bar !== -1 && close !== -1) {
          for (let j = bar + 1; j < close; j++) {
            charPositions.push({ start: j, end: j + 1, inTagStart: j === bar + 1 ? i : null, inTagEnd: j === close - 1 ? close + 2 : null });
          }
          i = close + 2;
          continue;
        }
      }
      charPositions.push({ start: i, end: i + 1, inTagStart: null, inTagEnd: null });
      i++;
    }
    const plain = charPositions.map((p) => marked.slice(p.start, p.end)).join('');
    const idx = plain.toLowerCase().indexOf(plainNeedle.toLowerCase());
    if (idx === -1) return null;
    const firstPos = charPositions[idx];
    const lastPos = charPositions[idx + plainNeedle.length - 1];
    const insertStart = firstPos.inTagStart !== null ? firstPos.inTagStart : firstPos.start;
    const insertEnd = lastPos.inTagEnd !== null ? lastPos.inTagEnd : lastPos.end;
    return (
      marked.slice(0, insertStart) +
      `[[v:${voiceId}|` +
      marked.slice(insertStart, insertEnd) +
      ']]' +
      marked.slice(insertEnd)
    );
  };

  if (!isZh) {
    for (const vs of epVoiceSpecs) {
      const res = wrapInMarkedText(out, vs.matchEn, vs.id);
      if (res) out = res;
    }
  } else {
    for (const vs of epVoiceSpecs) {
      const cleanZh = vs.textZh.replace(/（[^）]+）/g, '');
      let res = wrapInMarkedText(out, cleanZh, vs.id) || wrapInMarkedText(out, vs.textZh, vs.id);
      if (!res) {
        // 回退：以核心前6字定位整句引号内文字
        const core = cleanZh.replace(/[。！!？?，“”]/g, '').slice(0, 6);
        const plain = out.replace(/\[\[w:[^|\]]+\|([^\]]+)\]\]/g, '$1');
        const cIdx = plain.indexOf(core);
        if (cIdx !== -1) {
          let endIdx = cIdx + core.length;
          while (endIdx < plain.length && !'。！!？?”'.includes(plain[endIdx])) endIdx++;
          if (endIdx < plain.length && '。！!？?'.includes(plain[endIdx])) endIdx++;
          res = wrapInMarkedText(out, plain.slice(cIdx, endIdx), vs.id);
        }
      }
      if (res) out = res;
    }
  }
  return out.trim();
}

function main() {
  if (!fs.existsSync(DOCX_PATH)) {
    console.error('Source docx not found:', DOCX_PATH);
    process.exit(1);
  }

  const xmlText = execFileSync('unzip', ['-p', DOCX_PATH, 'word/document.xml'], {
    maxBuffer: 32 * 1024 * 1024,
    encoding: 'utf8'
  });

  const doc = parseXml(xmlText);
  const body = collectNodes(doc, 'w:body')[0];

  const episodes = [];
  const allLexicon = [];
  let currentEp = null;
  let currentScene = null;
  let epLookup = [];

  for (const child of body.children) {
    if (child.tag === 'w:p') {
      const txt = getText(child).trim();
      const sm = txt.match(/^◆\s*第([一二三四五六])幕\s*·\s*(.+?)\s{2,}(Scene\s+(\d+)\s*·\s*.+)$/);
      if (sm && currentEp) {
        const sceneNum = parseInt(sm[4], 10);
        currentScene = {
          sceneNum,
          nightGroup: sceneNum <= 3 ? 1 : 2,
          titleZh: `第${sm[1]}幕 · ${sm[2].trim()}`,
          titleEn: sm[3].trim(),
          paragraphs: []
        };
        currentEp.scenes.push(currentScene);
      }
      continue;
    }

    if (child.tag !== 'w:tbl') continue;
    const rows = findChildren(child, 'w:tr');
    const fullText = getText(child).trim();

    // 1) 章节头 + 8 个寻宝词预告
    const cm = fullText.match(/^CHAPTER\s+(\d{2})/);
    if (cm && rows.length >= 2) {
      const epNum = parseInt(cm[1], 10);
      const headerRow = rows[0];
      const headerTxt = getText(headerRow).replace(/\s+/g, ' ').trim();
      const tm = headerTxt.match(/第\s*\d+\s*集：\s*([^\x00-\x7F·]+)\s+([A-Za-z0-9:,'!\s-]+)$/);
      let titleZh = '';
      let titleEn = '';
      if (tm) {
        titleZh = tm[1].trim();
        titleEn = tm[2].trim();
      } else {
        const tm2 = headerTxt.match(/第\s*\d+\s*集：\s*(.+)$/);
        if (tm2) {
          const rest = tm2[1].trim();
          const enIdx = rest.search(/[A-Za-z]/);
          titleZh = enIdx > 0 ? rest.slice(0, enIdx).trim() : rest;
          titleEn = enIdx > 0 ? rest.slice(enIdx).trim() : '';
        }
      }

      // 提取 row 1 的 8 个寻宝词
      const previewPs = collectNodes(rows[1], 'w:p');
      const previewRuns = previewPs.flatMap(getParagraphRuns);
      const epWords = [];
      let wIdx = 0;
      for (let i = 0; i < previewRuns.length; i++) {
        const r = previewRuns[i];
        if (r.fill === 'E3F2FD' || r.fill === 'FEF5E7') {
          wIdx++;
          const tier = r.fill === 'E3F2FD' ? 'star_skill' : 'diamond_item';
          const wordClean = r.text.replace(/^[★◆]\s*/, '').trim();
          const nextText = previewRuns[i + 1]?.text || '';
          const mm = nextText.match(/^\(([^)]+)\)/);
          const meaningZh = mm ? mm[1].trim() : '';
          const lemmaId = wordClean.toLowerCase().replace(/!$/, '');
          const wordInstanceId = `ep${String(epNum).padStart(2, '0')}_${String(wIdx).padStart(2, '0')}`;
          const wordObj = {
            wordInstanceId,
            lemmaId,
            episodeNum: epNum,
            word: wordClean,
            meaningZh,
            tier,
            phonics: PHONICS_MAP[lemmaId] || [wordClean]
          };
          epWords.push(wordObj);
          allLexicon.push(wordObj);
        }
      }

      const gp = EP_GAMEPLAY[epNum];
      currentEp = {
        episodeId: `ep${String(epNum).padStart(2, '0')}`,
        episodeNum: epNum,
        volume: gp.volume,
        element: gp.element,
        titleZh,
        titleEn,
        wordIds: epWords.map((w) => w.wordInstanceId),
        voiceLineIds: VOICE_LINES_SPEC.filter((v) => v.ep === epNum).map((v) => v.id),
        gameplay: {
          primaryEngine: gp.primaryEngine,
          stageTitle: gp.stageTitle,
          enemyName: gp.enemyName,
          rewardPartner: gp.rewardPartner,
          rewardTitle: gp.rewardTitle
        },
        scenes: [],
        parentChats: []
      };
      episodes.push(currentEp);
      currentScene = null;
      epLookup = buildEpWordLookup(epWords);
      continue;
    }

    if (!currentEp) continue;

    // 2) 读后聊一聊
    if (fullText.includes('读后聊一聊')) {
      const lines = fullText.split(/\n+/).map((s) => s.trim()).filter(Boolean);
      const chats = [];
      for (const line of lines) {
        const q1 = line.match(/1\.\s*(.+?)(?=\s*2\.|$)/);
        const q2 = line.match(/2\.\s*(.+?)(?=\s*☐|$)/);
        if (q1) chats.push(q1[1].trim());
        if (q2) chats.push(q2[1].trim());
      }
      // 某些段落可能在同一 run 里换行或空格隔开
      if (chats.length < 2) {
        const mAll = fullText.match(/1\.\s*([\s\S]+?)\s*2\.\s*([\s\S]+?)\s*☐/);
        if (mAll) {
          currentEp.parentChats = [mAll[1].trim(), mAll[2].trim()];
        }
      } else {
        currentEp.parentChats = chats.slice(0, 2);
      }
      continue;
    }

    // 3) 故事双语段落 (2 rows: row0=EN, row1=ZH)
    if (currentScene && rows.length === 2) {
      const enRuns = collectNodes(rows[0], 'w:p').flatMap(getParagraphRuns);
      const zhRuns = collectNodes(rows[1], 'w:p').flatMap(getParagraphRuns);
      const epVoiceSpecs = VOICE_LINES_SPEC.filter((v) => v.ep === currentEp.episodeNum && v.scene === currentScene.sceneNum);
      const enMarked = runsToMarkedText(enRuns, epLookup, false, epVoiceSpecs);
      const zhMarked = runsToMarkedText(zhRuns, epLookup, true, epVoiceSpecs);
      const voiceRefs = epVoiceSpecs.filter((vs) => enMarked.includes(`[[v:${vs.id}|`)).map((vs) => vs.id);

      currentScene.paragraphs.push({
        en: enMarked,
        zh: zhMarked,
        voiceLineRefs: voiceRefs
      });
    }
  }

  // 标注跨集复现词组
  const byLemma = new Map();
  for (const w of allLexicon) {
    if (!byLemma.has(w.lemmaId)) byLemma.set(w.lemmaId, []);
    byLemma.get(w.lemmaId).push(w.wordInstanceId);
  }
  for (const w of allLexicon) {
    const grp = byLemma.get(w.lemmaId);
    if (grp.length > 1) w.crossEpisodeGroup = grp;
  }

  // 写入 JSON 文件
  fs.mkdirSync(EP_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, 'lexicon-160.json'), JSON.stringify(allLexicon, null, 2), 'utf8');

  const voiceLinesOut = VOICE_LINES_SPEC.map((v) => ({
    voiceLineId: v.id,
    episodeNum: v.ep,
    sceneNum: v.scene,
    speaker: v.speaker,
    textEn: v.matchEn,
    textZh: v.textZh,
    actingTip: v.tip
  }));
  fs.writeFileSync(path.join(DATA_DIR, 'voice-lines-40.json'), JSON.stringify(voiceLinesOut, null, 2), 'utf8');

  for (const ep of episodes) {
    fs.writeFileSync(path.join(EP_DIR, `${ep.episodeId}.json`), JSON.stringify(ep, null, 2), 'utf8');
  }

  // 校验总结
  const totalScenes = episodes.reduce((s, e) => s + e.scenes.length, 0);
  const totalChats = episodes.reduce((s, e) => s + e.parentChats.length, 0);
  const totalVoiceMatched = episodes.reduce(
    (s, e) => s + e.scenes.reduce((ss, sc) => ss + sc.paragraphs.reduce((ps, p) => ps + p.voiceLineRefs.length, 0), 0),
    0
  );
  const crossWords = [...byLemma.entries()].filter(([, arr]) => arr.length > 1).map(([k, arr]) => `${k}(${arr.join(',')})`);

  console.log('=== Parse Complete ===');
  console.log(`Episodes: ${episodes.length}/20`);
  console.log(`Scenes:   ${totalScenes}/120`);
  console.log(`Words:    ${allLexicon.length}/160 (Unique lemmas: ${byLemma.size})`);
  console.log(`Voices:   ${voiceLinesOut.length}/40 (Matched in text: ${totalVoiceMatched}/40)`);
  console.log(`Chats:    ${totalChats}/40`);
  console.log(`Cross-ep: ${crossWords.join(' | ')}`);

  if (episodes.length !== 20 || totalScenes !== 120 || allLexicon.length !== 160 || totalChats !== 40) {
    console.error('Validation counts mismatch!');
    process.exit(1);
  }
}

main();
