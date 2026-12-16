// "הוספה ליומן" למתמחים: מנוי שמתעדכן לבד (Apple / Google), או קובץ חד-פעמי לכל יומן אחר.
import { esc, icon, modal, download, toast } from '../ui.js';
import { buildIcs, webcalUrl, googleSubscribeUrl, dayName, short, timeRange } from '../schedule.js';

const scheduled = sessions => sessions.filter(s => s.start_time);

export function hasSchedule(ctx) { return scheduled(ctx.sessions || []).length > 0; }

// "מקום או קישור" בלוח: כשזה קישור, מציגים כפתור כניסה לשיעור ולא את הכתובת עצמה
export const isLink = v => /^https:\/\/\S+$/i.test(String(v || '').trim());
export const placeText = v => (isLink(v) ? 'אונליין' : String(v || ''));
// כפתור כניסה לשיעור. עם שיעור מקוון באתר (Daily): לחדר באתר — למתמחים ביום המפגש, לצוות תמיד.
// בלי זה: כשבלוח יש קישור חיצוני (Zoom / Teams), הכפתור פותח אותו.
const todayIL = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
export function joinButton(s, ctx, cls = 'btn') {
  if (!s) return '';
  const staff = ctx?.isStaff?.();
  if (ctx?.cfg?.live === 'daily') {
    if (!staff && s.date !== todayIL()) return '';
    return `<a class="${cls}" href="#/live/${s.num}" data-join>${icon('video', 18)} ${staff && s.date !== todayIL() ? 'חדר השיעור' : 'כניסה לשיעור'}</a>`;
  }
  if (!isLink(s.location)) return '';
  if (s.date && s.date < todayIL()) return '';
  return `<a class="${cls}" href="${esc(s.location.trim())}" target="_blank" rel="noopener" data-join>${icon('video', 18)} כניסה לשיעור</a>`;
}

export function sessionWhen(s, { withDay = true } = {}) {
  if (!s?.date) return '';
  return `${withDay ? dayName(s.date) + ' ' : ''}${short(s.date)}${s.start_time ? ` · ${timeRange(s.start_time, s.end_time)}` : ''}`;
}

function icsFile(ctx, list, name) {
  const base = `${location.origin}${location.pathname}`;
  const txt = buildIcs(list.map(s => ({ num: s.num, title: s.title, day: s.date, start: s.start_time, end: s.end_time, location: s.location, note: s.note })),
    { name, uidBase: 'stagea-' + (ctx.api.cohortId || 'demo'), url: base });
  download(name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() + '.ics', new Blob([txt], { type: 'text/calendar;charset=utf-8' }));
}

export async function openCalendar(ctx, only = null) {
  const list = scheduled(ctx.sessions || []).filter(s => !only || s.num === only);
  if (!list.length) { toast('עוד לא נקבע לוח מפגשים למחזור'); return; }
  if (only) { icsFile(ctx, list, `מפגש ${only}`); return; }
  const cohort = ctx.api.cohortId ? await ctx.api.getCohort(ctx.api.cohortId).catch(() => null) : null;
  const tok = cohort?.cal_token;
  const ua = navigator.userAgent;
  const apple = /iPhone|iPad|Macintosh/.test(ua), android = /Android/.test(ua);
  const opt = (href, title, sub, primary, attrs = '') => `<a class="cal-opt ${primary ? 'primary' : ''}" href="${href}" ${attrs}><strong>${title}</strong><span class="xs muted">${sub}</span></a>`;
  const subApple = tok ? opt(webcalUrl(tok), 'יומן של iPhone או Mac', 'כל המפגשים, ושינויים בלוח מתעדכנים לבד', apple) : '';
  const subGoogle = tok ? opt(googleSubscribeUrl(tok), 'Google Calendar (אנדרואיד)', 'נפתח באתר של Google. העדכונים מגיעים בהשהיה של כמה שעות', android, 'target="_blank" rel="noopener"') : '';
  modal(`<h2>הוספת המפגשים ליומן</h2>
    <p class="small">${list.length} מפגשים, ${sessionWhen(list[0])} עד ${short(list[list.length - 1].date)}${list[0].location ? ` · ${esc(placeText(list[0].location))}` : ''}</p>
    <div class="cal-opts">${apple ? subApple + subGoogle : subGoogle + subApple}
      ${opt('#', 'קובץ ליומן (Outlook או כל יומן אחר)', tok ? 'הוספה חד-פעמית: אם הלוח ישתנה, צריך להוסיף שוב' : 'כל המפגשים בקובץ אחד', !tok, 'data-ics')}</div>
    <p class="xs muted" style="margin:0">ביומן מופיעה תזכורת שעה לפני כל מפגש, וקישור לחומר ההכנה.</p>
    <button class="btn ghost" data-close>סגירה</button>`, {
    label: 'הוספה ליומן',
    onMount: (m, close) => {
      m.querySelector('[data-ics]').onclick = e => { e.preventDefault(); icsFile(ctx, list, "מפגשי שלב א'"); close(); };
      m.querySelector('[data-close]').onclick = close;
    },
  });
}

export function wireCalendar(root, ctx) {
  root.querySelectorAll('[data-cal]').forEach(b => b.onclick = e => { e.preventDefault(); openCalendar(ctx, b.dataset.cal ? Number(b.dataset.cal) : null); });
}
