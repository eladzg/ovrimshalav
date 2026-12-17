import './neural.js';
// כלי עזר לממשק: יצירת HTML בטוח, כיווניות, אייקונים, הודעות וחלונות
// ייחוס שרישיון ICD-11 דורש (CC BY-ND 3.0 IGO). מוצג בכל מקום שבו התוכן מזכיר ICD-11
export const ICD_ATTR = 'ICD-11 © World Health Organization, CC BY-ND 3.0 IGO, https://icd.who.int';
export function icdAttr(src, cls = '') {
  const t = typeof src === 'string' ? src : JSON.stringify(src ?? '');
  return /ICD-11/.test(t) ? `<p class="icd-attr ${cls}" dir="ltr">ICD-11 © World Health Organization, <a href="https://creativecommons.org/licenses/by-nd/3.0/igo/" target="_blank" rel="noopener">CC BY-ND 3.0 IGO</a>, <a href="https://icd.who.int" target="_blank" rel="noopener">icd.who.int</a></p>` : '';
}
export const LETTERS = ['א', 'ב', 'ג', 'ד'];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// עוטף רצפים באנגלית/מספרים עם סימנים ב-<bdi dir="ltr"> כדי שסוגריים ומינונים לא יתהפכו
export function bidi(text) {
  const s = String(text ?? '');
  const re = /[0-9]*[A-Za-z][A-Za-z0-9\-\/+.:,'’& ]*[A-Za-z0-9]|[0-9]*[A-Za-z]/g;
  let out = '', last = 0, m;
  while ((m = re.exec(s))) {
    out += esc(s.slice(last, m.index)) + `<bdi dir="ltr">${esc(m[0])}</bdi>`;
    last = m.index + m[0].length;
  }
  return out + esc(s.slice(last));
}

// טקסט עשיר מינימלי: **הדגשה**, __קו תחתון__, ==סימון High-Yield==
export function rich(text) {
  return bidi(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<u>$1</u>')
    .replace(/==(.+?)==/g, '<mark class="hl">$1</mark>');
}

export const html = (strings, ...vals) => strings.reduce((acc, s, i) => acc + s + (i < vals.length ? (vals[i] ?? '') : ''), '');

export function $(sel, root = document) { return root.querySelector(sel); }
export function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

export function toast(msg, ms = 2600) {
  const box = document.getElementById('toast');
  const t = document.createElement('div');
  t.className = 't'; t.textContent = msg; box.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

export function modal(innerHtml, { onMount, label = 'חלון', wide = false } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}">${innerHtml}</div>`;
  const prev = document.activeElement;
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(back);
  const m = back.querySelector('.modal');
  (m.querySelector('[autofocus], input, button') || m).focus();
  onMount?.(m, close);
  return close;
}

export function confirmBox(text, { ok = 'אישור', cancel = 'ביטול', danger = false } = {}) {
  return new Promise(res => {
    modal(`<p>${esc(text)}</p><div class="row"><button class="btn ${danger ? 'danger' : ''}" data-ok>${esc(ok)}</button><button class="btn ghost" data-close>${esc(cancel)}</button></div>`,
      { onMount: (m, close) => {
        m.querySelector('[data-ok]').onclick = () => { close(); res(true); };
        m.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => res(false)));
      } });
  });
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('הועתק'); return true; }
  catch { toast('לא הצלחתי להעתיק. אפשר לסמן את הטקסט ולהעתיק ידנית.'); return false; }
}

export function fmtDate(d) {
  if (!d) return '';
  const x = typeof d === 'string' ? new Date(d.length === 10 ? d + 'T00:00:00' : d) : d;
  return x.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit' });
}
export function fmtDateTime(d) {
  if (!d) return '';
  return new Date(d).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
export function relDays(d) {
  if (!d) return 'אף פעם';
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  if (days <= 0) return 'היום';
  if (days === 1) return 'אתמול';
  return `לפני ${days} ימים`;
}
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);

// אייקוני קו (stroke) – מצוירים ביד, בסגנון אחיד
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  sessions: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  bank: '<path d="M4 4h12a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2z"/><path d="M8 8h6M8 12h6M18 6h2v14a2 2 0 0 1-2 2"/>',
  exam: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/>',
  glossary: '<path d="M4 19V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2 2 2 0 0 0 2 2h13"/><path d="M9 7h6"/>',
  review: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
  mix: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  admin: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11l2 2 4-4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  ask: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/><path d="M10 9.5a2.1 2.1 0 1 1 3 1.9c-.6.3-1 .8-1 1.5v.3M12 15.8v.1"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  filter: '<path d="M3 4h18l-7 8v6l-4 2v-8z"/>',
  play: '<path d="M17 4v16L4 12z"/>' /* מצביע שמאלה: "קדימה" בעברית */,
  chevL: '<path d="m15 18-6-6 6-6"/>',
  chevR: '<path d="m9 18 6-6-6-6"/>',
  flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.5 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  'chevron-right': '<path d="m9 6 6 6-6 6"/>',
  'chevron-left': '<path d="m15 6-6 6 6 6"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="5" height="7" rx="1.5"/><rect x="16" y="14" width="5" height="7" rx="1.5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  book: '<path d="M3 5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16a2 2 0 0 0-2-2H3zM21 5a2 2 0 0 0-2-2h-5a2 2 0 0 0-2 2v16a2 2 0 0 1 2-2h7z"/>',
  a11y: '<circle cx="12" cy="4.5" r="1.8"/><path d="M5 8.5l7 1.5 7-1.5M12 10v5M8.5 21l3.5-6 3.5 6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10.5l6-3.5v10l-6-3.5z"/>',
  upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
  screen: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  text: '<path d="M4 7V5h16v2M9 19h6M12 5v14"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-6"/>',
};
export function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
}

// סימן ההיכר: קונסטלציית הנושאים, עם נקודה כתומה במיקום שמשתנה לפי המפגש
// האיור החי (רשת נוירונים): ראו neural.js. האיור מופעל לבד ברגע שהוא נכנס לדף.
export function constellation(seed = 1) {
  return `<div class="constellation neural" data-neural="${Number(seed) || 1}" aria-hidden="true"></div>`;
}

export function band(rate, n) {
  if (!n) return 0;
  if (rate < 50) return 1;
  if (rate < 65) return 2;
  if (rate < 75) return 3;
  if (rate < 85) return 4;
  return 5;
}

export function heatmap(topics, stats, { onPick } = {}) {
  const by = Object.fromEntries((stats || []).map(s => [s.map_topic, s]));
  const cells = topics.map(t => {
    const s = by[t.num]; const n = s ? Number(s.answered) : 0; const r = s ? pct(Number(s.correct), n) : null;
    const label = `נושא ${t.num}: ${t.title}. ${n ? `${r}% הצלחה מתוך ${n} תשובות` : 'עוד לא תורגל'}`;
    return `<button class="cell" data-band="${band(r, n)}" data-topic="${t.num}" title="${esc(label)}" aria-label="${esc(label)}">${t.num}</button>`;
  }).join('');
  const legend = `<div class="heat-legend"><i style="background:var(--bg);border:1px dashed var(--line)"></i>לא תורגל <i style="background:#F6C98A"></i>מתחת ל-50% <i style="background:#FBE3BF"></i>50-64% <i style="background:#D3E0EC"></i>65-74% <i style="background:#8FAFCC"></i>75-84% <i style="background:#295782"></i>85% ומעלה</div>`;
  const id = 'h' + Math.random().toString(36).slice(2, 7);
  setTimeout(() => {
    const root = document.getElementById(id);
    root?.addEventListener('click', e => { const c = e.target.closest('.cell'); if (c && onPick) onPick(Number(c.dataset.topic)); });
  });
  return `<div id="${id}" class="stack"><div class="heat">${cells}</div>${legend}</div>`;
}

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

export function download(filename, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
