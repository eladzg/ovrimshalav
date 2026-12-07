// לוח המפגשים של מחזור: חישוב תאריכים, בדיקת חגים, וקובצי יומן (ics).
// תאריכים נשמרים כמחרוזת YYYY-MM-DD וכל החשבון נעשה ב-UTC, כדי ששעון קיץ לא יזיז יום.
import { HOLIDAYS } from './holidays.js';

const HOL = new Map(HOLIDAYS.map(h => [h.d, h]));
export const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const toD = s => new Date(s + 'T12:00:00Z');
const iso = d => d.toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const weekdayOf = s => toD(s).getUTCDay();
export const holidayOn = s => HOL.get(s) || null;
export const alignTo = (s, wd) => addDays(s, (wd - weekdayOf(s) + 7) % 7);
export const dayName = s => 'יום ' + DAYS[weekdayOf(s)];
// טווח שעות בתוך טקסט עברי: עוטפים בבידוד LTR, אחרת הדפדפן הופך אותו ל-17:30–16:00
export const timeRange = (a, b) => `\u2066${a}–${b}\u2069`;
export const short = s => { const [y, m, d] = s.split('-'); return `${+d}.${+m}.${y.slice(2)}`; };

// ימים אחרים באותו שבוע (ראשון עד חמישי) שאין בהם חג: [היסט בימים ביחס למועד הקבוע, תאריך]
export function altDays(slot) {
  const sun = addDays(slot, -weekdayOf(slot));
  return [0, 1, 2, 3, 4].map(k => addDays(sun, k)).filter(d => d !== slot && holidayOn(d)?.level !== 'block')
    .map(d => [(toD(d) - toD(slot)) / 86400000, d]);
}

// בניית הלוח. choices לפי מספר מפגש:
//   'keep'  להשאיר גם אם יש חג      'shift'  לדחות בשבוע, וכל המפגשים שאחריו זזים איתו
//   'off:N' יום אחר באותו שבוע      'date:YYYY-MM-DD'  תאריך ידני
// בלי בחירה: חג מלא או ערב חג נדחה בשבוע אוטומטית, ויום של "אזהרה" נשאר עם סימון.
export function plan({ first, weekday, sessions, choices = {} }) {
  let slot = alignTo(first, weekday);
  return sessions.map(s => {
    const ch = choices[s.num] || null;
    const moved = [];
    if (!ch || ch === 'shift') {
      for (let g = 0; g < 6; g++) {
        const h = holidayOn(slot);
        if (!h || (!ch && h.level !== 'block')) break;
        moved.push({ from: slot, holiday: h });
        slot = addDays(slot, 7);
      }
    }
    let day = slot;
    if (ch?.startsWith('off:')) day = addDays(slot, Number(ch.slice(4)));
    if (ch?.startsWith('date:')) day = ch.slice(5);
    const row = { num: s.num, title: s.title, slot, day, holiday: holidayOn(day), moved, choice: ch };
    slot = addDays(slot, 7);
    return row;
  });
}

export function summarize(rows) {
  return {
    first: rows[0]?.day, last: rows[rows.length - 1]?.day,
    moved: rows.filter(r => r.moved.length || r.day !== r.slot).length,
    blocked: rows.filter(r => r.holiday?.level === 'block').length,
    warned: rows.filter(r => r.holiday?.level === 'warn').length,
    clash: rows.filter((r, i) => rows.some((o, j) => j !== i && o.day === r.day)).length,
  };
}

// ---------- יומן ----------
const VTZ = ['BEGIN:VTIMEZONE', 'TZID:Asia/Jerusalem',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0300', 'TZNAME:IDT', 'DTSTART:19700327T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=23,24,25,26,27,28,29;BYDAY=FR', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0300', 'TZOFFSETTO:+0200', 'TZNAME:IST', 'DTSTART:19701025T020000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE'];
const esc = t => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function fold(line) {
  const enc = new TextEncoder(); const out = []; let cur = '';
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ch; } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const stamp = (day, t) => day.replace(/-/g, '') + 'T' + t.replace(':', '').slice(0, 4) + '00';

// events: [{ num, title, day, start, end, location, note }]
export function buildIcs(events, { name = "שלב א'", uidBase = 'stagea', url = '' } = {}) {
  const now = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//stage-a//schedule//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(name)}`, 'X-WR-TIMEZONE:Asia/Jerusalem', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H', ...VTZ];
  for (const e of events) {
    L.push('BEGIN:VEVENT', `UID:${uidBase}-s${e.num}@stage-a`, `DTSTAMP:${now}`,
      `DTSTART;TZID=Asia/Jerusalem:${stamp(e.day, e.start)}`, `DTEND;TZID=Asia/Jerusalem:${stamp(e.day, e.end)}`,
      `SUMMARY:${esc(`מפגש ${e.num}: ${e.title}`)}`);
    if (e.location) L.push(`LOCATION:${esc(e.location)}`);
    const desc = [e.note, url && `חומר ההכנה: ${url}#/session/${e.num}/prep`].filter(Boolean).join('\n');
    if (desc) L.push(`DESCRIPTION:${esc(desc)}`);
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:תזכורת למפגש', 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}

export function feedUrl(token) { return `${location.origin}/api/calendar?t=${token}`; }
export const webcalUrl = token => feedUrl(token).replace(/^https?:/, 'webcal:');
export const googleSubscribeUrl = token => 'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(webcalUrl(token));
