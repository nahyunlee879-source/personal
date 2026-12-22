/* ============================================================
 * views/grammar.js — 독일어 문법 · 격변화 랩 (치트시트 + 인터랙티브 드릴 3종)
 *  - ① 1~4격 빈칸 채우기  ② 동사 변형 고르기  ③ 어순 조립
 *  - 오답은 연결된 단어 카드를 오늘 복습 큐로 즉시 환류(recordGrammarAnswer)
 * ============================================================ */
import { esc, icon, toast, articleClass } from '../ui.js';
import { recordGrammarAnswer } from '../store.js';
import { activeLang, langInfo } from '../langs.js';

const DRILL_TYPES = [
  ['a0', '⓪ A0 첫걸음', '발음·인칭·sein 기초'],
  ['case', '① 1~4격 빈칸 채우기', '관사·대명사 격변화'],
  ['verb', '② 동사 변형 고르기', '현재형 인칭変化'],
  ['order', '③ 어순 조립', 'V2 · 부문장 후치 · 분리동사']
];
const DRILL_TAB = { a0: '⓪ A0 첫걸음', case: '① 격변화 빈칸', verb: '② 동사 변형', order: '③ 어순 조립' };
const DRILL_LABEL = { a0: 'A0 첫걸음', case: '1~4격 빈칸', verb: '동사 변형', order: '어순 조립' };
const SESSION_LEN = 5;

let view = 'sheet';      // sheet | drill
let drillType = 'a0';
let S = null;            // { type, items, idx, answered, picked, right, wrong, done, built }
let lastA0Param = null;

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startSession(seed, type) {
  const pool = seed.grammar.drills[type] || [];
  const items = shuffle(pool).slice(0, SESSION_LEN).map((it) => ({ ...it, tokens: it.tokens ? it.tokens.slice() : null }));
  return { type, items, idx: 0, answered: false, picked: null, right: 0, wrong: [], done: false, built: [], bank: items[0] && items[0].tokens ? shuffle(items[0].tokens.map((t, i) => ({ t, i }))) : [] };
}

function artBadge(article) {
  return `<span class="article-badge ${articleClass(article)}">${esc(article)}</span>`;
}

function caseTable(rows, columns) {
  return `
    <div class="table-scroll">
      <table class="grammar-table case-table">
        <thead><tr><th>격</th>${columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows.map((r) => `<tr>
            <th class="row-head"><b>${esc(r.case)}</b>${r.ko ? `<small>${esc(r.ko)}</small>` : ''}</th>
            ${r.vals.map((v) => {
              const art = v.split(' ')[0];
              const cls = articleClass(art);
              return `<td class="${cls}">${esc(v)}</td>`;
            }).join('')}
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function pronounTable(pr) {
  return `
    <div class="table-scroll">
      <table class="grammar-table case-table pronoun-table">
        <thead><tr><th>격</th>${pr.persons.map((p) => `<th>${esc(p)}</th>`).join('')}</tr></thead>
        <tbody>
          ${pr.rows.map((r) => `<tr>
            <th class="row-head"><b>${esc(r.case)}</b></th>
            ${r.vals.map((v) => `<td>${esc(v)}</td>`).join('')}
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function renderA0Sheet(a0) {
  if (!a0) return '';
  return `
    <section class="card gs-card a0-sheet-card" id="a0Sheet">
      <h2 class="card-title">${esc(a0.title)} <span class="mini-chip domain">A0 첫걸음</span></h2>
      <p class="small muted">${esc(a0.intro)}</p>

      <div class="sub-block">
        <div class="sub-title">1) 발음 규칙 — 글자 읽기</div>
        <div class="table-scroll">
          <table class="grammar-table a0-pron-table">
            <thead><tr><th>글자</th><th>IPA</th><th>읽기</th><th>예시</th></tr></thead>
            <tbody>
              ${a0.pronunciation.map((p) => `<tr>
                <th class="row-head"><b>${esc(p.symbol)}</b></th>
                <td class="ipa-col">${esc(p.ipa)}</td>
                <td>${esc(p.read)}</td>
                <td class="ex-col">${esc(p.examples)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="sub-block">
        <div class="sub-title">2) 인칭대명사 — ich / du / Sie</div>
        <div class="a0-pron-list">
          ${a0.pronouns.map((p) => `<div class="a0-pron-row">
            <span class="a0-pron-form">${esc(p.form)}</span>
            <span class="a0-pron-ko">${esc(p.ko)}</span>
            <span class="a0-pron-verb">+ ${esc(p.verb)}</span>
            <span class="a0-pron-ex">${esc(p.example)}</span>
          </div>`).join('')}
        </div>
      </div>

      <div class="sub-block">
        <div class="sub-title">3) ${esc(a0.sein.title)}</div>
        <div class="table-scroll">
          <table class="grammar-table a0-sein-table">
            <thead><tr><th>인칭</th><th>sein</th><th>예문</th></tr></thead>
            <tbody>
              ${a0.sein.rows.map((r) => `<tr><th class="row-head"><b>${esc(r[0])}</b></th><td><b>${esc(r[1])}</b></td><td>${esc(r[2])}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
        <p class="small muted tip-note">💡 ${esc(a0.sein.tip)}</p>
      </div>

      <ul class="a0-tips">${(a0.tips || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <div class="btn-row">
        <button class="btn primary" data-drill-start="a0">⓪ A0 첫걸음 드릴 14문제 시작 →</button>
      </div>
    </section>`;
}

function renderSheet(seed) {
  const g = seed.grammar;
  return `
    ${renderA0Sheet(g.a0)}

    <section class="card gs-card">
      <h2 class="card-title">der / die / das — 성(性) 규칙 <span class="mini-chip">어미로 잡기</span></h2>
      <div class="rule-list">
        ${g.articles.rules.map((r) => `
          <div class="rule-item">
            <div class="rule-head">${artBadge(r.article)} <b>${esc(r.suffix)}</b></div>
            <div class="rule-ex">${r.examples.map((e) => {
              const parts = e.split(' ');
              return `<span class="ex-chip ${articleClass(parts[0])}"><b>${esc(parts[0])}</b> ${esc(parts.slice(1).join(' '))}</span>`;
            }).join('')}</div>
          </div>`).join('')}
      </div>
      <div class="sub-block">
        <div class="sub-title">복수형 어미</div>
        <div class="rule-list">
          ${g.articles.plural.map((p) => `<div class="rule-item slim"><b>${esc(p.ending)}</b> <span class="small muted">${esc(p.example)}</span></div>`).join('')}
        </div>
        <p class="small muted tip-note">💡 ${esc(g.articles.tip)}</p>
      </div>
    </section>

    <section class="card gs-card">
      <h2 class="card-title">1~4격 정관사 <span class="mini-chip">der/die/das 표</span></h2>
      <p class="small muted">1격 주어 → 2격 목적어 → 3격 간접 목적어 → 4격 소유.</p>
      ${caseTable(g.cases.definite, g.cases.columns)}
      <div class="sub-block">
        <div class="sub-title">부정관사 (ein-)</div>
        ${caseTable(g.cases.indefinite, g.cases.columns)}
      </div>
      <div class="sub-block">
        <div class="sub-title">부정관사 kein-</div>
        ${caseTable(g.cases.negative, g.cases.columns)}
      </div>
    </section>

    <section class="card gs-card">
      <h2 class="card-title">인칭대명사 1~4격</h2>
      ${pronounTable(g.cases.pronouns)}
    </section>

    <section class="card gs-card">
      <h2 class="card-title">전치사와 격 <span class="mini-chip">시험 단골</span></h2>
      <div class="rule-list">
        ${g.cases.prepositions.map((p) => `<div class="rule-item"><b>${esc(p.case)}</b><div class="small muted">${esc(p.list)}</div></div>`).join('')}
      </div>
    </section>

    <section class="card gs-card">
      <h2 class="card-title">핵심 동사 변형표 <span class="mini-chip">현재 · 과거 · 완료</span></h2>
      <div class="table-scroll">
        <table class="grammar-table verb-table">
          <thead>
            <tr><th>동사</th>${g.verbPersons.map((p) => `<th>${esc(p)}</th>`).join('')}<th>Präteritum (과거)</th><th>Perfekt</th></tr>
          </thead>
          <tbody>
            ${g.verbs.map((v) => `<tr>
              <th class="row-head"><b>${esc(v.verb)}</b><small>${esc(v.ko)}</small></th>
              ${v.praesens.map((f) => `<td>${esc(f)}</td>`).join('')}
              <td class="past-col">${esc(v.praeteritum.join(' · '))}</td>
              <td class="past-col">${esc(v.perfekt)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <p class="small muted tip-note">Präteritum은 ich/er가 같고(war, hatte, wurde…), wir/sie는 -en(waren, hatten…). 완료는 haben/sein + 과거분사.</p>
    </section>

    <section class="card gs-card">
      <h2 class="card-title">기본 어순 <span class="mini-chip">V2 · 후치 · 틀 문장</span></h2>
      <div class="rule-list">
        ${g.wordOrder.map((w) => `
          <div class="rule-item">
            <div class="rule-head"><b>${esc(w.title)}</b></div>
            <div class="small muted">${esc(w.rule)}</div>
            <div class="wo-examples">
              ${w.examples.map((e) => `<div class="wo-ex"><span class="wo-de">${esc(e.de)}</span><span class="wo-ko">${esc(e.ko)}</span></div>`).join('')}
            </div>
          </div>`).join('')}
      </div>
    </section>

    <section class="card gs-card drill-launch-card">
      <h2 class="card-title">인터랙티브 드릴</h2>
      <p class="small muted">5문제 1세트 · 정답 +8 XP · <b>오답은 연결된 단어 카드가 오늘 복습 큐로 바로 들어가요.</b></p>
      <div class="drill-launch-grid">
        ${DRILL_TYPES.map(([id, label, sub]) => `<button class="drill-launch" data-drill-start="${id}"><b>${esc(label)}</b><small>${esc(sub)}</small></button>`).join('')}
      </div>
    </section>`;
}

function renderDrill(ctx) {
  const { state, seed } = ctx;
  const t = drillType;
  const cardOf = (id) => state.vocab.find((c) => c.id === id);
  let body = '';

  if (!S || S.type !== t || S.finished) { S = null; }

  if (!S) {
    const pool = seed.grammar.drills[t] || [];
    body = `
      <section class="card drill-start-card">
        <div class="quiz-icon">${t === 'a0' ? '🌱' : t === 'case' ? '⚖️' : t === 'verb' ? '🔤' : '🧩'}</div>
        <h3>${esc(DRILL_LABEL[t])} 드릴</h3>
        <p class="small muted">출제 풀 ${pool.length}문제 중 ${Math.min(SESSION_LEN, pool.length)}문제 · 정답 +8 XP · 오답은 오늘 복습 큐로 자동 환류</p>
        <button class="btn primary block" data-drill-new="${t}">드릴 시작</button>
      </section>`;
    return body;
  }

  if (S.done) {
    const total = S.items.length;
    const rate = total ? Math.round((S.right / total) * 100) : 0;
    const wrongCards = S.wrong.map((id) => cardOf(id)).filter(Boolean);
    body = `
      <section class="card quiz-done drill-done">
        <div class="quiz-icon">${rate >= 80 ? '✨' : '📐'}</div>
        <h3>${S.right} / ${total} 정답 (${rate}%)</h3>
        <p class="small muted">정답 ${S.right}개 · +${S.right * 8} XP${S.wrong.length ? ` · 오답 ${S.wrong.length}장은 오늘 복습 큐에 넣었어요` : ' · 전부 맞혔어요!'}</p>
        ${wrongCards.length ? `<div class="wrong-list">${wrongCards.map((c) => `<span class="pill ${articleClass(c.article)}">${c.article ? `<b>${esc(c.article)}</b> ` : ''}${esc(c.headword)} <i>${esc(c.meaning_ko)}</i></span>`).join('')}</div>` : ''}
        <div class="btn-row">
          <button class="btn primary" data-drill-new="${t}">한 세트 더</button>
          <button class="btn soft" data-go="#/review">오답 복습하기 →</button>
          <button class="btn ghost" data-drill-sub="sheet">치트시트 보기</button>
        </div>
      </section>`;
    return body;
  }

  const it = S.items[S.idx];
  const card = cardOf(it.card_id);
  const cardMeta = card ? `<span class="mini-chip">연결 카드: ${card.article ? esc(card.article) + ' ' : ''}${esc(card.headword)}</span>` : '';
  let question = '';

  if (S.type === 'order') {
    const builtSet = new Set(S.built.map((b) => b.i));
    question = `
      <div class="q-sub">${esc(it.ko)}</div>
      <div class="order-answer" id="orderAnswer" aria-live="polite">
        ${S.built.length ? S.built.map((b) => `<button class="order-token built" data-unbuild="${b.i}" ${S.answered ? 'disabled' : ''}>${esc(b.t)}</button>`).join('') : '<span class="small muted">단어를 눌러 순서대로 문장을 만드세요</span>'}
      </div>
      <div class="order-bank">
        ${S.bank.map((b) => `<button class="order-token ${builtSet.has(b.i) ? 'used' : ''}" data-build="${b.i}" ${S.answered || builtSet.has(b.i) ? 'disabled' : ''}>${esc(b.t)}</button>`).join('')}
      </div>
      ${!S.answered ? `<div class="btn-row"><button class="btn primary block" id="orderCheck" ${S.built.length === S.bank.length ? '' : 'disabled'}>확인</button></div>` : ''}
    `;
  } else {
    const prompt = S.type === 'case' ? it.sentence : it.prompt;
    const subLabel = S.type === 'case' ? '빈칸에 알맞은 격을 고르세요' : S.type === 'a0' ? 'A0 첫걸음 — 알맞은 것을 고르세요' : '인칭에 맞는 동사 변형을 고르세요';
    question = `
      <div class="q-sub">${subLabel}</div>
      <div class="q-prompt drill-prompt">${esc(prompt)}</div>
      <div class="q-opts ${S.type === 'case' ? 'case-opts' : ''}">
        ${it.options.map((opt, i) => {
          let cls = '';
          if (S.answered) {
            if (opt === it.answer) cls = 'right';
            else if (opt === S.picked) cls = 'wrong';
          }
          return `<button class="q-opt ${cls}" data-opt="${i}" ${S.answered ? 'disabled' : ''}>${esc(opt)}</button>`;
        }).join('')}
      </div>`;
  }

  const fb = S.answered ? `
    <div class="q-feedback ${S.pickedOk ? 'ok' : 'bad'}">
      ${S.pickedOk ? '정답! +8 XP' : `아쉬워요 — 정답은 <b>${esc(it.answer)}</b> · 연결 카드를 오늘 복습 큐에 넣었어요`}
    </div>
    <div class="drill-explain"><b>${esc(it.tag || DRILL_LABEL[S.type])}</b> · ${esc(it.explain)}</div>
    <button class="btn primary block" id="drillNextBtn">${S.idx + 1 >= S.items.length ? '결과 보기' : '다음 문제 →'}</button>` : '';

  body = `
    <div class="drill-meta">
      <span class="mini-chip">${esc(DRILL_LABEL[S.type])}</span>
      ${cardMeta}
      <span class="small muted">${S.idx + 1} / ${S.items.length} · 정답 ${S.right}</span>
    </div>
    <div class="bar thin"><i style="width:${Math.round((S.idx / S.items.length) * 100)}%"></i></div>
    <div class="card q-card drill-card">
      ${question}
      ${fb}
    </div>
    ${!S.answered ? `<p class="center small muted">맞히면 +8 XP · 틀리면 해당 개념 카드가 오늘 복습 큐에 들어가요.</p>` : ''}`;
  return body;
}

export function render(ctx) {
  const { state, seed } = ctx;
  const cur = activeLang(state);
  // v2.1: ?a0=1 → A0 치트시트, ?a0=drill → A0 첫걸음 드릴 바로 시작
  const a0Param = ctx.params ? ctx.params.get('a0') : null;
  if (a0Param !== lastA0Param) {
    if (a0Param === 'drill') {
      drillType = 'a0'; view = 'drill';
      if (seed.grammar && seed.grammar.drills && seed.grammar.drills.a0) S = startSession(seed, 'a0');
    } else if (a0Param) {
      view = 'sheet'; drillType = 'a0';
    }
    lastA0Param = a0Param;
  }
  const root = document.createElement('div');
  root.className = 'panel-body grammar-lab';

  root.innerHTML = `
    ${cur !== 'de' ? `<div class="lang-warn-note">📐 문법·격변화 랩은 <b>독일어(DE)</b> 전용이에요. 지금은 ${esc(langInfo(cur).name)} 학습 중 — <button class="btn xs soft" data-lang-switch="de">독일어로 전환</button></div>` : ''}
    <div class="segmented grammar-seg">
      <button class="${view === 'sheet' ? 'on' : ''}" data-g-view="sheet">치트시트</button>
      <button class="${view === 'drill' ? 'on' : ''}" data-g-view="drill">인터랙티브 드릴</button>
    </div>
    <div id="grammarBody"></div>
  `;
  const bodyEl = root.querySelector('#grammarBody');

  const draw = () => {
    bodyEl.innerHTML = '';
    if (view === 'sheet') bodyEl.innerHTML = renderSheet(seed);
    else {
      bodyEl.innerHTML = `
        <div class="segmented drill-type-seg">
          ${DRILL_TYPES.map(([id]) => `<button class="${drillType === id ? 'on' : ''}" data-drill-type="${id}">${esc(DRILL_TAB[id])}</button>`).join('')}
        </div>
        <div id="drillArea"></div>`;
      drawDrill();
    }
  };
  const drawDrill = () => {
    const area = bodyEl.querySelector('#drillArea');
    if (!area) return;
    area.innerHTML = renderDrill(ctx);
    const btn = area.querySelector('#orderCheck');
    if (btn) btn.disabled = !(S && S.built.length === S.bank.length);
  };

  draw();

  root.addEventListener('click', (e) => {
    const gv = e.target.closest('[data-g-view]');
    if (gv) { view = gv.getAttribute('data-g-view'); root.querySelectorAll('[data-g-view]').forEach((b) => b.classList.toggle('on', b === gv)); draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }

    const dst = e.target.closest('[data-drill-start]');
    if (dst) {
      // 시트 하단의 시작 버튼 → 드릴 화면 + 타입 선택
      drillType = dst.getAttribute('data-drill-start');
      view = 'drill';
      S = startSession(seed, drillType);
      ctx.refresh();
      return;
    }

    const dt = e.target.closest('[data-drill-type]');
    if (dt) {
      drillType = dt.getAttribute('data-drill-type');
      S = null;
      root.querySelectorAll('[data-drill-type]').forEach((b) => b.classList.toggle('on', b === dt));
      drawDrill();
      return;
    }

    if (e.target.closest('[data-drill-sub="sheet"]')) { view = 'sheet'; ctx.refresh(); return; }

    const newB = e.target.closest('[data-drill-new]');
    if (newB) {
      const type = newB.getAttribute('data-drill-new');
      drillType = type;
      S = startSession(seed, type);
      ctx.refresh();
      return;
    }

    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); ctx.navigate(go.getAttribute('data-go')); return; }

    if (!S || S.done) return;
    const it = S.items[S.idx];

    // 어순 조립: 토큰 추가/제거
    const build = e.target.closest('[data-build]');
    if (build && !S.answered) {
      const i = Number(build.getAttribute('data-build'));
      const b = S.bank.find((x) => x.i === i);
      if (b) { S.built.push(b); drawDrill(); }
      return;
    }
    const un = e.target.closest('[data-unbuild]');
    if (un && !S.answered) {
      const i = Number(un.getAttribute('data-unbuild'));
      const pos = S.built.findIndex((x) => x.i === i);
      if (pos >= 0) { S.built.splice(pos, 1); drawDrill(); }
      return;
    }
    if (e.target.closest('#orderCheck') && !S.answered) {
      const sentence = S.built.map((b) => b.t).join(' ');
      finishAnswer(sentence === it.answer, sentence);
      return;
    }

    const opt = e.target.closest('[data-opt]');
    if (opt && !S.answered) {
      const i = Number(opt.getAttribute('data-opt'));
      const choice = it.options[i];
      finishAnswer(choice === it.answer, choice);
    }
  });

  function finishAnswer(ok, picked) {
    const it = S.items[S.idx];
    S.answered = true; S.pickedOk = ok; S.picked = picked;
    // store: 정답 +8 XP / 오답은 연결 카드를 오늘 복습 큐로 환류
    recordGrammarAnswer({ correct: ok, cardId: it.card_id, mode: S.type });
    if (ok) { S.right += 1; }
    else {
      if (it.card_id) S.wrong.push(it.card_id);
      toast('오답 → 해당 카드를 오늘 복습 큐로 환류했어요', { warn: true });
    }
    drawDrill();
  }

  root.addEventListener('click', (e) => {
    if (e.target.closest('#drillNextBtn') && S) {
      if (S.idx + 1 >= S.items.length) { S.done = true; }
      else {
        S.idx += 1; S.answered = false; S.picked = null; S.pickedOk = false; S.built = [];
        const it = S.items[S.idx];
        S.bank = it.tokens ? shuffle(it.tokens.map((t, i) => ({ t, i }))) : [];
      }
      if (S.done) {
        // 완료 시트 다시 그리기
        const area = root.querySelector('#drillArea');
        if (area) area.innerHTML = renderDrill(ctx);
      } else drawDrill();
    }
  });

  return root;
}
