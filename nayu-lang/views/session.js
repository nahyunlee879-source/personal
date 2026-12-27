/* ============================================================
 * views/session.js — v3.0 닫힌 학습 루프 세션 (#/session?mode=10 | 3)
 * ------------------------------------------------------------
 *  1) 복습 인출 — 뜻을 보고 대상 언어로 떠올리기 (힌트 사다리: 예문 → 정답 보기)
 *     · 맞히면 FSRS Good/Easy, 틀리거나 힌트를 보면 Again(내일) + 오답 보충 큐
 *     · 하트 처벌 없음 — 틀려도 다음 날 다시 만나요
 *  2) 새 패턴·레슨 — 오늘의 다음 레슨 1개(없으면 새 문장 패턴 1개)
 *  3) 말하기·쉐도잉 — 쉐도잉 문장 2개 소리 내어 따라 말하기 (TTS 정상/느리게)
 *  4) 리포트 — 성공/다시/XP·자동 복습 예약 요약
 *  바쁜 날 3분 세션: 복습 최대 6장 → 바로 리포트
 * ============================================================ */
import { esc, icon, toast, speak, stopSpeak, posLabel } from '../ui.js';
import { activeLang, recordReview, recordShadowing, recordSentenceReview, toggleLesson, dueCounts } from '../store.js';
import { todayKey, previewIntervals, addDays, dueLabel, parseDayKey } from '../fsrs.js';
import { langInfo, ttsLang, defaultTrackId } from '../langs.js';
import { currentLevel, levelCloseness } from '../curriculum.js';
import { nextLesson } from './today.js';
import { characterImg } from '../character.js';
import { checklist } from '../routine.js';

let S = null; // 세션 상태 (앱 렌더 사이에 유지)

const MODE_LABEL = { 10: '표준 세션 10분', 3: '바쁜 날 3분' };

function misRank(c, today) {
  const f = c.fsrs || {};
  const mt = (f.history || []).some((h) => h.d === today && h.r === 'mistake');
  return mt || f.mistake ? 0 : 1;
}

function buildQueue(state, lang, mode) {
  const today = todayKey();
  const maxN = mode === 3 ? 6 : 15;
  const lv = currentLevel(state, lang);
  const vocab = state.vocab.filter((c) => (c.lang || 'de') === lang);
  const due = vocab
    .filter((c) => c.fsrs && c.fsrs.last_review && c.fsrs.due <= today)
    .sort((a, b) => misRank(a, today) - misRank(b, today) || levelCloseness(a.cefr, lv) - levelCloseness(b.cefr, lv) || (a.fsrs.due < b.fsrs.due ? -1 : a.fsrs.due > b.fsrs.due ? 1 : 0));
  const dueIds = new Set(due.map((c) => c.id));
  const weak = vocab
    .filter((c) => !dueIds.has(c.id) && c.fsrs && ((c.mistakeCount || 0) > 0 || (c.fsrs.lapses || 0) > 0))
    .sort((a, b) => (b.mistakeCount || 0) - (a.mistakeCount || 0) || (b.fsrs.lapses || 0) - (a.fsrs.lapses || 0) || levelCloseness(a.cefr, lv) - levelCloseness(b.cefr, lv));
  const fresh = vocab
    .filter((c) => c.fsrs && !c.fsrs.last_review)
    .map((c, i) => ({ c, i }))
    .sort((a, b) => levelCloseness(a.c.cefr, lv) - levelCloseness(b.c.cefr, lv) || a.i - b.i)
    .map((x) => x.c);
  const dc = dueCounts(state, today, lang, lv);
  const freshLimit = Math.max(3, Math.min(5, dc.newLeft || 0));
  const cand = [...due, ...weak, ...fresh.slice(0, freshLimit)];
  const seen = new Set();
  const ids = [];
  for (const c of cand) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    ids.push(c.id);
    if (ids.length >= maxN) break;
  }
  // due·약한 카드가 부족하면 새 카드로 채워 세션이 비지 않게
  if (ids.length < maxN) {
    for (const c of fresh) {
      if (ids.length >= maxN) break;
      if (!seen.has(c.id)) { seen.add(c.id); ids.push(c.id); }
    }
  }
  let source = 'due';
  if (!due.length) source = weak.length ? 'weak' : 'new';
  return { ids, source };
}

function pickShadowing(seed, lang, today) {
  const list = (seed && seed.shadowing && seed.shadowing[lang]) || [];
  if (!list.length) return [];
  const dayIdx = Math.floor(parseDayKey(today).getTime() / 86400000) % list.length;
  const out = [];
  for (let i = 0; i < Math.min(2, list.length); i++) out.push(list[(dayIdx + i) % list.length]);
  return out;
}

function prepLesson(state, seed, lang, today) {
  const tid = defaultTrackId(state, lang);
  const nl = tid ? nextLesson(state, tid) : null;
  if (nl && nl.lesson) {
    const l = nl.lesson;
    const sub = [l.topic, l.grammar, l.ko, l.topics, l.series].filter(Boolean).join(' · ');
    return { kind: 'lesson', trackId: nl.track.id, trackTitle: nl.track.title, no: l.no, title: l.title, sub, url: l.url || '' };
  }
  const sents = (state.sentences || []).filter((s) => (s.lang || 'de') === lang);
  const pick = sents.find((s) => s.fsrs && !s.fsrs.last_review) || sents[0] || null;
  if (pick) return { kind: 'sentence', senId: pick.id, text: pick.text, text_ko: pick.text_ko || '', tip: pick.tip || '' };
  return null;
}

function newSession(mode, state, seed) {
  const lang = activeLang(state);
  const today = todayKey();
  const { ids, source } = buildQueue(state, lang, mode);
  const stages = mode === 3 ? ['review', 'report'] : ['review', 'lesson', 'speak', 'report'];
  return {
    mode, lang, today, ids, source, idx: 0, stage: 'review', stages,
    cardState: { phase: 'ask', hint: 0, attempts: 0, pending: null, typed: '', error: false },
    results: { again: 0, good: 0, easy: 0 },
    reviewed: [], againIds: [],
    startXp: state.gamification.xp,
    lesson: prepLesson(state, seed, lang, today), lessonDone: false,
    shadow: pickShadowing(seed, lang, today), speakIdx: 0, speakDone: 0,
    finished: false, startedAt: Date.now()
  };
}

function ensureSession(ctx) {
  const mode = ctx.params.get('mode') === '3' ? 3 : 10;
  const lang = activeLang(ctx.state);
  if (S && (S.mode !== mode || S.lang !== lang || S.today !== todayKey())) S = null;
  if (!S) S = newSession(mode, ctx.state, ctx.seed);
  return S;
}

export function leave() {
  stopSpeak();
}

/* ---------- 답안 정규화 ---------- */
function norm(s) {
  return String(s == null ? '' : s)
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[.,!?;:'"`´’‘“”()\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function stripArt(s) {
  return s.replace(/^(der|die|das|ein|eine|einen|einem|einer|eines|kein|keine|keinen|keinem|le|la|les|un|une|des|du|de)\s+/, '').trim();
}
function answerOk(card, typed) {
  const t = norm(typed);
  if (!t) return false;
  const hw = norm(card.headword);
  const candidates = new Set([hw, stripArt(hw)]);
  if (card.article) candidates.add(norm(card.article + ' ' + card.headword));
  if (card.plural) candidates.add(norm(card.plural));
  if (candidates.has(t)) return true;
  if (stripArt(t) === stripArt(hw)) return true;
  return false;
}

function gradeCard(cardId, rating) {
  recordReview(cardId, rating, { bonusXp: 5 });
  S.results[rating] = (S.results[rating] || 0) + 1;
  S.reviewed.push({ id: cardId, rating });
  if (rating === 'again') S.againIds.push(cardId);
}

function resetCardState() {
  S.cardState = { phase: 'ask', hint: 0, attempts: 0, pending: null, typed: '', error: false };
}

function advanceAfterReview() {
  if (S.idx >= S.ids.length) {
    if (S.mode === 3) { S.stage = 'report'; S.finished = true; }
    else { S.stage = 'lesson'; }
  }
}

/* ---------- 렌더 ---------- */
export function render(ctx) {
  const { state, navigate, seed } = ctx;
  ensureSession(ctx);
  const lang = S.lang;
  const info = langInfo(lang);
  const tts = ttsLang(lang);

  if (S.stage === 'review' && S.idx >= S.ids.length) advanceAfterReview();

  const root = document.createElement('div');
  root.className = 'view view-session sess-mode-' + S.mode;

  const stageIdx = S.stages.indexOf(S.stage);
  const stageLabels = S.mode === 3
    ? { review: '1. 복습 인출', report: '2. 리포트' }
    : { review: '1. 복습 인출', lesson: '2. 새 패턴·말하기', speak: '3. 상황 적용', report: '4. 리포트' };

  const head = `
    <section class="sess-hero">
      <div class="sess-hero-top">
        <button class="btn xs ghost sess-home" data-go="#/today">${icon('back')} 홈</button>
        <div class="sess-ribbon"><span class="sess-ribbon-en">${S.mode === 3 ? 'Heute, drei Minuten' : 'Heute, zehn Minuten'}</span><span class="sess-ribbon-ko">${esc(MODE_LABEL[S.mode])} · ${esc(info.short)} ${esc(currentLevel(state, lang))}</span></div>
        <span class="sess-lua">${characterImg({ mood: S.stage === 'report' ? 'cheer' : 'think', item: (state.gamification && state.gamification.equippedItem) || 'moon_beret', size: 44 })}</span>
      </div>
      <ol class="sess-stages" aria-label="세션 단계 진행">
        ${S.stages.map((st, i) => `<li class="${st === S.stage ? 'on' : ''} ${i < stageIdx ? 'done' : ''}">${esc(stageLabels[st])}</li>`).join('')}
      </ol>
    </section>`;

  let bodyHtml = '';
  if (S.stage === 'review') bodyHtml = renderReview(state, lang, tts);
  else if (S.stage === 'lesson') bodyHtml = renderLesson(state, lang, tts);
  else if (S.stage === 'speak') bodyHtml = renderSpeak(state, lang, tts);
  else bodyHtml = renderReport(state, lang);

  root.innerHTML = head + bodyHtml;
  wire(root, ctx, tts);

  // 타이핑 입력이 있으면 포커스 (데스크톱 위주, 모바일은 키보드 과호출 방지)
  const inp = root.querySelector('#sessInput');
  if (inp && S.stage === 'review' && S.cardState.phase === 'ask') {
    try { if (window.innerWidth > 700) inp.focus({ preventScroll: true }); } catch (e) {}
    inp.addEventListener('input', () => { S.cardState.typed = inp.value; });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submitAnswer(ctx); }
    });
  }
  return root;
}

/* ---------- 1) 복습 인출 ---------- */
function renderReview(state, lang, tts) {
  const today = todayKey();
  const card = state.vocab.find((c) => c.id === S.ids[S.idx]);
  if (!card) { S.idx += 1; advanceAfterReview(); return `<div class="empty-card">카드를 찾을 수 없어 다음으로 넘어갔어요.</div>`; }
  const total = S.ids.length;
  const cs = S.cardState;
  const artCls = card.article === 'der' ? 'der' : card.article === 'die' ? 'die' : card.article === 'das' ? 'das' : '';
  const sourceNote = S.source === 'due'
    ? `오늘 due 카드 ${total}장을 인출해요.`
    : S.source === 'weak'
      ? `오늘 due 카드가 없어서 약한 단어·새 단어로 인출 연습을 해요.`
      : `오늘 due 카드가 없어서 새 단어로 인출 연습을 해요.`;
  const pct = Math.round((S.idx / total) * 100);

  const hintHtml = cs.hint >= 1 && cs.phase === 'ask' ? `
    <div class="sess-hint">
      <span class="mini-chip">힌트 1 · 예문</span>
      ${card.example_de ? `<p class="sess-ex">${esc(card.example_de)}</p>` : '<p class="sess-ex muted">예문이 없어 첫 글자 힌트로 넘어가요.</p>'}
      ${card.example_ko ? `<p class="small muted">${esc(card.example_ko)}</p>` : ''}
    </div>` : '';

  let cardBody = '';
  if (cs.phase === 'ask') {
    cardBody = `
      <div class="sess-meta"><span class="chip static">${esc(langInfo(lang).short)} · ${esc(card.cefr || 'A1')}</span><span class="chip static">${esc(posLabel(card.pos))}</span>${(card.mistakeCount || 0) > 0 ? `<span class="chip static warn">오답 ${card.mistakeCount}회</span>` : ''}</div>
      <p class="sess-prompt">뜻을 보고 <b>${esc(langInfo(lang).name)}</b>로 떠올려 보세요</p>
      <div class="sess-meaning">${esc(card.meaning_ko)}</div>
      <div class="sess-input-row">
        <input id="sessInput" class="sess-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(langInfo(lang).name)}로 적어 보세요" aria-label="떠올린 ${esc(langInfo(lang).name)} 단어 입력" value="${esc(cs.typed || '')}">
        <button class="btn primary" data-check>확인</button>
      </div>
      ${cs.error ? `<p class="sess-error">아직이에요 — 다시 떠올려 보거나 힌트를 봐요. (틀려도 처벌 없음)</p>` : ''}
      ${hintHtml}
      <div class="sess-btn-row">
        ${cs.hint === 0 && card.example_de ? '<button class="btn sm ghost" data-hint>힌트 1 · 예문 보기</button>' : ''}
        <button class="btn sm soft" data-self>소리 내어 말했어요 (자가 체크)</button>
        <button class="btn sm ghost" data-reveal>정답 보고 복습 예약</button>
      </div>`;
  } else if (cs.phase === 'ok') {
    const f = card.fsrs;
    const pv = previewIntervals(f);
    const days = cs.pending === 'easy' ? pv.easy : pv.good;
    const due = addDays(today, days);
    cardBody = `
      <div class="sess-result ok" role="status">
        <div class="sess-answer">${card.article ? `<span class="sess-art ${artCls}">${esc(card.article)}</span> ` : ''}${esc(card.headword)}</div>
        <p class="sess-meaning-sub">${esc(card.meaning_ko)}${card.roman ? ` · ${esc(card.roman)}` : ''}</p>
        ${card.example_de ? `<p class="sess-ex">${esc(card.example_de)}</p><p class="small muted">${esc(card.example_ko || '')}</p>` : ''}
        <p class="ok-line">인출 성공! 다음 복습 간격이 길어졌어요.</p>
        <p class="small muted">다음 복습: ${esc(dueLabel(due, today))}${days >= 3 ? ` (${esc(due)})` : ''} · XP +10</p>
        <div class="sess-btn-row">
          <button class="btn sm soft" data-sess-speak data-text="${esc((card.article ? card.article + ' ' : '') + card.headword)}">${icon('speaker')} 듣기</button>
          <button class="btn sm ghost" data-grade="easy">너무 쉬웠어요 (간격 길게)</button>
          <button class="btn primary" data-grade="good">다음 카드 →</button>
        </div>
      </div>`;
  } else {
    // phase 'again'
    cardBody = `
      <div class="sess-result again" role="status">
        <div class="sess-answer">${card.article ? `<span class="sess-art ${artCls}">${esc(card.article)}</span> ` : ''}${esc(card.headword)}</div>
        <p class="sess-meaning-sub">${esc(card.meaning_ko)}${card.roman ? ` · ${esc(card.roman)}` : ''}</p>
        ${card.example_de ? `<p class="sess-ex">${esc(card.example_de)}</p><p class="small muted">${esc(card.example_ko || '')}</p>` : ''}
        <p class="again-line">괜찮아요. 이 카드는 <b>내일</b> 다시 만나요 — 오답 보충 큐에도 들어갔어요.</p>
        <p class="small muted">다음 복습: 내일 (${esc(addDays(today, 1))}) · XP +5</p>
        <div class="sess-btn-row">
          <button class="btn sm soft" data-sess-speak data-text="${esc((card.article ? card.article + ' ' : '') + card.headword)}">${icon('speaker')} 듣기</button>
          <button class="btn primary" data-next-again>다음 카드 →</button>
        </div>
      </div>`;
  }

  return `
    <section class="card sess-card">
      <div class="sess-progress-head"><span class="small muted">복습 인출 ${S.idx + 1} / ${total}</span><span class="small muted">${pct}%</span></div>
      <div class="bar thin" role="progressbar" aria-label="복습 진행률" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
      <p class="small muted sess-note">${esc(sourceNote)} 힌트 사다리: 예문 → 정답(복습 예약 → 내일).</p>
      ${cardBody}
    </section>`;
}

/* ---------- 2) 새 패턴·레슨 ---------- */
function renderLesson(state, lang, tts) {
  const L = S.lesson;
  if (!L) {
    return `<section class="card sess-card"><div class="empty-card">오늘 새로 볼 레슨이나 패턴이 없어요.<div class="btn-row" style="justify-content:center"><button class="btn primary" data-stage="speak">말하기로 →</button></div></div></section>`;
  }
  const info = langInfo(lang);
  if (L.kind === 'lesson') {
    const ext = L.url && !String(L.url).startsWith('#');
    const internal = L.url && String(L.url).startsWith('#');
    return `
      <section class="card sess-card">
        <span class="eyebrow">Neues Muster</span>
        <h2 class="card-title">새 패턴 · 레슨 1개 <span class="mini-chip domain">${esc(info.short)}</span></h2>
        <p class="small muted">오늘은 이 패턴 하나만 깊게. 내용을 보고 ‘익혔어요’를 누르면 완료로 체크돼요.</p>
        <div class="sess-lesson">
          <div class="sess-lesson-track">${esc(L.trackTitle)}</div>
          <div class="sess-lesson-title"><span class="lesson-no">${String(L.no).padStart(2, '0')}</span> ${esc(L.title)}</div>
          ${L.sub ? `<div class="small muted">${esc(L.sub)}</div>` : ''}
          <div class="btn-row">
            ${ext ? `<a class="btn sm primary" href="${esc(L.url)}" target="_blank" rel="noopener noreferrer">공식 페이지 열기 ${icon('ext')}</a>` : ''}
            ${internal ? `<button class="btn sm soft" data-go="${esc(L.url)}">표현 보기</button>` : ''}
          </div>
        </div>
        <p class="small muted sess-note">공식 콘텐츠는 복제하지 않고 링크로 열어요. 완료만 체크해요.</p>
        <div class="sess-btn-row">
          <button class="btn primary btn-lg" data-lesson-done>익혔어요 → 말하기</button>
        </div>
      </section>`;
  }
  // sentence fallback
  return `
    <section class="card sess-card">
      <span class="eyebrow">Neues Muster</span>
      <h2 class="card-title">새 패턴 · 오늘의 문장 <span class="mini-chip domain">${esc(info.short)}</span></h2>
      <div class="sess-lesson">
        <div class="sess-lesson-title">${esc(L.text)}</div>
        <div class="small muted">${esc(L.text_ko || '')}</div>
        ${L.tip ? `<p class="small sess-tip">💡 ${esc(L.tip)}</p>` : ''}
        <div class="btn-row">
          <button class="btn sm soft" data-sess-speak data-text="${esc(L.text)}" data-rate="0.92">${icon('speaker')} 듣기</button>
          <button class="btn sm ghost" data-sess-speak data-text="${esc(L.text)}" data-rate="0.6">천천히 듣기</button>
        </div>
      </div>
      <div class="sess-btn-row">
        <button class="btn primary btn-lg" data-lesson-done>패턴 익혔어요 → 말하기</button>
      </div>
    </section>`;
}

/* ---------- 3) 말하기·쉐도잉 ---------- */
function renderSpeak(state, lang, tts) {
  const list = S.shadow;
  if (!list.length) {
    return `<section class="card sess-card"><div class="empty-card">쉐도잉 문장이 없어요. 리포트로 넘어가요.<div class="btn-row" style="justify-content:center"><button class="btn primary" data-stage="report">리포트 보기 →</button></div></div></section>`;
  }
  const item = list[Math.min(S.speakIdx, list.length - 1)];
  return `
    <section class="card sess-card">
      <div class="sess-progress-head"><span class="small muted">말하기 · 쉐도잉 ${S.speakIdx + 1} / ${list.length}</span><span class="small muted">${esc(langInfo(lang).short)}</span></div>
      <div class="bar thin"><i style="width:${Math.round((S.speakIdx / list.length) * 100)}%"></i></div>
      <p class="small muted sess-note">소리 내어 따라 말한 뒤 ‘소리 내어 말했어요’를 누르세요. 녹음은 필요 없어요.</p>
      <div class="sess-shadow">
        <div class="sess-shadow-text">${esc(item.text)}</div>
        <div class="sess-meaning-sub">${esc(item.ko || '')}</div>
        ${item.tip ? `<p class="small sess-tip">💡 ${esc(item.tip)}</p>` : ''}
      </div>
      <div class="sess-btn-row">
        <button class="btn sm soft" data-sess-speak data-text="${esc(item.text)}" data-rate="0.92">${icon('speaker')} 듣기</button>
        <button class="btn sm ghost" data-sess-speak data-text="${esc(item.text)}" data-rate="0.6">천천히 듣기</button>
      </div>
      <div class="sess-btn-row">
        <button class="btn primary btn-lg" data-sh-done>${icon('mic')} 소리 내어 말했어요 (+10 XP)</button>
      </div>
    </section>`;
}

/* ---------- 4) 리포트 ---------- */
function renderReport(state, lang) {
  const today = todayKey();
  const total = S.results.good + S.results.easy + S.results.again;
  const gained = Math.max(0, state.gamification.xp - S.startXp);
  const cl = checklist(state, today, lang);
  const againCards = S.againIds.map((id) => state.vocab.find((c) => c.id === id)).filter(Boolean);
  const mastered = S.reviewed.filter((x) => x.rating !== 'again');
  return `
    <section class="card sess-report">
      <span class="eyebrow">Geschlossene Schleife</span>
      <h2 class="card-title">오늘의 리포트 <span class="mini-chip domain">${esc(MODE_LABEL[S.mode])}</span></h2>
      <p class="small muted">복습 인출 → 새 패턴 → 말하기 → 리포트. 틀린 카드는 자동으로 다음 복습에 예약됐어요.</p>
      <div class="sess-report-grid">
        <div class="sr-tile"><span>복습</span><b>${total}<small>장</small></b></div>
        <div class="sr-tile ok"><span>인출 성공</span><b>${S.results.good + S.results.easy}<small>장</small></b></div>
        <div class="sr-tile again"><span>내일 다시</span><b>${S.results.again}<small>장</small></b></div>
        <div class="sr-tile xp"><span>획득 XP</span><b>+${gained}</b></div>
      </div>
      ${mastered.length ? `
      <div class="sr-block">
        <div class="sub-title">간격이 길어진 카드</div>
        <div class="sr-chips">${mastered.slice(0, 8).map((r) => {
          const c = state.vocab.find((x) => x.id === r.id);
          return c ? `<span class="pill ${c.article === 'der' ? 'der' : c.article === 'die' ? 'die' : c.article === 'das' ? 'das' : ''}">${c.article ? `<b>${esc(c.article)}</b> ` : ''}${esc(c.headword)} <i>${esc(c.meaning_ko)}</i></span>` : '';
        }).join('')}</div>
      </div>` : ''}
      ${againCards.length ? `
      <div class="sr-block">
        <div class="sub-title">내일 다시 만날 카드 <span class="mini-chip">${againCards.length}장 · 오답 보충 큐</span></div>
        <div class="sr-chips">${againCards.slice(0, 8).map((c) => `<span class="pill">${c.article ? `<b>${esc(c.article)}</b> ` : ''}${esc(c.headword)} <i>${esc(c.meaning_ko)}</i></span>`).join('')}</div>
      </div>` : ''}
      <div class="sr-block">
        <div class="sub-title">오늘의 10분 체크리스트 <span class="mini-chip">${cl.done}/${cl.total}</span></div>
        <ul class="sess-check-list">
          ${cl.items.map((it) => `<li class="${it.done ? 'done' : ''}"><span class="sess-check">${it.done ? '✓' : '○'}</span> ${esc(it.title)} <small class="muted">${esc(it.sub)}</small></li>`).join('')}
        </ul>
      </div>
      <p class="small muted">실수 처벌(하트)은 없어요. 틀린 만큼 내일 다시 만나면 그게 실력이 돼요.</p>
      <div class="sess-btn-row">
        <button class="btn primary" data-go="#/today">오늘 화면으로</button>
        <button class="btn soft" data-go="#/review?scope=weak">오답 보충 복습</button>
        <button class="btn ghost" data-sess-restart>다시 세션 시작</button>
      </div>
    </section>`;
}

/* ---------- 이벤트 ---------- */
function submitAnswer(ctx) {
  const card = ctx.state.vocab.find((c) => c.id === S.ids[S.idx]);
  if (!card) return;
  if (S.cardState.phase !== 'ask') return;
  if (answerOk(card, S.cardState.typed)) {
    S.cardState.phase = 'ok';
    S.cardState.pending = S.cardState.hint >= 2 ? 'again' : 'good';
    S.cardState.error = false;
  } else {
    S.cardState.attempts += 1;
    S.cardState.error = true;
  }
  ctx.refresh();
}

function wire(root, ctx, tts) {
  root.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); ctx.navigate(go.getAttribute('data-go')); return; }

    const sp = e.target.closest('[data-sess-speak]');
    if (sp) {
      const rate = Number(sp.getAttribute('data-rate')) || 0.92;
      speak(sp.getAttribute('data-text'), tts, { rate });
      return;
    }

    if (e.target.closest('[data-check]')) { submitAnswer(ctx); return; }

    if (e.target.closest('[data-hint]')) {
      const cs = S.cardState;
      if (cs.phase !== 'ask') return;
      const card = ctx.state.vocab.find((c) => c.id === S.ids[S.idx]);
      if (!card) return;
      if (cs.hint === 0 && card.example_de) { cs.hint = 1; cs.error = false; ctx.refresh(); return; }
      // 예문이 없거나 이미 예문을 봤다면 → 정답 공개 + 복습 예약(Again)
      revealAgain(ctx);
      return;
    }

    if (e.target.closest('[data-reveal]')) { revealAgain(ctx); return; }

    if (e.target.closest('[data-self]')) {
      const cs = S.cardState;
      if (cs.phase !== 'ask') return;
      cs.phase = 'ok';
      cs.pending = 'good';
      cs.error = false;
      ctx.refresh();
      return;
    }

    const grade = e.target.closest('[data-grade]');
    if (grade) {
      const rating = grade.getAttribute('data-grade') === 'easy' ? 'easy' : 'good';
      const cardId = S.ids[S.idx];
      gradeCard(cardId, rating);
      S.idx += 1; resetCardState(); advanceAfterReview();
      ctx.refresh();
      return;
    }

    if (e.target.closest('[data-next-again]')) {
      const cardId = S.ids[S.idx];
      if (S.cardState.phase === 'again' && !S.cardState.graded) {
        gradeCard(cardId, 'again');
      }
      S.idx += 1; resetCardState(); advanceAfterReview();
      ctx.refresh();
      return;
    }

    if (e.target.closest('[data-lesson-done]')) {
      const L = S.lesson;
      if (L && !S.lessonDone) {
        if (L.kind === 'lesson') {
          toggleLesson(L.trackId, L.no, true);
          toast('레슨 완료 체크! +15 XP');
        } else if (L.kind === 'sentence' && L.senId) {
          recordSentenceReview(L.senId, 'good');
          toast('새 패턴 저장 ✓');
        }
        S.lessonDone = true;
      }
      S.stage = 'speak';
      ctx.refresh();
      return;
    }

    const stb = e.target.closest('[data-stage]');
    if (stb) {
      const st = stb.getAttribute('data-stage');
      if (st === 'report') { S.stage = 'report'; S.finished = true; }
      else S.stage = st;
      ctx.refresh();
      return;
    }

    if (e.target.closest('[data-sh-done]')) {
      const item = S.shadow[Math.min(S.speakIdx, S.shadow.length - 1)];
      recordShadowing({ lang: S.lang, lineId: item ? item.id : '' });
      S.speakDone += 1;
      S.speakIdx += 1;
      if (S.speakIdx >= S.shadow.length) { S.stage = 'report'; S.finished = true; }
      ctx.refresh();
      return;
    }

    if (e.target.closest('[data-sess-restart]')) {
      S = newSession(S.mode, ctx.state, ctx.seed);
      ctx.refresh();
      return;
    }
  });
}

function revealAgain(ctx) {
  const cs = S.cardState;
  if (cs.phase !== 'ask') return;
  cs.hint = 2;
  cs.phase = 'again';
  cs.graded = true;
  gradeCard(S.ids[S.idx], 'again');
  ctx.refresh();
}
