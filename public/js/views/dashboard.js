// מסך הבית: "מה עושים היום?" קודם, ההתקדמות אחר כך
import { esc, icon, constellation, heatmap, pct, initials, bidi } from '../ui.js';
import { nextSession, topicName, fmtShort, learnedSet, dailyPlan, dailyDoneToday } from './common.js';
import { sessionWhen, hasSchedule, wireCalendar, joinButton, placeText } from './calendar.js';
import { taskGauges } from './tasks.js';
import { getLast, fromEvents, pickLast } from '../last.js';

const SEEN = 'stagea-howto-seen';

export default async function dashboard(ctx) {
  const { api, profile, topics } = ctx;
  const sessions = ctx.sessions = await api.getSessions();
  // אתר חדש שעוד לא נטען אליו תוכן
  if (!sessions.length) return {
    active: '', title: 'בית',
    main: `<h1>שלום${profile.full_name ? ', ' + esc(profile.full_name.split(' ')[0]) : ''}</h1>
      <section class="card stack"><h2>עוד לא נטען תוכן לאתר</h2>
      ${profile.role === 'admin' ? `<p>השלב הבא הוא להעלות את הקובץ <span class="ltr">content-bundle.json</span>. אחר כך פותחים את המפגש הראשון באותו מסך.</p>
        <p><a class="btn" href="#/admin/content">לטעינת התוכן ${icon('play', 16)}</a></p>` : '<p>החומרים יופיעו כאן אחרי שהמנהל יטען אותם.</p>'}</section>`,
  };
  const [summary, stats, exams] = await Promise.all([api.summary(), api.topicStats(), api.getExams()]);
  const today = new Date().toISOString().slice(0, 10);
  const next = nextSession(sessions);
  const learned = learnedSet();
  const done = sessions.filter(s => s.date < today).length;
  const acc = pct(summary.correct, summary.answered);
  const examDate = ctx.cfg.examDate;
  const daysLeft = examDate ? Math.max(0, Math.ceil((new Date(examDate) - new Date()) / 86400000)) : null;

  // רשימת המשימות להיום, לפי סדר חשיבות
  const tasks = [];
  const plan = dailyPlan({ sessions, topics, summary, stats });
  if (plan && !dailyDoneToday()) tasks.push({ ic: 'review', text: `חזרה יומית: ${plan.minutes} דקות`, sub: `${plan.due ? `${plan.due} שאלות שטעית בהן, ואחריהן ` : ''}שאלות מהנושאים של השבוע. ${plan.reason}`, href: '#/practice', btn: 'להתחיל' });
  if (next.accessible && !learned.has(next.num)) tasks.push({ ic: 'glossary', text: `קריאה בבית לקראת מפגש ${next.num}`, sub: `עד ${sessionWhen(next)} · אפשר בכמה ישיבות`, href: `#/session/${next.num}/prep`, btn: 'לקריאה' });
  // השאלות של מפגש פתוח מחכות מרגע שהחומר נפתח: עונים עליהן אחרי הקריאה ולפני המפגש
  const openSessions = sessions.filter(s => s.accessible && s.map_topics.length && (s.date <= today || learned.has(s.num)));
  for (const s of openSessions.slice().reverse()) {
    const st = summary.sessions.find(x => x.num === s.num);
    if (!st || st.answered < 20) { tasks.push({ ic: 'play', text: `20 השאלות של מפגש ${s.num}`, sub: st ? `ענית על ${st.answered} מתוך 20` : bidi(s.title), href: `#/session/${s.num}/practice`, btn: st ? 'להמשיך' : 'להתחיל' }); break; }
  }
  const openExam = exams.find(e => !e.demo && e.accessible && !summary.exams.some(x => x.num === e.num && x.submitted_at));
  if (openExam) tasks.push({ ic: 'exam', text: `${openExam.title.replace('נוסח', 'מבחן הדמיה')} פתוח`, sub: '150 שאלות · 3 שעות', href: '#/exams', btn: 'לפרטים' });

  const howto = localStorage.getItem(SEEN) ? '' : `
    <section class="card stack" data-howto style="border:2px solid var(--ice-2)">
      <h2>איך עובדים עם האתר</h2>
      <ol class="stack" style="margin:0;padding-inline-start:22px;gap:8px">
        <li><strong>לפני כל מפגש</strong> קוראים בבית את פרק ההכנה. הוא ארוך, ואפשר לקרוא אותו בכמה ישיבות: האתר זוכר איפה עצרתם.</li>
        <li><strong>אחרי הקריאה ולפני המפגש</strong> עונים על 20 שאלות בסגנון הבחינה. אחרי כל תשובה מופיע הסבר, ומה שלא ברור מגיע איתכם למפגש.</li>
        <li><strong>לפני המפגש</strong> שומעים את הפודקאסט של המפגש, ברבע שעה עד עשרים דקות. אפשר גם בדרך לעבודה, עם מסך נעול.</li>
        <li><strong>במפגש</strong> עוברים יחד על התמצית בתצוגת שקפים שאפשר להגדיל למסך מלא, ודנים במקרים.</li>
        <li><strong>כל יום</strong> חזרה של רבע שעה עד חצי שעה: קודם השאלות שטעיתם בהן, ואחר כך שאלות מהנושאים של השבוע. האורך נקבע לפי העומס: נושא כבד בבחינה, כמו ADHD או פסיכופרמקולוגיה, מקבל חצי שעה.</li>
      </ol>
      <p class="small muted">מאפריל נפתחים מבחני הדמיה מלאים, 150 שאלות כל אחד.</p>
      <button class="btn secondary" data-howto-ok style="align-self:flex-start">הבנתי</button>
    </section>`;

  // "כדאי לחזק": רק נושאים מתחת ל-65%, אותו סף שבו המשבצת במפה נצבעת כתום
  const practiced = stats.filter(s => s.answered >= 3).map(s => ({ ...s, rate: pct(s.correct, s.answered) }));
  const weak = practiced.filter(s => s.rate < 65).sort((a, b) => a.rate - b.rate).slice(0, 4);
  // "להמשיך מאיפה שעצרתם": הפעולה האחרונה בדפדפן הזה, ואם אין או שהיא ישנה, גם מהשרת (מכשיר אחר)
  const local = getLast();
  let server = null;
  if (!local || Date.now() - new Date(local.at) > 6 * 3600000) {
    const since = local?.at || new Date(Date.now() - 21 * 86400000).toISOString();
    server = fromEvents(await api.getEvents({ user: api.uid, since, kinds: ['read', 'slide', 'q', 'time'] }).catch(() => []), sessions);
  }
  const last = pickLast(local, server);
  const resume = last && Date.now() - new Date(last.at) < 21 * 86400000 ? `
    <section class="card resume-card" aria-labelledby="resume-h">
      <div class="stack" style="gap:2px;min-width:0">
        <h2 id="resume-h" class="xs muted" style="margin:0;font-weight:500">להמשיך מאיפה שעצרתם · ${ago(last.at)}</h2>
        <div style="font-weight:600">${esc(last.label)}</div>
        ${last.sub ? `<div class="small muted">${bidi(last.sub)}</div>` : ''}
      </div>
      <a class="btn" href="${esc(last.href)}" style="flex:none">להמשיך ${icon('play', 16)}</a>
    </section>` : '';

  const ringPct = Math.round((done / 24) * 100);
  const C = 2 * Math.PI * 47;

  const main = `
    <h1 style="font-size:clamp(1.5rem,1.2rem + 1vw,2rem)">${greet()}${profile.full_name ? ', ' + esc(profile.full_name) : ''}</h1>

    <section class="banner" style="--accent:${esc(next.accent)};min-height:140px" aria-labelledby="next-h">
      ${constellation(next.num)}
      <div class="meta">המפגש הבא · ${sessionWhen(next)}${next.location ? ` · ${esc(placeText(next.location))}` : ''}</div>
      <h2 id="next-h" style="font-size:clamp(1.3rem,1rem + 1.2vw,1.9rem)">${bidi(next.title)}</h2>
      <div class="row" style="gap:10px">${joinButton(next, ctx)}${next.accessible ? `<a class="btn" href="#/session/${next.num}">לחומר של המפגש</a>` : '<span class="meta">החומר ייפתח לקראת המפגש</span>'}
        ${hasSchedule(ctx) ? `<button class="btn on-dark" data-cal>${icon('sessions', 16)} כל המפגשים ביומן</button>` : ''}</div>
    </section>
    ${resume}
    ${howto}
    <section class="card stack" aria-labelledby="today-h">
      <h2 id="today-h">מה עושים היום?</h2>
      ${tasks.length ? `<div class="list-box" style="border:0;padding:0">${tasks.map(t => `
        <div class="li" style="gap:14px">
          <span class="stat" style="box-shadow:none;padding:0;background:none;flex:1;min-width:0"><span class="ico">${icon(t.ic)}</span>
            <span><span style="font-weight:600;display:block">${t.text}</span><span class="small muted">${t.sub}</span></span></span>
          <a class="btn" href="${t.href}" style="flex:none">${t.btn}</a>
        </div>`).join('')}</div>`
        : `<p>הכול מעודכן. אם יש לך כמה דקות, אפשר לתרגל חופשי.</p><a class="btn secondary" href="#/practice" style="align-self:flex-start">לתרגול</a>`}
    </section>


    <section class="card stack" aria-labelledby="prog-h">
      <h2 id="prog-h">ההתקדמות שלך</h2>
      <div class="stats">
        <div class="stat" style="box-shadow:none;background:var(--bg)"><div><div class="l">מפגשים שעברו</div><div class="v num">${done} מתוך 24</div></div></div>
        <div class="stat" style="box-shadow:none;background:var(--bg)"><div><div class="l">שאלות שענית</div><div class="v num">${summary.answered}</div></div></div>
        <div class="stat" style="box-shadow:none;background:var(--bg)"><div><div class="l">${daysLeft == null ? 'תשובות נכונות' : 'ימים לבחינה'}</div><div class="v num">${daysLeft == null ? (acc == null ? '—' : acc + '%') : daysLeft}</div></div></div>
      </div>
      <details class="fold"><summary><span class="small">איפה אתם עומדים בכל אחד מ-45 הנושאים של הבחינה?</span></summary>
        <div class="body"><p class="small muted">כל משבצת היא נושא בבחינה. כחול כהה: יש שליטה. כתום: כדאי לחזק. לחיצה על משבצת פותחת את השאלות של הנושא.</p>
        ${heatmap(topics, stats, { onPick: n => ctx.go('bank?topic=' + n) })}</div></details>
    </section>`;

  const aside = `
    <div class="stack" style="align-items:center;text-align:center">
      <div class="avatar" role="img" aria-label="${done} מתוך 24 מפגשים מאחוריך">
        <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="none" stroke="var(--ice)" stroke-width="6"/>
          <circle cx="50" cy="50" r="47" fill="none" stroke="var(--blue)" stroke-width="6" stroke-linecap="round"
            stroke-dasharray="${(C * ringPct) / 100} ${C}" transform="rotate(-90 50 50)"/></svg>
        <span class="ini">${esc(initials(profile.full_name || profile.email))}</span>
      </div>
      <p class="muted small">${done} מתוך ${sessions.length} מפגשים מאחוריך</p>
    </div>
    ${profile.role === 'resident' ? taskGauges(sessions, summary) : ''}
    <div class="stack">
      <h3>כדאי לחזק</h3>
      ${weak.length ? `<div class="list-box">${weak.map(w => `<div class="li"><div><div class="small" style="font-weight:500">${bidi(topicName(topics, w.map_topic))}</div>
        <div class="xs muted num">${w.rate}% תשובות נכונות</div></div><a class="btn sm" href="#/bank?topic=${w.map_topic}">לתרגל</a></div>`).join('')}</div>`
        : practiced.length ? '<p class="muted small">כל הנושאים שתרגלתם עומדים כרגע על 65% ומעלה. נושא שיירד מתחת לזה יופיע כאן.</p>'
        : '<p class="muted small">אחרי כמה שאלות ראשונות יופיעו כאן הנושאים שכדאי לחזק.</p>'}
    </div>`;

  return {
    main, aside, active: '', title: 'בית',
    mount(root) {
      wireCalendar(root, ctx);
      root.querySelector('[data-howto-ok]')?.addEventListener('click', () => {
        localStorage.setItem(SEEN, '1'); root.querySelector('[data-howto]').remove();
      });
    },
  };
}
function ago(at) {
  const d = new Date(at), m = Math.round((Date.now() - d) / 60000);
  if (m < 2) return 'עכשיו';
  if (m < 60) return `לפני ${m} דקות`;
  const t = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = x => new Date(x).toDateString();
  if (day(d) === day(Date.now())) return `היום ב-${t}`;
  if (day(d) === day(Date.now() - 86400000)) return `אתמול ב-${t}`;
  return `לפני ${Math.round(m / 1440)} ימים`;
}
function greet() {
  const h = new Date().getHours();
  return h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : 'ערב טוב';
}
