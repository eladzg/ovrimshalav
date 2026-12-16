import { esc, bidi, icon } from '../ui.js';
import { sessionStatus, fmtShort, nextSession } from './common.js';
import { sessionWhen, hasSchedule, wireCalendar, placeText } from './calendar.js';
import { DAYS, weekdayOf } from '../schedule.js';

// "בימי חמישי" כשכל המפגשים באותו יום בשבוע (חוץ מהזזות בודדות בגלל חג)
function days(sessions) {
  const c = {}; sessions.forEach(s => s.date && (c[weekdayOf(s.date)] = (c[weekdayOf(s.date)] || 0) + 1));
  const [d, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] || [];
  return n >= sessions.length * 0.7 ? ` בימי ${DAYS[d]}` : '';
}

export default async function sessionsView(ctx) {
  const sessions = ctx.sessions = await ctx.api.getSessions();
  const summary = await ctx.api.summary();
  const next = nextSession(sessions);
  const rows = sessions.map(s => {
    const st = sessionStatus(s.num, summary);
    const isNext = s.num === next.num;
    return `<a class="card tight row" href="#/session/${s.num}" style="text-decoration:none;color:inherit;flex-wrap:nowrap;gap:16px;--accent:${esc(s.accent)};${isNext ? 'outline:2px solid var(--blue);' : ''}">
      <span style="width:6px;align-self:stretch;border-radius:3px;background:var(--accent);flex:none" aria-hidden="true"></span>
      <span class="num" style="font-family:var(--sans);font-weight:700;font-size:2rem;color:var(--blue);min-width:44px;text-align:center">${s.num}</span>
      <span style="flex:1;min-width:0" class="stack">
        <span style="font-weight:600;gap:4px">${bidi(s.title)}</span>
        <span class="small muted">${sessionWhen(s)}${s.location ? ` · ${esc(placeText(s.location))}` : ""}</span>
      </span>
      <span class="row" style="flex:none;gap:6px">
        ${isNext ? '<span class="chip">המפגש הבא</span>' : ''}
        ${st.label ? `<span class="chip ${st.cls}">${st.label}</span>` : ''}
        ${s.accessible ? '' : `<span class="chip gray">${icon('lock', 14)} ייפתח לקראת המפגש</span>`}
      </span>
    </a>`;
  }).join('');
  return {
    active: 'sessions', title: 'המפגשים',
    main: `<div class="section-head"><h1>המפגשים</h1>
        <div class="row" style="gap:10px"><span class="muted small">${sessions.length} מפגשים${days(sessions)}</span>
        ${hasSchedule(ctx) ? `<button class="btn secondary" data-cal>${icon('sessions', 16)} הוספה ליומן</button>` : ''}</div></div>
      ${hasSchedule(ctx) ? '' : '<p class="muted small">המועדים כאן הם לוח ברירת המחדל של התוכנית. הלוח של המחזור יופיע אחרי שייקבע.</p>'}
      <div class="stack">${rows}</div>`,
    mount(root) { wireCalendar(root, ctx); },
  };
}
