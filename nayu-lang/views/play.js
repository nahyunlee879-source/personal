/* ============================================================
 * views/play.js — v2.2 드릴 놀이터 컨테이너
 * ------------------------------------------------------------
 *  - 4개 벤치마크 킬러 드릴을 한 화면에서: 👆 스와이프 미니게임(Drops) · 🧩 문맥 빈칸(Clozemaster)
 *    · 🎧 받아쓰기(Babbel/Busuu) · 📖 병렬 읽기 리더(Beelinguapp/Readle)
 *  - 전체 화면 라우트: #/play?tab=drops|cloze|dictation|reader
 *  - 배우기 탭의 ‘🎮 드릴·읽기’ 서브탭에서는 renderPanel(ctx)로 임베드
 * ============================================================ */
import { esc } from '../ui.js';
import { activeLang } from '../store.js';
import { langBarHtml, bindLangSwitch, langInfo } from '../langs.js';
import * as drops from './drops.js';
import * as cloze from './cloze.js';
import * as dictation from './dictation.js';
import * as reader from './reader.js';

const SUB_TABS = [
  ['drops', '👆 스와이프', '5분 · Drops식'],
  ['cloze', '🧩 문맥 빈칸', 'Clozemaster식'],
  ['dictation', '🎧 받아쓰기', 'Babbel/Busuu식'],
  ['reader', '📖 병렬 읽기', 'Beelinguapp/Readle식']
];
const VALID = SUB_TABS.map((t) => t[0]);

let tab = 'drops';
let lastParam = null;
let lastStoryParam = null;

export function leavePlay() {
  drops.leaveDrops();
  dictation.leaveDictation();
  cloze.leaveCloze();
  reader.leaveReader();
}
/** app.js 라우터가 화면 이탈 시 호출하는 이름 */
export const leave = leavePlay;

function cleanupTab(prev) {
  if (prev === 'drops') drops.leaveDrops();
  else if (prev === 'dictation') dictation.leaveDictation();
  else if (prev === 'cloze') cloze.leaveCloze();
  else if (prev === 'reader') reader.leaveReader();
}

function syncTab(ctx) {
  const p = ctx.params ? ctx.params.get('tab') : null;
  if (p && VALID.includes(p) && p !== lastParam) {
    const prev = tab;
    if (prev !== p) cleanupTab(prev);
    tab = p; lastParam = p;
  }
  const story = ctx.params ? ctx.params.get('story') : null;
  if (story && story !== lastStoryParam) { lastStoryParam = story; reader.resetReader(); reader.openStory(story); }
}

export function getPlayTab() { return tab; }

function tabsHtml(state) {
  const lang = activeLang(state);
  const nStories = ((state.reader && state.reader.stories) || []).filter((s) => s.lang === lang).length;
  return SUB_TABS.map(([id, label, sub]) => `
    <button class="seg-btn play-tab ${tab === id ? 'on' : ''}" data-play-tab="${id}">
      <span class="seg-title">${esc(label)}</span>
      <span class="seg-sub">${id === 'reader' ? `${nStories}편 · ${esc(sub)}` : esc(sub)}</span>
    </button>`).join('');
}

function renderSubview(ctx) {
  if (tab === 'cloze') return cloze.render(ctx);
  if (tab === 'dictation') return dictation.render(ctx);
  if (tab === 'reader') return reader.render(ctx);
  return drops.render(ctx);
}

function wireTabs(root, ctx, embedded) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-play-tab]');
    if (!b) return;
    const next = b.getAttribute('data-play-tab');
    if (!VALID.includes(next) || next === tab) return;
    cleanupTab(tab);
    tab = next;
    lastParam = next;
    if (!embedded) { try { history.replaceState(null, '', '#/play?tab=' + next); } catch (err) {} }
    ctx.refresh();
  });
}

function fillBody(root, ctx) {
  const body = root.querySelector('#playBody');
  if (body) {
    body.innerHTML = '';
    body.appendChild(renderSubview(ctx));
  }
}

/** 독립 화면 (#/play) */
export function render(ctx) {
  const { state } = ctx;
  syncTab(ctx);
  const lang = activeLang(state);
  const info = langInfo(lang);
  const root = document.createElement('div');
  root.className = 'view view-play';
  root.innerHTML = `
    <section class="page-head">
      <span class="eyebrow">드릴 놀이터 · v2.2 벤치마크 킬러 기능</span>
      <h1>5분 스와이프 · 빈칸 ·<br><em>받아쓰기 · 병렬 읽기</em>.</h1>
      <p class="lede">Drops·Clozemaster·Babbel·Beelinguapp·Readle에서 검증된 학습 루프를 카드 677장·문장 120장·FSRS 복습 큐와 연결했어요.</p>
    </section>
    ${langBarHtml(state)}
    <div class="seg-scroll tabs-scroll play-tabs" role="tablist" aria-label="드릴 선택">${tabsHtml(state)}</div>
    <div id="playBody" class="play-wrap play-${tab}"></div>
  `;
  bindLangSwitch(root, ctx);
  wireTabs(root, ctx, false);
  fillBody(root, ctx);
  return root;
}

/** 배우기 탭 임베드용 패널 */
export function renderPanel(ctx) {
  const { state } = ctx;
  const lang = activeLang(state);
  const root = document.createElement('div');
  root.className = 'panel-body play-panel';
  root.innerHTML = `
    <div class="list-meta">🎮 ${esc(langInfo(lang).name)} — 현재 단계에 맞는 스와이프·문맥 빈칸·받아쓰기·병렬 읽기를 한곳에서.</div>
    <div class="seg-scroll play-tabs" role="tablist" aria-label="드릴 선택">${tabsHtml(state)}</div>
    <div id="playBody" class="play-wrap play-${tab}"></div>
  `;
  wireTabs(root, ctx, true);
  fillBody(root, ctx);
  return root;
}
