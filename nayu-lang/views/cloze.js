/* ============================================================
 * views/cloze.js — v2.2 Clozemaster식 문맥 빈칸(Cloze) 드릴
 * ------------------------------------------------------------
 *  - 기존 문장 120장(독일어 A0 20 · A0+ · A1 · A2 …)에서 핵심 단어를 빈칸으로 가림
 *  - 4지선다 · 정답 +5 XP · 오답은 해당 단어 카드를 오늘 복습 큐로 즉시 환류
 *  - 오답/정답 후 전체 문장 TTS + 한국어 뜻 + 팁 공개
 * ============================================================ */
import { esc, icon, speak, toast, articleClass } from '../ui.js';
import { recordClozeAnswer, activeLang } from '../store.js';
import { langInfo, ttsLang } from '../langs.js';
import { currentLevel, levelCloseness } from '../curriculum.js';

const SESSION_LEN = 10;

const STOP = {
  de: new Set(('der die das den dem des ein eine einen einem einer eines und oder aber wenn weil dass ich du er sie es wir ihr man mich dich ihn uns euch mir dir ihm ihnen mein meine meinen meinem meiner dein deine sein seine seinen seinem seiner unser unsere nicht kein keine keinen keinem keiner ist bin bist sind seid war waren habe hast hat haben habt hatte wird werden wirst wurde kann kannst können muss musst müssen will willst wollen darf dürfen soll sollen mag mögen mit nach aus bei von zu zum zur für gegen ohne um über unter vor hinter neben zwischen auf in an am im ins vom beim durch seit bis als wie wo wann warum wer was welche welcher welches diese dieser dieses diesem diesen dort hier jetzt noch schon auch nur sehr mehr viel viele alle alles etwas nichts jeder jede jedes gerne gern bitte danke ja nein').split(' ')),
  en: new Set(('the a an and or but if because that this these those i you he she it we they me him her us them my your his its our their is am are was were be been have has had do does did will would can could should may might not no yes with from to of in on at for by about into over after before between under again very just also only more most some any all each every there here when where what which who whom how why than then so as up out off').split(' ')),
  fr: new Set(('le la les un une des du de et ou mais si parce que je tu il elle on nous vous ils elles me te se lui leur moi toi mon ma mes ton ta tes son sa ses notre nos votre vos est sont suis es ai as avons avez ont était étaient été avoir fait faire avec sans dans sur sous pour par vers chez entre depuis pendant après avant très plus moins bien aussi encore ne pas non oui ce cet cette ces cela qui quoi dont où quand comment pourquoi car donc').split(' ')),
  zh: new Set('的了是在我有和就不人都一个上也很到说要去你会着没看好自己这那哪个什么吗呢吧啊呀哦嗯把被还又再才只向从跟给让对为以于之其而且但如果因为所以可以一下一些这些那些我们你们他们她们它们他她它我你您好请问'.split(''))
};

let C = null; // { lang, items, idx, answered, picked, pickedOk, right, wrong[], finished }

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function leaveCloze() { C = null; }

function tokenizeWords(text, lang) {
  if (lang === 'zh') {
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      return [...new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)].filter((s) => s.isWordLike).map((s) => s.segment);
    }
    return text.match(/[\u4e00-\u9fff]{1,4}/g) || [];
  }
  return text.match(/[A-Za-zÀ-ÿŒœÄÖÜäöüß]+(?:['’-][A-Za-zÀ-ÿŒœÄÖÜäöüß]+)*/g) || [];
}

function matchCardForToken(tok, cards, lang) {
  const low = String(tok).toLowerCase();
  let c = cards.find((x) => String(x.headword).toLowerCase() === low);
  if (c) return c;
  if (lang === 'de') {
    c = cards.find((x) => {
      const h = String(x.headword).toLowerCase();
      if (h.endsWith('en') && h.length >= 5) { const st = h.slice(0, -2); return st.length >= 3 && low.startsWith(st); }
      if (h.endsWith('n') && h.length >= 4) { const st = h.slice(0, -1); return st.length >= 3 && low.startsWith(st); }
      return false;
    });
    if (c) return c;
  }
  if (lang === 'en' || lang === 'fr') {
    c = cards.find((x) => {
      const h = String(x.headword).toLowerCase();
      return h.length >= 4 && low.startsWith(h.slice(0, -1)) && low.length <= h.length + 3;
    });
  }
  return c || null;
}

function pickTarget(text, lang, cards) {
  const toks = tokenizeWords(text, lang);
  const stop = STOP[lang] || STOP.en;
  const cands = [];
  toks.forEach((t, i) => {
    const tl = t.toLowerCase();
    if (stop.has(tl)) return;
    if (lang === 'zh' ? t.length < 2 : t.length < 3) return;
    const card = matchCardForToken(t, cards, lang);
    cands.push({ t, i, card: card || null, score: (card ? 100 : 0) + t.length });
  });
  if (!cands.length) return null;
  cands.sort((a, b) => b.score - a.score);
  return cands[0];
}

function makeOptions(answer, card, sentenceText, cards, lang) {
  const ansLow = String(answer).toLowerCase();
  const sentLow = String(sentenceText).toLowerCase();
  const usable = (c) => {
    const hw = String(c.headword || '').trim();
    if (!hw || hw.toLowerCase() === ansLow) return false;
    if ((c.tags || []).includes('A0 · 발음')) return false;
    if (sentLow.includes(hw.toLowerCase())) return false;
    if (/[?!.…？]/.test(hw)) return false;
    if (lang !== 'zh' && hw.length < 3) return false;
    if (hw.split(/\s+/).length > 4) return false;
    if (lang === 'zh' ? hw.length > 8 : hw.length > 24) return false;
    return true;
  };
  const pool = cards.filter((c) => c.headword && c.meaning_ko && usable(c));
  const samePos = shuffle(pool.filter((c) => card && c.pos === card.pos));
  const others = shuffle(pool.filter((c) => !card || c.pos !== card.pos));
  const picks = [];
  for (const c of [...samePos, ...others]) {
    const hw = String(c.headword);
    if (picks.some((p) => p.toLowerCase() === hw.toLowerCase())) continue;
    picks.push(hw);
    if (picks.length >= 3) break;
  }
  if (picks.length < 3) {
    const stop = STOP[lang] || STOP.en;
    for (const t of shuffle(tokenizeWords(sentenceText, lang))) {
      const tl = t.toLowerCase();
      if (tl === ansLow || stop.has(tl) || picks.some((p) => p.toLowerCase() === tl)) continue;
      if (lang !== 'zh' ? t.length < 3 : t.length < 1) continue;
      picks.push(t);
      if (picks.length >= 3) break;
    }
  }
  return shuffle([answer, ...picks]);
}

/**
 * Cloze 출제 풀 생성 — 현재 레벨 가까운 순으로 정렬된 배열 반환 (테스트/통계에서도 사용)
 * item: { sentenceId, lang, cefr, text, blanked, answer, options[4], cardId, cardHeadword, ko, tip, kind }
 */
export function buildClozePool(state, seed, lang = activeLang(state)) {
  const level = currentLevel(state, lang);
  const cards = (state.vocab || []).filter((c) => (c.lang || 'de') === lang && c.headword);
  const sents = (state.sentences || []).filter((s) => (s.lang || 'de') === lang && s.text)
    .slice()
    .sort((a, b) => levelCloseness(a.cefr, level) - levelCloseness(b.cefr, level));
  const items = [];
  for (const s of sents) {
    if (s.kind === 'cloze' && s.target_word && String(s.text).includes('___')) {
      const answer = s.target_word;
      const card = matchCardForToken(answer, cards, lang) || cards.find((c) => String(c.headword).toLowerCase() === String(answer).toLowerCase()) || null;
      let opts = Array.isArray(s.options) && s.options.length >= 4 ? s.options.slice() : null;
      if (!opts || !opts.includes(answer)) opts = makeOptions(answer, card, s.text, cards, lang);
      if (opts.length < 4) continue;
      items.push({
        sentenceId: s.id, lang, cefr: s.cefr || 'A1', text: s.text, blanked: s.text, answer,
        options: shuffle(opts), cardId: card ? card.id : null, cardHeadword: card ? card.headword : '',
        ko: s.text_ko || '', tip: s.tip || '', kind: 'cloze'
      });
      continue;
    }
    if (String(s.text).includes('___')) continue;
    const tok = pickTarget(s.text, lang, cards);
    if (!tok) continue;
    const low = s.text.toLowerCase();
    const at = low.indexOf(tok.t.toLowerCase());
    if (at < 0) continue;
    const answer = s.text.slice(at, at + tok.t.length);
    const blanked = s.text.slice(0, at) + '___' + s.text.slice(at + tok.t.length);
    const opts = makeOptions(answer, tok.card, s.text, cards, lang);
    if (opts.length < 4) continue;
    items.push({
      sentenceId: s.id, lang, cefr: s.cefr || 'A1', text: s.text, blanked, answer,
      options: opts, cardId: tok.card ? tok.card.id : null, cardHeadword: tok.card ? tok.card.headword : '',
      ko: s.text_ko || '', tip: s.tip || '', kind: 'derived'
    });
  }
  return items;
}

function startSession(ctx) {
  const state = ctx.state;
  const lang = activeLang(state);
  const pool = buildClozePool(state, ctx.seed, lang);
  if (!pool.length) { toast('이 언어에는 빈칸 문제를 만들 문장이 없어요.', { warn: true }); return; }
  // 현재 레벨 문장이 한 세트(10) 이상이면 그 레벨로만 구성 (v2.1 엄격 레벨 매칭 유지)
  const level = currentLevel(state, lang);
  const exact = pool.filter((i) => i.cefr === level);
  const near = (exact.length >= SESSION_LEN ? exact : pool).slice(0, Math.min(20, pool.length));
  const picks = shuffle(near).slice(0, Math.min(SESSION_LEN, near.length));
  C = { lang, items: picks, idx: 0, answered: false, picked: -1, pickedOk: false, right: 0, wrong: [], finished: false, xp: 0 };
  ctx.refresh();
}

function blankedHtml(it, answered, ok) {
  const parts = String(it.blanked).split('___');
  const fill = answered
    ? `<span class="cloze-blank ${ok ? 'ok' : 'bad'}">${esc(it.answer)}</span>`
    : '<span class="cloze-blank">____</span>';
  return parts.map((p) => esc(p)).join(fill);
}

export function render(ctx) {
  const { state, navigate } = ctx;
  const lang = activeLang(state);
  const info = langInfo(lang);
  const level = currentLevel(state, lang);
  if (C && C.lang !== lang) C = null;
  const root = document.createElement('div');
  root.className = 'panel-body view-cloze';

  if (!C) {
    const pool = buildClozePool(state, ctx.seed, lang);
    const atLevel = pool.filter((i) => i.cefr === level).length;
    root.innerHTML = `
      <section class="card cloze-start" id="clozeStartCard">
        <div class="quiz-icon">🧩</div>
        <h3>문맥 빈칸 드릴 <span class="mini-chip domain">${esc(info.short)} · ${esc(level)}</span></h3>
        <p class="small muted"><b>Clozemaster식</b> — 실제 문장에서 핵심 단어를 가리고 4지선다로 맞혀요. 오답이면 그 단어 카드가 <b>오늘 복습 큐</b>로 바로 들어가요.</p>
        <div class="cloze-facts">
          <span class="mini-chip">출제 가능 ${pool.length}문장</span>
          <span class="mini-chip">${esc(level)} 문장 ${atLevel}개 우선</span>
          <span class="mini-chip">한 세트 ${Math.min(SESSION_LEN, pool.length)}문제</span>
          <span class="mini-chip">정답 +5 XP</span>
        </div>
        <button class="btn primary block btn-lg" id="clozeStart" ${pool.length ? '' : 'disabled'}>문맥 빈칸 시작 →</button>
        <p class="small muted center">문장 카드 120장(독일어 A0 56장 포함)에서 현재 레벨에 맞는 문장부터 나와요.</p>
      </section>`;
    root.addEventListener('click', (e) => {
      if (e.target.closest('#clozeStart')) startSession(ctx);
    });
    return root;
  }

  if (C.finished) {
    const total = C.items.length;
    const rate = total ? Math.round((C.right / total) * 100) : 0;
    const wrongCards = C.wrong.map((id) => state.vocab.find((c) => c.id === id)).filter(Boolean);
    root.innerHTML = `
      <section class="card quiz-done cloze-done" id="clozeDone">
        <div class="quiz-icon">${rate >= 80 ? '✨' : '🧩'}</div>
        <h3>${C.right} / ${total} 정답 (${rate}%)</h3>
        <p class="small muted">정답 +${C.right * 5} XP${wrongCards.length ? ` · 오답 ${C.wrong.length}장은 오늘 복습 큐에 넣었어요` : ' · 전부 맞혔어요!'}</p>
        ${wrongCards.length ? `<div class="wrong-list">${wrongCards.map((c) => `<span class="pill ${articleClass(c.article)}">${c.article ? `<b>${esc(c.article)}</b> ` : ''}${esc(c.headword)} <i>${esc(c.meaning_ko)}</i></span>`).join('')}</div>` : ''}
        <div class="btn-row">
          <button class="btn primary" id="clozeAgain">한 세트 더</button>
          <button class="btn soft" data-go="#/review">오답 복습하기 →</button>
          <button class="btn ghost" data-go="#/play?tab=drops">스와이프 드릴</button>
        </div>
      </section>`;
    root.addEventListener('click', (e) => {
      const go = e.target.closest('[data-go]');
      if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); return; }
      if (e.target.closest('#clozeAgain')) startSession(ctx);
    });
    return root;
  }

  const it = C.items[C.idx];
  const total = C.items.length;
  const tts = ttsLang(C.lang);
  root.innerHTML = `
    <div class="drill-meta">
      <span class="mini-chip">${esc(info.short)} · ${esc(it.cefr)}</span>
      <span class="mini-chip">문맥 빈칸</span>
      <span class="small muted">${C.idx + 1} / ${total} · 정답 ${C.right}</span>
    </div>
    <div class="bar thin"><i style="width:${Math.round((C.idx / total) * 100)}%"></i></div>
    <div class="card q-card cloze-card" id="clozeCard">
      <div class="q-sub">${C.answered ? '문맥 속 빈칸에 들어갈 단어였어요' : '빈칸에 알맞은 단어를 고르세요'}</div>
      <div class="q-prompt cloze-prompt" id="clozePrompt">${blankedHtml(it, C.answered, C.pickedOk)}</div>
      <div class="q-opts cloze-opts">
        ${it.options.map((opt, i) => {
          let cls = '';
          if (C.answered) {
            if (opt === it.answer) cls = 'right';
            else if (i === C.picked) cls = 'wrong';
          }
          return `<button class="q-opt cloze-opt ${cls}" data-cloze-opt="${i}" ${C.answered ? 'disabled' : ''}>${esc(opt)}</button>`;
        }).join('')}
      </div>
      ${C.answered ? `
      <div class="q-feedback ${C.pickedOk ? 'ok' : 'bad'}">
        ${C.pickedOk ? '정답! +5 XP' : `아쉬워요 — 정답은 <b>${esc(it.answer)}</b>${it.cardId ? ' · 해당 카드를 오늘 복습 큐에 환류했어요' : ''}`}
      </div>
      <div class="cloze-full" id="clozeFull">
        <div class="example-de">${esc(it.text)} <button class="icon-btn tiny" data-speak="${esc(it.text)}" data-lang="${esc(tts)}" aria-label="문장 듣기">${icon('speaker')}</button></div>
        <div class="example-ko">${esc(it.ko)}</div>
        ${it.cardHeadword ? `<div class="meta-row"><span class="meta-item">연결 카드: ${esc(it.cardHeadword)}</span>${it.tip ? `<span class="meta-item">💡 ${esc(it.tip)}</span>` : ''}</div>` : (it.tip ? `<div class="tip-line">💡 ${esc(it.tip)}</div>` : '')}
      </div>
      <button class="btn primary block" id="clozeNext">${C.idx + 1 >= total ? '결과 보기' : '다음 문제 →'}</button>` : ''}
    </div>
    ${!C.answered ? '<p class="center small muted">맞히면 +5 XP · 틀리면 해당 단어 카드가 오늘 복습 큐에 들어가요.</p>' : ''}`;

  root.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-speak]');
    if (sp) { speak(sp.getAttribute('data-speak'), sp.getAttribute('data-lang') || tts, { rate: state.profile.settings.voiceRate || 0.9 }); return; }
    const opt = e.target.closest('[data-cloze-opt]');
    if (opt && !C.answered) {
      const i = Number(opt.getAttribute('data-cloze-opt'));
      const choice = it.options[i];
      const ok = choice === it.answer;
      C.answered = true; C.picked = i; C.pickedOk = ok;
      if (ok) { C.right += 1; C.xp += 5; }
      else if (it.cardId) C.wrong.push(it.cardId);
      recordClozeAnswer({ sentenceId: it.sentenceId, cardId: it.cardId, correct: ok, lang: C.lang });
      if (!ok) toast('오답 → 해당 단어 카드를 오늘 복습 큐로 환류했어요', { warn: true });
      speak(it.text, tts, { rate: 0.9 });
      ctx.refresh();
      return;
    }
    if (e.target.closest('#clozeNext') && C.answered) {
      C.idx += 1; C.answered = false; C.picked = -1; C.pickedOk = false;
      if (C.idx >= C.items.length) C.finished = true;
      ctx.refresh();
    }
  });

  return root;
}
