/**
 * SM-2 艾宾浩斯遗忘曲线引擎 & 跨集复现词双键联动
 */
import { storage } from './storage.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const INTERVAL_DAYS = [0, 1, 3, 7, 15, 30];

export function recordWordAttempt(lemmaId, isCorrect, source = 'day') {
  const map = storage.state.masteryByLemma;
  const now = Date.now();
  const prev = map[lemmaId] || {
    boxLevel: 0,
    correctCount: 0,
    wrongCount: 0,
    storyClickCount: 0,
    seenEpisodes: [],
    lastReviewedAt: now,
    nextReviewAt: now
  };

  if (source === 'story') {
    prev.storyClickCount = (prev.storyClickCount || 0) + 1;
    // 睡前点读温和巩固，不降级
    if (prev.boxLevel === 0) prev.boxLevel = 1;
    prev.nextReviewAt = Math.max(prev.nextReviewAt, now + INTERVAL_DAYS[prev.boxLevel] * DAY_MS);
  } else if (isCorrect) {
    prev.correctCount += 1;
    prev.boxLevel = Math.min(5, prev.boxLevel + 1);
    prev.nextReviewAt = now + INTERVAL_DAYS[prev.boxLevel] * DAY_MS;
  } else {
    prev.wrongCount += 1;
    prev.boxLevel = Math.max(0, prev.boxLevel - 1);
    prev.nextReviewAt = now + 4 * 60 * 60 * 1000; // 4小时后优先温故
  }

  prev.lastReviewedAt = now;
  map[lemmaId] = prev;
  storage.save();
  return prev;
}

export function checkCrossEpisodeReunion(wordObj) {
  if (!wordObj.crossEpisodeGroup || wordObj.crossEpisodeGroup.length < 2) return null;
  const rec = storage.state.masteryByLemma[wordObj.lemmaId];
  const seen = rec?.seenEpisodes || [];
  const firstEp = parseInt(wordObj.crossEpisodeGroup[0].slice(2, 4), 10);
  if (wordObj.episodeNum > firstEp && !seen.includes(wordObj.episodeNum)) {
    if (!rec) {
      storage.state.masteryByLemma[wordObj.lemmaId] = {
        boxLevel: 1,
        correctCount: 0,
        wrongCount: 0,
        storyClickCount: 0,
        seenEpisodes: [firstEp, wordObj.episodeNum],
        lastReviewedAt: Date.now(),
        nextReviewAt: Date.now() + DAY_MS
      };
    } else {
      rec.seenEpisodes = Array.from(new Set([...seen, firstEp, wordObj.episodeNum]));
    }
    storage.save();
    return {
      firstEp,
      currentEp: wordObj.episodeNum,
      word: wordObj.word,
      meaningZh: wordObj.meaningZh
    };
  }
  return null;
}

export function getDueReviewWords(allLexicon, limit = 4) {
  const now = Date.now();
  const maxEp = storage.state.unlockedEpisodeMax || 1;
  // 按 lemma 去重
  const seenLemma = new Set();
  const candidates = [];
  for (const w of allLexicon) {
    if (w.episodeNum > maxEp) continue;
    if (seenLemma.has(w.lemmaId)) continue;
    seenLemma.add(w.lemmaId);
    const rec = storage.state.masteryByLemma[w.lemmaId];
    const isDue = !rec || rec.nextReviewAt <= now;
    const priorityScore = !rec
      ? 50 + w.episodeNum
      : (rec.nextReviewAt <= now ? 100 : 10) + rec.wrongCount * 20 - rec.boxLevel * 5;
    candidates.push({ word: w, rec, isDue, priorityScore });
  }
  candidates.sort((a, b) => b.priorityScore - a.priorityScore);
  return candidates.slice(0, limit).map((c) => c.word);
}

/**
 * 智能盲打容错比对：忽略大小写、空格、感叹号/问号/连字符等标点
 */
export function isSmartSpellingMatch(input, target) {
  const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return norm(input) === norm(target) && norm(target).length > 0;
}
