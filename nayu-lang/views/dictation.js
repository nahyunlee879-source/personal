/* ============================================================
 * views/dictation.js — v2.2 Babbel/Busuu식 받아쓰기(Dictation) 강화
 * ------------------------------------------------------------
 *  - 원어민 TTS로 들은 A0/A0+ 짧은 문장을 ‘단어 칩 조립’ 또는 ‘직접 입력’으로 받아적기
 *  - 문장은 정답 확인 전까지 숨김 · 속도 0.7/0.85/1.0× · 다시 듣기
 *  - 정답 +8 XP · 유사도 80% 이상 부분 점수 +4 XP · 유사도(%)·정답 문장 피드백
 * ============================================================ */
import { esc, icon, speak, stopSpeak, toast } from '../ui.js';
import { recordDictation, activeLang } from '../store.js';
import { langInfo, ttsLang } from '../langs.js';
import { currentLevel, levelCloseness } from '../curriculum.js';

const SESSION_LEN = 5;
const RATES = [0.7, 0.85, 1.0];

let T = null; // 현재 세션
let startMode = 'chips';
let startRate = 0.85;

export function leaveDictation() {
  stopSpeak();
  T = null;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildDictationPool(state, seed, lang = activeLang(state), level = currentLevel(state, lang)) {
  const out = [];
  const seen = new Set();
  const cap = lang === 'zh' ? 18 : 48;
  const push = (id, text, ko, cefr, roman = '') => {
    const s = String(text || '').trim();
    if (!s || s.includes('___') || seen.has(s.toLowerCase()) || s.length > cap) return;
    seen.add(s.toLowerCase());
    out.push({ id, text: s, ko: ko || '', cefr: cefr || 'A1', lang, roman });
  };
  (state.sentences || []).filter((s) => (s.lang || 'de') === lang).forEach((s) => push(s.id, s.text, s.text_ko, s.cefr));
  ((seed && seed.shadowing && seed.shadowing[lang]) || []).forEach((l) => push(l.id, l.text, l.ko, l.cefr));
  return out
    .map((x) => ({ ...x, d: levelCloseness(x.cefr, level) }))
    .sort((a, b) => a.d - b.d || a.text.length - b.text.length)
    .map(({ d, ...x }) => x);
}

function tokenizeChips(text, lang) {
  if (lang === 'zh') {
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      return [...new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)].filter((s) => s.isWordLike).map((s) => s.segment);
    }
    return (text.match(/[\u4e00-\u9fff]{1,3}/g) || []);
  }
  return text.match(/[A-Za-zÀ-ÿŒœÄÖÜäöüß]+(?:['’-][A-Za-zÀ-ÿŒœÄÖÜäöüß]+)*/g) || [];
}

function norm(s, lang) {
  let x = String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,;:„“”"«»()\-–—…]/g, ' ');
  x = x.replace(/\s+/g, ' ').trim();
  if (lang === 'zh') x = x.replace(/\s+/g, '');
  return x;
}

function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

export function textSimilarity(a, b, lang = 'de') {
  const A = norm(a, lang), B = norm(b, lang);
  const max = Math.max(A.length, B.length);
  if (!max) return 1;
  return Math.max(0, 1 - lev(A, B) / max);
}

function joinTokens(tokens, lang) {
  return lang === 'zh' ? tokens.join('') : tokens.join(' ');
}

function makeItem(it) {
  const tokens = tokenizeChips(it.text, it.lang);
  const bank = shuffle(tokens.map((t, i) => ({ t, i })));
  return { ...it, tokens, bank, built: [] };
}

function startSession(ctx) {
  const state = ctx.state;
  const lang = activeLang(state);
  const pool = buildDictationPool(state, ctx.seed, lang);
  if (!pool.length) { toast('이 언어에는 받아쓰기 문장이 없어요.', { warn: true }); return; }
  const near = pool.slice(0, Math.min(16, pool.length));
  const picks = shuffle(near).slice(0, Math.min(SESSION_LEN, near.length)).map(makeItem);
  T = {
    lang, mode: startMode, rate: startRate,
    items: picks, idx: 0, answered: false, correct: false, similarity: 0, gained: 0, myAnswer: '',
    typed: '', built: picks[0] ? picks[0].built : [], bank: picks[0] ? picks[0].bank : [],
    stats: { done: 0, right: 0, gain: 0, simSum: 0 }, wrong: [], finished: false, played: false
  };
  ctx.refresh();
}

function currentItem() {
  return T ? T.items[T.idx] : null;
}

function speakCurrent(ctx) {
  if (!T || T.finished) return;
  const it = currentItem();
  if (!it) return;
  speak(it.text, ttsLang(T.lang), { rate: T.rate });
}

function check(ctx, skipped = false) {
  if (!T || T.answered || T.finished) return;
  const it = currentItem();
  const mine = skipped ? '' : (T.mode === 'chips' ? joinTokens(T.built.map((b) => b.t), T.lang) : T.typed);
  const ok = !skipped && norm(mine, T.lang) === norm(it.text, T.lang);
  const sim = skipped ? 0 : textSimilarity(mine, it.text, T.lang);
  T.answered = true;
  T.correct = ok;
  T.similarity = sim;
  T.myAnswer = mine;
  T.gained = recordDictation({ sentenceId: it.id, correct: ok, similarity: sim, mode: T.mode, lang: T.lang });
  T.stats.done += 1;
  T.stats.gain += T.gained;
  T.stats.simSum += sim;
  if (ok) T.stats.right += 1;
  else T.wrong.push({ id: it.id, text: it.text, ko: it.ko });
  speak(it.text, ttsLang(T.lang), { rate: T.rate });
  ctx.refresh();
}

function nextItem(ctx) {
  if (!T || !T.answered) return;
  T.idx += 1;
  T.answered = false; T.correct = false; T.similarity = 0; T.gained = 0; T.myAnswer = ''; T.typed = '';
  T.played = false;
  if (T.idx >= T.items.length) { T.finished = true; ctx.refresh(); return; }
  const it = T.items[T.idx];
  T.built = [];
  T.bank = shuffle(it.bank.map((b) => b)); // bank은 세션 시작 때 이미 섞여 있음
  ctx.refresh();
  setTimeout(() => speakCurrent(ctx), 130);
}

export function render(ctx) {
  const { state, navigate } = ctx;
  const lang = activeLang(state);
  const info = langInfo(lang);
  if (T && T.lang !== lang) T = null;
  const root = document.createElement('div');
  root.className = 'panel-body view-dictation';

  /* ---------- 시작 화면 ---------- */
  if (!T) {
    const pool = buildDictationPool(state, ctx.seed, lang);
    const mode = startMode;
    const rate = startRate;
    root.innerHTML = `
      <section class="card dict-start" id="dictStartCard">
        <div class="quiz-icon">🎧</div>
        <h3>받아쓰기 · Dictation <span class="mini-chip domain">${esc(info.short)} · ${esc(currentLevel(state, lang))}</span></h3>
        <p class="small muted"><b>Babbel·Busuu식</b> — 원어민 TTS로 들은 짧은 문장을 단어 칩으로 조립하거나 직접 입력해 받아써요. 문장은 확인 전까지 보이지 않아요.</p>
        <div class="cloze-facts">
          <span class="mini-chip">출제 문장 ${pool.length}개</span>
          <span class="mini-chip">한 세트 ${Math.min(SESSION_LEN, pool.length)}문장</span>
          <span class="mini-chip">정답 +8 XP</span>
          <span class="mini-chip">유사도 80%+ +4 XP</span>
        </div>
        <div class="filter-row">
          <span class="filter-label">방식</span>
          <button class="chip tiny ${mode === 'chips' ? 'on' : ''}" data-dt-mode="chips">단어 칩 조립</button>
          <button class="chip tiny ${mode === 'type' ? 'on' : ''}" data-dt-mode="type">직접 입력</button>
        </div>
        <div class="filter-row">
          <span class="filter-label">속도</span>
          ${RATES.map((r) => `<button class="chip tiny ${r === rate ? 'on' : ''}" data-dt-rate="${r}">${r}×</button>`).join('')}
        </div>
        <button class="btn primary block btn-lg" id="dtStart" ${pool.length ? '' : 'disabled'}>받아쓰기 시작 →</button>
        <p class="small muted center">A0 초단문·쉐도잉 문장처럼 짧고 또렷한 문장부터 나와요.</p>
      </section>`;
    root.addEventListener('click', (e) => {
      const m = e.target.closest('[data-dt-mode]');
      if (m) { startMode = m.getAttribute('data-dt-mode'); ctx.refresh(); return; }
      const r = e.target.closest('[data-dt-rate]');
      if (r) { startRate = Number(r.getAttribute('data-dt-rate')); ctx.refresh(); return; }
      if (e.target.closest('#dtStart')) {
        startSession(ctx);
      }
    });
    return root;
  }

  /* ---------- 완료 화면 ---------- */
  if (T.finished) {
    const total = T.items.length;
    const rate = total ? Math.round((T.stats.right / total) * 100) : 0;
    const avgSim = total ? Math.round((T.stats.simSum / total) * 100) : 0;
    const tts = ttsLang(T.lang);
    root.innerHTML = `
      <section class="card quiz-done dict-done" id="dictDone">
        <div class="quiz-icon">${rate >= 80 ? '🎉' : '🎧'}</div>
        <h3>${T.stats.right} / ${total} 정답 (${rate}%)</h3>
        <p class="small muted">평균 유사도 ${avgSim}% · 획득 +${T.stats.gain} XP · 모드 ${T.mode === 'chips' ? '단어 칩' : '직접 입력'}</p>
        ${T.wrong.length ? `<div class="dt-wrong-list">${T.wrong.map((w) => `<div class="dt-wrong-row"><div><b>${esc(w.text)}</b><small>${esc(w.ko)}</small></div><button class="icon-btn tiny" data-dt-play="${esc(w.text)}" data-lang="${esc(tts)}">${icon('speaker')}</button></div>`).join('')}</div>` : '<p class="ok-line">전부 받아썼어요!</p>'}
        <div class="btn-row">
          <button class="btn primary" id="dtAgain">한 세트 더</button>
          <button class="btn soft" data-go="#/play?tab=cloze">문맥 빈칸 드릴</button>
          <button class="btn ghost" data-go="#/play?tab=reader">병렬 읽기</button>
        </div>
      </section>`;
    root.addEventListener('click', (e) => {
      const sp = e.target.closest('[data-dt-play]');
      if (sp) { speak(sp.getAttribute('data-dt-play'), sp.getAttribute('data-lang') || tts, { rate: T.rate }); return; }
      const go = e.target.closest('[data-go]');
      if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); return; }
      if (e.target.closest('#dtAgain')) startSession(ctx);
    });
    return root;
  }

  /* ---------- 진행 중 ---------- */
  const it = currentItem();
  if (!it) { T = null; return render(ctx); }
  const total = T.items.length;
  const tts = ttsLang(T.lang);
  const usedSet = new Set(T.built.map((b) => b.i));
  const simPct = Math.round(T.similarity * 100);

  let answerUI = '';
  if (T.mode === 'chips') {
    answerUI = `
      <div class="dt-built" id="dtBuilt" aria-live="polite">
        ${T.built.length
          ? T.built.map((b, i) => `<button class="dt-token built" data-dt-unbuild="${i}" ${T.answered ? 'disabled' : ''}>${esc(b.t)}</button>`).join('')
          : '<span class="small muted">아래 단어를 눌러 순서대로 문장을 만드세요</span>'}
      </div>
      <div class="dt-bank" id="dtBank">
        ${T.bank.map((b, i) => `<button class="dt-token ${usedSet.has(b.i) ? 'used' : ''}" data-dt-chip="${i}" ${T.answered || usedSet.has(b.i) ? 'disabled' : ''}>${esc(b.t)}</button>`).join('')}
      </div>`;
  } else {
    answerUI = `
      <input id="dtInput" class="dt-input" type="text" value="${esc(T.typed)}" placeholder="들은 문장을 입력하세요" autocomplete="off" autocapitalize="off" spellcheck="false" ${T.answered ? 'disabled' : ''}
        ${T.lang === 'de' ? '' : ''}>`;
  }

  root.innerHTML = `
    <div class="drill-meta">
      <span class="mini-chip">${esc(info.short)} · ${esc(it.cefr)}</span>
      <span class="mini-chip">🎧 받아쓰기</span>
      <span class="small muted">${T.idx + 1} / ${total} · 정답 ${T.stats.right}</span>
    </div>
    <div class="bar thin"><i style="width:${Math.round((T.idx / total) * 100)}%"></i></div>
    <div class="card q-card dict-card" id="dtCard" data-dt-sid="${esc(it.id)}" data-dt-idx="${T.idx}">
      <div class="dt-audio-panel">
        <button class="btn primary btn-lg dt-play" id="dtPlay">${icon('speaker')} 다시 듣기 <small>${T.rate}×</small></button>
        <div class="dt-rate-row">
          ${RATES.map((r) => `<button class="chip tiny ${r === T.rate ? 'on' : ''}" data-dt-rate="${r}" ${T.answered ? 'disabled' : ''}>${r}×</button>`).join('')}
          <span class="dt-mode-row">
            <button class="chip tiny ${T.mode === 'chips' ? 'on' : ''}" data-dt-mode="chips" ${T.answered ? 'disabled' : ''}>단어 칩</button>
            <button class="chip tiny ${T.mode === 'type' ? 'on' : ''}" data-dt-mode="type" ${T.answered ? 'disabled' : ''}>직접 입력</button>
          </span>
        </div>
      </div>
      <div class="q-sub">${T.answered ? '정답 확인' : '원어민 TTS를 듣고 받아적어 보세요 (문장은 확인 전까지 숨김)'}</div>
      ${T.answered ? '' : answerUI}
      ${T.answered ? `
        <div class="dt-feedback-wrap">
          <div class="q-feedback ${T.correct ? 'ok' : (T.gained ? 'near' : 'bad')}">
            ${T.correct ? '정답! +8 XP' : (T.gained ? `비슷해요 — 유사도 ${simPct}% · 부분 점수 +4 XP` : `아쉬워요 — 유사도 ${simPct}%`)}
          </div>
          <div class="dt-sim-bar"><i style="width:${simPct}%"></i></div>
          <div class="dt-mini-stats">
            <span>내 답: <b>${esc(T.myAnswer || '(비어 있음)')}</b></span>
            <span>표현 일치 <b>${simPct}%</b></span>
          </div>
          <div class="cloze-full dt-answer">
            <div class="example-de">${esc(it.text)} <button class="icon-btn tiny" data-dt-play="${esc(it.text)}" data-lang="${esc(tts)}" aria-label="문장 듣기">${icon('speaker')}</button></div>
            ${it.roman ? `<div class="sentence-roman">${esc(it.roman)}</div>` : ''}
            <div class="example-ko">${esc(it.ko)}</div>
          </div>
          <button class="btn primary block" id="dtNext">${T.idx + 1 >= total ? '결과 보기' : '다음 문장 →'}</button>
        </div>` : `
        <div class="btn-row dt-check-row">
          <button class="btn primary block" id="dtCheck">확인하기 (+8 XP)</button>
          <button class="btn ghost" id="dtSkip">모르겠어요 (정답 보기)</button>
        </div>`}
    </div>
    ${!T.answered ? '<p class="center small muted">문장이 정확하면 +8 XP · 80% 이상 비슷하면 +4 XP.</p>' : ''}`;

  root.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-dt-play]');
    if (sp) { speak(sp.getAttribute('data-dt-play'), sp.getAttribute('data-lang') || tts, { rate: T.rate }); return; }
    if (e.target.closest('#dtPlay')) { speakCurrent(ctx); return; }
    const r = e.target.closest('[data-dt-rate]');
    if (r && !T.answered) {
      T.rate = Number(r.getAttribute('data-dt-rate')); startRate = T.rate; T.played = true;
      ctx.refresh();
      setTimeout(() => speakCurrent(ctx), 60);
      return;
    }
    const m = e.target.closest('[data-dt-mode]');
    if (m && !T.answered) {
      T.mode = m.getAttribute('data-dt-mode'); startMode = T.mode; T.built = []; T.typed = '';
      ctx.refresh();
      return;
    }
    const chip = e.target.closest('[data-dt-chip]');
    if (chip && !T.answered) {
      const i = Number(chip.getAttribute('data-dt-chip'));
      const bankItem = T.bank[i];
      if (bankItem && !T.built.some((x) => x.i === bankItem.i)) { T.built.push(bankItem); ctx.refresh(); }
      return;
    }
    const un = e.target.closest('[data-dt-unbuild]');
    if (un && !T.answered) {
      const pos = Number(un.getAttribute('data-dt-unbuild'));
      if (pos >= 0 && pos < T.built.length) { T.built.splice(pos, 1); ctx.refresh(); }
      return;
    }
    if (e.target.closest('#dtCheck')) { check(ctx, false); return; }
    if (e.target.closest('#dtSkip')) { check(ctx, true); return; }
    if (e.target.closest('#dtNext')) { nextItem(ctx); return; }
  });

  root.addEventListener('input', (e) => {
    if (e.target.id === 'dtInput') T.typed = e.target.value;
  });
  root.addEventListener('keydown', (e) => {
    if (e.target.id === 'dtInput' && e.key === 'Enter') { e.preventDefault(); check(ctx, false); }
  });

  if (!T.answered && !T.played) {
    T.played = true;
    setTimeout(() => speakCurrent(ctx), 140);
  }
  return root;
}
