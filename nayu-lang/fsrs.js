/* ============================================================
 * fsrs.js — FSRS-lite 스케줄러 (순수 ES 모듈 · DOM 의존 없음)
 * ------------------------------------------------------------
 * P0 규칙(2026-12-22 설계서 4장):
 *   Again = 내일(1일) · reps 0으로 리셋, lapses +1
 *   Good  = 1 → 3 → 7 → 14 → 30일 → 이후 직전 간격 × 1.75 (상한 365일)
 *   Easy  = (이번 Good 간격) × 2.5 (최소 2일)
 *   오답(quiz mistake) = 즉시 오늘 due로 환류, reps 0
 * 난이도 D(1~10)와 안정성 S(일)를 함께 기록해 V2에서 ts-fsrs로
 * 그대로 넘길 수 있게 한다. 회상확률 R(t) = 0.9^(t/S).
 * ============================================================ */

export const DAY_MS = 86400000;
export const LADDER = [1, 3, 7, 14, 30];
export const EASY_MULT = 2.5;
export const GROWTH_AFTER_LADDER = 1.75;
export const MAX_INTERVAL = 365;
export const TARGET_RETENTION = 0.9;

const pad2 = (n) => (n < 10 ? '0' + n : '' + n);

/** 로컬 날짜 기준 YYYY-MM-DD */
export function dayKey(d = new Date()) {
  const x = d instanceof Date ? d : new Date(d);
  return x.getFullYear() + '-' + pad2(x.getMonth() + 1) + '-' + pad2(x.getDate());
}

export function todayKey() {
  return dayKey(new Date());
}

/** YYYY-MM-DD → 로컬 자정 Date */
export function parseDayKey(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** 날짜 키에 n일 더하기 */
export function addDays(key, n) {
  const d = parseDayKey(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** toKey - fromKey (일) */
export function diffDays(fromKey, toKey) {
  const a = parseDayKey(fromKey).getTime();
  const b = parseDayKey(toKey).getTime();
  return Math.round((b - a) / DAY_MS);
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round2 = (v) => Math.round(v * 100) / 100;

/** 새 카드의 초기 FSRS 상태 */
export function newFsrs(today = todayKey()) {
  return {
    state: 'new',          // new | review | relearning
    due: today,            // 복습 예정일 (YYYY-MM-DD)
    interval: 0,           // 현재 간격(일)
    reps: 0,               // Good/Easy 연속 성공 횟수 (사다리 인덱스)
    lapses: 0,             // Again 횟수
    difficulty: 5,         // D (1~10)
    stability: 0,          // S (일) — 간격과 같은 근사치
    last_review: null,
    history: []            // [{d, r, i, S, D}] 최근 60개
  };
}

/** 이번에 Good을 눌렀을 때 받게 될 간격(일) */
export function nextGoodInterval(fsrs) {
  const reps = fsrs && Number.isFinite(fsrs.reps) ? fsrs.reps : 0;
  const last = fsrs && Number.isFinite(fsrs.interval) ? fsrs.interval : 0;
  if (reps < LADDER.length) return LADDER[reps];
  return Math.min(MAX_INTERVAL, Math.max(LADDER[LADDER.length - 1] + 1, Math.round((last || 30) * GROWTH_AFTER_LADDER)));
}

/** 버튼에 미리 보여 줄 세 간격 {again, good, easy} */
export function previewIntervals(fsrs) {
  const good = nextGoodInterval(fsrs);
  return { again: 1, good, easy: Math.max(2, Math.round(good * EASY_MULT)) };
}

/**
 * 채점: rating = 'again' | 'good' | 'easy'
 * 원본을 바꾸지 않고 새 fsrs 객체를 반환한다.
 */
export function grade(fsrs, rating, today = todayKey()) {
  const base = fsrs ? { ...fsrs, history: [...(fsrs.history || [])] } : newFsrs(today);
  const good = nextGoodInterval(base);
  let interval, reps = base.reps, lapses = base.lapses, difficulty = base.difficulty, state;

  if (rating === 'again') {
    interval = 1;
    lapses += 1;
    reps = 0;
    difficulty = clamp(difficulty + 1.2, 1, 10);
    state = 'relearning';
  } else if (rating === 'good') {
    interval = good;
    reps += 1;
    difficulty = clamp(difficulty - 0.05, 1, 10);
    state = 'review';
  } else if (rating === 'easy') {
    interval = Math.max(2, Math.round(good * EASY_MULT));
    reps += 1;
    difficulty = clamp(difficulty - 0.4, 1, 10);
    state = 'review';
  } else {
    throw new Error('알 수 없는 rating: ' + rating);
  }

  const stability = interval;
  const due = addDays(today, interval);
  const history = [...base.history, { d: today, r: rating, i: interval, S: stability, D: round2(difficulty) }].slice(-60);

  return {
    ...base,
    state,
    due,
    interval,
    reps,
    lapses,
    difficulty: round2(difficulty),
    stability,
    last_review: today,
    mistake: false,
    history
  };
}

/**
 * 퀴즈 오답 → 복습 큐로 즉시 환류.
 * - due = 오늘 (오늘 큐에 바로 노출, 다음 날까지 밀려도 최상단 유지)
 * - reps = 0 (Good을 누르면 내일부터 다시 1→3→7… 사다리)
 * - mistake 표시는 다음 채점까지 유지
 */
export function applyMistake(fsrs, today = todayKey(), note = 'quiz') {
  const base = fsrs ? { ...fsrs, history: [...(fsrs.history || [])] } : newFsrs(today);
  const history = [...base.history, { d: today, r: 'mistake', i: 0, note }].slice(-60);
  return {
    ...base,
    state: base.last_review ? 'relearning' : 'new',
    due: today,
    reps: 0,
    mistake: true,
    history
  };
}

/** 오늘 복습 대상인가? (미학습 카드는 due=오늘로 시작) */
export function isDue(fsrs, today = todayKey()) {
  if (!fsrs) return true;
  if (!fsrs.last_review) return true;
  return fsrs.due <= today;
}

export function isNew(fsrs) {
  return !fsrs || fsrs.state === 'new' || !fsrs.last_review;
}

/** 지연 일수(오늘 - due). 0이면 오늘 정시. */
export function overdueDays(fsrs, today = todayKey()) {
  if (!fsrs || !fsrs.due) return 0;
  return Math.max(0, diffDays(fsrs.due, today));
}

/** 회상확률 R = 0.9^(t/S) (S=0이면 0) */
export function retrievability(fsrs, today = todayKey()) {
  if (!fsrs || !fsrs.last_review || !fsrs.stability) return 0;
  const t = Math.max(0, diffDays(fsrs.last_review, today));
  return Math.pow(TARGET_RETENTION, t / fsrs.stability);
}

/** 오늘 퀴즈 오답으로 환류된 카드인가? */
export function isMistakeToday(fsrs, today = todayKey()) {
  return !!fsrs && (fsrs.history || []).some((h) => h.d === today && h.r === 'mistake');
}

/** 사람이 읽는 간격 라벨: 1일 / 3일 / 8일 / 1개월 … */
export function intervalLabel(days) {
  if (days <= 1) return '내일';
  if (days < 30) return days + '일';
  if (days < 365) return Math.round(days / 30) + '개월';
  return (Math.round((days / 365) * 10) / 10) + '년';
}

/** 사람이 읽는 due 라벨 */
export function dueLabel(dueKey, today = todayKey()) {
  if (!dueKey) return '—';
  const d = diffDays(today, dueKey);
  if (d < 0) return Math.abs(d) + '일 지남';
  if (d === 0) return '오늘';
  if (d === 1) return '내일';
  if (d < 30) return d + '일 뒤';
  return dueKey.slice(5).replace('-', '/');
}

/** 디버그·검증용: 사다리 전체 시뮬레이션 */
export function simulate(ratings, start = '2026-12-22') {
  let f = newFsrs(start);
  let day = start;
  const out = [];
  for (const r of ratings) {
    f = grade(f, r, day);
    out.push({ day, rating: r, interval: f.interval, due: f.due, reps: f.reps, lapses: f.lapses, D: f.difficulty });
    day = f.due;
  }
  return out;
}
