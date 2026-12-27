/* ============================================================
 * anchors.js — v3.0 언어별 '핵심 색 닻' (문법 색 코딩)
 * ------------------------------------------------------------
 *  DE: der 파랑 · die 로즈 · das 초록 (리본 색으로 성 외우기)
 *  FR: le 파랑 · la 로즈 · les 초록
 *  EN: Noun 파랑 · Verb 로즈 · Time 초록 (품사·시제)
 *  ZH: 1성 파랑 · 2성 로즈 · 3성 초록 · 4성 강조색 (성조)
 *  색 토큰은 테마 공통 변수(--der/--die/--das/--accent)를 재사용한다.
 * ============================================================ */
import { esc } from './ui.js';

export const ANCHORS = {
  de: {
    note: '관사 색 닻: 리본 색으로 성 외우기',
    items: [
      { label: 'der', desc: '남성', cls: 'der' },
      { label: 'die', desc: '여성', cls: 'die' },
      { label: 'das', desc: '중성', cls: 'das' }
    ]
  },
  fr: {
    note: '관사 색 닻: le · la · les',
    items: [
      { label: 'le', desc: '남성', cls: 'der' },
      { label: 'la', desc: '여성', cls: 'die' },
      { label: 'les', desc: '복수', cls: 'das' }
    ]
  },
  en: {
    note: '품사·시제 색 닻: N · V · Time',
    items: [
      { label: 'Noun', desc: '명사·사물', cls: 'der' },
      { label: 'Verb', desc: '동사·행동', cls: 'die' },
      { label: 'Time', desc: '시제·시간표현', cls: 'das' }
    ]
  },
  zh: {
    note: '성조 색 닻: 1 · 2 · 3 · 4성',
    items: [
      { label: '1성', desc: '高平 ˉ', cls: 'der' },
      { label: '2성', desc: '上昇 ˊ', cls: 'die' },
      { label: '3성', desc: '低降升 ˇ', cls: 'das' },
      { label: '4성', desc: '下降 ˋ', cls: 'tone4' }
    ]
  }
};

export function anchorSet(lang) {
  return ANCHORS[lang] || ANCHORS.de;
}

/** 홈 히어로용 색 닻 리본 칩 그룹 */
export function anchorHtml(lang) {
  const set = anchorSet(lang);
  return `<div class="anchor-group" role="group" aria-label="${esc(set.note)}">
    ${set.items.map((it) => `<span class="anchor-chip anchor-${it.cls}" title="${esc(it.label)} ${esc(it.desc)}"><b>${esc(it.label)}</b><small>${esc(it.desc)}</small></span>`).join('')}
  </div>`;
}

/** 범례(한 줄) */
export function anchorLegend(lang) {
  const set = anchorSet(lang);
  return `<span class="anchor-legend" aria-label="${esc(set.note)}">${set.items.map((it) => `<span class="al-item anchor-${it.cls}"><i></i><b>${esc(it.label)}</b> ${esc(it.desc)}</span>`).join('')}</span>`;
}
