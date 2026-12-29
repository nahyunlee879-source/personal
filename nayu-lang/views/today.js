import { fmtDay, esc, icon, pct, articleClass, toast, speak, posLabel } from '../ui.js';
import { dueCounts, ensureDaily, ensureLangDaily, weeklyReport, claimQuest, questsForDay, syncStreak, levelForXp, activeLang, setDailyGoal, toggleMilestone, recordShadowing } from '../store.js';
import { todayKey, isDue, isMistakeToday, parseDayKey } from '../fsrs.js';
import { characterImg, luaLine } from '../character.js';
import { currentLevel, levelLabel, levelStats, recommendScenario, roadmapHtml, setLevel } from '../curriculum.js';
import { langBarHtml, bindLangSwitch, langInfo, defaultTrackId, ttsLang } from '../langs.js';
import { weeklyPlan, milestoneList, GOAL_MIN_OPTIONS } from '../planner.js';
import {
  ROUTINE_CATS, routineWeek, normalizeRoutine, checklist, toggleManualCheck, getGoalDates, ddayLabel,
  addRoutineLog, deleteRoutineLog, startTimer, stopTimer, cancelTimer, fmtHM, formatClock, timerElapsedMs,
  catInfo, setRoutineStart, musterInsights, DAY_GOAL_MIN
} from '../routine.js';
import { anchorHtml, anchorSet } from '../anchors.js';

const GOAL_LABEL = { work_holiday: '워홀', study: '유학', freelance: '외주', general: '일반' };

/** v3.0: 오늘의 문장 카드 상태 (날짜가 바뀌면 초기화) */
let sentState = { day: null, hidden: true, said: false };

export function todayScenario(state, lang = null, level = null) {
  const cur = lang || state.profile.lang || 'de';
  const lv = level || currentLevel(state, cur);
  const sc = recommendScenario(state, cur, lv);
  return sc || (state.scenarios[0] || null);
}

export function nextLesson(state, trackId) {
  const tid = trackId || defaultTrackId(state, state.profile.lang || 'de') || 'track_nicos_a1';
  const track = state.tracks.find((t) => t.id === tid) || state.tracks[0];
  if (!track) return null;
  const next = track.lessons.find((l) => !(state.lessonProgress[track.id + ':' + l.no] || {}).done);
  return { track, lesson: next || null, doneCount: track.lessons.filter((l) => (state.lessonProgress[track.id + ':' + l.no] || {}).done).length };
}

/** 오늘의 문장 1장 (날짜 시드로 결정적 선택) */
export function sentenceOfDay(state, lang, today) {
  const pool = (state.sentences || []).filter((s) => (s.lang || 'de') === lang && !String(s.kind || '').startsWith('mine'));
  if (!pool.length) return null;
  const idx = Math.floor(parseDayKey(today).getTime() / 86400000) % pool.length;
  return pool[idx];
}

let lastFreezeNotice = '';

export function render(ctx) {
  const { state, navigate } = ctx;
  const today = todayKey();
  const cur = activeLang(state);
  const info = langInfo(cur);
  const tts = ttsLang(cur);

  // 하루 빠진 날이 있으면 스트릭 프리즈 자동 사용
  const sync = syncStreak(today);
  if (sync && sync.used.length && lastFreezeNotice !== today + sync.used.join(',')) {
    lastFreezeNotice = today + sync.used.join(',');
    toast(sync.preserved
      ? `🧊 스트릭 프리즈 사용 — ${sync.used.join(', ')} 보호 · ${state.profile.streak}일 연속 유지`
      : `🧊 스트릭 프리즈 1개를 사용했어요 (${sync.used.join(', ')})`, { ms: 3200 });
  }

  const d = ensureDaily(state, today);
  const ld = ensureLangDaily(d, cur);
  const level = currentLevel(state, cur);
  const lvlStats = levelStats(state, cur, level);
  const dc = dueCounts(state, today, cur, level);
  const prof = state.profile;
  const g = state.gamification;
  const lv = levelForXp(g.xp);
  const xpGoal = 50;
  const nl = nextLesson(state, defaultTrackId(state, cur));
  const sc = todayScenario(state, cur, level);
  const rep = weeklyReport(state, today, cur);
  const langCards = state.vocab.filter((c) => (c.lang || 'de') === cur);
  const studied = langCards.filter((c) => c.fsrs.last_review).length;
  const mistakeToday = langCards.filter((c) => isMistakeToday(c.fsrs, today)).length;
  const lua = luaLine(state, today, dc);
  const quests = questsForDay(state, today);
  const claimedCount = quests.filter((q) => q.claimed).length;

  const todayXp = ld.xp || 0;
  const step1Done = (ld.reviews_done || 0) > 0 || dc.totalDue === 0;
  const step2Done = !!ld.lesson_done;
  const step3Done = !!ld.output_done || (ld.shadowing_done || 0) > 0;

  // v2.2 주간 학습 플래너 + 목표 마일스톤
  const plan = weeklyPlan(state, today);
  const ms = milestoneList(state);
  const todayMin = Math.round((plan.perDay.find((x) => x.isToday) || {}).minutes || 0);
  const todayMinPct = Math.min(100, Math.round((todayMin / plan.goal) * 100));

  // v3.0 DeutschAtelier: 루틴 · 체크리스트 · D-day · 색 닻 · 오늘의 문장 · Mein Muster
  const rw = routineWeek(state, today);
  const cl = checklist(state, today, cur);
  const r = normalizeRoutine(state.routine);
  const timer = r.activeTimer;
  const goals = getGoalDates(state, cur);
  const mi = musterInsights(state, today);
  const anchor = anchorSet(cur);
  const sotd = sentenceOfDay(state, cur, today);
  if (!sentState.day || sentState.day !== today) sentState = { day: today, hidden: true, said: false };
  const dayMi = rw.perDay.find((x) => x.isToday) || { totalMin: 0 };
  const dayGoalPct = Math.min(100, Math.round((dayMi.totalMin / DAY_GOAL_MIN) * 100));
  const weekGoalDays = 5;
  const weekActiveDays = rw.perDay.filter((x) => x.totalMin > 0 && !x.future).length;
  const recentLogs = r.logs.slice(0, 6);

  const mistakes = langCards.filter((c) => isMistakeToday(c.fsrs, today) && isDue(c.fsrs, today)).slice(0, 3);

  const goalsChips = (prof.goal || []).map((gm) => `<span class="chip static">${esc(GOAL_LABEL[gm] || gm)}</span>`).join('');

  const root = document.createElement('div');
  root.className = 'view view-today mood-' + lua.mood;
  root.innerHTML = `
    ${langBarHtml(state)}

    <!-- v3.0 Atelier 히어로: 리본 타이틀 · 색 닻 · D-day · 루아 -->
    <section class="atelier-hero" aria-label="오늘의 아틀리에">
      <div class="atelier-grid">
        <div class="atelier-main">
          <span class="atelier-ribbon">HALLO, ${esc(String(prof.name || 'NAHYEON').toUpperCase())}</span>
          <h1 class="atelier-title">NAYU <em>Lang</em> <small>Atelier</small></h1>
          <p class="atelier-line">복습 → 새 패턴 → 말하기 → 리포트, 오늘도 닫힌 루프로.</p>
          <p class="atelier-sub">작은 걸음을 매일, 리본 하나씩 묶듯이 ♡</p>
          ${anchorHtml(cur)}
          <div class="atelier-ddays" aria-label="중요한 일정">
            <a class="dday-chip" href="#/roadmap">${esc(info.short)} A1 완료 <b>${esc(ddayLabel(goals.a1, today))}</b></a>
            <a class="dday-chip soft" href="#/roadmap">${esc(info.short)} C1 도전 <b>${esc(ddayLabel(goals.c1, today))}</b></a>
            <a class="dday-chip" href="#/tdaf">🇩🇪 TestDaF 1차 <b>${esc(ddayLabel('2028-02-01', today))}</b></a>
            <a class="dday-chip ghost" href="#/review">복습 대기 <b>${dc.totalDue}장</b></a>
          </div>
        </div>
        <div class="atelier-side">
          <div class="atelier-avatar">${characterImg({ mood: lua.mood, item: g.equippedItem || 'moon_beret', size: 84 })}</div>
          <div class="lua-meta atelier-pills">
            <span class="lua-pill level">Lv.${lv.level} ${esc(lv.title)}</span>
            <span class="lua-pill">${g.xp} XP</span>
            <span class="lua-pill">🔥 ${prof.streak || 0}일</span>
            <span class="lua-pill" title="7일 연속마다 1개 지급 · 하루 빠지면 자동 사용">🧊 ${g.streakFreeze || 0}</span>
            <span class="lua-pill">${esc(lua.moodLabel)}</span>
          </div>
          <div class="bar thin lua-xp-bar"><i style="width:${lv.progress}%"></i></div>
          <div class="lua-xp-cap">${lv.next ? `다음 Lv.${lv.next.level}까지 ${lv.toNext} XP` : '최고 레벨 Lv.10 마스터'}</div>
        </div>
      </div>
    </section>

    <!-- v3.0 닫힌 학습 루프 세션 시작 -->
    <section class="card session-cta" id="sessionCta" aria-label="오늘 세션 시작">
      <div class="session-cta-head">
        <div>
          <span class="eyebrow">Heute lernen</span>
          <h2 class="card-title">오늘 세션 <span class="mini-chip domain">${esc(info.short)} · ${esc(level)}</span></h2>
          <p class="small muted">복습 인출 → 새 패턴 1개 → 소리 내어 말하기 → 리포트. 틀린 건 자동으로 다음 복습에 예약돼요.</p>
        </div>
        <div class="session-cta-lua">${characterImg({ mood: 'think', item: g.equippedItem || 'moon_beret', size: 52 })}</div>
      </div>
      <ol class="session-steps" aria-label="세션 단계">
        <li><b>1. 복습</b><small>2~3분</small></li>
        <li><b>2. 새 레슨</b><small>4분</small></li>
        <li><b>3. 말하기·쉐도잉</b><small>2~3분</small></li>
        <li><b>4. 리포트</b><small>30초</small></li>
      </ol>
      <div class="session-cta-btns">
        <button class="btn primary btn-lg" data-go="#/session?mode=10">표준 세션 10분 시작</button>
        <button class="btn soft" data-go="#/session?mode=3">바쁜 날 3분</button>
      </div>
      <p class="small muted">바쁜 날 3분도 스트릭 인정 · 주 5일 목표 · 프리즈 자동 · 실수 처벌(하트) 없어요.</p>
      <div class="week-dots-row">
        <div class="week-dots" role="img" aria-label="이번 주 ${weekActiveDays}일 공부, 목표 ${weekGoalDays}일">
          ${rw.perDay.map((x) => `<span class="wd ${x.totalMin > 0 ? 'on' : ''} ${x.isToday ? 'today' : ''}">${esc(x.short)}</span>`).join('')}
        </div>
        <span class="small muted">주 <b>${weekActiveDays}</b>/${weekGoalDays}일 · 프리즈 ${g.streakFreeze || 0}회 남음</span>
      </div>
      <div class="today-min-row">
        <span class="small">오늘 공부 <b>${Math.round(dayMi.totalMin)}분</b> · 하루 목표 ${DAY_GOAL_MIN}분 <span class="muted">(주 6일 × 2시간 40분 페이스)</span></span>
        <span class="small muted">${dayGoalPct}%</span>
      </div>
      <div class="bar thin" role="progressbar" aria-label="오늘 목표 달성률" aria-valuenow="${dayGoalPct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${dayGoalPct}%"></i></div>
    </section>

    <!-- 나의 진전 -->
    <section class="stat-grid">
      <button class="stat-card" data-go="#/library">
        <span class="stat-num">${lvlStats.studied}<small>/${lvlStats.cards}</small></span>
        <span class="stat-label">학습한 ${esc(level)} 카드</span>
      </button>
      <button class="stat-card" data-go="#/weak">
        <span class="stat-num">${mistakeToday}<small>장</small></span>
        <span class="stat-label">오늘 오답 · 보충 →</span>
      </button>
      <button class="stat-card" data-go="#/me">
        <span class="stat-num">${todayXp}<small>XP</small></span>
        <span class="stat-label">오늘 XP · 이번 주 ${rep.reviews}장 복습</span>
      </button>
    </section>

    <!-- v3.0 오늘의 문장 카드 1장 -->
    ${sotd ? `
    <section class="card sentence-card" id="sentenceCard" aria-label="오늘의 문장 카드">
      <div class="sc-head">
        <h2 class="card-title">오늘의 문장 카드 1장 <span class="mini-chip domain">${esc(info.short)} · ${esc(sotd.cefr || 'A1')}</span></h2>
        <button class="btn xs ghost" data-sent-toggle>${sentState.hidden ? '가리기 해제' : '가리고 떠올리기'}</button>
      </div>
      <button class="sc-front" data-sent-speak aria-label="오늘의 문장 듣기: ${esc(sotd.text)}">
        <span class="sc-ko">${esc(sotd.text_ko || sotd.text)}</span>
        <span class="sc-foreign ${sentState.hidden ? 'masked' : ''}">${sentState.hidden ? '•••• •••• ••••' : esc(sotd.text)}</span>
        <small class="sc-hint">${sentState.hidden ? '가린 채로 떠올린 뒤, 눌러서 듣고 확인해요' : '눌러서 다시 듣기'} · ${esc(sotd.tip || '소리 내어 3번')}</small>
      </button>
      <div class="btn-row sc-actions">
        <button class="btn sm soft" data-sent-slow>${icon('speaker')} 천천히 듣기</button>
        <button class="btn sm soft" data-sent-said>${sentState.said ? '말했어요 ✓' : '소리 내어 말했어요'}</button>
      </div>
    </section>` : ''}

    <!-- v3.0 주 16시간 루틴 v2 -->
    <section class="card routine-card" id="routineCard" aria-label="주 16시간 루틴">
      <div class="routine-head">
        <div>
          <h2 class="card-title">주 16시간 루틴 v2 <span class="mini-chip domain">주 ${rw.goalH}시간</span></h2>
          <p class="small muted">이번 주 <b>${fmtHM(rw.totalMin)}</b> / ${rw.goalH}시간 · ${esc(r.startDate)} 시작 · 주 6일 × 2시간 40분 · 앱 시간은 16시간 안에 포함돼요.</p>
        </div>
        <span class="big-pct" title="이번 주 달성률">${rw.pct}<small>%</small></span>
      </div>
      <div class="routine-cats" role="group" aria-label="루틴 카테고리 타이머 시작">
        ${ROUTINE_CATS.map((c) => {
          const catMin = rw.byCat[c.id] || 0;
          const targetMin = c.hours * 60;
          const cp = Math.min(100, Math.round((catMin / targetMin) * 100));
          const running = timer && timer.cat === c.id;
          return `<button class="routine-cat ${running ? 'running' : ''} ${timer && !running ? 'busy' : ''}" data-timer-cat="${c.id}" aria-label="${esc(c.label)} 타이머 시작 (주 ${c.hours}시간 목표)">
            <span class="rc-top"><b>${c.icon} ${esc(c.short)}</b><small>주 ${c.hours}시간</small></span>
            <span class="rc-label">${esc(c.label)}</span>
            <span class="bar thin"><i style="width:${cp}%"></i></span>
            <span class="rc-min">${fmtHM(catMin)} 기록</span>
          </button>`;
        }).join('')}
      </div>
      <div class="routine-timer">
        ${timer ? `
          <span class="rt-dot" aria-hidden="true"></span>
          <span class="rt-main"><b>${catInfo(timer.cat).icon} ${esc(catInfo(timer.cat).label)}</b> 타이머 작동 중</span>
          <span class="rt-clock" data-timer-clock>${formatClock(timerElapsedMs(r, Date.now()))}</span>
          <button class="btn sm primary" data-timer-stop>정지·기록</button>
          <button class="btn sm ghost" data-timer-cancel>취소</button>`
        : `<span class="small muted">카테고리를 누르면 타이머가 시작돼요 — 20초 이상이면 정지할 때 자동 기록.</span>`}
      </div>
      <div class="routine-week" role="img" aria-label="요일별 공부 분: ${rw.perDay.map((x) => `${x.short} ${Math.round(x.totalMin)}분`).join(', ')}">
        ${rw.perDay.map((x) => `<div class="rw-day ${x.isToday ? 'today' : ''}">
          <span class="rw-bar"><i style="height:${Math.min(100, Math.round((x.totalMin / rw.dayGoalMin) * 100))}%"></i></span>
          <span class="rw-short">${esc(x.short)}</span>
          <span class="rw-min">${x.totalMin ? Math.round(x.totalMin) + '분' : (x.future ? '' : '0')}</span>
        </div>`).join('')}
      </div>
      <p class="small muted routine-note">막대 가득 = 하루 목표 2시간 40분(160분). 앱 학습 시간은 자동, 타이머·직접 기록은 아래에 쌓여요.</p>

      <details class="routine-log-form">
        <summary>+ 공부 시간 직접 기록 (타이머 없이)</summary>
        <div class="rl-row">
          <select id="rlCat" aria-label="카테고리">${ROUTINE_CATS.map((c) => `<option value="${c.id}">${c.icon} ${esc(c.label)}</option>`).join('')}</select>
          <label class="rl-min-label"><input id="rlMin" type="number" min="1" max="600" value="30" inputmode="numeric" aria-label="분"> 분</label>
          <input id="rlNote" type="text" placeholder="메모 (선택) 예: Nicos Weg 3과" maxlength="40" aria-label="메모">
          <button class="btn sm primary" data-log-add>기록 추가</button>
        </div>
      </details>

      ${recentLogs.length ? `
      <ul class="routine-logs" aria-label="최근 학습 기록">
        ${recentLogs.map((l) => `<li class="rl-item">
          <span class="rl-cat">${catInfo(l.cat).icon}</span>
          <span class="rl-main"><b>${esc(catInfo(l.cat).short)}</b> ${esc(l.note || '')}<small class="muted"> · ${esc(String(l.day).slice(5))}</small></span>
          <span class="rl-time">${l.minutes >= 60 ? fmtHM(l.minutes) : l.minutes + '분'}</span>
          <button class="icon-btn tiny" data-log-del="${esc(l.id)}" aria-label="기록 삭제">✕</button>
        </li>`).join('')}
      </ul>` : ''}

      <details class="routine-start-edit">
        <summary>시작일 바꾸기 (현재 ${esc(r.startDate)})</summary>
        <div class="rl-row">
          <input type="date" id="routineStart" value="${esc(r.startDate)}" aria-label="루틴 시작일">
          <button class="btn sm soft" data-start-save>시작일 저장</button>
        </div>
      </details>
    </section>

    <!-- v3.0 Mein Muster: 학습 패턴 인사이트 -->
    <section class="card muster-card" id="musterCard" aria-label="학습 패턴 인사이트">
      <span class="eyebrow">Mein Muster</span>
      <h2 class="card-title">학습 패턴 인사이트</h2>
      ${mi.empty ? `
        <p class="small muted">아직 학습 로그가 없어요. 타이머로 한 번 기록하면 시간대·규칙성·지속시간 패턴이 여기 나타나요.</p>` : `
        <div class="muster-grid">
          <div class="muster-tile"><small>자주 하는 시간대</small><b>${esc(mi.timeOfDay)}</b></div>
          <div class="muster-tile"><small>가장 꾸준한 요일</small><b>${esc(mi.bestDay)}</b></div>
          <div class="muster-tile"><small>평균 기록 길이</small><b>${mi.avgMin}분</b></div>
          <div class="muster-tile"><small>최다 카테고리</small><b>${esc(mi.favCat)}</b></div>
          <div class="muster-tile"><small>기록한 날</small><b>${mi.activeDays}일</b></div>
          <div class="muster-tile"><small>연속 기록</small><b>${mi.streak}일</b></div>
        </div>
        <p class="small muted muster-summary">${esc(mi.summary)}</p>`}
    </section>

    ${roadmapHtml(state, cur)}

    <section class="card hero-card">
      <div class="hero-top">
        <div>
          <h2 class="card-title">오늘의 10분 <span class="mini-chip domain" id="todayLevelChip">${esc(info.short)} · ${esc(level)}</span> <span class="badge ${cl.done === cl.total ? 'badge-accent' : ''}" id="todayCheckBadge">${cl.done}/${cl.total}</span></h2>
          <p class="small muted">오늘 XP <b>${todayXp}</b> / ${xpGoal} · ${step1Done && step2Done && step3Done ? '3단계 완료!' : '남은 단계 ' + [step1Done, step2Done, step3Done].filter((x) => !x).length + '개'}</p>
        </div>
        <div class="ring" style="--p:${Math.min(100, pct(todayXp, xpGoal))}">
          <div class="ring-in"><b>${Math.min(100, pct(todayXp, xpGoal))}%</b><span>XP</span></div>
        </div>
      </div>
      <div class="bar xp-bar"><i style="width:${Math.min(100, pct(todayXp, xpGoal))}%"></i></div>

      <ol class="steps">
        <li class="step ${step1Done ? 'done' : ''}">
          <span class="step-no">1</span>
          <div class="step-body">
            <div class="step-title">복습 <span class="badge ${dc.totalDue ? 'badge-accent' : ''}">due ${dc.totalDue}</span></div>
            <div class="step-desc">밀린 복습 ${dc.dueLearning}장 · 새 카드 ${dc.newLeft}장 ${mistakeToday ? '· 오늘 오답 ' + mistakeToday + '장' : ''}</div>
          </div>
          <button class="btn sm ${step1Done ? 'ghost' : 'soft'}" data-go="#/review">${step1Done ? '더 하기' : '복습'}</button>
        </li>
        <li class="step ${step2Done ? 'done' : ''}">
          <span class="step-no">2</span>
          <div class="step-body">
            <div class="step-title">오늘의 레슨 ${step2Done ? '<span class="ok-mark">✓</span>' : ''}</div>
            <div class="step-desc">${nl && nl.lesson ? esc(nl.track.title) + ' · ' + String(nl.lesson.no).padStart(2, '0') + ' ' + esc(nl.lesson.title) : (nl ? '모든 레슨 완료!' : '트랙 없음')}</div>
          </div>
          ${nl && nl.lesson && nl.lesson.url && !String(nl.lesson.url).startsWith('#') ? `<a class="btn sm ghost" href="${esc(nl.lesson.url)}" target="_blank" rel="noopener noreferrer" data-ext="1">열기</a>` : ''}
          <button class="btn sm ${step2Done ? 'ghost' : 'soft'}" data-go="#/learn">레슨</button>
        </li>
        <li class="step ${step3Done ? 'done' : ''}">
          <span class="step-no">3</span>
          <div class="step-body">
            <div class="step-title">말하기 1개 ${sc ? `<span class="badge ${sc.cefr === level ? 'badge-accent' : 'badge-soft'}" title="현재 단계와 같은 레벨">${esc(sc.cefr)}</span>` : ''} ${step3Done ? '<span class="ok-mark">✓</span>' : ''}</div>
            <div class="step-desc">${sc ? esc(sc.title) + ' · ' + esc(sc.lang === 'en' ? 'EN' : sc.lang === 'fr' ? 'FR' : sc.lang === 'zh' ? 'ZH' : 'DE') + ' · ' + esc(sc.cefr) : '시나리오 없음'}</div>
          </div>
          <button class="btn sm ${step3Done ? 'ghost' : 'soft'}" data-go="${sc ? '#/speak/run/' + sc.id : '#/speak'}">${step3Done ? '또 하기' : '말하기'}</button>
        </li>
      </ol>

      <div class="goal-row">${goalsChips}</div>
    </section>

    <section class="card v22-drills-card" id="drillHubCard">
      <h2 class="card-title">오늘의 드릴 <span class="mini-chip domain">v3.0 확장</span></h2>
      <p class="small muted">5분 스와이프 · 문맥 빈칸 · 받아쓰기 · 병렬 읽기 · 오답 보충 · 어순 빌더 — 전부 내 카드와 오늘 복습 큐로 이어져요.</p>
      <div class="drill-hub-grid drill-hub-grid-6">
        <button class="drill-hub-btn" data-go="#/play?tab=drops"><b>👆 5분 스와이프</b><small>Drops식 · 좌 몰라요 / 우 알아요</small></button>
        <button class="drill-hub-btn" data-go="#/play?tab=cloze"><b>🧩 문맥 빈칸</b><small>Clozemaster식 · 오답→복습</small></button>
        <button class="drill-hub-btn" data-go="#/play?tab=dictation"><b>🎧 받아쓰기</b><small>TTS 듣고 칩 조립·입력</small></button>
        <button class="drill-hub-btn" data-go="#/play?tab=reader"><b>📖 병렬 읽기</b><small>원문↔한국어 · 단어 1탭 추가</small></button>
        <button class="drill-hub-btn" data-go="#/weak"><b>🔁 오답 보충</b><small>Weak Queue · 틀린 카드 4지선다</small></button>
        <button class="drill-hub-btn" data-go="#/order"><b>🧩 어순 빌더</b><small>타일로 V2·문장괄호 조립</small></button>
      </div>
    </section>

    <section class="card planner-card" id="plannerCard">
      <div class="planner-head">
        <div>
          <h2 class="card-title">주간 학습 플래너 <span class="mini-chip domain" id="plannerGoalChip">하루 ${plan.goal}분</span></h2>
          <p class="small muted">하루 목표 시간을 고르면 이번 주(월~일) 달성률을 계산해요. 공부 시간은 복습·드릴·읽기에서 자동 누적.</p>
        </div>
        <span class="big-pct" id="plannerRate">${plan.rate}<small>%</small></span>
      </div>
      <div class="goal-time-row" role="group" aria-label="하루 목표 시간">
        <span class="filter-label">하루 목표</span>
        ${GOAL_MIN_OPTIONS.map((m) => `<button class="chip tiny goal-chip ${plan.goal === m ? 'on' : ''}" data-goal-min="${m}" aria-pressed="${plan.goal === m}">${m}분</button>`).join('')}
        ${GOAL_MIN_OPTIONS.includes(plan.goal) ? '' : `<span class="mini-chip">현재 ${plan.goal}분</span>`}
      </div>
      <div class="plan-today">
        <div class="plan-today-row"><span>오늘 <b>${todayMin}분</b> / ${plan.goal}분</span><span class="small muted">이번 주 ${Math.round(plan.totalMin)}분 / ${plan.weekGoal}분 목표</span></div>
        <div class="bar"><i style="width:${todayMinPct}%"></i></div>
      </div>
      <div class="plan-week" id="planWeek">
        ${plan.perDay.map((dd) => `
          <div class="plan-day ${dd.isToday ? 'today' : ''} ${dd.met ? 'met' : ''} ${dd.future ? 'future' : ''}" data-plan-day="${dd.day}" data-min="${Math.round(dd.minutes)}">
            <span class="plan-day-bar"><i style="height:${Math.min(100, Math.round((dd.minutes / plan.goal) * 100))}%"></i></span>
            <span class="plan-day-label">${dd.short}</span>
            <span class="plan-day-min">${dd.minutes ? Math.round(dd.minutes) + '분' : (dd.future ? '' : '0')}</span>
          </div>`).join('')}
      </div>
      <p class="small muted plan-note" id="planNote">이번 주 달성 <b>${plan.daysMet}일</b> · 지난 날 기준 ${plan.pastRate}% · 목표까지 ${plan.remainingMin}분 남음</p>

      <div class="milestone-head">
        <div class="sub-title">마일스톤 체크리스트 <span class="mini-chip" id="msCount">${ms.done}/${ms.total} 완료</span></div>
        <p class="small muted">독일 워홀·미술사/예술경영·외주 영어 목표별 — 자동 판정(진도 계산) + 직접 체크 항목.</p>
      </div>
      ${ms.groups.map((gp) => `
        <div class="milestone-group" data-ms-group="${gp.id}">
          <div class="milestone-group-head"><span class="ms-ico">${gp.icon}</span><b>${esc(gp.title)}</b><span class="small muted">${esc(gp.desc)}</span><span class="ms-count">${gp.done}/${gp.total}</span></div>
          <div class="milestone-list">
            ${gp.items.map((it) => `
              <button class="milestone-item ${it.done ? 'done' : ''}" data-ms="${it.id}" data-ms-auto="${it.auto ? '1' : '0'}" ${it.auto ? 'disabled' : ''} aria-pressed="${it.done}">
                <span class="ms-check">${it.done ? '✓' : ''}</span>
                <span class="ms-main"><b>${esc(it.title)}</b><small>${esc(it.hint)}${it.auto ? ' · 자동' : (it.manualDate ? ' · ' + esc(String(it.manualDate).slice(5)) + ' 체크' : ' · 직접 체크')}</small></span>
              </button>`).join('')}
          </div>
        </div>`).join('')}
    </section>

    <section class="card quest-card">
      <h2 class="card-title">오늘의 미니 퀘스트 <span class="badge">${claimedCount}/${quests.length} 완료</span></h2>
      <p class="small muted">미션을 끝내면 보너스 XP를 받아요. 세 개 모두 받으면 +20 XP 추가.</p>
      <div class="quest-list">
        ${quests.map((q) => `
          <div class="quest-item ${q.done ? 'done' : ''} ${q.claimed ? 'claimed' : ''}">
            <div class="quest-main">
              <div class="quest-title">${esc(q.title)} <span class="quest-reward">+${q.bonus} XP</span></div>
              <div class="quest-desc">${esc(q.desc)}</div>
              <div class="bar thin quest-bar"><i style="width:${pct(q.progress, q.target)}%"></i></div>
            </div>
            <div class="quest-side">
              <span class="quest-count">${q.progress}/${q.target}</span>
              ${q.claimed ? '<span class="quest-claimed">✓ 받음</span>'
                : q.done ? `<button class="btn xs primary" data-claim="${q.id}">받기</button>`
                  : '<span class="quest-todo">진행 중</span>'}
            </div>
          </div>`).join('')}
      </div>
    </section>

    ${mistakes.length ? `
    <section class="card mistake-card">
      <h2 class="card-title">오늘 틀린 카드 <span class="badge">${mistakeToday}</span></h2>
      <p class="small muted">퀴즈·문법 드릴 오답은 자동으로 복습 큐에 들어와요.</p>
      <div class="mistake-list">
        ${mistakes.map((c) => `<span class="pill ${articleClass(c.article)}">${c.article ? `<b>${esc(c.article)}</b> ` : ''}${esc(c.headword)} <i>${esc(c.meaning_ko)}</i></span>`).join('')}
      </div>
    </section>` : ''}

    <section class="card tip-card">
      <h2 class="card-title">오늘의 팁</h2>
      <p class="small">${esc(todayTip(state, today, cur))}</p>
    </section>
  `;

  bindLangSwitch(root, ctx);
  root.addEventListener('click', (e) => {
    const lvBtn = e.target.closest('[data-level-set]');
    if (lvBtn) {
      const next = lvBtn.getAttribute('data-level-set');
      if (next !== currentLevel(state, cur) && setLevel(cur, next)) {
        toast(`학습 단계: ${next} ${levelLabel(next).replace(next, '').trim()}로 이동!`);
        ctx.refresh();
      }
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); return; }
    const gmin = e.target.closest('[data-goal-min]');
    if (gmin) {
      const m = Number(gmin.getAttribute('data-goal-min'));
      setDailyGoal(m);
      toast(`하루 목표 ${m}분으로 설정 — 이번 주 ${m * 7}분 목표`);
      ctx.refresh();
      return;
    }
    const msb = e.target.closest('[data-ms]:not([disabled])');
    if (msb) {
      const on = toggleMilestone(msb.getAttribute('data-ms'));
      toast(on ? '마일스톤 체크 ✓' : '마일스톤 체크 해제');
      ctx.refresh();
      return;
    }
    const clm = e.target.closest('[data-claim]');
    if (clm) {
      const ev = claimQuest(clm.getAttribute('data-claim'));
      if (ev) ctx.refresh();
      return;
    }

    /* ---------- v3.0: 오늘의 문장 카드 ---------- */
    if (e.target.closest('[data-sent-toggle]')) {
      sentState.hidden = !sentState.hidden;
      ctx.refresh();
      return;
    }
    if (e.target.closest('[data-sent-speak]')) {
      if (!sotd) return;
      sentState.hidden = false;
      speak(sotd.text, tts, { rate: 0.92 });
      ctx.refresh();
      return;
    }
    if (e.target.closest('[data-sent-slow]')) {
      if (!sotd) return;
      sentState.hidden = false;
      speak(sotd.text, tts, { rate: 0.58 });
      ctx.refresh();
      return;
    }
    if (e.target.closest('[data-sent-said]')) {
      if (!sotd) return;
      sentState.hidden = false;
      const first = !sentState.said;
      sentState.said = true;
      if (first) {
        recordShadowing({ lang: cur, lineId: 'sotd-' + sotd.id });
        toast('소리 내어 말했어요 ✓ +10 XP');
      }
      ctx.refresh();
      return;
    }

    /* ---------- v3.0: 주 16시간 루틴 ---------- */
    const tcat = e.target.closest('[data-timer-cat]');
    if (tcat) {
      const cat = tcat.getAttribute('data-timer-cat');
      if (timer) {
        toast(timer.cat === cat ? '이 타이머가 이미 작동 중이에요 — 정지하면 기록돼요' : `${catInfo(timer.cat).short} 타이머가 작동 중이에요. 먼저 정지해 주세요`, { warn: true });
      } else if (startTimer(cat)) {
        toast(`⏱ ${catInfo(cat).short} 타이머 시작 — 정지하면 자동 기록`);
        ctx.refresh();
      }
      return;
    }
    if (e.target.closest('[data-timer-stop]')) {
      const res = stopTimer();
      if (res && res.log) toast(`⏱ ${catInfo(res.log.cat).short} ${res.log.minutes}분 기록 완료`);
      else if (res && res.tooShort) toast('20초 미만이라 기록하지 않았어요', { warn: true });
      ctx.refresh();
      return;
    }
    if (e.target.closest('[data-timer-cancel]')) {
      cancelTimer();
      toast('타이머를 취소했어요');
      ctx.refresh();
      return;
    }
    if (e.target.closest('[data-log-add]')) {
      const cat = root.querySelector('#rlCat') ? root.querySelector('#rlCat').value : 'skeleton';
      const min = Number(root.querySelector('#rlMin') ? root.querySelector('#rlMin').value : 0);
      const note = root.querySelector('#rlNote') ? root.querySelector('#rlNote').value.trim() : '';
      if (!(min > 0)) { toast('1분 이상 입력해 주세요', { warn: true }); return; }
      const log = addRoutineLog(cat, min, note);
      if (log) { toast(`+ ${catInfo(cat).short} ${log.minutes}분 기록`); ctx.refresh(); }
      return;
    }
    const del = e.target.closest('[data-log-del]');
    if (del) {
      if (deleteRoutineLog(del.getAttribute('data-log-del'))) { toast('기록을 삭제했어요'); ctx.refresh(); }
      return;
    }
    if (e.target.closest('[data-start-save]')) {
      const inp = root.querySelector('#routineStart');
      if (inp && setRoutineStart(inp.value)) { toast('루틴 시작일을 저장했어요'); ctx.refresh(); }
      else toast('날짜를 확인해 주세요', { warn: true });
    }
  });
  return root;
}

function todayTip(state, today, cur) {
  const tips = {
    de: [
      '새 카드는 하루 3~5개까지만. 틀린 것은 반드시 내일·3일·7일 뒤에 다시 만나요.',
      '복습에서 Again을 눌러도 괜찮아요. 내일 다시 오는 게 FSRS의 핵심이에요.',
      '독일어 명사는 관사(der/die/das)를 같이 소리 내어 읽어야 성(性)이 같이 붙어요.',
      '공식 콘텐츠(Nicos Weg·VHS)는 앱에 복제하지 않고 링크로 열어요. 완료만 체크하세요.',
      '배우기 탭의 문법 드릴에서 틀린 문제는 해당 카드가 오늘 복습 큐로 바로 들어가요.',
      '일주일에 한 번은 ‘나’ 탭에서 JSON 백업을 받아 두세요. 기기 변경 대비예요.',
      '세션 10분은 복습 → 새 패턴 → 말하기 → 리포트의 닫힌 루프예요. 바쁜 날엔 3분만 해도 스트릭이 이어져요.'
    ],
    en: [
      '외주 표현은 역할극에서 입으로 먼저 말해 본 뒤에 모범답안을 열어요.',
      '짧은 문장을 통째로 외우면 말할 때 어순이 자연스러워져요.',
      '쉐도잉은 0.8×로 원음 → 3초 카운트다운 → 따라 말하기 → 내 목소리와 번갈아 비교.',
      '새 카드는 하루 3~5개까지만. 틀린 것은 내일 다시 만나요.'
    ],
    fr: [
      'Bonjour를 먼저 말하면 프랑스어 대화의 문이 열려요. 인사 → Je voudrais… 순서로.',
      'TV5MONDE «Première classe» A1부터 10분씩 들어 보세요. 앱에는 링크만 연결해요.',
      '숫자·가격은 소리 내어 읽으면 더 빨리 붙어요. 5유로 50센트 → cinq euros cinquante.',
      '새 카드는 하루 3~5개까지만. 틀린 것은 내일 다시 만나요.'
    ],
    zh: [
      '성조는 손으로 높낮이를 그리며 따라 말하면 기억에 잘 남아요.',
      '어순은 ‘주어 + 시간 + 장소 + 동사’가 기본이에요. 我明天去博物馆。',
      'CCTV 成长汉语 영상으로 듣고, 카드로 단어를 모아 보세요.',
      '새 카드는 하루 3~5개까지만. 틀린 것은 내일 다시 만나요.'
    ]
  };
  const list = tips[cur] || tips.de;
  const idx = Math.floor(new Date(today + 'T00:00:00').getTime() / 86400000) % list.length;
  return list[idx];
}
