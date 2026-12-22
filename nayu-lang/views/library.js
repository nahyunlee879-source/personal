import { esc, icon, articleClass, posLabel, speak, toast, openModal, closeModal, genderLegendHtml } from '../ui.js';
import { commit, recordSentenceReview, recordQuizAnswer, addUserCard, addUserSentence, dueCounts, activeLang } from '../store.js';
import { isDue, isNew, isMistakeToday, retrievability, todayKey, dueLabel as dueLabelF, intervalLabel } from '../fsrs.js';
import { langBarHtml, bindLangSwitch, langInfo, ttsLang } from '../langs.js';
import { currentLevel, levelCloseness } from '../curriculum.js';
import { renderMining } from './mining.js';

let tab = 'words';          // words | sentences | quiz | mining | add
let filter = { cefr: 'all', art: 'all', pos: 'all', status: 'all' };
let query = '';
let quiz = null;            // {mode, items:[{cardId}], idx, answered, picked, right, total}
let quizMode = 'meaning';
let lastTabParam = null;
let lastCefrParam = null;

const QUIZ_LEN = 10;

export function render(ctx) {
  const { state, params, navigate } = ctx;
  const cur = activeLang(state);
  const info = langInfo(cur);
  const pTab = params.get('tab');
  if (pTab && pTab !== lastTabParam) { tab = pTab; lastTabParam = pTab; }
  const pCefr = params.get('cefr');
  if (pCefr && pCefr !== lastCefrParam) {
    filter.cefr = pCefr;
    lastCefrParam = pCefr;
    if (pTab === 'words') { tab = 'words'; lastTabParam = 'words'; }
  }
  const pMode = params.get('mode');
  if (pMode && tab === 'quiz') {
    const mode = (cur === 'de') ? pMode : 'meaning';
    if (mode !== quizMode) { quizMode = mode; quiz = null; }
  }
  if (cur !== 'de' && quizMode === 'gender') { quizMode = 'meaning'; quiz = null; }

  const curCards = state.vocab.filter((c) => (c.lang || 'de') === cur);
  const curSents = state.sentences.filter((s) => (s.lang || 'de') === cur);

  const root = document.createElement('div');
  root.className = 'view view-library';

  root.innerHTML = `
    <section class="page-head">
      <span class="eyebrow">보관함 · 단어·문장 카드</span>
      <h1>내가 만난 문장을<br><em>카드로</em>.</h1>
      <p class="lede">${esc(info.name)} 카드 ${curCards.length}장 · 문장 ${curSents.length}장 · 전체 4개 언어 ${state.vocab.length}장을 출처·성·복수형·CEFR과 함께 보관해요.</p>
    </section>
    ${langBarHtml(state)}

    <div class="seg-scroll tabs-scroll" role="tablist">
      <button class="seg-btn ${tab === 'words' ? 'on' : ''}" data-tab="words">단어 카드 <span class="seg-sub">${curCards.length}</span></button>
      <button class="seg-btn ${tab === 'sentences' ? 'on' : ''}" data-tab="sentences">문장 카드 <span class="seg-sub">${curSents.length}</span></button>
      <button class="seg-btn ${tab === 'quiz' ? 'on' : ''}" data-tab="quiz">퀴즈 <span class="seg-sub">오답→복습</span></button>
      <button class="seg-btn ${tab === 'mining' ? 'on' : ''}" data-tab="mining">✂️ 마이닝</button>
      <button class="seg-btn ${tab === 'add' ? 'on' : ''}" data-tab="add">+ 추가</button>
    </div>

    <div id="libBody"></div>
  `;

  const body = root.querySelector('#libBody');
  const rerenderBody = () => { body.innerHTML = ''; body.appendChild(renderBody(ctx, rerenderBody)); };
  rerenderBody();

  bindLangSwitch(root, ctx);
  root.addEventListener('click', (e) => {
    const tb = e.target.closest('[data-tab]');
    if (tb) {
      tab = tb.getAttribute('data-tab');
      lastTabParam = tab;
      rerenderBody();
      root.querySelectorAll('.tabs-scroll [data-tab]').forEach((b) => b.classList.toggle('on', b === tb));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
  return root;
}

function renderBody(ctx, rerenderBody) {
  if (tab === 'words') return renderWords(ctx, rerenderBody);
  if (tab === 'sentences') return renderSentences(ctx, rerenderBody);
  if (tab === 'quiz') return renderQuiz(ctx, rerenderBody);
  if (tab === 'mining') return renderMining(ctx, {
    onRegistered: (first) => {
      tab = 'words';
      lastTabParam = 'words';
      query = first ? first.headword : '';
      ctx.refresh();
    }
  });
  return renderAdd(ctx, rerenderBody);
}

/* ============================ WORDS ============================ */
function renderWords(ctx, rerenderBody) {
  const { state } = ctx;
  const cur = activeLang(state);
  const info = langInfo(cur);
  const wrap = document.createElement('div');
  wrap.className = 'panel-body';
  wrap.innerHTML = `
    <div class="searchbar">
      <input id="libSearch" type="search" placeholder="${esc(info.name)}·한국어 검색 (예: ${cur === 'de' ? 'Museum, 박물관' : cur === 'en' ? 'invoice, 견적' : cur === 'fr' ? 'musée, 박물관' : '博物馆, 박물관'})" autocomplete="off" value="${esc(query)}" aria-label="카드 검색">
      <button class="sclear" id="libSearchClear" type="button" aria-label="검색 지우기">✕</button>
    </div>
    <div class="filter-block">
      <div class="filter-row"><span class="filter-label">CEFR</span>
        ${['all', 'A0', 'A0+', 'A1', 'A2', 'B1', 'B2'].map((v) => `<button class="chip ${filter.cefr === v ? 'on' : ''}" data-f="cefr" data-v="${v}">${v === 'all' ? '전체' : v}</button>`).join('')}
      </div>
      ${cur === 'de' ? `<div class="filter-row"><span class="filter-label">성</span>
        ${[['all', '전체'], ['der', 'der'], ['die', 'die'], ['das', 'das'], ['none', '관사 없음']].map(([v, l]) => `<button class="chip ${filter.art === v ? 'on' : ''}" data-f="art" data-v="${v}">${l}</button>`).join('')}
      </div>` : ''}
      <div class="filter-row"><span class="filter-label">유형</span>
        ${[['all', '전체'], ['noun', '명사'], ['verb', '동사'], ['adj', '형용사'], ['phrase', '표현']].map(([v, l]) => `<button class="chip ${filter.pos === v ? 'on' : ''}" data-f="pos" data-v="${v}">${l}</button>`).join('')}
      </div>
      <div class="filter-row"><span class="filter-label">상태</span>
        ${[['all', '전체'], ['due', '오늘 복습'], ['new', '새 카드'], ['learned', '학습 중'], ['mistake', '오늘 오답']].map(([v, l]) => `<button class="chip ${filter.status === v ? 'on' : ''}" data-f="status" data-v="${v}">${l}</button>`).join('')}
      </div>
      ${cur === 'de' ? `<div class="gender-legend-row" id="libGenderLegend">${genderLegendHtml()}<span class="small muted">관사 색은 리더·복습·퀴즈·스와이프까지 동일</span></div>` : ''}
    </div>
    <div class="list-meta" id="libMeta"></div>
    <div class="word-list" id="wordList"></div>
  `;

  const listEl = wrap.querySelector('#wordList');
  const metaEl = wrap.querySelector('#libMeta');
  const draw = () => {
    const items = filteredCards(state, cur);
    const langTotal = state.vocab.filter((c) => (c.lang || 'de') === cur).length;
    metaEl.textContent = `${items.length}장 표시 · ${info.name} ${langTotal}장 / 전체 ${state.vocab.length}장`;
    listEl.innerHTML = items.length ? items.slice(0, 120).map((c) => wordRow(c, state)).join('') + (items.length > 120 ? `<p class="center small muted">상위 120장만 표시했어요. 검색·필터로 좁혀 보세요.</p>` : '') : '<div class="empty-card">조건에 맞는 카드가 없어요.</div>';
  };
  draw();

  const input = wrap.querySelector('#libSearch');
  input.addEventListener('input', () => { query = input.value; draw(); });
  wrap.querySelector('#libSearchClear').addEventListener('click', () => { query = ''; input.value = ''; draw(); input.focus(); });
  wrap.addEventListener('click', (e) => {
    const f = e.target.closest('[data-f]');
    if (f) {
      filter[f.getAttribute('data-f')] = f.getAttribute('data-v');
      f.parentElement.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b === f));
      draw();
      return;
    }
    const row = e.target.closest('[data-card]');
    if (row) openCardModal(row.getAttribute('data-card'), ctx);
  });
  return wrap;
}

function matchQuery(c, q) {
  if (!q) return true;
  const hay = [c.article, c.headword, c.meaning_ko, c.example_de, c.example_ko, c.plural, c.roman || '', ...(c.tags || [])].join(' ').toLowerCase();
  return hay.includes(q);
}

function filteredCards(state, lang) {
  const today = todayKey();
  const q = query.trim().toLowerCase();
  const curLevel = currentLevel(state, lang);
  return state.vocab.filter((c) => {
    if ((c.lang || 'de') !== lang) return false;
    if (!matchQuery(c, q)) return false;
    if (filter.cefr !== 'all' && c.cefr !== filter.cefr) return false;
    if (filter.art === 'none' && c.article) return false;
    if (filter.art !== 'all' && filter.art !== 'none' && c.article !== filter.art) return false;
    if (filter.pos !== 'all' && c.pos !== filter.pos && !(filter.pos === 'study' && (c.tags || []).includes('전공 · 유학'))) return false;
    if (filter.status === 'due' && !isDue(c.fsrs, today)) return false;
    if (filter.status === 'new' && !isNew(c.fsrs)) return false;
    if (filter.status === 'learned' && isNew(c.fsrs)) return false;
    if (filter.status === 'mistake' && !isMistakeToday(c.fsrs, today)) return false;
    return true;
  }).slice().sort((a, b) => {
    // v2.1: 전체 보기에서는 현재 레벨(A0 등) 카드를 먼저 보여준다
    if (filter.cefr !== 'all') return 0;
    return levelCloseness(a.cefr, curLevel) - levelCloseness(b.cefr, curLevel);
  });
}

function wordRow(c, state) {
  const today = todayKey();
  const f = c.fsrs;
  const dueTag = !isNew(f)
    ? `<span class="due-tag">${dueLabelF(f.due, today)}</span>`
    : (isMistakeToday(f, today) ? '<span class="due-tag warn">오늘 오답</span>' : '<span class="due-tag new">새</span>');
  return `
    <button class="word-row" data-card="${esc(c.id)}">
      <span class="word-art ${articleClass(c.article)}">${c.article ? esc(c.article) : (c.lang === 'de' ? '·' : esc(langInfo(c.lang || 'de').short))}</span>
      <span class="word-main">
        <span class="word-head">${esc(c.headword)}${(c.roman || c.ipa) ? ` <small class="word-roman">${esc(c.roman || '')}${c.ipa ? ` <i class="word-ipa">${esc(c.ipa)}</i>` : ''}</small>` : ''}</span>
        <span class="word-meaning">${esc(c.meaning_ko)}</span>
      </span>
      <span class="word-right">
        <span class="mini-chip">${esc(c.cefr || 'A1')}</span>
        ${dueTag}
      </span>
    </button>`;
}

function openCardModal(id, ctx) {
  const state = ctx.state;
  const c = state.vocab.find((x) => x.id === id);
  if (!c) return;
  const f = c.fsrs;
  const today = todayKey();
  const tts = ttsLang(c.lang || 'de');
  const source = state.sources.find((s) => s.id === c.source_id) || (c.source_id === 'src_user' ? { title: '내가 추가한 카드' } : null);
  const hist = (f.history || []).slice(-6).reverse();
  const body = document.createElement('div');
  body.className = 'card-detail';
  body.innerHTML = `
    <div class="detail-word ${articleClass(c.article)}">
      ${c.article ? `<span class="article-badge ${articleClass(c.article)}">${esc(c.article)}</span>` : ''}
      <span class="word-text">${esc(c.headword)}</span>
      <button class="icon-btn speak-btn" data-speak="${esc(c.headword)}" aria-label="발음 듣기">${icon('speaker')}</button>
    </div>
    ${(c.roman || c.ipa) ? `<div class="detail-roman">${esc(c.roman || '')}${c.ipa ? ` <span class="detail-ipa">${esc(c.ipa)}</span>` : ''}</div>` : ''}
    <div class="detail-meaning">${esc(c.meaning_ko)}</div>
    ${c.example_de ? `<div class="example-box"><div class="example-de">${esc(c.example_de)} <button class="icon-btn tiny" data-speak="${esc(c.example_de)}" aria-label="예문 듣기">${icon('speaker')}</button></div><div class="example-ko">${esc(c.example_ko || '')}</div></div>` : ''}

    <dl class="kv">
      <div><dt>언어 · 품사</dt><dd>${esc(langInfo(c.lang || 'de').name)} · ${esc(posLabel(c.pos))}</dd></div>
      ${c.lang === 'de' || c.article ? `<div><dt>성 (article)</dt><dd>${c.article ? `<b class="${articleClass(c.article)}">${esc(c.article)}</b>` : '—'}</dd></div>` : ''}
      <div><dt>복수형</dt><dd><input id="editPlural" class="inline-input" value="${esc(c.plural || '')}" placeholder="예: Museen"></dd></div>
      <div><dt>CEFR</dt><dd>
        <select id="editCefr" class="inline-input">${['A0', 'A0+', 'A1', 'A2', 'B1', 'B2'].map((v) => `<option ${v === c.cefr ? 'selected' : ''}>${v}</option>`).join('')}</select></dd></div>
      <div><dt>출처</dt><dd>${source ? esc(source.title) : '—'}${c.source_url ? ` · <a href="${esc(c.source_url)}" target="_blank" rel="noopener noreferrer">링크</a>` : ''}</dd></div>
      <div><dt>태그</dt><dd>${(c.tags || []).map((t) => `<span class="mini-chip">${esc(t)}</span>`).join(' ') || '—'}</dd></div>
    </dl>

    <div class="fsrs-box">
      <div class="fsrs-title">FSRS-lite 상태</div>
      <div class="fsrs-grid">
        <div><b>${dueLabelF(f.due, today)}</b><span>다음 복습 (${esc(f.due)})</span></div>
        <div><b>${f.interval ? intervalLabel(f.interval) : '신규'}</b><span>현재 간격</span></div>
        <div><b>${f.reps}</b><span>연속 성공(reps)</span></div>
        <div><b>${f.lapses}</b><span>Again 누적</span></div>
        <div><b>${f.difficulty}</b><span>난이도 D</span></div>
        <div><b>${f.stability || 0}일</b><span>안정성 S</span></div>
        <div><b>${Math.round(retrievability(f, today) * 100)}%</b><span>회상확률 R</span></div>
        <div><b>${c.mistakeCount || 0}</b><span>퀴즈 오답 누적</span></div>
      </div>
      ${hist.length ? `<div class="hist-line">최근 기록: ${hist.map((h) => `${h.d.slice(5)} ${h.r === 'mistake' ? '오답' : h.r}${h.i ? ' ' + h.i + '일' : ''}`).join(' · ')}</div>` : ''}
    </div>
    <div class="btn-row">
      <button class="btn sm soft" id="saveMetaBtn">메타 저장</button>
      <button class="btn sm ghost" id="toQueueBtn">${isDue(f, today) ? '이미 오늘 복습 큐에 있음' : '오늘 복습 큐로 보내기'}</button>
    </div>
    <p class="small muted">저작권 있는 외부 문장은 출처 링크와 짧은 인용만 보관하세요.</p>
  `;
  const modal = openModal({ title: '카드 자세히', body, actions: [{ label: '닫기', kind: 'primary' }] });
  modal.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-speak]');
    if (sp) { speak(sp.getAttribute('data-speak'), tts, { rate: state.profile.settings.voiceRate || 0.9 }); return; }
    if (e.target.closest('#saveMetaBtn')) {
      const plural = modal.querySelector('#editPlural').value.trim();
      const cefr = modal.querySelector('#editCefr').value;
      commit((st) => {
        const card = st.vocab.find((x) => x.id === id);
        if (card) { card.plural = plural; card.cefr = cefr; }
      });
      toast('카드 메타데이터 저장 완료');
      closeModal();
      ctx.refresh();
      return;
    }
    if (e.target.closest('#toQueueBtn')) {
      commit((st) => {
        const card = st.vocab.find((x) => x.id === id);
        if (card) { card.fsrs.due = todayKey(); if (card.fsrs.state !== 'new') card.fsrs.state = 'relearning'; }
      });
      toast('오늘 복습 큐에 넣었어요');
      closeModal();
      ctx.refresh();
    }
  });
}

/* ============================ SENTENCES ============================ */
function kindLabel(s) {
  if (s.kind === 'cloze') return '빈칸';
  if (s.kind === 'mine') return '마이닝';
  return (s.lang || 'de') === 'de' ? '어순' : '문장';
}

function renderSentences(ctx) {
  const { state } = ctx;
  const cur = activeLang(state);
  const info = langInfo(cur);
  const list = state.sentences.filter((s) => (s.lang || 'de') === cur);
  const wrap = document.createElement('div');
  wrap.className = 'panel-body';
  wrap.innerHTML = `
    <div class="list-meta">${esc(info.name)} 문장 ${list.length}장 · 빈칸을 떠올린 뒤 펼쳐서 채점하세요.</div>
    <div class="sentence-list">
      ${list.map((s) => {
        const f = s.fsrs;
        const today = todayKey();
        return `
        <details class="sentence-card" data-sentence="${esc(s.id)}">
          <summary>
            <span class="mini-chip">${kindLabel(s)}</span>
            <span class="sentence-de">${esc(s.text)}</span>
            ${!isDue(f, today) ? `<span class="due-tag">${dueLabelF(f.due, today)}</span>` : '<span class="due-tag new">새</span>'}
          </summary>
          <div class="sentence-body">
            ${s.roman ? `<div class="sentence-roman">${esc(s.roman)}</div>` : ''}
            ${s.kind === 'cloze' ? `<div class="answer-line">정답: <b>${esc(s.target_word)}</b> ${s.options ? `<span class="small muted">(선택지: ${esc(s.options.join(' / '))})</span>` : ''}</div>` : ''}
            <div class="translation">${esc(s.text_ko || '')}</div>
            ${s.tip ? `<div class="tip-line">💡 ${esc(s.tip)}</div>` : ''}
            <div class="sentence-tools">
              <button class="btn xs soft" data-speak="${esc(s.text.replace('___', s.target_word || '…'))}" data-lang="${esc(ttsLang(s.lang || 'de'))}">${icon('speaker')} 듣기</button>
              <button class="btn xs ghost" data-srate="again" data-sid="${esc(s.id)}">다시</button>
              <button class="btn xs soft" data-srate="good" data-sid="${esc(s.id)}">좋음</button>
              <button class="btn xs ghost" data-srate="easy" data-sid="${esc(s.id)}">쉬움</button>
            </div>
          </div>
        </details>`;
      }).join('')}
    </div>
  `;
  wrap.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-speak]');
    if (sp) { e.preventDefault(); e.stopPropagation(); speak(sp.getAttribute('data-speak'), sp.getAttribute('data-lang') || ttsLang(cur), { rate: state.profile.settings.voiceRate || 0.9 }); return; }
    const sr = e.target.closest('[data-srate]');
    if (sr) {
      e.preventDefault();
      recordSentenceReview(sr.getAttribute('data-sid'), sr.getAttribute('data-srate'));
      toast('문장 카드 기록 완료 (+3 XP)');
    }
  });
  return wrap;
}

/* ============================ QUIZ ============================ */
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function startQuiz(state, mode = 'meaning') {
  const lang = activeLang(state);
  const isGender = mode === 'gender' && lang === 'de';
  const pool = state.vocab.filter((c) => (c.lang || 'de') === lang && (!isGender || c.article));
  const today = todayKey();
  const weak = shuffle(pool.filter((c) => isMistakeToday(c.fsrs, today) || c.fsrs.lapses > 0));
  const rest = shuffle(pool.filter((c) => !(isMistakeToday(c.fsrs, today) || c.fsrs.lapses > 0)));
  const picked = [...weak, ...rest].slice(0, QUIZ_LEN);
  return buildQuiz(state, isGender ? 'gender' : 'meaning', picked);
}

function buildQuiz(state, mode, cards) {
  const lang = activeLang(state);
  const pool = state.vocab.filter((c) => (c.lang || 'de') === lang);
  const items = cards.map((c) => {
    if (mode === 'gender') {
      const ex = c.example_de ? c.example_de.replace(new RegExp(c.headword, 'i'), '____') : '';
      return { cardId: c.id, prompt: '___ ' + c.headword, sub: [c.meaning_ko, ex].filter(Boolean).join(' · '), options: ['der', 'die', 'das'], answer: c.article };
    }
    const wrongs = shuffle(pool.filter((x) => x.id !== c.id && x.meaning_ko && x.meaning_ko !== c.meaning_ko))
      .slice(0, 3).map((x) => x.meaning_ko);
    const options = shuffle([c.meaning_ko, ...wrongs]);
    return { cardId: c.id, prompt: c.article ? `${c.article} ${c.headword}` : c.headword, sub: '이 단어의 뜻은?', options, answer: c.meaning_ko };
  });
  return { mode, items, idx: 0, answered: false, picked: null, right: 0, wrong: [], total: items.length, done: false };
}

function renderQuiz(ctx, rerenderBody) {
  const { state } = ctx;
  const cur = activeLang(state);
  const info = langInfo(cur);
  const wrap = document.createElement('div');
  wrap.className = 'panel-body';
  const mode = quiz ? quiz.mode : (cur === 'de' ? quizMode : 'meaning');
  wrap.innerHTML = `
    <div class="segmented">
      <button class="${mode === 'meaning' ? 'on' : ''}" data-qmode="meaning">뜻 4지선다</button>
      ${cur === 'de' ? `<button class="${mode === 'gender' ? 'on' : ''}" data-qmode="gender">der/die/das 성별</button>` : ''}
    </div>
    <div id="quizArea"></div>
  `;
  const area = wrap.querySelector('#quizArea');
  const draw = () => {
    if (!quiz) {
      area.innerHTML = `
        <div class="quiz-start card">
          <div class="quiz-icon">✦</div>
          <h3>${mode === 'gender' ? 'der / die / das 성별 퀴즈' : esc(info.name) + ' 뜻 4지선다 퀴즈'}</h3>
          <p class="small muted">${QUIZ_LEN}문제 · 틀린 카드는 <b>자동으로 오늘 복습 큐</b>에 들어가요.</p>
          ${cur === 'de' ? `<div class="gender-legend-row">${genderLegendHtml()}</div>` : ''}
          <button class="btn primary block" id="quizStartBtn">퀴즈 시작</button>
        </div>`;
      return;
    }
    if (quiz.done) {
      const rate = quiz.total ? Math.round((quiz.right / quiz.total) * 100) : 0;
      const wrongCards = quiz.wrong.map((id) => state.vocab.find((c) => c.id === id)).filter(Boolean);
      area.innerHTML = `
        <div class="card quiz-done">
          <div class="quiz-icon">${rate >= 80 ? '🌿' : '✍️'}</div>
          <h3>${quiz.right} / ${quiz.total} 정답 (${rate}%)</h3>
          <p class="small muted">틀린 ${wrongCards.length}장은 오늘 복습 큐에 넣었어요.</p>
          ${wrongCards.length ? `<div class="wrong-list">${wrongCards.map((c) => `<span class="pill ${articleClass(c.article)}">${c.article ? `<b>${esc(c.article)}</b> ` : ''}${esc(c.headword)} <i>${esc(c.meaning_ko)}</i></span>`).join('')}</div>` : '<p class="ok-line">전부 맞혔어요!</p>'}
          <div class="btn-row">
            <button class="btn primary" id="quizAgainBtn">한 세트 더</button>
            <button class="btn soft" data-go="#/review">오답 복습하기 →</button>
          </div>
        </div>`;
      return;
    }
    const it = quiz.items[quiz.idx];
    const card = state.vocab.find((c) => c.id === it.cardId);
    const picked = quiz.picked;
    area.innerHTML = `
      <div class="card q-card">
        <div class="q-top"><span class="small muted">${quiz.idx + 1} / ${quiz.total}</span><span class="small muted">정답 ${quiz.right}</span></div>
        <div class="bar thin"><i style="width:${Math.round((quiz.idx / quiz.total) * 100)}%"></i></div>
        <div class="q-sub">${esc(it.sub)}</div>
        <div class="q-prompt ${quiz.mode === 'meaning' ? (card.article ? articleClass(card.article) : '') : ''}">${esc(it.prompt)}</div>
        <div class="q-opts ${quiz.mode === 'gender' ? 'gender-opts' : ''}">
          ${it.options.map((opt, i) => {
            let cls = '';
            if (quiz.answered) {
              if (opt === it.answer) cls = 'right';
              else if (opt === picked) cls = 'wrong';
            }
            return `<button class="q-opt ${cls} ${quiz.mode === 'gender' ? articleClass(opt) : ''}" data-opt="${i}" ${quiz.answered ? 'disabled' : ''}>${esc(opt)}</button>`;
          }).join('')}
        </div>
        ${quiz.answered ? `
          <div class="q-feedback ${picked === it.answer ? 'ok' : 'bad'}">
            ${picked === it.answer ? '정답! +2 XP' : `아쉬워요 — 정답은 <b>${esc(it.answer)}</b> · 오늘 복습 큐에 넣었어요`}
          </div>
          <button class="btn primary block" id="quizNextBtn">${quiz.idx + 1 >= quiz.total ? '결과 보기' : '다음 문제 →'}</button>
        ` : ''}
      </div>`;
  };
  draw();

  wrap.addEventListener('click', (e) => {
    const qm = e.target.closest('[data-qmode]');
    if (qm) {
      quizMode = qm.getAttribute('data-qmode');
      quiz = null;
      wrap.querySelectorAll('[data-qmode]').forEach((b) => b.classList.toggle('on', b === qm));
      draw();
      return;
    }
    if (e.target.closest('#quizStartBtn')) { quiz = startQuiz(state, quizMode); draw(); return; }
    if (e.target.closest('#quizAgainBtn')) { quiz = startQuiz(state, quizMode); draw(); return; }
    if (e.target.closest('[data-go]')) { ctx.navigate(e.target.closest('[data-go]').getAttribute('data-go')); return; }
    const opt = e.target.closest('[data-opt]');
    if (opt && quiz && !quiz.answered) {
      const i = Number(opt.getAttribute('data-opt'));
      const it = quiz.items[quiz.idx];
      const choice = it.options[i];
      quiz.answered = true; quiz.picked = choice;
      const ok = choice === it.answer;
      if (ok) quiz.right += 1; else quiz.wrong.push(it.cardId);
      recordQuizAnswer({ cardId: it.cardId, ok, mode: quiz.mode });
      if (!ok) toast('오답 → 오늘 복습 큐에 자동 환류', { warn: true });
      draw();
      return;
    }
    if (e.target.closest('#quizNextBtn')) {
      quiz.idx += 1;
      quiz.answered = false; quiz.picked = null;
      if (quiz.idx >= quiz.total) quiz.done = true;
      draw();
    }
  });
  return wrap;
}

/* ============================ ADD ============================ */
function renderAdd(ctx) {
  const { state } = ctx;
  const cur = activeLang(state);
  const info = langInfo(cur);
  const wrap = document.createElement('div');
  wrap.className = 'panel-body';
  wrap.innerHTML = `
    <section class="card add-card">
      <h3 class="card-title">${esc(info.name)} 단어 카드 추가</h3>
      <p class="small muted">교재·공식 레슨에서 만난 단어를 내 카드로. 새 항목이 1개뿐인 예문(i+1)이 좋아요. 더 빠르게 모으려면 <b>✂️ 마이닝</b> 탭을 쓰세요.</p>
      <form id="addWordForm" class="form-grid">
        <label>${esc(info.name)} 표제어 *<input name="headword" required placeholder="${cur === 'de' ? 'Museum' : cur === 'en' ? 'invoice' : cur === 'fr' ? 'le musée' : '博物馆'}"></label>
        ${cur === 'zh' ? `<label>병음 (선택)<input name="roman" placeholder="bówùguǎn"></label>` : ''}
        <div class="form-two">
          <label>관사 (독일어)<select name="article"><option value="">없음</option><option>der</option><option>die</option><option>das</option></select></label>
          <label>유형<select name="pos"><option value="noun">명사</option><option value="verb">동사</option><option value="adj">형용사</option><option value="phrase">표현</option></select></label>
        </div>
        <div class="form-two">
          <label>복수형<input name="plural" placeholder="Museen"></label>
          <label>CEFR<select name="cefr"><option>A0</option><option>A0+</option><option>A1</option><option>A2</option><option>B1</option><option>B2</option></select></label>
        </div>
        <label>한국어 뜻 *<input name="meaning_ko" required placeholder="박물관"></label>
        <label>예문 (${esc(info.name)})<input name="example_de" placeholder="${cur === 'de' ? 'Das Museum ist montags geschlossen.' : '예문'}"></label>
        <label>예문 (한국어)<input name="example_ko" placeholder="박물관은 월요일 휴관이에요."></label>
        <label>출처 URL<input name="source_url" type="url" placeholder="https://..."></label>
        <label>태그 (쉼표)<input name="tags" placeholder="전시, 워홀"></label>
        <button class="btn primary block" type="submit">단어 카드 저장</button>
      </form>
    </section>

    <section class="card add-card">
      <h3 class="card-title">${esc(info.name)} 문장 카드 추가</h3>
      <p class="small muted">문장을 통째로 저장하고 핵심 단어를 빈칸으로 만들어요. 출처 URL을 꼭 남겨 주세요.</p>
      <form id="addSentForm" class="form-grid">
        <label>문장 (${esc(info.name)}) *<textarea name="text" rows="2" required placeholder="${cur === 'de' ? 'Ich hätte gern einen Cappuccino.' : cur === 'en' ? 'I would like to book a guided tour.' : cur === 'fr' ? "Je voudrais un café, s'il vous plaît." : '请给我一杯咖啡。'}"></textarea></label>
        <label>한국어 뜻<input name="text_ko" placeholder="${cur === 'de' ? '카푸치노 한 잔 주세요.' : '뜻'}"></label>
        <div class="form-two">
          <label>핵심 단어 (빈칸)<input name="target_word" placeholder="${cur === 'de' ? 'hätte' : '단어'}"></label>
          <label>CEFR<select name="cefr"><option>A0</option><option>A0+</option><option>A1</option><option>A2</option><option>B1</option></select></label>
        </div>
        <label>메모·문법 포인트<input name="tip" placeholder="‘Ich hätte gern …’는 공손한 주문"></label>
        <label>출처 URL<input name="source_url" type="url" placeholder="https://..."></label>
        <label>태그 (쉼표)<input name="tags" placeholder="카페, 주문"></label>
        <button class="btn primary block" type="submit">문장 카드 저장</button>
      </form>
    </section>
    <p class="small muted center">외부 교재·기사 문장은 짧은 인용과 출처 링크만 보관하세요. 공식 콘텐츠 본문 복제는 하지 않아요.</p>
  `;
  wrap.querySelector('#addWordForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const headword = String(fd.get('headword') || '').trim();
    const meaning = String(fd.get('meaning_ko') || '').trim();
    if (!headword || !meaning) return;
    addUserCard({
      lang: cur, headword, article: String(fd.get('article') || ''), plural: String(fd.get('plural') || '').trim(),
      pos: String(fd.get('pos') || 'phrase'), cefr: String(fd.get('cefr') || 'A0'), meaning_ko: meaning,
      example_de: String(fd.get('example_de') || '').trim(), example_ko: String(fd.get('example_ko') || '').trim(),
      source_url: String(fd.get('source_url') || '').trim(),
      roman: String(fd.get('roman') || '').trim() || undefined,
      tags: String(fd.get('tags') || '').split(',').map((s) => s.trim()).filter(Boolean)
    });
    toast('단어 카드 추가 완료! 오늘 복습 큐에 있어요 (+6 XP)');
    tab = 'words';
    lastTabParam = 'words';
    query = headword;
    ctx.refresh();
  });
  wrap.querySelector('#addSentForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const text = String(fd.get('text') || '').trim();
    if (!text) return;
    addUserSentence({
      lang: cur, text, text_ko: String(fd.get('text_ko') || '').trim(), target_word: String(fd.get('target_word') || '').trim(),
      tip: String(fd.get('tip') || '').trim(), cefr: String(fd.get('cefr') || 'A0'),
      source_url: String(fd.get('source_url') || '').trim(),
      tags: String(fd.get('tags') || '').split(',').map((s) => s.trim()).filter(Boolean)
    });
    toast('문장 카드 저장 완료');
    tab = 'sentences';
    lastTabParam = 'sentences';
    ctx.refresh();
  });
  return wrap;
}
