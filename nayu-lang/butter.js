/* ============================================================
 * butter.js — v2.4 버터크림(butter) · v2.5 코게트 파스텔(coquette) 장식 헬퍼
 * ------------------------------------------------------------
 *  · 동심원 진행률 링 SVG (IMG_2671 시그니처 — stroke-dasharray)
 *  · 테마/링 컬러 상수
 * 링은 butter 테마에서만 렌더된다(다른 4개 테마는 기존 마크업 그대로).
 * ============================================================ */
import { esc } from './ui.js';

/** 링 컬러 (CSS 변수 --ring-1..4로 테마가 정한다: butter=에스프레소·더스티로즈·허니버터·세이지 / coquette=베리·로즈·피치·세이지) */
export const RING_COLORS = {
  cefr: ['var(--ring-1, #3d2b24)', 'var(--ring-2, #d18a9c)', 'var(--ring-3, #d7b269)', 'var(--ring-4, #8fb79b)'],
  lang: { de: 'var(--ring-1, #3d2b24)', en: 'var(--ring-2, #d18a9c)', fr: 'var(--ring-3, #d7b269)', zh: 'var(--ring-4, #8fb79b)' }
};

export function isButterTheme() {
  try { return typeof document !== 'undefined' && document.documentElement.dataset.theme === 'butter'; }
  catch (e) { return false; }
}

/** 동심원 진행률 링을 쓰는 테마(버터크림 · 코게트 파스텔) */
export function isRingTheme() {
  try {
    const t = typeof document !== 'undefined' && document.documentElement.dataset.theme;
    return t === 'butter' || t === 'coquette';
  } catch (e) { return false; }
}

/**
 * 동심원 진행률 링 SVG.
 * rings: [{ label, pct, color }] — 바깥쪽 링부터 순서대로
 * opts: { centerTop, centerBottom, size, ariaLabel }
 */
export function concentricRingSvg(rings = [], { centerTop = '', centerBottom = '', size = 96, ariaLabel = '동심원 진행률' } = {}) {
  const list = (Array.isArray(rings) ? rings : []).slice(0, 5);
  const stroke = 7;
  const outer = 50;
  const gap = 9;
  const radii = list.map((_, i) => outer - i * gap);
  const track = radii.map((r) => `<circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--ring-track, #f1e7dc)" stroke-width="${stroke}"/>`).join('');
  const arcs = list.map((ring, i) => {
    const pct = Math.max(0, Math.min(100, Number(ring.pct) || 0));
    if (pct <= 0) return '';
    const r = radii[i];
    const c = 2 * Math.PI * r;
    const dash = Math.max(0.01, (c * pct) / 100);
    return `<circle class="cr-arc" cx="60" cy="60" r="${r}" fill="none" style="stroke:${esc(ring.color || 'var(--ring-1, #3d2b24)')}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${dash.toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 60 60)" data-label="${esc(ring.label || '')}" data-pct="${pct}"/>`;
  }).join('');
  const topText = centerTop ? `<text x="60" y="57" text-anchor="middle" class="cr-top">${esc(centerTop)}</text>` : '';
  const botText = centerBottom ? `<text x="60" y="73" text-anchor="middle" class="cr-bot">${esc(centerBottom)}</text>` : '';
  return `<svg class="concentric-ring" viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="${esc(ariaLabel)}">${track}${arcs}${topText}${botText}</svg>`;
}
