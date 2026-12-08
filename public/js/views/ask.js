// "שאלו את החומר": שאלה חופשית שנענית רק מתוך פרקי הקריאה, עם הפניה לפסקה המדויקת.
// אותו רכיב בשני מקומות: חלונית צד בעמוד מפגש (רק החומר של המפגש) ועמוד מלא (כל החומר הפתוח).
import { esc, bidi, icon, toast, icdAttr } from '../ui.js';

const ERR = {
  daily_limit: d => `הגעתם למכסה היומית (${d?.limit ?? ''} שאלות). אפשר לשאול שוב מחר.`,
  exam_in_progress: () => 'יש מבחן הדמיה פתוח. השאלות לחומר חוזרות אחרי ההגשה.',
  session_locked: () => 'החומר של המפגש הזה עוד לא נפתח.',
  not_configured: () => 'הכלי עוד לא הופעל בשרת.',
  model_error: () => 'לא התקבלה תשובה. כדאי לנסות שוב בעוד רגע.',
  busy: () => 'השירות עמוס כרגע. כדאי לנסות שוב בעוד דקה.',
  empty_question: () => 'כדאי לכתוב שאלה של כמה מילים לפחות.',
  demo_limit: () => 'במצב התנסות אפשר לשאול שאלה אחת. מתמחים בתוכנית יכולים לשאול עוד הרבה שאלות בכל יום.',
};
const EXAMPLES = {
  session: ['מה ההבדל בין שני המושגים המרכזיים בפרק?', 'אילו נקודות בפרק מסומנות כחשובות לבחינה?'],
  all: ['באילו מפגשים מופיע הנושא של הסכמה מדעת?', 'מה צריך לבדוק בהערכה ראשונה של מתבגר?'],
};

// טקסט התשובה: הדגשה, רשימות, ומספרי מקור שהופכים לקישורים לפסקה
function answerHtml(text, sources) {
  const lines = esc(text).split('\n');
  let html = '', list = false;
  for (const raw of lines) {
    const l = raw.trim();
    if (/^- /.test(l)) { if (!list) { html += '<ul>'; list = true; } html += `<li>${l.slice(2)}</li>`; continue; }
    if (list) { html += '</ul>'; list = false; }
    if (l) html += `<p>${l}</p>`;
  }
  if (list) html += '</ul>';
  return html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[(\d+)\]/g, (m, n) => sources[n - 1] ? `<a class="cite num" href="${link(sources[n - 1])}" title="${esc(sources[n - 1].partTitle)}">${n}</a>` : '');
}
const link = s => `#/session/${s.num}/prep/${encodeURIComponent(s.part)}?b=${s.b}`;

function sourcesHtml(sources, multi) {
  if (!sources.length) return '';
  return `<ol class="ask-src">${sources.map(s => `<li><a href="${link(s)}">${multi ? `<span class="muted">מפגש ${s.num} · </span>` : ''}${bidi(s.partTitle)}</a></li>`).join('')}</ol>`;
}

export function askPanel(ctx, { num = null, title = '' } = {}) {
  const scope = num == null ? 'all' : 'session';
  const html = `<div class="ask" data-ask>
      <p class="small ask-lead">${num == null
        ? 'שאלה חופשית על כל החומר הפתוח באתר. התשובה מבוססת רק על פרקי הקריאה, עם קישור לפסקה שממנה היא נלקחה.'
        : `שאלה חופשית על החומר של המפגש${title ? ` <strong>${bidi(title)}</strong>` : ''}. התשובה מבוססת רק על פרק הקריאה, עם קישור לפסקה.`}</p>
      <div class="ask-log" data-log aria-live="polite"></div>
      <div class="ask-examples" data-examples>${EXAMPLES[scope].map(q => `<button type="button" class="chip-btn" data-ex>${esc(q)}</button>`).join('')}</div>
      <form class="ask-form" data-form>
        <label class="sr-only" for="ask-q-${scope}">השאלה</label>
        <textarea id="ask-q-${scope}" rows="2" maxlength="600" placeholder="מה רוצים לברר?" data-q></textarea>
        <button class="btn" data-send>לשאול ${icon('play', 16)}</button>
      </form>
      ${ctx.profile?.is_demo ? '<p class="small ask-demo">במצב התנסות אפשר לשאול שאלה אחת.</p>' : ''}
      <p class="xs muted ask-foot" data-foot>לצורכי לימוד בלבד, לא לקבלת החלטות טיפוליות. השאלות נשלחות לשירות AI חיצוני, ולכן לא כותבים בהן פרטים מזהים של מטופלים. התשובות יכולות לטעות; הקישורים לחומר הם המקור הקובע.${ctx.api.demo ? ' במצב הדגמה מוצגות רק הפסקאות שהתאימו לחיפוש.' : ''}</p>
    </div>`;

  function mount(root) {
    const box = root.querySelector('[data-ask]');
    const log = box.querySelector('[data-log]'), form = box.querySelector('[data-form]'), q = box.querySelector('[data-q]');
    const history = [];
    const send = async () => {
      const text = q.value.trim();
      if (text.length < 3) { q.focus(); return; }
      box.querySelector('[data-examples]').hidden = true;
      log.insertAdjacentHTML('beforeend', `<div class="ask-q">${bidi(text)}</div>`);
      const wait = document.createElement('div');
      wait.className = 'ask-a pending'; wait.innerHTML = '<span class="dots" aria-label="מחפש בחומר"><i></i><i></i><i></i></span>';
      log.append(wait); wait.scrollIntoView({ block: 'nearest' });
      q.value = ''; form.querySelector('[data-send]').disabled = true;
      try {
        const r = await ctx.api.ask({ question: text, num, history: history.slice(-4) });
        wait.classList.remove('pending');
        wait.innerHTML = answerHtml(r.answer, r.sources) + sourcesHtml(r.sources, num == null) + icdAttr(r.answer);
        history.push({ role: 'user', content: text }, { role: 'assistant', content: r.answer });
        if (r.remaining != null && r.remaining <= 5) box.querySelector('[data-foot]').insertAdjacentHTML('afterbegin', `<span>נשארו להיום ${r.remaining} שאלות. </span>`);
      } catch (e) {
        wait.remove();
        log.insertAdjacentHTML('beforeend', `<div class="alert bad small">${esc((ERR[e.code] || (() => 'לא הצלחתי לשלוח. כדאי לבדוק את החיבור ולנסות שוב.'))(e.detail))}</div>`);
        if (!ERR[e.code]) q.value = text;
      } finally { form.querySelector('[data-send]').disabled = false; q.focus(); }
    };
    form.onsubmit = e => { e.preventDefault(); send(); };
    q.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } };
    box.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => { q.value = b.textContent; send(); });
  }
  return { html, mount };
}

// כפתור צף בעמוד מפגש שפותח את החלונית
export function askDrawer(ctx, s) {
  const p = askPanel(ctx, { num: s.num, title: s.title });
  const html = `<button type="button" class="ask-fab" data-ask-open aria-expanded="false" aria-controls="ask-drawer">${icon('ask', 20)}<span>שאלה על החומר</span></button>
    <div class="drawer-back" data-ask-back hidden></div>
    <aside class="drawer" id="ask-drawer" role="dialog" aria-label="שאלה על החומר" hidden>
      <div class="row between drawer-head"><h2>שאלה על החומר</h2><button type="button" class="icon-btn" data-ask-close aria-label="סגירה">${icon('x', 20)}</button></div>
      ${p.html}
    </aside>`;
  function mount(root) {
    p.mount(root);
    const d = root.querySelector('#ask-drawer'), back = root.querySelector('[data-ask-back]'), btn = root.querySelector('[data-ask-open]');
    const set = on => { d.hidden = back.hidden = !on; btn.setAttribute('aria-expanded', on); if (on) d.querySelector('[data-q]').focus(); else btn.focus(); };
    btn.onclick = () => set(true);
    back.onclick = root.querySelector('[data-ask-close]').onclick = () => set(false);
    d.onkeydown = e => { if (e.key === 'Escape') set(false); };
    d.addEventListener('click', e => { if (e.target.closest('a[href^="#/"]') && window.matchMedia('(max-width: 1023px)').matches) set(false); });
  }
  return { html, mount };
}

export default async function askView(ctx) {
  const p = askPanel(ctx);
  return {
    active: 'ask', title: 'שאלו את החומר',
    main: `<div class="stack lg ask-page"><header><h1>שאלו את החומר</h1></header><section class="card">${p.html}</section></div>`,
    mount: p.mount,
  };
}
