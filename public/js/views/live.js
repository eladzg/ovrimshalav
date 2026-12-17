// שיעור מקוון בתוך האתר (Daily Prebuilt): וידאו, שיתוף מסך, צ'אט והקלטה בענן.
// האסימון האישי נוצר בשרת (פונקציית live) אחרי בדיקת הרשאה; הדפדפן לא רואה שום מפתח.
import { esc, bidi, icon } from '../ui.js';

const DAILY_JS = 'https://cdn.jsdelivr.net/npm/@daily-co/daily-js@0/dist/daily-iframe.js';
const MESSAGES = {
  not_today: 'החדר נפתח למתמחים ביום המפגש, לפי לוח המפגשים של המחזור.',
  not_configured: 'השיעור המקוון עוד לא הוגדר באתר. אפשר לפנות למרצה.',
  demo: 'במצב הדגמה אין שיעור חי. באתר האמיתי כאן נפתח חדר השיעור של המחזור.',
  cohort_not_allowed: 'צריך לבחור מחזור שאתם מלמדים (במסך "ניהול המתמחים"), ואז לחזור לכאן.',
  not_allowed: 'אין לכם גישה לחדר השיעור הזה.',
  unauthorized: 'צריך להתחבר מחדש לאתר.',
  cap_reached: 'השיעור המקוון הגיע לתקרת השימוש של החודש, ולכן לא נפתחות שיחות חדשות. אפשר לפנות לאחראי התוכנית.',
  session_over: 'המפגש של היום כבר הסתיים, והחדר נסגר.',
};

let loading = null;
function loadDaily() {
  if (window.DailyIframe) return Promise.resolve();
  return (loading ??= new Promise((ok, bad) => {
    const sc = document.createElement('script'); sc.src = DAILY_JS; sc.async = true;
    sc.onload = () => ok(); sc.onerror = () => { loading = null; bad(new Error('script')); };
    document.head.appendChild(sc);
  }));
}

export default async function liveView(ctx, r) {
  const num = Number(r.params[0]);
  const s = (ctx.sessions || []).find(x => x.num === num);
  if (!s) { ctx.go('sessions'); return null; }
  const staff = ctx.isStaff();
  return {
    bare: true,
    title: `שיעור מקוון · מפגש ${num}`,
    main: `<div class="live" style="--accent:${esc(s.accent || '')}">
      <header class="live-bar">
        <a class="btn on-dark" href="#/session/${num}">${icon('chevron-right', 18)} חזרה למפגש</a>
        <div class="live-title"><span class="xs">מפגש ${num}</span><strong>${bidi(s.title)}</strong></div>
        ${staff ? `<a class="btn on-dark" href="#/present/${num}" target="_blank" rel="noopener" title="פותח את המצגת בלשונית חדשה. אחר כך משתפים את הלשונית הזו בשיעור.">${icon('screen', 18)} מצגת בלשונית חדשה</a>` : '<span></span>'}
      </header>
      <div class="live-frame" data-frame><div class="live-msg" data-msg role="status">מתחברים לחדר השיעור…</div></div>
    </div>`,
    async mount(root) {
      const box = root.querySelector('[data-frame]'), msg = root.querySelector('[data-msg]');
      const show = (text, retry = false) => {
        msg.innerHTML = `<p>${esc(text)}</p>${retry ? '<button class="btn" data-retry>לנסות שוב</button>' : ''}<a class="btn secondary" href="#/session/${num}">חזרה למפגש</a>`;
        msg.querySelector('[data-retry]')?.addEventListener('click', () => ctx.refresh());
      };
      let join;
      try { join = await ctx.api.liveJoin(num); }
      catch (e) { show(MESSAGES[e.code] || 'לא הצלחנו להיכנס לחדר. כדאי לנסות שוב בעוד רגע.', !MESSAGES[e.code]); return; }
      try { await loadDaily(); }
      catch { show('לא הצלחנו לטעון את רכיב הווידאו. כדאי לבדוק את החיבור לרשת ולנסות שוב.', true); return; }
      msg.remove();
      const frame = window.DailyIframe.createFrame(box, {
        iframeStyle: { width: '100%', height: '100%', border: '0', display: 'block' },
        showLeaveButton: true, showFullscreenButton: true, lang: 'user',
      });
      const leave = () => { try { frame.destroy(); } catch { /* */ } window.removeEventListener('hashchange', leave); };
      window.addEventListener('hashchange', leave);
      frame.on('left-meeting', () => { leave(); ctx.go(`session/${num}/recording`); });
      frame.on('error', e => { leave(); box.innerHTML = `<div class="live-msg" role="alert"><p>החיבור לשיעור נפסק${e?.errorMsg ? ` (${esc(e.errorMsg)})` : ''}.</p><a class="btn" href="#/live/${num}">כניסה מחדש</a></div>`; });
      try { await frame.join({ url: join.url, token: join.token }); }
      catch { /* השגיאה מטופלת באירוע error */ }
    },
  };
}
