/* ============================================================
 * views/mining.js — ✂️ 문장 마이닝 (텍스트 붙여넣기 → 문장 분리 · 언어 감지
 *   → 단어/숙어 후보 추출 → 뜻/CEFR/태그 입력 → 일괄 카드 등록)
 * ============================================================ */
import { esc, icon, toast, speak } from '../ui.js';
import { addUserCards, addUserSentence } from '../store.js';
import { LANGS, ttsLang, activeLang } from '../langs.js';

const SAMPLE = 'Das Museum zeigt eine neue Ausstellung über den Barock. Der Kurator führt jeden Freitag durch die Sammlung. Die Besucherzahlen sind dieses Jahr gestiegen.';

const STOP = {
  de: new Set(('der die das den dem des ein eine einen einem einer eines und oder aber wenn weil dass ich du er sie es wir ihr man mich dich ihn uns euch mir dir ihm ihnen mein meine meinen meinem meiner dein deine sein seine seinen seinem seiner unser unsere nicht kein keine keinen keinem keiner ist bin bist sind seid war waren habe hast hat haben habt hatte wird werden wirst wurde kann kannst können muss musst müssen will willst wollen darf dürfen soll sollen mag mögen mit nach aus bei von zu zum zur für gegen ohne um über unter vor hinter neben zwischen auf in an am im ins vom beim durch seit bis als wie wo wann warum wer was welche welcher welches diese dieser dieses diesem diesen dort hier jetzt noch schon auch nur sehr mehr viel viele alle alles etwas nichts jeder jede jedes gerne gern').split(' ')),
  en: new Set(('the a an and or but if because that this these those i you he she it we they me him her us them my your his its our their is am are was were be been have has had do does did will would can could should may might not no yes with from to of in on at for by about into over after before between under again very just also only more most some any all each every there here when where what which who whom how why than then so as up out off').split(' ')),
  fr: new Set(('le la les un une des du de et ou mais si parce que je tu il elle on nous vous ils elles me te se lui leur moi toi mon ma mes ton ta tes son sa ses notre nos votre vos est sont suis es ai as avons avez ont était étaient serai serait été avoir fait faire avec sans dans sur sous pour par vers chez entre depuis pendant après avant très plus moins bien aussi encore ne pas non oui ce cet cette ces cela qui quoi dont où quand comment pourquoi car donc').split(' ')),
  zh: new Set(('的了是在我有和就不人都一个上也很到说要去你会着没看好自己这那哪个什么吗呢吧啊呀哦嗯把被还又再才只向从跟给让对为以于之其而且但如果因为所以可以一下一些这些那些我们你们他们她们它们他她它我你您好请问').split(''))
};
const LOCALE = { de: 'de', en: 'en', fr: 'fr', zh: 'zh' };

let M = {
  text: '', lang: '', detected: '', sentences: [], tokens: [],
  analyzed: false, cefr: 'A1', tags: [], queueToday: true, saveSentences: false,
  sourceUrl: ''
};

function splitSentences(text) {
  return String(text || '').replace(/\r/g, '').trim()
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?。！？])\s*/))
    .map((s) => s.trim())
    .filter(Boolean);
}

function detectLang(text) {
  const t = String(text || '');
  const han = (t.match(/[\u4e00-\u9fff]/g) || []).length;
  const kana = (t.match(/[\u3040-\u30ff]/g) || []).length;
  const latin = (t.match(/[A-Za-zÀ-ÿ]/g) || []).length;
  const hangul = (t.match(/[\uac00-\ud7af]/g) || []).length;
  if (han >= 2 && kana === 0 && han > latin * 0.6) return 'zh';
  if (hangul > latin * 2) return 'ko';
  const words = (t.toLowerCase().match(/[a-zà-ÿœ']+/g) || []);
  const score = { de: 0, en: 0, fr: 0 };
  for (const w of words) {
    if (STOP.de.has(w)) score.de += 1;
    if (STOP.en.has(w)) score.en += 1;
    if (STOP.fr.has(w)) score.fr += 1;
  }
  // diacritic hints
  if (/[äöüß]/i.test(t)) score.de += 3;
  if (/[éèêàçùôîœ]/i.test(t) && !/[äöüß]/i.test(t)) score.fr += 3;
  const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] > 0) return best[0];
  return 'en';
}

function tokenize(sentence, lang) {
  const out = [];
  const stop = STOP[lang] || STOP.en;
  const push = (raw) => {
    const w = String(raw || '').trim();
    if (!w) return;
    if (/^[\d\s.,!?;:'"()\-–—…]+$/.test(w)) return;
    const key = w.toLowerCase();
    if (stop.has(key)) return;
    if (lang !== 'zh' && w.length < 2) return;
    if (lang === 'zh' && w.length === 1 && stop.has(w)) return;
    out.push(w);
  };
  const hasSeg = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function';
  if (hasSeg) {
    const seg = new Intl.Segmenter(LOCALE[lang] || 'en', { granularity: 'word' });
    for (const s of seg.segment(sentence)) {
      if (s.isWordLike) push(s.segment);
    }
  } else if (lang === 'zh') {
    const runs = sentence.match(/[\u4e00-\u9fff]{1,8}/g) || [];
    for (const run of runs) {
      if (run.length <= 2) push(run);
      else for (let i = 0; i < run.length - 1; i++) push(run.slice(i, i + 2));
    }
  } else {
    const words = sentence.match(/[A-Za-zÀ-ÿŒœ]+(?:['’-][A-Za-zÀ-ÿŒœ]+)*/g) || [];
    words.forEach(push);
  }
  return out;
}

function analyze(state) {
  const text = M.text.trim();
  if (!text) { toast('먼저 외국어 문장을 붙여넣어 주세요.', { warn: true }); return; }
  const detected = detectLang(text);
  M.detected = detected;
  M.lang = (detected === 'ko') ? activeLang(state) : detected;
  if (!LANGS.some((l) => l.code === M.lang)) M.lang = 'de';
  buildTokens(state);
  M.analyzed = true;
}

function buildTokens(state) {
  const sentences = splitSentences(M.text);
  M.sentences = sentences;
  const have = new Set(
    (state.vocab || []).filter((c) => (c.lang || 'de') === M.lang)
      .map((c) => String(c.headword || '').toLowerCase())
  );
  const map = new Map();
  sentences.forEach((sen, si) => {
    tokenize(sen, M.lang).forEach((w) => {
      const key = w.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key, text: w, count: 0, sentenceIdx: si, sentence: sen,
          dup: have.has(key), checked: !have.has(key), meaning: '', cefr: M.cefr
        });
      }
      map.get(key).count += 1;
    });
  });
  M.tokens = [...map.values()].slice(0, 28);
  if (M.tokens.length && !M.tokens.some((t) => t.checked)) {
    // 전부 중복이면 그대로 두고 안내 (등록 불가)
  }
}

function tagChips() {
  const ALL = ['워홀', '유학', '외주', '미술사', '일상'];
  return ALL.map((t) => `<button type="button" class="chip tiny ${M.tags.includes(t) ? 'on' : ''}" data-mine-tag="${t}">${t}</button>`).join('');
}

function resultHtml() {
  if (!M.analyzed) return '';
  const valid = M.tokens.filter((t) => t.checked && !t.dup && t.meaning.trim()).length;
  const checked = M.tokens.filter((t) => t.checked && !t.dup).length;
  return `
    <div class="mine-summary">
      <div class="mine-detect">
        <span class="mini-chip domain">감지: ${esc((LANGS.find((l) => l.code === (M.detected === 'ko' ? M.lang : M.detected)) || { name: M.lang }).name)}${M.detected === 'ko' ? ' (한글 감지 → 학습 언어로 분석)' : ''}</span>
        <span class="mini-chip">문장 ${M.sentences.length}개</span>
        <span class="mini-chip">후보 ${M.tokens.length}개</span>
        <label class="mine-lang-sel">분석 언어
          <select id="mineLang">${LANGS.map((l) => `<option value="${l.code}" ${l.code === M.lang ? 'selected' : ''}>${l.short} · ${l.name}</option>`).join('')}</select>
        </label>
      </div>
      <div class="mine-sentences">
        ${M.sentences.map((s, i) => `
          <label class="mine-sentence">
            <input type="checkbox" data-mine-sen="${i}" ${M.saveSentences ? 'checked' : ''}>
            <span class="ms-text">${esc(s)}</span>
            <button type="button" class="icon-btn tiny" data-mine-speak="${esc(s)}" aria-label="듣기">${icon('speaker')}</button>
          </label>`).join('')}
      </div>
    </div>

    <div class="mine-bulk">
      <label>CEFR
        <select id="mineCefr">${['A0', 'A0+', 'A1', 'A2', 'B1', 'B2'].map((c) => `<option ${c === M.cefr ? 'selected' : ''}>${c}</option>`).join('')}</select>
      </label>
      <div class="mine-tags"><span class="filter-label">태그</span>${tagChips()}</div>
      <label class="check-chip"><input type="checkbox" id="mineQueue" ${M.queueToday ? 'checked' : ''}> 오늘 복습 큐에 바로 넣기</label>
      <label class="check-chip"><input type="checkbox" id="mineSent" ${M.saveSentences ? 'checked' : ''}> 문장도 문장 카드로 저장</label>
    </div>

    <div class="list-meta" id="mineCount">후보 ${M.tokens.length}개 중 <b>${valid}</b>장 등록 가능 (체크 ${checked}개 · 뜻 입력 ${valid}개)</div>

    <div class="mine-token-list">
      ${M.tokens.map((t, i) => `
        <div class="mine-token-row ${t.dup ? 'dup' : ''}" data-token-row="${i}">
          <input type="checkbox" data-mine-check="${i}" ${t.checked ? 'checked' : ''} ${t.dup ? 'disabled' : ''} aria-label="${esc(t.text)} 선택">
          <div class="mine-token-main">
            <div class="mine-token-head">
              <button type="button" class="mine-word" data-mine-speak="${esc(t.text)}">${esc(t.text)} ${icon('speaker')}</button>
              <span class="mini-chip">${esc(t.sentenceIdx + 1)}번 문장${t.count > 1 ? ' · ' + t.count + '회' : ''}</span>
              ${t.dup ? '<span class="mine-row-dup">이미 있음</span>' : ''}
            </div>
            <input type="text" class="mine-meaning" data-mine-meaning="${i}" value="${esc(t.meaning)}" placeholder="한국어 뜻 (예: 큐레이터)" ${t.dup ? 'disabled' : ''}>
            <label class="mine-ex-label">예문<input type="text" class="mine-ex-input" data-mine-ex="${i}" value="${esc(t.sentence)}" ${t.dup ? 'disabled' : ''}></label>
          </div>
        </div>`).join('')}
    </div>

    <div class="btn-row mine-actions">
      <button type="button" class="btn primary block" id="mineSaveBtn">선택한 ${valid}개 카드 일괄 등록 (+${valid * 6} XP)</button>
    </div>
    <p class="small muted center">중복 카드는 자동 제외돼요. 저작권 있는 문장은 짧은 인용과 출처만 보관하세요.</p>`;
}

export function renderMining(ctx, opts = {}) {
  const { state } = ctx;
  const wrap = document.createElement('div');
  wrap.className = 'panel-body view-mining';

  const draw = () => {
    const scrollY = window.scrollY;
    wrap.innerHTML = `
      <section class="card mine-input-card">
        <h3 class="card-title">✂️ 문장 마이닝 <span class="mini-chip">붙여넣기 → 자동 카드화</span></h3>
        <p class="small muted">외국어 문장을 붙여넣으면 문장을 나누고, 언어를 감지해 <b>단어·숙어 후보</b>를 뽑아 드려요. 뜻을 입력하면 한 번에 카드로 등록됩니다.</p>
        <textarea id="mineText" class="mine-textarea" rows="4" placeholder="예) Das Museum zeigt eine neue Ausstellung über den Barock. Der Kurator führt jeden Freitag durch die Sammlung.">${esc(M.text)}</textarea>
        <div class="btn-row">
          <button type="button" class="btn primary" id="mineAnalyze">문장 분리 · 분석</button>
          <button type="button" class="btn ghost" id="mineSample">예시 채우기</button>
          <button type="button" class="btn ghost" id="mineClear">지우기</button>
        </div>
        <input id="mineSource" class="mine-src" type="url" placeholder="출처 URL (선택)" value="${esc(M.sourceUrl)}">
      </section>
      <div id="mineResult">${resultHtml()}</div>`;
    window.scrollTo(0, scrollY);
  };

  const redraw = () => { const el = wrap.querySelector('#mineResult'); if (el) el.innerHTML = resultHtml(); };

  draw();

  wrap.addEventListener('click', (e) => {
    if (e.target.closest('#mineSample')) {
      M.text = SAMPLE; M.analyzed = false;
      wrap.querySelector('#mineText').value = SAMPLE;
      return;
    }
    if (e.target.closest('#mineClear')) {
      M = { ...M, text: '', sentences: [], tokens: [], analyzed: false };
      draw();
      return;
    }
    if (e.target.closest('#mineAnalyze')) {
      M.text = wrap.querySelector('#mineText').value;
      M.sourceUrl = wrap.querySelector('#mineSource').value.trim();
      analyze(state);
      redraw();
      toast('분석 완료 — 후보 ' + M.tokens.length + '개');
      return;
    }
    const sp = e.target.closest('[data-mine-speak]');
    if (sp) { speak(sp.getAttribute('data-mine-speak'), ttsLang(M.lang || activeLang(state)), { rate: 0.9 }); return; }
    const tg = e.target.closest('[data-mine-tag]');
    if (tg) {
      const t = tg.getAttribute('data-mine-tag');
      if (M.tags.includes(t)) M.tags = M.tags.filter((x) => x !== t); else M.tags.push(t);
      tg.classList.toggle('on');
      return;
    }
    if (e.target.closest('#mineSaveBtn')) {
      M.text = wrap.querySelector('#mineText').value;
      M.sourceUrl = wrap.querySelector('#mineSource').value.trim();
      const picked = M.tokens.filter((t) => t.checked && !t.dup && t.meaning.trim());
      if (!picked.length) { toast('뜻을 입력한 카드가 없어요. (중복 카드는 자동 제외)', { warn: true }); return; }
      const cards = picked.map((t) => ({
        lang: M.lang, headword: t.text, pos: guessPos(t.text, M.lang),
        cefr: t.cefr || M.cefr, meaning_ko: t.meaning.trim(),
        example_de: t.sentence, example_ko: '', source_url: M.sourceUrl,
        tags: M.tags.length ? M.tags.slice() : ['마이닝']
      }));
      const created = addUserCards(cards, { queueToday: M.queueToday });
      let sc = 0;
      if (M.saveSentences) {
        M.sentences.forEach((s) => {
          addUserSentence({ lang: M.lang, text: s, text_ko: '', cefr: M.cefr, tags: M.tags.length ? M.tags : ['마이닝'], source_url: M.sourceUrl });
          sc += 1;
        });
      }
      toast(`✂️ 카드 ${created.length}장 등록${sc ? ' + 문장 ' + sc + '장' : ''} · +${created.length * 6} XP`, { ms: 3000 });
      // 상태 초기화 후 검색 결과로 이동
      M = { ...M, text: '', sentences: [], tokens: [], analyzed: false };
      if (created.length && typeof opts.onRegistered === 'function') opts.onRegistered(created[0]);
    }
  });

  wrap.addEventListener('input', (e) => {
    const ta = e.target.closest('#mineText');
    if (ta) { M.text = ta.value; return; }
    const src = e.target.closest('#mineSource');
    if (src) { M.sourceUrl = src.value; return; }
    const mean = e.target.closest('[data-mine-meaning]');
    if (mean) {
      const i = Number(mean.getAttribute('data-mine-meaning'));
      if (M.tokens[i]) M.tokens[i].meaning = mean.value;
      const valid = M.tokens.filter((t) => t.checked && !t.dup && t.meaning.trim()).length;
      const cnt = wrap.querySelector('#mineCount');
      if (cnt) cnt.innerHTML = `후보 ${M.tokens.length}개 중 <b>${valid}</b>장 등록 가능 (체크 ${M.tokens.filter((t) => t.checked && !t.dup).length}개 · 뜻 입력 ${valid}개)`;
      const btn = wrap.querySelector('#mineSaveBtn');
      if (btn) btn.textContent = `선택한 ${valid}개 카드 일괄 등록 (+${valid * 6} XP)`;
      return;
    }
    const ex = e.target.closest('[data-mine-ex]');
    if (ex) {
      const i = Number(ex.getAttribute('data-mine-ex'));
      if (M.tokens[i]) M.tokens[i].sentence = ex.value;
    }
  });

  wrap.addEventListener('change', (e) => {
    const chk = e.target.closest('[data-mine-check]');
    if (chk) {
      const i = Number(chk.getAttribute('data-mine-check'));
      if (M.tokens[i]) M.tokens[i].checked = chk.checked;
      redraw();
      return;
    }
    const sen = e.target.closest('[data-mine-sen]');
    if (sen) { M.saveSentences = sen.checked; redraw(); return; }
    const langSel = e.target.closest('#mineLang');
    if (langSel) {
      M.lang = langSel.value; M.detected = langSel.value;
      buildTokens(state); redraw(); return;
    }
    const cefr = e.target.closest('#mineCefr');
    if (cefr) { M.cefr = cefr.value; return; }
    if (e.target.closest('#mineQueue')) { M.queueToday = e.target.checked; return; }
    if (e.target.closest('#mineSent')) { M.saveSentences = e.target.checked; redraw(); }
  });

  return wrap;
}

function guessPos(word, lang) {
  if (/\s/.test(word)) return 'phrase';
  if (lang === 'de' && /^[A-ZÄÖÜ]/.test(word)) return 'noun';
  return 'phrase';
}
