// "הפעולה האחרונה": כל אזור באתר מעדכן כאן לאן לחזור, ומסך הבית מציג כפתור "להמשיך מאיפה שעצרתם".
// נשמר בדפדפן. ממכשיר אחר משחזרים ממדידת השימוש בשרת (fromEvents).
const KEY = 'stagea-last';
let tSave = 0;

export function setLast(x, { force = false } = {}) {
  if (!force && Date.now() - tSave < 1500) return;   // לא כותבים בכל גלילה
  tSave = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify({ ...x, at: new Date().toISOString() })); } catch { /* */ }
}
export function getLast() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }
export function clearLast(href) {
  const l = getLast();
  if (l && (!href || l.href === href || l.href.split('?')[0] === href)) localStorage.removeItem(KEY);
}

// שחזור מהשרת: האירוע האחרון של המשתמש (קריאה, שקף, שאלה, פודקאסט)
export function fromEvents(events, sessions) {
  const title = n => sessions.find(s => s.num === n)?.title || '';
  const ev = events.filter(e => e.num && (e.kind === 'read' || e.kind === 'slide' || e.kind === 'q' || (e.kind === 'time' && e.data?.area === 'podcast')))
    .sort((a, b) => (a.at < b.at ? 1 : -1))[0];
  if (!ev) return null;
  const n = ev.num;
  if (ev.kind === 'read') return { kind: 'read', num: n, href: `#/session/${n}/prep/${ev.part}?b=${Math.max(0, ev.data?.depth ?? 0)}`, label: `קריאה לפני מפגש ${n}`, sub: title(n), at: ev.at };
  if (ev.kind === 'slide') return { kind: 'deck', num: n, href: `#/session/${n}/learn?s=${Number(ev.part) || 0}`, label: `השקפים של מפגש ${n}`, sub: title(n), at: ev.at };
  if (ev.kind === 'q') return { kind: 'quiz', num: n, href: `#/session/${n}/practice`, label: `השאלות של מפגש ${n}`, sub: title(n), at: ev.at };
  return { kind: 'listen', num: n, href: `#/session/${n}/listen`, label: `הפודקאסט של מפגש ${n}`, sub: title(n), at: ev.at };
}

// מה עדיף: מה שבדפדפן, אלא אם השרת חדש ממנו בכמה דקות (כלומר נעשה במכשיר אחר)
export function pickLast(local, server) {
  if (local && (!server || new Date(server.at) - new Date(local.at) < 3 * 60000)) return local;
  return server || null;
}
