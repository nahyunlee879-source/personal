/* ============================================================
 * views/drops.js — v2.2 Drops식 5분 시각·스와이프 미니게임
 * ------------------------------------------------------------
 *  - 현재 레벨(A0 등) 카드 중심 5분 타이머 세션 (덱 최대 16장 + 몰라요 재시도)
 *  - 좌로 밀기(또는 ← 버튼): 몰라요 → 오늘 복습 큐로 즉시 환류(applyMistake)
 *  - 우로 밀기(또는 → 버튼): 알아요 → 2 XP + 콤보 보너스(3콤보마다 +1, 최대 +5)
 *  - 카드가 뜨면 즉시 TTS 자동 발음(끄고 켤 수 있음)
 * ============================================================ */
import { esc, icon, speak, stopSpeak, toast, articleClass, genderLegendHtml } from '../ui.js';
import { recordDropsAnswer, activeLang } from '../store.js';
import { langInfo, ttsLang } from '../langs.js';
import { currentLevel, levelCloseness } from '../curriculum.js';

const DECK_MAX = 16;
const ROUND_SEC = 300; // 5분

let D = null;       // 현재 세션
let timerId = null; // 1초 타이머
let keyHandler = null;

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 현재 레벨 우선 + 오답/복습 대기 카드 약간 우선으로 덱 구성 */
export function buildDropsDeck(state, lang = activeLang(state), level = currentLevel(state, lang), max = DECK_MAX) {
  const today = new Date();
  const y = today.getFullYear(), m = String(today.getMonth() + 1).padStart(2, '0'), d = String(today.getDate()).padStart(2, '0');
  const day = `${y}-${m}-${d}`;
  const pool = (state.vocab || []).filter((c) => (c.lang || 'de') === lang &&
    String(c.headword || '').length >= 2 && !(c.tags || []).includes('A0 · 발음'));
  const same = shuffle(pool.filter((c) => String(c.cefr || 'A1').toUpperCase() === level));
  const rest = shuffle(pool.filter((c) => String(c.cefr || 'A1').toUpperCase() !== level)
    .sort((a, b) => levelCloseness(a.cefr, level) - levelCloseness(b.cefr, level)));
  const priority = (c) => (c.mistakeCount > 0 || (c.fsrs && c.fsrs.last_review && c.fsrs.due <= day)) ? 0 : 1;
  const ordered = [...same.sort((a, b) => priority(a) - priority(b)), ...rest];
  return ordered.slice(0, Math.min(max, ordered.length)).map((c) => ({ id: c.id, retry: false }));
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function clearTimer() {
  if (timerId) { clearInterval(timerId); timerId = null; }
}

export function leaveDrops() {
  clearTimer();
  if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
  stopSpeak();
  if (D && !D.finished) D = null;
}

function startTimer(ctx) {
  clearTimer();
  timerId = setInterval(() => {
    if (!D || D.finished) { clearTimer(); return; }
    D.timeLeft -= 1;
    const el = document.getElementById('dropsTimer');
    if (el) el.textContent = fmtTime(D.timeLeft);
    if (D.timeLeft <= 0) finish(ctx);
  }, 1000);
}

function currentCard(ctx) {
  if (!D) return null;
  const item = D.deck[D.idx];
  if (!item) return null;
  return ctx.state.vocab.find((c) => c.id === item.id) || null;
}

function speakCurrent(ctx) {
  if (!D || D.finished) return;
  if (!D.sound) return;
  const card = currentCard(ctx);
  if (!card) return;
  const text = card.article ? `${card.article} ${card.headword}` : card.headword;
  speak(text, ttsLang(card.lang || 'de'), { rate: 0.9 });
}

function finish(ctx) {
  if (!D || D.finished) return;
  D.finished = true;
  D.usedSec = Math.max(0, ROUND_SEC - D.timeLeft);
  clearTimer();
  stopSpeak();
  ctx.refresh();
}

function startSession(ctx) {
  const state = ctx.state;
  const lang = activeLang(state);
  const level = currentLevel(state, lang);
  const deck = buildDropsDeck(state, lang, level);
  if (!deck.length) { toast('이 언어에는 아직 카드가 없어요.', { warn: true }); return; }
  D = {
    lang, level, deck, idx: 0, combo: 0, maxCombo: 0, known: 0, unknown: 0, xp: 0, lastGain: 0,
    timeLeft: ROUND_SEC, finished: false, revealed: false, sound: true, busy: false
  };
  startTimer(ctx);
  ctx.refresh();
  setTimeout(() => speakCurrent(ctx), 80);
}

function attachKeys(ctx) {
  if (keyHandler) window.removeEventListener('keydown', keyHandler);
  keyHandler = (e) => {
    if (!D || D.finished) return;
    if (!document.querySelector('.view-drops, .play-wrap')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); answer(ctx, true); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); answer(ctx, false); }
  };
  window.addEventListener('keydown', keyHandler);
}

function answer(ctx, knows) {
  if (!D || D.finished || D.busy) return;
  const item = D.deck[D.idx];
  const card = ctx.state.vocab.find((c) => c.id === item.id);
  if (!card) { D.idx += 1; ctx.refresh(); return; }
  D.busy = true;
  if (knows) {
    D.combo += 1;
    D.known += 1;
    D.maxCombo = Math.max(D.maxCombo, D.combo);
  } else {
    D.combo = 0;
    D.unknown += 1;
  }
  const gained = recordDropsAnswer({ cardId: card.id, knows, combo: D.combo });
  D.xp += gained;
  D.lastGain = gained;
  // 몰라요 카드는 덱 끝에 한 번 더 등장(즉시 재확인)
  if (!knows && !item.retry) D.deck.push({ id: item.id, retry: true });
  D.idx += 1;
  D.revealed = false;
  D.busy = false;
  if (D.idx >= D.deck.length) { finish(ctx); return; }
  ctx.refresh();
  setTimeout(() => speakCurrent(ctx), 70);
}

export function render(ctx) {
  const { state, navigate } = ctx;
  const lang = activeLang(state);
  const info = langInfo(lang);
  const level = currentLevel(state, lang);
  const root = document.createElement('div');
  root.className = 'panel-body view-drops';

  /* ---------- 시작 화면 ---------- */
  if (!D || (D.lang !== lang && D.finished)) {
    const deckN = buildDropsDeck(state, lang, level).length;
    const total = state.vocab.filter((c) => (c.lang || 'de') === lang && String(c.cefr || 'A1').toUpperCase() === level).length;
    root.innerHTML = `
      <section class="card drops-start" id="dropsStartCard">
        <div class="drops-start-ico">👆</div>
        <h3>5분 스와이프 미니게임</h3>
        <p class="small muted"><b>Drops식</b> 짧은 세션 — ${esc(info.name)} ${esc(level)} 카드 ${total}장 중 <b>${deckN}장</b>을 5분 동안 빠르게 넘겨요.</p>
        <div class="drops-rule-grid">
          <div class="drops-rule"><span class="dr-ico left">←</span><b>몰라요</b><small>오늘 복습 큐로 즉시 환류</small></div>
          <div class="drops-rule"><span class="dr-ico right">→</span><b>알아요</b><small>2 XP + 콤보 보너스 (3콤보마다 +1)</small></div>
          <div class="drops-rule"><span class="dr-ico">🔊</span><b>즉시 TTS</b><small>카드가 뜨면 바로 발음 재생</small></div>
        </div>
        ${lang === 'de' ? `<div class="gender-legend-row">${genderLegendHtml()}</div>` : ''}
        <button class="btn primary block btn-lg" id="dropsStart" ${deckN ? '' : 'disabled'}>5분 스와이프 시작 →</button>
        <p class="small muted center">좌우로 밀거나 ← / → 버튼·방향키로도 넘길 수 있어요. 5분 타이머는 시작 후 흘러요.</p>
      </section>`;
    bind(ctx, root);
    return root;
  }

  /* ---------- 완료 화면 ---------- */
  if (D.finished) {
    const used = fmtTime(D.usedSec || 0);
    root.innerHTML = `
      <section class="card drops-done" id="dropsDone">
        <div class="drops-start-ico">⏱️</div>
        <h3>5분 스와이프 완료!</h3>
        <p class="lede">${esc(info.name)} ${esc(D.level)} · ${used} 사용 · 최고 콤보 ${D.maxCombo}</p>
        <div class="done-stats">
          <div><b>${D.known}</b><span>알아요</span></div>
          <div><b>${D.unknown}</b><span>몰라요 → 복습 큐</span></div>
          <div><b>${D.maxCombo}</b><span>최고 콤보</span></div>
          <div><b>+${D.xp}</b><span>획득 XP</span></div>
        </div>
        <p class="small muted">몰라요로 넘긴 카드는 오늘 복습 큐와 ‘오늘 틀린 카드’에 자동으로 들어갔어요.</p>
        <div class="btn-row">
          <button class="btn primary" id="dropsAgain">한 판 더</button>
          <button class="btn soft" data-go="#/review">오늘 복습 큐 →</button>
          <button class="btn ghost" data-go="#/play?tab=cloze">문맥 빈칸 이어서 →</button>
        </div>
      </section>`;
    bind(ctx, root);
    return root;
  }

  /* ---------- 진행 중 ---------- */
  const card = currentCard(ctx);
  if (!card) { D = null; return render(ctx); }
  const tts = ttsLang(card.lang || 'de');
  const wordText = card.article ? `${card.article} ${card.headword}` : card.headword;
  // v2.4: Entschuldigung 같은 긴 독일어 단어가 Entschuldigu / ng 로 쪼개지지 않게 길이별 폰트 클래스를 붙인다
  const hwLen = String(card.headword || '').replace(/\s+/g, ' ').length;
  const lenCls = hwLen >= 16 ? 'is-xlong' : hwLen >= 12 ? 'is-long' : '';
  const pctDone = Math.round((D.idx / D.deck.length) * 100);
  root.innerHTML = `
    <section class="card drops-game" id="dropsGame">
      <div class="drops-top">
        <button class="icon-btn" id="dropsExit" aria-label="그만하기">✕</button>
        <span class="drops-timer" id="dropsTimer">${fmtTime(D.timeLeft)}</span>
        <span class="drops-combo ${D.combo >= 3 ? 'hot' : ''}" id="dropsCombo">🔥 콤보 ${D.combo}</span>
      </div>
      <div class="bar thin"><i style="width:${pctDone}%"></i></div>
      <div class="drops-progress-line"><span>${esc(info.short)} · ${esc(D.level)}</span><span>${D.idx + 1} / ${D.deck.length}${D.lastGain ? ` · 직전 +${D.lastGain} XP` : ''}</span></div>

      <div class="drops-stage">
        <div class="drops-hint left">← 몰라요</div>
        <div class="drops-hint right">알아요 →</div>
        <div class="drops-card ${articleClass(card.article)}" id="dropsCard" data-card-id="${esc(card.id)}" data-article="${esc(card.article || '')}">
          <div class="drops-word ${lenCls}" data-len="${hwLen}">
            ${card.article ? `<span class="article-badge ${articleClass(card.article)}">${esc(card.article)}</span>` : ''}
            <span class="drops-head">${esc(card.headword)}</span>
            <button class="icon-btn speak-btn" data-speak="${esc(wordText)}" data-lang="${esc(tts)}" aria-label="발음 듣기">${icon('speaker')}</button>
          </div>
          ${card.roman ? `<div class="drops-roman">${esc(card.roman)}${card.ipa ? ` <span class="drops-ipa">${esc(card.ipa)}</span>` : ''}</div>` : ''}
          ${D.revealed
            ? `<div class="drops-meaning">${esc(card.meaning_ko)}</div>`
            : `<button class="btn xs ghost drops-reveal" id="dropsReveal">뜻 보기</button>`}
          <div class="drops-meta">
            <span class="mini-chip">${esc(info.short)} · ${esc(card.cefr || 'A1')}</span>
            ${(card.tags || []).slice(0, 2).map((t) => `<span class="mini-chip">${esc(t)}</span>`).join('')}
          </div>
        </div>
      </div>

      <div class="drops-actions">
        <button class="btn drops-btn unknown" data-drops-answer="0"><b>← 몰라요</b><small>오늘 복습 큐</small></button>
        <button class="btn drops-btn known" data-drops-answer="1"><b>알아요 →</b><small>+XP 콤보</small></button>
      </div>
      <div class="drops-foot">
        <button class="chip tiny ${D.sound ? 'on' : ''}" id="dropsSound">🔊 자동 발음 ${D.sound ? 'ON' : 'OFF'}</button>
        <span class="small muted">좌우로 밀기 · ← → 키</span>
      </div>
    </section>`;

  bindSwipe(ctx, root);
  bind(ctx, root);
  attachKeys(ctx);
  return root;
}

function bindSwipe(ctx, root) {
  const el = root.querySelector('#dropsCard');
  if (!el) return;
  let sx = 0, sy = 0, dx = 0, dragging = false;
  el.addEventListener('pointerdown', (e) => {
    if (D.busy || e.target.closest('button')) return;
    dragging = true; sx = e.clientX; sy = e.clientY; dx = 0;
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    el.classList.add('dragging');
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dx = e.clientX - sx;
    const dy = e.clientY - sy;
    if (Math.abs(dy) > Math.abs(dx) * 1.8 && Math.abs(dy) > 26) { dx = 0; el.style.transform = ''; el.classList.remove('will-know', 'will-unknown'); return; }
    el.style.transform = `translateX(${dx}px) rotate(${dx * 0.05}deg)`;
    el.classList.toggle('will-know', dx > 40);
    el.classList.toggle('will-unknown', dx < -40);
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    el.classList.remove('dragging');
    if (dx > 70) { answer(ctx, true); }
    else if (dx < -70) { answer(ctx, false); }
    else {
      el.style.transform = '';
      el.classList.remove('will-know', 'will-unknown');
    }
    dx = 0;
  };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
}

function bind(ctx, root) {
  root.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); ctx.navigate(go.getAttribute('data-go')); return; }
    if (e.target.closest('#dropsStart') || e.target.closest('#dropsAgain')) { startSession(ctx); return; }
    const sp = e.target.closest('[data-speak]');
    if (sp) { speak(sp.getAttribute('data-speak'), sp.getAttribute('data-lang') || ttsLang(activeLang(ctx.state)), { rate: 0.9 }); return; }
    if (e.target.closest('#dropsExit')) { leaveDrops(); D = null; ctx.refresh(); return; }
    if (e.target.closest('#dropsSound')) {
      if (!D) return;
      D.sound = !D.sound;
      if (D.sound) speakCurrent(ctx); else stopSpeak();
      ctx.refresh();
      return;
    }
    if (e.target.closest('#dropsReveal') || (e.target.closest('#dropsCard') && !e.target.closest('button'))) {
      if (!D || D.finished) return;
      D.revealed = !D.revealed;
      ctx.refresh();
      return;
    }
    const ans = e.target.closest('[data-drops-answer]');
    if (ans) { answer(ctx, ans.getAttribute('data-drops-answer') === '1'); return; }
  });
}
