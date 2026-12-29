import { esc, fmtDay, toast, confirmModal, downloadText, pct, relTime, articleClass } from '../ui.js';
import { commit, weeklyReport, langWeekSummary, getStorageMode, exportBackupText, importBackup, getState, dueCounts, equipItem, activeLang, levelForXp, questsForDay, syncStreak } from '../store.js';
import { todayKey } from '../fsrs.js';
import { LANGS, langBarHtml, bindLangSwitch, langInfo } from '../langs.js';
import { BADGES, ITEMS } from '../gamification.js';
import { characterImg, luaLine } from '../character.js';
import { currentLevel, levelLabel, setLevel } from '../curriculum.js';
import { heatmapData, heatmapStats, forecastData, weakCards, weakBreakdown } from '../stats.js';
import { isRingTheme, concentricRingSvg, RING_COLORS } from '../butter.js';

let heatRange = 30;
const POS_KO = { noun: '명사', verb: '동사', adj: '형용사·부사', phrase: '표현', study: '전공·유학', adv: '부사' };
function posKo(p) { return POS_KO[p] || p || '기타'; }

const THEMES = [
  ['coquette', '코게트 파스텔 (기본)', '딸기우유 핑크·폴카도트·깅엄·브라우저 탭', ['#fdf8f5', '#f8e5e8', '#f0b5c4', '#a8506b']],
  ['butter', '버터크림', '버터크림·폴카도트·에스프레소 알약·동심원 링', ['#fdf8f0', '#3d2b24', '#f6dce2']],
  ['pixel', '픽셀 RPG', '코지 다크 픽셀 RPG · 도트 보더 · 픽셀 루아', ['#1a162b', '#c8b4ff', '#8ce9c0']],
  ['glass', '다크 글래스', '딥 퍼플 그라데이션 · 반투명 유리', ['#12101c', '#d7b6ff', '#241f33']],
  ['pastel', '파스텔 카드', '라일락·로즈 파스텔 · 둥근 카드', ['#fbf7f6', '#a9779f', '#ffffff']],
  ['editorial', '미니멀 에디토리얼', '종이 질감 · 세리프 제목 · 각진 카드', ['#f6f2ea', '#1f3d5c', '#fffdf9']]
];

export function render(ctx) {
  const { state, navigate } = ctx;
  const today = todayKey();
  const cur = activeLang(state);
  const info = langInfo(cur);
  const curLevel = currentLevel(state, cur);
  const seed = ctx.seed;
  const prof = state.profile;
  const g = state.gamification;
  const lv = levelForXp(g.xp);
  const rep = weeklyReport(state, today, cur);
  const weekByLang = langWeekSummary(state, today);
  const dc = dueCounts(state, today, cur);
  const lua = luaLine(state, today, dc);
  const quests = questsForDay(state, today);
  const maxXp = Math.max(10, ...rep.perDay.map((d) => d.xp));
  const totalRatings = rep.ratings.again + rep.ratings.good + rep.ratings.easy;
  const streak = prof.streak || 0;
  const freezeNote = (() => {
    const s = syncStreak(today);
    return s && s.used.length ? `최근 프리즈 사용: ${s.used.join(', ')}` : '';
  })();
  const freezeUsed = (g.freezeUsed || []).slice(-3).reverse();
  const root = document.createElement('div');
  root.className = 'view view-me';

  const goals = [['work_holiday', '워홀'], ['study', '유학'], ['freelance', '외주'], ['general', '일반']];
  const weekMax = Math.max(10, ...weekByLang.map((w) => w.score));
  // v2.4 butter · v2.5 coquette 테마: 4언어(DE·EN·FR·ZH) 이번 주 동심원 진행률 링
  const butter = isRingTheme();
  const weekXpTotal = weekByLang.reduce((n, w) => n + w.xp, 0);
  const langRings = weekByLang.map((w) => ({ label: langInfo(w.lang).short, pct: Math.round((w.score / weekMax) * 100), color: RING_COLORS.lang[w.lang] || '#3d2b24' }));

  // v2.2: 학습 잔디 히트맵 · 7일 복습 예측 · 약점 Top 5
  const heatAll = heatmapData(state, 30, today);
  const heatCells = heatRange === 7 ? heatAll.slice(-7) : heatAll;
  const hstats = heatmapStats(heatCells);
  const forecast = forecastData(state, cur, today, 7);
  const fcMax = Math.max(1, ...forecast.map((f) => f.count));
  const fcTotal = forecast.reduce((n, f) => n + f.count, 0);
  const weak = weakCards(state, cur, 5, today);
  const wb = weakBreakdown(state, today);

  root.innerHTML = `
    <section class="page-head">
      <span class="eyebrow">나 · 캐릭터 · 배지 · 리포트 · 백업</span>
      <h1>이번 주 기록과<br><em>내 아틀리에</em>.</h1>
      <p class="lede">서버 없이 이 기기에만 저장돼요. 가끔 JSON으로 내보내 두세요.</p>
    </section>
    ${langBarHtml(state)}

    <section class="card lua-showcase lua-${lua.mood}">
      <div class="showcase">
        <div class="lua-avatar big">${characterImg({ mood: lua.mood, item: g.equippedItem || 'moon_beret', size: 112 })}</div>
        <div class="showcase-main">
          <div class="lua-name"><b>LUA</b> 루아 <span class="lua-mood-chip">${esc(lua.moodLabel)}</span></div>
          <div class="showcase-level">Lv.${lv.level} <b>${esc(lv.title)}</b></div>
          <div class="bar"><i style="width:${lv.progress}%"></i></div>
          <div class="showcase-cap">${lv.next ? `다음 Lv.${lv.next.level} ${esc(lv.next.title)}까지 <b>${lv.toNext} XP</b> · 누적 ${g.xp} XP` : `최고 레벨 · 누적 ${g.xp} XP`}</div>
        </div>
      </div>
      <p class="lua-line">“${esc(lua.line)}”</p>
      <div class="lua-meta">
        <span class="lua-pill level">Lv.${lv.level} ${esc(lv.title)}</span>
        <span class="lua-pill">🔥 ${streak}일 연속</span>
        <span class="lua-pill" title="7일 연속마다 1개 지급 · 하루 빠지면 자동 사용">🧊 스트릭 프리즈 ${g.streakFreeze || 0}개</span>
        <span class="lua-pill">🏆 배지 ${g.badges.length}/${BADGES.length}</span>
      </div>
      <div class="level-chip-row" aria-label="CEFR 단계 빠른 변경">
        <span class="filter-label">단계</span>
        ${['A0', 'A0+', 'A1', 'A2'].map((lv) => `<button class="chip tiny ${curLevel === lv ? 'on' : ''}" data-set-level="${lv}">${lv} ${esc(levelLabel(lv).replace(lv, '').trim())}</button>`).join('')}
      </div>
      <p class="small muted freeze-note">${freezeNote ? esc(freezeNote) + ' — ' : ''}${freezeUsed.length ? '최근 보호일 ' + freezeUsed.map((d) => esc(d.slice(5))).join(', ') + ' · ' : ''}7일 연속 달성 시 프리즈 1개 지급(최대 2개 보관, 하루 빠지면 자동 사용).</p>
    </section>

    <section class="card costume-card">
      <h2 class="card-title">코스튬 · 무드 소품 <span class="mini-chip">${g.unlockedItems.length}/${ITEMS.length} 해금</span></h2>
      <p class="small muted">누적 XP·레벨·연속일 조건으로 해금돼요. 누르면 바로 착용(즉시 반영).</p>
      <div class="costume-grid">
        ${ITEMS.map((it) => {
          const unlocked = g.unlockedItems.includes(it.id);
          const equipped = g.equippedItem === it.id;
          return `<button class="costume-item ${equipped ? 'equipped' : ''} ${unlocked ? '' : 'locked'}" data-equip="${it.id}" ${unlocked ? '' : 'disabled'}>
            <span class="costume-icon">${it.icon}</span>
            <span class="costume-main"><b>${esc(it.name)}</b><small>${esc(unlocked ? it.desc : '🔒 ' + it.desc)}</small></span>
            ${equipped ? '<span class="costume-state on">착용 중</span>' : unlocked ? '<span class="costume-state">착용</span>' : '<span class="costume-state">잠김</span>'}
          </button>`;
        }).join('')}
      </div>
    </section>

    <section class="card badge-card">
      <h2 class="card-title">업적 배지 진열장 <span class="mini-chip">${g.badges.length}/${BADGES.length}</span></h2>
      <div class="badge-grid">
        ${BADGES.map((b) => {
          const earned = g.badges.includes(b.id);
          const dt = (g.badgeDates || {})[b.id];
          return `<div class="badge-cell ${earned ? 'earned' : 'locked'}" title="${esc(b.desc)}">
            <span class="badge-icon">${b.icon}</span>
            <span class="badge-name">${esc(b.name)}</span>
            <span class="badge-desc">${earned ? (dt ? esc(dt.slice(5)) + ' 획득' : '획득') : esc(b.desc)}</span>
          </div>`;
        }).join('')}
      </div>
      <p class="small muted tip-note">배지·레벨·코스튬 해금은 활동 즉시 토스트로 알려 드려요.</p>
    </section>

    <section class="card report-card">
      <div class="report-head">
        <div>
          <h2 class="card-title">이번 주 리포트 <span class="mini-chip domain">${esc(info.short)} · ${esc(info.name)}</span></h2>
          <p class="small muted">${fmtDay(rep.keys[0], { short: true })} ~ ${fmtDay(rep.keys[6], { short: true })} · ${esc(info.name)} 공부한 날 ${rep.studyDays}/7</p>
        </div>
        ${butter ? `<div class="butter-ring" id="langRing">${concentricRingSvg(langRings, { centerTop: `${weekXpTotal} XP`, centerBottom: '이번 주', size: 104, ariaLabel: '4개 언어 이번 주 동심원 진행률' })}</div>` : `<span class="big-pct">${rep.rate}<small>%</small></span>`}
      </div>
      <div class="week-chart">
        ${rep.perDay.map((d) => `
          <div class="week-col ${d.day === today ? 'today' : ''}">
            <div class="week-bar"><i style="height:${d.xp ? Math.max(8, Math.round((d.xp / maxXp) * 100)) : 2}%"></i></div>
            <span class="week-day">${fmtDay(d.day, { short: true }).replace(' ', '').slice(0, -3)}</span>
            <span class="week-xp">${d.xp || ''}</span>
          </div>`).join('')}
      </div>
      <div class="report-grid">
        <div><b>${rep.reviews}</b><span>${esc(info.short)} 복습 카드</span></div>
        <div><b>${rep.newDone}</b><span>새로 배운 카드</span></div>
        <div><b>${rep.rate}%</b><span>기억 성공률</span></div>
        <div><b>${rep.speaking}</b><span>역할극 완료</span></div>
        <div><b>${rep.lessons}</b><span>레슨 완료일</span></div>
        <div><b>${rep.weekDueAgain.length}</b><span>이번 주 Again 카드</span></div>
      </div>
      ${butter ? `<div class="ring-legend" id="langRingLegend" aria-label="언어별 이번 주 진행률 범례">
        ${weekByLang.map((w) => `<span class="rl-item"><i style="background:${RING_COLORS.lang[w.lang] || '#3d2b24'}"></i><b>${esc(langInfo(w.lang).short)}</b> ${w.xp} XP · ${w.reviews}장</span>`).join('')}
      </div>` : ''}
      <div class="rating-bars">
        <div class="rb again"><span>다시 ${rep.ratings.again}</span><i style="width:${totalRatings ? pct(rep.ratings.again, totalRatings) : 0}%"></i></div>
        <div class="rb good"><span>좋음 ${rep.ratings.good}</span><i style="width:${totalRatings ? pct(rep.ratings.good, totalRatings) : 0}%"></i></div>
        <div class="rb easy"><span>쉬움 ${rep.ratings.easy}</span><i style="width:${totalRatings ? pct(rep.ratings.easy, totalRatings) : 0}%"></i></div>
      </div>
      <button class="btn primary block" id="weekReviewBtn" ${rep.weekDueAgain.length ? '' : 'disabled'}>
        ${rep.weekDueAgain.length ? `이번 주 ${esc(info.short)} Again 카드 ${Math.min(15, rep.weekDueAgain.length)}장 복습하기 →` : `이번 주 ${esc(info.short)}에 Again 카드가 없어요`}
      </button>

      <div class="lang-week">
        <div class="sub-title">언어별 이번 주 (XP + 복습)</div>
        ${weekByLang.map((w) => `
          <div class="lang-week-row ${w.lang === cur ? 'on' : ''}">
            <span class="lw-code">${esc(langInfo(w.lang).short)}</span>
            <span class="lw-name">${esc(langInfo(w.lang).name)}</span>
            <span class="lw-bar"><i style="width:${Math.max(2, Math.round((w.score / weekMax) * 100))}%"></i></span>
            <span class="lw-num">${w.xp} XP · ${w.reviews}장</span>
          </div>`).join('')}
      </div>
    </section>

    <section class="card stats-card" id="statsCard">
      <div class="stats-head">
        <div>
          <h2 class="card-title">학습 잔디 & 복습 예측 <span class="mini-chip domain">${esc(info.short)}</span></h2>
          <p class="small muted">최근 ${heatRange}일 잔디 · 학습일 <b>${hstats.active}일</b> · 누적 ${hstats.totalXp} XP · 약 ${hstats.totalMin}분</p>
        </div>
        <div class="segmented tiny-seg heat-range-seg" role="group" aria-label="히트맵 기간">
          <button class="${heatRange === 7 ? 'on' : ''}" data-heat-range="7">7일</button>
          <button class="${heatRange === 30 ? 'on' : ''}" data-heat-range="30">30일</button>
        </div>
      </div>
      <div class="heatmap ${heatRange === 7 ? 'range-7' : 'range-30'}" id="heatmap" data-range="${heatRange}">
        ${heatCells.map((c) => `<span class="hm-cell lv-${c.level}" data-heat-day="${c.day}" data-level="${c.level}" data-xp="${c.xp}" title="${c.day} · ${c.xp} XP · ${Math.round(c.minutes)}분 · 복습 ${c.reviews}장"></span>`).join('')}
      </div>
      <div class="heat-legend"><span>적음</span><i class="hm-cell lv-0"></i><i class="hm-cell lv-1"></i><i class="hm-cell lv-2"></i><i class="hm-cell lv-3"></i><i class="hm-cell lv-4"></i><span>많음</span><span class="small muted">XP 기준</span></div>

      <div class="sub-block forecast-block">
        <div class="sub-title">향후 7일 예정 복습량 <span class="mini-chip">${esc(info.short)} · 총 ${fcTotal}장</span></div>
        <div class="forecast-chart" id="forecastChart">
          ${forecast.map((f) => `<div class="fc-col ${f.i === 0 ? 'today' : ''}" data-fc-day="${f.day}" data-fc-count="${f.count}">
            <span class="fc-count">${f.count || ''}</span>
            <span class="fc-bar"><i style="height:${f.count ? Math.max(8, Math.round((f.count / fcMax) * 100)) : 2}%"></i></span>
            <span class="fc-label">${esc(f.label)}</span>
          </div>`).join('')}
        </div>
        <p class="small muted">FSRS-lite due 예정일 기준 — 오늘은 밀린 카드 포함. 내일·3일·7일 뒤 다시 만나는 카드가 보여요.</p>
      </div>

      <div class="sub-block weak-block">
        <div class="sub-title">약점 Top 5 카드 <span class="mini-chip">${esc(info.short)}</span></div>
        ${weak.length ? `<div class="weak-list" id="weakList">
          ${weak.map(({ card, score }, i) => `<div class="weak-row" data-weak-card="${esc(card.id)}" data-weak-score="${score}">
            <span class="weak-rank">${i + 1}</span>
            <span class="weak-main"><b class="${articleClass(card.article)}">${card.article ? esc(card.article) + ' ' : ''}${esc(card.headword)}</b><small>${esc(card.meaning_ko)} · ${esc(card.cefr || 'A1')}</small></span>
            <span class="weak-meta"><span class="mini-chip">오답 ${card.mistakeCount || 0} · Again ${(card.fsrs && card.fsrs.lapses) || 0}</span></span>
          </div>`).join('')}
        </div>` : '<div class="empty-card small">아직 약점 카드가 없어요. 퀴즈·문법·스와이프에서 틀린 카드가 여기 모여요.</div>'}
        ${wb.total ? `<div class="weak-breakdown" id="weakBreakdown">
          <div class="wb-row"><span class="filter-label">언어별</span>${wb.byLang.map(([l, n]) => `<span class="mini-chip">${esc(langInfo(l).short)} ${n}</span>`).join('')}</div>
          <div class="wb-row"><span class="filter-label">품사별</span>${wb.byPos.map(([p, n]) => `<span class="mini-chip">${esc(posKo(p))} ${n}</span>`).join('')}</div>
        </div>` : ''}
        <button class="btn primary block" id="weakReviewBtn" ${weak.length ? '' : 'disabled'}>${weak.length ? `자주 틀린 카드 ${weak.length}장 모아 복습 →` : '약점 카드가 생기면 여기서 모아 복습'}</button>
      </div>
    </section>

    <section class="card profile-card">
      <h2 class="card-title">프로필 · 목표</h2>
      <div class="form-grid">
        <label>이름<input id="pName" value="${esc(prof.name)}"></label>
        <div class="form-two">
          <label>학습 언어<select id="pLang">${LANGS.map((l) => `<option value="${l.code}" ${prof.lang === l.code ? 'selected' : ''}>${l.name} (${l.native})</option>`).join('')}</select></label>
          <label>현재 CEFR (이 언어)<select id="pCefr">${['A0', 'A0+', 'A1', 'A2', 'B1', 'B2'].map((c) => `<option ${((prof.cefrByLang && prof.cefrByLang[cur]) || prof.cefr) === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        </div>
        <div class="goal-checks">
          ${goals.map(([v, l]) => `<label class="check-chip"><input type="checkbox" value="${v}" ${(prof.goal || []).includes(v) ? 'checked' : ''} data-goal> ${l}</label>`).join('')}
        </div>
        <div class="form-two">
          <label>하루 목표(분)<input id="pMin" type="number" min="5" max="60" step="5" value="${prof.dailyMin}"></label>
          <label>하루 새 카드<input id="pNew" type="number" min="1" max="15" value="${prof.settings.newPerDay}"></label>
        </div>
        <div class="form-two">
          <label>복습 최대(장)<input id="pMax" type="number" min="5" max="50" value="${prof.settings.maxReview}"></label>
          <label>쉐도잉 기본 속도<select id="pRate">${[0.6, 0.7, 0.8, 0.9, 1.0, 1.2].map((r) => `<option value="${r}" ${Number(prof.settings.voiceRate) === r ? 'selected' : ''}>${r}×</option>`).join('')}</select></label>
        </div>
        <button class="btn primary block" id="saveProfileBtn">프로필 저장</button>
      </div>
    </section>

    <section class="card theme-card">
      <h2 class="card-title">무드 테마 <span class="small muted">CSS 토큰 1곳만 바꾸면 스왑</span></h2>
      <div class="theme-grid">
        ${THEMES.map(([id, name, desc, sw]) => `
          <button class="theme-opt ${prof.settings.theme === id ? 'on' : ''}" data-theme-opt="${id}">
            <span class="theme-sw">${sw.map((c) => `<i style="background:${c}"></i>`).join('')}</span>
            <span class="theme-name">${esc(name)}</span>
            <span class="theme-desc">${esc(desc)}</span>
          </button>`).join('')}
      </div>
    </section>

    <section class="card backup-card">
      <h2 class="card-title">데이터 백업 <span class="small muted">JSON Export / Import</span></h2>
      <p class="small muted">저장 방식: <b>${esc(getStorageMode())}</b> + localStorage 미러 · 카드 ${state.vocab.length}장(4언어) · 문장 ${state.sentences.length}장 · 시도 ${state.attempts.length}회 · 시드 v${esc(String(state.seedVersion || 2))} · 게임 기록(배지 ${g.badges.length} · XP ${g.xp})</p>
      <div class="backup-actions">
        <button class="btn primary" id="exportBtn">JSON 내보내기</button>
        <button class="btn soft" id="importBtn">JSON 가져오기</button>
        <input type="file" id="importFile" accept="application/json,.json" hidden>
      </div>
      <p class="small muted">가져오기는 현재 기록을 백업 파일 내용으로 교체해요. 기기 변경·브라우저 초기화 전에 내보내 두세요.</p>
    </section>

    ${state.attempts.length ? `
    <section class="card attempt-card">
      <h2 class="card-title">최근 말하기 시도</h2>
      <div class="attempt-list">
        ${state.attempts.slice(0, 5).map((a) => {
          const sc = state.scenarios.find((s) => s.id === a.scenario_id);
          return `<div class="attempt-row"><span class="attempt-title">${esc(sc ? sc.title : a.scenario_id)}</span><span class="small muted">${a.mode === 'voice' ? '녹음' : '말하기'} · ${a.turns_spoken}턴 · ${relTime(a.savedAt || a.date)}</span></div>`;
        }).join('')}
      </div>
    </section>` : ''}

    <section class="card info-card">
      <h2 class="card-title small-title">앱 정보 · 설치</h2>
      <ul class="info-list">
        <li><b>NAYU Lang v3.1.0</b> · DeutschAtelier Edition · 로컬 독립 PWA · 서버·계정·비용 없음</li>
        <li>4개 언어(독일어 ${state.vocab.filter((c) => (c.lang || 'de') === 'de').length} · 영어 ${state.vocab.filter((c) => (c.lang || 'de') === 'en').length} · 프랑스어 ${state.vocab.filter((c) => (c.lang || 'de') === 'fr').length} · 중국어 ${state.vocab.filter((c) => (c.lang || 'de') === 'zh').length} = ${state.vocab.length}장) + 문장 ${state.sentences.length} · 시나리오 ${state.scenarios.length}개(${state.scenarios.reduce((n, s) => n + s.turns.length, 0)}턴) · 문법 드릴 ${seed && seed.grammar && seed.grammar.drills ? Object.values(seed.grammar.drills).reduce((n, a) => n + a.length, 0) : 48}문제 · 쉐도잉 40문장 · 병렬 리더 ${((state.reader && state.reader.stories) || []).length}편</li>
        <li>v2.1: 3D 아이콘 루아(무드 4 · 코스튬 4 이미지) + A0→A0+→A1→A2 순차 로드맵 · A0 입문 카드·문장·시나리오·첫걸음 드릴 추가</li>
        <li>v2.2: 5분 스와이프 미니게임(Drops식) · 문맥 빈칸(Cloze) · 받아쓰기(Dictation) · 병렬 읽기 리더 · 학습 잔디/복습 예측/약점 Top 5 · 주간 플래너+마일스톤 · der/die/das 색 상통일</li>
        <li>v2.3: 픽셀 RPG 테마(pixel) + 4테마 전환 · 픽셀 폰트 Galmuri11·Press Start 2P · 픽셀 아트 루아 스프라이트 8종(assets/lua_pixel) · 도트 보더/하드 오프셋 섀도/블록 게이지/레트로 탭바</li>
        <li>v2.4: 기본 테마를 <b>버터크림(butter)</b>으로 — 버터크림·은은한 폴카도트·다크 에스프레소 알약·세리프 헤딩(Cormorant Garamond)·동심원 진행률 링(CEFR 4단계·4언어)·파스텔 구름 위 3D 루아·플로팅 다크 필 하단 독(5탭+미니 루아) · 테마 5종 전환 · Drops 긴 독일어 단어(Entschuldigung) 줄바꿈 수정</li>
        <li>v2.5: 기본 테마를 <b>코게트 파스텔(coquette)</b>로 — 딸기우유 핑크 폴카도트 배경·블러시 핑크 깅엄 탑바·브라우저/폴더 탭 내비(데스크톱 상단 폴더 탭 · 모바일 플로팅 핑크 독)·하트 리본 카드 헤더·스크립트(Parisienne) 워드마크·연핑크 리마인더 바·동심원 진행률 링 · 테마 6종 전환 · 기능·데이터·localStorage 키 100% 유지</li>
        <li>v3.0: <b>DeutschAtelier Edition</b> — 닫힌 학습 루프 세션(표준 10분 · 바쁜 날 3분: 복습 인출 → 새 패턴 → 말하기·쉐도잉 → 리포트, 오답 자동 복습 예약) · 데스크톱 3단 대시보드(좌 내비 레일 · 중앙 학습 · 우 To-Do 사이드바) · 주 16시간 루틴 v2(카테고리 타이머 · 요일별 막대 · Mein Muster 인사이트) · D-day 목표일 & Pre-A1→C1 경로 지도 · 언어별 색 닻 · 오늘의 문장 카드 1장 · 오답 보충(Weak Queue) · 어순 빌더 · 테마 6종·기존 데이터 100% 유지</li>
        <li>v3.1: <b>🇩🇪 TestDaF 15M</b> — A0→TestDaF 4×4 15개월 로드맵 패널(#/tdaf): D-Day·게이트 3개 배너 · 2027-01 첫 주 시작 카드 · 15개월 월별 체크리스트 · 주간 16h 트래커 · 6개 대학 인정 요약표 · 0원 영어 최소 유지 루틴 (별도 localStorage 키 <code>nayu.lang.tdaf.v1</code> · 기존 데이터 100% 유지)</li>
        <li>저장: IndexedDB + localStorage 미러 + JSON 파일 백업 (v1/v2 데이터 자동 마이그레이션)</li>
        <li>오프라인: 서비스 워커가 앱 셸·시드 데이터를 캐시</li>
        <li>iPhone 설치: Safari 공유 → <b>홈 화면에 추가</b> (HTTPS 필요)</li>
        <li>공식 콘텐츠는 링크로만 열며 본문을 복제하지 않아요.</li>
        <li>현재 ${esc(info.name)} 복습 due ${dc.totalDue}장 (밀린 ${dc.dueLearning} · 새 카드 ${dc.newLeft})</li>
      </ul>
    </section>
  `;

  bindLangSwitch(root, ctx);
  root.addEventListener('click', async (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); navigate(go.getAttribute('data-go')); return; }
    const lvQuick = e.target.closest('[data-set-level]');
    if (lvQuick) {
      const lv = lvQuick.getAttribute('data-set-level');
      if (lv !== currentLevel(state, cur) && setLevel(cur, lv)) {
        toast(`학습 단계: ${lv} ${levelLabel(lv).replace(lv, '').trim()}로 이동!`);
        ctx.refresh();
      }
      return;
    }
    if (e.target.closest('#weekReviewBtn')) { navigate('#/review?scope=week'); return; }
    if (e.target.closest('#weakReviewBtn')) { navigate('#/review?scope=weak'); return; }
    const hr = e.target.closest('[data-heat-range]');
    if (hr) { heatRange = Number(hr.getAttribute('data-heat-range')) || 30; ctx.refresh(); return; }
    const eq = e.target.closest('[data-equip]');
    if (eq) {
      const id = eq.getAttribute('data-equip');
      const item = ITEMS.find((i) => i.id === id);
      if (equipItem(id)) {
        toast('착용: ' + (item ? item.icon + ' ' + item.name : id));
        ctx.refresh();
      } else {
        toast(item ? `🔒 ${item.desc}` : '아직 잠긴 코스튬이에요', { warn: true });
      }
      return;
    }
    const th = e.target.closest('[data-theme-opt]');
    if (th) {
      const t = th.getAttribute('data-theme-opt');
      commit((st) => { st.profile.settings.theme = t; });
      toast('테마 적용: ' + (THEMES.find((x) => x[0] === t) || [, t])[1]);
      ctx.refresh();
      return;
    }
    if (e.target.closest('#saveProfileBtn')) {
      const name = root.querySelector('#pName').value.trim() || '나현';
      const lang = root.querySelector('#pLang').value;
      const cefr = root.querySelector('#pCefr').value;
      const dailyMin = Math.max(5, Math.min(60, Number(root.querySelector('#pMin').value) || 10));
      const newPerDay = Math.max(1, Math.min(15, Number(root.querySelector('#pNew').value) || 5));
      const maxReview = Math.max(5, Math.min(50, Number(root.querySelector('#pMax').value) || 15));
      const voiceRate = Number(root.querySelector('#pRate').value) || 0.9;
      const goal = Array.from(root.querySelectorAll('[data-goal]:checked')).map((c) => c.value);
      commit((st) => {
        st.profile.name = name; st.profile.lang = lang; st.profile.cefr = cefr;
        if (!st.profile.cefrByLang) st.profile.cefrByLang = {};
        st.profile.cefrByLang[lang] = cefr;
        st.profile.dailyMin = dailyMin;
        st.profile.goal = goal.length ? goal : ['general'];
        st.profile.settings.newPerDay = newPerDay; st.profile.settings.maxReview = maxReview; st.profile.settings.voiceRate = voiceRate;
      });
      toast('프로필 저장 완료');
      ctx.refresh();
      return;
    }
    if (e.target.closest('#exportBtn')) {
      const d = new Date();
      const fn = `nayu-lang-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
      downloadText(fn, exportBackupText(), 'application/json');
      toast('백업 파일을 내려받았어요: ' + fn);
      return;
    }
    if (e.target.closest('#importBtn')) {
      root.querySelector('#importFile').click();
      return;
    }
  });

  root.querySelector('#importFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const text = await file.text();
    e.target.value = '';
    try {
      const st0 = getState();
      const ok = await confirmModal({
        title: '백업 가져오기',
        message: `‘${file.name}’ 내용으로 현재 기록을 교체할까요? 지금 기록(${st0.vocab.filter((c) => c.fsrs.last_review).length}장 학습)은 덮어써져요.`,
        confirmLabel: '가져와서 교체', cancelLabel: '취소', danger: true
      });
      if (!ok) return;
      await importBackup(text);
      toast('백업을 복원했어요!');
      ctx.refresh();
    } catch (err) {
      console.warn(err);
      toast(err.message || '백업 파일을 읽지 못했어요.', { warn: true, ms: 3000 });
    }
  });

  return root;
}
