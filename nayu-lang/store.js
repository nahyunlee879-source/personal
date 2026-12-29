/* ============================================================
 * store.js — 상태 저장소 (IndexedDB 주 저장소 + localStorage 미러 + JSON 백업)
 * ------------------------------------------------------------
 * NAYU Lang v3.0: DeutschAtelier Edition — v3.0 닫힌 학습 루프 세션 · 주 16시간 루틴 트래커 · D-day 목표 · Mein Muster
 *  + v2.x 4언어(독일어·영어·프랑스어·중국어) 분리 통계 · 게이미피케이션 · 드릴 · 플래너 (데이터 100% 보존).
 *  - 주 저장소: IndexedDB  DB 'nayu_lang_v2' / store 'kv' / key 'state' (v1과 동일 — 자동 마이그레이션)
 *  - 백업 미러: localStorage 'nayu.lang.v2.state' (v1과 동일 키 유지)
 *  - 파일 백업: JSON Export/Import (backup 엔티티)
 *  - v1(284장)·v2(490장)·v2.1(677장) 데이터 100% 보존 + 카탈로그 증분 병합
 * ============================================================ */
import { newFsrs, grade, applyMistake, todayKey, addDays, diffDays, isMistakeToday } from './fsrs.js';
import {
  LEVELS, BADGES, ITEMS, QUEST_DEFS, ALL_QUESTS_BONUS,
  levelForXp, itemUnlocked, badgeById, itemById, questsForDay
} from './gamification.js';
import { toast } from './ui.js';
import { freshRoutine, freshGoals, normalizeRoutine, normalizeGoals } from './routine.js';

export const APP_ID = 'nayu-lang';
export const APP_VERSION = '3.1.0';
export const STATE_VERSION = 8;
export const LS_KEY = 'nayu.lang.v2.state';
export const LANG_CODES = ['de', 'en', 'fr', 'zh'];
const DB_NAME = 'nayu_lang_v2';
const DB_STORE = 'kv';
const DB_KEY = 'state';

let db = null;
let state = null;
let seed = null;
let reader = null;
let storageMode = 'memory';
let saveTimer = null;
let savePromise = Promise.resolve();
const listeners = new Set();

/* ---------- IndexedDB helpers ---------- */
function openDB() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(DB_STORE)) d.createObjectStore(DB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
}

function idbGet(key) {
  return new Promise((resolve) => {
    if (!db) return resolve(null);
    try {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
}

function idbPut(key, val) {
  return new Promise((resolve) => {
    if (!db) return resolve(false);
    try {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(val, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
}

/* ---------- state shape ---------- */
function freshProfile() {
  return {
    name: '나현',
    lang: 'de',
    goal: ['work_holiday', 'study', 'freelance'],
    cefr: 'A0',
    cefrByLang: { de: 'A0', en: 'A0', fr: 'A0', zh: 'A0' },
    dailyMin: 10,
    streak: 0,
    lastStudyDay: null,
    settings: { theme: 'coquette', newPerDay: 5, maxReview: 15, voiceRate: 0.9, llmNote: '', themeV23: true, themeV24: true, themeV25: true }
  };
}

export function freshGamification() {
  return {
    xp: 0,
    level: 1,
    streakFreeze: 0,          // 남은 스트릭 프리즈 개수
    freezeUsed: [],           // ['YYYY-MM-DD'] 프리즈로 보호한 날
    badges: [],               // 획득 배지 id
    badgeDates: {},           // id → YYYY-MM-DD
    unlockedItems: ['moon_beret'],
    equippedItem: 'moon_beret',
    dailyQuests: { day: null, items: [] },
    counters: {
      reviews: 0, grammarCorrect: 0, miningCards: 0, genderQuizCorrect: 0,
      shadowing: 0, roleplayDone: 0, whvDone: 0, studyDone: 0, freelanceDone: 0,
      mistakesCleared: 0, langsStudied: [], lessonsDone: 0, quizRight: 0,
      // v2.2 확장 드릴 카운터
      dropsDone: 0, dropsKnown: 0, comboMax: 0, clozeDone: 0, clozeCorrect: 0,
      dictationDone: 0, dictationCorrect: 0, readingDone: 0
    },
    levelsSeen: 1
  };
}

function blankDaily() {
  return {
    reviews_done: 0, new_done: 0, minutes: 0, xp: 0, lesson_done: false, output_done: false,
    ratings: { again: 0, good: 0, easy: 0 }, lesson_ids: [], speaking_done: 0,
    grammar_done: 0, grammar_correct: 0, mining_done: 0, shadowing_done: 0,
    drops_done: 0, drops_known: 0, combo_max: 0, cloze_done: 0, cloze_correct: 0,
    dictation_done: 0, dictation_correct: 0, reading_done: 0,
    quests_claimed: [], quests_all_bonus: false, byLang: {}
  };
}

function blankLangDaily() {
  return {
    reviews_done: 0, new_done: 0, xp: 0, minutes: 0, ratings: { again: 0, good: 0, easy: 0 },
    lesson_done: false, output_done: false, speaking_done: 0,
    grammar_done: 0, grammar_correct: 0, mining_done: 0, shadowing_done: 0,
    drops_done: 0, drops_known: 0, combo_max: 0, cloze_done: 0, cloze_correct: 0,
    dictation_done: 0, dictation_correct: 0, reading_done: 0
  };
}

/** 분 단위 학습 시간 누적(0.5분 등 소수 허용) */
function addMinutes(d, ld, mins) {
  if (d) d.minutes = Math.round(((d.minutes || 0) + mins) * 100) / 100;
  if (ld) ld.minutes = Math.round(((ld.minutes || 0) + mins) * 100) / 100;
}

export function buildFreshState(fromSeed = seed) {
  const t = todayKey();
  const iso = new Date().toISOString();
  return {
    version: STATE_VERSION,
    app: APP_ID,
    seedVersion: fromSeed.meta.seed_version,
    createdAt: iso,
    updatedAt: iso,
    profile: freshProfile(),
    gamification: freshGamification(),
    sources: fromSeed.sources,
    tracks: fromSeed.tracks,
    vocab: fromSeed.cards.map((c) => ({ ...c, mistakeCount: 0, fsrs: newFsrs(t), created_at: iso })),
    sentences: fromSeed.sentences.map((s) => ({ ...s, fsrs: newFsrs(t), created_at: iso })),
    scenarios: fromSeed.scenarios,
    outPhrases: fromSeed.outPhrases,
    outCats: fromSeed.outCats,
    stories: fromSeed.stories,
    podcasts: fromSeed.podcasts,
    lessonProgress: {},   // "trackId:no" → { done:true, doneAt:iso }
    attempts: [],
    daily: {},
    quizStats: { total: 0, right: 0 },
    studyDay: null,
    // v2.2: 병렬 읽기 리더 카탈로그 · 읽기 완료 기록 · 플래너 수동 체크
    reader: reader || null,
    readingDone: {},
    planner: { manual: {} },
    // v3.0: 주 16시간 루틴(로그·타이머) + 언어별 D-day 목표일
    routine: freshRoutine(),
    goals: freshGoals()
  };
}

/** 저장된 상태에 새 시드 카탈로그를 병합(마이그레이션) — v1 → v2 안전 */
function migrate(st) {
  if (!st || typeof st !== 'object') return null;
  if (!st.profile) st.profile = freshProfile();
  if (!st.profile.settings) st.profile.settings = freshProfile().settings;
  const defaults = { theme: 'coquette', newPerDay: 5, maxReview: 15, voiceRate: 0.9, llmNote: '' };
  st.profile.settings = { ...defaults, ...st.profile.settings };
  // v2.3: 새 기본 테마 = 픽셀 RPG. 기존 기본값(glass)을 그대로 쓰던 기록은 1회만 픽셀로 안착하고,
  // 이후 사용자가 직접 고른 테마(픽셀 포함)는 themeV23 플래그로 보존한다.
  if (!st.profile.settings.themeV23) {
    if (!st.profile.settings.theme || st.profile.settings.theme === 'glass') st.profile.settings.theme = 'pixel';
    st.profile.settings.themeV23 = true;
  }
  // v2.4: 새 기본 테마 = 버터크림(butter). 이전 기본값 pixel을 그대로 쓰던 기록은 1회만 butter로 안착하고,
  // 직접 고른 glass/pastel/editorial은 themeV24 플래그로 보존한다.
  if (!st.profile.settings.themeV24) {
    if (!st.profile.settings.theme || st.profile.settings.theme === 'pixel') st.profile.settings.theme = 'butter';
    st.profile.settings.themeV24 = true;
  }
  // v2.5: 새 기본 테마 = 코게트 파스텔(coquette). 전면 리디자인이 한 번은 바로 보이도록
  // 이전 버전 테마 기록은 1회만 coquette로 안착하고, 이후 '나 > 무드 테마'에서 다시 고른 테마는 themeV25로 보존한다.
  if (!st.profile.settings.themeV25) {
    st.profile.settings.theme = 'coquette';
    st.profile.settings.themeV25 = true;
  }
  if (!Array.isArray(st.goal)) st.profile.goal = st.profile.goal ? [st.profile.goal] : ['general'];
  if (!LANG_CODES.includes(st.profile.lang)) st.profile.lang = 'de';
  const prevVer = Number(st.version) || 2;
  // v2 이전 기본값(A1)만 남아 있으면 v2.1 기본 시작 레벨 A0로 자동 안착.
  // 사용자가 이미 A2/B1 등으로 직접 바꾼 값은 그대로 둔다.
  if (prevVer < 4) {
    const cm = st.profile.cefrByLang && typeof st.profile.cefrByLang === 'object' ? st.profile.cefrByLang : null;
    const allOldDefault = (!cm || LANG_CODES.every((c) => !cm[c] || cm[c] === 'A1')) && (!st.profile.cefr || st.profile.cefr === 'A1');
    if (allOldDefault) {
      st.profile.cefr = 'A0';
      st.profile.cefrByLang = { de: 'A0', en: 'A0', fr: 'A0', zh: 'A0' };
    }
  }
  if (!st.profile.cefrByLang || typeof st.profile.cefrByLang !== 'object') st.profile.cefrByLang = {};
  for (const c of LANG_CODES) if (!st.profile.cefrByLang[c]) st.profile.cefrByLang[c] = c === st.profile.lang ? (st.profile.cefr || 'A0') : 'A0';
  if (!st.profile.cefr) st.profile.cefr = st.profile.cefrByLang[st.profile.lang] || 'A0';
  st.version = STATE_VERSION;
  st.app = APP_ID;
  st.seedVersion = seed.meta.seed_version;

  // 시드 카탈로그(불변)는 항상 최신 시드로 교체 — 사용자 학습 기록(lessonProgress·attempts)은 별도라 안전
  for (const k of ['sources', 'tracks', 'scenarios', 'outPhrases', 'outCats', 'stories', 'podcasts']) {
    st[k] = seed[k];
  }
  // v2.2: 읽기 리더 카탈로그 · 읽기 완료 · 플래너 기록 보존/생성
  if (reader) st.reader = reader;
  if (!st.readingDone || typeof st.readingDone !== 'object') st.readingDone = {};
  if (!st.planner || typeof st.planner !== 'object') st.planner = { manual: {} };
  if (!st.planner.manual || typeof st.planner.manual !== 'object') st.planner.manual = {};
  // v3.0: 주 16시간 루틴 · D-day 목표일 — 기존 기록은 그대로 두고 새 필드만 정규화해 채운다
  st.routine = normalizeRoutine(st.routine);
  st.goals = normalizeGoals(st.goals);

  // 단어 카드: 기존 학습 상태 유지 + 새 시드 카드 증분 반영(4언어)
  if (!Array.isArray(st.vocab)) st.vocab = [];
  const have = new Set(st.vocab.map((c) => c.id));
  for (const c of seed.cards) {
    if (!have.has(c.id)) st.vocab.push({ ...c, mistakeCount: 0, fsrs: newFsrs(todayKey()), created_at: new Date().toISOString() });
  }
  st.vocab.forEach((c) => {
    if (!c.lang) c.lang = 'de';
    if (!c.fsrs) c.fsrs = newFsrs(todayKey());
    if (!Array.isArray(c.tags)) c.tags = [];
    if (c.mistakeCount == null) c.mistakeCount = 0;
  });
  // v2.1: 기존 저장 카드 중 시드의 A0/A0+ 기초 단어로 재분류된 카드는 메타만 갱신
  // (cefr가 기본 A1이던 것만 A0/A0+로 내리고, roman·IPA·태그는 비어 있을 때만 보강. fsrs·학습 기록 보존)
  try {
    const seedById = new Map(seed.cards.map((c) => [c.id, c]));
    for (const c of st.vocab) {
      const sc = seedById.get(c.id);
      if (!sc) continue;
      if (c.cefr === 'A1' && (sc.cefr === 'A0' || sc.cefr === 'A0+')) c.cefr = sc.cefr;
      if (!c.roman && sc.roman) c.roman = sc.roman;
      if (!c.ipa && sc.ipa) c.ipa = sc.ipa;
      if (Array.isArray(sc.tags)) for (const t of sc.tags) if (!c.tags.includes(t)) c.tags.push(t);
    }
  } catch (e) { /* seed cards always defined; defensive only */ }

  // 문장 카드: 기존 fsrs 유지 + 새 시드 문장 증분 반영
  if (!Array.isArray(st.sentences)) st.sentences = [];
  const haveS = new Set(st.sentences.map((s) => s.id));
  for (const s of seed.sentences) {
    if (!haveS.has(s.id)) st.sentences.push({ ...s, fsrs: newFsrs(todayKey()), created_at: new Date().toISOString() });
  }
  st.sentences.forEach((s) => { if (!s.lang) s.lang = 'de'; if (!s.fsrs) s.fsrs = newFsrs(todayKey()); });

  if (!st.lessonProgress) st.lessonProgress = {};
  if (!Array.isArray(st.attempts)) st.attempts = [];
  if (!st.daily || typeof st.daily !== 'object') st.daily = {};
  if (!st.quizStats) st.quizStats = { total: 0, right: 0 };

  // 일일 기록: 새 필드·언어별 byLang 백필 (v1 기록은 독일어(de)로 귀속)
  for (const day of Object.keys(st.daily)) {
    const d = ensureDaily(st, day);
    if (!d.byLang || Object.keys(d.byLang).length === 0) {
      const ld = ensureLangDaily(d, 'de');
      ld.reviews_done = d.reviews_done || 0; ld.new_done = d.new_done || 0; ld.xp = d.xp || 0;
      ld.ratings = { ...d.ratings }; ld.lesson_done = !!d.lesson_done; ld.output_done = !!d.output_done;
      ld.speaking_done = d.speaking_done || 0;
    }
  }

  // 게이미피케이션 객체 병합
  const fg = freshGamification();
  const old = (st.gamification && typeof st.gamification === 'object') ? st.gamification : {};
  st.gamification = { ...fg, ...old };
  st.gamification.counters = { ...fg.counters, ...(old.counters || {}) };
  if (!Array.isArray(st.gamification.counters.langsStudied)) st.gamification.counters.langsStudied = [];
  if (!Array.isArray(st.gamification.badges)) st.gamification.badges = [];
  if (!Array.isArray(st.gamification.freezeUsed)) st.gamification.freezeUsed = [];
  if (!Array.isArray(st.gamification.unlockedItems) || !st.gamification.unlockedItems.length) st.gamification.unlockedItems = ['moon_beret'];
  if (!st.gamification.unlockedItems.includes('moon_beret')) st.gamification.unlockedItems.unshift('moon_beret');
  if (!st.gamification.badgeDates || typeof st.gamification.badgeDates !== 'object') st.gamification.badgeDates = {};
  if (!st.gamification.dailyQuests) st.gamification.dailyQuests = { day: null, items: [] };
  if (!itemById(st.gamification.equippedItem) || !st.gamification.unlockedItems.includes(st.gamification.equippedItem)) st.gamification.equippedItem = 'moon_beret';
  st.gamification.level = levelForXp(st.gamification.xp).level;
  return st;
}

/* ---------- init / save ---------- */
export async function initStore() {
  seed = await fetch('./data/seed.json', { cache: 'force-cache' }).then((r) => r.json());
  try {
    reader = await fetch('./data/reader.json', { cache: 'force-cache' }).then((r) => r.json());
  } catch (e) {
    reader = null;
    console.warn('reader.json 로드 실패', e);
  }
  db = await openDB();
  let loaded = null;
  if (db) loaded = await idbGet(DB_KEY);
  let mode = db ? 'IndexedDB' : 'memory';

  if (!loaded) {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        loaded = parsed && parsed.state ? parsed.state : parsed;
        if (!db) mode = 'localStorage';
      }
    } catch (e) { /* ignore corrupt mirror */ }
  }
  if (loaded) {
    state = migrate(loaded) || buildFreshState();
  } else {
    state = buildFreshState();
    if (!db) mode = hasLS() ? 'localStorage' : 'memory';
    await saveNow();
  }
  // 마이그레이션 직후 배지·코스튬 조건 재평가(토스트 없이 조용히)
  evaluateGamification(state);
  storageMode = mode;
  return { state, seed, storageMode };
}

function hasLS() {
  try {
    const k = '__nayu_ls_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch (e) { return false; }
}

export function getState() { return state; }
export function getSeed() { return seed; }
export function getReader() { return reader || (state && state.reader) || null; }
export function getStorageMode() { return storageMode; }
export function activeLang(st = state) { return (st && st.profile && st.profile.lang) || 'de'; }

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) {
    try { fn(state); } catch (e) { console.error(e); }
  }
}

/** 변경 커밋: mutator(state) 실행 → 저장 예약 → 구독자에게 알림 */
export function commit(mutator, opts = {}) {
  if (typeof mutator === 'function') mutator(state);
  state.updatedAt = new Date().toISOString();
  scheduleSave();
  if (opts.silent !== true) emit();
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveNow(); }, 180);
}

export function saveNow() {
  savePromise = savePromise.then(async () => {
    const snapshot = state;
    if (db) await idbPut(DB_KEY, snapshot);
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ app: APP_ID, v: STATE_VERSION, savedAt: new Date().toISOString(), state: snapshot }));
    } catch (e) {
      // 용량 초과 등: 미러 실패는 조용히 무시(IndexedDB가 주 저장소)
      console.warn('localStorage mirror 실패:', e && e.name);
    }
  });
  return savePromise;
}

/* ---------- daily log / XP / streak ---------- */
export function ensureDaily(st = state, day = todayKey()) {
  if (!st.daily[day]) st.daily[day] = blankDaily();
  const d = st.daily[day];
  const b = blankDaily();
  for (const k of Object.keys(b)) if (d[k] === undefined) d[k] = b[k];
  if (!d.ratings) d.ratings = { again: 0, good: 0, easy: 0 };
  if (!Array.isArray(d.lesson_ids)) d.lesson_ids = [];
  if (!Array.isArray(d.quests_claimed)) d.quests_claimed = [];
  if (!d.byLang || typeof d.byLang !== 'object') d.byLang = {};
  return d;
}

export function ensureLangDaily(d, lang) {
  if (!d.byLang) d.byLang = {};
  if (!d.byLang[lang]) d.byLang[lang] = blankLangDaily();
  const ld = d.byLang[lang];
  const b = blankLangDaily();
  for (const k of Object.keys(b)) if (ld[k] === undefined) ld[k] = b[k];
  if (!ld.ratings) ld.ratings = { again: 0, good: 0, easy: 0 };
  return ld;
}

export function getDaily(day = todayKey()) {
  return state.daily[day] || null;
}

function markStudyInternal(st, day) {
  const p = st.profile;
  if (p.lastStudyDay === day) return null;
  if (p.lastStudyDay && p.lastStudyDay === addDays(day, -1)) p.streak = (p.streak || 0) + 1;
  else p.streak = 1;
  p.lastStudyDay = day;
  // 7일 연속 달성마다 스트릭 프리즈 1개 지급(최대 2개 보유)
  if (p.streak > 0 && p.streak % 7 === 0) {
    const g = st.gamification;
    if ((g.streakFreeze || 0) < 2) {
      g.streakFreeze = (g.streakFreeze || 0) + 1;
      return { type: 'freeze', msg: `🧊 ${p.streak}일 연속! 스트릭 프리즈 1개 획득` };
    }
  }
  return null;
}

export function markStudy(day = todayKey()) {
  let events = [];
  commit((st) => { const ev = markStudyInternal(st, day); if (ev) events.push(ev); events = events.concat(evaluateGamification(st)); });
  celebrate(events);
}

/**
 * 하루라도 빠졌을 때 스트릭 프리즈를 자동 사용해 연속일을 지킨다.
 * 부팅/오늘 화면에서 한 번 호출. 결과를 반환(사용했으면 {used, preserved}).
 */
export function syncStreak(today = todayKey()) {
  if (!state) return null;
  const p = state.profile, g = state.gamification;
  if (!p.lastStudyDay || p.lastStudyDay >= today) return null;
  const gap = diffDays(p.lastStudyDay, today);
  if (gap <= 1) return null;
  const missed = gap - 1;
  const used = [];
  for (let i = 1; i <= missed; i++) {
    const d = addDays(p.lastStudyDay, i);
    if (g.streakFreeze > 0 && !g.freezeUsed.includes(d)) {
      g.streakFreeze -= 1; g.freezeUsed.push(d); used.push(d);
    } else break;
  }
  if (!used.length) return null;
  const preserved = used.length === missed;
  if (preserved) p.lastStudyDay = addDays(today, -1); // 내일 학습하면 연속일 이어짐
  commit((st) => { evaluateGamification(st); });
  return { used, preserved };
}

export function addXp(n, day = todayKey(), lang = activeLang()) {
  let out = 0;
  commit((st) => {
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, lang);
    d.xp += n; ld.xp += n;
    st.gamification.xp += n;
    const ev = evaluateGamification(st);
    celebrate(ev);
    out = d.xp;
  });
  return out;
}

/* ---------- gamification 내부 ---------- */
function addLangStudied(g, lang) {
  if (lang && LANG_CODES.includes(lang) && !g.counters.langsStudied.includes(lang)) g.counters.langsStudied.push(lang);
}

function evaluateGamification(st) {
  const g = st.gamification;
  const events = [];
  if (!g) return events;
  const lv = levelForXp(g.xp);
  if (lv.level > (g.level || 1)) {
    g.level = lv.level;
    events.push({ type: 'level', msg: `⬆️ Lv.${lv.level} ${lv.title} 달성!` });
  } else {
    g.level = lv.level;
  }
  const streak = st.profile.streak || 0;
  for (const b of BADGES) {
    if (!g.badges.includes(b.id) && b.test(g, st)) {
      g.badges.push(b.id);
      g.badgeDates[b.id] = todayKey();
      events.push({ type: 'badge', msg: `🏆 배지 획득: ${b.name}` });
    }
  }
  for (const it of ITEMS) {
    if (!g.unlockedItems.includes(it.id) && itemUnlocked(it, g, streak)) {
      g.unlockedItems.push(it.id);
      events.push({ type: 'item', msg: `✨ 코스튬 해금: ${it.name}` });
    }
  }
  if (!g.unlockedItems.includes(g.equippedItem)) g.equippedItem = 'moon_beret';
  return events;
}

function celebrate(events) {
  const msgs = (events || []).filter((e) => e && e.msg).map((e) => e.msg);
  if (msgs.length) toast(msgs.slice(0, 3).join(' · '), { ms: 3600 });
}

export function refreshGamification() {
  let events = [];
  commit((st) => { events = evaluateGamification(st); });
  celebrate(events);
  return events;
}

export function equipItem(itemId) {
  const g = state.gamification;
  if (!g.unlockedItems.includes(itemId)) return false;
  commit((st) => { st.gamification.equippedItem = itemId; });
  return true;
}

export function setActiveLang(lang) {
  if (!LANG_CODES.includes(lang)) return;
  commit((st) => {
    st.profile.lang = lang;
    if (!st.profile.cefrByLang) st.profile.cefrByLang = {};
    st.profile.cefr = st.profile.cefrByLang[lang] || 'A0';
  });
}

/* ---------- 학습 기록 ---------- */
/** 복습 1장 채점 → FSRS 갱신 + daily/언어별/xp/streak/게이미피케이션 기록 */
export function recordReview(cardId, rating, opts = {}) {
  const day = opts.day || todayKey();
  let nextFsrs = null;
  let events = [];
  commit((st) => {
    const card = st.vocab.find((c) => c.id === cardId);
    if (!card) return;
    const lang = card.lang || 'de';
    const wasNew = !card.fsrs.last_review;
    const wasMistake = isMistakeToday(card.fsrs, day);
    card.fsrs = grade(card.fsrs, rating, day);
    const d = ensureDaily(st, day);
    const ld = ensureLangDaily(d, lang);
    d.reviews_done += 1; ld.reviews_done += 1;
    if (wasNew) { d.new_done += 1; ld.new_done += 1; }
    addMinutes(d, ld, 0.5);
    d.ratings[rating] = (d.ratings[rating] || 0) + 1;
    ld.ratings[rating] = (ld.ratings[rating] || 0) + 1;
    // v3.0: 세션 인출처럼 보너스 XP를 주고 싶을 때 opts.bonusXp (기본 0 → 기존과 동일 5 XP)
    const gain = 5 + Math.max(0, Math.min(30, Number(opts.bonusXp) || 0));
    d.xp += gain; ld.xp += gain;
    st.gamification.xp += gain;
    const g = st.gamification;
    g.counters.reviews = (g.counters.reviews || 0) + 1;
    if (wasMistake && (rating === 'good' || rating === 'easy')) g.counters.mistakesCleared = (g.counters.mistakesCleared || 0) + 1;
    addLangStudied(g, lang);
    const fe = markStudyInternal(st, day); if (fe) events.push(fe);
    events = events.concat(evaluateGamification(st));
    nextFsrs = card.fsrs;
  });
  celebrate(events);
  return nextFsrs;
}

/** 문장 카드 채점 */
export function recordSentenceReview(sentenceId, rating, day = todayKey()) {
  let events = [];
  commit((st) => {
    const it = st.sentences.find((s) => s.id === sentenceId);
    if (!it) return;
    const lang = it.lang || 'de';
    it.fsrs = grade(it.fsrs, rating, day);
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, lang);
    d.reviews_done += 1; ld.reviews_done += 1;
    addMinutes(d, ld, 0.5);
    d.ratings[rating] = (d.ratings[rating] || 0) + 1; ld.ratings[rating] = (ld.ratings[rating] || 0) + 1;
    d.xp += 3; ld.xp += 3;
    st.gamification.xp += 3;
    addLangStudied(st.gamification, lang);
    const fe = markStudyInternal(st, day); if (fe) events.push(fe);
    events = events.concat(evaluateGamification(st));
  });
  celebrate(events);
}

/** 퀴즈(뜻 4지선다 · 성별) 오답 → FSRS 큐 자동 환류 (즉시 due=오늘) */
export function recordMistake(cardId, note = 'quiz') {
  let hit = null;
  let events = [];
  commit((st) => {
    const card = st.vocab.find((c) => c.id === cardId);
    if (!card) return;
    card.fsrs = applyMistake(card.fsrs, todayKey(), note);
    card.mistakeCount = (card.mistakeCount || 0) + 1;
    hit = card;
  }, { silent: true });
  return hit;
}

/** 퀴즈 1문제 채점 (library.js 퀴즈가 호출) */
export function recordQuizAnswer({ cardId, ok, mode = 'meaning' }) {
  const day = todayKey();
  let events = [];
  commit((st) => {
    const card = st.vocab.find((c) => c.id === cardId);
    const lang = (card && card.lang) || activeLang(st);
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, lang);
    addMinutes(d, ld, 0.4);
    if (!st.quizStats) st.quizStats = { total: 0, right: 0 };
    st.quizStats.total += 1;
    const g = st.gamification;
    g.counters.quizRight = (g.counters.quizRight || 0) + (ok ? 1 : 0);
    if (ok) {
      st.quizStats.right += 1;
      d.xp += 2; ld.xp += 2; st.gamification.xp += 2;
      if (mode === 'gender') g.counters.genderQuizCorrect = (g.counters.genderQuizCorrect || 0) + 1;
      addLangStudied(g, lang);
      const fe = markStudyInternal(st, day); if (fe) events.push(fe);
      events = events.concat(evaluateGamification(st));
    } else if (card) {
      card.fsrs = applyMistake(card.fsrs, day, 'quiz');
      card.mistakeCount = (card.mistakeCount || 0) + 1;
    }
  });
  celebrate(events);
}

/** 독일어 문법·격변화 드릴 1문제: 정답 +8 XP, 오답은 카드 오늘 복습 큐로 환류 */
export function recordGrammarAnswer({ correct, cardId, mode = 'case' }) {
  const day = todayKey();
  let events = [];
  commit((st) => {
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, 'de');
    d.grammar_done += 1; ld.grammar_done += 1;
    addMinutes(d, ld, 0.5);
    const g = st.gamification;
    addLangStudied(g, 'de');
    if (correct) {
      d.grammar_correct += 1; ld.grammar_correct += 1;
      d.xp += 8; ld.xp += 8; g.xp += 8;
      g.counters.grammarCorrect = (g.counters.grammarCorrect || 0) + 1;
      const fe = markStudyInternal(st, day); if (fe) events.push(fe);
      events = events.concat(evaluateGamification(st));
    } else if (cardId) {
      const card = st.vocab.find((c) => c.id === cardId);
      if (card) {
        card.fsrs = applyMistake(card.fsrs, day, 'grammar:' + mode);
        card.mistakeCount = (card.mistakeCount || 0) + 1;
      }
    }
  });
  celebrate(events);
  return events;
}

/** 쉐도잉 1회 완료 +10 XP */
export function recordShadowing({ lang = activeLang(), lineId = '' } = {}) {
  const day = todayKey();
  let events = [];
  commit((st) => {
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, lang);
    d.shadowing_done += 1; ld.shadowing_done += 1;
    addMinutes(d, ld, 1);
    d.xp += 10; ld.xp += 10; st.gamification.xp += 10;
    const g = st.gamification;
    g.counters.shadowing = (g.counters.shadowing || 0) + 1;
    addLangStudied(g, lang);
    const fe = markStudyInternal(st, day); if (fe) events.push(fe);
    events = events.concat(evaluateGamification(st));
  });
  celebrate(events);
  return events;
}

/**
 * v2.2 — Drops식 5분 스와이프 미니게임 1장 채점
 *  - 알아요(knows): 2 XP + 콤보 보너스(3콤보마다 +1, 최대 +5)
 *  - 몰라요: 해당 카드를 오늘 복습 큐로 즉시 환류(applyMistake 'drops')
 */
export function recordDropsAnswer({ cardId, knows = false, combo = 1 } = {}) {
  const day = todayKey();
  let events = [];
  let gained = 0;
  commit((st) => {
    const card = st.vocab.find((c) => c.id === cardId);
    if (!card) return;
    const lang = card.lang || 'de';
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, lang);
    d.drops_done += 1; ld.drops_done += 1;
    addMinutes(d, ld, 0.25);
    const g = st.gamification;
    g.counters.dropsDone = (g.counters.dropsDone || 0) + 1;
    const c = Math.max(0, Number(combo) || 0);
    g.counters.comboMax = Math.max(g.counters.comboMax || 0, c);
    d.combo_max = Math.max(d.combo_max || 0, c);
    if (knows) {
      const bonus = Math.min(5, Math.floor(c / 3));
      gained = 2 + bonus;
      d.drops_known += 1; ld.drops_known += 1;
      d.xp += gained; ld.xp += gained; g.xp += gained;
      g.counters.dropsKnown = (g.counters.dropsKnown || 0) + 1;
    } else {
      if (!card.fsrs) card.fsrs = newFsrs(day);
      card.fsrs = applyMistake(card.fsrs, day, 'drops');
      card.mistakeCount = (card.mistakeCount || 0) + 1;
    }
    addLangStudied(g, lang);
    const fe = markStudyInternal(st, day); if (fe) events.push(fe);
    events = events.concat(evaluateGamification(st));
  });
  celebrate(events);
  return gained;
}

/**
 * v2.2 — Clozemaster식 문맥 빈칸(Cloze) 드릴 1문제
 *  - 정답 +5 XP · 오답은 해당 단어 카드를 오늘 복습 큐로 환류(applyMistake 'cloze')
 */
export function recordClozeAnswer({ sentenceId = '', cardId = null, correct = false, lang = activeLang() } = {}) {
  const day = todayKey();
  let events = [];
  commit((st) => {
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, lang);
    d.cloze_done += 1; ld.cloze_done += 1;
    addMinutes(d, ld, 0.5);
    const g = st.gamification;
    g.counters.clozeDone = (g.counters.clozeDone || 0) + 1;
    if (correct) {
      d.cloze_correct += 1; ld.cloze_correct += 1;
      d.xp += 5; ld.xp += 5; g.xp += 5;
      g.counters.clozeCorrect = (g.counters.clozeCorrect || 0) + 1;
    } else if (cardId) {
      const card = st.vocab.find((c) => c.id === cardId);
      if (card) {
        if (!card.fsrs) card.fsrs = newFsrs(day);
        card.fsrs = applyMistake(card.fsrs, day, 'cloze');
        card.mistakeCount = (card.mistakeCount || 0) + 1;
      }
    }
    addLangStudied(g, lang);
    const fe = markStudyInternal(st, day); if (fe) events.push(fe);
    events = events.concat(evaluateGamification(st));
  });
  celebrate(events);
}

/**
 * v2.2 — Babbel/Busuu식 받아쓰기(Dictation) 1문장
 *  - 정답 +8 XP · 유사도 80% 이상 부분 점수 +4 XP
 */
export function recordDictation({ sentenceId = '', correct = false, similarity = 0, mode = 'chips', lang = activeLang() } = {}) {
  const day = todayKey();
  let events = [];
  let gained = 0;
  commit((st) => {
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, lang);
    d.dictation_done += 1; ld.dictation_done += 1;
    addMinutes(d, ld, 0.75);
    const g = st.gamification;
    g.counters.dictationDone = (g.counters.dictationDone || 0) + 1;
    if (correct) {
      gained = 8;
      d.dictation_correct += 1; ld.dictation_correct += 1;
      g.counters.dictationCorrect = (g.counters.dictationCorrect || 0) + 1;
    } else if (similarity >= 0.8) {
      gained = 4;
    }
    if (gained) { d.xp += gained; ld.xp += gained; g.xp += gained; }
    addLangStudied(g, lang);
    const fe = markStudyInternal(st, day); if (fe) events.push(fe);
    events = events.concat(evaluateGamification(st));
  });
  celebrate(events);
  return gained;
}

/**
 * v2.2 — 병렬 읽기 리더: 한 편 읽기 완료 +12 XP (같은 날 중복 지급 없음)
 */
export function recordReading({ storyId = '', lang = activeLang(), minutes = 2 } = {}) {
  const day = todayKey();
  let events = [];
  let gained = 0;
  commit((st) => {
    if (!st.readingDone || typeof st.readingDone !== 'object') st.readingDone = {};
    if (!st.planner) st.planner = { manual: {} };
    const firstToday = st.readingDone[storyId] !== day;
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, lang);
    if (firstToday) {
      st.readingDone[storyId] = day;
      d.reading_done += 1; ld.reading_done += 1;
      addMinutes(d, ld, Number(minutes) || 2);
      gained = 12;
      d.xp += 12; ld.xp += 12; st.gamification.xp += 12;
      st.gamification.counters.readingDone = (st.gamification.counters.readingDone || 0) + 1;
    }
    addLangStudied(st.gamification, lang);
    if (firstToday) { const fe = markStudyInternal(st, day); if (fe) events.push(fe); }
    events = events.concat(evaluateGamification(st));
  });
  celebrate(events);
  return gained;
}

/** v2.2 — 하루 목표 시간 변경 (10 / 20 / 30분 등) */
export function setDailyGoal(min) {
  const m = Math.max(5, Math.min(120, Number(min) || 10));
  commit((st) => { st.profile.dailyMin = m; });
  return m;
}

/** v2.2 — 마일스톤 수동 체크 토글 */
export function toggleMilestone(id) {
  let on = false;
  commit((st) => {
    if (!st.planner) st.planner = { manual: {} };
    if (!st.planner.manual) st.planner.manual = {};
    if (st.planner.manual[id]) { delete st.planner.manual[id]; on = false; }
    else { st.planner.manual[id] = todayKey(); on = true; }
  });
  return on;
}

/** 일일 미션 보상 받기 */
export function claimQuest(questId, day = todayKey()) {
  let events = [];
  let ok = false;
  commit((st) => {
    const d = ensureDaily(st, day);
    const list = questsForDay(st, day);
    const q = list.find((x) => x.id === questId);
    if (!q || !q.done || q.claimed) return;
    d.quests_claimed.push(questId);
    const ld = ensureLangDaily(d, activeLang(st));
    d.xp += q.bonus; ld.xp += q.bonus; st.gamification.xp += q.bonus;
    events.push({ type: 'quest', msg: `✅ 미션 완료: ${q.title} (+${q.bonus} XP)` });
    ok = true;
    const allClaimed = questsForDay(st, day).every((x) => x.claimed);
    if (allClaimed && !d.quests_all_bonus) {
      d.quests_all_bonus = true;
      d.xp += ALL_QUESTS_BONUS; ld.xp += ALL_QUESTS_BONUS; st.gamification.xp += ALL_QUESTS_BONUS;
      events.push({ type: 'quest', msg: `🎁 오늘 미션 올클리어! (+${ALL_QUESTS_BONUS} XP)` });
    }
    const fe = markStudyInternal(st, day); if (fe) events.push(fe);
    events = events.concat(evaluateGamification(st));
  });
  if (ok) celebrate(events);
  return ok ? events : null;
}

/** 레슨 완료 체크 */
export function toggleLesson(trackId, no, done) {
  const day = todayKey();
  let events = [];
  commit((st) => {
    const track = st.tracks.find((t) => t.id === trackId);
    const lang = (track && track.lang) || activeLang(st);
    const key = trackId + ':' + no;
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, lang);
    if (done) {
      st.lessonProgress[key] = { done: true, doneAt: new Date().toISOString() };
      if (!d.lesson_ids.includes(key)) d.lesson_ids.push(key);
      const firstToday = !d.lesson_done;
      d.lesson_done = true; ld.lesson_done = true;
      addLangStudied(st.gamification, lang);
      if (firstToday) {
        d.xp += 15; ld.xp += 15; st.gamification.xp += 15;
        st.gamification.counters.lessonsDone = (st.gamification.counters.lessonsDone || 0) + 1;
      }
      const fe = markStudyInternal(st, day); if (fe) events.push(fe);
      events = events.concat(evaluateGamification(st));
    } else {
      delete st.lessonProgress[key];
      d.lesson_ids = d.lesson_ids.filter((k) => k !== key);
      d.lesson_done = d.lesson_ids.length > 0;
      const stillLang = d.lesson_ids.some((k) => {
        const t = st.tracks.find((x) => x.id === k.split(':')[0]);
        return ((t && t.lang) || 'de') === lang;
      });
      ld.lesson_done = stillLang;
    }
  });
  celebrate(events);
}

/** 역할극 1회 완료 저장 */
export function saveAttempt(attempt) {
  const day = todayKey();
  let events = [];
  commit((st) => {
    st.attempts.unshift({ ...attempt, id: 'att-' + Date.now(), date: day, savedAt: new Date().toISOString() });
    if (st.attempts.length > 200) st.attempts.length = 200;
    const sc = st.scenarios.find((s) => s.id === attempt.scenario_id);
    const lang = (sc && sc.lang) || 'de';
    const domain = sc && sc.domain;
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, lang);
    d.output_done = true; ld.output_done = true;
    d.speaking_done = (d.speaking_done || 0) + 1; ld.speaking_done = (ld.speaking_done || 0) + 1;
    d.xp += 15; ld.xp += 15; st.gamification.xp += 15;
    const addMin = Math.max(1, Math.round((attempt.seconds || 60) / 60));
    d.minutes = (d.minutes || 0) + addMin; ld.minutes = (ld.minutes || 0) + addMin;
    const g = st.gamification;
    g.counters.roleplayDone = (g.counters.roleplayDone || 0) + 1;
    if (domain === 'job') g.counters.whvDone = (g.counters.whvDone || 0) + 1;
    if (domain === 'study') g.counters.studyDone = (g.counters.studyDone || 0) + 1;
    if (domain === 'freelance') g.counters.freelanceDone = (g.counters.freelanceDone || 0) + 1;
    addLangStudied(g, lang);
    const fe = markStudyInternal(st, day); if (fe) events.push(fe);
    events = events.concat(evaluateGamification(st));
  });
  celebrate(events);
}

/** 내 카드 일괄 추가 (문장 마이닝) — +6 XP/장 */
export function addUserCards(list, opts = {}) {
  const createdAll = [];
  let events = [];
  const day = opts.day || todayKey();
  commit((st) => {
    const now = Date.now();
    (list || []).forEach((card, i) => {
      if (!card || !card.headword || !card.meaning_ko) return;
      const lang = card.lang || activeLang(st);
      const id = 'usr-' + now.toString(36) + '-' + i;
      const fsrs = newFsrs(day);
      if (opts.queueToday) { fsrs.due = day; }
      const created = {
        id, lang, headword: card.headword, article: card.article || '', plural: card.plural || '',
        pos: card.pos || 'phrase', gender_rule: '', cefr: card.cefr || (st.profile.cefrByLang && st.profile.cefrByLang[lang]) || 'A0', meaning_ko: card.meaning_ko,
        example_de: card.example_de || '', example_ko: card.example_ko || '',
        source_id: 'src_user', source_url: card.source_url || '',
        tags: card.tags && card.tags.length ? card.tags : ['내가 추가'], audio_key: null,
        mistakeCount: 0, fsrs, created_at: new Date().toISOString(), mined: true,
        forceToday: !!opts.queueToday, ...(card.roman ? { roman: card.roman } : {})
      };
      st.vocab.unshift(created);
      createdAll.push(created);
    });
    const n = createdAll.length;
    if (!n) return;
    const lang = createdAll[0].lang;
    const d = ensureDaily(st, day); const ld = ensureLangDaily(d, lang);
    d.mining_done += n; ld.mining_done += n;
    addMinutes(d, ld, 0.25 * n);
    d.xp += 6 * n; ld.xp += 6 * n;
    const g = st.gamification;
    g.xp += 6 * n;
    g.counters.miningCards = (g.counters.miningCards || 0) + n;
    addLangStudied(g, lang);
    const fe = markStudyInternal(st, day); if (fe) events.push(fe);
    events = events.concat(evaluateGamification(st));
  });
  celebrate(events);
  return createdAll;
}

/** 내 카드 추가 (단건 — 호환) */
export function addUserCard(card) {
  const arr = addUserCards([card], { queueToday: card.queueToday !== false });
  return arr[0] || null;
}

/** 내 문장 카드 추가 */
export function addUserSentence(sentence) {
  let created = null;
  commit((st) => {
    const id = 'usr-sen-' + Date.now().toString(36);
    created = {
      id, kind: 'mine', lang: sentence.lang || activeLang(st), text: sentence.text, text_ko: sentence.text_ko || '',
      target_word: sentence.target_word || '', tip: sentence.tip || '', cefr: sentence.cefr || (st.profile.cefrByLang && st.profile.cefrByLang[sentence.lang || activeLang(st)]) || 'A0',
      tags: sentence.tags || ['문장 마이닝'], source_id: 'src_user', source_url: sentence.source_url || '',
      audio_key: null, fsrs: newFsrs(todayKey()), created_at: new Date().toISOString()
    };
    if (sentence.roman) created.roman = sentence.roman;
    st.sentences.unshift(created);
  });
  return created;
}

/* ---------- backup ---------- */
export function buildBackup() {
  return {
    app: APP_ID,
    backup_version: STATE_VERSION,
    app_version: APP_VERSION,
    exported_at: new Date().toISOString(),
    entities: state
  };
}

export function exportBackupText() {
  return JSON.stringify(buildBackup(), null, 1);
}

export function parseBackup(text) {
  let obj;
  try { obj = JSON.parse(text); } catch (e) { throw new Error('JSON 파일을 읽을 수 없어요.'); }
  let st = obj && obj.entities ? obj.entities : obj;
  if (!st || typeof st !== 'object' || !Array.isArray(st.vocab)) {
    throw new Error('이 앱의 백업 JSON이 아니에요 (vocab 데이터 없음).');
  }
  if (obj && obj.app && obj.app !== APP_ID) throw new Error('다른 앱의 백업 파일이에요.');
  st = migrate(st);
  if (!st) throw new Error('백업 내용이 비어 있어요.');
  return st;
}

export async function importBackup(text) {
  const next = parseBackup(text);
  state = next;
  await saveNow();
  emit();
  return state;
}

/* ---------- derived stats ---------- */
export function dueCounts(st = state, day = todayKey(), lang = null, level = null) {
  let pool = lang ? st.vocab.filter((c) => (c.lang || 'de') === lang) : st.vocab;
  if (level) {
    const want = String(level).toUpperCase();
    pool = pool.filter((c) => String(c.cefr || 'A1').toUpperCase() === want);
  }
  const dueLearning = pool.filter((c) => c.fsrs.last_review && c.fsrs.due <= day);
  const newCards = pool.filter((c) => !c.fsrs.last_review);
  let newDoneToday = 0;
  if (lang) {
    const d = st.daily[day];
    newDoneToday = (d && d.byLang && d.byLang[lang] && d.byLang[lang].new_done) || 0;
  } else {
    newDoneToday = (st.daily[day] && st.daily[day].new_done) || 0;
  }
  const newLeft = Math.max(0, Math.min((st.profile.settings.newPerDay || 5) - newDoneToday, newCards.length));
  return { dueLearning: dueLearning.length, newCards: newCards.length, newLeft, totalDue: dueLearning.length + newLeft };
}

export function weekKeys(endDay = todayKey(), n = 7) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(addDays(endDay, -i));
  return out;
}

/** 이번 주(월~일) 키 7개 */
export function thisWeekKeys(day = todayKey()) {
  const d = new Date(day + 'T00:00:00');
  const dow = (d.getDay() + 6) % 7; // Mon=0
  const monday = addDays(day, -dow);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/**
 * 주간 리포트 — lang을 주면 그 언어 기록만, 생략하면 전체 합산.
 */
export function weeklyReport(st = state, day = todayKey(), lang = null) {
  const keys = thisWeekKeys(day);
  const rep = {
    keys, lang: lang || 'all', reviews: 0, newDone: 0, ratings: { again: 0, good: 0, easy: 0 }, xp: 0,
    lessons: 0, speaking: 0, studyDays: 0, perDay: [], weekDueAgain: []
  };
  let total = 0, right = 0;
  for (const k of keys) {
    const d = st.daily[k];
    let src = null;
    if (d) src = lang ? ensureLangDaily(d, lang) : d;
    const reviews = src ? (src.reviews_done || 0) : 0;
    const xp = src ? (src.xp || 0) : 0;
    rep.perDay.push({ day: k, xp, reviews });
    if (!src) continue;
    rep.reviews += src.reviews_done || 0;
    rep.newDone += src.new_done || 0;
    rep.xp += src.xp || 0;
    if (lang) {
      rep.lessons += src.lesson_done ? 1 : 0;
      rep.speaking += src.speaking_done || 0;
      if ((src.reviews_done || 0) > 0 || (src.grammar_done || 0) > 0 || (src.shadowing_done || 0) > 0 || src.lesson_done || src.output_done) rep.studyDays += 1;
    } else {
      rep.lessons += (d.lesson_ids || []).length;
      rep.speaking += d.speaking_done || 0;
      if ((d.reviews_done || 0) > 0 || d.lesson_done || d.output_done) rep.studyDays += 1;
    }
    rep.ratings.again += (src.ratings && src.ratings.again) || 0;
    rep.ratings.good += (src.ratings && src.ratings.good) || 0;
    rep.ratings.easy += (src.ratings && src.ratings.easy) || 0;
    total += ((src.ratings && src.ratings.again) || 0) + ((src.ratings && src.ratings.good) || 0) + ((src.ratings && src.ratings.easy) || 0);
    right += ((src.ratings && src.ratings.good) || 0) + ((src.ratings && src.ratings.easy) || 0);
  }
  rep.total = total; rep.right = right;
  rep.rate = total ? Math.round((right / total) * 100) : 0;
  // 이번 주 Again이 난 카드 id 모으기
  const ids = new Set();
  for (const c of st.vocab) {
    if (lang && (c.lang || 'de') !== lang) continue;
    for (const h of (c.fsrs.history || [])) {
      if (keys.includes(h.d) && h.r === 'again') { ids.add(c.id); break; }
    }
  }
  rep.weekDueAgain = [...ids];
  return rep;
}

/** 언어별 이번 주 요약 (나 탭) */
export function langWeekSummary(st = state, day = todayKey()) {
  return LANG_CODES.map((lang) => {
    const r = weeklyReport(st, day, lang);
    return { lang, xp: r.xp, reviews: r.reviews, score: r.xp + r.reviews };
  });
}

/* ---------- 문법 드릴 통계 ---------- */
export function grammarStats(st = state) {
  const g = st.gamification || {};
  let total = 12 + 12 + 10;
  try {
    if (seed && seed.grammar && seed.grammar.drills) {
      total = Object.values(seed.grammar.drills).reduce((n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0);
    }
  } catch (e) { /* fallback */ }
  return { correct: (g.counters && g.counters.grammarCorrect) || 0, totalItems: total };
}

export { grade, newFsrs, LEVELS, BADGES, ITEMS, QUEST_DEFS, levelForXp, badgeById, itemById, questsForDay, itemUnlocked };
