import { esc, html, articleClass, posLabel, speak, toast, icon } from '../ui.js';
import { dueCounts, recordReview, weeklyReport, getState, activeLang } from '../store.js';
import { grade, previewIntervals, isDue, isMistakeToday, retrievability, overdueDays, dueLabel, todayKey, intervalLabel } from '../fsrs.js';
import { langInfo, ttsLang, defaultTrackId } from '../langs.js';
import { characterImg, luaLine } from '../character.js';
import { currentLevel, levelCloseness } from '../curriculum.js';
import { weakCardIds } from '../stats.js';

let S = null; // 현재 세션 (앱 재렌더 사이에 유지)
let keyHandler = null;

function buildQueue(state, scope) {
  const today = todayKey();
  const st = state;
  const lang = activeLang(state);
  const level = currentLevel(st, lang);
  const dc = dueCounts(st, today, lang, level);
  const lvlRank = (c) => levelCloseness(c.cefr, level);
  const maxReview = st.profile.settings.maxReview || 15;
  const vocab = st.vocab.filter((c) => (c.lang || 'de') === lang);
  let ids = [];
  if (scope === 'week') {
    const rep = weeklyReport(st, today, lang);
    ids = rep.weekDueAgain.slice(0, 15);
  } else if (scope === 'weak') {
    // v2.2: 오답·Again·난이도 기반 약점 카드 모아 복습
    ids = weakCardIds(st, lang, 15);
  } else if (scope === 'mistake') {
    ids = vocab.filter((c) => isMistakeToday(c.fsrs, today)).slice(0, 15).map((c) => c.id);
  } else {
    // 오늘 오답 환류 카드가 항상 맨 앞에 오도록 정렬 + v2.1 현재 레벨(A0 등) 카드 우선
    const misRank = (c) => (isMistakeToday(c.fsrs, today) || c.fsrs.mistake ? 0 : 1);
    const learning = vocab
      .filter((c) => c.fsrs.last_review && isDue(c.fsrs, today))
      .sort((a, b) => misRank(a) - misRank(b) || lvlRank(a) - lvlRank(b) || (a.fsrs.due < b.fsrs.due ? -1 : a.fsrs.due > b.fsrs.due ? 1 : (b.fsrs.lapses || 0) - (a.fsrs.lapses || 0)))
      .slice(0, maxReview);
    const freshAll = vocab.filter((c) => !c.fsrs.last_review);
    const forced = freshAll.filter((c) => c.forceToday);
    const others = freshAll
      .filter((c) => !c.forceToday)
      .map((c, i) => ({ c, i }))
      .sort((a, b) => misRank(a.c) - misRank(b.c) || lvlRank(a.c) - lvlRank(b.c) || a.i - b.i)
      .map((x) => x.c);
    const freshCount = Math.max(dc.newLeft, forced.length);
    const fresh = [...forced, ...others].slice(0, freshCount);
    ids = [...learning.map((c) => c.id), ...fresh.map((c) => c.id)];
  }
  return ids;
}

function newSession(scope, state) {
  const ids = buildQueue(state, scope);
  const lang = activeLang(state);
  const level = currentLevel(state, lang);
  return {
    sig: scope + '|' + lang + '|' + todayKey() + '|' + level + '|' + ids.join(','),
    scope, lang, level, ids, idx: 0, revealed: false,
    stats: { again: 0, good: 0, easy: 0 },
    finished: ids.length === 0,
    emptyAtStart: ids.length === 0,
    startedAt: Date.now()
  };
}

export function render(ctx) {
  const { state, navigate, params } = ctx;
  const scope = params.get('scope') || 'today';
  const today = todayKey();
  const lang = activeLang(state);

  if (!S || S.scope !== scope || !S.sig.startsWith(scope + '|' + lang + '|' + today + '|') || S.level !== currentLevel(state, lang)) {
    S = newSession(scope, state);
  }
  // 카드가 사라졌으면 안전하게 다음으로
  while (S.idx < S.ids.length && !state.vocab.find((c) => c.id === S.ids[S.idx])) S.idx++;

  const root = document.createElement('div');
  root.className = 'view view-review';

  if (S.finished || S.idx >= S.ids.length) {
    root.appendChild(renderDone(ctx));
    attachKeys(null);
    return root;
  }

  const card = state.vocab.find((c) => c.id === S.ids[S.idx]);
  const total = S.ids.length;
  const f = card.fsrs;
  const isNewCard = !f.last_review;
  const prev = previewIntervals(f);
  const source = state.sources.find((s) => s.id === card.source_id);
  const mistake = isMistakeToday(f, today);
  const tts = ttsLang(card.lang || 'de');
  const meta = [
    card.lang !== 'de' && card.lang ? langInfo(card.lang).name : '',
    card.roman ? esc(card.roman) : '',
    card.plural ? `복수 ${esc(card.plural)}` : '',
    card.cefr ? esc(card.cefr) : '',
    posLabel(card.pos),
    ...(card.tags || []).map(esc)
  ].filter(Boolean);

  root.innerHTML = `
    <div class="review-top">
      <button class="icon-btn" data-go="#/today" aria-label="홈으로">${icon('back')}</button>
      <div class="review-top-mid">
        <span class="eyebrow">${scope === 'week' ? '이번 주 틀린 카드' : scope === 'weak' ? '약점 집중 복습' : scope === 'mistake' ? '오늘 오답 카드' : 'FSRS-lite 복습'} · ${esc(langInfo(lang).short)}</span>
        <span class="small muted">${S.idx + 1} / ${total}</span>
      </div>
      <span class="badge ${isNewCard ? 'badge-soft' : 'badge-accent'}">${isNewCard ? '새 카드' : mistake ? '오늘 오답' : dueLabel(f.due, today)}</span>
    </div>
    <div class="bar thin"><i style="width:${Math.round((S.idx / total) * 100)}%"></i></div>

    <section class="card review-card ${S.revealed ? 'is-revealed' : ''}" id="reviewCard">
      <div class="review-tags">
        <span class="chip static">${esc(langInfo(card.lang || 'de').short)} · ${esc(card.cefr || 'A1')}</span>
        <span class="chip static">${esc(posLabel(card.pos))}</span>
        ${mistake ? '<span class="chip static warn">오답 환류</span>' : ''}
        ${f.lapses ? `<span class="chip static">Again ${f.lapses}회</span>` : ''}
      </div>

      <div class="review-front">
        <div class="review-word ${articleClass(card.article)}">
          ${card.article ? `<span class="article-badge ${articleClass(card.article)}">${esc(card.article)}</span>` : ''}
          <span class="word-text">${esc(card.headword)}</span>
          <button class="icon-btn speak-btn" data-speak="${esc(card.headword)}" data-lang="${esc(tts)}" aria-label="발음 듣기">${icon('speaker')}</button>
        </div>
        ${card.roman ? `<div class="review-roman">${esc(card.roman)}</div>` : ''}
        ${!S.revealed ? '<p class="reveal-hint">뜻을 떠올려 보고 탭해서 확인하세요 · <kbd>Space</kbd></p>' : ''}
      </div>

      ${S.revealed ? `
      <div class="review-back">
        <div class="meaning">${esc(card.meaning_ko)}</div>
        ${card.example_de ? `
          <div class="example-box">
            <div class="example-de">${esc(card.example_de)} <button class="icon-btn tiny" data-speak="${esc(card.example_de)}" data-lang="${esc(tts)}" aria-label="예문 듣기">${icon('speaker')}</button></div>
            <div class="example-ko">${esc(card.example_ko || '')}</div>
          </div>` : ''}
        <div class="meta-row">${meta.map((m) => `<span class="meta-item">${m}</span>`).join('')}</div>
        <div class="fsrs-line">
          간격 ${f.interval ? intervalLabel(f.interval) : '신규'} · 안정성 S ${f.stability || 0}일 · 난이도 D ${f.difficulty} · 회상확률 R ${Math.round(retrievability(f, today) * 100)}%
          ${source ? ' · 출처: ' + esc(source.title) : ''}
        </div>
      </div>` : ''}
    </section>

    ${!S.revealed ? `
      <button class="btn primary block btn-lg" id="revealBtn">뜻 보기 <kbd>Space</kbd></button>
      <p class="center small muted">모르면 바로 보기를 눌러도 돼요. Again은 내일 다시 와요.</p>
    ` : `
      <div class="rate-grid">
        <button class="rate-btn again" data-rate="again">
          <span class="rate-label">다시</span><span class="rate-sub">Again · ${intervalLabel(prev.again)}</span><kbd>1</kbd>
        </button>
        <button class="rate-btn good" data-rate="good">
          <span class="rate-label">좋음</span><span class="rate-sub">Good · ${intervalLabel(prev.good)}</span><kbd>2</kbd>
        </button>
        <button class="rate-btn easy" data-rate="easy">
          <span class="rate-label">쉬움</span><span class="rate-sub">Easy · ${intervalLabel(prev.easy)}</span><kbd>3</kbd>
        </button>
      </div>
      <p class="center small muted">Good: 1→3→7→14→30일 · Easy: Good 간격 ×2.5 · Again: 내일</p>
    `}
  `;

  const reveal = () => { if (!S.revealed) { S.revealed = true; ctx.refresh(); } };
  const rate = (rating) => {
    if (!S.revealed) return;
    recordReview(card.id, rating, { day: today });
    S.stats[rating] += 1;
    S.idx += 1;
    S.revealed = false;
    if (S.idx >= S.ids.length) S.finished = true;
    ctx.refresh();
  };

  root.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); return; }
    const sp = e.target.closest('[data-speak]');
    if (sp) { e.stopPropagation(); speak(sp.getAttribute('data-speak'), sp.getAttribute('data-lang') || tts, { rate: state.profile.settings.voiceRate || 0.9 }); return; }
    if (e.target.closest('#revealBtn') || (e.target.closest('#reviewCard') && !S.revealed)) { reveal(); return; }
    const rb = e.target.closest('[data-rate]');
    if (rb) rate(rb.getAttribute('data-rate'));
  });

  attachKeys((e) => {
    if (!document.body.contains(root)) return;
    if (e.key === ' ' || e.key === 'Enter') {
      if (!S.revealed) { e.preventDefault(); reveal(); }
    } else if (S.revealed) {
      const map = { '1': 'again', '2': 'good', '3': 'easy', 'a': 'again', 'g': 'good', 'e': 'easy' };
      const r = map[e.key.toLowerCase()];
      if (r) { e.preventDefault(); rate(r); }
    }
  });

  return root;
}

function attachKeys(fn) {
  if (keyHandler) window.removeEventListener('keydown', keyHandler);
  keyHandler = fn;
  if (fn) window.addEventListener('keydown', fn);
}

function renderDone(ctx) {
  const { state, navigate } = ctx;
  const today = todayKey();
  const lang = activeLang(state);
  const total = (S.stats.again + S.stats.good + S.stats.easy) || 0;
  const dc = dueCounts(state, today, lang, currentLevel(state, lang));
  const done = !S.emptyAtStart && S.idx > 0;
  const lua = luaLine(state, today, dc);
  const g = state.gamification;
  const wrap = document.createElement('div');
  wrap.className = 'done-wrap';
  wrap.innerHTML = `
    <section class="card done-card">
      <div class="done-lua">${characterImg({ mood: done ? 'praise' : lua.mood, item: g.equippedItem || 'moon_beret', size: 72 })}</div>
      <h1>${done ? '오늘 복습 완료!' : S.scope === 'week' ? '이번 주에 틀린 카드가 없어요' : S.scope === 'weak' ? '약점 카드가 없어요' : S.scope === 'mistake' ? '오늘 오답 카드가 없어요' : '오늘 복습할 카드가 없어요'}</h1>
      <p class="small muted">${esc(langInfo(lang).name)} · ${esc(lua.moodLabel)}</p>
      <p class="lua-line center">“${esc(done ? luaLine(state, today, dc).line : lua.line)}”</p>
      ${done ? `
      <div class="done-stats">
        <div><b>${total}</b><span>복습한 카드</span></div>
        <div><b>${S.stats.good + S.stats.easy}</b><span>기억 성공</span></div>
        <div><b>${S.stats.again}</b><span>다시 볼 카드</span></div>
      </div>
      <p class="small muted">오늘 고른 것: Good ${S.stats.good} · Easy ${S.stats.easy} · Again ${S.stats.again} (Again은 내일 다시 와요)</p>` : `
      <p class="lede">${dc.totalDue ? `지금 복습 큐에 ${dc.totalDue}장이 있어요.` : '새 카드는 내일 다시 만나요.'}</p>`}
      <div class="done-actions">
        <button class="btn primary block btn-lg" data-go="#/learn">오늘의 레슨 보기 →</button>
        <button class="btn soft block" data-go="#/speak">말하기 역할극 하기</button>
        <button class="btn ghost block" data-go="#/today">홈으로</button>
      </div>
    </section>`;
  wrap.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); }
  });
  // 세션은 완료 상태로 두되, 다음에 복습 탭을 다시 열면 새 세션을 만들 수 있게 서명 무효화
  S.sig = '__done__';
  return wrap;
}

/** 다른 곳에서 복습 세션을 강제로 새로 시작할 때 (e.g. 오늘 오답 다시 보기) */
export function resetReviewSession() { S = null; }
