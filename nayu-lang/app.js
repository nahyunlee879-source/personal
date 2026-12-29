/* ============================================================
 * app.js — NAYU Lang v3.0 엔트리 (라우터 · 셸 · 테마 · SW 등록)
 * ------------------------------------------------------------
 *  v3.0 DeutschAtelier Edition:
 *   - 3단 대시보드(좌 레일 · 중앙 학습 · 우 To-Do) + 모바일 하단 독
 *   - 닫힌 학습 루프 세션(#/session?mode=10|3) · 경로 지도(#/roadmap) ·
 *     오답 보충(#/weak) · 어순 빌더(#/order) 라우트 추가
 * ============================================================ */
import { initStore, getState, getSeed, commit, subscribe } from './store.js';
import { todayKey } from './fsrs.js';
import { icon, toast, esc, stopSpeak } from './ui.js';
import * as todayView from './views/today.js';
import * as reviewView from './views/review.js';
import * as learnView from './views/learn.js';
import * as libraryView from './views/library.js';
import * as speakView from './views/speak.js';
import * as playView from './views/play.js';
import * as meView from './views/me.js';
import * as sessionView from './views/session.js';
import * as roadmapView from './views/roadmap.js';
import * as weakView from './views/weak.js';
import * as orderView from './views/order.js';
import * as tdafView from './views/tdaf.js';
import { mountShell, bindShell, railActiveName, tickTimerClocks } from './shell.js';

const VIEWS = {
  today: todayView, review: reviewView, learn: learnView, library: libraryView, speak: speakView, play: playView, me: meView,
  session: sessionView, roadmap: roadmapView, weak: weakView, order: orderView, tdaf: tdafView
};
const THEMES = ['coquette', 'butter', 'pixel', 'glass', 'pastel', 'editorial'];
const THEME_LABEL = { coquette: '코게트 파스텔', butter: '버터크림', pixel: '픽셀 RPG', glass: '다크 글래스', pastel: '파스텔 카드', editorial: '미니멀 에디토리얼' };
const THEME_COLOR = { coquette: '#fdf8f5', butter: '#fdf8f0', pixel: '#1a162b', glass: '#12101c', pastel: '#fbf7f6', editorial: '#f6f2ea' };
const DEFAULT_THEME = 'coquette';
const TABS = [
  ['today', '오늘', '#/today'],
  ['learn', '배우기', '#/learn'],
  ['library', '보관함', '#/library'],
  ['speak', '말하기', '#/speak'],
  ['me', '나', '#/me']
];

let state, seed;
let currentSeg = null;
let currentViewName = null;
let deferredInstall = null;

function parseHash() {
  const raw = (location.hash || '#/today').replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const segs = pathPart.split('/').filter(Boolean);
  const name = VIEWS[segs[0]] ? segs[0] : 'today';
  const params = new URLSearchParams(queryPart || '');
  if (name === 'speak' && segs[1] === 'run' && segs[2]) params.set('run', decodeURIComponent(segs[2]));
  if (name === 'learn' && segs[1]) params.set('track', decodeURIComponent(segs[1]));
  if (name === 'play' && segs[1]) params.set('tab', decodeURIComponent(segs[1]));
  return { name, segs, params, key: raw || 'today' };
}

function navigate(hash) {
  if (location.hash === hash) renderRoute();
  else location.hash = hash;
}

function refresh() { renderRoute(); }

function applyTheme(st) {
  const theme = (st && st.profile && st.profile.settings && st.profile.settings.theme) || DEFAULT_THEME;
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLOR[theme] || THEME_COLOR[DEFAULT_THEME]);
}

function renderRoute() {
  const route = parseHash();
  state = getState();
  applyTheme(state);

  if (currentViewName && currentViewName !== route.name && VIEWS[currentViewName].leave) {
    try { VIEWS[currentViewName].leave(); } catch (e) { console.warn(e); }
  }
  if (currentViewName !== 'review' && currentViewName !== null && typeof reviewView.resetReviewSession === 'function') reviewView.resetReviewSession();
  if (route.name !== 'speak') stopSpeak();

  currentViewName = route.name;
  currentSeg = route.segs[0];

  const ctx = { state, seed, params: route.params, navigate, refresh, route };
  const view = VIEWS[route.name];
  const main = document.getElementById('view');
  main.innerHTML = '';
  let node;
  try {
    node = view.render(ctx);
  } catch (e) {
    console.error('render error', e);
    node = document.createElement('div');
    node.className = 'view';
    node.innerHTML = `<div class="empty-card"><b>화면을 그리다 문제가 생겼어요.</b><br><span class="small muted">${esc(e.message || e)}</span><br><button class="btn sm soft" onclick="location.hash='#/today';location.reload()">홈으로</button></div>`;
  }
  if (node) main.appendChild(node);
  main.scrollTop = 0;
  window.scrollTo(0, 0);
  const activeName = railActiveName(route.name);
  updateTabbar(activeName);
  mountShell(getState(), activeName);
  updateTopbarDate();
  document.body.dataset.view = route.name;
  tickTimerClocks();
}

function updateTabbar(activeName) {
  document.querySelectorAll('#tabbar [data-tabname]').forEach((b) => {
    const on = b.getAttribute('data-tabname') === activeName;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}

function updateTopbarDate() {
  const el = document.getElementById('topDate');
  if (el) {
    const [y, m, d] = todayKey().split('-').map(Number);
    const wd = ['일', '월', '화', '수', '목', '금', '토'][new Date(y, m - 1, d).getDay()];
    el.textContent = `${m}월 ${d}일 ${wd}요일`;
  }
  const dot = document.getElementById('netDot');
  if (dot) dot.classList.toggle('off', !navigator.onLine);
}

function buildShell() {
  document.getElementById('tabbar').innerHTML = TABS.map(([id, label, hash]) => `
    <a class="tab" href="${hash}" data-tabname="${id}">
      <span class="tab-icon">${icon(id)}</span><span class="tab-label">${label}</span>
    </a>`).join('') + `<span class="dock-lua" aria-hidden="true"><img src="./assets/lua_butter/lua_idle.png" alt="" width="34" height="34" draggable="false"></span>`;

  document.getElementById('themeBtn').innerHTML = icon('theme');
  document.getElementById('brandBtn').addEventListener('click', () => navigate('#/today'));
  document.getElementById('themeBtn').addEventListener('click', () => {
    const cur = state.profile.settings.theme || DEFAULT_THEME;
    const next = THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length];
    commit((st) => { st.profile.settings.theme = next; });
    toast('테마: ' + THEME_LABEL[next]);
    renderRoute();
  });
  const installBtn = document.getElementById('installBtn');
  installBtn.addEventListener('click', async () => {
    if (!deferredInstall) {
      toast('iPhone Safari: 공유 → 홈 화면에 추가', { ms: 3000 });
      return;
    }
    deferredInstall.prompt();
    try { await deferredInstall.userChoice; } catch (e) {}
    deferredInstall = null;
    installBtn.hidden = true;
  });
  window.addEventListener('online', updateTopbarDate);
  window.addEventListener('offline', () => { updateTopbarDate(); toast('오프라인 모드 — 캐시된 앱으로 계속 공부해요', { warn: true }); });
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e;
    installBtn.hidden = false;
  });
  // v3.0: 레일 · To-Do 사이드바 클릭 위임 + 1초 타이머 시계
  bindShell({ navigate, refresh });
  window.__nayuGetState = getState;
  setInterval(tickTimerClocks, 1000);
}

async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (location.protocol !== 'https:' && !isLocal) {
    console.info('SW는 HTTPS 또는 localhost에서만 등록돼요.');
    return;
  }
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          toast('새 버전이 준비됐어요. 새로고침하면 적용돼요.', { ms: 3600 });
        }
      });
    });
  } catch (e) {
    console.warn('SW 등록 실패', e);
  }
}

async function boot() {
  buildShell();
  try {
    const r = await initStore();
    state = r.state; seed = r.seed;
  } catch (e) {
    console.error('init failed', e);
    document.getElementById('view').innerHTML = `<div class="view"><div class="empty-card"><b>앱을 불러오지 못했어요.</b><br><span class="small muted">${esc(e.message || e)}</span><br><span class="small muted">정적 서버로 열었는지 확인하세요: <code>python3 -m http.server 8787 -d lang-pwa</code></span></div></div>`;
    return;
  }
  // 구독: 상태가 바뀌면 테마만 즉시 반영 (화면 갱신은 각 뷰가 refresh 호출)
  subscribe(() => applyTheme(getState()));
  applyTheme(state);
  window.addEventListener('hashchange', renderRoute);
  if (!location.hash) location.replace('#/today');
  renderRoute();
  registerSW();
}

boot();
