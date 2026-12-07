// מדידת שימוש: זמן פעיל בלבד (לשונית גלויה ויש פעילות), נצבר בדפדפן ונשלח בקבוצות.
// אין כאן תוכן שהוקלד ואין הקלטת מסך. רק זמנים, מיקום בתוכן ותשובות לשאלות.
const QKEY = 'stagea-events-q';
const IDLE = { base: 75, quiz: 150, deck: 240 };   // שניות בלי פעילות עד שהזמן נעצר
const FLUSH_MS = 20000;
const sid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

let api = null, area = null, areaNum = null, idleLimit = IDLE.base;
let lastInput = Date.now();
const sinks = new Set();        // פונקציות שמקבלות שנייה פעילה
const flushers = new Set();     // פונקציות שמחזירות אירועים מצטברים
let areaSec = {};               // "area|num" -> שניות
let outbox = [];

const now = () => Date.now();
function poke() { lastInput = now(); }
export const isActive = () => document.visibilityState === 'visible' && (now() - lastInput) / 1000 < idleLimit;

export function initAnalytics(backend) {
  if (api || !backend?.logEvents) return;
  api = backend;
  try { outbox = JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch { outbox = []; }
  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(t => addEventListener(t, poke, { capture: true, passive: true }));
  let lastMove = 0;
  addEventListener('pointermove', () => { const t = now(); if (t - lastMove > 1000) { lastMove = t; poke(); } }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); else poke(); });
  addEventListener('pagehide', () => flush(true));
  setInterval(tick, 1000);
  setInterval(() => flush(false), FLUSH_MS);
}

function tick() {
  if (!api || !isActive()) return;
  if (area) { const k = area + '|' + (areaNum ?? ''); areaSec[k] = (areaSec[k] || 0) + 1; }
  sinks.forEach(f => { try { f(1); } catch { /* מדידה לעולם לא מפילה את הממשק */ } });
}

// כל מעבר בין עמודים: סוגרים את מה שנצבר ומתחילים אזור חדש
export function setArea(name, num = null, { idle = 'base' } = {}) {
  collect();
  sinks.clear(); flushers.clear();
  area = name; areaNum = num; idleLimit = IDLE[idle] ?? IDLE.base; poke();
  setTimeout(() => flush(false), 0);
}
export function addSink(fn) { sinks.add(fn); }
export function addFlusher(fn) { flushers.add(fn); }
export function track(kind, num, part, data) { outbox.push({ sid, kind, num: num ?? null, part: part ?? null, data, at: new Date().toISOString() }); }

function collect() {
  for (const [k, sec] of Object.entries(areaSec)) {
    const [a, n] = k.split('|');
    if (sec) track('time', n ? Number(n) : null, null, { area: a, sec });
  }
  areaSec = {};
  flushers.forEach(f => { try { f(); } catch { /* */ } });
}

let sending = false;
export async function flush(final = false) {
  if (!api) return;
  collect();
  if (!outbox.length) return;
  if (outbox.length > 3000) outbox = outbox.slice(-3000);
  const batch = outbox.splice(0, final ? 80 : 500);   // keepalive מוגבל ל-64KB
  localStorage.setItem(QKEY, JSON.stringify(outbox.concat(batch)));
  if (sending && !final) { outbox.unshift(...batch); return; }
  sending = true;
  try { await api.logEvents(batch, { keepalive: final }); localStorage.setItem(QKEY, JSON.stringify(outbox)); }
  catch { outbox.unshift(...batch); localStorage.setItem(QKEY, JSON.stringify(outbox)); }
  finally { sending = false; }
}

// ---------- קריאה: איזו פסקה נמצאת בקו הקריאה (35% מגובה המסך) ----------
// כל בלוק מסומן ב-data-b (מספר הבלוק בחלק) בתוך מכל עם data-apart (מזהה החלק).
export function trackReading(root, num) {
  const parts = {};   // part -> { v, sec, blocks:{}, back:{}, depth, n, visited:Set, maxCur }
  let curPart = null, curBlock = null, lastIdx = -1;
  const P = id => (parts[id] ??= { v: null, sec: 0, blocks: {}, back: {}, depth: -1, visits: 0, n: root.querySelectorAll(`[data-apart="${CSS.escape(id)}"] [data-b]`).length, visited: new Set() });
  const locate = () => {
    const line = innerHeight * 0.35;
    for (const c of root.querySelectorAll('[data-apart]')) {
      const r = c.getBoundingClientRect();
      if (r.bottom < line || r.top > line) continue;
      const id = c.dataset.apart; let b = -1;
      const els = c.querySelectorAll('[data-b]');
      for (const el of els) { if (el.getBoundingClientRect().top <= line) b = Number(el.dataset.b); else break; }
      let depth = -1;
      for (const el of els) { if (el.getBoundingClientRect().top <= innerHeight * 0.9) depth = Number(el.dataset.b); else break; }
      return { id, b, depth };
    }
    return null;
  };
  addSink(() => {
    if (!document.body.contains(root)) return;
    const at = locate(); if (!at) return;
    const p = P(at.id);
    if (at.id !== curPart) { curPart = at.id; lastIdx = -1; p.visits++; p.v = Math.random().toString(36).slice(2, 8); }
    p.sec++;
    p.depth = Math.max(p.depth, at.depth);
    if (at.b >= 0) {
      p.blocks[at.b] = (p.blocks[at.b] || 0) + 1;
      if (at.b !== curBlock) {
        if (p.visited.has(at.b) && lastIdx > at.b + 1) p.back[at.b] = (p.back[at.b] || 0) + 1;
        p.visited.add(at.b); lastIdx = Math.max(lastIdx, at.b); curBlock = at.b;
      }
    }
  });
  addFlusher(() => {
    for (const [id, p] of Object.entries(parts)) {
      if (!p.sec) continue;
      track('read', num, id, { v: p.v, sec: p.sec, blocks: p.blocks, back: p.back, depth: p.depth, n: p.n });
      p.sec = 0; p.blocks = {}; p.back = {};
    }
  });
}

// ---------- שקפים ----------
export function trackDeck(num, getState) {
  let acc = {}; let last = null;
  addSink(() => {
    const { i, title, full } = getState();
    const k = i;
    acc[k] ??= { sec: 0, title, back: 0, full: false };
    acc[k].sec++; if (full) acc[k].full = true;
    if (last != null && i < last) acc[k].back++;
    last = i;
  });
  addFlusher(() => {
    for (const [i, x] of Object.entries(acc)) if (x.sec) track('slide', num, String(i), x);
    acc = {};
  });
}
