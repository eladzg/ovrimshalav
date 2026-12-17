// ניתוח השימוש: הלוח האישי ("ההתקדמות שלי"), לשונית הצוות בניהול, והתדריך למרצה לפני מפגש.
import { esc, bidi, rich, icon, pct, relDays, LETTERS } from '../ui.js';
import { topicName } from './common.js';
import { readingStats, readingCoverage, questionStats, userSummary, funnel, median, MIN_READERS } from '../insights.js';

const fmtMin = m => m == null ? '—' : m < 1 ? 'פחות מדקה' : m < 60 ? `${Math.round(m)} דק'` : `${Math.floor(m / 60)} שע' ${Math.round(m % 60)} דק'`;
const fmtSec = s => s == null ? '—' : s < 60 ? `${Math.round(s)} שנ'` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} דק'`;
const P = x => x == null ? '—' : `${Math.round(x * 100)}%`;
const trim = (t, n = 140) => (t = String(t || '').replace(/\*\*|__|==/g, '')).length > n ? t.slice(0, n - 1) + '…' : t;

// מד יחס לזמן הצפוי: הקו האנכי הוא "כמו שצפינו"
export function ratioBar(r) {
  if (r == null) return '<span class="muted">—</span>';
  const w = Math.min(100, (r / 3) * 100);
  const cls = r >= 1.8 ? 'hi' : r < 0.5 ? 'lo' : '';
  return `<span class="ratio ${cls}" title="פי ${r.toFixed(1)} מהזמן הצפוי"><span class="fill" style="width:${w}%"></span><span class="one"></span></span><span class="xs num">×${r.toFixed(1)}</span>`;
}

function dayBars(last14) {
  const max = Math.max(30, ...last14.map(x => x.min));
  return `<div class="bars daybars" role="img" aria-label="דקות למידה בכל יום, שבועיים אחרונים">${last14.map(x => {
    const h = Math.round((x.min / max) * 100);
    return `<div class="b" title="${x.d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' })}: ${fmtMin(x.min)}"><div class="col ${x.min < 15 ? 'under' : ''}" style="height:${Math.max(x.min ? 3 : 0, h)}%"></div><span>${x.d.getDate()}</span></div>`;
  }).join('')}<div class="thr" style="bottom:calc(20px + ${(15 / max) * 130}px)" data-label="15 דק'"></div></div>`;
}

// תצוגה של משתמש אחד. משותפת לדף האישי ולצפייה של הצוות במתמחה.
function personHtml(sum, cover, { self }) {
  const acc = pct(sum.ok, sum.q);
  const tips = [];
  if (sum.q >= 10 && sum.fastPct > 0.15) tips.push(`${P(sum.fastPct)} מהתשובות ניתנו תוך שניות ספורות. בבחינה כל אפשרות יכולה להיות מלכודת, ולכן כדאי לקרוא את כולן לפני שבוחרים.`);
  if (sum.q >= 10 && sum.fbAfterWrong != null && sum.fbAfterWrong < 12) tips.push('אחרי טעות ההסבר נסגר מהר. חצי דקה על ההסבר ועל המסיחים היא החלק שהכי משפיע על הפעם הבאה.');
  if (sum.changed >= 3 && sum.changedToWrong > sum.changedToRight) tips.push(`בשינויי תשובה, ${sum.changedToWrong} פעמים התשובה הראשונה הייתה הנכונה ו-${sum.changedToRight} פעמים השינוי תיקן. כדאי לשנות רק כשיש סיבה ברורה.`);
  if (!self && sum.activeDays14 < 5 && sum.totalMin > 0) tips.push('רוב הלמידה מרוכזת בכמה ימים. חזרה קצרה כל יום נשמרת בזיכרון טוב יותר מאותו זמן בבת אחת.');
  // בדף האישי לא מוצג שום דבר שמרמז שזמני הקריאה נמדדים: רק מה שסימנת בעצמך ותוצאות השאלות
  if (self) {
    const done = cover.reduce((a, c) => a + c.done, 0), total = cover.reduce((a, c) => a + c.total, 0);
    return `
    <section class="stats me-stats">
      <div class="stat"><span class="ico">${icon('book')}</span><span><span class="v num">${done} מתוך ${total}</span><span class="l">חלקי קריאה שסימנת כנקראו</span></span></div>
      <div class="stat"><span class="ico">${icon('target')}</span><span><span class="v num">${sum.q ? `${acc}%` : '—'}</span><span class="l">${sum.q ? `נכונות ב-${sum.q} שאלות` : 'עוד אין תשובות'}</span></span></div>
      <div class="stat"><span class="ico">${icon('review')}</span><span><span class="v num">${sum.changedToRight} / ${sum.changedToWrong}</span><span class="l">שינויי תשובה: תיקנו / קלקלו</span></span></div>
    </section>
    <section class="card stack"><h2>קריאה לפני המפגשים</h2>
      ${cover.length ? `<div class="table-wrap"><table class="data wide"><thead><tr><th>מפגש</th><th>חלקים שסימנת כנקראו</th><th>הערכה לפרק</th></tr></thead><tbody>
      ${cover.map(c => `<tr><td><a href="#/session/${c.num}/prep">${c.num}. ${bidi(c.title)}</a></td>
        <td><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="progress" style="width:90px"><span style="width:${c.total ? Math.round(100 * c.done / c.total) : 0}%"></span></div><span class="small num">${c.done}/${c.total}</span></div></td>
        <td class="small muted num">${fmtMin(c.expMin)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted small">עוד אין מפגשים פתוחים.</p>'}</section>
    <section class="card stack"><h2>הרגלי תשובה</h2>
      ${sum.q ? (tips.length ? `<ul class="tips">${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="small muted" style="margin:0">אין כרגע הערות. ממשיכים כך.</p>') : '<p class="muted small">יופיע אחרי התרגול הראשון.</p>'}
    </section>`;
  }
  return `
    <section class="stats me-stats">
      <div class="stat"><span class="ico">${icon('clock')}</span><span><span class="v num">${fmtMin(sum.min14)}</span><span class="l">זמן למידה בשבועיים האחרונים</span></span></div>
      <div class="stat"><span class="ico">${icon('sessions')}</span><span><span class="v num">${sum.activeDays14} מתוך 14</span><span class="l">ימים עם למידה</span></span></div>
      <div class="stat"><span class="ico">${icon('target')}</span><span><span class="v num">${sum.q ? `${acc}%` : '—'}</span><span class="l">${sum.q ? `נכונות ב-${sum.q} שאלות` : 'עוד אין תשובות'}</span></span></div>
    </section>
    <section class="card stack"><div class="row between"><h2>כל יום, שבועיים אחרונים</h2><span class="xs muted">${sum.streak > 1 ? `${sum.streak} ימים ברצף` : ''}</span></div>
      ${dayBars(sum.last14)}
      <p class="xs muted" style="margin:0">נספר רק זמן שבו האתר פתוח ויש פעילות. הפסקות לא נספרות.</p></section>
    <section class="card stack"><h2>קריאה לפני המפגשים</h2>
      ${cover.length ? `<div class="table-wrap"><table class="data wide"><thead><tr><th>מפגש</th><th>חלקים שנקראו</th><th>זמן קריאה</th><th>הערכה לפרק</th></tr></thead><tbody>
      ${cover.map(c => `<tr><td><a href="#/session/${c.num}/prep">${c.num}. ${bidi(c.title)}</a></td>
        <td><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="progress" style="width:90px"><span style="width:${c.total ? Math.round(100 * c.done / c.total) : 0}%"></span></div><span class="small num">${c.done}/${c.total}</span></div></td>
        <td class="small num">${fmtMin(c.min)}</td><td class="small muted num">${fmtMin(c.expMin)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted small">עוד אין מפגשים פתוחים.</p>'}</section>
    <section class="card stack"><h2>הרגלי תשובה</h2>
      ${sum.q ? `<div class="habit-grid">
        <div><span class="v num">${fmtSec(sum.medianSec)}</span><span class="l">זמן אופייני לשאלה</span></div>
        <div><span class="v num">${P(sum.fastPct)}</span><span class="l">תשובות מהירות מאוד</span></div>
        <div><span class="v num">${fmtSec(sum.fbAfterWrong)}</span><span class="l">זמן על ההסבר אחרי טעות</span></div>
        <div><span class="v num">${sum.changedToRight} / ${sum.changedToWrong}</span><span class="l">שינויי תשובה: תיקנו / קלקלו</span></div>
      </div>
      ${tips.length ? `<ul class="tips">${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : `<p class="small muted" style="margin:0">${self ? 'אין כרגע הערות. ממשיכים כך.' : 'אין דפוס חריג.'}</p>`}` : '<p class="muted small">יופיע אחרי התרגול הראשון.</p>'}
    </section>`;
}

async function coverRows(ctx, events, uid) {
  const sessions = (ctx.sessions?.length ? ctx.sessions : await ctx.api.getSessions()).filter(s => s.accessible && s.built !== false);
  const reads = await Promise.all(sessions.map(s => ctx.api.getSessionReading(s.num).catch(() => null)));
  return sessions.map((s, k) => [s, reads[k]]).filter(([, r]) => r?.parts?.length)
    .map(([s, r]) => ({ num: s.num, title: s.title, ...readingCoverage(events.filter(e => e.num === s.num), r, uid) }));
}

async function selfCoverRows(ctx) {
  const sessions = (ctx.sessions?.length ? ctx.sessions : await ctx.api.getSessions()).filter(s => s.accessible && s.built !== false);
  const reads = await Promise.all(sessions.map(s => ctx.api.getSessionReading(s.num).catch(() => null)));
  const withR = sessions.map((s, k) => [s, reads[k]]).filter(([, r]) => r?.parts?.length);
  const marks = await Promise.all(withR.map(([s]) => ctx.api.getReadingProgress(s.num).catch(() => new Set())));
  return withR.map(([s, r], k) => ({ num: s.num, title: s.title, done: r.parts.filter(p => marks[k].has(p.id)).length, total: r.parts.length, expMin: r.parts.reduce((a, p) => a + p.minutes, 0) }));
}

// ---------- מפת כיול: איפה הביטחון גבוה מהידיעה, ואיפה נמוך ממנה ----------
const CONF_L = ['מנחשים', 'נראה לנו', 'בטוחים'];
const CONF_EXP = [0.35, 0.65, 0.9];   // נכונות שמתאימה לכל רמת ביטחון
export function calibration(events, topics) {
  const rows = {}, all = { mt: null, cells: [0, 1, 2].map(() => ({ n: 0, ok: 0 })) };
  for (const e of events) {
    if (e.kind !== 'q' || e.data?.conf == null || e.data.choice == null) continue;
    const r = (rows[e.data.mt] ??= { mt: e.data.mt, cells: [0, 1, 2].map(() => ({ n: 0, ok: 0 })) });
    for (const x of [r, all]) { x.cells[e.data.conf].n++; if (e.data.ok) x.cells[e.data.conf].ok++; }
  }
  const tot = r => r.cells.reduce((a, c) => a + c.n, 0);
  const list = Object.values(rows).filter(r => tot(r) >= 3).sort((a, b) => tot(b) - tot(a)).slice(0, 12);
  const over = [], under = [];
  for (const r of list) {
    const sure = r.cells[2]; if (sure.n >= 3 && sure.ok / sure.n < 0.7) over.push({ r, acc: sure.ok / sure.n, n: sure.n });
    const low = { n: r.cells[0].n + r.cells[1].n, ok: r.cells[0].ok + r.cells[1].ok }; if (low.n >= 3 && low.ok / low.n >= 0.8) under.push({ r, acc: low.ok / low.n, n: low.n });
  }
  over.sort((a, b) => a.acc - b.acc); under.sort((a, b) => b.acc - a.acc);
  return { all, rows: list, total: tot(all), over, under, name: mt => topicName(topics, mt) };
}
function calibrationHtml(c) {
  if (c.total < 5) return `<section class="card stack"><h2>מפת הביטחון</h2><p class="small muted" style="margin:0">בכל שאלת תרגול אפשר לסמן עד כמה אתם בטוחים בתשובה. אחרי כמה תשובות כאלה תופיע כאן מפה שמראה איפה הביטחון שלכם מתאים לידע, ואיפה לא.</p></section>`;
  const cell = (x, k) => {
    if (!x.n) return '<td class="cal-cell empty"><span class="xs muted">אין</span></td>';
    const acc = x.ok / x.n, d = acc - CONF_EXP[k];
    // טעות כשמנחשים היא לא ביטחון יתר, והצלחה כשבטוחים היא לא ביטחון חסר
    const kind = x.n < 3 ? 'few' : d <= -0.15 && k >= 1 ? 'over' : d >= 0.15 && k <= 1 ? 'under' : 'fit';
    const strength = Math.min(1, Math.abs(d) / 0.45);
    const label = { few: 'מעט תשובות', over: 'ביטחון גבוה מהידע', under: 'יודעים יותר ממה שנדמה', fit: 'מתאים' }[kind];
    return `<td class="cal-cell ${kind}" style="--s:${kind === 'over' || kind === 'under' ? (0.25 + strength * 0.75).toFixed(2) : 0}" title="${label}">
      <span class="num">${Math.round(acc * 100)}%</span><span class="xs">${x.ok} מתוך ${x.n}</span><span class="sr-only">, ${label}</span></td>`;
  };
  const row = (r, name, strong) => `<tr${strong ? ' class="cal-all"' : ''}><th scope="row" class="small">${esc(name)}</th>${r.cells.map(cell).join('')}</tr>`;
  const notes = [];
  if (c.over[0]) notes.push(`<li><strong>${esc(c.name(c.over[0].r.mt))}</strong>: סימנתם "בטוחים" ב-${c.over[0].n} תשובות, ורק ${Math.round(c.over[0].acc * 100)}% מהן היו נכונות. כאן הכי כדאי לחזור לחומר, כי טעות בביטחון מלא היא בדיוק המלכודת של הבחינה.</li>`);
  if (c.under[0]) notes.push(`<li><strong>${esc(c.name(c.under[0].r.mt))}</strong>: גם כשלא הייתם בטוחים, צדקתם ב-${Math.round(c.under[0].acc * 100)}% מהפעמים. אפשר לסמוך כאן על עצמכם יותר.</li>`);
  return `<section class="card stack" aria-labelledby="cal-h">
    <h2 id="cal-h">מפת הביטחון</h2>
    <p class="small" style="margin:0">כמה מהתשובות היו נכונות, לפי מה שסימנתם לפני שראיתם את התשובה. כשהביטחון מתאים לידע, "בטוחים" צודקים כמעט תמיד ו"מנחשים" בערך בשליש מהפעמים.</p>
    <div class="table-wrap"><table class="data cal"><caption class="sr-only">אחוז התשובות הנכונות לפי נושא ולפי רמת הביטחון</caption>
      <thead><tr><th scope="col">נושא</th>${CONF_L.map((l, k) => `<th scope="col">${l}<span class="xs muted" style="display:block;font-weight:400">צפוי כ-${Math.round(CONF_EXP[k] * 100)}%</span></th>`).join('')}</tr></thead>
      <tbody>${row(c.all, 'כל הנושאים', true)}${c.rows.map(r => row(r, c.name(r.mt))).join('')}</tbody></table></div>
    <div class="cal-legend xs" aria-hidden="true"><span><i class="over"></i>ביטחון גבוה מהידע</span><span><i class="fit"></i>מתאים</span><span><i class="under"></i>יודעים יותר ממה שנדמה</span><span><i class="few"></i>מעט תשובות</span></div>
    ${notes.length ? `<ul class="tips">${notes.join('')}</ul>` : ''}
  </section>`;
}

// ---------- הדף האישי ----------
export default async function meView(ctx) {
  const uid = ctx.api.uid;
  const events = await ctx.api.getEvents({ user: uid }).catch(() => []);
  const sum = userSummary(events, uid);
  const cover = await selfCoverRows(ctx);
  return {
    active: 'me', title: 'ההתקדמות שלי',
    main: `<h1>ההתקדמות שלי</h1>${personHtml(sum, cover, { self: true }).replace('</section>', '</section>' + calibrationHtml(calibration(events, ctx.topics)))}`,
  };
}

// ---------- התדריך למרצה, בראש לשונית "למרצה" ----------
export async function lecturerBrief(ctx, s, { jit: withJit = true } = {}) {
  const { api } = ctx;
  const cohorts = await api.cohorts().catch(() => []);
  const cid = localStorage.getItem('stagea-cohort') || cohorts[0]?.id;
  if (!cid) return '';
  const people = (await api.cohortOverview(cid).catch(() => [])).filter(p => !p.disabled);
  const res = new Set(people.filter(p => p.activated_at).map(p => p.id));
  const [events, reading] = await Promise.all([api.getCohortEvents(cid, { num: s.num }).catch(() => []), api.getSessionReading(s.num).catch(() => null)]);
  const evR = events.filter(e => res.has(e.user_id));
  if (!res.size) return '';
  const f = funnel(evR, s.num, reading, res);
  const qst = questionStats(evR, {}, res);
  const jit = withJit ? await api.jitBrief(cid, s.num).catch(() => null) : null;
  const items = jit?.items || [];
  const suspect = new Set(qst.filter(x => x.n >= 8 && x.rpb != null && x.rpb < -0.15).map(x => x.qid));
  const rs = reading ? readingStats(evR, reading, res) : null;
  const hard = rs?.hardBlocks.slice(0, 5) || [];
  const days = s.date ? Math.round((new Date(s.date + 'T00:00') - new Date(new Date().toDateString())) / 86400000) : null;
  const when = days === 0 ? 'היום' : days === 1 ? 'מחר' : days === 2 ? 'מחרתיים' : null;
  return `<section class="card stack brief" aria-labelledby="brief-h">
    <div class="row between"><h2 id="brief-h">${when ? `${when} מפגש ${s.num}: על מה כדאי להתעכב` : 'לפני המפגש: על מה כדאי להתעכב'}</h2><a class="small" href="#/admin/usage?v=session&n=${s.num}">לניתוח המלא</a></div>
    <p class="small" style="margin:0"><strong>${f.read80} מתוך ${f.residents}</strong> קראו לפחות 80% מפרק ההכנה, <strong>${f.questions}</strong> ענו על השאלות${f.started > f.read80 ? `, ו-${f.started - f.read80} התחילו ולא סיימו` : ''}.</p>
    ${items.length ? `<div class="row between"><h3>${items.length === 1 ? 'מושג אחד' : `${items.length} מושגים`} שהמחזור פספס</h3>
        <a class="btn sm" href="#/present/${s.num}?jit=1">${icon('screen', 16)} להציג כשקפי חיזוק</a></div>
      <p class="xs muted" style="margin:0">לפי התשובה הראשונה של כל מתמחה לשאלות ההכנה. קודם השאלות שבהן הכי הרבה טעו, ובמיוחד טעו כשהיו בטוחים.</p>
      <ol class="brief-list jit-list">${items.map(x => {
        const top = x.dist.map((c, i) => [c, i]).filter(([, i]) => i !== x.correct).sort((a, b) => b[0] - a[0])[0];
        const why = top && x.distractor_rationale?.[top[1]];
        return `<li class="stack" style="gap:4px"><div class="small"><strong>${esc(topicName(ctx.topics, x.map_topic))}</strong></div>
          <div class="small">${rich(trim(x.stem, 200))}</div>
          <div class="xs muted">${P(x.ok / x.n)} ענו נכון מתוך ${x.n}${x.cw ? ` · ${P(x.cw / x.n)} טעו בביטחון מלא` : ''}${top?.[0] ? ` · הטעות הנפוצה: ${LETTERS[top[1]]}' (${esc(trim(x.options[top[1]], 70))})` : ''}</div>
          <details class="xs"><summary>מה להבהיר</summary><div class="stack" style="gap:6px;margin-top:6px"><div><strong>התשובה הנכונה: ${LETTERS[x.correct]}'.</strong> ${rich(x.explanation)}</div>${why ? `<div><strong>למה ${LETTERS[top[1]]}' מושכת:</strong> ${rich(why)}</div>` : ''}</div></details>
          ${suspect.has(x.question_id) ? '<div class="xs" style="color:var(--bad)">דווקא המתמחים החזקים טועים כאן. כדאי לבדוק גם את השאלה עצמה.</div>' : ''}</li>`;
      }).join('')}</ol>` : `<p class="small muted" style="margin:0">עוד אין מספיק תשובות לשאלות המפגש כדי לזהות מושגים שפוספסו (לפחות 3 מתמחים לשאלה).</p>`}
    ${hard.length ? `<h3>קטעים בקריאה שדרשו הכי הרבה זמן</h3><ol class="brief-list">${hard.map(b => `<li><div class="small">${esc(trim(b.text, 160))}</div><div class="xs muted">${bidi(b.partTitle)} · פי ${b.ratio.toFixed(1)} מהזמן הצפוי${b.back >= 0.5 ? ' · חזרו אליו שוב' : ''}</div></li>`).join('')}</ol>` : ''}
  </section>`;
}

// ---------- לשונית הצוות: ניתוח שימוש ----------
const VIEWS = [['overview', 'תמונה כללית'], ['session', 'לפי מפגש'], ['questions', 'איכות השאלות'], ['people', 'לפי מתמחה']];

export async function adminUsage(ctx, cid, r) {
  const { api } = ctx;
  const v = r.query.get('v') || 'overview';
  // שלוש הקריאות במקביל: אנשים, אירועים (בקריאה אחת מהשרת, עם מטמון) ומפגשים
  const [ovRows, allEv, allSessions] = await Promise.all([api.cohortOverview(cid), api.getCohortEvents(cid, { fresh: r.query?.get('fresh') === '1' }).catch(() => []), api.getSessions()]);
  const people = ovRows.filter(p => !p.disabled);
  const res = new Set(people.filter(p => p.activated_at).map(p => p.id));
  const names = Object.fromEntries(people.map(p => [p.id, p.full_name]));
  const events = allEv.filter(e => res.has(e.user_id));
  const sessions = allSessions.filter(s => s.built !== false);   // בשרת אין שדה built: מפגש בלי פרק קריאה פשוט יסונן לפי readings
  const sub = `<nav class="row subnav" aria-label="סוג הניתוח">${VIEWS.map(([k, l]) => `<a class="chip ${k === v ? '' : 'gray'}" href="#/admin/usage?v=${k}" ${k === v ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
  const note = `<p class="xs muted">הזמנים הם זמן פעיל בלבד: האתר גלוי על המסך ויש פעילות (גלילה, הקלדה, לחיצה). אחרי יותר מדקה וחצי בלי פעילות השעון נעצר, ובשאלות אחרי שתיים וחצי. ${api.demo ? 'במצב הדגמה מוצגים נתונים מדומים של עשרה מתמחים.' : ''}</p>`;
  if (!res.size) return { html: sub + '<div class="card empty">עוד אין מתמחים פעילים במחזור.</div>' };
  if (!events.length) return { html: sub + '<div class="card empty">עוד לא נאספו נתוני שימוש. הם יופיעו אחרי שהמתמחים יתחילו לעבוד באתר.</div>' };

  const readings = {};
  await Promise.all(sessions.map(async s => { readings[s.num] = await api.getSessionReading(s.num).catch(() => null); }));
  const body = await ({ overview, session, questions, peopleView }[v === 'people' ? 'peopleView' : v] || overview)({ ctx, r, events, res, names, people, sessions, readings });
  return { html: sub + body.html + note, mount: body.mount };
}

function weekStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - x.getDay()); return x; }

async function overview({ events, res, names, sessions, readings }) {
  const time = events.filter(e => e.kind === 'time');
  const weeks = Array.from({ length: 6 }, (_, k) => { const w = weekStart(Date.now() - (5 - k) * 7 * 86400000); return { w, users: new Set(), sec: 0 }; });
  time.forEach(e => { const w = weekStart(e.at).getTime(); const x = weeks.find(y => y.w.getTime() === w); if (x) { x.users.add(e.user_id); x.sec += e.data.sec; } });
  const maxH = Math.max(1, ...weeks.map(w => w.sec / 3600));
  const funnels = sessions.filter(s => readings[s.num]).map(s => ({ s, f: funnel(events, s.num, readings[s.num], res) }));
  // מי צריך תשומת לב. קצב הקריאה הצפוי: את פרק ההכנה קוראים בהדרגה בימים שבין המפגש הקודם למפגש הבא,
  // כלומר מהיום שאחרי המפגש הקודם ועד היום שלפני המפגש (לא כולל יום המפגש). הציפייה היום = ימים מלאים שעברו מתוך ימי החלון.
  const DAY = 86400000, dayOf = d => new Date(d + 'T00:00').getTime();
  const todayStr = new Date().toLocaleDateString('en-CA'), today = dayOf(todayStr);
  const dated = funnels.filter(x => x.s.date).sort((a, b) => a.s.date.localeCompare(b.s.date));
  const nextF = dated.find(x => x.s.date >= todayStr);
  const pastF = dated.filter(x => x.s.date < todayStr);
  let pace = null;
  if (nextF) {
    const allDates = sessions.filter(x => x.date).map(x => x.date).sort();
    const prevDate = allDates.filter(d => d < nextF.s.date).pop();
    const start = prevDate ? dayOf(prevDate) + DAY : dayOf(nextF.s.date) - 6 * DAY;   // אין מפגש קודם: שבוע הכנה
    const end = dayOf(nextF.s.date);                                                 // יום המפגש עצמו לא נספר
    const windowDays = Math.max(1, Math.round((end - start) / DAY));
    const passed = Math.min(windowDays, Math.max(0, Math.round((today - start) / DAY)));
    pace = { f: nextF, exp: passed / windowDays, days: Math.round((end - today) / DAY) };
  }
  const BEHIND = 0.25;   // מסמנים רק פיגור משמעותי: יותר מ-25 נקודות אחוז מתחת לקצב
  const last = {}; events.forEach(e => { if (!last[e.user_id] || e.at > last[e.user_id]) last[e.user_id] = e.at; });
  const flags = [];
  for (const u of res) {
    const sum = userSummary(events, u); const why = [];
    const days = last[u] ? Math.floor((Date.now() - new Date(last[u])) / 86400000) : null;
    if (days == null) why.push('לא נמדדה פעילות'); else if (days >= 10) why.push(`ללא פעילות ${days} ימים`);
    const share = x => (x.f.cov[u]?.total ? x.f.cov[u].done / x.f.cov[u].total : null);
    if (pace && pace.exp > 0 && share(pace.f) != null && share(pace.f) < pace.exp - BEHIND) {
      const c = pace.f.f.cov[u];
      why.push(`לקראת מפגש ${pace.f.s.num}: נקראו ${c.done} מתוך ${c.total} חלקים, ולפי הקצב היו צריכים כ-${Math.round(pace.exp * c.total)}`);
    }
    const missed = pastF.filter(x => share(x) != null && share(x) < 1 - BEHIND).map(x => x.s.num);
    if (missed.length) why.push(`${missed.length === 1 ? 'פרק ההכנה של מפגש' : 'פרקי ההכנה של מפגשים'} ${missed.join(', ')} ${missed.length === 1 ? 'נקרא' : 'נקראו'} פחות מ-75%, והמפגש כבר התקיים`);
    if (sum.q >= 10 && sum.fastPct > 0.2) why.push(`${P(sum.fastPct)} תשובות מהירות מאוד (ייתכן ניחוש)`);
    if (why.length) flags.push({ u, why });
  }
  return {
    html: `
    <section class="card stack"><h2>פעילות בשבועות האחרונים</h2>
      <div class="table-wrap"><table class="data wide"><thead><tr><th>שבוע</th><th>מתמחים פעילים</th><th>שעות למידה יחד</th><th></th></tr></thead><tbody>
      ${weeks.map(w => `<tr><td class="small">מ-${w.w.getDate()}/${w.w.getMonth() + 1}</td><td class="num">${w.users.size} / ${res.size}</td><td class="num">${(w.sec / 3600).toFixed(1)}</td>
        <td style="width:40%"><div class="progress"><span style="width:${Math.round((w.sec / 3600 / maxH) * 100)}%"></span></div></td></tr>`).join('')}
      </tbody></table></div></section>
    <section class="card stack"><h2>מה עשו לקראת כל מפגש</h2>
      <div class="table-wrap"><table class="data wide"><thead><tr><th>מפגש</th><th>התחילו לקרוא</th><th>קראו 80% ומעלה</th><th>ענו על השאלות</th><th>שמעו את הפודקאסט</th><th>עיינו בשקפים</th></tr></thead><tbody>
      ${funnels.map(({ s, f }) => `<tr><td><a href="#/admin/usage?v=session&n=${s.num}">${s.num}. ${bidi(s.title)}</a></td>${[f.started, f.read80, f.questions, f.podcast, f.slides].map(n => `<td><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="progress" style="width:70px"><span style="width:${Math.round(100 * n / f.residents)}%"></span></div><span class="small num">${n}/${f.residents}</span></div></td>`).join('')}</tr>`).join('')}
      </tbody></table></div></section>
    <section class="card stack"><h2>מי צריך תשומת לב</h2>
      ${pace ? `<p class="xs muted" style="margin:0">לקראת מפגש ${pace.f.s.num} (${pace.days === 0 ? 'היום' : pace.days === 1 ? 'מחר' : `בעוד ${pace.days} ימים`}): לפי קצב אחיד, עד היום היה צריך לקרוא כ-${Math.round(pace.exp * 100)}% מפרק ההכנה. מסומן מי שמפגר ביותר מ-${Math.round(BEHIND * 100)} נקודות אחוז.</p>` : ''}
      ${flags.length ? `<ul class="flag-list">${flags.map(x => `<li><a href="#/admin/usage?v=people&u=${encodeURIComponent(x.u)}"><strong>${esc(names[x.u] || '')}</strong></a><span class="small muted">${x.why.map(esc).join(' · ')}</span></li>`).join('')}</ul>` : '<p class="small muted">אין כרגע מתמחים עם דפוס חריג.</p>'}
    </section>`,
  };
}

async function session({ ctx, r, events, res, sessions, readings }) {
  const withR = sessions.filter(s => readings[s.num]);
  const n = Number(r.query.get('n')) || withR[withR.length - 1]?.num;
  const s = withR.find(x => x.num === n);
  if (!withR.length) return { html: '<div class="card empty">לא נמצאו פרקי הכנה של מפגשים. אם החומר כבר הועלה, כדאי לרענן את הדף.</div>' };
  const pick = `<label class="row small">מפגש <select class="input" style="width:auto" data-pick>${withR.map(x => `<option value="${x.num}" ${x.num === n ? 'selected' : ''}>${x.num}. ${esc(x.title)}</option>`).join('')}</select></label>`;
  if (!s) return { html: pick };
  const ev = events.filter(e => e.num === n);
  const rs = readingStats(ev, readings[n], res);
  const slides = Object.values(ev.filter(e => e.kind === 'slide').reduce((m, e) => { const k = e.data.title + '|' + e.part; (m[k] ??= { title: e.data.title, i: Number(e.part), secs: [], back: 0 }).secs.push(e.data.sec); m[k].back += e.data.back || 0; return m; }, {}))
    .map(x => ({ ...x, med: median(x.secs), n: x.secs.length })).filter(x => x.n >= MIN_READERS).sort((a, b) => b.med - a.med).slice(0, 8);
  return {
    html: `${pick}
    <section class="card stack"><h2>פרק ההכנה, חלק אחרי חלק</h2>
      <div class="table-wrap"><table class="data wide"><thead><tr><th>חלק</th><th>קראו</th><th>זמן אופייני</th><th>מול הצפוי</th><th>חזרו לחלק</th><th>רפרוף</th></tr></thead><tbody>
      ${rs.parts.map(p => `<tr><td class="small"><a href="#/session/${n}/prep/${encodeURIComponent(p.id)}">${p.k + 1}. ${bidi(p.title)}</a></td><td class="num small">${p.readers}/${res.size}</td>
        <td class="num small">${fmtMin(p.medianMin)} <span class="xs muted">מתוך ${p.minutes}</span></td><td>${ratioBar(p.ratio)}</td>
        <td class="num small">${P(p.revisitPct)}</td><td class="num small">${P(p.skimPct)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="xs muted" style="margin:0">"מול הצפוי" מנורמל לקצב הקריאה של כל מתמחה, כך שקורא איטי לא נראה "תקוע" בכל מקום. רפרוף: פחות מ-40% מהזמן הצפוי או שלא הגיע לסוף החלק.</p></section>
    <section class="card stack"><h2>הקטעים שדרשו הכי הרבה זמן</h2>
      ${rs.hardBlocks.length ? `<ol class="brief-list">${rs.hardBlocks.slice(0, 10).map(b => `<li><div class="small">${esc(trim(b.text, 200))}</div>
        <div class="row xs muted" style="gap:10px"><a href="#/session/${n}/prep/${encodeURIComponent(b.part)}">${bidi(b.partTitle)}</a><span>${ratioBar(b.ratio)}</span><span>${b.readers} קוראים</span>${b.back >= 0.3 ? `<span>חזרו אליו בממוצע ${b.back.toFixed(1)} פעמים</span>` : ''}</div></li>`).join('')}</ol>` : `<p class="small muted">צריך לפחות ${MIN_READERS} קוראים לכל קטע.</p>`}
    </section>
    ${slides.length ? `<section class="card stack"><h2>שקפים שנשארו עליהם הכי הרבה זמן</h2>
      <div class="table-wrap"><table class="data wide"><thead><tr><th>שקף</th><th>זמן אופייני</th><th>צפו</th><th>חזרו אליו</th></tr></thead><tbody>
      ${slides.map(x => `<tr><td class="small">${bidi(x.title)}</td><td class="num small">${fmtSec(x.med)}</td><td class="num small">${x.n}</td><td class="num small">${x.back}</td></tr>`).join('')}</tbody></table></div></section>` : ''}`,
    mount(root) { root.querySelector('[data-pick]')?.addEventListener('change', e => ctx.go(`admin/usage?v=session&n=${e.target.value}`)); },
  };
}

async function questions({ ctx, r, events, res, sessions }) {
  const n = r.query.get('n') ? Number(r.query.get('n')) : null;
  const ev = n ? events.filter(e => e.num === n) : events;
  const st = questionStats(ev, {}, res);
  const qs = await ctx.api.getQuestions(st.map(x => x.qid)).catch(() => ({}));
  const flagged = st.filter(x => x.flags.some(f => f[0] === 'bad')).length;
  const pick = `<label class="row small">מפגש <select class="input" style="width:auto" data-pick><option value="">כל השאלות</option>${sessions.map(x => `<option value="${x.num}" ${x.num === n ? 'selected' : ''}>${x.num}. ${esc(x.title)}</option>`).join('')}</select></label>`;
  return {
    html: `<div class="row between">${pick}<span class="small muted">${st.length} שאלות עם תשובות${flagged ? ` · <strong style="color:var(--bad)">${flagged} לבדיקה</strong>` : ''}</span></div>
    <section class="card tight">
      <div class="table-wrap"><table class="data wide"><thead><tr><th>שאלה</th><th>ענו</th><th>נכונות</th><th title="מתאם בין ההצלחה בשאלה להצלחה הכללית. מעל 0.2 טוב, מתחת ל-0 חשוד">הבחנה</th><th>זמן אופייני</th><th>מה לבדוק</th></tr></thead><tbody>
      ${st.map(x => { const q = qs[x.qid]; return `<tr><td><details><summary class="small">${rich(trim(q?.stem || x.qid, 110))}</summary>
          <div class="dist">${(q?.options || []).map((o, i) => `<div class="drow ${i === x.key ? 'key' : ''}"><span class="letter">${LETTERS[i]}</span><span class="txt small">${rich(trim(o, 90))}</span><span class="bar"><span style="width:${Math.round(100 * x.dist[i] / x.n)}%"></span></span><span class="xs num">${x.dist[i]}</span></div>`).join('')}
          <div class="xs muted">${topicName(ctx.topics, x.mt)}${x.changedToWrong || x.changedToRight ? ` · שינוי תשובה: ${x.changedToRight} לנכונה, ${x.changedToWrong} מנכונה לשגויה` : ''}${x.fastPct ? ` · ${P(x.fastPct)} ענו מהר מאוד` : ''}</div></div></details></td>
        <td class="num small">${x.n}</td><td class="num small">${Math.round(x.p * 100)}%</td>
        <td class="num small ${x.n >= 8 && x.rpb != null && x.rpb < -0.15 ? 'neg' : x.n < 8 ? 'muted' : ''}">${x.rpb == null ? '—' : x.rpb.toFixed(2)}</td><td class="num small">${fmtSec(x.medianSec)}</td>
        <td>${x.flags.length ? x.flags.map(([c, t]) => `<div class="xs flag ${c}">${esc(t)}</div>`).join('') : x.n < 5 ? '<span class="xs muted">מעט תשובות</span>' : '<span class="xs muted">תקין</span>'}</td></tr>`; }).join('')}
      </tbody></table></div></section>
    <p class="xs muted">נספרת התשובה הראשונה של כל מתמחה לכל שאלה. ההבחנה מחושבת מול שיעור ההצלחה של המתמחה בשאר השאלות. מתחת ל-8 משיבים היא אפורה ולא מסמנת, כי במספר קטן היא תלויה במקרה. מסיח שאף אחד לא בחר מסומן רק מ-15 משיבים.</p>`,
    mount(root) { root.querySelector('[data-pick]')?.addEventListener('change', e => ctx.go(`admin/usage?v=questions${e.target.value ? '&n=' + e.target.value : ''}`)); },
  };
}

async function peopleView({ ctx, r, events, res, names, people }) {
  const u = r.query.get('u');
  if (u && res.has(u)) {
    const evU = events.filter(e => e.user_id === u);
    const sum = userSummary(evU, u);
    const cover = await coverRows(ctx, evU, u);
    return { html: `<p class="small"><a href="#/admin/usage?v=people">כל המתמחים</a></p><h2>${esc(names[u])}</h2>${personHtml(sum, cover, { self: false })}` };
  }
  const rows = [...res].map(id => ({ id, name: names[id], ...userSummary(events, id) })).sort((a, b) => b.min14 - a.min14);
  return {
    html: `<section class="card tight"><div class="table-wrap"><table class="data wide"><thead><tr><th>מתמחה</th><th>פעילות אחרונה</th><th>שבועיים אחרונים</th><th>ימי למידה</th><th>קריאה</th><th>שאלות</th><th>נכונות</th><th>זמן לשאלה</th><th>מהירות מאוד</th></tr></thead><tbody>
      ${rows.map(x => `<tr><td><a href="#/admin/usage?v=people&u=${encodeURIComponent(x.id)}"><strong>${esc(x.name)}</strong></a></td><td class="small">${x.last ? relDays(x.last) : '<span class="muted">—</span>'}</td>
        <td class="num small">${fmtMin(x.min14)}</td><td class="num small">${x.activeDays14}/14</td><td class="num small">${fmtMin(x.readMin)}</td>
        <td class="num small">${x.q}</td><td class="num small">${x.q ? pct(x.ok, x.q) + '%' : '—'}</td><td class="num small">${fmtSec(x.medianSec)}</td>
        <td class="num small ${x.fastPct > 0.2 ? 'neg' : ''}">${P(x.fastPct)}</td></tr>`).join('')}
    </tbody></table></div></section>`,
  };
}
