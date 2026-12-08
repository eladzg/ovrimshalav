// כפתור "נגישות" קבוע בכל עמוד, ותפריט התאמות תצוגה. הבחירות נשמרות בדפדפן (stagea-prefs).
import { icon, modal } from './ui.js';
import { setPref, getPref } from './app.js';

const TOGGLES = [
  ['contrast', 'high', 'ניגודיות גבוהה', 'טקסט כהה יותר וקווים בולטים'],
  ['links', 'underline', 'הדגשת קישורים', 'קו תחתון לכל קישור'],
  ['motion', 'reduce', 'עצירת אנימציות', 'בלי תנועה ומעברים'],
  ['spacing', 'wide', 'ריווח טקסט', 'יותר רווח בין שורות, מילים ואותיות'],
];
const SIZES = [['s', 'קטן'], ['m', 'רגיל'], ['l', 'גדול'], ['xl', 'גדול מאוד']];

function panelHtml() {
  const text = getPref('text') || 'm', dark = getPref('theme') === 'dark';
  const btn = (attrs, on, label, hint = '') => `<button type="button" class="a11y-opt" ${attrs} aria-pressed="${on}"><span class="a11y-l">${label}</span>${hint ? `<span class="a11y-h">${hint}</span>` : ''}</button>`;
  return `<div class="a11y-panel stack">
    <div class="row between"><h2 id="a11y-panel-h" style="margin:0">התאמות תצוגה</h2>
      <button type="button" class="icon-btn" data-close aria-label="סגירה">${icon('x', 18)}</button></div>
    <fieldset class="a11y-group"><legend>גודל טקסט</legend>
      <div class="a11y-sizes">${SIZES.map(([v, l]) => btn(`data-size="${v}"`, text === v, l)).join('')}</div></fieldset>
    <div class="a11y-grid">
      ${TOGGLES.map(([k, v, l, h]) => btn(`data-tog="${k}" data-val="${v}"`, getPref(k) === v, l, h)).join('')}
      ${btn('data-dark', dark, 'מצב כהה', 'רקע כהה וטקסט בהיר')}
    </div>
    <div class="row between">
      <button type="button" class="btn ghost sm" data-reset>חזרה לברירת המחדל</button>
      <a class="small" href="#/accessibility" data-close>הצהרת נגישות</a>
    </div>
    <p class="xs muted" style="margin:0">ההתאמות נשמרות בדפדפן הזה. אפשר גם להגדיל את כל העמוד בדפדפן, בקיצור <bdi dir="ltr">Ctrl +</bdi>.</p>
  </div>`;
}

export function openA11y() {
  modal(panelHtml(), {
    label: 'התאמות תצוגה',
    onMount(m) {
      m.classList.add('a11y-modal');
      const redraw = () => {
        const f = document.activeElement?.getAttribute?.('data-size') ?? document.activeElement?.dataset?.tog ?? ('dark' in (document.activeElement?.dataset || {}) ? 'dark' : null);
        m.innerHTML = panelHtml();
        const again = f == null ? null : m.querySelector(`[data-size="${f}"], [data-tog="${f}"]`) || (f === 'dark' ? m.querySelector('[data-dark]') : null);
        (again || m.querySelector('[data-reset]')).focus();
        document.dispatchEvent(new CustomEvent('a11y-change'));
      };
      m.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.size) setPref('text', b.dataset.size);
        else if (b.dataset.tog) setPref(b.dataset.tog, getPref(b.dataset.tog) === b.dataset.val ? '' : b.dataset.val);
        else if ('dark' in b.dataset) setPref('theme', getPref('theme') === 'dark' ? 'light' : 'dark');
        else if ('reset' in b.dataset) { ['contrast', 'links', 'motion', 'spacing'].forEach(k => setPref(k, '')); setPref('text', 'm'); setPref('theme', 'light'); }
        else return;
        redraw();
      });
    },
  });
}

export function mountA11yButton() {
  if (document.querySelector('.a11y-fab')) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'a11y-fab';
  b.setAttribute('aria-label', 'נגישות: התאמות תצוגה');
  b.title = 'נגישות';
  b.innerHTML = icon('a11y', 22);
  b.onclick = openA11y;
  document.body.appendChild(b);
}
