/* ============================================================
 * views/tdaf.js — v3.1 🇩🇪 TestDaF 15M 로드맵 (#/tdaf)
 * ------------------------------------------------------------
 *  - A0 → TestDaF 4×4 15개월(65주 · 주 15~16h) 커리큘럼 + 2028/29 겨울학기
 *    독일 6개 대학 학사 입학 전략
 *  - D-Day·게이트 배너 · 2027-01 첫 주 시작 카드 · 15개월 월별 체크리스트 ·
 *    주간 16h 트래커 · 6개 대학 인정 요약표 · 0원 영어 최소 유지 루틴
 *  - 진행 상태는 기존 학습 데이터와 분리된 새 localStorage 키에만 저장:
 *      'nayu.lang.tdaf.v1'  (IndexedDB · 'nayu.lang.v2.state' 미변경)
 *  - 출처: 「독일 명문대 학사 유학 — A0→TestDaF 4×4 15개월 커리큘럼 + 시험·입학 전략」
 *    (2026-12-29 확인) + 첫 주 시작 카드(PDF §7)
 * ============================================================ */
import { esc, toast } from '../ui.js';
import { todayKey, addDays, diffDays } from '../fsrs.js';
import { ddayLabel } from '../routine.js';

export const TDAF_LS_KEY = 'nayu.lang.tdaf.v1';
/** 2028-02~03 창의 시작점 — 2028 일정 발표 대기 (2027 패턴: 디지털 03-03) */
export const TDAF_TARGET_DATE = '2028-02-01';
const START_DATE = '2027-01-04';
const TOTAL_WEEKS = 65;
const WEEK_GOAL_H = 16;

let selWeek = null; // 트래커에서 보고 있는 주 index (0 = W1 · 2027-01-04~01-10)

/* ---------- 데이터 (원문 사실만) ---------- */
const GATES = [
  { label: 'Gate 1', when: '2027-06', date: '2027-06-30', title: 'A2 모의 전 영역 70%↑', sub: 'Goethe A2 모의 70% 이상. 미달이면 B1 진입 1개월 연기 + 전체 일정 재계산.' },
  { label: 'Gate 2', when: '2027-09', date: '2027-09-30', title: 'B1 모의 모듈별 통과', sub: 'Goethe B1 모의 모듈별 60점 이상(100점 환산) + 최약 모듈 확정.' },
  { label: 'Gate 3', when: '2027-12', date: '2027-12-31', title: 'TestDaF 진단 모의', sub: '영역별 TDN 추정. TDN 3 영역이 2개 이상이면 봄 응시를 진단으로 격하 + telc·DSH 비중 상향.' }
];

const WEEK1_PRE = [
  { id: 'pre1', title: 'Anki 설치 (폰 + 데스크톱) → 무료 덱 「Goethe A1 – Sorted by frequency」', sub: '926개 단어, 빈도순 · 공유 덱은 데스크톱에서 받고 그다음 폰으로 동기화' },
  { id: 'pre2', title: '즐겨찾기 3개', sub: 'DW ABC 코스 · Nicos Weg A1 목차 · DW Deutschtrainer' },
  { id: 'pre3', title: '지출 0원', sub: '첫 주는 교재·인강 없이 전부 무료 자료로 끝나요' }
];

const WEEK1_DAYS = [
  { date: '1/4 월', abc: 'A · N · I · S', nicos: 'Hallo!', url: 'https://learngerman.dw.com/en/hallo/l-37250531', anki: '새 카드 10~15' },
  { date: '1/5 화', abc: 'U · T · E · D', nicos: 'Kein Problem!', url: 'https://learngerman.dw.com/en/kein-problem/l-37251054', anki: '10~15' },
  { date: '1/6 수', abc: 'O · M · H · L', nicos: 'Tschüss!', url: 'https://learngerman.dw.com/en/tsch%C3%BCss/l-37251033', anki: '10~15' },
  { date: '1/7 목', abc: 'F · Pf · V · W', nicos: 'Von A bis Z', url: 'https://learngerman.dw.com/en/von-a-bis-z/l-37256418', anki: '10~15' },
  { date: '1/8 금', abc: 'G · K · ck · C', nicos: 'Ich heiße Emma', url: 'https://learngerman.dw.com/en/ich-hei%C3%9Fe-emma/l-37262882', anki: '10~15' },
  { date: '1/9 토', abc: 'Ch · Sch · St · Sp', nicos: 'Das ist Nico', url: 'https://learngerman.dw.com/en/das-ist-nico/l-37262923', anki: '복습' },
  { date: '1/10 일', abc: 'B · P · R · Z', nicos: 'Woher kommst du?', url: 'https://learngerman.dw.com/en/woher-kommst-du/l-37263828', anki: '총복습' }
];

const WEEK1_Q = [
  { id: 'q1', text: '알파벳 A~Z, ä ö ü ß를 소리 내어 읽을 수 있나?' },
  { id: 'q2', text: '“Hallo, ich heiße ___. Woher kommst du?”를 말할 수 있나?' },
  { id: 'q3', text: 'Anki 복습이 0으로 돌아왔나?' }
];

const WEEK1_LINKS = [
  { label: 'DW ABC 코스 (44과 + 마지막 테스트)', url: 'https://learngerman.dw.com/de/abc/c-39142095' },
  { label: 'Nicos Weg A1 전체 목차', url: 'https://learngerman.dw.com/en/nicos-weg/c-36519789' },
  { label: 'DW Deutschtrainer (100개 주제)', url: 'https://learngerman.dw.com/en/deutschtrainer/c-56705009' },
  { label: 'Anki 덱 (Goethe A1 – Sorted by frequency)', url: 'https://ankiweb.net/shared/info/534924450' },
  ...WEEK1_DAYS.map((r) => ({ label: `Nicos Weg · ${r.nicos}`, url: r.url }))
];

const WEEK1_IDS = ['pre1', 'pre2', 'pre3', 'd0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'q1', 'q2', 'q3'];

const MONTHS = [
  { id: '2027-01', n: 1, when: '2027-01', lv: 'A0 → A1.1',
    res: '알파벳·발음(Herr Antrim, Goethe 발음 트레이너), Nicos Weg A1 전반',
    check: '자기소개·일상 문장 녹음. 발음 규칙(ie/ei, ch, r, 어말 무성화) 소리 내어 읽기 통과' },
  { id: '2027-02', n: 2, when: '2027-02', lv: 'A1.2',
    res: 'Nicos Weg A1 후반, vhs A1, Anki A1 덱',
    check: 'Goethe A1 Modellsatz 모의. 듣기·읽기 60% 이상' },
  { id: '2027-03', n: 3, when: '2027-03', lv: 'A1 완료 → A2.1',
    res: 'Nicos Weg A2 시작, 과거형·분리동사',
    check: 'A1 모의 전 영역 60% 이상이면 A2 진입. 미달이면 2주 보강 후 재점검' },
  { id: '2027-04', n: 4, when: '2027-04', lv: 'A2.1',
    res: 'Nicos Weg A2, Easy German 자막 시청 시작',
    check: '주 1회 150단어 일기 쓰기 시작' },
  { id: '2027-05', n: 5, when: '2027-05', lv: 'A2.2',
    res: 'vhs A2, 그레이디드 리더 A2 1권',
    check: '언어교환 또는 튜터 체험 1회 (말하기 공포 제거가 목적)' },
  { id: '2027-06', n: 6, when: '2027-06', lv: 'A2 완료', gate: 'Gate 1',
    res: 'A2 총복습, 격변화·종속절 집중',
    check: '<b>게이트 1</b> — Goethe A2 모의 전 영역 70% 이상. 미달 시 B1 진입 1개월 연기 + 전체 일정 재계산' },
  { id: '2027-07', n: 7, when: '2027-07', lv: 'B1.1',
    res: 'Aspekte neu/Netzwerk neu B1, Slow German',
    check: '주 1회 튜터 고정 시작 (30~45분)' },
  { id: '2027-08', n: 8, when: '2027-08', lv: 'B1.2',
    res: 'B1 후반, DW Top-Thema',
    check: '250단어 의견문 격주 + 첨삭' },
  { id: '2027-09', n: 9, when: '2027-09', lv: 'B1 완료', gate: 'Gate 2',
    res: 'B1 총복습',
    check: '<b>게이트 2</b> — Goethe B1 모의 모듈별 60점 이상(100점 환산). 최약 모듈 확정' },
  { id: '2027-10', n: 10, when: '2027-10', lv: 'B2.1',
    res: 'Aspekte neu B2, Langsam gesprochene Nachrichten',
    check: '미술사 읽기 주 1회(박물관·arthistoricum), 요약 5문장 쓰기' },
  { id: '2027-11', n: 11, when: '2027-11', lv: 'B2.2',
    res: 'B2 후반, TestDaF 과제 유형 소개 1회전',
    check: 'TestDaF 쓰기 과제 형식으로 300단어, 시간 제한' },
  { id: '2027-12', n: 12, when: '2027-12', lv: 'B2 완료 판정', gate: 'Gate 3',
    res: 'B2 총복습 + 공식 예시문제',
    check: '<b>게이트 3 (최중요)</b> — TestDaF 진단 모의 영역별 TDN 추정. 2개 영역 이상 TDN 3 이하면 봄 응시를 ‘진단 응시’로 격하 + telc·DSH·등록 시점 제출 대학 비중 상향' },
  { id: '2028-01', n: 13, when: '2028-01', lv: 'C1/TestDaF 형식',
    res: 'Fit für den TestDaF, 영역별 전략, 튜터 말하기 과제 형식',
    check: '주 1회 영역별 실전(시간 제한), 오답 유형 기록' },
  { id: '2028-02', n: 14, when: '2028-02', lv: '실전', gate: '본시험 1',
    res: '모의 2회전, telc 형식 병행 1회전',
    check: '<b>본시험 1</b> — TestDaF 디지털(일정 발표 대기). 모의 2회 연속 전 영역 TDN 4 추정치가 접수 기준' },
  { id: '2028-03', n: 15, when: '2028-03', lv: '재응시·서류',
    res: '약점 영역 집중, uni-assist/VPD 서류 병행',
    check: 'telc 병행 응시 판단, 결합증명서 신청 판단(대학 인정 확인 전제)' },
  { id: 'after', n: 16, when: '2028-04~07', lv: '유지·현지',
    res: '여행 중 주 3~5h 유지, 5월 입국 후 DSH 예비·현지 튜터',
    check: '7/15 마감 역산 — 증빙은 늦어도 6월 말 확보' }
];

const MONTH_IDS = MONTHS.map((m) => m.id);

const UNIS = [
  { name: 'LMU 뮌헨', note: '미술사 SOV 7/15까지 참여',
    apply: '비NC: B2 지원 가능 · NC: 마감까지 완성',
    reg: 'TestDaF 4×4 · telc C1 HS · Goethe C2 · DSH-2', goethe: '✗ 등록 불가' },
  { name: 'FU 베를린', note: 'telc ‘gut’ 미만은 지원용',
    apply: 'C1 필수',
    reg: 'TestDaF 4×4 · telc C1 HS ‘gut’↑ · Goethe C2 (3년 이내)', goethe: '✗ 지원용만' },
  { name: 'HU 베를린', note: '합격 후 자체 DSH 구조',
    apply: 'C1 필수',
    reg: 'TestDaF 4×4 · telc C1 HS ‘gut’↑ · Goethe C2 · 타 대학 DSH-2 (3년 이내)', goethe: '✗ 지원용만' },
  { name: '하이델베르크', note: '등록 시 제출',
    apply: '미술사는 지원 시 예외 아님',
    reg: 'TestDaF 4×4 · telc C1 HS · Goethe C2 · DSH-2', goethe: '✗ 등록 불가' },
  { name: '본', note: '본과정 지원 시점 미확인',
    apply: '지원 시점 요구 미확인',
    reg: 'TestDaF 4×4 · telc C1 HS ‘gut’/‘sehr gut’만 · Goethe C2', goethe: '✗ 등록 불가' },
  { name: '쾰른', note: '미술사 NC · TestAS 필수 · 추후 제출 불가', koln: true,
    apply: '7/15까지 DSH-2 동등 완성',
    reg: '동일 (지원 시 증서로 충족)', goethe: '✓ 인정 (유일)' }
];

const EN_BLOCKS = [
  { id: 'recall', title: '인출 복습 · 10분', sub: '지난주 표현을 백지에서 재현 — 못 떠올린 것만 표시' },
  { id: 'collect', title: '실무 표현 정리 · 10분', sub: '그 주 이메일·미팅에서 막힌 표현 3~5개를 자기 문장으로 (기밀·고유명사 제거)' },
  { id: 'input', title: '입력 · 15분', sub: 'British Council 이메일 유닛 1개 또는 BBC Work English 1편 — 표현 5개만 추출' },
  { id: 'output', title: '산출 · 10분', sub: '추출한 표현으로 이메일 5~7줄 또는 미팅 발언 1분 녹음' }
];
const EN_IDS = EN_BLOCKS.map((b) => b.id);

/** 주간 16h 템플릿 — 슬롯별 체크 셀 (총 16h = 0.5×5 + 1.5×5 + 3 + 3) */
const WEEK_SLOTS = [
  { id: 'commute', label: '평일 출퇴근', time: '30분 × 5', hours: 0.5, count: 5, days: ['월', '화', '수', '목', '금'],
    detail: '듣기(레벨 맞는 팟캐스트·뉴스) 또는 Anki · 새 문법 금지' },
  { id: 'evening', label: '평일 저녁', time: '90분 × 5', hours: 1.5, count: 5, days: ['월', '화', '수', '목', '금'],
    detail: '본진도 60분 + 산출 30분(쓰기·녹음 말하기, 요일 교대)' },
  { id: 'sat', label: '토요일', time: '3시간', hours: 3, count: 1, days: ['토'],
    detail: '본진도 2h + 주간 복습·오답 1h' },
  { id: 'sun', label: '일요일', time: '3시간', hours: 3, count: 1, days: ['일'],
    detail: '튜터·모의·첨삭 반영 1.5h + 읽기(미술사·인문) 1h + 다음 주 계획 30분' }
];

/* ---------- 저장소: 새 localStorage 키 (기존 데이터와 분리) ---------- */
function fresh() {
  return { v: 1, week1: {}, months: {}, weeks: {}, english: {}, updatedAt: null };
}

function load() {
  try {
    const raw = localStorage.getItem(TDAF_LS_KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw);
    const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
    return {
      v: 1,
      week1: obj(d && d.week1),
      months: obj(d && d.months),
      weeks: obj(d && d.weeks),
      english: obj(d && d.english),
      updatedAt: (d && d.updatedAt) || null
    };
  } catch (e) {
    return fresh();
  }
}

function persist(d) {
  d.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(TDAF_LS_KEY, JSON.stringify(d));
    return true;
  } catch (e) {
    return false;
  }
}

/* ---------- 날짜·주 계산 ---------- */
function clampWeek(i) { return Math.max(0, Math.min(TOTAL_WEEKS - 1, i)); }
function weekIndexOf(dateKey) { return clampWeek(Math.floor(diffDays(START_DATE, dateKey) / 7)); }
function shortRange(wi) {
  const s = addDays(START_DATE, wi * 7);
  const e = addDays(s, 6);
  const f = (x) => { const [, m, d] = x.split('-').map(Number); return `${m}.${d}`; };
  return `${f(s)} – ${f(e)}`;
}
function weekLabel(wi) {
  const today = todayKey();
  const inRange = today >= START_DATE;
  const nowIdx = weekIndexOf(today);
  const tag = wi === 0 ? ' · 시작 주' : (inRange && wi === nowIdx ? ' · 이번 주' : '');
  return `W${wi + 1} · ${shortRange(wi)}${tag}`;
}
function weekHours(d, wi) {
  const list = d.weeks['w' + (wi + 1)];
  const set = new Set(Array.isArray(list) ? list : []);
  let h = 0;
  for (const s of WEEK_SLOTS) for (let i = 0; i < s.count; i++) if (set.has(s.id + i)) h += s.hours;
  return Math.round(h * 10) / 10;
}
function countOn(map, ids) { return ids.reduce((n, id) => n + (map && map[id] ? 1 : 0), 0); }

/* ---------- HTML 조각 ---------- */
function tickBtn(ns, id, on, label) {
  return `<button class="tdaf-tick" type="button" data-tdaf-toggle="${esc(ns)}:${esc(id)}" aria-pressed="${on ? 'true' : 'false'}" aria-label="${esc(label)} 완료">✓</button>`;
}

function checkItem(ns, id, title, sub, on, plain) {
  return `
    <li class="${on ? 'is-done' : ''}">
      ${tickBtn(ns, id, on, title)}
      <div>${plain ? `<b>${esc(title)}</b>` : `<b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`}</div>
    </li>`;
}

function headHtml() {
  return `
    <section class="page-head">
      <span class="eyebrow">Deutschland · TestDaF 15M</span>
      <h1>A0에서 <em>TestDaF 4×4</em>까지,<br>15개월 로드맵.</h1>
      <p class="lede">2027-01-04 시작 · 65주 · 주 15~16시간. 2028/29 겨울학기 독일 6개 대학 학사(미술사·문화예술) 지원 기준.</p>
    </section>`;
}

function heroHtml(today) {
  const gateCards = GATES.map((g) => `
    <div class="tdaf-gate">
      <div class="tg-top"><span class="tg-label">${esc(g.label)}</span><b class="tg-dday">${ddayLabel(g.date, today)}</b></div>
      <p class="tg-when">${esc(g.when)}</p>
      <p class="tg-title">${esc(g.title)}</p>
      <p class="tg-sub">${esc(g.sub)}</p>
    </div>`).join('');
  return `
    <section class="card tdaf-hero" aria-label="목표와 게이트">
      <div class="tdaf-hero-top">
        <div class="tdaf-hero-main">
          <span class="eyebrow">Ziel · 목표</span>
          <h2 class="tdaf-target">2028-02~03 <em>TestDaF 1차</em></h2>
          <p class="small muted">TestDaF 디지털 전 영역 TDN 4 · 2028 일정 발표 대기 (2027 패턴: 디지털 03-03)</p>
        </div>
        <div class="tdaf-dday" role="img" aria-label="목표 시험까지 ${esc(ddayLabel(TDAF_TARGET_DATE, today))}">
          <b>${esc(ddayLabel(TDAF_TARGET_DATE, today))}</b>
          <small>목표까지</small>
        </div>
      </div>
      <div class="tdaf-meta-line">
        <span class="mini-chip domain">시작 2027-01-04 · ${esc(ddayLabel(START_DATE, today))}</span>
        <span class="mini-chip">본원서 마감 2028-07-15 · ${esc(ddayLabel('2028-07-15', today))}</span>
        <span class="mini-chip">2028/29 겨울학기 · 2028-10 입학</span>
      </div>
      <div class="tdaf-gates">${gateCards}</div>
      <ul class="tdaf-notes">
        <li><b>디지털 결합증명서 (2026-05-12~)</b> — 디지털 응시분 6개월 내 영역별 최고점 결합 · 29€ · 인정은 대학 재량 → 목표 6곳 서면 확인이 재응시 전략의 분기점</li>
        <li><b>VPD 유관전공 리스크</b> — 최대 리스크는 어학이 아니라 학력 자격(VPD 전공 제한) 판정. 어학과 <b>병행 확인</b> 필수 (2027 상반기 서류 감사)</li>
      </ul>
    </section>`;
}

function week1Html(d) {
  const w1 = d.week1 || {};
  const done = countOn(w1, WEEK1_IDS);
  const pre = WEEK1_PRE.map((p) => checkItem('week1', p.id, p.title, p.sub, !!w1[p.id])).join('');
  const days = WEEK1_DAYS.map((r, i) => {
    const id = 'd' + i;
    const on = !!w1[id];
    return `
      <li class="tdaf-w1d ${on ? 'is-done' : ''}">
        ${tickBtn('week1', id, on, `${r.date} 공부`)}
        <div class="w1d-main">
          <div class="w1d-head"><b>${esc(r.date)}</b><span class="w1d-anki">Anki · ${esc(r.anki)}</span></div>
          <div class="w1d-chips">
            <span class="w1d-chip"><i>ABC</i>${esc(r.abc)}</span>
            <a class="w1d-chip link" href="${esc(r.url)}" target="_blank" rel="noopener"><i>Nicos</i>${esc(r.nicos)} ↗</a>
          </div>
        </div>
      </li>`;
  }).join('');
  const qs = WEEK1_Q.map((q) => checkItem('week1', q.id, q.text, '', !!w1[q.id], true)).join('');
  const links = WEEK1_LINKS.map((l) => `<li><b>${esc(l.label)}</b> — <a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.url)}</a></li>`).join('');
  return `
    <section class="card tdaf-card" id="tdafWeek1">
      <div class="tdaf-sec-head">
        <div>
          <span class="eyebrow">Woche 1 · 2027-01-04 ~ 01-10</span>
          <h2 class="card-title">첫 주 시작 카드 <span class="mini-chip domain">하루 30~45분 · 0원</span></h2>
        </div>
        <span class="tdaf-count ${done === WEEK1_IDS.length ? 'all' : ''}" data-tdaf-count="week1">${done}/${WEEK1_IDS.length}</span>
      </div>
      <p class="small muted">회사 첫 주랑 겹치니까 이번 주는 이만큼만 해도 충분해요. (본 계획은 평일 1.5~2h, 주말 3h)</p>

      <h3 class="tdaf-h3">시작 전, 10분 <small>12/30 ~ 1/3</small></h3>
      <ul class="tdaf-check-list">${pre}</ul>

      <h3 class="tdaf-h3">첫 주 7일 <small>하루 30~45분</small></h3>
      <ul class="tdaf-w1days">${days}</ul>
      <ul class="tdaf-tips">
        <li>ABC 영상은 <b>소리 내서 따라 말하기</b>가 전부예요 — 조용히 보기만 하면 안 늘어요.</li>
        <li>Nicos Weg는 영상 1편 → 연습 문제 → 문법 한 줄 순서.</li>
        <li>토·일은 복습만. 새 내용은 넣지 않아요.</li>
      </ul>

      <h3 class="tdaf-h3">첫 주 끝, 1분 점검</h3>
      <ul class="tdaf-check-list">${qs}</ul>
      <p class="small muted">셋 다 “예”면 다음 주로: 나머지 알파벳(Au·Eu·Ei·ie, 숫자 0~12, Y·ß·Qu·X, J·Ä·Ö·Ü) + Abschlusstest, Nicos Weg “Zahlen von 1 bis 100”.</p>

      <details class="tdaf-links">
        <summary>첫 주 링크 11개 — DW · Anki</summary>
        <ul>${links}</ul>
      </details>
    </section>`;
}

function monthsHtml(d) {
  const done = countOn(d.months, MONTH_IDS);
  const rows = MONTHS.map((m) => {
    const on = !!(d.months && d.months[m.id]);
    return `
      <li class="tdaf-month ${m.gate ? 'is-gate' : ''} ${on ? 'is-done' : ''}" data-month="${esc(m.id)}">
        ${tickBtn('months', m.id, on, `${m.when} (${m.lv})`)}
        <div class="tm-main">
          <div class="tm-head">
            <span class="tm-num">M${m.n}</span>
            <b class="tm-when">${esc(m.when)}</b>
            <span class="tm-lv">${esc(m.lv)}</span>
            ${m.gate ? `<span class="tm-gate">${esc(m.gate)}</span>` : ''}
          </div>
          <p class="tm-row"><i>본진도</i><span>${esc(m.res)}</span></p>
          <p class="tm-row"><i>산출·점검</i><span>${m.check}</span></p>
        </div>
      </li>`;
  }).join('');
  return `
    <section class="card tdaf-card" id="tdafMonths">
      <div class="tdaf-sec-head">
        <div>
          <span class="eyebrow">15 Monate · 2027-01 ~ 2028-03 + 이후</span>
          <h2 class="card-title">15개월 월별 체크리스트 <span class="mini-chip domain">65주 · 975~1,040h</span></h2>
        </div>
        <span class="tdaf-count ${done === MONTHS.length ? 'all' : ''}" data-tdaf-count="months">${done}/${MONTHS.length}</span>
      </div>
      <div class="bar thin"><i id="tdafMonthBar" style="width:${Math.round((done / MONTHS.length) * 100)}%"></i></div>
      <p class="small muted">달마다 본진도 자료와 산출·점검(통과 기준)을 붙였어요. 게이트 달(M6·M9·M12)은 미달 시 분기가 정해져 있어요.</p>
      <ul class="tdaf-month-list">${rows}</ul>
    </section>`;
}

function trackerBodyHtml(d, wi) {
  const raw = d.weeks['w' + (wi + 1)];
  const done = new Set(Array.isArray(raw) ? raw : []);
  return WEEK_SLOTS.map((s) => `
    <div class="tdaf-slot">
      <div class="ts-head">
        <div class="ts-title"><b>${esc(s.label)}</b><span>${esc(s.time)}</span></div>
        <span class="ts-h">합 ${Math.round(s.hours * s.count * 10) / 10}h</span>
      </div>
      <p class="small muted ts-detail">${esc(s.detail)}</p>
      <div class="ts-days">
        ${s.days.map((dl, i) => {
          const cid = s.id + i;
          const on = done.has(cid);
          return `<button class="ts-day ${on ? 'on' : ''}" type="button" data-tdaf-cell="${cid}" aria-pressed="${on ? 'true' : 'false'}" title="${esc(dl)} ${esc(s.label)} · ${s.hours}h"><span>${esc(dl)}</span><b>${s.hours}h</b></button>`;
        }).join('')}
      </div>
    </div>`).join('');
}

function trackerHtml(d) {
  const h = weekHours(d, selWeek);
  const pct = Math.min(100, Math.round((h / WEEK_GOAL_H) * 100));
  const subText = h >= WEEK_GOAL_H ? '16h 달성 ✓ · 주간 목표 완료' : `${pct}% · 남은 시간 ${Math.round((WEEK_GOAL_H - h) * 10) / 10}h`;
  return `
    <section class="card tdaf-card" id="tdafTracker">
      <div class="tdaf-sec-head">
        <div>
          <span class="eyebrow">16 Stunden pro Woche</span>
          <h2 class="card-title">주간 16h 트래커</h2>
        </div>
        <div class="tdaf-wnav" role="group" aria-label="주 선택">
          <button class="btn xs ghost" type="button" data-wnav="prev" aria-label="이전 주" ${selWeek <= 0 ? 'disabled' : ''}>‹</button>
          <b id="tdafWeekLabel">${esc(weekLabel(selWeek))}</b>
          <button class="btn xs ghost" type="button" data-wnav="next" aria-label="다음 주" ${selWeek >= TOTAL_WEEKS - 1 ? 'disabled' : ''}>›</button>
        </div>
      </div>
      <div class="tdaf-week-total">
        <div class="twt-num"><b id="tdafWeekH">${h}</b><small>/ 16h</small></div>
        <div class="twt-bar">
          <div class="bar"><i id="tdafWeekBar" style="width:${pct}%"></i></div>
          <span class="small muted" id="tdafWeekSub">${esc(subText)}</span>
        </div>
      </div>
      <div id="tdafTrackerBody">${trackerBodyHtml(d, selWeek)}</div>
      <p class="small muted tdaf-note">합계 16h = 평일 2h×5(출퇴근 30분 포함) + 주말 3h×2. 평일 저녁이 60분으로 줄어든 주는 일요일 +2.5h로 보전하지 않으면 그 주는 13.5h로 기록하고 다음 주에 만회해요. 기록 없는 만회는 없어요.</p>
      <details class="tdaf-rules">
        <summary>TDN 3 방지 루틴 — 4영역 균형</summary>
        <ul>
          <li>월 1회 영역별 점수 기록표 · 최약 영역에 다음 달 산출 시간의 50% 배정 · 강한 영역은 주 1회 접촉만.</li>
          <li><b>듣기</b> 1회 재생 조건으로만 · 받아쓰기는 B1까지, B2부터는 메모 전략 훈련.</li>
          <li><b>말하기</b> 녹음식 과제(준비 시간 제한) 주 2회 — 회화와 별개로 형식 연습을 분리.</li>
          <li><b>쓰기</b> 독일어 개요 → 작성 → 첨삭 → 재작성 1세트 (한국어로 먼저 쓰고 번역 금지).</li>
          <li><b>읽기</b> 시간 제한 + 뒤로 돌아갈 수 없는 디지털 조건 재현.</li>
          <li class="tdaf-forbid">금지: 어휘 앱 단독 공부 · 주말 몰아치기 · B1 이하 형식 연습 조기 투입 · 모의 확인 없이 접수.</li>
        </ul>
      </details>
    </section>`;
}

function unisHtml() {
  const rows = UNIS.map((u) => `
    <tr class="${u.koln ? 'is-koln' : ''}">
      <td class="u-name">${esc(u.name)}<small>${esc(u.note)}</small></td>
      <td>${esc(u.apply)}</td>
      <td>${esc(u.reg)}</td>
      <td class="u-goethe ${u.koln ? 'yes' : 'no'}">${esc(u.goethe)}</td>
    </tr>`).join('');
  return `
    <section class="card tdaf-card" id="tdafUnis">
      <div class="tdaf-sec-head">
        <div>
          <span class="eyebrow">6 Universitäten · 2026-12-29 공식 규정 확인</span>
          <h2 class="card-title">6개 대학 인정 요약표 <span class="mini-chip domain">지원 시점 ↔ 등록 시점</span></h2>
        </div>
      </div>
      <p class="small muted tdaf-scroll-hint">표가 넓어요 — 옆으로 밀면 ‘Goethe C1’ 열까지 보여요.</p>
      <div class="tdaf-table-wrap">
        <table class="tdaf-table">
          <thead>
            <tr><th>대학</th><th>지원 시점</th><th>등록 시점 (DSH-2 동등)</th><th>Goethe C1</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <ul class="tdaf-facts">
        <li><b>공통 안전선</b> — <b>TestDaF 4×4</b> 또는 <b>telc C1 Hochschule ‘gut’ 이상</b>이면 6곳 등록 요건 전부 충족. telc 단순 합격(‘befriedigend’ 이하)은 FU·HU·본에서 탈락.</li>
        <li><b>Goethe C1</b> — 등록 인정은 <b>쾰른뿐</b>(유일). FU·HU는 지원 단계용, LMU·하이델베르크·본은 등록 불가.</li>
        <li><b>telc C1 Hochschule ‘gut’ 이상</b> 요구 대학 — <b>FU · HU · 본</b>.</li>
        <li>telc 한국 센터 표기 ‘C1’이 일반 C1인지 C1 Hochschule인지 접수 전 서면 확인 — 가장 비싼 함정.</li>
        <li>미술사에 DSH-3 상향 요구는 6곳 모두 없음 (2026-12-29 기준 · 2028/29 규정 재확인 필요).</li>
      </ul>
    </section>`;
}

function englishHtml(d) {
  const en = d.english || {};
  const done = countOn(en, EN_IDS);
  const blocks = EN_BLOCKS.map((b) => checkItem('english', b.id, b.title, b.sub, !!en[b.id])).join('');
  return `
    <section class="card tdaf-card" id="tdafEnglish">
      <div class="tdaf-sec-head">
        <div>
          <span class="eyebrow">Englisch · 0원</span>
          <h2 class="card-title">영어 최소 유지 루틴 <span class="mini-chip domain">주 1회 45분</span></h2>
        </div>
        <div class="tdaf-en-tools">
          <span class="tdaf-count ${done === EN_IDS.length ? 'all' : ''}" data-tdaf-count="english">${done}/${EN_IDS.length}</span>
          <button class="btn xs ghost" type="button" data-tdaf-reset="english">이번 주 초기화</button>
        </div>
      </div>
      <p class="small muted">독일어에 90%를 쓰면서 실무 영어(이메일·미팅·디자인 용어)를 잃지 않는 <b>유지 장치</b>예요 — 향상 장치가 아니에요.</p>
      <ul class="tdaf-check-list">${blocks}</ul>
      <div class="tdaf-en-meta">
        <p class="small"><b>30분 축소판</b> — 인출 10분 + 입력 10분 + 산출 10분 (입력은 격주)</p>
        <p class="small muted">독일어 시간 침범 금지 · 영어 교재 신규 구매 금지 · 월 1회 디자인·브랜드 용어 10개를 ‘클라이언트에게 설명하는 문장’으로 · 분기 1회 이메일 1통을 사전 없이 15분 안에 쓰는지 자가 점검</p>
        <p class="small muted">0원 도구: British Council LearnEnglish 이메일 유닛 · BBC Work English · Adobe Express / Akrivi / Unit North 디자인 용어집</p>
      </div>
    </section>`;
}

function footHtml(d) {
  const saved = d.updatedAt ? ` · 마지막 저장 ${esc(String(d.updatedAt).slice(0, 16).replace('T', ' '))} UTC` : '';
  return `
    <p class="small muted tdaf-foot">진행 상태는 이 기기의 localStorage 키 <code>nayu.lang.tdaf.v1</code>에만 저장돼요 — 기존 학습 기록(<code>nayu.lang.v2.state</code>)은 건드리지 않아요${saved}</p>
    <p class="small muted tdaf-foot">출처: 「독일 명문대 학사 유학 — A0→TestDaF 4×4 15개월 커리큘럼 + 시험·입학 전략」(2026-12-29 확인) + 첫 주 시작 카드. 2028년 시험 일정·2028/29 입학 규정은 미공고(‘발표 대기’) — 접수·지원 전 대학·시험기관 공식 페이지로 재확인.</p>`;
}

/* ---------- 상태 갱신 (재렌더 없이 DOM만 패치 → 스크롤 위치 유지) ---------- */
function refreshCounts(root, d) {
  const setCount = (name, on, total) => {
    const el = root.querySelector(`[data-tdaf-count="${name}"]`);
    if (!el) return;
    el.textContent = `${on}/${total}`;
    el.classList.toggle('all', on === total);
  };
  setCount('week1', countOn(d.week1, WEEK1_IDS), WEEK1_IDS.length);
  const mDone = countOn(d.months, MONTH_IDS);
  setCount('months', mDone, MONTHS.length);
  const bar = root.querySelector('#tdafMonthBar');
  if (bar) bar.style.width = Math.round((mDone / MONTHS.length) * 100) + '%';
  setCount('english', countOn(d.english, EN_IDS), EN_IDS.length);
}

function updateWeekTotal(root, d) {
  const h = weekHours(d, selWeek);
  const pct = Math.min(100, Math.round((h / WEEK_GOAL_H) * 100));
  const hEl = root.querySelector('#tdafWeekH');
  if (hEl) hEl.textContent = String(h);
  const bar = root.querySelector('#tdafWeekBar');
  if (bar) bar.style.width = pct + '%';
  const sub = root.querySelector('#tdafWeekSub');
  if (sub) sub.textContent = h >= WEEK_GOAL_H ? '16h 달성 ✓ · 주간 목표 완료' : `${pct}% · 남은 시간 ${Math.round((WEEK_GOAL_H - h) * 10) / 10}h`;
}

function handleClick(e, root) {
  const t = e.target.closest('[data-tdaf-toggle]');
  if (t) {
    const raw = t.getAttribute('data-tdaf-toggle') || '';
    const sep = raw.indexOf(':');
    const ns = raw.slice(0, sep);
    const id = raw.slice(sep + 1);
    if (!['week1', 'months', 'english'].includes(ns) || !id) return;
    const d = load();
    const on = !d[ns][id];
    if (on) d[ns][id] = true; else delete d[ns][id];
    persist(d);
    t.setAttribute('aria-pressed', on ? 'true' : 'false');
    const li = t.closest('li');
    if (li) li.classList.toggle('is-done', on);
    refreshCounts(root, d);
    return;
  }

  const cell = e.target.closest('[data-tdaf-cell]');
  if (cell) {
    const cid = cell.getAttribute('data-tdaf-cell');
    const d = load();
    const wk = 'w' + (selWeek + 1);
    const cur = Array.isArray(d.weeks[wk]) ? d.weeks[wk].slice() : [];
    const i = cur.indexOf(cid);
    const on = i < 0;
    if (on) cur.push(cid); else cur.splice(i, 1);
    d.weeks[wk] = cur;
    persist(d);
    cell.classList.toggle('on', on);
    cell.setAttribute('aria-pressed', on ? 'true' : 'false');
    updateWeekTotal(root, d);
    return;
  }

  const nav = e.target.closest('[data-wnav]');
  if (nav) {
    const dir = nav.getAttribute('data-wnav') === 'prev' ? -1 : 1;
    const next = clampWeek(selWeek + dir);
    if (next === selWeek) return;
    selWeek = next;
    const d = load();
    const body = root.querySelector('#tdafTrackerBody');
    if (body) body.innerHTML = trackerBodyHtml(d, selWeek);
    const label = root.querySelector('#tdafWeekLabel');
    if (label) label.textContent = weekLabel(selWeek);
    const prevBtn = root.querySelector('[data-wnav="prev"]');
    const nextBtn = root.querySelector('[data-wnav="next"]');
    if (prevBtn) prevBtn.disabled = selWeek <= 0;
    if (nextBtn) nextBtn.disabled = selWeek >= TOTAL_WEEKS - 1;
    updateWeekTotal(root, d);
    return;
  }

  const reset = e.target.closest('[data-tdaf-reset]');
  if (reset) {
    const ns = reset.getAttribute('data-tdaf-reset');
    if (!['week1', 'months', 'english'].includes(ns)) return;
    const d = load();
    d[ns] = {};
    persist(d);
    root.querySelectorAll(`[data-tdaf-toggle^="${ns}:"]`).forEach((b) => {
      b.setAttribute('aria-pressed', 'false');
      const li = b.closest('li');
      if (li) li.classList.remove('is-done');
    });
    refreshCounts(root, d);
    toast('영어 루틴 체크를 초기화했어요');
  }
}

/* ---------- 엔트리 ---------- */
export function render(ctx) {
  const today = todayKey();
  if (selWeek == null) selWeek = weekIndexOf(today);
  const d = load();
  const root = document.createElement('div');
  root.className = 'view view-tdaf';
  root.innerHTML = `
    ${headHtml()}
    ${heroHtml(today)}
    ${week1Html(d)}
    ${monthsHtml(d)}
    ${trackerHtml(d)}
    ${unisHtml()}
    ${englishHtml(d)}
    ${footHtml(d)}
  `;
  root.addEventListener('click', (e) => handleClick(e, root));
  return root;
}
