/* ============================================================
 * ui.js — 공통 UI 유틸 (DOM 헬퍼 · toast · modal · TTS · 녹음)
 * ============================================================ */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** HTML 문자열 → Element */
export function html(str) {
  const t = document.createElement('template');
  t.innerHTML = str.trim();
  return t.content.firstElementChild;
}

export function on(root, sel, evt, handler) {
  $$(sel, root).forEach((el) => el.addEventListener(evt, handler));
}

/* v2.3 — 픽셀 스타일 SVG 아이콘 (crispEdges 도트 블록. stroke 없이 채움만 사용) */
const P = 'shape-rendering="crispEdges"'; // pixel icon 공통 속성 (compact)
const icons = {
  today: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><rect x="10" y="2" width="4" height="3"/><rect x="10" y="19" width="4" height="3"/><rect x="2" y="10" width="3" height="4"/><rect x="19" y="10" width="3" height="4"/><rect x="5" y="5" width="3" height="3"/><rect x="16" y="5" width="3" height="3"/><rect x="5" y="16" width="3" height="3"/><rect x="16" y="16" width="3" height="3"/><path d="M7 7h10v10H7zM9 9v6h6V9z" fill-rule="evenodd"/></svg>`,
  learn: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><path d="M3 5h8v15H3zM13 5h8v15h-8z" fill-rule="evenodd"/><rect x="5" y="8" width="4" height="2" fill="var(--tab-bg, #262040)"/><rect x="15" y="8" width="4" height="2" fill="var(--tab-bg, #262040)"/><rect x="5" y="12" width="4" height="2" fill="var(--tab-bg, #262040)"/><rect x="15" y="12" width="4" height="2" fill="var(--tab-bg, #262040)"/></svg>`,
  library: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/></svg>`,
  speak: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><rect x="9" y="3" width="6" height="10"/><rect x="6" y="10" width="2" height="5"/><rect x="16" y="10" width="2" height="5"/><rect x="8" y="15" width="8" height="2"/><rect x="11" y="17" width="2" height="3"/><rect x="8" y="20" width="8" height="2"/></svg>`,
  me: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><rect x="8" y="3" width="8" height="8"/><rect x="10" y="11" width="4" height="2"/><path d="M4 21v-4h2v-2h2v-1h8v1h2v2h2v4z"/></svg>`,
  play: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><rect x="8" y="4" width="3" height="16"/><rect x="11" y="6" width="3" height="12"/><rect x="14" y="9" width="3" height="6"/><rect x="17" y="11" width="2" height="2"/></svg>`,
  speaker: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><rect x="3" y="9" width="3" height="6"/><rect x="6" y="7" width="3" height="10"/><rect x="9" y="4" width="3" height="16"/><rect x="15" y="8" width="2" height="2"/><rect x="17" y="10" width="2" height="4"/><rect x="15" y="14" width="2" height="2"/><rect x="19" y="6" width="2" height="2"/><rect x="21" y="8" width="1" height="8"/><rect x="19" y="16" width="2" height="2"/></svg>`,
  mic: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><rect x="9" y="3" width="6" height="10"/><rect x="6" y="10" width="2" height="5"/><rect x="16" y="10" width="2" height="5"/><rect x="8" y="15" width="8" height="2"/><rect x="11" y="17" width="2" height="3"/><rect x="8" y="20" width="8" height="2"/></svg>`,
  back: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><rect x="7" y="11" width="12" height="2"/><rect x="9" y="9" width="2" height="2"/><rect x="11" y="7" width="2" height="2"/><rect x="9" y="13" width="2" height="2"/><rect x="11" y="15" width="2" height="2"/><rect x="13" y="5" width="2" height="2"/><rect x="13" y="17" width="2" height="2"/></svg>`,
  ext: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><path d="M5 6h7v2H7v10h10v-5h2v7H5z"/><rect x="14" y="4" width="6" height="2"/><rect x="18" y="4" width="2" height="6"/><rect x="14" y="8" width="2" height="2"/><rect x="16" y="6" width="2" height="2"/></svg>`,
  check: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><rect x="4" y="11" width="3" height="3"/><rect x="7" y="14" width="3" height="3"/><rect x="10" y="11" width="3" height="3"/><rect x="13" y="8" width="3" height="3"/><rect x="16" y="5" width="4" height="3"/></svg>`,
  theme: `<svg viewBox="0 0 24 24" aria-hidden="true" ${P} fill="currentColor"><rect x="10" y="2" width="4" height="5"/><rect x="10" y="17" width="4" height="5"/><rect x="2" y="10" width="5" height="4"/><rect x="17" y="10" width="5" height="4"/><rect x="6" y="6" width="4" height="4"/><rect x="14" y="6" width="4" height="4"/><rect x="6" y="14" width="4" height="4"/><rect x="14" y="14" width="4" height="4"/><rect x="10" y="10" width="4" height="4"/></svg>`
};
export function icon(name) { return icons[name] || ''; }

/* ---------- toast ---------- */
let toastTimer = null;
export function toast(msg, opts = {}) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('toast-warn', !!opts.warn);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), opts.ms || 2400);
}

/* ---------- modal ---------- */
export function openModal({ title = '', body = '', actions = [], onMount, wide = false }) {
  const root = document.getElementById('modal-root');
  const wrap = html(`
    <div class="modal-backdrop" data-modal="1">
      <div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>${esc(title)}</h3>
          <button class="icon-btn" data-close="1" aria-label="닫기">✕</button>
        </div>
        <div class="modal-body"></div>
        <div class="modal-actions"></div>
      </div>
    </div>`);
  const bodyEl = $('.modal-body', wrap);
  if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
  const actEl = $('.modal-actions', wrap);
  actions.forEach((a) => {
    const b = document.createElement('button');
    b.className = 'btn ' + (a.kind || 'ghost') + (a.block ? ' block' : '');
    b.textContent = a.label;
    b.addEventListener('click', () => { if (a.onClick) a.onClick(wrap); if (a.close !== false) closeModal(); });
    actEl.appendChild(b);
  });
  if (!actions.length) actEl.remove();
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap || e.target.closest('[data-close]')) closeModal();
  });
  root.innerHTML = '';
  root.appendChild(wrap);
  if (onMount) onMount(wrap);
  return wrap;
}
export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

export function confirmModal({ title, message, confirmLabel = '확인', cancelLabel = '취소', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); } };
    openModal({
      title,
      body: `<p class="modal-msg">${esc(message)}</p>`,
      actions: [
        { label: cancelLabel, kind: 'ghost', onClick: () => finish(false) },
        { label: confirmLabel, kind: danger ? 'danger' : 'primary', onClick: () => finish(true) }
      ]
    });
    const root = document.getElementById('modal-root');
    const obs = new MutationObserver(() => {
      if (!root.querySelector('.modal-backdrop')) { obs.disconnect(); finish(false); }
    });
    obs.observe(root, { childList: true });
  });
}

/* ---------- date / labels ---------- */
const WD = ['일', '월', '화', '수', '목', '금', '토'];
export function fmtDay(dayKey, opts = {}) {
  const [y, m, d] = String(dayKey).split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const wd = WD[date.getDay()];
  if (opts.short) return `${m}/${d} (${wd})`;
  if (opts.weekdayOnly) return `${m}월 ${d}일 ${wd}요일`;
  return `${y}년 ${m}월 ${d}일 ${wd}요일`;
}

export function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }

export function articleClass(article) {
  if (article === 'der') return 'der';
  if (article === 'die') return 'die';
  if (article === 'das') return 'das';
  return '';
}

/** v2.2: der=블루 · die=로즈 · das=민트/그린 성(性) 컬러 코딩 범례 (보관함·리더·스와이프·퀴즈 공통) */
export function genderLegendHtml() {
  return `<span class="gender-legend" aria-label="독일어 명사 성 색상: der 블루, die 로즈, das 민트">` +
    `<span class="gl der"><i class="gl-dot"></i><b>der</b> 남</span>` +
    `<span class="gl die"><i class="gl-dot"></i><b>die</b> 여</span>` +
    `<span class="gl das"><i class="gl-dot"></i><b>das</b> 중</span>` +
    `</span>`;
}

export function posLabel(pos) {
  return ({ noun: '명사', verb: '동사', adj: '형용사·부사', phrase: '표현', study: '전공·유학', adv: '부사' })[pos] || pos || '';
}

/* ---------- TTS (Web Speech API) ---------- */
let voicesCache = [];
export function ttsAvailable() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
}
function loadVoices() {
  if (!ttsAvailable()) return [];
  try { voicesCache = window.speechSynthesis.getVoices() || []; } catch (e) { voicesCache = []; }
  return voicesCache;
}
if (ttsAvailable()) {
  loadVoices();
  window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
}
export function pickVoice(lang) {
  const vs = voicesCache.length ? voicesCache : loadVoices();
  const want = (lang || 'de').toLowerCase();
  const norm = (v) => (v.lang || '').toLowerCase().replace('_', '-');
  const match = vs.find((v) => norm(v).startsWith(want));
  if (match) return match;
  const prim = want.split('-')[0];
  return vs.find((v) => norm(v).startsWith(prim)) || null;
}
export function speak(text, lang = 'de-DE', opts = {}) {
  if (!text) return false;
  if (!ttsAvailable()) { toast('이 브라우저에는 음성 합성이 없어요.', { warn: true }); return false; }
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.rate = opts.rate || 0.92;
    u.pitch = opts.pitch || 1;
    if (typeof opts.onend === 'function') u.onend = opts.onend;
    if (typeof opts.onerror === 'function') u.onerror = opts.onerror;
    window.speechSynthesis.speak(u);
    if (!v && !opts.quiet) {
      console.info('TTS voice not found for', lang);
    }
    return true;
  } catch (e) {
    console.warn('speak error', e);
    return false;
  }
}
/** speak의 Promise 버전 — 문장이 끝나면 resolve (onend 미발화 브라우저용 안전 타이머 포함) */
export function speakAsync(text, lang = 'de-DE', opts = {}) {
  return new Promise((resolve) => {
    if (!text || !ttsAvailable()) { resolve(false); return; }
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      const v = pickVoice(lang);
      if (v) u.voice = v;
      u.rate = opts.rate || 0.92;
      u.pitch = opts.pitch || 1;
      let done = false;
      const finish = (ok) => { if (!done) { done = true; resolve(ok); } };
      u.onend = () => finish(true);
      u.onerror = () => finish(false);
      const ms = Math.max(1200, (String(text).length * 95) / (u.rate || 1)) + 1400;
      setTimeout(() => finish(true), ms);
      window.speechSynthesis.speak(u);
    } catch (e) { resolve(false); }
  });
}
export function stopSpeak() {
  if (ttsAvailable()) { try { window.speechSynthesis.cancel(); } catch (e) {} }
}

/* ---------- recorder (MediaRecorder) iOS 대응 ---------- */
export function recorderSupport() {
  const ok = typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined' &&
    navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function';
  const secure = (typeof window !== 'undefined') && (window.isSecureContext === true);
  return { supported: !!ok, secure, ok: !!(ok && secure) };
}

export function pickMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  const cands = ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  for (const m of cands) {
    try { if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m; } catch (e) {}
  }
  return '';
}

export function createRecorder() {
  const sup = recorderSupport();
  if (!sup.ok) return { ok: false, reason: sup.supported ? 'insecure' : 'unsupported' };
  let stream = null, rec = null, chunks = [], mime = '', timer = null, startedAt = 0, stopped = false;
  return {
    ok: true,
    async start() {
      stopped = false;
      mime = pickMime();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.start();
      startedAt = Date.now();
      return true;
    },
    async stop() {
      return new Promise((resolve) => {
        if (!rec || stopped) return resolve(null);
        stopped = true;
        rec.onstop = () => {
          const ms = Date.now() - startedAt;
          const blob = new Blob(chunks, { type: mime || 'audio/mp4' });
          const url = URL.createObjectURL(blob);
          try { stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
          resolve({ url, ms, size: blob.size, mime: mime || blob.type });
        };
        try { rec.stop(); } catch (e) { resolve(null); }
        clearTimeout(timer);
      });
    },
    async cancel() {
      stopped = true;
      try { if (rec && rec.state !== 'inactive') rec.stop(); } catch (e) {}
      try { if (stream) stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      clearTimeout(timer);
    }
  };
}

/** 파일 다운로드 트리거 */
export function downloadText(filename, text, mime = 'application/json') {
  const blob = new Blob([text], { type: mime + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
}

export function relTime(iso) {
  try {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch (e) { return ''; }
}
