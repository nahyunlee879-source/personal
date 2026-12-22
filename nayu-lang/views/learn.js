import { esc, icon, pct, toast } from '../ui.js';
import { toggleLesson, activeLang } from '../store.js';
import { nextLesson } from './today.js';
import { langBarHtml, bindLangSwitch, langInfo, tracksForLang, sourcesForLang, defaultTrackId } from '../langs.js';
import { currentLevel, levelLabel, levelStats, roadmapHtml, setLevel } from '../curriculum.js';
import { render as renderGrammar } from './grammar.js';
import { renderPanel as renderPlayPanel, leavePlay } from './play.js';

let currentTrack = null;
let filterMode = 'all'; // all | todo | done
let currentFilterTrack = null;
let sub = 'lessons';    // lessons | grammar | play
let lastTabParam = null;

export function leave() {
  leavePlay();
}

export function render(ctx) {
  const { state, navigate, params } = ctx;
  const cur = activeLang(state);
  const info = langInfo(cur);
  const pTab = params.get('tab');
  if (pTab) {
    if (pTab !== lastTabParam) { sub = pTab === 'grammar' ? 'grammar' : pTab === 'play' ? 'play' : 'lessons'; lastTabParam = pTab; }
  } else if (lastTabParam) {
    // ?tab 없이 배우기 탭으로 들어오면 공식 레슨을 기본으로
    sub = 'lessons';
    lastTabParam = null;
  }

  const langTracksAll = tracksForLang(state, cur);
  const level = currentLevel(state, cur);
  const lvlRank = (t) => (t.level === level ? 0 : (t.level ? 1 : 2));
  const langTracks = (level === 'A0' || level === 'A0+') ? langTracksAll.slice().sort((a, b) => lvlRank(a) - lvlRank(b)) : langTracksAll;
  const requested = params.get('track');
  const trackId = (requested && langTracks.some((t) => t.id === requested)) ? requested
    : (currentTrack && langTracks.some((t) => t.id === currentTrack)) ? currentTrack
      : defaultTrackId(state, cur);
  const track = state.tracks.find((t) => t.id === trackId) || langTracks[0];
  const lvlStats = levelStats(state, cur, level);

  const root = document.createElement('div');
  root.className = 'view view-learn';

  if (sub === 'grammar') {
    root.innerHTML = `
      <section class="page-head">
        <span class="eyebrow">배우기 · 문법 랩</span>
        <h1>격변화와 어순을<br><em>표와 드릴</em>로.</h1>
        <p class="lede">치트시트로 표를 익히고, 드릴에서 틀리면 해당 카드가 오늘 복습 큐로 바로 들어가요.</p>
      </section>
      ${langBarHtml(state)}
      ${roadmapHtml(state, cur)}
      <div class="segmented sub-seg">
        <button data-learn-sub="lessons">공식 레슨</button>
        <button class="on" data-learn-sub="grammar">문법 · 격변화</button>
        <button data-learn-sub="play">🎮 드릴·읽기</button>
      </div>
      <div id="grammarWrap"></div>
    `;
    root.querySelector('#grammarWrap').appendChild(renderGrammar(ctx));
    wire(root, ctx);
    return root;
  }

  if (sub === 'play') {
    root.innerHTML = `
      <section class="page-head">
        <span class="eyebrow">배우기 · 드릴 놀이터</span>
        <h1>5분 스와이프·빈칸·<br><em>받아쓰기·병렬 읽기</em>.</h1>
        <p class="lede">Drops·Clozemaster·Babbel·Beelinguapp·Readle식 학습 루프를 카드·문장·FSRS 복습 큐와 연결했어요.</p>
      </section>
      ${langBarHtml(state)}
      <div class="segmented sub-seg">
        <button data-learn-sub="lessons">공식 레슨</button>
        <button data-learn-sub="grammar">문법 · 격변화</button>
        <button class="on" data-learn-sub="play">🎮 드릴·읽기</button>
      </div>
      <div id="playWrap"></div>
    `;
    root.querySelector('#playWrap').appendChild(renderPlayPanel(ctx));
    wire(root, ctx);
    return root;
  }

  if (currentTrack !== trackId) { currentTrack = trackId; filterMode = 'all'; }
  if (currentFilterTrack !== trackId) { currentFilterTrack = trackId; filterMode = 'all'; }

  const isDone = (no) => !!(state.lessonProgress[track.id + ':' + no] || {}).done;
  const doneCount = track.lessons.filter((l) => isDone(l.no)).length;
  const total = track.lessons.length;
  const nl = nextLesson(state, track.id);
  const rec = nl.lesson;
  const sources = sourcesForLang(state, cur).filter((s) => s.url);

  root.innerHTML = `
    <section class="page-head">
      <span class="eyebrow">배우기 · 공식 레슨 트래커</span>
      <h1>공식 무료 콘텐츠로<br><em>레슨 1개씩</em>.</h1>
      <p class="lede">콘텐츠는 복제하지 않고 공식 페이지 링크로 열어요. 여기서는 완료만 체크합니다.</p>
    </section>
    ${langBarHtml(state)}
    ${roadmapHtml(state, cur)}
    <div class="segmented sub-seg">
      <button class="on" data-learn-sub="lessons">공식 레슨</button>
      <button data-learn-sub="grammar">문법 · 격변화</button>
      <button data-learn-sub="play">🎮 드릴·읽기</button>
    </div>

    ${(level === 'A0' || level === 'A0+') ? `
    <section class="card a0-first-card" id="a0FirstCard">
      <h2 class="card-title">A0 첫걸음 · 기초 드릴 <span class="mini-chip domain">${esc(info.short)} · ${esc(level)}</span></h2>
      <p class="small muted">${cur === 'de'
        ? '독일어를 처음 시작할 때 꼭 필요한 발음 규칙·인칭·sein(이다)을 먼저 익혀요. 틀린 문제는 A0 카드가 오늘 복습 큐로 들어가요.'
        : `${esc(info.name)} A0 카드와 첫 문장부터 시작해요. 문법 첫걸음 드릴은 독일어(DE)에서 쓸 수 있어요.`}</p>
      <div class="a0-first-grid">
        ${cur === 'de' ? `
        <button class="a0-step" data-go="#/learn?tab=grammar&a0=1"><b>🔤 움라우트 읽기</b><small>ä · ö · ü · ß · ch · sch</small></button>
        <button class="a0-step" data-go="#/learn?tab=grammar&a0=1"><b>🧑 ich / du / Sie</b><small>인칭대명사 구분</small></button>
        <button class="a0-step" data-go="#/learn?tab=grammar&a0=1"><b>🌱 sein (이다)</b><small>ich bin · du bist · er ist</small></button>
        <button class="a0-step" data-go="#/learn?tab=grammar&a0=drill"><b>⓪ A0 첫걸음 드릴</b><small>14문제 · 오답→복습 환류</small></button>` : `
        <button class="a0-step" data-go="#/library?tab=words&cefr=A0"><b>🃏 ${esc(info.name)} A0 단어 카드</b><small>${lvlStats.studied}/${lvlStats.cards}장 학습</small></button>
        <button class="a0-step" data-go="#/library?tab=sentences"><b>✏️ A0 첫 문장</b><small>초단문 문장 카드</small></button>`}
      </div>
    </section>` : ''}

    <div class="seg-scroll" role="tablist">
      ${langTracks.map((t) => {
        const dn = t.lessons.filter((l) => (state.lessonProgress[t.id + ':' + l.no] || {}).done).length;
        return `<button class="seg-btn ${t.id === track.id ? 'on' : ''}" data-go="#/learn?track=${encodeURIComponent(t.id)}">
          <span class="seg-title">${esc(t.title)}</span><span class="seg-sub">${dn}/${t.lessons.length}</span></button>`;
      }).join('')}
    </div>

    ${track ? `
    <section class="card track-head">
      <div class="track-head-top">
        <div>
          <h2 class="card-title">${esc(track.title)} <span class="mini-chip domain">${esc(info.short)}</span></h2>
          <p class="small muted">${esc(track.subtitle || '')}</p>
        </div>
        <span class="big-pct">${pct(doneCount, total)}%</span>
      </div>
      <div class="bar"><i style="width:${pct(doneCount, total)}%"></i></div>
      <div class="progress-line"><span>${doneCount} / ${total} 완료</span><span>남은 ${total - doneCount}</span></div>

      ${rec ? `
      <div class="next-lesson">
        <div class="next-label">오늘의 추천 레슨</div>
        <div class="next-title">${String(rec.no).padStart(2, '0')} · ${esc(rec.title)}</div>
        <div class="small muted">${esc(lessonSub(track, rec))}</div>
        <div class="btn-row">
          ${rec.url && rec.url.startsWith('#') ? `<button class="btn sm soft" data-go="${esc(rec.url)}">표현 보기</button>` : rec.url ? `<a class="btn sm primary" href="${esc(rec.url)}" target="_blank" rel="noopener noreferrer">공식 페이지 열기 ${icon('ext')}</a>` : ''}
          <button class="btn sm soft" data-toggle="${rec.no}" data-done="0">완료 체크</button>
        </div>
      </div>` : `<div class="next-lesson done"><div class="next-label">완주!</div><div class="next-title">이 트랙의 모든 레슨을 체크했어요.</div></div>`}
    </section>

    <div class="filter-row">
      <button class="chip ${filterMode === 'all' ? 'on' : ''}" data-filter="all">전체</button>
      <button class="chip ${filterMode === 'todo' ? 'on' : ''}" data-filter="todo">안 한 것</button>
      <button class="chip ${filterMode === 'done' ? 'on' : ''}" data-filter="done">완료</button>
    </div>

    <div class="lesson-list" id="lessonList">
      ${renderLessons(track, state, isDone, filterMode, rec ? rec.no : null)}
    </div>` : `<div class="empty-card">이 언어의 레슨 트랙이 아직 없어요.</div>`}

    <section class="card source-card">
      <h3 class="card-title small-title">${esc(info.name)} 공식 무료 리소스 <span class="mini-chip">${sources.length}곳</span></h3>
      <p class="small muted">공식 사이트로 바로 열려요. 본문은 복제하지 않고 링크만 연결합니다.</p>
      <div class="source-list">
        ${sources.map((s) => `
          <a class="source-row" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">
            <span class="source-ico">${icon('ext')}</span>
            <span class="source-main"><b>${esc(s.title)}</b><small>${esc(s.level || '')} · ${esc(s.type || 'link')}</small></span>
          </a>`).join('')}
      </div>
      ${cur === 'de' ? `
      <h3 class="card-title small-title" style="margin-top:12px">보충: 문법·주제별 무료 연습</h3>
      <div class="btn-row">
        <a class="btn sm ghost" href="https://www.goethe.de/dfd" target="_blank" rel="noopener noreferrer">Goethe „Deutsch für dich“ ${icon('ext')}</a>
        <a class="btn sm ghost" href="https://www.vhs-lernportal.de/wws/kursangebot-lernende.php" target="_blank" rel="noopener noreferrer">vhs-Lernportal 전체 ${icon('ext')}</a>
        <a class="btn sm ghost" href="https://learngerman.dw.com/en/overview" target="_blank" rel="noopener noreferrer">DW Learn German ${icon('ext')}</a>
      </div>` : ''}
      ${cur === 'en' ? `<div class="btn-row"><button class="btn sm ghost" data-go="#/speak?tab=out">외주 영어 30문장 열기 →</button></div>` : ''}
    </section>
  `;

  wire(root, ctx);
  return root;
}

function lessonSub(track, l) {
  if (track.id === 'track_nicos_a1') return [l.topic, l.grammar].filter(Boolean).join(' · ');
  if (track.id === 'track_vhs_a1') return `${l.ko || ''} — ${l.topics || ''}${l.grammar ? ' · ' + l.grammar : ''}`;
  if (l.series) return `${l.level || ''} · ${l.topic || ''}`;
  if (l.count && !l.ko && !l.topic) return `${l.count}문장`;
  return [l.level, l.ko, l.topic].filter(Boolean).join(' · ');
}

function wire(root, ctx) {
  bindLangSwitch(root, ctx);
  root.addEventListener('click', (e) => {
    const lvBtn = e.target.closest('[data-level-set]');
    if (lvBtn) {
      const next = lvBtn.getAttribute('data-level-set');
      if (next !== currentLevel(ctx.state, activeLang(ctx.state)) && setLevel(activeLang(ctx.state), next)) {
        currentTrack = null;
        toast(`학습 단계: ${next} ${levelLabel(next).replace(next, '').trim()}로 이동!`);
        ctx.refresh();
      }
      return;
    }
    const subBtn = e.target.closest('[data-learn-sub]');
    if (subBtn) {
      const prevSub = sub;
      sub = subBtn.getAttribute('data-learn-sub');
      lastTabParam = null;
      if (prevSub === 'play' && sub !== 'play') leavePlay();
      if (location.hash.startsWith('#/learn?tab=grammar') || location.hash.startsWith('#/learn?tab=play')) history.replaceState(null, '', '#/learn');
      ctx.refresh();
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); ctx.navigate(go.getAttribute('data-go')); return; }
    const f = e.target.closest('[data-filter]');
    if (f) {
      filterMode = f.getAttribute('data-filter');
      root.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('on', b === f));
      const track = ctx.state.tracks.find((t) => t.id === currentTrack);
      const nl = nextLesson(ctx.state, currentTrack);
      const list = root.querySelector('#lessonList');
      if (list && track) {
        const isDone = (no) => !!(ctx.state.lessonProgress[track.id + ':' + no] || {}).done;
        list.innerHTML = renderLessons(track, ctx.state, isDone, filterMode, nl && nl.lesson ? nl.lesson.no : null);
      }
      return;
    }
    const t = e.target.closest('[data-toggle]');
    if (t) {
      const no = Number(t.getAttribute('data-toggle'));
      const track = ctx.state.tracks.find((x) => x.id === currentTrack);
      if (!track) return;
      const cur = !!(ctx.state.lessonProgress[track.id + ':' + no] || {}).done;
      toggleLesson(track.id, no, !cur);
      if (!cur) toast('레슨 완료 체크! +15 XP');
      ctx.refresh();
    }
  });
}

function renderLessons(track, state, isDone, filterMode, recNo) {
  let chapters = [];
  if (track.id === 'track_nicos_a1') {
    for (const l of track.lessons) {
      let ch = chapters.find((c) => c.name === l.chapter);
      if (!ch) { ch = { name: l.chapter, items: [] }; chapters.push(ch); }
      ch.items.push(l);
    }
  } else if (track.id === 'track_en_official') {
    for (const l of track.lessons) {
      let ch = chapters.find((c) => c.name === l.series);
      if (!ch) { ch = { name: l.series, items: [] }; chapters.push(ch); }
      ch.items.push(l);
    }
  } else chapters = [{ name: '', items: track.lessons }];

  const parts = [];
  let shown = 0;
  for (const ch of chapters) {
    const items = ch.items.filter((l) => {
      const d = isDone(l.no);
      return filterMode === 'all' || (filterMode === 'done' && d) || (filterMode === 'todo' && !d);
    });
    if (!items.length) continue;
    shown += items.length;
    parts.push(`<div class="chapter-block">${ch.name ? `<div class="chapter-title">${esc(ch.name)}</div>` : ''}${items.map((l) => {
      const done = isDone(l.no);
      const isRec = l.no === recNo;
      const ext = l.url && !String(l.url).startsWith('#');
      return `
        <div class="lesson-row ${done ? 'done' : ''} ${isRec ? 'rec' : ''}" data-row="${l.no}">
          <button class="check ${done ? 'on' : ''}" data-toggle="${l.no}" data-done="${done ? 1 : 0}" aria-label="완료 체크 ${l.no}">${done ? icon('check') : ''}</button>
          <div class="lesson-main">
            <div class="lesson-title"><span class="lesson-no">${String(l.no).padStart(2, '0')}</span> ${esc(l.title)} ${isRec ? '<span class="badge badge-accent">추천</span>' : ''}</div>
            <div class="lesson-sub">${esc(lessonSub(track, l))}</div>
          </div>
          ${ext ? `<a class="lesson-ext" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" aria-label="공식 페이지 열기">${icon('ext')}</a>` : l.url && String(l.url).startsWith('#') ? `<button class="lesson-ext" data-go="${esc(l.url)}" aria-label="표현 보기">${icon('play')}</button>` : ''}
        </div>`;
    }).join('')}</div>`);
  }
  return shown ? parts.join('') : '<div class="empty-card">조건에 맞는 레슨이 없어요.</div>';
}
