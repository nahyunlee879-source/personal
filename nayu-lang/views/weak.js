/* ============================================================
 * views/weak.js — v3.0 오답 보충 · Weak Queue (#/weak)
 * ------------------------------------------------------------
 *  - 오답(mistakeCount) · Again(lapses) · 오늘 오답 환류 카드를 모아 4지선다로 다시 인출
 *  - 맞히면 recordReview('good')으로 FSRS 간격이 다시 늘어나고,
 *    틀리면 recordMistake로 오늘 복습 큐에 남는다 (하트 처벌 없음)
 * ============================================================ */
import { esc, icon, speak, stopSpeak, posLabel } from '../ui.js';
import { activeLang, recordReview, recordMistake } from '../store.js';
import { todayKey, isMistakeToday } from '../fsrs.js';
import { langInfo, ttsLang } from '../langs.js';
import { weakCards } from '../stats.js';
import { characterImg } from '../character.js';

let Q = null; // null = 목록, {lang, ids, idx, phase:'ask'|'feedback'|'done', picked, right, wrong, options}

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

function buildOptions(state, card, idx) {
  const lang = card.lang || 'de';
  const pool = state.vocab.filter((c) => (c.lang || 'de') === lang && c.id !== card.id && c.headword !== card.headword);
  let pick = pool.slice(0, 200);
  const samePos = pick.filter((c) => c.pos === card.pos);
  if (samePos.length >= 3) pick = samePos;
  // 시드 기반으로 3개 고르기
  const arr = shuffleSeeded(pick, (card.id || '').split('').reduce((n, ch) => n + ch.charCodeAt(0), 0) + idx * 7);
  const distract = [];
  const seen = new Set([card.headword]);
  for (const c of arr) {
    if (distract.length >= 3) break;
    if (seen.has(c.headword)) continue;
    seen.add(c.headword);
    distract.push(c.headword);
  }
  return shuffleSeeded([card.headword, ...distract], idx * 31 + 11);
}

export function leave() { stopSpeak(); }

export function render(ctx) {
  const { state, navigate } = ctx;
  const today = todayKey();
  const lang = activeLang(state);
  const info = langInfo(lang);
  const tts = ttsLang(lang);
  const weak = weakCards(state, lang, 30, today);
  const todayMis = state.vocab.filter((c) => (c.lang || 'de') === lang && isMistakeToday(c.fsrs, today));

  if (Q && Q.lang !== lang) Q = null;

  const root = document.createElement('div');
  root.className = 'view view-weak';

  if (Q && Q.phase !== 'list') {
    root.innerHTML = renderQuiz(state, lang, tts, today);
  } else {
    root.innerHTML = `
      <section class="page-head">
        <span class="eyebrow">Weak Queue · 오답 보충</span>
        <h1>틀린 것만 다시,<br><em>한 번 더</em>.</h1>
        <p class="lede">오답·Again·오늘 틀린 카드가 여기 모여요. 맞히면 간격이 다시 길어지고, 틀리면 오늘 큐에 남아요. 처벌은 없어요.</p>
      </section>
      <section class="card weak-summary">
        <div class="weak-stat-grid">
          <div class="ws-tile"><small>보충 대기</small><b>${weak.length}<span>장</span></b></div>
          <div class="ws-tile"><small>오늘 오답 환류</small><b>${todayMis.length}<span>장</span></b></div>
          <div class="ws-tile"><small>현재 언어</small><b>${esc(info.short)}</b></div>
        </div>
        ${weak.length ? `
        <div class="btn-row">
          <button class="btn primary" data-weak-start>${icon('play')} 오답 보충 드릴 시작 (${Math.min(12, weak.length)}장)</button>
          <button class="btn soft" data-go="#/review?scope=weak">복습 카드로 보기</button>
        </div>` : `
        <div class="empty-card">아직 모은 오답이 없어요.<br>퀴즈·문법 드릴·세션에서 틀린 카드가 여기 모여요.<div class="btn-row" style="justify-content:center"><button class="btn primary" data-go="#/session?mode=10">세션 10분 시작</button></div></div>`}
      </section>
      ${weak.length ? `
      <section class="card weak-list-card">
        <h2 class="card-title">약한 카드 Top ${Math.min(30, weak.length)}</h2>
        <div class="weak-list">
          ${weak.map((x, i) => {
            const c = x.card;
            const artCls = c.article === 'der' ? 'der' : c.article === 'die' ? 'die' : c.article === 'das' ? 'das' : '';
            return `<div class="weak-row">
              <span class="weak-rank">${i + 1}</span>
              <div class="weak-main">
                <b>${c.article ? `<span class="${artCls}">${esc(c.article)}</span> ` : ''}${esc(c.headword)}</b>
                <small>${esc(c.meaning_ko)} · ${esc(posLabel(c.pos))} · ${esc(c.cefr || 'A1')}</small>
              </div>
              <div class="weak-tags">
                ${(c.mistakeCount || 0) ? `<span class="chip tiny">오답 ${c.mistakeCount}</span>` : ''}
                ${(c.fsrs && c.fsrs.lapses) ? `<span class="chip tiny">Again ${c.fsrs.lapses}</span>` : ''}
                ${isMistakeToday(c.fsrs, today) ? '<span class="chip tiny warn">오늘</span>' : ''}
              </div>
              <button class="btn xs soft" data-weak-speak data-text="${esc((c.article ? c.article + ' ' : '') + c.headword)}" aria-label="${esc(c.headword)} 듣기">${icon('speaker')}</button>
            </div>`;
          }).join('')}
        </div>
      </section>` : ''}
    `;
  }

  root.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); return; }
    const sp = e.target.closest('[data-weak-speak]');
    if (sp) { speak(sp.getAttribute('data-text'), tts, { rate: 0.9 }); return; }
    if (e.target.closest('[data-weak-start]')) {
      const ids = weak.slice(0, 12).map((x) => x.card.id);
      Q = { lang, ids, idx: 0, phase: 'ask', picked: null, right: 0, wrong: 0, options: [] };
      if (ids.length) Q.options = buildOptions(state, state.vocab.find((c) => c.id === ids[0]), 0);
      ctx.refresh();
      return;
    }
    if (e.target.closest('[data-weak-restart]')) {
      const ids = weak.slice(0, 12).map((x) => x.card.id);
      Q = { lang, ids, idx: 0, phase: 'ask', picked: null, right: 0, wrong: 0, options: [] };
      if (ids.length) Q.options = buildOptions(state, state.vocab.find((c) => c.id === ids[0]), 0);
      ctx.refresh();
      return;
    }
    if (e.target.closest('[data-weak-exit]')) { Q = null; ctx.refresh(); return; }

    const opt = e.target.closest('[data-weak-opt]');
    if (opt && Q && Q.phase === 'ask') {
      const card = state.vocab.find((c) => c.id === Q.ids[Q.idx]);
      if (!card) return;
      const choice = opt.getAttribute('data-weak-opt');
      Q.picked = choice;
      Q.phase = 'feedback';
      if (choice === card.headword) { Q.right += 1; recordReview(card.id, 'good', { bonusXp: 2 }); }
      else { Q.wrong += 1; recordMistake(card.id, 'weak'); }
      ctx.refresh();
      return;
    }

    if (e.target.closest('[data-weak-next]') && Q) {
      Q.idx += 1;
      Q.picked = null;
      if (Q.idx >= Q.ids.length) { Q.phase = 'done'; }
      else {
        Q.phase = 'ask';
        const card = state.vocab.find((c) => c.id === Q.ids[Q.idx]);
        Q.options = card ? buildOptions(state, card, Q.idx) : [];
      }
      ctx.refresh();
    }
  });

  return root;
}

function renderQuiz(state, lang, tts, today) {
  const info = langInfo(lang);
  if (Q.phase === 'done') {
    return `
      <section class="page-head">
        <span class="eyebrow">Weak Queue · 결과</span>
        <h1>오답 보충 <em>완료</em>.</h1>
      </section>
      <section class="card weak-done">
        <div class="weak-stat-grid">
          <div class="ws-tile ok"><small>맞힘</small><b>${Q.right}<span>장</span></b></div>
          <div class="ws-tile again"><small>다시</small><b>${Q.wrong}<span>장</span></b></div>
          <div class="ws-tile"><small>합계</small><b>${Q.ids.length}<span>장</span></b></div>
        </div>
        <p class="small muted">맞힌 카드는 FSRS 간격이 다시 늘어났어요. 틀린 카드는 오늘 복습 큐에 남아 있어요.</p>
        <div class="btn-row">
          <button class="btn primary" data-weak-restart>한 번 더 보충하기</button>
          <button class="btn soft" data-weak-exit>목록으로</button>
          <button class="btn ghost" data-go="#/today">오늘 화면으로</button>
        </div>
      </section>`;
  }
  const card = state.vocab.find((c) => c.id === Q.ids[Q.idx]);
  if (!card) return '<section class="card"><div class="empty-card">카드를 찾을 수 없어요.</div></section>';
  const isFeedback = Q.phase === 'feedback';
  const choseRight = isFeedback && Q.picked === card.headword;
  const artCls = card.article === 'der' ? 'der' : card.article === 'die' ? 'die' : card.article === 'das' ? 'das' : '';
  return `
    <section class="page-head">
      <span class="eyebrow">Weak Queue · ${esc(info.short)} · ${Q.idx + 1}/${Q.ids.length}</span>
      <h1>오답 <em>보충</em>.</h1>
    </section>
    <section class="card weak-card">
      <div class="bar thin"><i style="width:${Math.round((Q.idx / Q.ids.length) * 100)}%"></i></div>
      <p class="sess-prompt">이 뜻의 <b>${esc(info.name)}</b> 단어는?</p>
      <div class="sess-meaning">${esc(card.meaning_ko)}</div>
      <div class="weak-meta"><span class="chip static">${esc(posLabel(card.pos))}</span><span class="chip static">${esc(card.cefr || 'A1')}</span>${(card.mistakeCount || 0) ? `<span class="chip static warn">오답 ${card.mistakeCount}회</span>` : ''}</div>
      <div class="weak-options" role="group" aria-label="보기 선택">
        ${Q.options.map((o) => {
          const cls = isFeedback ? (o === card.headword ? 'correct' : o === Q.picked ? 'wrong' : 'dim') : '';
          return `<button class="weak-opt ${cls}" data-weak-opt="${esc(o)}" ${isFeedback ? 'disabled' : ''}>${esc(o)}</button>`;
        }).join('')}
      </div>
      ${isFeedback ? `
      <div class="weak-feedback ${choseRight ? 'ok' : 'again'}" role="status">
        <p class="${choseRight ? 'ok-line' : 'again-line'}">${choseRight ? '정답이에요! 간격이 다시 늘어났어요.' : '아직이에요 — 오늘 복습 큐에 남겨 둘게요.'}</p>
        <div class="weak-answer">${card.article ? `<span class="${artCls}">${esc(card.article)}</span> ` : ''}${esc(card.headword)} <small class="muted">${esc(card.meaning_ko)}</small></div>
        ${card.example_de ? `<p class="small muted">${esc(card.example_de)}${card.example_ko ? ' — ' + esc(card.example_ko) : ''}</p>` : ''}
        <div class="btn-row">
          <button class="btn sm soft" data-weak-speak data-text="${esc((card.article ? card.article + ' ' : '') + card.headword)}">${icon('speaker')} 듣기</button>
          <button class="btn primary" data-weak-next>${Q.idx + 1 >= Q.ids.length ? '결과 보기 →' : '다음 카드 →'}</button>
        </div>
      </div>` : ''}
    </section>`;
}
