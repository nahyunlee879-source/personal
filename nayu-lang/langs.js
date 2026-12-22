/* ============================================================
 * langs.js — 다언어(독일어·영어·프랑스어·중국어) 메타데이터 + 헬퍼
 * ============================================================ */
import { setActiveLang } from './store.js';
import { toast } from './ui.js';
import { currentLevel } from './curriculum.js';

export const LANGS = [
  { code: 'de', name: '독일어', native: 'Deutsch', short: 'DE', tts: 'de-DE', flag: '🇩🇪' },
  { code: 'en', name: '영어', native: 'English', short: 'EN', tts: 'en-US', flag: '🇬🇧' },
  { code: 'fr', name: '프랑스어', native: 'Français', short: 'FR', tts: 'fr-FR', flag: '🇫🇷' },
  { code: 'zh', name: '중국어', native: '中文', short: 'ZH', tts: 'zh-CN', flag: '🇨🇳' }
];

export const LANG_CODES = LANGS.map((l) => l.code);

export function langInfo(code) {
  return LANGS.find((l) => l.code === code) || LANGS[0];
}
export function langName(code) { return langInfo(code).name; }
export function langShort(code) { return langInfo(code).short; }
export function ttsLang(code) { return langInfo(code).tts; }
export function activeLang(state) { return (state && state.profile && state.profile.lang) || 'de'; }

/** 언어 선택 바 HTML (모든 뷰 상단에 공통 배치) */
export function langBarHtml(state) {
  const cur = activeLang(state);
  return `
    <div class="lang-bar" role="tablist" aria-label="학습 언어 선택">
      ${LANGS.map((l) => `
        <button class="lang-pill ${l.code === cur ? 'on' : ''}" data-lang-switch="${l.code}" role="tab" aria-selected="${l.code === cur}">
          <span class="lp-code">${l.short}</span><span class="lp-name">${l.name}</span>
        </button>`).join('')}
      <span class="lang-note">${cur === 'de' ? '문법 드릴 · 격변화 포함' : cur === 'en' ? '외주 영어 30문장 포함' : cur === 'fr' ? 'TV5MONDE · RFI 무료 링크' : 'CCTV · ChinesePlus 무료 링크'}</span>
    </div>`;
}

/** 클릭 위임: 뷰 root에 한 번 붙이면 [data-lang-switch] 클릭을 처리 */
export function bindLangSwitch(root, ctx) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lang-switch]');
    if (!b) return;
    const code = b.getAttribute('data-lang-switch');
    if (code === activeLang(ctx.state)) return;
    e.preventDefault();
    setActiveLang(code);
    toast('학습 언어: ' + langInfo(code).name + ' ' + langInfo(code).native);
    ctx.refresh();
  });
}

/** 시드에서 언어별 소스(공식 무료 링크 포함)만 추리기 */
export function sourcesForLang(state, lang) {
  return (state.sources || []).filter((s) => (s.lang || 'de') === lang);
}

export function tracksForLang(state, lang) {
  return (state.tracks || []).filter((t) => (t.lang || 'de') === lang);
}

export function defaultTrackId(state, lang) {
  const list = tracksForLang(state, lang);
  // v2.1: 현재 레벨(A0/A0+)의 앱 내 트랙을 최우선 추천
  const level = currentLevel(state, lang);
  const levelPref = level === 'A0' ? `track_a0_${lang}` : level === 'A0+' ? `track_a0p_${lang}` : null;
  if (levelPref && list.some((t) => t.id === levelPref)) return levelPref;
  const map = { de: 'track_nicos_a1', en: 'track_en_official', fr: 'track_fr_tv5monde', zh: 'track_zh_cctv' };
  if (list.some((t) => t.id === map[lang])) return map[lang];
  return list[0] ? list[0].id : null;
}
