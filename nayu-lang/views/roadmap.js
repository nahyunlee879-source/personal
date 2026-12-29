/* ============================================================
 * views/roadmap.js — v3.0 경로 지도 (#/roadmap)
 * ------------------------------------------------------------
 *  - 언어별 D-day 목표일 (DE 기본 A1 완료 2027-02-28 · C1 도전 2027-09-01, 편집 가능)
 *  - Pre-A1 → A0 → A0+ → A1 → A2 → B1 → B2 → C1 전체 로드맵
 *  - 기존 A0~A2 '실제 콘텐츠'와 이후 단계 '목표 가이드'를 명확히 구분
 *  - 주 16시간 안전 계획 기준 정직한 일정 (추정치는 추정치로 표시)
 * ============================================================ */
import { esc, toast, articleClass } from '../ui.js';
import { activeLang } from '../store.js';
import { langBarHtml, bindLangSwitch, langInfo } from '../langs.js';
import { currentLevel, levelLabel, setLevel } from '../curriculum.js';
import { getGoalDates, setGoalDate, ddayLabel, ddayNumber } from '../routine.js';
import { todayKey } from '../fsrs.js';

/** 단계별 안내 — B1 이상과 A0~A2 가이드 모두 주 16시간 기준 설계치 (Goethe 형식 참고) */
const STAGES = [
  {
    id: 'A0', title: 'Pre-A1 · A0 입문', name: '극초보 출발', weeks: '누적 1–2주', vocab: '100–200 (설계치)',
    topics: '인사·자기소개·숫자·발음', grammar: '알파벳·발음(ä/ö/ü/ß, ch, sch), Ich heiße/bin/komme aus, du/Sie',
    cando: '이름 철자 말하기 · 인사·감사·작별 · 숫자·가격 알아듣기',
    exam: '공식 시험 없음 — 앱 내부 진단', check: '발음 구별 80% + 30초 자기소개 무중단',
    hasContent: true
  },
  {
    id: 'A0+', title: 'A0+ 기초', name: '짧은 첫 문장', weeks: '누적 3–5주', vocab: '누적 250–350 (설계치)',
    topics: '기초 동사·형용사·의문사·색깔·요일', grammar: 'sein·haben, 규칙동사 현재형 첫 어미, W-질문',
    cando: '짧은 문장 5개 말하기 · 좋아하는 것 말하기',
    exam: '공식 시험 없음', check: '카드 60% 학습 + 짧은 문장 산출',
    hasContent: true
  },
  {
    id: 'A1', title: 'A1 생활', name: '첫 문장들', weeks: '누적 8–10주', vocab: '누적 약 650 (Goethe A1 목록)',
    topics: '카페·쇼핑·일과·주거·길 묻기', grammar: 'sein/haben, 현재형, 관사·성·복수, Akkusativ 입문, V2, 조동사, 분리동사 입문',
    cando: '자기소개 · 주문·쇼핑·길 묻기 · 양식 작성 · 짧은 메시지',
    exam: 'Goethe A1 — 읽기 25 · 듣기 20 · 쓰기 20 · 말하기 15분, 총 60/100',
    check: '영역별 70% 이상 + 명사 성 정확도 75%',
    hasContent: true
  },
  {
    id: 'A2', title: 'A2 실전', name: '일상 회화', weeks: '누적 20–24주', vocab: '누적 약 1,300',
    topics: '병원·예약·여행·직장 루틴', grammar: 'Perfekt, Dativ·여격 전치사, 재귀동사, 비교급, weil/dass/wenn 입문, 양방향 전치사',
    cando: '과거 경험 서술 · 약속·예약·병원 루틴 · 짧은 이메일',
    exam: 'Goethe A2 — 30/30/30/15분, 총 60/100 + 말하기 최소 15/25',
    check: '영역별 70% 이상 + Perfekt 조동사 선택 80%',
    hasContent: true
  },
  {
    id: 'B1', title: 'B1 의견 말하기', name: '의견과 이유', weeks: '누적 40–48주', vocab: '누적 약 2,400',
    topics: '의견·계획·돌발 상황', grammar: '부문장(weil/dass/wenn/ob/als), 관계절, 형용사 어미 체계, Konjunktiv II, 수동태 입문, zu부정사',
    cando: '여행·직장 돌발 대처 · 의견+이유 발표 · 글 150단어',
    exam: 'Goethe B1 — 모듈제(읽기 65 · 듣기 40 · 쓰기 60 · 말하기 15분), 각 60/100',
    check: '모듈별 70% 이상 + 부문장 동사후치 오류 10% 이하',
    guide: true, note: 'B1 벽 — 진전이 안 보여도 정상 구간이에요.'
  },
  {
    id: 'B2', title: 'B2 논증·상세 기술', name: '읽기와 쓰기', weeks: '누적 70–85주', vocab: '약 4,000–5,000 (추정 — 공식 목록 없음)',
    topics: '사회·직업·미디어', grammar: '수동태 전 시제, 비현실 조건(Konjunktiv II 과거), 관계절 전치사, 명사화, 간접화법 입문',
    cando: '찬반 논증 · 기사·강의 요지 · 상세 보고서',
    exam: 'Goethe B2 — 모듈제(읽기 65 · 듣기 40 · 쓰기 75 · 말하기 15분), 각 60/100',
    check: '모듈별 70% 이상 + 수동·Konjunktiv II 정확도 75%',
    guide: true
  },
  {
    id: 'C1', title: 'C1 학술·시험 도전', name: '대학·시험 트랙', weeks: '누적 105–130주', vocab: '약 5,000–6,000+ (추정 — 공식 목록 없음)',
    topics: '대학·학술·시험', grammar: 'Konjunktiv I, 학술 어휘·연어, 명사화·문체 전환, 수동 대체표현, DSH 변환 드릴',
    cando: '강의·세미나 참여 · 학술 텍스트 요약·비판 · 구조적 에세이·발표',
    exam: 'Goethe C1 모듈제 · TestDaF 전 영역 TDN4 · DSH-2(각 67–81%)가 제한 없는 등록 표준',
    check: 'TDN4/DSH-2 상당을 2회 연속, 약점 영역 없음',
    guide: true
  }
];

const TIMELINE = [
  { lv: 'Pre-A1', when: '1–2주', vocab: '100–200 (설계치)' },
  { lv: 'A1', when: '누적 8–10주', vocab: '약 650' },
  { lv: 'A2', when: '누적 20–24주', vocab: '약 1,300' },
  { lv: 'B1', when: '누적 40–48주', vocab: '약 2,400' },
  { lv: 'B2', when: '누적 70–85주', vocab: '4,000–5,000 (추정)' },
  { lv: 'C1', when: '누적 105–130주', vocab: '5,000–6,000+ (추정)' }
];

const SWITCHABLE = ['A0', 'A0+', 'A1', 'A2'];

function levelCounts(state, lang, lv) {
  const up = String(lv).toUpperCase();
  const is = (x) => (x.lang || 'de') === lang && String(x.cefr || '').toUpperCase() === up;
  const cards = (state.vocab || []).filter(is);
  return {
    cards: cards.length,
    studied: cards.filter((c) => c.fsrs && c.fsrs.last_review).length,
    sents: (state.sentences || []).filter(is).length,
    scens: (state.scenarios || []).filter(is).length
  };
}

export function render(ctx) {
  const { state, navigate } = ctx;
  const today = todayKey();
  const lang = activeLang(state);
  const info = langInfo(lang);
  const cur = currentLevel(state, lang);
  const goals = getGoalDates(state, lang);
  const d1 = ddayNumber(goals.a1, today);
  const d2 = ddayNumber(goals.c1, today);
  const isDE = lang === 'de';

  const root = document.createElement('div');
  root.className = 'view view-roadmap';
  root.innerHTML = `
    <section class="page-head">
      <span class="eyebrow">Mein Weg · 경로 지도</span>
      <h1>Pre-A1부터<br><em>C1까지</em>의 지도.</h1>
      <p class="lede">지금 있는 단계는 실제 콘텐츠로, 아직 오지 않은 단계는 목표 가이드로 보여요. 주 16시간 기준의 정직한 일정이에요.</p>
    </section>
    ${langBarHtml(state)}

    <a class="card tdaf-entry" href="#/tdaf" aria-label="TestDaF 15개월 로드맵 열기">
      <span class="tdaf-entry-ico" aria-hidden="true">🇩🇪</span>
      <span class="tdaf-entry-main"><b>TestDaF 15개월 로드맵</b><small>2027-01-04 시작 · A0 → 4×4 · 게이트 3개 · 6개 대학 인정표 · 주간 16h 트래커</small></span>
      <span class="tdaf-entry-arrow" aria-hidden="true">›</span>
    </a>

    <section class="card dday-card" id="ddayCard">
      <div class="dday-head">
        <h2 class="card-title">목표 D-day <span class="mini-chip domain">${esc(info.short)}</span></h2>
        <span class="small muted">날짜는 언제든 바꿀 수 있어요.</span>
      </div>
      <div class="dday-grid">
        <div class="dday-box">
          <span class="dday-cap">${esc(info.short)} A1 완료</span>
          <b class="dday-num">${ddayLabel(goals.a1, today)}</b>
          <small class="muted">${esc(goals.a1)}${d1 != null && d1 < 0 ? ' · 지났어요' : ''}</small>
          <label class="dday-edit">목표일 <input type="date" id="goalA1" value="${esc(goals.a1)}" aria-label="A1 완료 목표일"></label>
        </div>
        <div class="dday-box soft">
          <span class="dday-cap">${esc(info.short)} C1 도전</span>
          <b class="dday-num">${ddayLabel(goals.c1, today)}</b>
          <small class="muted">${esc(goals.c1)}${d2 != null && d2 < 0 ? ' · 지났어요' : ''}</small>
          <label class="dday-edit">목표일 <input type="date" id="goalC1" value="${esc(goals.c1)}" aria-label="C1 도전 목표일"></label>
        </div>
      </div>
      <button class="btn primary sm" id="saveGoalsBtn">목표일 저장</button>
      <p class="small muted">기본값은 C1 계획 기준이에요 — A1은 2027년 2월 말, C1 도전은 2027년 9월. 주 16시간 안전 계획으로는 C1까지 24~30개월이 걸려요. 목표일은 로드맵 이정표와 함께 조정해요.</p>
    </section>

    <section class="card timeline-card">
      <h2 class="card-title">주 16시간 이정표 — 정직한 일정</h2>
      <p class="small muted">A0→C1 안전 계획은 약 24~30개월(총 1,650~2,100시간)이에요. 12개월 C1은 극초보 성인에게 비현실적이고 18개월은 B2~C1 경계예요. 단계마다 모의시험으로 검증하고 미달이면 넘어가지 않아요.</p>
      <div class="timeline-grid">
        ${TIMELINE.map((t) => `<div class="tl-item"><b>${esc(t.lv)}</b><span>${esc(t.when)}</span><small>${esc(t.vocab)}</small></div>`).join('')}
      </div>
      <p class="small muted">Goethe 수업시간 추정(A1 60–150h … C1 600–750h, 45분 단위)에 독학 버퍼를 더한 설계 제안치예요 — 출처 수치가 아니고, B2/C1 어휘량은 공식 목록이 없어 추정치예요.</p>
    </section>

    <section class="card path-card">
      <h2 class="card-title">단계별 지도 <span class="mini-chip">${esc(info.name)}</span></h2>
      <p class="small muted">${isDE ? 'A0~A2는 앱에 실제 콘텐츠가 있고, B1 이상은 목표 가이드와 보유 콘텐츠를 함께 보여요.' : `${esc(info.name)}는 앱에 있는 실제 콘텐츠 진도만 반영해요. B1~C1 상세 가이드는 독일어(DE) 기준으로 작성됐어요.`}</p>
      ${STAGES.map((st) => {
        const c = levelCounts(state, lang, st.id);
        const isCur = st.id === cur;
        const pct = c.cards ? Math.round((c.studied / c.cards) * 100) : 0;
        const hasReal = c.cards > 0;
        const badge = hasReal
          ? `<span class="badge badge-accent">실제 콘텐츠 ${c.cards}장</span>`
          : `<span class="badge">목표 가이드만 · 콘텐츠 추후</span>`;
        const guideBadge = st.guide ? `<span class="badge badge-soft">목표 가이드</span>` : '';
        return `
        <article class="path-stage ${isCur ? 'current' : ''} ${hasReal ? '' : 'guide-only'}" data-stage-row="${st.id}">
          <div class="pst-head">
            <div class="pst-title"><span class="pst-lv">${esc(st.id)}</span><b>${esc(st.title)}</b><small class="muted">${esc(st.name)} · ${esc(st.weeks)}</small></div>
            <div class="pst-badges">${isCur ? '<span class="badge badge-accent">지금 여기</span>' : ''}${badge}${guideBadge}</div>
          </div>
          <div class="pst-stats">
            <span>카드 <b>${c.studied}/${c.cards}</b>${hasReal ? ` (${pct}%)` : ''}</span>
            <span>문장 <b>${c.sents}</b></span>
            <span>시나리오 <b>${c.scens}</b></span>
            <span>어휘 목표 <b>${esc(st.vocab)}</b></span>
          </div>
          ${hasReal ? `<div class="bar thin"><i style="width:${pct}%"></i></div>` : ''}
          ${(isDE || hasReal) ? `
          <dl class="pst-guide">
            <div><dt>주제</dt><dd>${esc(st.topics)}</dd></div>
            <div><dt>핵심 문법</dt><dd>${esc(st.grammar)}</dd></div>
            <div><dt>할 수 있는 것</dt><dd>${esc(st.cando)}</dd></div>
            <div><dt>시험 형식</dt><dd>${esc(st.exam)}</dd></div>
            <div><dt>체크포인트</dt><dd>${esc(st.check)}</dd></div>
          </dl>` : ''}
          <div class="pst-foot">
            ${SWITCHABLE.includes(st.id) ? `<button class="btn xs ${isCur ? 'ghost' : 'soft'}" data-level-set="${st.id}" ${isCur ? 'disabled' : ''}>${isCur ? '현재 단계' : st.id + ' 단계로 전환'}</button>` : ''}
            ${hasReal && st.id === 'A0' ? '<button class="btn xs ghost" data-go="#/learn">A0 콘텐츠 보기 →</button>' : ''}
            ${hasReal && st.id === 'A1' ? '<button class="btn xs ghost" data-go="#/learn">A1 콘텐츠 보기 →</button>' : ''}
            ${st.note ? `<span class="small muted">${esc(st.note)}</span>` : ''}
          </div>
        </article>`;
      }).join('')}
    </section>

    <section class="card honest-card">
      <h2 class="card-title small-title">솔직하게 남기는 전제</h2>
      <ul class="honest-list">
        <li>수치(도달 주수·어휘량)는 <b>주 16시간 기준 설계 제안치</b>예요. Goethe 수업시간 추정에 독학 버퍼를 더한 값이라 출처 수치가 아니에요.</li>
        <li>B2·C1 어휘량은 공식 목록이 없어 <b>추정치</b>로 표시했어요.</li>
        <li>한국어 화자는 관사·성·V2 어순이 모국어에 없어 여유가 더 필요하다는 가정을 반영했어요(직접 연구는 못 찾은 가정).</li>
        <li>대학 요건은 대학·과정마다 달라요. LMU 등은 <b>DSH-2 · TestDaF 4×4</b>를 요구하고 Goethe B2/C1은 등록용으로 인정하지 않는 곳이 있어요 — 지원 전 목표 대학 과정 규정으로 다시 확인해요.</li>
        <li>체크포인트 진급 기준은 Goethe 합격선 60%보다 높은 <b>영역별 70% 이상</b> + 핵심 문법 오류율이에요.</li>
      </ul>
    </section>
  `;

  bindLangSwitch(root, ctx);
  root.addEventListener('click', (e) => {
    const lvBtn = e.target.closest('[data-level-set]');
    if (lvBtn) {
      const next = lvBtn.getAttribute('data-level-set');
      if (next !== currentLevel(state, lang) && setLevel(lang, next)) {
        toast(`학습 단계: ${next} ${levelLabel(next).replace(next, '').trim()}로 이동!`);
        ctx.refresh();
      }
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); return; }
    if (e.target.closest('#saveGoalsBtn')) {
      const a1 = root.querySelector('#goalA1').value;
      const c1 = root.querySelector('#goalC1').value;
      let ok = false;
      if (a1) ok = setGoalDate(lang, 'a1', a1) || ok;
      if (c1) ok = setGoalDate(lang, 'c1', c1) || ok;
      toast(ok ? `${info.short} 목표일을 저장했어요` : '날짜를 확인해 주세요', { warn: !ok });
      ctx.refresh();
    }
  });
  return root;
}
