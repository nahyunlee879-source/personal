/* ============================================================
 * stats.js — v2.2 학습 통계 · 약점 분석 (순수 로직 · DOM 없음)
 * ------------------------------------------------------------
 *  - heatmapData(): 최근 N일(7/30일) 학습 잔디 (XP·분·복습량 → level 0~4)
 *  - forecastData(): 향후 7일 FSRS 예정 복습량 (현재 언어 · 학습한 카드 기준)
 *  - weakCards()/weakBreakdown(): 오답·Again·난이도 기반 약점 Top N + 언어별/품사별 분포
 * ============================================================ */
import { todayKey, addDays } from './fsrs.js';

/** 일일 기록에서 학습 분(分) 추정 — 새 기록은 minutes를 직접 누적, v1~v2.1 기록은 리뷰·XP로 추정 */
export function dayMinutes(d) {
  if (!d) return 0;
  const m = Number(d.minutes) || 0;
  if (m > 0) return Math.round(m * 10) / 10;
  const reviews = d.reviews_done || 0;
  const xp = d.xp || 0;
  if (reviews > 0 || xp > 0) return Math.max(1, Math.round(reviews * 0.5 + xp / 12));
  return 0;
}

export function xpToLevel(xp, minutes = 0, reviews = 0) {
  if (xp >= 80) return 4;
  if (xp >= 40) return 3;
  if (xp >= 15) return 2;
  if (xp > 0 || minutes > 0 || reviews > 0) return 1;
  return 0;
}

/** 최근 days일 잔디 셀 [{ day, xp, minutes, reviews, level }] — 오래된 날이 앞 */
export function heatmapData(state, days = 30, today = todayKey()) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const d = (state.daily && state.daily[day]) || null;
    const xp = d ? (d.xp || 0) : 0;
    const minutes = dayMinutes(d);
    const reviews = d ? (d.reviews_done || 0) : 0;
    out.push({ day, xp, minutes, reviews, level: xpToLevel(xp, minutes, reviews) });
  }
  return out;
}

export function heatmapStats(cells) {
  const active = cells.filter((c) => c.level > 0).length;
  const totalXp = cells.reduce((n, c) => n + (c.xp || 0), 0);
  const totalMin = Math.round(cells.reduce((n, c) => n + (c.minutes || 0), 0));
  const best = cells.reduce((m, c) => Math.max(m, c.xp || 0), 0);
  return { active, totalXp, totalMin, best };
}

/** 향후 7일 예정 복습량 — 현재 언어의 '학습한 카드(last_review 있음)' 기준. 0일차는 밀린 것 포함 */
export function forecastData(state, lang, today = todayKey(), days = 7) {
  const list = (state.vocab || []).filter((c) => (c.lang || 'de') === lang && c.fsrs && c.fsrs.last_review);
  const out = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(today, i);
    let count;
    if (i === 0) count = list.filter((c) => c.fsrs.due <= today).length;
    else count = list.filter((c) => c.fsrs.due === day).length;
    out.push({
      day, i, count,
      label: i === 0 ? '오늘' : i === 1 ? '내일' : `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`
    });
  }
  return out;
}

/** 약점 점수 — 오답 누적·Again(lapses)·오늘 오답·난이도 상승을 가중 합산. 최근 복습이 Good/Easy면 회복 중으로 보고 감소 */
export function weakScore(c, today = todayKey()) {
  const f = (c && c.fsrs) || {};
  const history = f.history || [];
  const mistakeToday = history.some((h) => h.d === today && h.r === 'mistake');
  let s = (c.mistakeCount || 0) * 3 + (f.lapses || 0) * 2 + (mistakeToday ? 2 : 0) + Math.max(0, (f.difficulty || 5) - 5);
  if ((c.mistakeCount || 0) > 0 && !f.reps) s += 1;
  const last = history[history.length - 1];
  if (last && !mistakeToday && (last.r === 'good' || last.r === 'easy')) {
    if ((f.reps || 0) >= 2) s = s * 0.15;
    else s = s * 0.5;
  }
  return Math.round(s * 10) / 10;
}

function hasWeakness(c, today) {
  const f = c.fsrs || {};
  return (c.mistakeCount || 0) > 0 || (f.lapses || 0) > 0 || (f.history || []).some((h) => h.d === today && h.r === 'mistake');
}

/** 약점 카드 Top N — lang을 주면 그 언어에서만, 생략하면 전체 언어 */
export function weakCards(state, lang = null, n = 5, today = todayKey()) {
  const pool = (state.vocab || [])
    .filter((c) => (!lang || (c.lang || 'de') === lang) && hasWeakness(c, today))
    .map((c) => ({ card: c, score: weakScore(c, today) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (b.card.mistakeCount || 0) - (a.card.mistakeCount || 0) || (b.card.fsrs.lapses || 0) - (a.card.fsrs.lapses || 0));
  return pool.slice(0, n);
}

/** 약점 카드 전체 id (복습 큐용, 점수 내림차순) */
export function weakCardIds(state, lang = null, n = 15, today = todayKey()) {
  return weakCards(state, lang, n, today).map((x) => x.card.id);
}

/** 약점 분포 — 언어별 / 품사별 (전체 언어 약점 풀 기준) */
export function weakBreakdown(state, today = todayKey()) {
  const pool = (state.vocab || []).filter((c) => hasWeakness(c, today) && weakScore(c, today) > 0);
  const byLang = {};
  const byPos = {};
  for (const c of pool) {
    const l = c.lang || 'de';
    byLang[l] = (byLang[l] || 0) + 1;
    const p = c.pos || 'phrase';
    byPos[p] = (byPos[p] || 0) + 1;
  }
  const sortObj = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
  return { total: pool.length, byLang: sortObj(byLang), byPos: sortObj(byPos) };
}
