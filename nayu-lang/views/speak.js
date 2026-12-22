import { esc, icon, speak, speakAsync, stopSpeak, toast, createRecorder, recorderSupport, confirmModal } from '../ui.js';
import { saveAttempt, recordShadowing, activeLang } from '../store.js';
import { todayKey } from '../fsrs.js';
import { langBarHtml, bindLangSwitch, langInfo, ttsLang, LANGS } from '../langs.js';

let tab = 'roleplay';     // roleplay | out | shadow | listen
let lastTabParam = null;
let outCat = 'all';
let outRevealed = new Set();
let R = null;             // 진행 중 역할극 세션
let timer = null;
let domainFilter = 'all';
let langScope = 'current'; // current | all

export function leave() {
  clearInterval(timer); timer = null;
  stopSpeak();
  if (R && R.rec) { try { R.rec.cancel(); } catch (e) {} R.rec = null; }
  R = null;
  leaveShadow();
}

const DOMAIN_LABEL = { daily: '일상', job: '워홀', study: '유학·미술사', freelance: '외주' };
const DOMAIN_FILTER = [['all', '전체'], ['job', '워홀'], ['study', '유학·미술사'], ['freelance', '외주'], ['daily', '일상']];

export function render(ctx) {
  const { state, params, navigate } = ctx;
  const runId = params.get('run');
  const pTab = params.get('tab');
  const pCat = params.get('cat');
  const cur = activeLang(state);

  if (SH._active !== cur) {
    SH._active = cur;
    if (!SH.lang || SH.pinnedLang !== cur) { SH.lang = cur; SH.lineId = null; SH.phase = 'idle'; }
  }

  if (runId) return renderRun(ctx, runId);

  if (pTab && pTab !== lastTabParam) { tab = pTab; lastTabParam = pTab; }
  if (pCat) outCat = pCat;

  const curScCount = state.scenarios.filter((s) => (s.lang || 'de') === cur).length;
  const root = document.createElement('div');
  root.className = 'view view-speak';
  root.innerHTML = `
    <section class="page-head">
      <span class="eyebrow">말하기 · 역할극·쉐도잉</span>
      <h1>상황으로<br><em>말하고</em> 녹음.</h1>
      <p class="lede">내 대사는 가려 두고, 3초 타이머 뒤 입으로 먼저 말해요. 녹음은 기기에만 머물러요.</p>
    </section>
    ${langBarHtml(state)}
    <div class="seg-scroll tabs-scroll">
      <button class="seg-btn ${tab === 'roleplay' ? 'on' : ''}" data-tab="roleplay">역할극 <span class="seg-sub">${state.scenarios.length}개 · ${esc(langInfo(cur).short)} ${curScCount}</span></button>
      <button class="seg-btn ${tab === 'out' ? 'on' : ''}" data-tab="out">외주 영어 <span class="seg-sub">${state.outPhrases.length}</span></button>
      <button class="seg-btn ${tab === 'shadow' ? 'on' : ''}" data-tab="shadow">🎧 쉐도잉 <span class="seg-sub">TTS·녹음 비교</span></button>
      <button class="seg-btn ${tab === 'listen' ? 'on' : ''}" data-tab="listen">듣기·MP3 <span class="seg-sub">${state.podcasts.length}</span></button>
    </div>
    <div id="speakBody"></div>
  `;
  const body = root.querySelector('#speakBody');
  const draw = () => {
    stopShadowAudio();
    body.innerHTML = '';
    body.appendChild(tab === 'roleplay' ? drawRoleplay(ctx) : tab === 'out' ? drawOut(ctx) : tab === 'shadow' ? drawShadow(ctx) : drawListen(ctx));
  };
  draw();

  bindLangSwitch(root, ctx);
  root.addEventListener('click', (e) => {
    const tb = e.target.closest('[data-tab]');
    if (tb) {
      leaveShadow();
      tab = tb.getAttribute('data-tab'); lastTabParam = tab;
      root.querySelectorAll('.tabs-scroll [data-tab]').forEach((b) => b.classList.toggle('on', b === tb));
      draw();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); }
  });
  return root;
}

/* ============================ ROLEPLAY LIST ============================ */
function drawRoleplay(ctx) {
  const { state, navigate } = ctx;
  const cur = activeLang(state);
  const wrap = document.createElement('div');
  wrap.className = 'panel-body';
  const list = state.scenarios.filter((s) => {
    if (langScope === 'current' && (s.lang || 'de') !== cur) return false;
    if (domainFilter !== 'all' && s.domain !== domainFilter) return false;
    return true;
  });
  const attemptsBy = {};
  state.attempts.forEach((a) => { attemptsBy[a.scenario_id] = (attemptsBy[a.scenario_id] || 0) + 1; });
  const langCounts = {};
  state.scenarios.forEach((s) => { langCounts[s.lang || 'de'] = (langCounts[s.lang || 'de'] || 0) + 1; });

  wrap.innerHTML = `
    <div class="filter-row">
      ${DOMAIN_FILTER.map(([v, l]) => `<button class="chip ${domainFilter === v ? 'on' : ''}" data-domain="${v}">${l}</button>`).join('')}
    </div>
    <div class="filter-row filter-row-lang">
      <button class="chip tiny ${langScope === 'current' ? 'on' : ''}" data-langscope="current">현재 언어 ${esc(langInfo(cur).short)} (${langCounts[cur] || 0})</button>
      <button class="chip tiny ${langScope === 'all' ? 'on' : ''}" data-langscope="all">전체 언어 (${state.scenarios.length})</button>
      <span class="small muted">${list.length}개 시나리오 · ${list.reduce((n, s) => n + s.turns.length, 0)}턴</span>
    </div>
    <div class="scenario-list">
      ${list.map((s) => `
        <button class="scenario-card" data-run="${esc(s.id)}">
          <div class="scenario-top">
            <span class="mini-chip">${esc(langInfo(s.lang || 'de').short)} · ${esc(s.cefr)}</span>
            <span class="mini-chip domain">${esc(DOMAIN_LABEL[s.domain] || s.domain)}</span>
            ${s.is_new ? `<span class="mini-chip new">${esc(s.new_label || 'v2.0 신규')}</span>` : ''}
            ${attemptsBy[s.id] ? `<span class="mini-chip">${attemptsBy[s.id]}회 완료</span>` : ''}
          </div>
          <div class="scenario-title">${esc(s.title)}</div>
          <div class="scenario-sub">${esc(s.place || '')} · ${s.turns.length}턴 · 내 역할 ${esc((s.roles || ['A', 'B']).join('/'))}</div>
        </button>`).join('')}
      ${list.length ? '' : '<div class="empty-card">이 조건에 맞는 시나리오가 없어요. 다른 태그를 눌러 보세요.</div>'}
    </div>
    <p class="small muted center">전체 ${state.scenarios.length}개 시나리오(기존 12 + v2.0 14 + v2.1 A0 10) · A0 입문(인사·주문·가격·천천히) + 워홀·유학/미술사·외주·일상 · 프랑스어/중국어 포함.</p>
  `;
  wrap.addEventListener('click', (e) => {
    const d = e.target.closest('[data-domain]');
    if (d) { domainFilter = d.getAttribute('data-domain'); wrap.replaceWith(drawRoleplay(ctx)); return; }
    const ls = e.target.closest('[data-langscope]');
    if (ls) { langScope = ls.getAttribute('data-langscope'); wrap.replaceWith(drawRoleplay(ctx)); return; }
    const run = e.target.closest('[data-run]');
    if (run) navigate('#/speak/run/' + run.getAttribute('data-run'));
  });
  return wrap;
}

/* ============================ ROLEPLAY RUN ============================ */
function newRun(scenario, role) {
  return {
    sid: scenario.id, role: role || 'B',
    idx: 0, phase: 'prep', count: 3, revealed: false, revealedCount: 0,
    recCount: 0, spoken: 0, recording: false, rec: null, recUrl: null, recMs: 0,
    startedAt: Date.now(), finished: false, saved: false, rubric: scenario.rubric.map(() => false)
  };
}

function renderRun(ctx, sid) {
  const { state, navigate } = ctx;
  const scenario = state.scenarios.find((s) => s.id === sid);
  if (!scenario) {
    const e = document.createElement('div');
    e.className = 'view';
    e.innerHTML = `<div class="empty-card">시나리오를 찾을 수 없어요. <button class="btn sm soft" data-go="#/speak">돌아가기</button></div>`;
    e.addEventListener('click', (ev) => { const g = ev.target.closest('[data-go]'); if (g) navigate(g.getAttribute('data-go')); });
    return e;
  }
  if (!R || R.sid !== sid) {
    R = newRun(scenario, 'B');
    if (scenario.turns[0] && scenario.turns[0].role === R.role) startPrep(ctx);
  }
  const root = document.createElement('div');
  root.className = 'view view-roleplay';

  if (R.finished) {
    root.appendChild(renderRunSummary(ctx, scenario));
    return root;
  }

  const turn = scenario.turns[R.idx];
  const isMine = turn.role === R.role;
  const partnerRole = R.role === 'A' ? 'B' : 'A';
  const langCode = scenario.lang || 'de';
  const langTag = ttsLang(langCode);
  const rate = state.profile.settings.voiceRate || 0.9;
  R.rootEl = root;

  root.innerHTML = `
    <div class="review-top">
      <button class="icon-btn" id="rpBack" aria-label="말하기 목록으로">${icon('back')}</button>
      <div class="review-top-mid">
        <span class="eyebrow">${esc(scenario.title)}</span>
        <span class="small muted">${R.idx + 1} / ${scenario.turns.length}턴</span>
      </div>
      <div class="role-switch" title="내 역할 바꾸기">
        <button class="${R.role === 'A' ? 'on' : ''}" data-role="A">A</button>
        <button class="${R.role === 'B' ? 'on' : ''}" data-role="B">B</button>
      </div>
    </div>
    <div class="bar thin"><i style="width:${Math.round((R.idx / scenario.turns.length) * 100)}%"></i></div>

    <section class="card role-card">
      <div class="role-meta">
        <span class="mini-chip">${esc(langInfo(langCode).short)} · ${esc(scenario.cefr)}</span>
        <span class="mini-chip domain">${esc(DOMAIN_LABEL[scenario.domain] || scenario.domain)}</span>
        <span class="small muted">${esc(scenario.place || '')}</span>
      </div>

      <div class="bubble partner ${isMine ? 'dim' : ''}">
        <div class="bubble-who">${esc(isMine ? partnerRole : turn.role)} <span class="small muted">상대</span></div>
        <div class="bubble-line">${esc(turn.line)} <button class="icon-btn tiny" data-speak="${esc(turn.line)}" data-lang="${esc(langTag)}" aria-label="듣기">${icon('speaker')}</button></div>
        <div class="bubble-ko">${esc(turn.line_ko || '')}</div>
      </div>

      ${isMine ? `
      <div class="mine-zone">
        <div class="bubble-who">${esc(R.role)} <span class="small muted">내 차례</span></div>
        ${R.phase === 'prep' ? `
          <div class="timer-box">
            <div class="timer-ring"><span>${R.count}</span></div>
            <p class="small muted">생각할 시간 ${R.count}초… 입으로 먼저 말해 보세요.</p>
            <button class="btn sm soft" id="skipPrep">바로 말하기</button>
          </div>` : `
          <div class="my-prompt">
            <p class="prompt-hint">지금 내 차례예요 — 상대(${partnerRole})의 말에 대답해 보세요.</p>
            <div class="rec-row">
              ${R.recording ? `<button class="btn primary" id="recStop">${icon('mic')} 녹음 중지 ${R.recMs ? Math.round(R.recMs / 1000) + 's' : ''}</button>`
                : `<button class="btn ${R.recUrl ? 'soft' : 'primary'}" id="recStart">${icon('mic')} ${R.recUrl ? '다시 녹음' : '녹음 시작'}</button>`}
              <button class="btn ghost" id="revealMine">${R.revealed ? '모범답안 숨기기' : '모범답안 보기'}</button>
            </div>
            ${R.recUrl ? `<div class="rec-result"><audio controls src="${R.recUrl}"></audio><button class="btn xs ghost" id="recDiscard">지우기</button></div>` : ''}
            <div class="rec-fallback" id="recFallback" ${recorderSupport().ok ? 'hidden' : ''}>
              ${recorderSupport().supported ? (recorderSupport().secure ? '' : '🔒 HTTPS(또는 localhost)에서만 녹음돼요.') : '🎙️ 이 브라우저에서는 녹음 기능이 없어요.'} 소리 내어 말한 뒤 <b>스스로 체크</b>하며 진행하세요.
            </div>
            ${R.revealed ? `
              <div class="model-answer">
                <div class="model-label">모범답안</div>
                <div class="model-line">${esc(turn.line)} <button class="icon-btn tiny" data-speak="${esc(turn.line)}" data-lang="${esc(langTag)}" aria-label="듣기">${icon('speaker')}</button></div>
                <div class="bubble-ko">${esc(turn.line_ko || '')}</div>
              </div>` : `
              <div class="hidden-answer">모범답안 숨김 — 말해 본 뒤에 열어 보세요.</div>`}
            <button class="btn primary block btn-lg" id="rpNext">${R.idx + 1 >= scenario.turns.length ? '역할극 마치기 →' : '다음 턴 →'}</button>
          </div>`}
      </div>` : `
      <div class="partner-next">
        <button class="btn primary block btn-lg" id="rpNext">${R.idx + 1 >= scenario.turns.length ? '역할극 마치기 →' : '상대 말 듣고 다음 →'}</button>
      </div>`}
    </section>

    <section class="card tip-card">
      <h2 class="card-title small-title">💡 표현 팁</h2>
      <p class="small">${esc(scenario.tip || '')}</p>
    </section>
  `;

  root.addEventListener('click', async (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); return; }
    const sp = e.target.closest('[data-speak]');
    if (sp) { speak(sp.getAttribute('data-speak'), sp.getAttribute('data-lang') || langTag, { rate }); return; }
    if (e.target.closest('#rpBack')) { leave(); navigate('#/speak'); return; }
    const roleBtn = e.target.closest('[data-role]');
    if (roleBtn) {
      const nr = roleBtn.getAttribute('data-role');
      if (nr !== R.role) { leaveRec(); R = newRun(scenario, nr); startPrep(ctx); ctx.refresh(); }
      return;
    }
    if (e.target.closest('#skipPrep')) { clearInterval(timer); R.phase = 'speak'; ctx.refresh(); return; }
    if (e.target.closest('#revealMine')) { R.revealed = !R.revealed; if (R.revealed) R.revealedCount += 1; ctx.refresh(); return; }
    if (e.target.closest('#recStart')) {
      const rec = createRecorder();
      if (!rec.ok) { toast('이 환경에서는 녹음이 안 돼요. 소리 내어 말해 보세요.', { warn: true }); return; }
      try {
        await rec.start();
        R.rec = rec; R.recording = true; R.recUrl = null; R.recMs = 0;
        ctx.refresh();
        timer = setInterval(() => {
          if (!R || !R.recording) return;
          R.recMs += 1000;
          const el = document.querySelector('#recStop');
          if (el) el.innerHTML = `${icon('mic')} 녹음 중지 ${Math.round(R.recMs / 1000)}s`;
        }, 1000);
      } catch (err) {
        console.warn('rec start failed', err);
        toast(err && err.name === 'NotAllowedError' ? '마이크 권한이 필요해요.' : '녹음을 시작할 수 없어요.', { warn: true });
      }
      return;
    }
    if (e.target.closest('#recStop')) {
      clearInterval(timer);
      if (R.rec) {
        const res = await R.rec.stop();
        R.recording = false; R.rec = null;
        if (res && res.url) { R.recUrl = res.url; R.recMs = res.ms; R.recCount += 1; }
      }
      ctx.refresh();
      return;
    }
    if (e.target.closest('#recDiscard')) {
      if (R.recUrl) { try { URL.revokeObjectURL(R.recUrl); } catch (err) {} }
      R.recUrl = null; R.recMs = 0; R.recording = false; R.rec = null;
      clearInterval(timer); ctx.refresh(); return;
    }
    if (e.target.closest('#rpNext')) {
      clearInterval(timer);
      if (isMine) R.spoken += 1;
      if (R.idx + 1 >= scenario.turns.length) {
        finishRun(ctx, scenario);
      } else {
        R.idx += 1; R.revealed = false; R.recUrl = null; R.recording = false; R.rec = null;
        const nextTurn = scenario.turns[R.idx];
        if (nextTurn.role === R.role) { startPrep(ctx); ctx.refresh(); }
        else ctx.refresh();
      }
    }
  });

  return root;
}

function startPrep(ctx) {
  if (!R) return;
  R.phase = 'prep'; R.count = 3;
  clearInterval(timer);
  timer = setInterval(() => {
    if (!R) { clearInterval(timer); return; }
    R.count -= 1;
    if (R.count <= 0) { clearInterval(timer); timer = null; R.phase = 'speak'; if (R.rootEl && document.body.contains(R.rootEl)) ctx.refresh(); }
    else if (R.rootEl && document.body.contains(R.rootEl)) {
      const ring = R.rootEl.querySelector('.timer-ring span');
      if (ring) ring.textContent = String(R.count);
    }
  }, 1000);
}

function leaveRec() {
  clearInterval(timer); timer = null;
  if (R && R.rec) { try { R.rec.cancel(); } catch (e) {} R.rec = null; }
  if (R && R.recUrl) { try { URL.revokeObjectURL(R.recUrl); } catch (e) {} R.recUrl = null; }
}

function finishRun(ctx, scenario) {
  R.finished = true;
  R.phase = 'done';
  leaveRec();
  const seconds = Math.round((Date.now() - R.startedAt) / 1000);
  if (!R.saved) {
    R.saved = true;
    saveAttempt({
      scenario_id: scenario.id, mode: R.recCount ? 'voice' : 'silent', seconds,
      turns_spoken: R.spoken, revealed: R.revealedCount, recordings: R.recCount,
      rubric_checked: R.rubric.slice(), self_score: null
    });
    toast('역할극 완료! +15 XP');
  }
  ctx.refresh();
}

function renderRunSummary(ctx, scenario) {
  const { navigate } = ctx;
  const wrap = document.createElement('div');
  wrap.className = 'summary-wrap';
  const seconds = Math.round((Date.now() - R.startedAt) / 1000);
  wrap.innerHTML = `
    <section class="card done-card">
      <div class="done-emoji">🎙️</div>
      <h1>역할극 완료!</h1>
      <p class="lede">${esc(scenario.title)} · ${scenario.turns.length}턴 · 약 ${Math.max(1, Math.round(seconds / 60))}분</p>
      <div class="done-stats">
        <div><b>${R.spoken}</b><span>내가 말한 턴</span></div>
        <div><b>${R.revealedCount}</b><span>모범답안 연 횟수</span></div>
        <div><b>${R.recCount}</b><span>녹음 횟수</span></div>
      </div>
      <div class="rubric-box">
        <div class="rubric-title">스스로 체크</div>
        ${scenario.rubric.map((r, i) => `<label class="rubric-item"><input type="checkbox" data-rubric="${i}" ${R.rubric[i] ? 'checked' : ''}> <span>${esc(r)}</span></label>`).join('')}
      </div>
      <p class="small muted">녹음 파일은 이 기기 메모리에만 있고 저장하지 않아요. 시도 기록(말한 턴·연 횟수)만 남겨요.</p>
      <div class="done-actions">
        <button class="btn primary block btn-lg" data-go="#/today">오늘의 10분 확인 →</button>
        <button class="btn soft block" id="rpAgain">같은 역할극 다시 하기</button>
        <button class="btn ghost block" data-go="#/speak">다른 역할극 고르기</button>
      </div>
    </section>`;
  wrap.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); leave(); navigate(go.getAttribute('data-go')); return; }
    if (e.target.closest('#rpAgain')) { R = newRun(scenario, R.role); startPrep(ctx); ctx.refresh(); return; }
  });
  wrap.addEventListener('change', (e) => {
    const cb = e.target.closest('[data-rubric]');
    if (cb) R.rubric[Number(cb.getAttribute('data-rubric'))] = cb.checked;
  });
  return wrap;
}

/* ============================ OUT ENGLISH ============================ */
function drawOut(ctx) {
  const { state } = ctx;
  const wrap = document.createElement('div');
  wrap.className = 'panel-body';
  const cats = [['all', '전체'], ...state.outCats];
  const list = state.outPhrases.filter((p) => outCat === 'all' || p.cat === outCat);
  wrap.innerHTML = `
    <div class="filter-row">
      ${cats.map(([v, l]) => `<button class="chip ${outCat === v ? 'on' : ''}" data-cat="${esc(v)}">${esc(l)}</button>`).join('')}
    </div>
    <div class="out-list">
      ${list.map((p) => `
        <div class="out-card ${outRevealed.has(p.id) ? 'revealed' : ''}" data-out="${esc(p.id)}">
          <div class="out-top"><span class="mini-chip">${esc(p.cat_ko)}</span>${p.note ? `<span class="small muted">${esc(p.note)}</span>` : ''}</div>
          <div class="out-en">${esc(p.en)} <button class="icon-btn tiny" data-speak="${esc(p.en)}" data-lang="en-US" aria-label="듣기">${icon('speaker')}</button></div>
          ${outRevealed.has(p.id) ? `<div class="out-ko">${esc(p.ko)}</div>` : `<button class="btn xs ghost" data-reveal="${esc(p.id)}">한국어 뜻 보기</button>`}
        </div>`).join('')}
    </div>
  `;
  wrap.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cat]');
    if (c) { outCat = c.getAttribute('data-cat'); wrap.replaceWith(drawOut(ctx)); return; }
    const sp = e.target.closest('[data-speak]');
    if (sp) { speak(sp.getAttribute('data-speak'), 'en-US', { rate: 0.95 }); return; }
    const rv = e.target.closest('[data-reveal]');
    if (rv) { const id = rv.getAttribute('data-reveal'); if (outRevealed.has(id)) outRevealed.delete(id); else outRevealed.add(id); wrap.replaceWith(drawOut(ctx)); }
  });
  return wrap;
}

/* ============================ 🎧 SHADOWING STUDIO ============================ */
const SH = {
  _active: null, lang: null, pinnedLang: null, lineId: null, rate: 0.8,
  phase: 'idle',            // idle | count | speak | rec | ready
  count: 3, rec: null, recording: false, recUrl: null, recMs: 0, recCount: 0,
  playing: null, loopToken: 0, doneIds: []
};
let countTimer = null;
let recTimer = null;
const SH_SPEEDS = [0.6, 0.7, 0.8, 0.9, 1.0, 1.2];

function leaveShadow() {
  clearInterval(countTimer); countTimer = null;
  clearInterval(recTimer); recTimer = null;
  SH.loopToken += 1;
  SH.playing = null;
  stopSpeak();
  if (SH.rec) { try { SH.rec.cancel(); } catch (e) {} SH.rec = null; }
  SH.recording = false;
  if (SH.recUrl) { try { URL.revokeObjectURL(SH.recUrl); } catch (e) {} SH.recUrl = null; }
  SH.phase = 'idle'; SH.lineId = null;
}

function stopShadowAudio() {
  const a = document.querySelector('#shAudio');
  if (a) { try { a.pause(); } catch (e) {} }
  SH.loopToken += 1;
  SH.playing = null;
}

function shLines(ctx) {
  const seed = ctx.seed;
  const lang = SH.lang || activeLang(ctx.state);
  return (seed.shadowing && seed.shadowing[lang]) || [];
}

function drawShadow(ctx) {
  const { state, seed } = ctx;
  const lang = SH.lang || activeLang(state);
  const info = langInfo(lang);
  const lines = shLines(ctx);
  const line = lines.find((l) => l.id === SH.lineId) || null;
  const today = todayKey();
  const recOk = recorderSupport().ok;
  const dailyShadow = ((state.daily[today] && state.daily[today].shadowing_done) || 0);
  const wrap = document.createElement('div');
  wrap.className = 'panel-body view-shadow';

  const speeds = SH_SPEEDS.map((s) => `<button class="chip tiny ${s === SH.rate ? 'on' : ''}" data-sh-rate="${s}">${s.toFixed(1)}×</button>`).join('');

  let studio = '';
  if (line) {
    const recUI = SH.recording
      ? `<button class="btn primary" id="shRecStop">${icon('mic')} 녹음 중지 <span id="shRecTime">${(SH.recMs / 1000).toFixed(1)}s</span></button>`
      : `<button class="btn ${SH.recUrl ? 'soft' : 'primary'}" id="shRecStart" ${recOk ? '' : 'disabled'}>${icon('mic')} ${SH.recUrl ? '다시 녹음' : '내 목소리 녹음'}</button>`;
    const countUI = SH.phase === 'count'
      ? `<div class="sh-countdown"><div class="countdown-big" id="shCountNum">${SH.count}</div><p class="small muted">따라 말할 준비… ${SH.count}초</p></div>` : '';
    studio = `
      <section class="card shadow-studio ${SH.recording ? 'is-rec' : ''}" id="shadowStudio">
        <div class="sh-top">
          <span class="mini-chip domain">${esc(info.short)} · ${esc(info.name)}</span>
          <span class="mini-chip">${esc(line.cefr || 'A1')}</span>
          <span class="mini-chip">${SH.recUrl ? '녹음 완료' : SH.recording ? '녹음 중…' : '쉐도잉 스튜디오'}</span>
        </div>
        <div class="shadow-text">${esc(line.text)}</div>
        ${line.roman ? `<div class="shadow-roman">${esc(line.roman)}</div>` : ''}
        <div class="shadow-ko">${esc(line.ko)}</div>
        ${line.tip ? `<div class="tip-line">💡 ${esc(line.tip)}</div>` : ''}

        <div class="speed-row sh-speed">
          <span class="filter-label">속도</span>${speeds}
        </div>

        <div class="ab-row">
          <button class="btn soft ab-btn ${SH.playing === 'tts' ? 'on' : ''}" data-sh-play="tts">${icon('speaker')} 원어민 TTS</button>
          <button class="btn ghost ab-btn ${SH.playing === 'me' ? 'on' : ''}" data-sh-play="me" ${SH.recUrl ? '' : 'disabled'}>${icon('play')} 내 목소리</button>
        </div>
        <div class="btn-row sh-follow-row">
          <button class="btn primary" id="shFollow">${icon('mic')} 3초 카운트다운 → 따라 말하기</button>
          <button class="btn ghost" id="shLoop" ${SH.playing === 'loop' ? 'disabled' : ''}>🔁 구간 반복 ×3</button>
        </div>

        ${countUI}
        ${SH.phase === 'speak' && !SH.recording ? `<div class="sh-speak-now">지금 따라 말하세요! (녹음 없이 진행 중) <button class="btn sm primary" id="shDone">✓ 쉐도잉 완료 (+10 XP)</button></div>` : ''}

        <div class="rec-row sh-rec-row">
          ${recUI}
          <button class="btn ghost" id="shClear">선택 해제</button>
        </div>
        ${SH.recUrl ? `
          <div class="rec-result sh-compare">
            <audio id="shAudio" controls src="${SH.recUrl}"></audio>
            <button class="btn xs soft" id="shCompare">🔀 번갈아 비교 재생</button>
            <button class="btn xs ghost" id="shRecDiscard">지우기</button>
          </div>` : ''}
        <div class="rec-fallback" ${recOk ? 'hidden' : ''}>
          ${recorderSupport().supported ? (recorderSupport().secure ? '' : '🔒 HTTPS(또는 localhost)에서만 녹음돼요.') : '🎙️ 이 브라우저에서는 녹음 기능이 없어요.'} 원어민 TTS를 듣고 따라 말한 뒤 <b>쉐도잉 완료</b>를 눌러 진행하세요.
        </div>
        ${!recOk && SH.phase !== 'speak' ? `<div class="btn-row"><button class="btn sm primary" id="shDone">✓ 쉐도잉 완료 (+10 XP)</button></div>` : ''}
      </section>`;
  }

  wrap.innerHTML = `
    <div class="list-meta">🎧 어휘·문장 쉐도잉 — <b>${esc(info.name)}</b> 문장 ${lines.length}개 · 오늘 쉐도잉 ${dailyShadow}회 · 원어민 TTS와 내 목소리를 번갈아 비교해요.</div>
    <div class="filter-row">
      ${LANGS.map((l) => `<button class="chip ${l.code === lang ? 'on' : ''}" data-sh-lang="${l.code}">${l.short} · ${l.name}</button>`).join('')}
    </div>
    ${studio}
    <div class="shadow-list">
      ${lines.map((l) => `
        <button class="shadow-line ${l.id === SH.lineId ? 'on' : ''}" data-sh-line="${esc(l.id)}">
          <span class="sl-top"><span class="mini-chip">${esc(l.cefr || 'A1')}</span>${SH.doneIds.includes(l.id) ? '<span class="mini-chip new">오늘 완료 ✓</span>' : ''}</span>
          <span class="shadow-text sm">${esc(l.text)}</span>
          ${l.roman ? `<span class="shadow-roman">${esc(l.roman)}</span>` : ''}
          <span class="shadow-ko">${esc(l.ko)}</span>
        </button>`).join('')}
    </div>
    <p class="small muted center">쉐도잉: 원음을 듣고 → 0.8×로 3초 뒤 따라 말하기 → 내 목소리와 원어민 TTS를 번갈아 비교.</p>
  `;

  const redraw = () => {
    const b = document.querySelector('#speakBody');
    if (b && document.body.contains(b)) { b.innerHTML = ''; b.appendChild(drawShadow(ctx)); }
  };
  const setPlayingUI = () => {
    document.querySelectorAll('.ab-btn').forEach((b) => {
      b.classList.toggle('on', b.getAttribute('data-sh-play') === SH.playing);
    });
  };
  const startRec = async () => {
    const rec = createRecorder();
    if (!rec.ok) { SH.phase = 'speak'; redraw(); return; }
    try {
      await rec.start();
      SH.rec = rec; SH.recording = true; SH.recMs = 0; SH.phase = 'rec';
      redraw();
      recTimer = setInterval(() => {
        if (!SH.recording) return;
        SH.recMs += 100;
        const el = document.querySelector('#shRecTime');
        if (el) el.textContent = (SH.recMs / 1000).toFixed(1) + 's';
      }, 100);
    } catch (err) {
      console.warn('sh rec failed', err);
      SH.phase = 'speak';
      toast(err && err.name === 'NotAllowedError' ? '마이크 권한이 필요해요.' : '녹음을 시작할 수 없어요.', { warn: true });
      redraw();
    }
  };
  const stopRec = async () => {
    clearInterval(recTimer); recTimer = null;
    if (SH.rec) {
      const res = await SH.rec.stop();
      SH.recording = false; SH.rec = null;
      if (res && res.url) {
        if (SH.recUrl) { try { URL.revokeObjectURL(SH.recUrl); } catch (e) {} }
        SH.recUrl = res.url; SH.recMs = res.ms; SH.recCount += 1;
      }
    }
    SH.phase = 'ready';
    redraw();
  };

  wrap.addEventListener('click', async (e) => {
    const langBtn = e.target.closest('[data-sh-lang]');
    if (langBtn) {
      SH.lang = langBtn.getAttribute('data-sh-lang'); SH.pinnedLang = SH.lang; SH.lineId = null; SH.phase = 'idle';
      leaveShadow(); SH.lang = langBtn.getAttribute('data-sh-lang'); SH.pinnedLang = SH.lang;
      redraw(); return;
    }
    const lineBtn = e.target.closest('[data-sh-line]');
    if (lineBtn) {
      SH.lineId = lineBtn.getAttribute('data-sh-line'); SH.phase = 'idle'; stopShadowAudio();
      redraw();
      const st = document.querySelector('#shadowStudio');
      if (st) st.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const rate = e.target.closest('[data-sh-rate]');
    if (rate) { SH.rate = Number(rate.getAttribute('data-sh-rate')); redraw(); return; }
    const line = lines.find((l) => l.id === SH.lineId);
    if (!line) return;
    const tts = ttsLang(lang);

    const playAB = e.target.closest('[data-sh-play]');
    if (playAB) {
      const which = playAB.getAttribute('data-sh-play');
      stopShadowAudio();
      if (which === 'tts') {
        SH.playing = 'tts'; setPlayingUI();
        await speakAsync(line.text, tts, { rate: SH.rate });
        SH.playing = null; setPlayingUI();
      } else if (which === 'me' && SH.recUrl) {
        const a2 = document.querySelector('#shAudio');
        SH.playing = 'me'; setPlayingUI();
        if (a2) {
          a2.currentTime = 0;
          a2.onended = () => { SH.playing = null; setPlayingUI(); };
          try { await a2.play(); } catch (err) { SH.playing = null; setPlayingUI(); }
        }
      }
      return;
    }

    if (e.target.closest('#shLoop')) {
      stopShadowAudio();
      const token = ++SH.loopToken;
      SH.playing = 'loop'; setPlayingUI();
      for (let i = 0; i < 3; i++) {
        if (SH.loopToken !== token) break;
        await speakAsync(line.text, tts, { rate: SH.rate });
        await new Promise((r) => setTimeout(r, 650));
      }
      if (SH.loopToken === token) { SH.playing = null; setPlayingUI(); }
      return;
    }

    if (e.target.closest('#shFollow')) {
      if (SH.phase === 'count' || SH.recording) return;
      stopShadowAudio();
      SH.phase = 'count'; SH.count = 3; SH.playing = null;
      redraw();
      clearInterval(countTimer);
      countTimer = setInterval(async () => {
        SH.count -= 1;
        const el = document.querySelector('#shCountNum');
        if (SH.count > 0) { if (el) el.textContent = String(SH.count); return; }
        clearInterval(countTimer); countTimer = null;
        SH.phase = 'speak';
        if (recorderSupport().ok) await startRec(); else redraw();
      }, 1000);
      return;
    }

    if (e.target.closest('#shRecStart')) { SH.phase = 'rec'; await startRec(); return; }
    if (e.target.closest('#shRecStop')) { await stopRec(); return; }
    if (e.target.closest('#shRecDiscard')) {
      if (SH.recUrl) { try { URL.revokeObjectURL(SH.recUrl); } catch (err) {} }
      SH.recUrl = null; SH.recMs = 0; SH.phase = 'idle'; SH.playing = null; redraw(); return;
    }
    if (e.target.closest('#shClear')) { stopShadowAudio(); SH.lineId = null; SH.phase = 'idle'; leaveShadowKeep(); redraw(); return; }

    if (e.target.closest('#shCompare')) {
      if (!SH.recUrl) return;
      stopShadowAudio();
      const token = ++SH.loopToken;
      SH.playing = 'tts'; setPlayingUI();
      await speakAsync(line.text, tts, { rate: SH.rate });
      if (SH.loopToken !== token) return;
      SH.playing = 'me'; setPlayingUI();
      const a2 = document.querySelector('#shAudio');
      if (a2) {
        a2.currentTime = 0;
        a2.onended = () => { if (SH.loopToken === token) { SH.playing = null; setPlayingUI(); } };
        try { await a2.play(); } catch (err) { SH.playing = null; setPlayingUI(); }
      }
      return;
    }

    if (e.target.closest('#shDone')) {
      if (SH._doneFor === line.id + today) { toast('이미 오늘 완료한 문장이에요.'); return; }
      SH._doneFor = line.id + today;
      if (!SH.doneIds.includes(line.id)) SH.doneIds.push(line.id);
      recordShadowing({ lang, lineId: line.id });
      toast('🎧 쉐도잉 완료! +10 XP');
      redraw();
    }
  });
  wrap.addEventListener('ended', () => { SH.playing = null; setPlayingUI(); }, true);

  return wrap;
}

function leaveShadowKeep() {
  clearInterval(countTimer); countTimer = null;
  clearInterval(recTimer); recTimer = null;
  if (SH.rec) { try { SH.rec.cancel(); } catch (e) {} SH.rec = null; }
  SH.recording = false;
  if (SH.recUrl) { try { URL.revokeObjectURL(SH.recUrl); } catch (e) {} SH.recUrl = null; }
  SH.phase = 'idle'; SH.playing = null;
}

/* ============================ LISTEN / MP3 ============================ */
let openTranscript = null;
function drawListen(ctx) {
  const { state } = ctx;
  const wrap = document.createElement('div');
  wrap.className = 'panel-body';
  wrap.innerHTML = `
    <div class="list-meta">기존 미니앱의 받아쓰기 MP3 4편(짧은 일상 독일어) · 속도를 0.6×~1.2×로 바꿔 듣고 따라 말해 보세요. 문장 단위 연습은 <b>🎧 쉐도잉</b> 탭에서.</div>
    <div class="pod-list">
      ${state.podcasts.map((p) => `
        <div class="card pod-card">
          <div class="pod-top"><span class="mini-chip">${esc(p.level)}</span><span class="small muted">${esc(p.meta)}</span></div>
          <div class="pod-title">${esc(p.title)}</div>
          <audio class="pod-audio" controls preload="none" src="${esc(p.audio)}"></audio>
          <div class="speed-row">
            ${[0.6, 0.75, 0.9, 1, 1.2].map((s) => `<button class="chip tiny ${s === 1 ? 'on' : ''}" data-speed="${s}">${s}×</button>`).join('')}
            <button class="chip tiny" data-transcript="${esc(p.id)}">${openTranscript === p.id ? '원문 숨기기' : '원문 보기'}</button>
          </div>
          ${openTranscript === p.id ? `<div class="pod-transcript"><div class="de">${esc(p.de)}</div><div class="ko">${esc(p.ko)}</div></div>` : ''}
        </div>`).join('')}
    </div>
    <p class="small muted center">쉐도잉: 원음을 1번 듣고 → 0.9×로 따라 말하기 → 같은 구간을 3번 반복.</p>
  `;
  wrap.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-speed]');
    if (sp) {
      const card = sp.closest('.pod-card');
      const audio = card.querySelector('audio');
      if (audio) audio.playbackRate = Number(sp.getAttribute('data-speed'));
      sp.parentElement.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', b === sp));
      return;
    }
    const tr = e.target.closest('[data-transcript]');
    if (tr) { const id = tr.getAttribute('data-transcript'); openTranscript = openTranscript === id ? null : id; wrap.replaceWith(drawListen(ctx)); }
  });
  return wrap;
}
