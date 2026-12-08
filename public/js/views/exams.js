import { esc, bidi, icon, toast, pct, heatmap } from '../ui.js';
import { fmtShort, topicName } from './common.js';

export default async function examsView(ctx) {
  const [exams, summary] = await Promise.all([ctx.api.getExams(), ctx.api.summary()]);
  const mine = summary.exams;
  const xt = ctx.profile?.exam_time_pct || 100;
  const dur = m => m >= 60 ? (m % 60 ? `${Math.floor(m / 60)} שעות ו-${Math.round(m % 60)} דקות` : `${m / 60} שעות`) : `${Math.round(m)} דקות`;

  // ניתוח מצטבר: הציונים של הניסיון הראשון בכל נוסח, לפי נושאי המפה
  const firsts = mine.filter(x => x.is_first && x.submitted_at);
  const reviews = await Promise.all(firsts.map(x => ctx.api.review(x.attempt_id).catch(() => null)));
  const agg = {};
  reviews.filter(Boolean).forEach(rv => rv.topics.forEach(t => { agg[t.map_topic] ??= { map_topic: t.map_topic, answered: 0, correct: 0 }; agg[t.map_topic].answered += t.total; agg[t.map_topic].correct += t.correct; }));
  const aggList = Object.values(agg);
  const weak = aggList.map(t => ({ ...t, rate: pct(t.correct, t.answered) })).filter(t => t.answered >= 3).sort((a, b) => a.rate - b.rate).slice(0, 6);

  const rows = exams.map(e => {
    const mineE = mine.filter(x => x.num === e.num);
    const first = mineE.find(x => x.is_first && x.submitted_at);
    const last = mineE.filter(x => x.submitted_at).at(-1);
    const prog = mineE.find(x => x.in_progress);
    const status = first ? 'הושלם' : prog ? 'באמצע' : '';
    const score = first ? `<span class="chip ${first.score / first.total >= .65 ? 'ok' : 'bad'} num">${pct(first.score, first.total)}%</span>` : '';
    const retake = last && last !== first ? `<span class="xs muted num">בפעם האחרונה: ${pct(last.score, last.total)}%</span>` : '';
    let act = '';
    if (!e.accessible) act = `<span class="chip gray">${icon('lock', 14)} ${e.opens_on ? 'ייפתח ב-' + fmtShort(e.opens_on) : 'עוד לא נפתח'}</span>`;
    else if (prog) act = `<button class="btn sm" data-start="${e.num}">להמשך</button>`;
    else if (first) act = `<a class="btn sm secondary" href="#/result/${first.attempt_id}">לתשובות</a> <button class="btn sm ghost" data-start="${e.num}">לעשות שוב</button>`;
    else act = `<button class="btn sm" data-start="${e.num}">להתחלה</button>`;
    return `<tr><td><strong>${esc(e.title.replace('נוסח', 'מבחן הדמיה'))}</strong><div class="xs muted">${e.demo ? '' : '150 שאלות · '}${dur(e.duration_min * xt / 100)}${xt > 100 ? ' (כולל תוספת הזמן שלכם)' : ''}</div></td>
      <td>${status}</td><td>${score} ${retake}</td><td class="row" style="gap:6px">${act}</td></tr>`;
  }).join('');

  // גרף מגמה של הניסיונות הראשונים, עם קו סף 65%
  const pts = firsts.filter(x => x.num > 0).sort((a, b) => a.num - b.num).map(x => ({ n: x.num, v: pct(x.score, x.total) }));
  const W = 560, H = 200, P = 30;
  const xOf = n => P + ((n - 1) / 9) * (W - 2 * P), yOf = v => H - P - (v / 100) * (H - 2 * P);
  const trend = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="מגמת הציונים בניסיון הראשון לפי נוסח">
    ${[0, 25, 50, 75, 100].map(v => `<line x1="${P}" x2="${W - P}" y1="${yOf(v)}" y2="${yOf(v)}" stroke="var(--line)"/><text x="${W - P + 6}" y="${yOf(v) + 4}" font-size="10" fill="var(--ink-4)">${v}</text>`).join('')}
    <line x1="${P}" x2="${W - P}" y1="${yOf(65)}" y2="${yOf(65)}" stroke="var(--orange)" stroke-dasharray="5 4" stroke-width="1.5"/>
    <text x="${P}" y="${yOf(65) - 6}" font-size="10" fill="var(--ink-3)">סף מעבר 65%</text>
    ${Array.from({ length: 10 }, (_, i) => `<text x="${xOf(i + 1)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="var(--ink-4)">${i + 1}</text>`).join('')}
    ${pts.length > 1 ? `<polyline fill="none" stroke="var(--blue)" stroke-width="2.5" points="${pts.map(p => `${xOf(p.n)},${yOf(p.v)}`).join(' ')}"/>` : ''}
    ${pts.map(p => `<circle cx="${xOf(p.n)}" cy="${yOf(p.v)}" r="5" fill="var(--surface)" stroke="var(--blue)" stroke-width="2.5"><title>נוסח ${p.n}: ${p.v}%</title></circle>`).join('')}
  </svg>`;

  return {
    active: 'exams', title: 'מבחני הדמיה',
    main: `<h1>מבחני הדמיה</h1>
      <p>מבחן מלא כמו בבחינה האמיתית: 150 שאלות, 3 שעות, והסברים רק בסוף. כדי לעבור צריך 98 תשובות נכונות (65%). אפשר לעצור באמצע ולהמשיך אחר כך.</p>
      <div class="card tight table-wrap"><table class="data"><thead><tr><th>מבחן</th><th>מצב</th><th>ציון</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="small muted">אפשר לעשות מבחן שוב, אבל הציון של הפעם הראשונה נשמר בנפרד. הוא זה שמראה איפה באמת עומדים.</p>
      <section class="card stack"><h2>הציונים שלך לאורך המבחנים</h2>${pts.length ? trend : '<p class="muted small">יופיע אחרי המבחן הראשון.</p>'}</section>
      <section class="card stack"><h2>באילו נושאים כדאי להתחזק?</h2>
        ${aggList.length ? heatmap(ctx.topics, aggList, { onPick: n => ctx.go('bank?topic=' + n) }) : '<p class="muted small">יופיע אחרי המבחן הראשון.</p>'}
        ${weak.length ? `<h3>נושאים שחזרו כחלשים בכמה מבחנים</h3><div class="list-box">${weak.map(w => `<div class="li"><span class="small">${w.map_topic} · ${bidi(topicName(ctx.topics, w.map_topic))}</span><span class="chip bad num">${w.rate}%</span></div>`).join('')}</div>` : ''}
        <a class="btn secondary" href="#/practice" style="align-self:flex-start">${icon('review', 18)} לחזרה על טעויות</a>
      </section>`,
    mount(root) {
      root.querySelectorAll('[data-start]').forEach(b => b.onclick = async () => {
        b.disabled = true;
        try { const a = await ctx.api.startAttempt('exam', Number(b.dataset.start)); ctx.go('quiz/' + a.id); }
        catch (e) { toast(e.code === 'exam_locked' ? 'המבחן עוד לא נפתח' : e.message); b.disabled = false; }
      });
    },
  };
}
