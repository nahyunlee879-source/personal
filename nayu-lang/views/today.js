import { fmtDay, esc, icon, pct, articleClass, toast } from '../ui.js';
import { dueCounts, ensureDaily, ensureLangDaily, weeklyReport, claimQuest, questsForDay, syncStreak, levelForXp, activeLang, setDailyGoal, toggleMilestone } from '../store.js';
import { todayKey, isDue, isMistakeToday } from '../fsrs.js';
import { characterImg, luaLine } from '../character.js';
import { currentLevel, levelLabel, levelStats, recommendScenario, roadmapHtml, setLevel } from '../curriculum.js';
import { langBarHtml, bindLangSwitch, langInfo, defaultTrackId } from '../langs.js';
import { weeklyPlan, milestoneList, GOAL_MIN_OPTIONS } from '../planner.js';

const GOAL_LABEL = { work_holiday: '워홀', study: '유학', freelance: '외주', general: '일반' };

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

let lastFreezeNotice = '';

export function render(ctx) {
  const { state, navigate } = ctx;
  const today = todayKey();
  const cur = activeLang(state);
  const info = langInfo(cur);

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
  const step3Done = !!ld.output_done;

  // v2.2 주간 학습 플래너 + 목표 마일스톤
  const plan = weeklyPlan(state, today);
  const ms = milestoneList(state);
  const todayMin = Math.round((plan.perDay.find((x) => x.isToday) || {}).minutes || 0);
  const todayMinPct = Math.min(100, Math.round((todayMin / plan.goal) * 100));

  // 오늘의 오답 환류 카드(가장 먼저 복습할 것) — 현재 언어
  const mistakes = langCards.filter((c) => isMistakeToday(c.fsrs, today) && isDue(c.fsrs, today)).slice(0, 3);

  let ctaLabel = '오늘의 10분 시작';
  let ctaRoute = '#/review';
  if (step1Done && !step2Done) { ctaLabel = '오늘의 레슨 이어하기'; ctaRoute = '#/learn'; }
  else if (step1Done && step2Done && !step3Done) { ctaLabel = '오늘의 말하기 시작'; ctaRoute = sc ? '#/speak/run/' + sc.id : '#/speak'; }
  else if (step1Done && step2Done && step3Done) { ctaLabel = '오늘 10분 완료 ✓ (복습 더 하기)'; ctaRoute = '#/review'; }

  const goals = (prof.goal || []).map((gm) => `<span class="chip static">${esc(GOAL_LABEL[gm] || gm)}</span>`).join('');

  const root = document.createElement('div');
  root.className = 'view view-today mood-' + lua.mood;
  root.innerHTML = `
    ${langBarHtml(state)}

    <section class="lua-card lua-${lua.mood}">
      <div class="lua-avatar">${characterImg({ mood: lua.mood, item: g.equippedItem || 'moon_beret', size: 80 })}</div>
      <div class="lua-body">
        <div class="lua-name"><b>LUA</b> 루아 <span class="lua-mood-chip">${esc(lua.moodLabel)}</span></div>
        <p class="lua-line">“${esc(lua.line)}”</p>
        <div class="lua-meta">
          <span class="lua-pill level">Lv.${lv.level} ${esc(lv.title)}</span>
          <span class="lua-pill">${g.xp} XP</span>
          <span class="lua-pill">🔥 ${prof.streak || 0}일</span>
          <span class="lua-pill" title="7일 연속마다 1개 지급 · 하루 빠지면 자동 사용">🧊 프리즈 ${g.streakFreeze || 0}</span>
        </div>
        <div class="bar thin lua-xp-bar"><i style="width:${lv.progress}%"></i></div>
        <div class="lua-xp-cap">${lv.next ? `다음 Lv.${lv.next.level} ${esc(lv.next.title)}까지 ${lv.toNext} XP` : '최고 레벨 Lv.10 마스터'}</div>
      </div>
    </section>

    ${roadmapHtml(state, cur)}

    <section class="hello">
      <div class="hello-main">
        <span class="eyebrow">${fmtDay(today, { weekdayOnly: true })} · ${esc(info.name)} ${esc(info.native)} · ${esc(level)}</span>
        <h1>${esc(prof.name)} 님,<br>오늘의 <em>10분</em>.</h1>
        <p class="lede">복습 ${dc.totalDue}장 → 레슨 1개 → 말하기 1개. ${esc(info.name)}로 고민 없이 버튼 하나로.</p>
      </div>
      <div class="streak-badge" title="연속 학습일">
        <span class="streak-num">${prof.streak || 0}</span>
        <span class="streak-label">연속일</span>
      </div>
    </section>

    <section class="card hero-card">
      <div class="hero-top">
        <div>
          <h2 class="card-title">오늘의 10분 <span class="mini-chip domain" id="todayLevelChip">${esc(info.short)} · ${esc(level)}</span></h2>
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

      <button class="btn primary block btn-lg" data-go="${ctaRoute}">${esc(ctaLabel)}</button>
      <div class="goal-row">${goals}</div>
    </section>

    <section class="card v22-drills-card" id="drillHubCard">
      <h2 class="card-title">오늘의 확장 드릴 <span class="mini-chip domain">v2.2 신규</span></h2>
      <p class="small muted">5분 스와이프 · 문맥 빈칸 · 받아쓰기 · 병렬 읽기 — 전부 내 카드와 오늘 복습 큐로 이어져요.</p>
      <div class="drill-hub-grid">
        <button class="drill-hub-btn" data-go="#/play?tab=drops"><b>👆 5분 스와이프</b><small>Drops식 · 좌 몰라요 / 우 알아요</small></button>
        <button class="drill-hub-btn" data-go="#/play?tab=cloze"><b>🧩 문맥 빈칸</b><small>Clozemaster식 · 오답→복습</small></button>
        <button class="drill-hub-btn" data-go="#/play?tab=dictation"><b>🎧 받아쓰기</b><small>TTS 듣고 칩 조립·입력</small></button>
        <button class="drill-hub-btn" data-go="#/play?tab=reader"><b>📖 병렬 읽기</b><small>원문↔한국어 · 단어 1탭 추가</small></button>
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
        ${plan.perDay.map((d) => `
          <div class="plan-day ${d.isToday ? 'today' : ''} ${d.met ? 'met' : ''} ${d.future ? 'future' : ''}" data-plan-day="${d.day}" data-min="${Math.round(d.minutes)}">
            <span class="plan-day-bar"><i style="height:${Math.min(100, Math.round((d.minutes / plan.goal) * 100))}%"></i></span>
            <span class="plan-day-label">${d.short}</span>
            <span class="plan-day-min">${d.minutes ? Math.round(d.minutes) + '분' : (d.future ? '' : '0')}</span>
          </div>`).join('')}
      </div>
      <p class="small muted plan-note" id="planNote">이번 주 달성 <b>${plan.daysMet}일</b> · 지난 날 기준 ${plan.pastRate}% · 목표까지 ${plan.remainingMin}분 남음</p>

      <div class="milestone-head">
        <div class="sub-title">마일스톤 체크리스트 <span class="mini-chip" id="msCount">${ms.done}/${ms.total} 완료</span></div>
        <p class="small muted">독일 워홀·미술사/예술경영·외주 영어 목표별 — 자동 판정(진도 계산) + 직접 체크 항목.</p>
      </div>
      ${ms.groups.map((g) => `
        <div class="milestone-group" data-ms-group="${g.id}">
          <div class="milestone-group-head"><span class="ms-ico">${g.icon}</span><b>${esc(g.title)}</b><span class="small muted">${esc(g.desc)}</span><span class="ms-count">${g.done}/${g.total}</span></div>
          <div class="milestone-list">
            ${g.items.map((it) => `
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

    <section class="stat-grid">
      <button class="stat-card" data-go="#/library">
        <span class="stat-num">${lvlStats.studied}<small>/${lvlStats.cards}</small></span>
        <span class="stat-label">학습한 ${esc(level)} 카드</span>
      </button>
      <button class="stat-card" data-go="#/me">
        <span class="stat-num">${rep.reviews}<small>장</small></span>
        <span class="stat-label">이번 주 ${esc(info.short)} 복습</span>
      </button>
      <button class="stat-card" data-go="${cur === 'de' ? '#/library?tab=quiz&mode=gender' : '#/learn?tab=grammar'}">
        <span class="stat-num">${cur === 'de' ? 'der<span class="slash">/</span>die<span class="slash">/</span>das' : '문법'}</span>
        <span class="stat-label">${cur === 'de' ? '성별 퀴즈 →' : '문법 드릴 →'}</span>
      </button>
    </section>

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
    const cl = e.target.closest('[data-claim]');
    if (cl) {
      const ev = claimQuest(cl.getAttribute('data-claim'));
      if (ev) ctx.refresh();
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
      '일주일에 한 번은 ‘나’ 탭에서 JSON 백업을 받아 두세요. 기기 변경 대비예요.'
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
