import { esc, rich, bidi, icon, pct, LETTERS, icdAttr } from '../ui.js';
import { srcQuote, solutionHtml } from './blocks.js';
import { topicName, markDailyDone } from './common.js';

export default async function resultView(ctx, r) {
  const id = r.params[0];
  let rev = await ctx.api.review(id);
  if (!rev.attempt.submitted_at) rev = await ctx.api.submit(id);
  const a = rev.attempt;
  if (a.kind === 'daily') markDailyDone();
  const exam = a.mode === 'exam';
  const qs = await ctx.api.getQuestions(a.question_ids);
  const byId = Object.fromEntries(rev.items.map(i => [i.question_id, i]));
  const score = pct(a.score, a.total);
  const passed = rev.passed;
  const wrong = a.question_ids.filter(q => !byId[q]?.is_correct);

  const topics = (rev.topics || []).map(t => ({ ...t, rate: pct(t.correct, t.total) })).sort((x, y) => x.rate - y.rate);
  const topicRows = topics.map(t => `<tr><td class="num">${t.map_topic}</td><td>${bidi(topicName(ctx.topics, t.map_topic))}</td>
    <td class="num">${t.correct}/${t.total}</td><td style="min-width:120px"><div class="progress"><span style="width:${t.rate}%;background:${t.rate < 65 ? 'var(--orange)' : 'var(--blue)'}"></span></div></td></tr>`).join('');

  const items = a.question_ids.map((qid, i) => {
    const q = qs[qid]; const it = byId[qid] || {};
    if (!q) return '';
    const ok = it.is_correct;
    const dr = it.distractor_rationale || {};
    return `<details class="fold" data-row="${ok ? 'ok' : 'bad'}">
      <summary><span class="row" style="flex-wrap:nowrap;gap:10px;font-family:var(--sans);font-size:.95rem;font-weight:500">
        <span class="chip ${ok ? 'ok' : 'bad'} num" style="flex:none">${i + 1}</span><span>${rich(q.stem.split('\n')[0].slice(0, 140))}${q.stem.length > 140 ? '…' : ''}</span></span></summary>
      <div class="body">
        <div class="stem" style="font-size:1rem">${rich(q.stem)}</div>
        <div class="options">${q.options.map((o, k) => `<div class="opt ${k === it.correct_index ? 'correct' : k === it.choice ? 'wrong' : ''}" style="cursor:default"><span class="letter">${LETTERS[k]}</span><span>${rich(o)}</span></div>`).join('')}</div>
        <p class="small">${it.choice == null ? '<strong>לא נענתה.</strong> ' : ''}${rich(it.explanation || '')}</p>${it.quote ? srcQuote(it.quote) : ''}${icdAttr(it.explanation)}
        ${solutionHtml(it.solution)}
        <div class="small muted stack" style="gap:2px">${Object.keys(dr).filter(k => Number(k) !== it.correct_index).map(k => `<div><strong>${LETTERS[k]}'</strong> – ${rich(dr[k])}</div>`).join('')}</div>
        <div class="row between xs"><span class="src">${bidi(it.source?.book || '')}${it.source?.chapter ? ', ' + bidi(it.source.chapter) : ''}</span><span class="muted">נושא ${it.map_topic}</span></div>
      </div></details>`;
  }).join('');

  const main = `
    <section class="banner" style="min-height:150px">
      <div class="meta">${exam ? `מבחן הדמיה ${a.ref}${a.is_first ? '' : ' · ניסיון חוזר. הציון הראשון נשמר בנפרד'}` : 'סיכום'}</div>
      <h1 class="num">${a.score} מתוך ${a.total} · ${score ?? 0}%</h1>
      ${exam ? `<div class="meta" style="font-size:1rem">${passed ? 'עברת. ' : 'עוד לא. '}כדי לעבור צריך ${Math.ceil(a.total * 0.65)} תשובות נכונות (65%)</div>` : ''}
    </section>
    <div class="row">
      ${wrong.length ? `<button class="btn" data-retry>${icon('review', 18)} לתרגל שוב את ${wrong.length} השאלות שטעיתי בהן</button>` : ''}
      <a class="btn ghost" href="#/${exam ? 'exams' : ''}">${exam ? 'למבחני ההדמיה' : 'לבית'}</a>
    </div>
    ${topics.length ? `<section class="card stack"><h2>לפי נושאים</h2><p class="small muted">מהנושא החלש לחזק. פס כתום: פחות מ-65% תשובות נכונות.</p>
      <div class="table-wrap"><table class="data"><thead><tr><th>#</th><th>נושא</th><th>נכונות</th><th></th></tr></thead><tbody>${topicRows}</tbody></table></div></section>` : ''}
    <section class="stack">
      <div class="section-head"><h2>התשובות שלך</h2>
        <div class="tabs" role="tablist"><button role="tab" aria-selected="true" data-filter="all">הכול</button><button role="tab" aria-selected="false" data-filter="bad">רק שאלות שטעיתי בהן</button></div></div>
      <div class="stack" data-items>${items}</div>
    </section>`;

  return {
    active: exam ? 'exams' : 'practice/mixed', title: 'תוצאות', main,
    mount(root) {
      root.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => {
        root.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-selected', x === b));
        root.querySelectorAll('[data-row]').forEach(d => d.classList.toggle('hidden', b.dataset.filter === 'bad' && d.dataset.row === 'ok'));
      });
      root.querySelector('[data-retry]')?.addEventListener('click', async () => {
        const at = await ctx.api.startAttempt('bank', null, { ids: wrong });
        ctx.go('quiz/' + at.id);
      });
    },
  };
}
