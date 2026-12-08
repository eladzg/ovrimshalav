import { esc, bidi, rich, icdAttr } from '../ui.js';

export default async function glossaryView(ctx, r) {
  const items = await ctx.api.getGlossary();
  const q0 = r.query.get('q') || '';
  return {
    active: 'glossary', title: 'מילון מונחים',
    main: `<div class="section-head"><h1>מילון מונחים</h1><span class="muted small" data-n></span></div>
      <div class="search" style="max-width:520px"><label class="sr-only" for="gq">חיפוש מונח</label>
         <input id="gq" placeholder="חיפוש מונח בעברית או באנגלית" value="${esc(q0)}" autocomplete="off"></div>
      <div class="stack" data-list></div>`,
    mount(root) {
      const input = root.querySelector('#gq'), list = root.querySelector('[data-list]');
      const draw = () => {
        const q = input.value.trim().toLowerCase();
        const rows = items.filter(i => !q || i.term_he.includes(q) || i.term_en.toLowerCase().includes(q) || i.definition.toLowerCase().includes(q));
        root.querySelector('[data-n]').textContent = `${rows.length} מונחים`;
        list.innerHTML = rows.map(i => `<div class="card tight stack" style="gap:4px">
          <div class="row between"><strong>${bidi(i.term_he)}</strong><span class="ltr muted small" dir="ltr">${esc(i.term_en)}</span></div>
          <div class="small">${rich(i.definition)}</div>${icdAttr(i.definition)}
          ${i.session ? `<a class="xs" href="#/session/${i.session}">נלמד במפגש ${i.session}</a>` : ''}</div>`).join('')
          || `<div class="card empty">לא נמצא מונח. ${q ? `<a href="#/bank">חיפוש במאגר השאלות</a>` : ''}</div>`;
      };
      input.addEventListener('input', draw); draw();
    },
  };
}
