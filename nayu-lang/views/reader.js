/* ============================================================
 * views/reader.js — v2.2 Beelinguapp/Readle식 병렬 읽기 리더
 * ------------------------------------------------------------
 *  - 현재 레벨(A0~A2)에 맞춘 오리지널 짧은 글 19편 (독일어 7 · 영어 4 · 프랑스어 4 · 중국어 4)
 *  - 원문 ↔ 한국어 병렬 표시 · 문장 탭 TTS 재생 · 한국어 병렬 ON/OFF
 *  - 모르는 단어 탭 → 뜻 팝업 → [내 카드에 1탭 추가] (오늘 복습 큐 + 읽기 태그 +6 XP)
 *  - [읽기 완료] +12 XP · readingDone 기록
 * ============================================================ */
import { esc, icon, speak, toast, articleClass, genderLegendHtml, stopSpeak } from '../ui.js';
import { addUserCard, commit, activeLang, getReader, recordReading } from '../store.js';
import { todayKey } from '../fsrs.js';
import { langInfo, ttsLang } from '../langs.js';
import { currentLevel, levelCloseness, normLevel } from '../curriculum.js';

const LEVELS = ['A0', 'A0+', 'A1', 'A2'];

let R = { storyId: null, levelFilter: '__auto', showKo: true, popup: null, storyFromParam: null };

export function resetReader() {
  R.storyId = null; R.popup = null;
}
export function openStory(id) { R.storyId = id; R.popup = null; }
export function leaveReader() {
  R.popup = null;
  stopSpeak();
}

function storiesOf(state, lang) {
  const reader = (state && state.reader) || getReader();
  const list = (reader && reader.stories) || [];
  return list.filter((s) => s.lang === lang);
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function tokenize(text, lang) {
  const out = [];
  if (lang === 'zh') {
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      const seg = new Intl.Segmenter('zh', { granularity: 'word' });
      for (const s of seg.segment(text)) out.push({ t: s.segment, word: !!s.isWordLike });
    } else {
      for (const ch of Array.from(String(text))) out.push({ t: ch, word: /[\u4e00-\u9fff]/.test(ch) });
    }
    return out;
  }
  const re = /([A-Za-zÀ-ÿŒœÄÖÜäöüß]+(?:['’\-][A-Za-zÀ-ÿŒœÄÖÜäöüß]+)*)|([^A-Za-zÀ-ÿŒœÄÖÜäöüß]+)/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[1]) out.push({ t: m[1], word: true });
    else if (m[2]) out.push({ t: m[2], word: false });
  }
  return out;
}

function findExactCard(state, lang, word) {
  const low = String(word).toLowerCase();
  return (state.vocab || []).find((c) => (c.lang || 'de') === lang && String(c.headword).toLowerCase() === low) || null;
}

/** 단어 뜻 조회: 이야기 gloss → 내 카드(정확 → 독일어 동사 어간) 순서 */
export function lookupWord(story, word, state) {
  const lang = story.lang;
  const low = String(word).toLowerCase();
  let meaning = '';
  const g = story.gloss || {};
  if (g[word]) meaning = g[word];
  else if (g[low]) meaning = g[low];
  else {
    const keys = Object.keys(g).sort((a, b) => b.length - a.length);
    const k = keys.find((k) => low.includes(k.toLowerCase()) || k.toLowerCase().includes(low));
    if (k) meaning = g[k];
  }
  const cards = (state.vocab || []).filter((c) => (c.lang || 'de') === lang);
  let card = cards.find((c) => String(c.headword).toLowerCase() === low) || null;
  if (!card) card = cards.find((c) => `${c.article || ''} ${c.headword}`.trim().toLowerCase() === low) || null;
  if (!card && lang === 'de' && low.length >= 4) {
    card = cards.find((c) => {
      const h = String(c.headword).toLowerCase();
      if (h.endsWith('en') && h.length >= 5) { const stem = h.slice(0, -2); return stem.length >= 3 && low.startsWith(stem); }
      if (h.endsWith('n') && h.length >= 5) { const stem = h.slice(0, -1); return stem.length >= 3 && low.startsWith(stem); }
      return false;
    }) || null;
  }
  if (!meaning && card) meaning = card.meaning_ko;
  const isArt = ['der', 'die', 'das'].includes(low) && lang === 'de';
  return {
    word, low, meaning,
    card,
    article: (card && card.article) || (isArt ? low : ''),
    roman: (card && card.roman) || '',
    ipa: (card && card.ipa) || ''
  };
}

function guessPos(word, lang) {
  if (lang === 'de' && /^[A-ZÄÖÜ]/.test(word)) return 'noun';
  if (/en$|er$|ir$/i.test(word) && lang !== 'zh') return 'verb';
  return 'phrase';
}

export function render(ctx) {
  const { state } = ctx;
  const lang = activeLang(state);
  const stories = storiesOf(state, lang);
  const root = document.createElement('div');
  root.className = 'panel-body view-reader';

  if (R.storyId) {
    const story = stories.find((s) => s.id === R.storyId);
    if (story) { drawStory(ctx, root, story); return root; }
    R.storyId = null;
  }
  drawList(ctx, root, lang, stories);
  return root;
}

function drawList(ctx, root, lang, stories) {
  const { state } = ctx;
  const info = langInfo(lang);
  const level = currentLevel(state, lang);
  const filter = R.levelFilter;
  const readDone = state.readingDone || {};

  let list = stories.slice();
  if (filter === '__auto') {
    list.sort((a, b) => levelCloseness(a.cefr, level) - levelCloseness(b.cefr, level) || a.minutes - b.minutes);
  } else {
    list = list.filter((s) => normLevel(s.cefr) === filter);
    list.sort((a, b) => levelCloseness(a.cefr, level) - levelCloseness(b.cefr, level));
  }

  root.innerHTML = `
    <div class="list-meta">📖 병렬 읽기 리더 — <b>${esc(info.name)}</b> ${stories.length}편 · 현재 단계 <b>${esc(level)}</b>에 맞는 글부터 보여요. 문장을 누르면 발음이 나오고, 단어를 누르면 뜻과 <b>내 카드 1탭 추가</b>.</div>
    <div class="filter-row">
      <span class="filter-label">레벨</span>
      <button class="chip tiny ${filter === '__auto' ? 'on' : ''}" data-rd-level="__auto">내 레벨 (${esc(level)}) 우선</button>
      ${LEVELS.map((lv) => `<button class="chip tiny ${filter === lv ? 'on' : ''}" data-rd-level="${lv}">${lv}</button>`).join('')}
    </div>
    ${lang === 'de' ? `<div class="gender-legend-row">${genderLegendHtml()}<span class="small muted">관사 색은 리더·보관함·복습·퀴즈에서 동일해요</span></div>` : ''}
    <div class="rd-story-list" id="rdStoryList">
      ${list.length ? list.map((s) => {
        const doneDay = readDone[s.id];
        return `<button class="rd-story-card" data-rd-story="${esc(s.id)}">
          <span class="rd-story-top">
            <span class="mini-chip">${esc(info.short)} · ${esc(s.cefr)}</span>
            <span class="mini-chip">${esc(s.topic)}</span>
            <span class="mini-chip">${s.sentences.length}문장 · ${s.minutes}분</span>
            ${doneDay ? `<span class="mini-chip new">✓ 읽음 ${esc(String(doneDay).slice(5))}</span>` : ''}
          </span>
          <span class="rd-story-title">${esc(s.title)}</span>
          <span class="rd-story-ko">${esc(s.title_ko)}</span>
        </button>`;
      }).join('') : '<div class="empty-card">이 레벨의 이야기가 아직 없어요. 다른 레벨을 눌러 보세요.</div>'}
    </div>
    <p class="small muted center">원문은 모두 이 앱을 위해 새로 쓴 짧은 글(저작권 걱정 없음) · 워홀·미술사·외주 목표 반영.</p>`;

  root.addEventListener('click', (e) => {
    const lv = e.target.closest('[data-rd-level]');
    if (lv) { R.levelFilter = lv.getAttribute('data-rd-level'); ctx.refresh(); return; }
    const st = e.target.closest('[data-rd-story]');
    if (st) { R.storyId = st.getAttribute('data-rd-story'); R.popup = null; ctx.refresh(); return; }
  });
}

function drawStory(ctx, root, story) {
  const { state } = ctx;
  const info = langInfo(story.lang);
  const tts = ttsLang(story.lang);
  const rate = state.profile.settings.voiceRate || 0.9;
  const savedSet = new Set((state.vocab || []).filter((c) => (c.lang || 'de') === story.lang).map((c) => String(c.headword).toLowerCase()));
  const doneDay = (state.readingDone || {})[story.id];
  const doneToday = doneDay === todayKey();

  const pop = R.popup ? (() => {
    const sentIdx = Math.max(0, Math.min(story.sentences.length - 1, R.popup.sentIdx || 0));
    const sent = story.sentences[sentIdx];
    const look = lookupWord(story, R.popup.word, state);
    const saved = !!look.card || !!findExactCard(state, story.lang, R.popup.word);
    const meaning = R.popup.customMeaning || look.meaning;
    return { sentIdx, sent, look, saved, meaning };
  })() : null;

  root.innerHTML = `
    <div class="rd-detail-top">
      <button class="icon-btn" id="rdBack" aria-label="이야기 목록">${icon('back')}</button>
      <div class="rd-detail-mid">
        <span class="eyebrow">${esc(info.name)} · ${esc(story.cefr)} · ${esc(story.topic)}</span>
        <span class="small muted">${story.sentences.length}문장 · 약 ${story.minutes}분</span>
      </div>
      ${doneDay ? `<span class="mini-chip new">✓ 읽음 ${esc(String(doneDay).slice(5))}</span>` : ''}
    </div>

    <section class="card rd-article" id="rdArticle" data-story-id="${esc(story.id)}" data-story-lang="${esc(story.lang)}" data-story-cefr="${esc(story.cefr)}">
      <h2 class="rd-title">${esc(story.title)}</h2>
      <div class="rd-title-ko">${esc(story.title_ko)}</div>
      <div class="rd-tools">
        <button class="chip tiny ${R.showKo ? 'on' : ''}" id="rdToggleKo">한국어 병렬 ${R.showKo ? 'ON' : 'OFF'}</button>
        <button class="btn xs soft" id="rdSpeakAll">${icon('speaker')} 전체 듣기</button>
        <button class="btn xs ${doneToday ? 'ghost' : 'primary'}" id="rdDone">${doneToday ? '오늘 읽음 ✓' : '읽기 완료 +12 XP'}</button>
      </div>
      ${story.lang === 'de' ? `<div class="gender-legend-row">${genderLegendHtml()}</div>` : ''}

      <div class="rd-sent-list">
        ${story.sentences.map((s, i) => {
          const toks = tokenize(s.text, story.lang);
          return `<div class="rd-sent" data-rd-sent="${i}">
            <span class="rd-sent-no">${i + 1}</span>
            <div class="rd-sent-body">
              <div class="rd-text">${toks.map((tk) => {
                if (!tk.word) return `<span class="rd-punc">${esc(tk.t)}</span>`;
                const low = tk.t.toLowerCase();
                const isArt = story.lang === 'de' && ['der', 'die', 'das'].includes(low);
                const saved = savedSet.has(low);
                return `<button class="rd-word ${isArt ? low + ' art-word' : ''} ${saved ? 'saved' : ''}" data-rd-word="${esc(tk.t)}" data-rd-sent-idx="${i}" title="${saved ? '내 카드에 있는 단어' : '뜻 보기 · 1탭 추가'}">${esc(tk.t)}</button>`;
              }).join('')}
              <button class="icon-btn tiny rd-sent-audio" data-rd-speak="${i}" aria-label="문장 듣기">${icon('speaker')}</button></div>
              ${s.roman ? `<div class="rd-roman">${esc(s.roman)}</div>` : ''}
              ${R.showKo ? `<div class="rd-ko">${esc(s.ko)}</div>` : ''}
            </div>
          </div>`;
        }).join('')}
      </div>
      <p class="small muted tip-note">문장을 누르면 TTS · 단어를 누르면 뜻 팝업과 [내 카드에 1탭 추가]. 모르는 단어만 골라 담아 보세요.</p>
    </section>

    ${pop ? `
    <div class="rd-popup-backdrop" id="rdPopupBackdrop">
      <div class="rd-popup" id="rdPopup" role="dialog" aria-label="단어 뜻">
        <div class="rd-popup-head">
          <div class="rd-popup-word ${articleClass(pop.look.article)}">
            ${pop.look.article ? `<span class="article-badge ${articleClass(pop.look.article)}">${esc(pop.look.article)}</span>` : ''}${esc(pop.look.word)}
          </div>
          <button class="icon-btn" id="rdPopupClose" aria-label="닫기">✕</button>
        </div>
        ${pop.look.roman || pop.look.ipa ? `<div class="rd-popup-roman">${esc(pop.look.roman)} ${pop.look.ipa ? `<i class="word-ipa">${esc(pop.look.ipa)}</i>` : ''}</div>` : ''}
        ${pop.meaning
          ? `<div class="rd-popup-meaning" id="rdPopupMeaning">${esc(pop.meaning)}</div>`
          : `<div class="rd-popup-meaning"><input id="rdCustomMeaning" class="inline-input rd-custom-meaning" placeholder="뜻을 직접 입력 (예: 전시실)" autocomplete="off"></div>`}
        <div class="rd-popup-ex">
          <div class="ex-de">${esc(pop.sent.text)}</div>
          <div class="ex-ko">${esc(pop.sent.ko || '')}</div>
        </div>
        ${pop.saved
          ? `<button class="btn soft block" id="rdAddWord" data-saved="1">✓ 내 카드에 있음 · 오늘 복습 큐에 넣기</button>`
          : `<button class="btn primary block" id="rdAddWord">＋ 내 카드에 1탭 추가 <small>(+6 XP · 오늘 복습 큐)</small></button>`}
        <p class="small muted">추가된 단어는 ‘읽기’ 태그와 예문이 함께 보관함·마이닝 큐로 들어가요.</p>
      </div>
    </div>` : ''}`;

  /* ---------- 팝업 열기: 단어 탭 ---------- */
  root.addEventListener('click', (e) => {
    const wordBtn = e.target.closest('[data-rd-word]');
    if (wordBtn) {
      e.stopPropagation();
      const idx = Number(wordBtn.getAttribute('data-rd-sent-idx')) || 0;
      R.popup = { word: wordBtn.getAttribute('data-rd-word'), sentIdx: idx, customMeaning: '' };
      ctx.refresh();
      return;
    }
    const back = e.target.closest('#rdBack');
    if (back) { R.storyId = null; R.popup = null; stopSpeak(); ctx.refresh(); return; }
    if (e.target.closest('#rdToggleKo')) { R.showKo = !R.showKo; ctx.refresh(); return; }
    if (e.target.closest('#rdSpeakAll')) { speakAll(ctx, story, tts, rate); return; }
    if (e.target.closest('#rdDone')) {
      const got = recordReading({ storyId: story.id, lang: story.lang, minutes: story.minutes || 2 });
      toast(got ? `📖 ${story.title_ko || story.title} 읽기 완료! +${got} XP` : '오늘은 이미 읽음 처리한 글 — 내일 또 읽으면 다시 +12 XP');
      ctx.refresh();
      return;
    }
    const sp = e.target.closest('[data-rd-speak]');
    if (sp) { e.stopPropagation(); const i = Number(sp.getAttribute('data-rd-speak')); const s = story.sentences[i]; if (s) speak(s.text, tts, { rate }); return; }
    const sent = e.target.closest('[data-rd-sent]');
    if (sent && !e.target.closest('button')) {
      const i = Number(sent.getAttribute('data-rd-sent'));
      const s = story.sentences[i];
      if (s) speak(s.text, tts, { rate });
      return;
    }
    if (e.target.closest('#rdPopupClose') || e.target.id === 'rdPopupBackdrop') { R.popup = null; ctx.refresh(); return; }
    if (e.target.closest('#rdAddWord')) { addWord(ctx, story); return; }
  });

  root.addEventListener('input', (e) => {
    if (e.target.id === 'rdCustomMeaning' && R.popup) R.popup.customMeaning = e.target.value;
  });
}

function speakAll(ctx, story, tts, rate) {
  (async () => {
    for (const s of story.sentences) {
      await new Promise((resolve) => {
        const ok = speak(s.text, tts, { rate, onend: resolve, onerror: resolve });
        if (!ok) resolve();
        setTimeout(resolve, Math.max(1800, s.text.length * 110 / rate));
      });
    }
  })();
}

function addWord(ctx, story) {
  if (!R.popup) return;
  const state = ctx.state;
  const look = lookupWord(story, R.popup.word, state);
  const sent = story.sentences[Math.max(0, Math.min(story.sentences.length - 1, R.popup.sentIdx || 0))];
  const meaning = (R.popup.customMeaning || look.meaning || '').trim();
  const existing = look.card || findExactCard(state, story.lang, R.popup.word);
  if (existing) {
    commit((st) => {
      const c = st.vocab.find((x) => x.id === existing.id);
      if (c) { c.fsrs.due = todayKey(); if (c.fsrs.state !== 'new') c.fsrs.state = 'relearning'; }
    });
    toast(`‘${existing.headword}’ 카드를 오늘 복습 큐에 넣었어요`);
    ctx.refresh();
    return;
  }
  if (!meaning) {
    toast('뜻을 먼저 입력해 주세요', { warn: true });
    const inp = document.getElementById('rdCustomMeaning');
    if (inp) inp.focus();
    return;
  }
  const created = addUserCard({
    lang: story.lang, headword: look.word, article: look.article || '', pos: guessPos(look.word, story.lang),
    cefr: story.cefr, meaning_ko: meaning, example_de: sent.text, example_ko: sent.ko || '',
    tags: ['읽기', story.topic], roman: look.roman || undefined, queueToday: true
  });
  if (created) {
    R.popup.customMeaning = meaning;
    toast(`📖 ‘${created.headword}’ 카드 1탭 추가! 오늘 복습 큐에 있어요 (+6 XP)`);
    ctx.refresh();
  }
}
