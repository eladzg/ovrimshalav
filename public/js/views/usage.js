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
  const sessions = (ctx.sessions?.length ? ctx.sessions : await ctx.api.getSessions()).filter(s => s.accessible && s.built);
  const rows = [];
  for (const s of sessions) {
    const r = await ctx.api.getSessionReading(s.num).catch(() => null);
    if (!r?.parts?.length) continue;
    rows.push({ num: s.num, title: s.title, ...readingCoverage(events.filter(e => e.num === s.num), r, uid) });
  }
  return rows;
}

async function selfCoverRows(ctx) {
  const sessions = (ctx.sessions?.length ? ctx.sessions : await ctx.api.getSessions()).filter(s => s.accessible && s.built);
  const rows = [];
  for (const s of sessions) {
    const r = await ctx.api.getSessionReading(s.num).catch(() => null);
    if (!r?.parts?.length) continue;
    const marked = await ctx.api.getReadingProgress(s.num).catch(() => new Set());
    rows.push({ num: s.num, title: s.title, done: r.parts.filter(p => marked.has(p.id)).length, total: r.parts.length, expMin: r.parts.reduce((a, p) => a + p.minutes, 0) });
  }
  return rows;
}

// ---------- הדף האישי ----------
export default async function meView(ctx) {
  const uid = ctx.api.uid;
  const events = await ctx.api.getEvents({ user: uid }).catch(() => []);
  const sum = userSummary(events, uid);
  const cover = await selfCoverRows(ctx);
  return {
    active: 'me', title: 'ההתקדמות שלי',
    main: `<h1>ההתקדמות שלי</h1>${personHtml(sum, cover, { self: true })}`,
  };
}

// ---------- התדריך למרצה, בראש לשונית "למרצה" ----------
export async function lecturerBrief(ctx, s) {
  const { api } = ctx;
  const cohorts = await api.cohorts().catch(() => []);
  const cid = localStorage.getItem('stagea-cohort') || cohorts[0]?.id;
  if (!cid) return '';
  const people = (await api.cohortOverview(cid).catch(() => [])).filter(p => !p.disabled);
  const res = new Set(people.filter(p => p.activated_at).map(p => p.id));
  const [events, reading] = await Promise.all([api.getEvents({ num: s.num }).catch(() => []), api.getSessionReading(s.num).catch(() => null)]);
  const evR = events.filter(e => res.has(e.user_id));
  if (!res.size) return '';
  const f = funnel(evR, s.num, reading, res);
  const qst = questionStats(evR, {}, res);
  const qs = await api.getQuestions(qst.map(x => x.qid)).catch(() => ({}));
  const worst = qst.filter(x => x.n >= MIN_READERS && x.p < 0.7).slice(0, 5);
  const rs = reading ? readingStats(evR, reading, res) : null;
  const hard = rs?.hardBlocks.slice(0, 5) || [];
  return `<section class="card stack brief" aria-labelledby="brief-h">
    <div class="row between"><h2 id="brief-h">לפני המפגש: על מה כדאי להתעכב</h2><a class="small" href="#/admin/usage?v=session&n=${s.num}">לניתוח המלא</a></div>
    <p class="small" style="margin:0"><strong>${f.read80} מתוך ${f.residents}</strong> קראו לפחות 80% מפרק ההכנה, <strong>${f.questions}</strong> ענו על השאלות${f.started > f.read80 ? `, ו-${f.started - f.read80} התחילו ולא סיימו` : ''}.</p>
    ${worst.length ? `<h3>השאלות שהכי הרבה טעו בהן</h3><ol class="brief-list">${worst.map(x => {
      const q = qs[x.qid]; const top = x.dist.map((c, i) => [c, i]).filter(([, i]) => i !== x.key).sort((a, b) => b[0] - a[0])[0];
      return `<li><div class="small">${rich(trim(q?.stem || x.stem, 180))}</div><div class="xs muted">${Math.round(x.p * 100)}% ענו נכון מתוך ${x.n}${top?.[0] ? ` · הטעות הנפוצה: ${LETTERS[top[1]]}' ${q ? `(${esc(trim(q.options[top[1]], 60))})` : ''}` : ''}</div></li>`;
    }).join('')}</ol>` : `<p class="small muted" style="margin:0">עוד אין מספיק תשובות לשאלות המפגש (לפחות ${MIN_READERS} לשאלה).</p>`}
    ${hard.length ? `<h3>קטעים בקריאה שדרשו הכי הרבה זמן</h3><ol class="brief-list">${hard.map(b => `<li><div class="small">${esc(trim(b.text, 160))}</div><div class="xs muted">${bidi(b.partTitle)} · פי ${b.ratio.toFixed(1)} מהזמן הצפוי${b.back >= 0.5 ? ' · חזרו אליו שוב' : ''}</div></li>`).join('')}</ol>` : ''}
  </section>`;
}

// ---------- לשונית הצוות: ניתוח שימוש ----------
const VIEWS = [['overview', 'תמונה כללית'], ['session', 'לפי מפגש'], ['questions', 'איכות השאלות'], ['people', 'לפי מתמחה']];

export async function adminUsage(ctx, cid, r) {
  const { api } = ctx;
  const v = r.query.get('v') || 'overview';
  const people = (await api.cohortOverview(cid)).filter(p => !p.disabled);
  const res = new Set(people.filter(p => p.activated_at).map(p => p.id));
  const names = Object.fromEntries(people.map(p => [p.id, p.full_name]));
  const events = (await api.getEvents().catch(() => [])).filter(e => res.has(e.user_id));
  const sessions = (await api.getSessions()).filter(s => s.built);
  const sub = `<nav class="row subnav" aria-label="סוג הניתוח">${VIEWS.map(([k, l]) => `<a class="chip ${k === v ? '' : 'gray'}" href="#/admin/usage?v=${k}" ${k === v ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
  const note = `<p class="xs muted">הזמנים הם זמן פעיל בלבד: האתר גלוי על המסך ויש פעילות (גלילה, הקלדה, לחיצה). אחרי יותר מדקה וחצי בלי פעילות השעון נעצר, ובשאלות אחרי שתיים וחצי. ${api.demo ? 'במצב הדגמה מוצגים נתונים מדומים של עשרה מתמחים.' : ''}</p>`;
  if (!res.size) return { html: sub + '<div class="card empty">עוד אין מתמחים פעילים במחזור.</div>' };
  if (!events.length) return { html: sub + '<div class="card empty">עוד לא נאספו נתוני שימוש. הם יופיעו אחרי שהמתמחים יתחילו לעבוד באתר.</div>' };

  const readings = {};
  for (const s of sessions) readings[s.num] = await api.getSessionReading(s.num).catch(() => null);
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
  // מי צריך תשומת לב
  const last = {}; events.forEach(e => { if (!last[e.user_id] || e.at > last[e.user_id]) last[e.user_id] = e.at; });
  const flags = [];
  for (const u of res) {
    const sum = userSummary(events, u); const why = [];
    const days = last[u] ? Math.floor((Date.now() - new Date(last[u])) / 86400000) : null;
    if (days == null) why.push('לא נמדדה פעילות'); else if (days >= 10) why.push(`ללא פעילות ${days} ימים`);
    const lastF = funnels[funnels.length - 1];
    if (lastF && lastF.f.cov[u]?.total && lastF.f.cov[u].done / lastF.f.cov[u].total < 0.4) why.push(`נקראו ${lastF.f.cov[u].done} מתוך ${lastF.f.cov[u].total} חלקים במפגש ${lastF.s.num}`);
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
      ${flags.length ? `<ul class="flag-list">${flags.map(x => `<li><a href="#/admin/usage?v=people&u=${encodeURIComponent(x.u)}"><strong>${esc(names[x.u] || '')}</strong></a><span class="small muted">${x.why.map(esc).join(' · ')}</span></li>`).join('')}</ul>` : '<p class="small muted">אין כרגע מתמחים עם דפוס חריג.</p>'}
    </section>`,
  };
}

async function session({ ctx, r, events, res, sessions, readings }) {
  const withR = sessions.filter(s => readings[s.num]);
  const n = Number(r.query.get('n')) || withR[withR.length - 1]?.num;
  const s = withR.find(x => x.num === n);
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
      ${rs.hardBlocks.length ? `<ol class="brief-list">${rs.hardBlocks.map(b => `<li><div class="small">${esc(trim(b.text, 200))}</div>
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
