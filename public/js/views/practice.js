// מסך "תרגול": שלוש אפשרויות פשוטות במקום שלושה פריטי תפריט
import { bidi, esc, icon, toast } from '../ui.js';
import { topicName, dailyPlan, dailyDoneToday } from './common.js';

export default async function practiceView(ctx, r) {
  // קישור ממייל: תרגול של שאלות מסוימות (?ids=) או של נושא אחד (?topic=)
  const ids = (r?.query?.get('ids') || '').split(',').filter(x => /^[\w-]{1,40}$/.test(x)).slice(0, 20);
  const topic = Number(r?.query?.get('topic')) || null;
  if (ids.length || topic) {
    try {
      const a = ids.length ? await ctx.api.startAttempt('bank', null, { ids }) : await ctx.api.startAttempt('mixed', null, { count: 10, topics: [topic] });
      if (a?.question_ids?.length) { ctx.go('quiz/' + a.id); return null; }
      toast('השאלות האלה עוד לא פתוחות לתרגול');
    } catch (e) { toast('לא הצלחנו להתחיל: ' + (e.code || e.message)); }
  }
  const summary = await ctx.api.summary();
  const sessions = ctx.sessions = await ctx.api.getSessions();
  const open = sessions.filter(s => s.accessible && s.map_topics.length);
  const topicNums = [...new Set(open.flatMap(s => s.map_topics))].sort((a, b) => a - b);
  const due = summary.review_due;
  const plan = dailyPlan({ sessions, topics: ctx.topics, summary, stats: await ctx.api.topicStats() });
  const doneToday = dailyDoneToday();

  return {
    active: 'practice', title: 'תרגול',
    main: `<h1>תרגול</h1>
      <section class="card stack" style="border:2px solid var(--ice-2)">
        <div class="row between"><h2>חזרה יומית</h2>${plan ? `<span class="chip num" style="font-size:.95rem;padding:6px 12px">${plan.minutes} דקות · ${plan.count} שאלות</span>` : ''}</div>
        ${plan ? `<p>קודם ${due ? `<strong>${due} שאלות שטעית בהן</strong> ושהגיע הזמן לחזור עליהן` : 'שאלות שטעית בהן, אם הגיע זמנן'}, ואחר כך שאלות מהנושאים של השבוע ומהנושאים שבהם יש לך פחות מ-65%. ${esc(plan.reason)}, ולכן היום ${plan.minutes} דקות.</p>
        <p class="small muted">כל שאלה שטעית בה חוזרת אחרי יום, אחרי 3 ימים, אחרי שבוע ואחרי שבועיים. האורך היומי משתנה בין 15 ל-30 דקות לפי משקל הנושא בבחינה.</p>
        ${doneToday ? '<p class="small"><span class="chip ok">סיימת את החזרה של היום</span> אפשר לעשות עוד סבב אם יש זמן.</p>' : ''}
        <div class="row"><button class="btn" data-daily>${doneToday ? 'עוד סבב' : 'להתחיל'} ${icon('play', 16)}</button>
        ${due ? `<button class="btn ghost" data-review>רק השאלות שטעיתי בהן (${due})</button>` : ''}</div>` : '<p class="muted small">החזרה היומית תתחיל אחרי המפגש הראשון.</p>'}
      </section>

      <section class="card stack">
        <h2>תרגול חופשי</h2>
        <p>שאלות מכל המפגשים שכבר נפתחו, בסדר אקראי, כמו בבחינה.</p>
        <form class="stack" data-form>
          <div class="row" role="radiogroup" aria-label="כמה שאלות">${[10, 20, 40].map(c => `<label class="chip ${c === 20 ? '' : 'gray'}" style="cursor:pointer;padding:10px 16px;font-size:.95rem"><input type="radio" name="count" value="${c}" ${c === 20 ? 'checked' : ''}> ${c} שאלות</label>`).join('')}</div>
          ${topicNums.length > 1 ? `<details class="fold"><summary><span class="small">רק נושאים מסוימים (לא חובה)</span></summary><div class="body">
            <div class="row" style="gap:6px">${topicNums.map(t => `<label class="chip gray" style="cursor:pointer;padding:6px 10px"><input type="checkbox" name="t" value="${t}"> ${bidi(topicName(ctx.topics, t).slice(0, 40))}</label>`).join('')}</div></div></details>` : ''}
          <button class="btn" style="align-self:flex-start" ${topicNums.length ? '' : 'disabled'}>להתחיל ${icon('play', 16)}</button>
          ${topicNums.length ? '' : '<p class="muted small">התרגול ייפתח אחרי המפגש הראשון.</p>'}
        </form>
      </section>

      <section class="card stack">
        <h2>חיפוש שאלות</h2>
        <p>כל השאלות לפי מפגש, לפי נושא, שאלות שטעית בהן או ששמרת.</p>
        <a class="btn secondary" href="#/bank" style="align-self:flex-start">${icon('search', 16)} לכל השאלות</a>
      </section>`,
    mount(root) {
      root.querySelector('[data-daily]')?.addEventListener('click', async e => {
        e.target.disabled = true;
        try { const a = await ctx.api.startAttempt('daily', null, { count: plan.count, topics: plan.topics }); ctx.go('quiz/' + a.id); }
        catch (err) { toast('לא הצלחתי להתחיל: ' + err.message); e.target.disabled = false; }
      });
      root.querySelector('[data-review]')?.addEventListener('click', async () => {
        const a = await ctx.api.startAttempt('mistakes', null, { count: 60 }); ctx.go('quiz/' + a.id);
      });
      root.querySelectorAll('input[name=count]').forEach(r => r.onchange = () => root.querySelectorAll('input[name=count]').forEach(x => x.parentElement.classList.toggle('gray', !x.checked)));
      root.querySelector('[data-form]').addEventListener('submit', async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const topics = fd.getAll('t').map(Number);
        try {
          const a = await ctx.api.startAttempt('mixed', null, { count: Number(fd.get('count')), topics: topics.length ? topics : null });
          ctx.go('quiz/' + a.id);
        } catch (err) { toast(err.message); }
      });
    },
  };
}
