/* ============================================================
 * character.js — 루아(LUA) 미니멀 컴패니언 아바타 (SVG) + 대사
 * ------------------------------------------------------------
 * 버튜버 부캐 '루아'에서 영감: 달·별·크롬·아틀리에 모티브.
 * 상태 4종: idle(대기) / cheer(응원) / praise(칭찬) / remind(복습 리마인드)
 * 코스튬: moon_beret · silver_headset · curator_glasses · lilac_scarf · golden_nib
 * 색은 테마 토큰(var(--accent) 등)을 따라가서 glass/pastel/editorial 모두 어울린다.
 * ============================================================ */

export const MOOD_LABEL = { idle: '대기', cheer: '응원', praise: '칭찬', remind: '복습 리마인드' };

/* ---------- v2.1 3D 아이콘 이미지 (assets/lua/*.png) ---------- */
export const LUA_IMG_BASE = './assets/lua/';
export const MOOD_IMG = {
  idle: 'lua_idle.png',
  cheer: 'lua_cheer.png',
  praise: 'lua_praise.png',
  remind: 'lua_remind.png'
};
/** 코스튬별 3D 아이콘 (달빛 베레는 무드 이미지 자체에 포함) */
export const ITEM_IMG = {
  moon_beret: null,
  silver_headset: 'lua_headset.png',
  curator_glasses: 'lua_glasses.png',
  lilac_scarf: 'lua_scarf.png',
  golden_nib: 'lua_nib.png'
};

/* ---------- v2.3 픽셀 아트 스프라이트 (assets/lua_pixel/*.png, 256×256) ---------- */
export const LUA_PIXEL_BASE = './assets/lua_pixel/';
export const MOOD_IMG_PIXEL = {
  idle: 'lua_idle.png',
  cheer: 'lua_cheer.png',
  praise: 'lua_praise.png',
  remind: 'lua_remind.png'
};
export const ITEM_IMG_PIXEL = {
  moon_beret: null,
  silver_headset: 'lua_headset.png',
  curator_glasses: 'lua_glasses.png',
  lilac_scarf: 'lua_scarf.png',
  golden_nib: 'lua_nib.png'
};

/* ---------- v2.4 버터크림용 3D 루아 컷아웃 (assets/lua_butter/*.png, 320×320 투명 PNG) ----------
 * 기존 3D 클레이 아이콘(assets/lua/*.png)에서 배경만 투명하게 파생한 컷아웃.
 * butter 테마에서만 사용하고, 나머지 테마는 원본 assets/lua 또는 lua_pixel 그대로. */
export const LUA_BUTTER_BASE = './assets/lua_butter/';

/** 지금 화면 테마가 픽셀(pixel)인지 — 픽셀 테마에선 픽셀 스프라이트, 나머지는 3D 클레이 이미지 */
export function isPixelTheme() {
  try { return typeof document !== 'undefined' && document.documentElement.dataset.theme === 'pixel'; }
  catch (e) { return false; }
}

/** v2.4~: 지금 화면 테마가 투명 컷아웃 3D 루아(assets/lua_butter)를 쓰는지 — butter · v2.5 coquette */
export function isButterTheme() {
  try {
    const t = typeof document !== 'undefined' && document.documentElement.dataset.theme;
    return t === 'butter' || t === 'coquette';
  } catch (e) { return false; }
}

/** 테마별 루아 이미지 경로: pixel → lua_pixel · butter → lua_butter · 그 외 → lua(3D 클레이) */
export function luaImageSrcForTheme(mood = 'idle', item = 'moon_beret') {
  if (isPixelTheme()) return luaImageSrc(mood, item, true);
  if (isButterTheme()) {
    const itemFile = ITEM_IMG[item];
    return LUA_BUTTER_BASE + (itemFile || MOOD_IMG[mood] || MOOD_IMG.idle);
  }
  return luaImageSrc(mood, item, false);
}

/** 루아 이미지 경로 — pixel 테마면 assets/lua_pixel, 그 외엔 3D assets/lua */
export function luaImageSrc(mood = 'idle', item = 'moon_beret', pixel = isPixelTheme()) {
  const base = pixel ? LUA_PIXEL_BASE : LUA_IMG_BASE;
  const items = pixel ? ITEM_IMG_PIXEL : ITEM_IMG;
  const moods = pixel ? MOOD_IMG_PIXEL : MOOD_IMG;
  const itemFile = items[item];
  if (itemFile) return base + itemFile;
  return base + (moods[mood] || moods.idle);
}

/** 루아 아이콘 <img> — 무드/코스튬/테마에 따라 이미지가 바뀐다 */
export function characterImg({ mood = 'idle', item = 'moon_beret', size = 80, cls = '' } = {}) {
  const pixel = isPixelTheme();
  const butter = !pixel && isButterTheme();
  const src = luaImageSrcForTheme(mood, item);
  const kind = pixel ? 'is-pixel' : butter ? 'is-clay is-butter-cut' : 'is-clay';
  return `<img class="lua-img mood-${escAttr(mood)} ${kind} ${escAttr(cls)}" src="${src}" width="${size}" height="${size}" data-mood="${escAttr(mood)}" data-item="${escAttr(item)}" data-pixel="${pixel ? '1' : '0'}" data-butter="${butter ? '1' : '0'}" alt="LUA 캐릭터 (${escAttr(MOOD_LABEL[mood] || mood)})" draggable="false" decoding="async">`;
}

function escAttr(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function stars() {
  return `
    <path d="M99 20 l1.6 3.6 3.6 1.6 -3.6 1.6 -1.6 3.6 -1.6 -3.6 -3.6 -1.6 3.6 -1.6 Z" fill="var(--accent)" opacity=".85"/>
    <circle cx="103" cy="42" r="1.2" fill="var(--accent-2)" opacity=".9"/>
    <circle cx="16" cy="52" r="1.1" fill="var(--accent)" opacity=".7"/>
    <path d="M18 22 l1 2.2 2.2 1 -2.2 1 -1 2.2 -1 -2.2 -2.2 -1 2.2 -1 Z" fill="var(--accent-2)" opacity=".7"/>`;
}

function moonCrescent() {
  return `<path d="M30 12 A15 15 0 1 0 45 35 A11.5 11.5 0 1 1 30 12 Z" fill="var(--accent)" opacity=".9"/>`;
}

function beret() {
  return `
    <g class="lua-beret">
      <path d="M30 38 Q30 22 60 20 Q92 22 90 38 Q76 33 60 34 Q44 33 30 38 Z" fill="var(--accent-2)" opacity=".92"/>
      <path d="M56 20 q2 -5 5 -6" stroke="var(--accent-2)" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M40 30 Q60 25 80 30" stroke="#fff" stroke-width="1.1" opacity=".45" fill="none" stroke-linecap="round"/>
      <circle cx="79" cy="30" r="2.6" fill="var(--accent)"/>
    </g>`;
}

function headset() {
  return `
    <g class="lua-headset">
      <path d="M34 54 Q34 26 60 26 Q86 26 86 54" stroke="#cfd6e6" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M34 54 Q34 26 60 26 Q86 26 86 54" stroke="#ffffff" stroke-width="1.2" fill="none" opacity=".6" stroke-linecap="round"/>
      <rect x="27" y="50" width="12" height="19" rx="6" fill="#dfe5f2" stroke="#9aa6c0" stroke-width="1"/>
      <rect x="81" y="50" width="12" height="19" rx="6" fill="#dfe5f2" stroke="#9aa6c0" stroke-width="1"/>
      <path d="M34 67 Q34 78 46 80" stroke="#aeb8cf" stroke-width="2" fill="none" stroke-linecap="round"/>
      <circle cx="47" cy="80" r="2.4" fill="var(--accent)"/>
    </g>`;
}

function glasses() {
  return `
    <g class="lua-glasses">
      <circle cx="49" cy="62" r="9.5" fill="rgba(255,255,255,.08)" stroke="#e6c27a" stroke-width="2"/>
      <circle cx="71" cy="62" r="9.5" fill="rgba(255,255,255,.08)" stroke="#e6c27a" stroke-width="2"/>
      <path d="M58.5 62 Q60 60 61.5 62" stroke="#e6c27a" stroke-width="2" fill="none"/>
      <path d="M39.5 60 L32 56 M80.5 60 L88 56" stroke="#e6c27a" stroke-width="1.8" stroke-linecap="round"/>
    </g>`;
}

function scarf() {
  return `
    <g class="lua-scarf">
      <path d="M40 90 Q60 100 80 90 Q82 98 78 103 Q60 110 42 103 Q38 98 40 90 Z" fill="#b79be6" opacity=".95"/>
      <path d="M70 100 Q76 110 72 118 L62 116 Q66 106 62 99 Z" fill="#a98bd9" opacity=".95"/>
      <path d="M42 94 Q60 102 78 94" stroke="#fff" stroke-width="1.1" opacity=".35" fill="none"/>
    </g>`;
}

function goldenNib() {
  return `
    <g class="lua-nib">
      <path d="M84 50 Q96 38 98 22 Q86 32 80 46 Z" fill="#e8c15c" stroke="#c69a32" stroke-width="1"/>
      <path d="M84 50 Q92 40 97 26" stroke="#a97f1e" stroke-width="1" fill="none"/>
      <circle cx="82.5" cy="48" r="2.2" fill="#c69a32"/>
    </g>`;
}

function eyes(mood) {
  if (mood === 'praise') {
    return `
      <path d="M45 63 Q49 57 53 63" stroke="#2c2438" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M67 63 Q71 57 75 63" stroke="#2c2438" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M40 48 l1.4 3 3 1.4 -3 1.4 -1.4 3 -1.4 -3 -3 -1.4 3 -1.4 Z" fill="var(--accent)"/>
      <path d="M82 44 l1.1 2.4 2.4 1.1 -2.4 1.1 -1.1 2.4 -1.1 -2.4 -2.4 -1.1 2.4 -1.1 Z" fill="var(--accent-2)"/>`;
  }
  if (mood === 'cheer') {
    return `
      <path d="M46 64 Q50 59 54 64" stroke="#2c2438" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M66 64 Q70 59 74 64" stroke="#2c2438" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  }
  if (mood === 'remind') {
    return `
      <path d="M45 54 Q50 51 55 54" stroke="#2c2438" stroke-width="2" fill="none" stroke-linecap="round"/>
      <circle cx="50" cy="64" r="2.6" fill="#2c2438"/>
      <circle cx="70" cy="64" r="2.6" fill="#2c2438"/>
      <path d="M42 47 Q50 43 57 47" stroke="#7a6a8f" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      <path d="M84 40 Q92 36 93 46 Q88 48 86 44" fill="var(--accent)" opacity=".9"/>`;
  }
  // idle
  return `
    <path d="M46 63 Q50 65 54 63" stroke="#2c2438" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M66 63 Q70 65 74 63" stroke="#2c2438" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
}

function mouth(mood) {
  if (mood === 'praise') return `<path d="M55 72 Q60 78 65 72 Z" fill="#b0524f" opacity=".85"/>`;
  if (mood === 'cheer') return `<path d="M56 73 Q60 77 64 73" stroke="#8b4a55" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  if (mood === 'remind') return `<ellipse cx="60" cy="74" rx="2.2" ry="2.6" fill="#8b4a55"/>`;
  return `<path d="M57 74 Q60 75.5 63 74" stroke="#8b4a55" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
}

/** 루아 아바타 SVG 문자열 */
export function characterSvg({ mood = 'idle', item = 'moon_beret', size = 84, cls = '' } = {}) {
  const hasBeret = item === 'moon_beret';
  const accessories = [
    item === 'silver_headset' ? headset() : '',
    item === 'curator_glasses' ? glasses() : '',
    item === 'lilac_scarf' ? scarf() : '',
    item === 'golden_nib' ? goldenNib() : ''
  ].join('');
  return `
  <svg class="lua-svg mood-${mood} ${cls}" width="${size}" height="${size}" viewBox="0 0 120 120" role="img" aria-label="LUA 캐릭터 (${MOOD_LABEL[mood] || mood})">
    <defs>
      <radialGradient id="luaHalo" cx="50%" cy="42%" r="60%">
        <stop offset="0%" stop-color="var(--accent)" stop-opacity=".34"/>
        <stop offset="70%" stop-color="var(--accent-2)" stop-opacity=".12"/>
        <stop offset="100%" stop-color="var(--accent-2)" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="luaHair" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--accent-2)" stop-opacity=".85"/>
        <stop offset="100%" stop-color="var(--accent)" stop-opacity=".8"/>
      </linearGradient>
      <linearGradient id="luaDress" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="var(--accent)" stop-opacity=".65"/>
        <stop offset="100%" stop-color="var(--accent-2)" stop-opacity=".45"/>
      </linearGradient>
    </defs>
    <circle cx="60" cy="62" r="54" fill="url(#luaHalo)"/>
    ${stars()}
    ${moonCrescent()}
    <!-- back hair -->
    <path d="M30 68 Q27 37 60 33 Q93 37 90 68 Q90 86 82 92 L38 92 Q30 86 30 68 Z" fill="url(#luaHair)" opacity=".92"/>
    <!-- shoulders / atelier pinafore -->
    <path d="M42 92 Q60 100 78 92 L86 114 Q60 122 34 114 Z" fill="url(#luaDress)"/>
    <path d="M56 96 l4 5 4 -5" stroke="#fff" stroke-width="1.4" fill="none" opacity=".65" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- face -->
    <ellipse cx="60" cy="63" rx="20" ry="21" fill="#f7edf4"/>
    <ellipse cx="60" cy="63" rx="20" ry="21" fill="var(--accent)" opacity=".08"/>
    <!-- fringe -->
    <path d="M40 55 Q42 37 60 36 Q78 37 80 55 Q72 45 62 47 Q58 44 54 48 Q46 46 40 55 Z" fill="url(#luaHair)" opacity=".95"/>
    <!-- blush -->
    <ellipse cx="44" cy="71" rx="4.2" ry="2.2" fill="#e0a8c8" opacity=".5"/>
    <ellipse cx="76" cy="71" rx="4.2" ry="2.2" fill="#e0a8c8" opacity=".5"/>
    ${eyes(mood)}
    ${mouth(mood)}
    ${hasBeret ? beret() : `<circle cx="82" cy="47" r="2.6" fill="var(--accent)" opacity=".9"/>`}
    ${accessories}
  </svg>`;
}

/** 오늘 상태로 무드 결정 */
export function luaMood(state, today, dc) {
  const d = (state.daily && state.daily[today]) || {};
  const reviews = d.reviews_done || 0;
  const grammar = d.grammar_done || 0;
  const speaking = d.speaking_done || 0;
  const shadow = d.shadowing_done || 0;
  const allSteps = reviews > 0 && d.lesson_done && d.output_done;
  if (allSteps || (d.xp || 0) >= 50) return 'praise';
  if (reviews + grammar + speaking + shadow > 0) return 'cheer';
  const due = dc ? dc.totalDue : 0;
  const mistakes = (state.vocab || []).some((c) => (c.fsrs && c.fsrs.history || []).some((h) => h.d === today && h.r === 'mistake'));
  if (due > 0 || mistakes) return 'remind';
  return 'idle';
}

const LINES = {
  idle: [
    '…일단 앉아. 10분이면 돼.',
    '오늘 아직 안 했지. 나는 다 보고 있어.',
    '시작이 제일 귀찮은 거 알아. 첫 카드만 눌러.'
  ],
  cheer: [
    '{xp} XP. …나쁘지 않아.',
    '방금 거, 제법이었어. 틀린 건 내가 기억해 뒀어.',
    '오늘 {done}/3 단계. 이 페이스면 어렵지 않아.'
  ],
  praise: [
    '오늘 3단계 완료. 그 집요함, 좋아해.',
    '할 건 다 했어. 이제 쉬어도 돼.',
    '완주했네. …뿌듯한 거, 숨기지 않아도 돼.'
  ],
  remind: [
    '복습 {due}장 밀려 있어. 피곤한 거 알아. 그래도 10분.',
    '오늘 오답 {mistakes}장이 기다려. 지금 넘기면 또 만나.',
    '할 건 {due}장뿐이야. …내가 옆에 있을게.'
  ]
};

/** 루아 한마디: {mood, moodLabel, line} */
export function luaLine(state, today, dc) {
  const mood = luaMood(state, today, dc);
  const d = (state.daily && state.daily[today]) || {};
  const g = state.gamification || {};
  const steps = [((d.reviews_done || 0) > 0 || (dc && dc.totalDue === 0)), !!d.lesson_done, !!d.output_done];
  const done = steps.filter(Boolean).length;
  const mistakes = (state.vocab || []).filter((c) => (c.fsrs && c.fsrs.history || []).some((h) => h.d === today && h.r === 'mistake')).length;
  const dayNum = Math.floor(new Date(today + 'T00:00:00').getTime() / 86400000);
  const variant = LINES[mood] || LINES.idle;
  const idx = ((dayNum % variant.length) + variant.length) % variant.length;
  const line = variant[idx]
    .replace('{xp}', String(d.xp || 0))
    .replace('{done}', String(done))
    .replace('{due}', String(dc ? dc.totalDue : 0))
    .replace('{mistakes}', String(mistakes));
  return { mood, moodLabel: MOOD_LABEL[mood], line, level: g.level || 1, xp: g.xp || 0 };
}
