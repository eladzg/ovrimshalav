// הצגת בלוקי תוכן מקובצי ה-JSON של המפגשים
import { esc, rich, bidi, icon, LETTERS } from '../ui.js';

// tag: מסמן כל בלוק ב-data-b כדי שמדידת הקריאה תדע באיזו פסקה נמצאים
// מובאה קצרה מהמקור, מילה במילה, עם הפניה מדויקת (ראו docs/CONTENT-RULES.md)
// הפתרון בשלבים ו"חשוב לזכור" של שאלה (כשיש). מופיע אחרי שעונים, ובמצגת השיעור
export function solutionHtml(sol, open = false) {
  if (!sol?.steps?.length && !sol?.remember) return '';
  return `${sol.steps?.length ? `<details class="fold sol"${open ? ' open' : ''}><summary><span class="small">הפתרון בשלבים</span></summary>
      <ol class="body small stack" style="gap:6px;margin:0">${sol.steps.map(x => `<li>${rich(x)}</li>`).join('')}</ol></details>` : ''}
    ${sol.remember ? `<div class="remember"><strong>חשוב לזכור</strong><div>${rich(sol.remember)}</div></div>` : ''}`;
}
export function srcQuote(q) {
  const t = (/^[a-z]/.test(q.quote) ? '…' : '') + q.quote + (/[.?!”"]$/.test(q.quote) ? '' : '…');
  return `<figure class="src-q"><blockquote lang="en" dir="ltr">${esc(t)}</blockquote>
    <figcaption>מהמקור: <bdi>${esc(q.book)}</bdi>, ${esc(q.ref)}</figcaption></figure>`;
}

export function renderBlocks(blocks = [], { tag = false } = {}) {
  return blocks.map((b, i) => { const h = renderBlock(b); return tag ? h.replace(/^<([a-z0-9]+)/i, `<$1 data-b="${i}"`) : h; }).join('');
}

export function renderBlock(b) {
  switch (b.type) {
    case 'p': return `<p>${rich(b.text)}</p>`;
    case 'h': return `<h3>${bidi(b.text)}</h3>`;
    case 'hy': return `<div class="hy"><span class="chip hy">חשוב לבחינה</span><div>${rich(b.text)}${b.src ? srcQuote(b.src) : ''}</div></div>`;
    case 'note': return `<div class="alert">${rich(b.text)}</div>`;
    case 'verify': return `<div class="row" style="align-items:flex-start;flex-wrap:nowrap"><span class="chip verify">לאימות</span><span class="small">${rich(b.text)}</span></div>`;
    case 'source': return `<div class="src">${bidi(b.text)}</div>`;
    case 'list': {
      const tag = b.ordered ? 'ol' : 'ul';
      return `${b.title ? `<h3>${bidi(b.title)}</h3>` : ''}<${tag}>${b.items.map(i => `<li>${rich(i)}</li>`).join('')}</${tag}>`;
    }
    case 'table': return table(b);
    case 'compare': return `<div class="compare">${[b.a, b.b].map(x => `<div><h4>${bidi(x.title)}</h4><div class="small">${rich(x.text)}</div></div>`).join('')}</div>`;
    case 'flow': return flow(b);
    case 'timeline': return `${b.title ? `<h3>${bidi(b.title)}</h3>` : ''}<div class="timeline">${b.items.map(i => `<div class="t"><div class="age">${bidi(i.age)}</div><div class="txt">${rich(i.text)}</div></div>`).join('')}</div>`;
    case 'cards': return `${b.title ? `<h3>${bidi(b.title)}</h3>` : ''}<div class="flip-grid">${b.items.map(i =>
      `<button class="flip" aria-pressed="false" data-flip><span class="in"><span class="face front"><span>${rich(i.front)}</span><span class="xs muted">לחיצה מציגה את התשובה</span></span><span class="face back">${rich(i.back)}</span></span></button>`).join('')}</div>`;
    case 'check': return check(b);
    case 'law': return `<div class="card flat stack" style="padding:14px 16px">
        <div class="row between"><strong>${bidi(b.law)}${b.section ? `, סעיף ${esc(b.section)}` : ''}</strong>${b.checked ? `<span class="chip ok">נבדק ${esc(b.checked)}</span>` : '<span class="chip verify">לא אומת מול הנוסח</span>'}</div>
        <div class="small">${rich(b.text)}</div>${b.url ? `<a class="small" href="${esc(b.url)}" target="_blank" rel="noopener">לנוסח החוק</a>` : ''}</div>`;
    default: return '';
  }
}

function table(b) {
  return `<div class="table-wrap"><table class="ctable">${b.caption ? `<caption>${bidi(b.caption)}</caption>` : ''}
    <thead><tr>${b.head.map(h => `<th scope="col">${bidi(h)}</th>`).join('')}</tr></thead>
    <tbody>${b.rows.map(r => `<tr>${r.map((c, i) => i === 0 ? `<th scope="row" style="background:none;color:var(--navy);font-weight:600">${rich(c)}</th>` : `<td>${rich(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function flow(b) {
  const arrow = `<div class="arrow" aria-hidden="true"><svg width="14" height="22" viewBox="0 0 14 22"><path d="M7 0v18M2 14l5 6 5-6" stroke="currentColor" stroke-width="1.6" fill="none"/></svg></div>`;
  const steps = (list) => list.map((s, i) => {
    const out = [];
    if (i) out.push(arrow);
    if (typeof s === 'string') out.push(`<div class="node">${rich(s)}</div>`);
    else if (s.branches) out.push(`<div class="branches" style="--n:${s.branches.length}">${s.branches.map(br =>
      `<div class="branch"><div class="cond">${bidi(br.cond)}</div>${steps(br.steps)}</div>`).join('')}</div>`);
    else out.push(`<div class="node ${s.kind || ''}">${rich(s.text)}</div>`);
    return out.join('');
  }).join('');
  return `<figure class="stack" style="margin:0">${b.title ? `<figcaption><h3>${bidi(b.title)}</h3></figcaption>` : ''}<div class="flow" role="group" aria-label="${esc(b.title || 'תרשים זרימה')}">${steps(b.steps)}</div></figure>`;
}

function check(b) {
  return `<div class="check" data-check data-correct="${b.correct}">
    <div class="row between"><span class="xs muted">שאלה קצרה לבדיקה עצמית</span></div>
    <div class="q">${rich(b.q)}</div>
    <div class="options">${b.options.map((o, i) => `<button class="opt" data-i="${i}"><span class="letter">${LETTERS[i]}</span><span>${rich(o)}</span></button>`).join('')}</div>
    <div class="feedback hidden" data-explain="${esc(b.explain)}"></div>
  </div>`;
}

// אירועים: היפוך כרטיסים ושאלות שליפה בתוך הטקסט (שאלות לימוד בלבד, לא חלק מהמאגר)
export function wireBlocks(root) {
  // המאזין מוצמד פעם אחת בלבד לכל אלמנט (‎#app נשאר בין עמודים, ובלי זה כרטיס היה מתהפך פעמיים)
  if (root.dataset.blocksWired) return;
  root.dataset.blocksWired = '1';
  root.addEventListener('click', e => {
    const f = e.target.closest('[data-flip]');
    if (f) { f.setAttribute('aria-pressed', f.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); return; }
    const opt = e.target.closest('[data-check] .opt');
    if (opt) {
      const box = opt.closest('[data-check]');
      if (box.dataset.done) return;
      box.dataset.done = '1';
      const correct = Number(box.dataset.correct), i = Number(opt.dataset.i);
      box.querySelectorAll('.opt').forEach((o, k) => { o.disabled = true; if (k === correct) o.classList.add('correct'); else if (k === i) o.classList.add('wrong'); });
      const fb = box.querySelector('.feedback');
      fb.innerHTML = `<div class="verdict ${i === correct ? 'ok' : 'bad'}">${i === correct ? 'נכון.' : `לא בדיוק. התשובה הנכונה היא ${LETTERS[correct]}.`}</div><div class="why">${rich(fb.dataset.explain)}</div>`;
      fb.classList.remove('hidden');
    }
  });
}

export { icon };
