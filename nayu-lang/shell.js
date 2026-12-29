/* ============================================================
 * shell.js — v3.0 데스크톱 3단 셸 (좌측 내비 레일 + 우측 To-Do 사이드바)
 * ------------------------------------------------------------
 *  - ≥901px: 왼쪽 레일(#rail) + 중앙 학습 공간(#view) + 오른쪽 To-Do(#todoSide)
 *  - ≤900px: 레일·사이드바는 숨기고 기존 하단 플로팅 독(#tabbar)만 보인다
 *  - To-Do: 오늘의 10분 체크리스트 0/3 · 이번 주 공부 시간 원형 링 / 16시간 ·
 *           중요한 일정 D-day · 복습 대기/연속일 · 작동 중인 타이머
 * ============================================================ */
import { esc, icon, toast } from './ui.js';
import { activeLang, dueCounts } from './store.js';
import { todayKey } from './fsrs.js';
import { checklist, routineWeek, getGoalDates, ddayLabel, toggleManualCheck, stopTimer, cancelTimer, formatClock, timerElapsedMs, normalizeRoutine, catInfo } from './routine.js';
import { langInfo } from './langs.js';
import { currentLevel } from './curriculum.js';
import { characterImg } from './character.js';

export const TABS = [
  ['today', '오늘', '#/today'],
  ['learn', '배우기', '#/learn'],
  ['library', '보관함', '#/library'],
  ['speak', '말하기', '#/speak'],
  ['me', '나', '#/me']
];

const MORE = [
  ['session10', '⏱', '표준 세션 10분', '#/session?mode=10'],
  ['session3', '⚡', '바쁜 날 3분', '#/session?mode=3'],
  ['roadmap', '🗺', '경로 지도', '#/roadmap'],
  ['weak', '🔁', '오답 보충', '#/weak'],
  ['order', '🧩', '어순 빌더', '#/order'],
  ['tdaf', '🇩🇪', 'TestDaF 15M', '#/tdaf']
];

/** 라우트 이름 → 레일/탭에서 강조할 상위 이름 */
export function railActiveName(routeName) {
  if (routeName === 'play' || routeName === 'roadmap' || routeName === 'order' || routeName === 'tdaf') return 'learn';
  if (routeName === 'session' || routeName === 'weak' || routeName === 'review') return 'today';
  return TABS.some((t) => t[0] === routeName) ? routeName : 'today';
}

export function railHtml(state) {
  const streak = (state.profile && state.profile.streak) || 0;
  return `
    <a class="rail-brand" href="#/today" aria-label="NAYU Lang 홈">
      <span class="rail-lua">${characterImg({ mood: 'idle', item: (state.gamification && state.gamification.equippedItem) || 'moon_beret', size: 44 })}</span>
      <span class="rail-word">NAYU</span>
    </a>
    <nav class="rail-nav" aria-label="주요 메뉴">
      ${TABS.map(([id, label, hash]) => `
        <a class="rail-item" data-railname="${id}" href="${hash}">
          <span class="rail-ico">${icon(id)}</span><span class="rail-label">${label}</span>
        </a>`).join('')}
    </nav>
    <div class="rail-sep" aria-hidden="true"></div>
    <nav class="rail-more" aria-label="학습 메뉴">
      ${MORE.map(([id, ico, label, hash]) => `
        <a class="rail-sub" data-railmore="${id}" href="${hash}" title="${esc(label)}">
          <span class="rail-sub-ico" aria-hidden="true">${ico}</span><span class="rail-sub-label">${esc(label)}</span>
        </a>`).join('')}
    </nav>
    <div class="rail-foot" title="연속 학습일">🔥 <b>${streak}</b><small>일</small></div>
  `;
}

export function sidebarHtml(state, today = todayKey()) {
  const lang = activeLang(state);
  const info = langInfo(lang);
  const cl = checklist(state, today, lang);
  const rw = routineWeek(state, today);
  const goals = getGoalDates(state, lang);
  const dc = dueCounts(state, today, lang, currentLevel(state, lang));
  const streak = (state.profile && state.profile.streak) || 0;
  const r = normalizeRoutine(state.routine);
  const timer = r.activeTimer;
  const hm = (min) => {
    const m = Math.round(Number(min) || 0);
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  };
  return `
    <div class="todo-script">To-Do</div>
    <section class="todo-card todo-check" aria-label="오늘의 10분 체크리스트">
      <div class="todo-head-row">
        <h2 class="todo-title">오늘의 10분</h2>
        <span class="todo-count ${cl.done === cl.total ? 'all' : ''}">${cl.done}/${cl.total}</span>
      </div>
      <p class="small muted todo-note">10분은 입구예요. 본공부는 주 16시간 루틴이 맡아요.</p>
      <ul class="todo-list">
        ${cl.items.map((it) => `
          <li class="todo-item ${it.done ? 'done' : ''}">
            <button class="todo-tick" data-todo-tick="${it.id}" aria-label="${esc(it.title)} 완료로 표시" aria-pressed="${it.done}">✓</button>
            <button class="todo-go" data-go="${it.hash}" aria-label="${esc(it.title)} 하러 가기">
              <span class="todo-go-main"><b>${esc(it.title)}</b><small>${it.done ? (it.auto ? '완료 ✓' : '완료로 표시됨') : esc(it.sub)}</small></span>
              <span class="todo-arrow" aria-hidden="true">›</span>
            </button>
          </li>`).join('')}
      </ul>
    </section>

    <section class="todo-card todo-ring-card" aria-label="이번 주 공부 시간">
      <div class="week-ring" style="--p:${rw.pct}" role="img" aria-label="이번 주 공부 시간 ${rw.pct}% — ${hm(rw.totalMin)} / ${rw.goalH}시간">
        <div class="week-ring-in">
          <b>${rw.pct}%</b>
          <span>${hm(rw.totalMin)}</span>
          <small>이번 주 / ${rw.goalH}시간</small>
        </div>
      </div>
      <p class="small muted center todo-note">주 6일 × 2시간 40분 · 앱 시간 포함</p>
      ${timer ? `
      <div class="todo-timer">
        <span class="rt-dot" aria-hidden="true"></span>
        <span class="todo-timer-main">${catInfo(timer.cat).icon} ${esc(catInfo(timer.cat).short)}</span>
        <span class="todo-timer-clock" data-timer-clock>${formatClock(timerElapsedMs(r, Date.now()))}</span>
        <button class="btn xs primary" data-timer-stop>정지</button>
      </div>` : ''}
    </section>

    <section class="todo-card todo-dday-card" aria-label="중요한 일정">
      <p class="todo-cap">중요한 일정</p>
      <p class="todo-dday-row"><a href="#/roadmap"><b>${esc(info.short)} A1 완료</b> <span class="dday-pill">${ddayLabel(goals.a1, today)}</span> <span class="muted">${esc(goals.a1)}</span></a></p>
      <p class="todo-dday-row"><a href="#/roadmap"><b>${esc(info.short)} C1 도전</b> <span class="dday-pill soft">${ddayLabel(goals.c1, today)}</span> <span class="muted">${esc(goals.c1)}</span></a></p>
      <p class="todo-dday-meta">복습 대기 <b>${dc.totalDue}장</b> · 연속 <b>${streak}일</b></p>
    </section>
  `;
}

/** 레일·사이드바를 현재 상태로 다시 그린다 */
export function mountShell(state, activeName) {
  const rail = document.getElementById('rail');
  const side = document.getElementById('todoSide');
  if (rail) {
    rail.innerHTML = railHtml(state);
    rail.querySelectorAll('[data-railname]').forEach((a) => {
      const on = a.getAttribute('data-railname') === activeName;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  if (side) side.innerHTML = sidebarHtml(state);
}

/** 1초마다 타이머 표시 갱신 — state.routine.activeTimer 기준 */
export function tickTimerClocks() {
  const els = document.querySelectorAll('[data-timer-clock]');
  if (!els.length) return;
  const cache = window.__nayuGetState ? window.__nayuGetState() : null;
  if (!cache) return;
  const r = normalizeRoutine(cache.routine);
  if (!r.activeTimer) return;
  const txt = formatClock(timerElapsedMs(r, Date.now()));
  els.forEach((el) => { if (el.textContent !== txt) el.textContent = txt; });
}

/** 셸(레일·사이드바) 클릭 위임 — 앱 시작 시 1회 */
export function bindShell({ navigate, refresh }) {
  const attach = (root) => {
    if (!root || root.__nayuBound) return;
    root.__nayuBound = true;
    root.addEventListener('click', (e) => {
      const go = e.target.closest('[data-go]');
      if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); return; }
      const tick = e.target.closest('[data-todo-tick]');
      if (tick) {
        const id = tick.getAttribute('data-todo-tick');
        const on = toggleManualCheck(id);
        if (on != null) toast(on ? '체크 ✓ — 나중에 실제로 해도 자동 완료돼요' : '체크 해제');
        refresh();
        return;
      }
      if (e.target.closest('[data-timer-stop]')) {
        const res = stopTimer();
        if (res && res.log) toast(`⏱ ${catInfo(res.log.cat).short} ${res.log.minutes}분 기록 완료`);
        else if (res && res.tooShort) toast('20초 미만이라 기록하지 않았어요', { warn: true });
        refresh();
        return;
      }
    });
  };
  attach(document.getElementById('rail'));
  attach(document.getElementById('todoSide'));
}
