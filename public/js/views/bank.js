import { esc, rich, bidi, icon, toast } from '../ui.js';
import { topicName } from './common.js';

const DIFF = { easy: 'קלה', medium: 'בינונית', hard: 'קשה' };

export default async function bankView(ctx, r) {
  const [all, wrong, marked] = await Promise.all([ctx.api.listQuestions(), ctx.api.myWrongIds(), ctx.api.listBookmarks()]);
  const q0 = r.query;
  const f = { topic: q0.get('topic') || '', session: q0.get('session') || '', diff: '', only: '', text: '' };
  const topicsInBank = [...new Set(all.map(q => q.map_topic))].sort((a, b) => a - b);
  const sessionsInBank = [...new Set(all.map(q => q.session).filter(Boolean))].sort((a, b) => a - b);

  const filtered = () => all.filter(q =>
    (!f.topic || q.map_topic === Number(f.topic)) && (!f.session || q.session === Number(f.session)) &&
    (!f.diff || q.difficulty === f.diff) && (!f.only || (f.only === 'wrong' ? wrong.has(q.id) : marked.has(q.id))) &&
    (!f.text || q.stem.includes(f.text) || q.options.some(o => o.includes(f.text))));

  const sel = (name, label, opts, val) => `<div class="field"><label for="f-${name}">${label}</label><select id="f-${name}" class="input" data-f="${name}">
    <option value="">הכול</option>${opts.map(([v, l]) => `<option value="${v}" ${String(val) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;

  return {
    active: 'practice', title: 'כל השאלות',
    main: `<div class="section-head"><h1>כל השאלות</h1><span class="muted small" data-n></span></div>
      <section class="card stack">
        <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
          ${sel('topic', 'נושא', topicsInBank.map(t => [t, topicName(ctx.topics, t)]), f.topic)}
          ${sel('session', 'מפגש', sessionsInBank.map(s => [s, `מפגש ${s}`]), f.session)}
          ${sel('diff', 'רמה', Object.entries(DIFF), f.diff)}
          ${sel('only', 'רק', [['wrong', 'שאלות שטעיתי בהן'], ['marked', 'שאלות ששמרתי']], f.only)}
          <div class="field"><label for="f-text">חיפוש</label><input id="f-text" class="input" data-f="text" placeholder="מילה או מונח"></div>
        </div>
        <div class="row"><button class="btn" data-practice>לתרגל את השאלות האלה ${icon('play', 16)}</button><span class="xs muted">עד 60 שאלות בכל פעם. שאלות ממבחני הדמיה מופיעות כאן רק אחרי שעשית את המבחן.</span></div>
      </section>
      <div class="stack" data-list></div>`,
    mount(root) {
      const list = root.querySelector('[data-list]');
      const draw = () => {
        const rows = filtered();
        root.querySelector('[data-n]').textContent = `${rows.length} שאלות`;
        list.innerHTML = rows.slice(0, 200).map(q => `<div class="card tight stack" style="gap:6px">
          <div class="row xs muted" style="gap:6px">${q.session ? `<span class="chip gray">מפגש ${q.session}</span>` : `<span class="chip gray">מבחן הדמיה ${q.exam}</span>`}
            <span class="chip">${esc(topicName(ctx.topics, q.map_topic).split(' ').slice(0, 4).join(' '))}</span><span>${DIFF[q.difficulty] || ''}</span>
            ${wrong.has(q.id) ? '<span class="chip bad">טעיתי בה</span>' : ''}${marked.has(q.id) ? '<span class="chip hy">שמרתי</span>' : ''}</div>
          <div class="small">${rich(q.stem)}</div></div>`).join('') || '<div class="card empty">אין שאלות שמתאימות לבחירה.</div>';
      };
      root.querySelectorAll('[data-f]').forEach(el => el.addEventListener('input', () => { f[el.dataset.f] = el.value.trim(); draw(); }));
      root.querySelector('[data-practice]').onclick = async () => {
        const ids = filtered().slice(0, 60).map(q => q.id);
        if (!ids.length) return toast('אין שאלות בסינון הזה');
        const a = await ctx.api.startAttempt('bank', null, { ids }); ctx.go('quiz/' + a.id);
      };
      draw();
    },
  };
}
