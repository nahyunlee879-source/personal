/* ============================================================
 * views/order.js — v3.0 어순 빌더 (Word Order Drill) (#/order)
 * ------------------------------------------------------------
 *  - 한국어 뜻을 보고 흩어진 타일을 눌러 대상 언어 어순으로 문장을 조립
 *  - 맞히면 recordSentenceReview('good') + XP, 틀리면 Again(내일) 예약
 *  - DE: V2(동사 2번)·문장괄호·부문장 후치를 tip으로 함께 보여 준다
 * ============================================================ */
import { esc, icon, toast, speak, stopSpeak } from '../ui.js';
import { activeLang, recordSentenceReview } from '../store.js';
import { todayKey, parseDayKey } from '../fsrs.js';
import { langBarHtml, bindLangSwitch, langInfo, ttsLang } from '../langs.js';
import { currentLevel, levelCloseness } from '../curriculum.js';

let O = null; // {lang, ids, idx, built:[], pool:[{id,t}], checked, ok, right, wrong}

function tokenize(text, lang) {
  const t = String(text || '').trim();
  if (!t) return [];
  if (lang === 'zh') return Array.from(t.replace(/\s+/g, ''));
  return t.split(/\s+/);
}
function joinTokens(tokens, lang) {
  return lang === 'zh' ? tokens.join('') : tokens.join(' ');
}
function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

function shuffleSeeded(arr, seed) {
  const out = arr.slice();
  let s = (seed % 2147483647) + 1;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function buildList(state, lang, today) {
  const lv = currentLevel(state, lang);
  const all = (state.sentences || []).filter((s) => (s.lang || 'de') === lang && s.kind !== 'mine' && tokenize(s.text, lang).length >= 3 && tokenize(s.text, lang).length <= 9);
  const score = (s) => {
    let v = levelCloseness(s.cefr, lv) * 10;
    if (s.kind === 'build' || (s.tags || []).includes('어순')) v -= 5;
    return v;
  };
  const sorted = all.map((s) => ({ s, k: score(s) })).sort((a, b) => a.k - b.k);
  const top = sorted.slice(0, Math.min(16, sorted.length)).map((x) => x.s);
  const dayIdx = Math.floor(parseDayKey(today).getTime() / 86400000) % Math.max(1, top.length);
  const rotated = top.slice(dayIdx).concat(top.slice(0, dayIdx));
  return rotated.slice(0, 8).map((s) => s.id);
}

function initRound(ctx, idx = 0) {
  const sen = ctx.state.sentences.find((s) => s.id === O.ids[idx]);
  if (!sen) { O.pool = []; O.built = []; return; }
  const tokens = tokenize(sen.text, O.lang);
  const shuffled = shuffleSeeded(tokens.map((t, i) => ({ id: i, t })), idx * 13 + 7);
  // 원래 순서와 같으면 한 번 더 섞기
  if (shuffled.map((x) => x.t).join('|') === tokens.join('|') && tokens.length > 1) shuffled.push(shuffled.shift());
  O.pool = shuffled;
  O.built = [];
  O.checked = false;
  O.ok = false;
}

export function leave() { stopSpeak(); }

export function render(ctx) {
  const { state, navigate } = ctx;
  const today = todayKey();
  const lang = activeLang(state);
  const info = langInfo(lang);
  const tts = ttsLang(lang);

  if (!O || O.lang !== lang || O.today !== today) {
    O = { lang, today, ids: buildList(state, lang, today), idx: 0, built: [], pool: [], checked: false, ok: false, right: 0, wrong: 0 };
    initRound(ctx, 0);
  }
  if (O.idx < O.ids.length && !O.pool.length && !O.checked) initRound(ctx, O.idx);

  const root = document.createElement('div');
  root.className = 'view view-order';

  if (!O.ids.length || O.idx >= O.ids.length) {
    const done = O.ids.length > 0;
    root.innerHTML = `
      <section class="page-head">
        <span class="eyebrow">Word Order · 어순 빌더</span>
        <h1>어순을 <em>타일</em>로.</h1>
        <p class="lede">흩어진 단어를 눌러 문장을 만들어요. 맞히면 FSRS 간격이 늘고, 틀리면 내일 다시 만나요.</p>
      </section>
      ${langBarHtml(state)}
      <section class="card order-card">
        ${done ? `
        <div class="weak-stat-grid">
          <div class="ws-tile ok"><small>맞힘</small><b>${O.right}<span>문장</span></b></div>
          <div class="ws-tile again"><small>다시</small><b>${O.wrong}<span>문장</span></b></div>
        </div>
        <p class="small muted">오늘의 어순 빌더를 끝냈어요. 틀린 문장은 내일 복습으로 예약됐어요.</p>
        <div class="btn-row">
          <button class="btn primary" data-order-restart>한 번 더</button>
          <button class="btn soft" data-go="#/today">오늘 화면으로</button>
        </div>` : `<div class="empty-card">${esc(info.name)} 어순 빌더 문장이 아직 없어요.</div>`}
      </section>`;
  } else {
    const sen = state.sentences.find((s) => s.id === O.ids[O.idx]);
    const tokens = tokenize(sen.text, lang);
    const builtTokens = O.built.map((id) => O.pool.find((p) => p.id === id)).filter(Boolean);
    const poolLeft = O.pool.filter((p) => !O.built.includes(p.id));
    const allUsed = builtTokens.length === tokens.length;

    root.innerHTML = `
      <section class="page-head">
        <span class="eyebrow">Word Order · 어순 빌더 · ${esc(info.short)}</span>
        <h1>어순을 <em>타일</em>로.</h1>
        <p class="lede">뜻을 보고 단어를 올바른 순서로 눌러 문장을 만들어요. ${lang === 'de' ? 'V2(동사 2번)·문장괄호·부문장 후치를 기억해요.' : '자연스러운 어순을 떠올려 보세요.'}</p>
      </section>
      ${langBarHtml(state)}
      <section class="card order-card">
        <div class="order-head">
          <span class="small muted">${O.idx + 1} / ${O.ids.length}</span>
          <span class="small muted">${esc(sen.cefr || 'A1')}</span>
        </div>
        <div class="bar thin"><i style="width:${Math.round((O.idx / O.ids.length) * 100)}%"></i></div>
        <p class="sess-prompt">이 뜻을 ${esc(info.name)}로:</p>
        <div class="sess-meaning">${esc(sen.text_ko || sen.text)}</div>
        ${sen.tip ? `<p class="small sess-tip">💡 ${esc(sen.tip)}</p>` : ''}
        <div class="order-built ${O.checked ? (O.ok ? 'ok' : 'again') : ''}" aria-label="만든 문장">
          ${builtTokens.length ? builtTokens.map((p) => `<button class="order-tile built" data-order-remove="${p.id}" ${O.checked ? 'disabled' : ''}>${esc(p.t)}</button>`).join('') : `<span class="small muted order-placeholder">단어를 눌러 문장을 만드세요</span>`}
        </div>
        <div class="order-pool" aria-label="단어 타일">
          ${poolLeft.map((p) => `<button class="order-tile" data-order-add="${p.id}" ${O.checked ? 'disabled' : ''}>${esc(p.t)}</button>`).join('')}
        </div>
        ${O.checked ? `
        <div class="weak-feedback ${O.ok ? 'ok' : 'again'}" role="status">
          <p class="${O.ok ? 'ok-line' : 'again-line'}">${O.ok ? '정답! 어순이 맞아요.' : '아직이에요 — 정답을 확인해요.'}</p>
          <div class="weak-answer">${esc(norm(sen.text))}</div>
          <div class="btn-row">
            <button class="btn sm soft" data-order-speak data-text="${esc(sen.text)}">${icon('speaker')} 듣기</button>
            <button class="btn primary" data-order-next>${O.idx + 1 >= O.ids.length ? '결과 보기 →' : '다음 문장 →'}</button>
          </div>
        </div>` : `
        <div class="btn-row order-actions">
          <button class="btn primary" data-order-check ${allUsed ? '' : 'disabled'}>확인</button>
          <button class="btn ghost" data-order-clear>전체 지우기</button>
        </div>`}
      </section>`;
  }

  bindLangSwitch(root, ctx);
  root.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); return; }
    if (e.target.closest('[data-order-restart]')) {
      O = { lang, today, ids: buildList(state, lang, today), idx: 0, built: [], pool: [], checked: false, ok: false, right: 0, wrong: 0 };
      initRound(ctx, 0);
      ctx.refresh();
      return;
    }
    if (e.target.closest('[data-order-speak]')) {
      speak(e.target.closest('[data-order-speak]').getAttribute('data-text'), tts, { rate: 0.9 });
      return;
    }
    const add = e.target.closest('[data-order-add]');
    if (add && !O.checked) {
      const id = Number(add.getAttribute('data-order-add'));
      if (!O.built.includes(id)) O.built.push(id);
      ctx.refresh();
      return;
    }
    const rem = e.target.closest('[data-order-remove]');
    if (rem && !O.checked) {
      const id = Number(rem.getAttribute('data-order-remove'));
      O.built = O.built.filter((x) => x !== id);
      ctx.refresh();
      return;
    }
    if (e.target.closest('[data-order-clear]') && !O.checked) {
      O.built = [];
      ctx.refresh();
      return;
    }
    if (e.target.closest('[data-order-check]') && !O.checked) {
      const sen = state.sentences.find((s) => s.id === O.ids[O.idx]);
      if (!sen) return;
      const builtTokens = O.built.map((id) => O.pool.find((p) => p.id === id)).filter(Boolean).map((p) => p.t);
      const my = norm(joinTokens(builtTokens, lang));
      const answer = norm(sen.text);
      O.checked = true;
      // 관대한 비교: 대소문자·마침표 차이는 허용 (독일어 명사 대문자는 유지하되 전체 casefold 비교)
      O.ok = my.toLowerCase() === answer.toLowerCase() || my === answer;
      if (O.ok) { O.right += 1; recordSentenceReview(sen.id, 'good'); }
      else { O.wrong += 1; recordSentenceReview(sen.id, 'again'); }
      ctx.refresh();
      return;
    }
    if (e.target.closest('[data-order-next]') && O.checked) {
      O.idx += 1;
      if (O.idx < O.ids.length) initRound(ctx, O.idx);
      ctx.refresh();
    }
  });
  return root;
}
