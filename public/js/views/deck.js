// "המפגש": חומר המפגש כמצגת עם שקפים, מעבר בחיצים ומסך מלא. יש גם תצוגה של דף אחד רציף.
import { sessionWhen } from './calendar.js';
import { setLast } from '../last.js';
import { esc, bidi, rich, icon, constellation, icdAttr } from '../ui.js';
import { renderBlocks, wireBlocks } from './blocks.js';
import { markLearned, fmtShort } from './common.js';
import { trackDeck } from '../analytics.js';

const SOLO = new Set(['table', 'compare', 'flow', 'timeline', 'cards', 'check', 'law']);
const LIMIT = 95; // בערך כמה מילים נכנסות לשקף אחד בלי גלילה

const words = b => {
  const t = [b.text, b.title, ...(b.items || [])].filter(Boolean).join(' ');
  return t.split(/\s+/).length + (b.items ? b.items.length * 3 : 0);
};

// חלוקת סעיף לשקפים: בלוק "כבד" (טבלה, השוואה, שאלה) מקבל שקף משלו, טקסט מתחלק לפי אורך
export function sectionSlides(sec) {
  const out = []; let cur = [], acc = 0;
  const flush = () => { if (cur.length) out.push(cur); cur = []; acc = 0; };
  for (const b of sec.blocks || []) {
    if (b.type === 'source') { (cur.length ? cur : out[out.length - 1] || cur).push(b); continue; }
    if (SOLO.has(b.type)) { flush(); out.push([b]); continue; }
    if (b.type === 'h') flush();
    cur.push(b); acc += words(b);
    if (acc > LIMIT) flush();
  }
  flush();
  return out;
}

export function buildSlides(s, learn) {
  const sections = learn.sections || [];
  const slides = [{ kind: 'title' }];
  if (learn.opening?.length) slides.push({ kind: 'recall' });
  sections.forEach((sec, si) => {
    const parts = sectionSlides(sec);
    parts.forEach((blocks, k) => slides.push({ kind: 'content', si, k, of: parts.length, blocks }));
  });
  slides.push({ kind: 'end' });
  return slides;
}

export function deckTab(ctx, s, learn, view, startAt = null) {
  if (view === 'page') return pageView(s, learn);
  const sections = learn.sections || [];
  const slides = buildSlides(s, learn);
  const KEY = `stagea-deck-${s.num}`;
  let i = Math.min(startAt != null && startAt !== '' ? Number(startAt) || 0 : Number(sessionStorage.getItem(KEY)) || 0, slides.length - 1);

  const slideHtml = x => {
    if (x.kind === 'title') return `<div class="deck-title">${constellation(s.num)}
        <div class="meta">מפגש ${s.num} · ${sessionWhen(s)}</div>
        <h1>${bidi(s.title)}</h1>
        <ol class="agenda">${sections.map(z => `<li>${bidi(z.title)}</li>`).join('')}</ol></div>`;
    if (x.kind === 'recall') return `<h2>לפני שמתחילים: 3 שאלות לחימום</h2>
        <p class="small muted">כתבו תשובה קצרה מהזיכרון. אין ציון, וזה נשאר רק אצלכם.</p>
        <ol class="stack" style="gap:14px;padding-inline-start:22px">${learn.opening.map((q, k) => `<li><div style="margin-bottom:6px">${rich(q)}</div>
          <label class="sr-only" for="dk${k}">התשובה שלך</label><textarea id="dk${k}" class="input" rows="2" placeholder="תשובה קצרה"></textarea></li>`).join('')}</ol>`;
    if (x.kind === 'end') return `<div class="deck-end"><h2>סוף החומר של המפגש</h2>
        <p>נסו לענות שוב על 3 שאלות החימום, בלי להסתכל אחורה. אחר כך עוברים למקרים לדיון.</p>
        <div class="row"><a class="btn" href="#/session/${s.num}/discussion">למקרים לדיון ${icon('play', 16)}</a>
        <button class="btn ghost" data-go="0">חזרה להתחלה</button></div></div>`;
    const sec = sections[x.si];
    const first = x.blocks[0]?.type === 'h' ? '' : `<h2>${bidi(sec.title)}${x.of > 1 ? ` <span class="cont">${x.k + 1}/${x.of}</span>` : ''}</h2>`;
    return `${first}${renderBlocks(x.blocks)}${icdAttr(x.blocks)}`;
  };

  // פס התקדמות לפי סעיפים: כל קטע לחיץ ומוביל לשקף הראשון של הסעיף
  const firstOf = sections.map((_, si) => slides.findIndex(x => x.si === si));
  const track = sections.map((sec, si) => `<button class="seg" data-go="${firstOf[si]}" title="${esc(sec.title)}" style="flex:${slides.filter(x => x.si === si).length}"><span class="sr-only">${esc(sec.title)}</span></button>`).join('');

  const body = `
    <div class="deck" data-deck>
      <div class="deck-top">
        <span class="deck-where" data-where></span>
        <span class="deck-count num" data-count aria-live="polite"></span>
      </div>
      <div class="deck-stage"><article class="deck-slide learn" data-slide tabindex="-1"></article></div>
      <div class="deck-bar">
        <button class="btn secondary" data-prev aria-label="השקף הקודם">${icon('chevron-right', 18)}<span class="lbl">הקודם</span></button>
        <div class="deck-track" role="group" aria-label="סעיפי המפגש">${track}</div>
        <button class="btn" data-next aria-label="השקף הבא"><span class="lbl">הבא</span>${icon('chevron-left', 18)}</button>
        <button class="icon-btn" data-fs aria-label="מסך מלא" title="מסך מלא (F)">${icon('expand', 18)}</button>
      </div>
    </div>
    <p class="small muted deck-help">החצים במקלדת מעבירים שקף, ו-F פותח מסך מלא. בטלפון אפשר להחליק. <a href="#/session/${s.num}/learn?view=page">להציג את כל החומר כדף אחד</a></p>`;

  return {
    body,
    mount(root) {
      const deck = root.querySelector('[data-deck]');
      const slideEl = deck.querySelector('[data-slide]');
      wireBlocks(slideEl);
      const draw = (focus) => {
        const x = slides[i];
        slideEl.innerHTML = slideHtml(x);
        slideEl.scrollTop = 0;
        const sec = x.si != null ? sections[x.si] : null;
        deck.querySelector('[data-where]').textContent = sec ? `סעיף ${x.si + 1} מתוך ${sections.length} · ${sec.title}` : x.kind === 'end' ? 'סיום' : 'פתיחה';
        deck.querySelector('[data-count]').textContent = `${i + 1} / ${slides.length}`;
        deck.querySelectorAll('.seg').forEach((b, si) => {
          b.classList.toggle('done', x.si != null ? si < x.si : x.kind === 'end');
          b.classList.toggle('now', si === x.si);
          b.setAttribute('aria-current', si === x.si ? 'step' : 'false');
        });
        deck.querySelector('[data-prev]').disabled = i === 0;
        deck.querySelector('[data-next]').disabled = i === slides.length - 1;
        sessionStorage.setItem(KEY, i);
        if (i > 0) setLast({ kind: 'deck', num: s.num, href: `#/session/${s.num}/learn?s=${i}`, label: `השקפים של מפגש ${s.num}`, sub: `שקף ${i + 1} מתוך ${slides.length}` }, { force: true });
        if (x.kind === 'end') markLearned(s.num);
        if (focus) slideEl.focus({ preventScroll: true });
      };
      const go = n => { i = Math.max(0, Math.min(slides.length - 1, n)); draw(true); };
      const isFull = () => document.fullscreenElement === deck || deck.classList.contains('max');
      const toggleFull = () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else if (deck.classList.contains('max')) deck.classList.remove('max');
        else if (deck.requestFullscreen) deck.requestFullscreen().catch(() => deck.classList.add('max'));
        else deck.classList.add('max'); // טלפונים שלא תומכים במסך מלא לרכיב
      };
      const syncFs = () => { const b = deck.querySelector('[data-fs]'); b.setAttribute('aria-label', isFull() ? 'יציאה ממסך מלא' : 'מסך מלא'); };
      document.addEventListener('fullscreenchange', syncFs);
      deck.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if ('next' in b.dataset) go(i + 1);
        else if ('prev' in b.dataset) go(i - 1);
        else if ('go' in b.dataset) go(Number(b.dataset.go));
        else if ('fs' in b.dataset) { toggleFull(); syncFs(); }
      });
      const onKey = e => {
        if (!document.body.contains(deck)) { document.removeEventListener('keydown', onKey); document.removeEventListener('fullscreenchange', syncFs); return; }
        if (e.target.closest('input, textarea, select') || e.altKey || e.ctrlKey || e.metaKey) return;
        const onBtn = e.target.closest('button, a');
        if (e.key === 'ArrowLeft' || e.key === 'PageDown' || (e.key === ' ' && !onBtn)) { e.preventDefault(); go(i + 1); }
        else if (e.key === 'ArrowRight' || e.key === 'PageUp') { e.preventDefault(); go(i - 1); }
        else if (e.key === 'Home') { e.preventDefault(); go(0); }
        else if (e.key === 'End') { e.preventDefault(); go(slides.length - 1); }
        else if (e.key.toLowerCase() === 'f' || e.key === 'כ') { e.preventDefault(); toggleFull(); syncFs(); }
        else if (e.key === 'Escape' && deck.classList.contains('max')) { deck.classList.remove('max'); syncFs(); }
      };
      document.addEventListener('keydown', onKey);
      let sx = null, sy = null;
      deck.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
      deck.addEventListener('touchend', e => {
        if (sx == null) return;
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5 && !e.target.closest('.table-wrap')) dx < 0 ? go(i + 1) : go(i - 1);
      });
      draw(false);
      trackDeck(s.num, () => ({ i, title: slides[i].si != null ? sections[slides[i].si].title : slides[i].kind, full: isFull() }));
    },
  };
}

// אותו חומר כדף רציף, להדפסה או לחיפוש
function pageView(s, learn) {
  const toc = `<nav class="row" aria-label="תוכן החומר" style="gap:6px"><span class="small muted">בחומר הזה:</span>${learn.sections.map((x, k) => `<a class="chip gray" href="#sec-${esc(x.id)}" data-jump="${esc(x.id)}">${k + 1}. ${bidi(x.title)}</a>`).join('')}</nav>`;
  const sections = learn.sections.map(x => `<section id="sec-${esc(x.id)}" class="stack" style="gap:12px"><h2>${bidi(x.title)}</h2>${renderBlocks(x.blocks)}${icdAttr(x.blocks)}${x.source ? `<div class="src">${bidi(x.source)}</div>` : ''}</section>`).join('<hr class="sep">');
  return {
    body: `<p class="small"><a href="#/session/${s.num}/learn">חזרה לתצוגת שקפים</a></p><article class="card learn stack lg">${toc}${sections}</article>`,
    mount(root) {
      wireBlocks(root);
      root.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', e => {
        e.preventDefault(); root.querySelector('#sec-' + CSS.escape(a.dataset.jump))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }));
    },
  };
}
