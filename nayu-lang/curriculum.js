/* ============================================================
 * curriculum.js — NAYU Lang v2.1 순차 커리큘럼 로드맵 (A0 → A0+ → A1 → A2)
 * ------------------------------------------------------------
 * - 기본 시작 레벨 A0. 단계는 언제든 수동 전환 가능.
 * - 레벨별 카드 진행률 · 오늘의 시나리오 레벨 매칭 · 로드맵 바 HTML.
 * ============================================================ */
import { commit } from './store.js';
import { isRingTheme, concentricRingSvg, RING_COLORS } from './butter.js';

export const ROADMAP = [
  { id: 'A0', label: 'A0 입문', name: '입문', desc: '발음·인사·숫자' },
  { id: 'A0+', label: 'A0+ 기초', name: '기초', desc: '짧은 첫 문장' },
  { id: 'A1', label: 'A1 생활', name: '생활', desc: '일상 회화' },
  { id: 'A2', label: 'A2 실전', name: '실전', desc: '유학·워홀 행정' }
];
export const LEVEL_ORDER = ['A0', 'A0+', 'A1', 'A2', 'B1', 'B2'];
export const LEVEL_NAME = Object.fromEntries(ROADMAP.map((r) => [r.id, r.label]));
/** 다음 단계를 제안하는 카드 진행률 기준(%) — v2.1에서 문구가 0%로 잘못 찍히던 버그를 v2.2에서 수정 */
export const NEXT_STAGE_PCT = 60;

export function normLevel(l) {
  if (!l) return 'A1';
  const s = String(l).toUpperCase().replace(/\s+/g, '').replace('＋', '+');
  if (LEVEL_ORDER.includes(s)) return s;
  if (s.startsWith('A0+')) return 'A0+';
  if (s.startsWith('A0')) return 'A0';
  return 'A1';
}

export function currentLevel(state, lang) {
  const l = lang || (state && state.profile && state.profile.lang) || 'de';
  const p = (state && state.profile) || {};
  return normLevel((p.cefrByLang && p.cefrByLang[l]) || p.cefr || 'A0');
}

export function levelIndex(l) { return LEVEL_ORDER.indexOf(normLevel(l)); }

/** 현재 레벨과의 거리(작을수록 가까움). 낮은 단계 폴백을 높은 단계보다 우선. */
export function levelCloseness(cardLevel, curLevel) {
  const ci = levelIndex(curLevel);
  const li = levelIndex(cardLevel);
  if (li === ci) return 0;
  if (li < ci) return ci - li;
  return (li - ci) * 2;
}

export function levelLabel(level) {
  const lv = normLevel(level);
  return LEVEL_NAME[lv] || lv;
}

export function levelStats(state, lang, level) {
  const lv = normLevel(level);
  const sameLang = (x) => ((x && x.lang) || 'de') === lang;
  const cards = (state.vocab || []).filter((c) => sameLang(c) && normLevel(c.cefr) === lv);
  const studied = cards.filter((c) => c.fsrs && c.fsrs.last_review).length;
  const sentences = (state.sentences || []).filter((s) => sameLang(s) && normLevel(s.cefr) === lv);
  const sentDone = sentences.filter((s) => s.fsrs && s.fsrs.last_review).length;
  const scenarios = (state.scenarios || []).filter((s) => sameLang(s) && normLevel(s.cefr) === lv);
  const attempts = state.attempts || [];
  const scenDone = scenarios.filter((s) => attempts.some((a) => a.scenario_id === s.id)).length;
  return {
    cards: cards.length, studied, sentTotal: sentences.length, sentDone,
    scenTotal: scenarios.length, scenDone,
    pct: cards.length ? Math.round((studied / cards.length) * 100) : 0
  };
}

/** 현재 레벨과 가장 잘 맞는 오늘의 말하기 시나리오 (높은 레벨로 점프하지 않음) */
export function recommendScenario(state, lang, level) {
  const cur = normLevel(level || currentLevel(state, lang));
  const list = (state.scenarios || []).filter((s) => ((s.lang) || 'de') === lang);
  if (!list.length) return null;
  const exact = list.filter((s) => normLevel(s.cefr) === cur);
  let pool = exact;
  if (!pool.length) {
    const ranked = list
      .map((s) => ({ s, d: levelCloseness(s.cefr, cur) }))
      .sort((a, b) => a.d - b.d);
    const best = ranked[0].d;
    pool = ranked.filter((x) => x.d === best).map((x) => x.s);
  }
  const d = new Date();
  const seed = d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate();
  return pool[seed % pool.length];
}

/** 단계 수동 전환 (프로필 레벨 저장) */
export function setLevel(lang, level) {
  const lv = normLevel(level);
  if (!LEVEL_ORDER.includes(lv)) return false;
  commit((st) => {
    if (!st.profile.cefrByLang) st.profile.cefrByLang = {};
    st.profile.cefrByLang[lang] = lv;
    if (st.profile.lang === lang) st.profile.cefr = lv;
  });
  return true;
}

/** 홈·배우기 탭 상단 순차 로드맵 바 HTML */
export function roadmapHtml(state, lang) {
  const cur = currentLevel(state, lang);
  const short = String(lang || 'de').toUpperCase();
  const stages = ROADMAP.map((r) => ({ ...r, ...levelStats(state, lang, r.id) }));
  const curIdx = stages.findIndex((s) => s.id === cur);
  const curStage = curIdx >= 0 ? stages[curIdx] : null;
  const next = curIdx >= 0 && curIdx < stages.length - 1 ? stages[curIdx + 1] : null;
  const curPct = curStage ? curStage.pct : 0;
  const curName = curStage ? curStage.label : cur;
  const readyNext = !!(next && curStage && curStage.cards > 0 && curPct >= NEXT_STAGE_PCT);
  const remainPct = Math.max(0, NEXT_STAGE_PCT - curPct);
  const footNote = !(curStage && curStage.cards) ? '이 단계 카드는 아직 없어요.'
    : curPct >= NEXT_STAGE_PCT
      ? (next ? `지금 ${curPct}% — 다음 단계 ${next.id} ${next.name} 준비 완료!` : `지금 ${curPct}% — 로드맵 마지막 단계까지 쌓았어요.`)
      : `카드 ${NEXT_STAGE_PCT}% 학습하면 다음 단계를 제안할게 · 지금 ${curPct}% (${remainPct}%p 남음)`;
  // v2.4 butter · v2.5 coquette 테마: 동심원 진행률 링(A0·A0+·A1·A2) + 범례. 다른 테마는 기존 숫자 그대로.
  const butter = isRingTheme();
  const cefrRings = stages.map((s, i) => ({ label: s.id, pct: s.pct, color: RING_COLORS.cefr[i % RING_COLORS.cefr.length] }));

  return `
    <section class="card roadmap-card" id="roadmapCard" data-cur-level="${cur}">
      <div class="roadmap-head">
        <div>
          <h2 class="card-title">학습 로드맵 <span class="mini-chip domain" id="levelChip">${short} · ${esc(cur)}</span></h2>
          <p class="small muted">A0 입문 → A0+ 기초 → A1 생활 → A2 실전. 단계를 눌러 언제든 바꿀 수 있어요.</p>
        </div>
        ${butter ? `<div class="butter-ring" id="cefrRing">${concentricRingSvg(cefrRings, { centerTop: `${curPct}%`, centerBottom: `${curStage ? curStage.studied : 0}/${curStage ? curStage.cards : 0}`, size: 104, ariaLabel: 'CEFR 단계별 동심원 진행률' })}</div>` : `<span class="roadmap-pct-big">${curPct}<small>%</small></span>`}
      </div>
      <div class="roadmap-track" role="tablist" aria-label="CEFR 단계 로드맵">
        ${stages.map((s, i) => {
          const on = s.id === cur;
          const done = !on && s.cards > 0 && s.pct >= 80;
          return `<button class="roadmap-step ${on ? 'on' : ''} ${done ? 'done' : ''}" data-level-set="${s.id}" role="tab" aria-selected="${on}" aria-pressed="${on}">
            <span class="roadmap-dot">${on ? '●' : done ? '✓' : (i + 1)}</span>
            <span class="roadmap-label">${esc(s.id)}</span>
            <span class="roadmap-name">${esc(s.name)}</span>
            <span class="roadmap-bar"><i style="width:${s.pct}%"></i></span>
            <span class="roadmap-count">${s.studied}/${s.cards}장</span>
          </button>`;
        }).join('')}
      </div>
      ${butter ? `<div class="ring-legend" id="cefrRingLegend" aria-label="CEFR 단계별 진행률 범례">
        ${stages.map((s, i) => `<span class="rl-item"><i style="background:${RING_COLORS.cefr[i % RING_COLORS.cefr.length]}"></i><b>${esc(s.id)}</b> ${s.pct}%</span>`).join('')}
      </div>` : ''}
      <div class="roadmap-detail">
        <span>지금 <b>${esc(curName)}</b> · 카드 <b>${curStage ? curStage.studied : 0}/${curStage ? curStage.cards : 0}</b>장 학습${curStage && curStage.scenTotal ? ` · 말하기 ${curStage.scenDone}/${curStage.scenTotal}` : ''}</span>
        ${next ? `<span class="muted">다음 단계 ${esc(next.id)} ${esc(next.name)}</span>` : '<span class="muted">현재 로드맵 마지막 단계</span>'}
      </div>
      ${readyNext ? `
      <div class="roadmap-advice" id="roadmapAdvice">
        <img class="roadmap-advice-lua" src="${butter ? './assets/lua_butter/lua_praise.png' : './assets/lua/lua_praise.png'}" width="44" height="44" alt="LUA 칭찬" loading="lazy">
        <div class="roadmap-advice-main">
          <b>LUA: ${esc(curName)} ${curPct}%나 했어!</b>
          <span>이제 다음 단계 <b>${esc(next.id)} ${esc(next.name)}</b>로 넘어가 볼까? 준비되면 눌러.</span>
        </div>
        <button class="btn xs primary" data-level-set="${next.id}">${esc(next.id)} 시작 →</button>
      </div>` : `
      <div class="roadmap-foot">
        <span class="small muted" id="roadmapFootNote">${footNote}</span>
        ${next ? `<button class="btn xs soft" data-level-set="${next.id}">다음 단계 ${esc(next.id)} 미리 열기 →</button>` : ''}
      </div>`}
    </section>`;
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
