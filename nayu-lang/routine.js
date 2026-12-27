/* ============================================================
 * routine.js — v3.0 DeutschAtelier Edition
 *  주 16시간 루틴 트래커 · 타이머 · D-day 목표일 · 오늘의 10분 체크리스트 · Mein Muster 인사이트
 * ------------------------------------------------------------
 *  상태는 state.routine / state.goals 에 저장된다(store.js migrate에서 자동 생성).
 *  - state.routine: { startDate, weekGoalH, logs:[{id,day,cat,minutes,at,note}], activeTimer:{cat,startedAt}|null, manual:{day:{review,lesson,speak}} }
 *  - state.goals:   { de:{a1,c1}, en:{a1,c1}, fr:{a1,c1}, zh:{a1,c1} }
 *  기존 localStorage 키(nayu.lang.v2.state)와 학습 기록은 건드리지 않는다.
 * ============================================================ */
import { commit, thisWeekKeys, dueCounts } from './store.js';
import { todayKey, addDays, diffDays, parseDayKey } from './fsrs.js';
import { dayMinutes } from './stats.js';

export const ROUTINE_CATS = [
  { id: 'skeleton', label: '뼈대 (문법·어휘)', short: '뼈대', hours: 6, icon: '📐' },
  { id: 'speak', label: '강제 말하기', short: '말하기', hours: 5, icon: '🗣️' },
  { id: 'media', label: '미디어', short: '미디어', hours: 3, icon: '🎬' },
  { id: 'listening', label: '리스닝·쉐도잉', short: '리스닝', hours: 2, icon: '🎧' }
];

export const WEEK_GOAL_H = 16;
export const GOAL_DEFAULTS = { a1: '2027-02-28', c1: '2027-09-01' };
export const DAY_GOAL_MIN = Math.round((WEEK_GOAL_H * 60) / 6); // 160분 (주 6일 × 2시간 40분)
export const LANG_GOAL_CODES = ['de', 'en', 'fr', 'zh'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isDateKey(v) {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function freshRoutine() {
  return {
    startDate: '2027-01-04',
    weekGoalH: WEEK_GOAL_H,
    logs: [],
    activeTimer: null,
    manual: {}
  };
}

export function freshGoals() {
  const out = {};
  for (const code of LANG_GOAL_CODES) out[code] = { ...GOAL_DEFAULTS };
  return out;
}

export function normalizeRoutine(r) {
  const base = freshRoutine();
  if (!r || typeof r !== 'object') return base;
  const out = { ...base, ...r };
  if (!isDateKey(out.startDate)) out.startDate = base.startDate;
  out.weekGoalH = Number(out.weekGoalH) > 0 ? Number(out.weekGoalH) : WEEK_GOAL_H;
  if (!Array.isArray(out.logs)) out.logs = [];
  out.logs = out.logs
    .filter((l) => l && typeof l === 'object' && isDateKey(l.day) && ROUTINE_CATS.some((c) => c.id === l.cat))
    .map((l) => ({
      id: String(l.id || ('log-' + Math.random().toString(36).slice(2, 9))),
      day: l.day,
      cat: l.cat,
      minutes: Math.max(0, Number(l.minutes) || 0),
      at: l.at || (l.day + 'T09:00:00.000Z'),
      note: String(l.note || '').slice(0, 60)
    }))
    .filter((l) => l.minutes > 0);
  if (!out.manual || typeof out.manual !== 'object') out.manual = {};
  if (out.activeTimer && (!out.activeTimer.cat || !out.activeTimer.startedAt || !ROUTINE_CATS.some((c) => c.id === out.activeTimer.cat))) out.activeTimer = null;
  return out;
}

export function normalizeGoals(g) {
  const base = freshGoals();
  if (!g || typeof g !== 'object') return base;
  for (const code of LANG_GOAL_CODES) {
    const v = g[code] && typeof g[code] === 'object' ? g[code] : {};
    base[code] = {
      a1: isDateKey(v.a1) ? v.a1 : GOAL_DEFAULTS.a1,
      c1: isDateKey(v.c1) ? v.c1 : GOAL_DEFAULTS.c1
    };
  }
  return base;
}

export function catInfo(id) {
  return ROUTINE_CATS.find((c) => c.id === id) || ROUTINE_CATS[0];
}

export function fmtHM(min) {
  const m = Math.round(Number(min) || 0);
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}시간 ${r}분` : `${h}시간`;
}

export function formatClock(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}

export function timerElapsedMs(routine, now = Date.now()) {
  const t = routine && routine.activeTimer;
  if (!t) return 0;
  return Math.max(0, now - Number(t.startedAt || now));
}

/* ---------- 주간 집계 ---------- */
export function routineWeek(state, today = todayKey()) {
  const r = normalizeRoutine(state && state.routine);
  const keys = thisWeekKeys(today);
  const goalMin = (Number(r.weekGoalH) || WEEK_GOAL_H) * 60;
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const perDay = keys.map((day) => {
    const appMin = dayMinutes((state.daily || {})[day]);
    let logMin = 0;
    let logCount = 0;
    for (const l of r.logs) {
      if (l.day === day) { logMin += l.minutes; logCount += 1; }
    }
    const totalMin = Math.round((appMin + Math.max(logMin, 0)) * 10) / 10;
    const dt = parseDayKey(day);
    return {
      day,
      short: WD[dt.getDay()],
      appMin: Math.round(appMin * 10) / 10,
      logMin: Math.round(logMin * 10) / 10,
      logCount,
      totalMin,
      isToday: day === today,
      future: day > today
    };
  });
  const totalMin = Math.round(perDay.reduce((n, d) => n + d.totalMin, 0) * 10) / 10;
  const appMin = Math.round(perDay.reduce((n, d) => n + d.appMin, 0) * 10) / 10;
  const logMin = Math.round(perDay.reduce((n, d) => n + d.logMin, 0) * 10) / 10;
  const byCat = {};
  for (const c of ROUTINE_CATS) byCat[c.id] = 0;
  let sessions = 0;
  let weekLogs = [];
  for (const l of r.logs) {
    if (!keys.includes(l.day)) continue;
    byCat[l.cat] = Math.round(((byCat[l.cat] || 0) + l.minutes) * 10) / 10;
    sessions += 1;
    weekLogs.push(l);
  }
  const pct = goalMin ? Math.min(100, Math.round((totalMin / goalMin) * 100)) : 0;
  const activeDays = perDay.filter((d) => d.totalMin > 0).length;
  return {
    keys, perDay, totalMin, appMin, logMin, goalMin, goalH: goalMin / 60,
    pct, byCat, sessions, activeDays, weekLogs,
    dayGoalMin: Math.round(goalMin / 6),
    startDate: r.startDate
  };
}

/* ---------- 오늘의 10분 체크리스트 (자동 판정 + 수동 체크) ---------- */
export function checklist(state, today = todayKey(), lang = null) {
  const cur = lang || (state.profile && state.profile.lang) || 'de';
  const d = (state.daily && state.daily[today]) || null;
  const ld = d && d.byLang && d.byLang[cur] ? d.byLang[cur] : null;
  const r = normalizeRoutine(state.routine);
  const manual = (r.manual && r.manual[today]) || {};
  const dc = dueCounts(state, today, cur);
  const autoReview = !!((ld && ld.reviews_done > 0) || (d && d.reviews_done > 0 && (!d.byLang || !Object.keys(d.byLang).length)));
  const autoLesson = !!((ld && ld.lesson_done) || (d && d.lesson_done && cur === 'de'));
  const autoSpeak = !!((ld && (ld.output_done || (ld.shadowing_done || 0) > 0)) || (d && (d.output_done || (d.shadowing_done || 0) > 0) && cur === 'de'));
  const items = [
    {
      id: 'review', title: '복습 카드',
      sub: dc.totalDue ? `오늘 대기 ${dc.totalDue}장` : '대기 없음 — 약한 단어 가볍게',
      auto: autoReview, done: autoReview || !!manual.review, hash: '#/review'
    },
    {
      id: 'lesson', title: '레슨 1개',
      sub: '새 패턴 하나만 깊게',
      auto: autoLesson, done: autoLesson || !!manual.lesson, hash: '#/learn'
    },
    {
      id: 'speak', title: '말하기 1개',
      sub: '소리 내어 말해야 내 것',
      auto: autoSpeak, done: autoSpeak || !!manual.speak, hash: '#/speak'
    }
  ];
  return { items, done: items.filter((i) => i.done).length, total: 3 };
}

export function toggleManualCheck(id) {
  if (!['review', 'lesson', 'speak'].includes(id)) return null;
  let now = false;
  commit((st) => {
    if (!st.routine) st.routine = freshRoutine();
    const r = st.routine;
    if (!r.manual || typeof r.manual !== 'object') r.manual = {};
    const day = todayKey();
    if (!r.manual[day]) r.manual[day] = {};
    if (r.manual[day][id]) { delete r.manual[day][id]; now = false; }
    else { r.manual[day][id] = true; now = true; }
  });
  return now;
}

/* ---------- 주 16시간 루틴: 로그 · 타이머 ---------- */
export function addRoutineLog(cat, minutes, note = '', day = todayKey()) {
  const c = catInfo(cat);
  const m = Math.max(1, Math.min(600, Number(minutes) || 0));
  if (!Number.isFinite(m) || m <= 0) return null;
  let log = null;
  commit((st) => {
    if (!st.routine) st.routine = freshRoutine();
    const r = st.routine;
    if (!Array.isArray(r.logs)) r.logs = [];
    const now = new Date();
    log = {
      id: 'log-' + now.getTime().toString(36) + '-' + Math.floor(Math.random() * 900 + 100),
      day: isDateKey(day) ? day : todayKey(),
      cat: c.id,
      minutes: Math.round(m * 10) / 10,
      at: now.toISOString(),
      note: String(note || '').slice(0, 60)
    };
    r.logs.unshift(log);
    if (r.logs.length > 400) r.logs.length = 400;
  });
  return log;
}

export function deleteRoutineLog(id) {
  let removed = false;
  commit((st) => {
    const r = st.routine;
    if (!r || !Array.isArray(r.logs)) return;
    const before = r.logs.length;
    r.logs = r.logs.filter((l) => l.id !== id);
    removed = r.logs.length < before;
  });
  return removed;
}

export function startTimer(cat) {
  const c = catInfo(cat);
  if (!ROUTINE_CATS.some((x) => x.id === c.id)) return false;
  let ok = false;
  commit((st) => {
    if (!st.routine) st.routine = freshRoutine();
    if (st.routine.activeTimer) return;
    st.routine.activeTimer = { cat: c.id, startedAt: Date.now() };
    ok = true;
  });
  return ok;
}

export function cancelTimer() {
  commit((st) => {
    if (st.routine) st.routine.activeTimer = null;
  });
}

export function stopTimer() {
  let result = null;
  commit((st) => {
    const r = st.routine;
    if (!r || !r.activeTimer) return;
    const t = r.activeTimer;
    const ms = Math.max(0, Date.now() - Number(t.startedAt || Date.now()));
    r.activeTimer = null;
    if (ms < 20000) { result = { tooShort: true, ms }; return; }
    const minutes = Math.max(1, Math.round((ms / 60000) * 10) / 10);
    const now = new Date();
    const log = {
      id: 'log-' + now.getTime().toString(36) + '-' + Math.floor(Math.random() * 900 + 100),
      day: todayKey(),
      cat: t.cat,
      minutes,
      at: now.toISOString(),
      note: '타이머'
    };
    if (!Array.isArray(r.logs)) r.logs = [];
    r.logs.unshift(log);
    if (r.logs.length > 400) r.logs.length = 400;
    result = { log };
  });
  return result;
}

export function setRoutineStart(dateStr) {
  if (!isDateKey(dateStr)) return false;
  commit((st) => {
    if (!st.routine) st.routine = freshRoutine();
    st.routine.startDate = dateStr;
  });
  return true;
}

/* ---------- D-day 목표일 ---------- */
export function getGoalDates(state, lang) {
  const g = normalizeGoals(state && state.goals);
  return g[lang] || g.de;
}

export function setGoalDate(lang, key, dateStr) {
  if (!LANG_GOAL_CODES.includes(lang) || !['a1', 'c1'].includes(key) || !isDateKey(dateStr)) return false;
  commit((st) => {
    if (!st.goals) st.goals = freshGoals();
    if (!st.goals[lang]) st.goals[lang] = { ...GOAL_DEFAULTS };
    st.goals[lang][key] = dateStr;
  });
  return true;
}

/** D-day 계산: 양수 = 남은 일, 0 = 오늘, 음수 = 지난 일 */
export function ddayNumber(dateStr, today = todayKey()) {
  if (!isDateKey(dateStr)) return null;
  return diffDays(today, dateStr);
}

export function ddayLabel(dateStr, today = todayKey()) {
  const n = ddayNumber(dateStr, today);
  if (n == null) return '—';
  if (n === 0) return 'D-DAY';
  return n > 0 ? 'D-' + n : 'D+' + Math.abs(n);
}

/* ---------- Mein Muster: 학습 패턴 인사이트 ---------- */
export function musterInsights(state, today = todayKey()) {
  const r = normalizeRoutine(state && state.routine);
  const logs = r.logs || [];
  if (!logs.length) {
    return { empty: true, sessions: 0, summary: '아직 학습 로그가 없어요. 타이머로 한 번 기록하면 시간대·규칙성·지속시간 패턴이 여기 나타나요.' };
  }
  const totalMin = logs.reduce((n, l) => n + l.minutes, 0);
  const sessions = logs.length;
  const avgMin = Math.round(totalMin / sessions);
  const byCat = {};
  for (const c of ROUTINE_CATS) byCat[c.id] = 0;
  const bySlot = { '아침': 0, '오후': 0, '저녁': 0, '밤': 0 };
  const byWeekday = [0, 0, 0, 0, 0, 0, 0];
  const daySet = new Set();
  for (const l of logs) {
    byCat[l.cat] = (byCat[l.cat] || 0) + l.minutes;
    daySet.add(l.day);
    let h = 9;
    try { const dt = new Date(l.at); h = dt.getHours(); } catch (e) { h = 9; }
    if (h >= 5 && h < 12) bySlot['아침'] += l.minutes;
    else if (h >= 12 && h < 17) bySlot['오후'] += l.minutes;
    else if (h >= 17 && h < 22) bySlot['저녁'] += l.minutes;
    else bySlot['밤'] += l.minutes;
    if (isDateKey(l.day)) byWeekday[parseDayKey(l.day).getDay()] += l.minutes;
  }
  const favCatId = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
  const favCat = catInfo(favCatId && favCatId[0]).short;
  const topSlot = Object.entries(bySlot).sort((a, b) => b[1] - a[1])[0];
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const bestDayIdx = byWeekday.indexOf(Math.max(...byWeekday));
  const bestDay = WD[bestDayIdx] + '요일';
  // 연속 기록일: 오늘(또는 어제)부터 거꾸로 기록이 있는 날 세기
  let streak = 0;
  let cursor = daySet.has(today) ? today : (daySet.has(addDays(today, -1)) ? addDays(today, -1) : null);
  while (cursor && daySet.has(cursor)) { streak += 1; cursor = addDays(cursor, -1); }
  // 최근 30일 앱 학습 시간
  let appMin30 = 0;
  for (let i = 0; i < 30; i++) appMin30 += dayMinutes((state.daily || {})[addDays(today, -i)]);
  appMin30 = Math.round(appMin30);
  const recent = logs.slice(0, 5);
  const summary = `${topSlot[0]} 시간대에 ${avgMin}분 안팎으로 ‘${favCat}’ 기록이 가장 많아요. ${bestDay}에 가장 많이 기록했어요.` +
    (appMin30 ? ` 최근 30일 앱 학습 ${fmtHM(appMin30)}.` : '');
  return {
    empty: false, sessions, totalMin: Math.round(totalMin), avgMin, favCat, favCatId: favCatId && favCatId[0],
    timeOfDay: topSlot[0], bestDay, activeDays: daySet.size, streak, appMin30, recent, summary
  };
}
