/* ============================================================
 * gamification.js — 레벨 · XP · 배지 12 · 코스튬 5 · 일일 미션 3 (순수 로직)
 * DOM·store 의존 없음. store.js가 이 정의를 사용한다.
 * ============================================================ */

export const LEVELS = [
  { level: 1, title: '입문자', xp: 0 },
  { level: 2, title: '산책자', xp: 60 },
  { level: 3, title: '아틀리에', xp: 180 },
  { level: 4, title: '베를린 생활러', xp: 400 },
  { level: 5, title: '큐레이터', xp: 700 },
  { level: 6, title: '도슨트', xp: 1100 },
  { level: 7, title: '아카이브 연구원', xp: 1600 },
  { level: 8, title: '갤러리 스카우트', xp: 2200 },
  { level: 9, title: '아트 디렉터', xp: 3000 },
  { level: 10, title: '마스터', xp: 4000 }
];

export function levelForXp(xp) {
  const x = Math.max(0, Number(xp) || 0);
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) if (x >= LEVELS[i].xp) idx = i;
  const cur = LEVELS[idx];
  const next = LEVELS[idx + 1] || null;
  const floor = cur.xp;
  const ceiling = next ? next.xp : cur.xp;
  const progress = next ? Math.min(100, Math.round(((x - floor) / (ceiling - floor)) * 100)) : 100;
  return {
    level: cur.level, title: cur.title, xp: x, floor, ceiling,
    next: next ? { level: next.level, title: next.title, xp: next.xp } : null,
    progress, toNext: next ? Math.max(0, next.xp - x) : 0
  };
}

/* ---------- 코스튬/무드 소품 5 ---------- */
export const ITEMS = [
  { id: 'moon_beret', name: '달빛 베레', icon: '☾', desc: '기본 — 루아의 달 조각 베레', unlock: { type: 'default' } },
  { id: 'silver_headset', name: '실버 헤드셋', icon: '🎧', desc: 'Lv.2 산책자 달성 시 해금', unlock: { type: 'level', value: 2 } },
  { id: 'curator_glasses', name: '큐레이터 안경', icon: '👓', desc: 'Lv.3 아틀리에 달성 시 해금', unlock: { type: 'level', value: 3 } },
  { id: 'lilac_scarf', name: '라일락 스카프', icon: '🧣', desc: '7일 연속 학습 달성 시 해금', unlock: { type: 'streak', value: 7 } },
  { id: 'golden_nib', name: '골든 깃펜', icon: '✒️', desc: 'Lv.5 큐레이터 달성 시 해금', unlock: { type: 'level', value: 5 } }
];

export function itemUnlocked(item, g, streak) {
  const u = item.unlock || {};
  if (u.type === 'default') return true;
  if (u.type === 'level') return (g.level || 1) >= u.value;
  if (u.type === 'streak') return (streak || 0) >= u.value;
  return false;
}

/* ---------- 업적 배지 16 (v2.0 12 + v2.2 4) ---------- */
export const BADGES = [
  { id: 'first_review', name: '첫 복습', desc: '첫 카드를 복습했어요', icon: '🌱',
    test: (g) => (g.counters.reviews || 0) >= 1 },
  { id: 'artikel_guardian', name: 'der/die/das 수호자', desc: '성별 퀴즈 10문제 정답', icon: '⚖️',
    test: (g) => (g.counters.genderQuizCorrect || 0) >= 10 },
  { id: 'streak_7', name: '7일 연속', desc: '7일 연속 학습 달성', icon: '🔥',
    test: (g, st) => ((st.profile && st.profile.streak) || 0) >= 7 },
  { id: 'mining_collector', name: '마이닝 수집가', desc: '문장 마이닝으로 카드 5장 등록', icon: '⛏️',
    test: (g) => (g.counters.miningCards || 0) >= 5 },
  { id: 'whv_survivor', name: '워홀 생존러', desc: '워홀 시나리오 2회 완료', icon: '🧳',
    test: (g) => (g.counters.whvDone || 0) >= 2 },
  { id: 'freelance_debut', name: '외주 콜 데뷔', desc: '외주 시나리오 1회 완료', icon: '💼',
    test: (g) => (g.counters.freelanceDone || 0) >= 1 },
  { id: 'multilang_explorer', name: '다언어 탐험가', desc: '2개 이상 언어에서 학습', icon: '🌍',
    test: (g) => (g.counters.langsStudied || []).length >= 2 },
  { id: 'mistake_killer', name: '오답 킬러', desc: '오늘의 오답 카드 10장 통과', icon: '🎯',
    test: (g) => (g.counters.mistakesCleared || 0) >= 10 },
  { id: 'shadowing_10', name: '쉐도잉 10회', desc: '쉐도잉 10회 완료', icon: '🎙️',
    test: (g) => (g.counters.shadowing || 0) >= 10 },
  { id: 'grammar_guru', name: '격변화 마스터', desc: '문법 드릴 20문제 정답', icon: '📐',
    test: (g) => (g.counters.grammarCorrect || 0) >= 20 },
  { id: 'curator_lv5', name: 'LV.5 큐레이터', desc: 'Lv.5 큐레이터 달성', icon: '🏛️',
    test: (g) => (g.level || 1) >= 5 },
  { id: 'xp_500', name: 'XP 500', desc: '누적 500 XP 달성', icon: '✨',
    test: (g) => (g.xp || 0) >= 500 },
  // v2.2 벤치마크 드릴 배지 4종 (기존 12종 + 4 = 16종)
  { id: 'swipe_50', name: '스와이프 50장', desc: '5분 스와이프 미니게임으로 카드 50장 확인', icon: '👆',
    test: (g) => (g.counters.dropsDone || 0) >= 50 },
  { id: 'cloze_20', name: '문맥 빈칸 20문제', desc: '문맥 빈칸(Cloze) 드릴 20문제 완료', icon: '🧩',
    test: (g) => (g.counters.clozeDone || 0) >= 20 },
  { id: 'dictation_10', name: '받아쓰기 10문장', desc: '받아쓰기(Dictation) 10문장 완료', icon: '🎧',
    test: (g) => (g.counters.dictationDone || 0) >= 10 },
  { id: 'reader_3', name: '병렬 읽기 3편', desc: '병렬 읽기 리더로 3편 읽기 완료', icon: '📖',
    test: (g) => (g.counters.readingDone || 0) >= 3 }
];

export function badgeById(id) { return BADGES.find((b) => b.id === id) || null; }
export function itemById(id) { return ITEMS.find((i) => i.id === id) || null; }

/* ---------- 일일 미션 3종 (언어 공통) ---------- */
export const QUEST_DEFS = [
  {
    id: 'q_review', title: '오늘의 복습 5장', desc: 'FSRS 복습 카드 5장을 채점해요.', target: 5, bonus: 10,
    progress: (d) => (d.reviews_done || 0)
  },
  {
    id: 'q_grammar', title: '문법 드릴 3문제 맞히기', desc: '격변화·동사·어순 드릴에서 3문제 정답.', target: 3, bonus: 10,
    progress: (d) => (d.grammar_correct || 0)
  },
  {
    id: 'q_speak', title: '말하기 또는 쉐도잉 1회', desc: '역할극 완료 또는 쉐도잉 1문장.', target: 1, bonus: 15,
    progress: (d) => (d.speaking_done || 0) + (d.shadowing_done || 0)
  }
];

export const ALL_QUESTS_BONUS = 20;

export function questsForDay(st, day) {
  const d = (st.daily && st.daily[day]) || {};
  const claimed = Array.isArray(d.quests_claimed) ? d.quests_claimed : [];
  return QUEST_DEFS.map((q) => {
    const p = Math.min(q.target, q.progress(d));
    const done = p >= q.target;
    const isClaimed = claimed.includes(q.id);
    return { id: q.id, title: q.title, desc: q.desc, target: q.target, progress: p, done, claimed: isClaimed, bonus: q.bonus };
  });
}
