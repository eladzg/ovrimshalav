// מצב מרצה: המסכים של המפגש נבנים מחומרי הלימוד והדיון. הערות הדובר בחלון נפרד.
import { esc, rich, bidi, icon, LETTERS, constellation, icdAttr } from '../ui.js';
import { renderBlocks, wireBlocks } from './blocks.js';
import { topicName } from './common.js';
import { deckSeq, deckScreen, deckMaxReveal } from './lessondeck.js';

export default async function presentView(ctx, r) {
  if (!ctx.isStaff()) { ctx.go(''); return null; }
  const num = Number(r.params[0]);
  const notesMode = r.name === 'notes';
  if (!notesMode && r.query?.get('jit')) return jitView(ctx, num);
  const [lect, content] = await Promise.all([ctx.api.getSessionLecturer(num), ctx.api.getSessionContent(num)]);
  const s = (ctx.sessions.length ? ctx.sessions : await ctx.api.getSessions()).find(x => x.num === num);
  // מצגת השיעור שנבנתה מנתוני המחזור. במפגשים בלי שקפים מוכנים זו המצגת היחידה
  if (!notesMode && (r.query?.get('deck') || !lect?.screens?.length)) return lessonDeckView(ctx, s, num);
  if (!lect?.screens?.length) return { main: `<div class="card empty">אין מסכים מוגדרים למפגש הזה.</div>`, active: 'sessions' };

  // הרכבת רשימת המסכים לפי מערך הזמנים
  const byId = Object.fromEntries(lect.screens.map(x => [x.id, x]));
  const seq = [];
  (lect.plan || []).forEach((seg, si) => (seg.screens || []).forEach(id => byId[id] && seq.push({ ...byId[id], seg: si })));
  lect.screens.forEach(x => { if (!seq.some(y => y.id === x.id)) seq.push({ ...x, seg: (lect.plan || []).length - 1 }); });
  seq.forEach(x => { if (!x.title && x.q) x.title = x.q; });
  const segs = lect.plan || [{ title: 'מפגש', min: 90 }];
  const chan = new BroadcastChannel('stagea-present-' + num);
  const KEY = 'stagea-present-' + num;
  const saved = JSON.parse(sessionStorage.getItem(KEY) || '{}');

  if (notesMode) return notesWindow(ctx, s, seq, segs, chan, saved);

  function screenHtml(x, reveal) {
    const learn = content?.learn || {}, disc = content?.discussion || {};
    switch (x.kind) {
      case 'title': return `${constellation(num)}<div class="xs" style="color:#A9B3C2;font-size:1.2rem">מפגש ${num} · ${esc(s.date.split('-').reverse().join('/'))}</div><h1>${bidi(x.title || s.title)}</h1>${x.subtitle ? `<p class="big" style="color:#CBD3DE">${rich(x.subtitle)}</p>` : ''}`;
      case 'recall': return `<h2>${bidi(x.title || 'מה כבר ידוע לכם?')}</h2><ol class="big">${(x.items || learn.opening || []).map(q => `<li>${rich(q)}</li>`).join('')}</ol>`;
      case 'points': return `<h2>${bidi(x.title)}</h2><ul class="big">${x.points.map((p, k) => `<li ${x.stepwise && k >= reveal + 1 ? 'style="visibility:hidden"' : ''}>${rich(p)}</li>`).join('')}</ul>`;
      case 'hy': return `<h2>${bidi(x.title || 'חשוב לבחינה')}</h2><div class="big hy-line">${rich(x.text)}</div>`;
      case 'block': {
        const sec = (learn.sections || []).find(z => z.id === x.ref);
        const blocks = sec ? (x.blocks ? x.blocks.map(k => sec.blocks[k]) : sec.blocks) : [];
        return `<h2>${bidi(x.title || sec?.title || '')}</h2><div class="learn" style="font-size:clamp(1rem,.6rem + 1vw,1.6rem)">${renderBlocks(blocks.filter(Boolean))}</div>${icdAttr(blocks)}`;
      }
      case 'case': {
        const c = (disc.cases || [])[x.ref ?? 0];
        if (!c) return '';
        const upto = Math.min(c.stages.length - 1, reveal);
        return `<h2>${bidi(c.title)}</h2>${c.stages.slice(0, upto + 1).map((st, k) => `<div class="big" style="border-inline-start:6px solid ${k === upto ? 'var(--orange)' : '#3A4558'};padding-inline-start:1.2vw;${k < upto ? 'opacity:.55;font-size:.8em' : ''}">${rich(st.text)}${st.question && k === upto ? `<div style="margin-top:1.5vh;color:#9DBDDC">${rich(st.question)}</div>` : ''}</div>`).join('')}
          ${upto < c.stages.length - 1 ? '<div style="color:#A9B3C2">רווח לחשיפת השלב הבא</div>' : ''}`;
      }
      case 'check': return `<h2>${rich(x.q)}</h2><div class="opts">${x.options.map((o, k) => `<div class="${reveal && k === x.answer ? 'correct' : ''}"><b>${LETTERS[k]}</b>${rich(o)}</div>`).join('')}</div>
          ${reveal ? `<div class="big" style="color:#CBD3DE">${rich(x.explain || '')}</div>` : '<div style="color:#A9B3C2">רווח לחשיפת התשובה</div>'}`;
      case 'dilemma': return `<h2>${bidi(disc.dilemma?.title || x.title)}</h2><div class="big">${rich(disc.dilemma?.text || '')}</div>`;
      default: return `<h2>${bidi(x.title || '')}</h2>`;
    }
  }
  const maxReveal = x => x.kind === 'points' && x.stepwise ? x.points.length - 1 : x.kind === 'case' ? ((content?.discussion?.cases || [])[x.ref ?? 0]?.stages.length ?? 1) - 1 : x.kind === 'check' ? 1 : 0;

  return presenter(ctx, { num, seq, segs, chan, saved, KEY, screenHtml, maxReveal, notes: true });
}

async function lessonDeckView(ctx, s, num) {
  const deck = await ctx.api.getLessonDeck(num).catch(() => null);
  const back = `<a class="btn" href="#/session/${num}/lecturer">ללשונית המרצה</a>`;
  if (!deck?.items?.length) return { active: 'sessions', title: `מצגת השיעור · מפגש ${num}`, main: `<div class="card empty stack"><p>עוד לא נוצרה מצגת שיעור למפגש הזה. יוצרים אותה בלשונית המרצה, כשמספיק מתמחים ענו על שאלות המפגש.</p>${back}</div>` };
  const seq = deckSeq(deck);
  const segs = [{ title: 'פתיחה', min: 3 }, ...deck.items.map((x, k) => ({ title: `שאלה ${k + 1}`, min: Math.max(6, Math.floor(80 / deck.items.length)) })), { title: 'סיכום', min: 5 }];
  const KEY = 'stagea-deck-' + num;
  const chan = new BroadcastChannel(KEY);
  const saved = JSON.parse(sessionStorage.getItem(KEY) || '{}');
  return presenter(ctx, { num, seq, segs, chan, saved, KEY, screenHtml: (x, rv) => deckScreen(ctx, s, deck, x, rv), maxReveal: deckMaxReveal, notes: false, title: `מצגת השיעור · מפגש ${num}` });
}

// הוראה בזמן אמת: שלושת המושגים שהמחזור פספס בשאלות ההכנה, כמסכי פתיחה למפגש
async function jitView(ctx, num) {
  const cohorts = await ctx.api.cohorts().catch(() => []);
  const cid = localStorage.getItem('stagea-cohort') || cohorts[0]?.id;
  const brief = cid ? await ctx.api.jitBrief(cid, num).catch(() => null) : null;
  const items = brief?.items || [];
  const back = `<a class="btn" href="#/session/${num}/lecturer">חזרה ללשונית המרצה</a>`;
  if (!items.length) return { active: 'sessions', title: `חיזוק לפני מפגש ${num}`, main: `<div class="card empty stack"><p>עוד אין מספיק תשובות לשאלות ההכנה של המפגש כדי לבנות שקפי חיזוק (צריך לפחות 3 מתמחים לשאלה).</p>${back}</div>` };
  const seq = items.map((it, k) => ({ ...it, kind: 'jit', k, seg: 0, title: topicName(ctx.topics, it.map_topic) }));
  const segs = [{ title: 'חיזוק לפני המפגש', min: Math.max(5, items.length * 4) }];
  const KEY = 'stagea-jit-' + num;
  const chan = new BroadcastChannel(KEY);
  const saved = JSON.parse(sessionStorage.getItem(KEY) || '{}');
  const P = x => `${Math.round(x * 100)}%`;
  function screenHtml(x, reveal) {
    const top = x.dist.map((c, i) => [c, i]).filter(([, i]) => i !== x.correct).sort((a, b) => b[0] - a[0])[0];
    const why = top && x.distractor_rationale?.[top[1]];
    return `<div style="color:#A9B3C2;font-size:1.1rem">מושג ${x.k + 1} מתוך ${seq.length} · ${esc(x.title)}</div>
      <h2 style="font-size:clamp(1.3rem,.9rem + 1.6vw,2.4rem);line-height:1.4">${rich(x.stem)}</h2>
      <div class="opts jit">${x.options.map((o, k) => {
        const sh = x.n ? x.dist[k] / x.n : 0;
        const cls = reveal >= 1 && k === x.correct ? 'correct' : reveal >= 2 && top && k === top[1] && top[0] ? 'tempt' : '';
        return `<div class="${cls}"><b>${LETTERS[k]}</b><span style="flex:1">${rich(o)}</span><span class="share" aria-label="${P(sh)} בחרו בתשובה הזו"><i style="width:${Math.round(sh * 100)}%"></i><em>${P(sh)}</em></span></div>`;
      }).join('')}</div>
      <div class="jit-stat">${P(x.ok / x.n)} מהמחזור ענו נכון${x.cw ? ` · ${P(x.cw / x.n)} טעו והיו בטוחים בתשובה` : ''} · ${x.n} מתמחים ענו</div>
      ${reveal >= 1 ? `<div class="big jit-why" style="max-width:60ch">${rich(x.explanation)}</div>` : '<div style="color:#A9B3C2">רווח לחשיפת התשובה וההסבר</div>'}
      ${reveal >= 2 && why ? `<div class="big hy-line" style="max-width:60ch"><strong>למה ${LETTERS[top[1]]}' מושכת:</strong> ${rich(why)}</div>` : ''}`;
  }
  const maxReveal = x => { const top = x.dist.map((c, i) => [c, i]).filter(([, i]) => i !== x.correct).sort((a, b) => b[0] - a[0])[0]; return top && x.distractor_rationale?.[top[1]] ? 2 : 1; };
  return presenter(ctx, { num, seq, segs, chan, saved, KEY, screenHtml, maxReveal, notes: false, title: `חיזוק לפני מפגש ${num}` });
}

function presenter(ctx, { num, seq, segs, chan, saved, KEY, screenHtml, maxReveal, notes, title }) {
  let i = Math.min(saved.i || 0, seq.length - 1), reveal = 0;
  const segStart = saved.segStart || {};
  return {
    bare: true, title: title || `מצב מרצה · מפגש ${num}`,
    main: `<div class="present" data-theme="dark" tabindex="-1">
      <div class="stage" data-stage><div class="screen" data-screen></div></div>
      <div class="bar">
        <button data-exit aria-label="יציאה ממצב מרצה">${icon('x', 18)}</button>
        <button data-prev aria-label="הקודם">${icon('chevR', 18)}</button>
        <button data-next aria-label="הבא">${icon('chevL', 18)}</button>
        <span class="seg" data-seg></span>
        <span class="dots" data-dots aria-hidden="true"></span>
        <span class="clock" data-clock title="זמן שנותר לחלק הנוכחי"></span>
        ${notes ? `<button data-notes>${icon('screen', 18)} ההערות שלי (חלון נפרד)</button>` : ''}
        <button data-fs aria-label="מסך מלא">⛶</button>
      </div></div>`,
    mount(root) {
      const pres = root.querySelector('.present'), scr = root.querySelector('[data-screen]');
      pres.focus();
      const draw = () => {
        const x = seq[i];
        if (!segStart[x.seg]) segStart[x.seg] = Date.now();
        scr.innerHTML = screenHtml(x, reveal);
        wireBlocks(scr);
        root.querySelector('[data-seg]').textContent = `${segs[x.seg]?.title || ''} · מסך ${i + 1} מתוך ${seq.length}`;
        root.querySelector('[data-dots]').innerHTML = seq.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
        sessionStorage.setItem(KEY, JSON.stringify({ i, segStart }));
        chan.postMessage({ i, reveal, segStart });
        tick();
      };
      function tick() {
        const x = seq[i]; const seg = segs[x.seg]; if (!seg) return;
        const left = seg.min * 60000 - (Date.now() - (segStart[x.seg] || Date.now()));
        const el = root.querySelector('[data-clock]'); if (!el) return clearInterval(t);
        const a = Math.abs(left), m = Math.floor(a / 60000), sec = Math.floor(a / 1000) % 60;
        el.textContent = `${left < 0 ? '+' : ''}${m}:${String(sec).padStart(2, '0')}`;
        el.classList.toggle('over', left < 0);
      }
      const t = setInterval(tick, 1000);
      const next = () => { if (reveal < maxReveal(seq[i])) { reveal++; draw(); } else if (i < seq.length - 1) { i++; reveal = 0; draw(); } };
      const prev = () => { if (reveal > 0) { reveal--; draw(); } else if (i > 0) { i--; reveal = 0; draw(); } };
      // יציאה: קודם מסך מלא (אם יש), ואז חזרה ללשונית המרצה. גם אם יציאה ממסך מלא נכשלת, הניווט קורה.
      const exit = () => {
        clearInterval(t); document.removeEventListener('keydown', onKey);
        try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch { /* */ }
        try { chan.close(); } catch { /* */ }
        ctx.go(`session/${num}/lecturer`);
      };
      // המאזינים יושבים על המצגת עצמה (ולא על #app, שנשאר בין מסכים) כדי שלא יצטברו בין כניסות
      pres.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if ('next' in b.dataset) next(); else if ('prev' in b.dataset) prev(); else if ('exit' in b.dataset) exit();
        else if ('fs' in b.dataset) document.fullscreenElement ? document.exitFullscreen() : pres.requestFullscreen?.();
        else if ('notes' in b.dataset) window.open(`${location.pathname}#/notes/${num}`, 'stagea-notes', 'width=720,height=820');
      });
      const onKey = e => {
        if (!document.body.contains(pres)) return document.removeEventListener('keydown', onKey);
        if (['ArrowLeft', ' ', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); next(); }
        else if (['ArrowRight', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); prev(); }
        else if (e.key === 'Escape' && !document.fullscreenElement) exit();
        else if (e.key.toLowerCase() === 'f') document.fullscreenElement ? document.exitFullscreen() : pres.requestFullscreen?.();
        else if (notes && e.key.toLowerCase() === 'n') window.open(`${location.pathname}#/notes/${num}`, 'stagea-notes', 'width=720,height=820');
      };
      document.addEventListener('keydown', onKey);
      let sx = null;
      pres.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
      pres.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) dx < 0 ? next() : prev(); });
      chan.onmessage = m => { if (m.data?.ask) chan.postMessage({ i, reveal, segStart }); if (m.data?.go != null) { i = m.data.go; reveal = 0; draw(); } };
      draw(); tick();
    },
  };
}

function notesWindow(ctx, s, seq, segs, chan, saved) {
  return {
    bare: true, title: 'הערות דובר',
    main: `<div class="notes-win"><div class="row between"><span class="chip">מפגש ${s.num} · הערות דובר</span><span class="timer num" data-clock></span></div>
      <div class="muted small" data-seg></div><div class="now" data-now></div><div class="note" data-note></div>
      <div class="card flat stack"><span class="muted small">המסך הבא</span><strong data-next></strong></div>
      <div class="card flat stack"><span class="muted small">כל המסכים</span><ol data-list class="small" style="margin:0;padding-inline-start:20px"></ol></div></div>`,
    mount(root) {
      let st = { i: saved.i || 0, segStart: saved.segStart || {} };
      const draw = () => {
        const x = seq[st.i] || seq[0]; const nx = seq[st.i + 1];
        root.querySelector('[data-now]').textContent = `${st.i + 1}. ${x.title || ''}`;
        root.querySelector('[data-note]').innerHTML = rich(x.notes || 'אין הערות למסך הזה.');
        root.querySelector('[data-next]').textContent = nx ? nx.title || '' : 'סוף המפגש';
        root.querySelector('[data-seg]').textContent = `${segs[x.seg]?.title || ''} · ${segs[x.seg]?.min || ''} דקות`;
        root.querySelector('[data-list]').innerHTML = seq.map((y, k) => `<li style="${k === st.i ? 'font-weight:700;color:var(--blue)' : ''}"><a href="#" data-go="${k}">${esc(y.title || '')}</a></li>`).join('');
      };
      const listEl = root.querySelector('[data-list]');
      root.addEventListener('click', e => { if (!document.body.contains(listEl)) return; const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); chan.postMessage({ go: Number(a.dataset.go) }); } });
      chan.onmessage = m => { if (m.data?.i != null) { st = m.data; draw(); } };
      chan.postMessage({ ask: true });
      setInterval(() => {
        const x = seq[st.i]; const seg = segs[x?.seg]; if (!seg) return;
        const left = seg.min * 60000 - (Date.now() - (st.segStart?.[x.seg] || Date.now()));
        const a = Math.abs(left); root.querySelector('[data-clock]').textContent = `${left < 0 ? '+' : ''}${Math.floor(a / 60000)}:${String(Math.floor(a / 1000) % 60).padStart(2, '0')}`;
      }, 1000);
      draw();
    },
  };
}
