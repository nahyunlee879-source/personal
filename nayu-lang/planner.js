/* ============================================================
 * planner.js — v2.2 학원·과외식 주간 학습 플래너 + 목표 마일스톤 체크리스트
 * ------------------------------------------------------------
 *  - weeklyPlan(): 하루 목표(10/20/30분) × 이번 주(월~일) 달성률·일별 분
 *  - milestoneList(): 이나현 님 실제 목표 3트랙(독일 워홀 A1~A2 · 미술사/예술경영 기초 · 외주 영어 킥오프)
 *      자동 판정 항목(state 기반) + 수동 체크 항목(state.planner.manual) 혼합
 * ============================================================ */
import { thisWeekKeys } from './store.js';
import { todayKey, addDays } from './fsrs.js';
import { levelStats } from './curriculum.js';
import { dayMinutes } from './stats.js';

export const GOAL_MIN_OPTIONS = [10, 20, 30];

/** 이번 주(월~일) 플랜 — 오늘 목표 분 × 7일 기준 */
export function weeklyPlan(state, today = todayKey()) {
  const goal = Math.max(5, Number(state.profile && state.profile.dailyMin) || 10);
  const keys = thisWeekKeys(today);
  const perDay = keys.map((day) => {
    const d = (state.daily && state.daily[day]) || null;
    const minutes = dayMinutes(d);
    const xp = d ? (d.xp || 0) : 0;
    return {
      day, minutes, xp,
      met: minutes >= goal,
      isToday: day === today,
      future: day > today,
      short: ['일', '월', '화', '수', '목', '금', '토'][new Date(day + 'T00:00:00').getDay()]
    };
  });
  const totalMin = Math.round(perDay.reduce((n, x) => n + x.minutes, 0) * 10) / 10;
  const weekGoal = goal * 7;
  const rate = Math.min(999, Math.round((totalMin / weekGoal) * 100));
  const daysMet = perDay.filter((x) => x.met).length;
  const past = perDay.filter((x) => !x.future);
  const pastGoal = goal * past.length;
  const pastRate = pastGoal ? Math.round((past.reduce((n, x) => n + x.minutes, 0) / pastGoal) * 100) : 0;
  return { goal, keys, perDay, totalMin, weekGoal, rate, daysMet, pastRate, remainingMin: Math.max(0, Math.round((weekGoal - totalMin) * 10) / 10) };
}

/* ---------- 마일스톤 자동 판정 헬퍼 ---------- */
function studied(state, lang, level) {
  try { return levelStats(state, lang, level).studied; } catch (e) { return 0; }
}
function deLessonDone(state) {
  const prog = state.lessonProgress || {};
  const deTracks = new Set((state.tracks || []).filter((t) => (t.lang || 'de') === 'de').map((t) => t.id));
  return Object.keys(prog).filter((k) => prog[k] && prog[k].done && deTracks.has(k.split(':')[0])).length;
}
function attemptsByDomain(state, domain) {
  const ids = new Set((state.scenarios || []).filter((s) => s.domain === domain).map((s) => s.id));
  return (state.attempts || []).filter((a) => ids.has(a.scenario_id)).length;
}
function artCardsStudied(state) {
  return (state.vocab || []).filter((c) => (c.lang || 'de') === 'de' && c.fsrs && c.fsrs.last_review &&
    (c.tags || []).some((t) => /미술사|예술경영|전공|유학/.test(t))).length;
}
function langStudied(state, lang) {
  return (state.vocab || []).filter((c) => (c.lang || 'de') === lang && c.fsrs && c.fsrs.last_review).length;
}

/** 마일스톤 3트랙 × 15항목 (자동 10 + 수동 5) */
export const MILESTONE_GROUPS = [
  {
    id: 'whv', icon: '🧳', title: '독일 워홀 (A1~A2)', desc: '2027 워홀·비자 루트',
    items: [
      { id: 'whv_a0_60', title: 'A0 입문 카드 60% 학습', hint: (st) => `A0 ${studied(st, 'de', 'A0')}/140장`, auto: (st) => studied(st, 'de', 'A0') >= 84 },
      { id: 'whv_a0p_1', title: 'A0+ 기초 단계 시작', hint: (st) => `A0+ ${studied(st, 'de', 'A0+')}/20장`, auto: (st) => studied(st, 'de', 'A0+') >= 1 },
      { id: 'whv_a1_30', title: 'A1 생활 카드 30장 학습', hint: (st) => `A1 ${studied(st, 'de', 'A1')}/185장`, auto: (st) => studied(st, 'de', 'A1') >= 30 },
      { id: 'whv_lessons_10', title: '독일어 레슨 10개 완료', hint: (st) => `완료 ${deLessonDone(st)}/10개`, auto: (st) => deLessonDone(st) >= 10 },
      { id: 'whv_roleplay_2', title: '워홀 역할극 2회 완료', hint: (st) => `워홀 역할극 ${attemptsByDomain(st, 'job')}/2회`, auto: (st) => attemptsByDomain(st, 'job') >= 2 },
      { id: 'whv_manual_anmeldung', title: '주민등록(Anmeldung) 서류 메모 정리', hint: '여권·임대차 계약서·증명사진 체크', manual: true }
    ]
  },
  {
    id: 'art', icon: '🎨', title: '미술사·예술경영 기초', desc: '유학 전공 준비',
    items: [
      { id: 'art_cards_15', title: '미술사·예술경영 카드 15장 학습', hint: (st) => `${artCardsStudied(st)}/15장`, auto: (st) => artCardsStudied(st) >= 15 },
      { id: 'art_roleplay_2', title: '유학·미술사 역할극 2회 완료', hint: (st) => `유학 역할극 ${attemptsByDomain(st, 'study')}/2회`, auto: (st) => attemptsByDomain(st, 'study') >= 2 },
      { id: 'art_manual_programs', title: '관심 유학 프로그램 3곳 정리', hint: '학과·학비·언어 요건 비교 메모', manual: true },
      { id: 'art_manual_book', title: '미술사 입문서 1권 읽기 메모', hint: '읽은 부분·키워드 3줄', manual: true }
    ]
  },
  {
    id: 'free', icon: '💼', title: '외주 영어 킥오프', desc: '해외 디자인 외주',
    items: [
      { id: 'free_roleplay_1', title: '외주 역할극 1회 완료 (외주 콜 데뷔)', hint: (st) => `외주 역할극 ${attemptsByDomain(st, 'freelance')}/1회`, auto: (st) => attemptsByDomain(st, 'freelance') >= 1 },
      { id: 'free_en_10', title: '영어 카드 10장 학습', hint: (st) => `영어 ${langStudied(st, 'en')}/10장`, auto: (st) => langStudied(st, 'en') >= 10 },
      { id: 'free_roleplay_3', title: '외주 역할극 3회 완료', hint: (st) => `외주 역할극 ${attemptsByDomain(st, 'freelance')}/3회`, auto: (st) => attemptsByDomain(st, 'freelance') >= 3 },
      { id: 'free_manual_profile', title: '해외 외주용 영문 프로필 1쪽 완성', hint: '소개·작업 방식·링크', manual: true },
      { id: 'free_manual_quote', title: '첫 견적 메일 초안 작성', hint: '가격·수정 횟수·일정 3줄', manual: true }
    ]
  }
];

/** 현재 상태 기준 마일스톤 목록 (자동 판정 + 수동 체크) */
export function milestoneList(state) {
  const manual = (state.planner && state.planner.manual) || {};
  const groups = MILESTONE_GROUPS.map((g) => {
    const items = g.items.map((it) => {
      const isAuto = typeof it.auto === 'function';
      const done = isAuto ? !!it.auto(state) : !!manual[it.id];
      const hintText = typeof it.hint === 'function' ? it.hint(state) : (it.hint || '');
      return {
        id: it.id, title: it.title, done, auto: isAuto, manualDate: manual[it.id] || null,
        hint: hintText
      };
    });
    return { id: g.id, icon: g.icon, title: g.title, desc: g.desc, items, done: items.filter((i) => i.done).length, total: items.length };
  });
  const done = groups.reduce((n, g) => n + g.done, 0);
  const total = groups.reduce((n, g) => n + g.total, 0);
  return { groups, done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}
