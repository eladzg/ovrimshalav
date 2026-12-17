// מצגת השיעור: נבנית מהשאלות של המפגש שהמחזור התקשה בהן, כשיש מספיק נתונים.
// לכל שאלה: השאלה, התפלגות התשובות במחזור, הפתרון בשלבים, ו"חשוב לזכור" עם המקור.
import { esc, rich, bidi, icon, toast, LETTERS } from '../ui.js';
import { srcQuote, renderBlock } from './blocks.js';
import { readingStats, median, MIN_READERS } from '../insights.js';
import { topicName } from './common.js';

const P = x => `${Math.round(x * 100)}%`;
const DEFAULT_N = 6;

// ---------- אותות מנתוני השימוש: קריאה וזמני תשובה ----------
// מילים משותפות בין פסקה לשאלה, במשקל לפי נדירות, כדי להציג פסקה לפני השאלה שבודקת אותה
const terms = t => new Set((String(t || '').toLowerCase().replace(/[*_#|`>]/g, ' ').match(/[a-z][a-z0-9-]{2,}|[\u05d0-\u05ea]{4,}/g) || []));
function linker(items) {
  const docs = items.map(x => ({ id: x.question_id, t: terms(x.stem + ' ' + x.options.join(' ')) }));
  const df = {}; docs.forEach(d => d.t.forEach(w => { df[w] = (df[w] || 0) + 1; }));
  const N = docs.length || 1;
  return text => {
    const t = terms(text); let best = null, bs = 0, second = 0;
    for (const d of docs) {
      let sc = 0; t.forEach(w => { if (d.t.has(w)) sc += Math.log(1 + N / df[w]) * (/[a-z]/.test(w) ? 1.5 : 1); });
      if (sc > bs) { second = bs; bs = sc; best = d.id; } else if (sc > second) second = sc;
    }
    // קישור רק כשהוא ברור: הרבה מילים נדירות משותפות, והרבה יותר מהשאלה הבאה בתור
    return bs >= 10 && bs >= second * 1.4 ? best : null;
  };
}

async function usageSignals(ctx, cid, s, items) {
  const [people, events, reading] = await Promise.all([
    ctx.api.cohortOverview(cid).catch(() => []), ctx.api.getCohortEvents(cid, { num: s.num }).catch(() => []), ctx.api.getSessionReading(s.num).catch(() => null)]);
  const res = new Set(people.filter(p => !p.disabled && p.activated_at).map(p => p.id));
  const ev = events.filter(e => res.has(e.user_id));
  // זמן התשובה לכל שאלה (חציון), מול החציון של כל השאלות במפגש
  const secs = {};
  for (const e of ev) if (e.kind === 'q' && e.data?.att === 'session' && e.data.sec > 0) (secs[e.part] ||= []).push(e.data.sec);
  const medAll = median(Object.values(secs).flat()) || null;
  const qTime = Object.fromEntries(Object.entries(secs).map(([k, v]) => [k, { sec: median(v), slow: medAll ? median(v) / medAll : 1 }]));
  if (!reading) return { qTime, blocks: [], parts: [] };
  const rs = readingStats(ev, reading, res);
  const link = linker(items);
  const partOf = Object.fromEntries(rs.parts.map(p => [p.id, p]));
  const raw = Object.fromEntries(reading.parts.map(p => [p.id, p.blocks]));
  const blocks = rs.hardBlocks.filter(b => b.friction >= 1.3 && !['h', 'source'].includes(b.type)).slice(0, 8).map(b => ({
    part: b.part, block: b.i, partTitle: b.partTitle, text: b.text, readers: b.readers,
    ratio: +(b.ratio ?? 0).toFixed(2), back: +(b.back ?? 0).toFixed(2), revisit: +(partOf[b.part]?.revisitPct ?? 0).toFixed(2), friction: b.friction,
    question_id: link(JSON.stringify(raw[b.part]?.[b.i] || b.text).replace(/"[a-z]+":/gi, ' ')),
  }));
  const parts = rs.parts.filter(p => p.readers >= MIN_READERS && p.ratio != null).sort((a, b) => b.ratio - a.ratio).slice(0, 3);
  return { qTime, blocks, parts };
}

export const readSignals = r => [
  r.ratio >= 1.2 ? `קראו פי ${r.ratio.toFixed(1)} מהזמן הצפוי` : null,
  r.back >= 0.3 ? `גללו אליה בחזרה ${r.back.toFixed(1)} פעמים בממוצע` : null,
  r.revisit >= 0.25 ? `${P(r.revisit)} חזרו לחלק הזה בכניסה נוספת` : null,
  r.readers ? `${r.readers} קראו` : null].filter(Boolean);

// ---------- לשונית המרצה: הכרטיס של מצגת השיעור ----------
export async function deckCard(ctx, s) {
  const cid = await ctx.api.recordingCohort();
  if (!cid) return { html: '' };
  const c = await ctx.api.lessonCandidates(cid, s.num).catch(e => ({ error: e.message }));
  if (c.error) return { html: `<section class="card stack"><h2>מצגת השיעור</h2><p class="small muted" style="margin:0">לא הצלחנו לטעון את הנתונים: ${esc(c.error)}</p></section>` };
  const deck = c.deck;
  const active = c.active ?? c.answered;
  const progress = Math.min(1, active / Math.max(1, c.need));

  const intro = `<p class="small" style="margin:0">המצגת נבנית מכל מה שהמחזור עשה לפני המפגש: הפסקאות בפרק ההכנה שהתעכבו עליהן (זמן מעבר לצפוי, גלילה אחורה, חזרה לחלק), והשאלות שבהן טעו, טעו בביטחון או התלבטו זמן רב. לכל שאלה: השאלה, איך המחזור ענה, הפתרון בשלבים ו"חשוב לזכור" עם המקור.</p>`;
  const status = `<div class="stack" style="gap:6px">
      <div class="row between small"><span><strong>${active} מתוך ${c.residents}</strong> מתמחים התחילו להתכונן (קראו 3 חלקים או ענו על 5 שאלות)</span><span class="muted">נדרשים ${c.need}</span></div>
      <div class="progress" role="img" aria-label="${active} מתוך ${c.need} הנדרשים"><span style="width:${Math.round(progress * 100)}%"></span></div>
      <div class="xs muted">קראו: ${c.readers ?? 0} · ענו על השאלות: ${c.answered}</div></div>`;

  if (!c.ready) {
    return { html: `<section class="card stack" data-deckcard aria-labelledby="deck-h"><h2 id="deck-h">מצגת השיעור</h2>${intro}${status}
      <p class="small muted" style="margin:0">הכפתור ייפתח כשיתכוננו לפחות ${c.need} מתמחים. אפשר להזכיר למתמחים לקרוא ולענות על השאלות לפני המפגש.</p>
      <button class="btn" disabled>${icon('screen', 18)} יצירת מצגת השיעור</button></section>` };
  }

  const sig = await usageSignals(ctx, cid, s, c.items).catch(() => ({ qTime: {}, blocks: [], parts: [] }));
  // סדר השאלות: טעות, ועוד משקל לטעות בביטחון ולזמן תשובה ארוך מהרגיל
  const score = x => x.n ? (1 - x.ok / x.n) + 0.5 * x.cw / x.n + 0.25 * Math.max(0, (sig.qTime[x.question_id]?.slow || 1) - 1) : -1;
  const items = [...c.items].sort((a, b) => ((a.n >= 3) === (b.n >= 3) ? score(b) - score(a) || a.ord - b.ord : a.n >= 3 ? -1 : 1));
  const withData = items.filter(x => x.n >= 3);
  const pre = new Set(deck ? deck.ids || [] : withData.slice(0, DEFAULT_N).map(x => x.question_id));
  const rkey = r => r.part + ':' + r.block;
  const preR = new Set(deck ? (deck.reading || []).map(rkey) : sig.blocks.slice(0, 3).map(rkey));
  const ordOf = Object.fromEntries(c.items.map(x => [x.question_id, x.ord]));

  const row = x => {
    const wrong = x.n ? 1 - x.ok / x.n : 0;
    const top = x.dist.map((v, i) => [v, i]).filter(([, i]) => i !== x.correct).sort((a, b) => b[0] - a[0])[0];
    const t = sig.qTime[x.question_id];
    return `<li class="li" style="gap:10px;align-items:flex-start">
      <input type="checkbox" data-q="${esc(x.question_id)}" ${pre.has(x.question_id) ? 'checked' : ''} ${x.n < 3 ? 'disabled' : ''} aria-label="לכלול את שאלה ${x.ord}" style="margin-top:4px">
      <span style="flex:1;min-width:0"><span class="small" style="display:block">${x.ord}. ${rich(x.stem.length > 150 ? x.stem.slice(0, 150) + '…' : x.stem)}</span>
        <span class="xs muted">${x.n ? `${P(wrong)} טעו (${x.n} ענו)${x.cw ? ` · ${x.cw} טעו בביטחון מלא` : ''}${top?.[0] ? ` · הטעות הנפוצה: ${LETTERS[top[1]]}'` : ''}${t?.slow >= 1.3 ? ` · התלבטו: ${Math.round(t.sec)} שניות בחציון, פי ${t.slow.toFixed(1)} מהרגיל` : ''}` : 'עוד אין מספיק תשובות'}</span></span></li>`;
  };
  const rrow = r => `<li class="li" style="gap:10px;align-items:flex-start">
      <input type="checkbox" data-r="${esc(rkey(r))}" ${preR.has(rkey(r)) ? 'checked' : ''} aria-label="לכלול את הפסקה מהחלק ${esc(r.partTitle)}" style="margin-top:4px">
      <span style="flex:1;min-width:0"><span class="xs muted" style="display:block">${bidi(r.partTitle)}</span>
        <span class="small" style="display:block">${esc(r.text.length > 170 ? r.text.slice(0, 170) + '…' : r.text)}</span>
        <span class="xs muted">${readSignals(r).join(' · ')}${r.question_id ? ` · קשורה לשאלה ${ordOf[r.question_id]}` : ''}</span></span></li>`;
  const partsLine = sig.parts.length ? `<p class="xs muted" style="margin:0">החלקים שלקחו הכי הרבה זמן ביחס לצפוי: ${sig.parts.map(p => `${bidi(p.title)} (פי ${p.ratio.toFixed(1)})`).join(', ')}.</p>` : '';

  return {
    html: `<section class="card stack" data-deckcard aria-labelledby="deck-h">
      <div class="row between" style="gap:10px;flex-wrap:wrap"><h2 id="deck-h" style="margin:0">מצגת השיעור</h2>
        ${deck ? `<span class="row" style="gap:8px"><a class="btn" href="#/present/${s.num}">${icon('screen', 18)} הצגת המצגת</a></span>` : ''}</div>
      ${intro}${status}
      ${deck ? `<p class="small" style="margin:0">המצגת נוצרה ב-${new Date(deck.created_at).toLocaleDateString('he-IL')}, עם ${deck.ids?.length || 0} שאלות ו-${deck.reading?.length || 0} פסקאות מהקריאה. מאז אפשר לעדכן לפי הנתונים החדשים.</p>
        <label class="row small" style="gap:8px"><input type="checkbox" data-share ${deck.shared ? 'checked' : ''}> לשתף את המצגת עם המתמחים של המחזור (בלשונית "המפגש")</label>` : ''}
      <details class="fold" ${deck ? '' : 'open'}><summary><span class="small">${deck ? 'בחירת התוכן ועדכון לפי הנתונים החדשים' : 'בחירת התוכן למצגת'}</span></summary>
        <div class="body stack" style="gap:10px">
          <h3 style="margin:0">בקריאה: איפה המחזור התעכב</h3>
          ${partsLine}
          ${sig.blocks.length ? `<p class="xs muted" style="margin:0">פסקאות שקראו לאט מהצפוי, גללו אליהן בחזרה או חזרו לחלק שלהן. פסקה שקשורה לשאלה במצגת תוצג רגע לפני השאלה. אפשר לבחור עד 8.</p>
            <ul class="list-box stack" style="list-style:none;margin:0;padding:0">${sig.blocks.map(rrow).join('')}</ul>`
            : '<p class="xs muted" style="margin:0">עוד אין מספיק קוראים כדי לזהות פסקאות קשות (צריך 3 לפחות לכל פסקה).</p>'}
          <h3 style="margin:0">שאלות</h3>
          <p class="xs muted" style="margin:0">מסודרות מהקשה ביותר למחזור: שיעור הטעות, ועוד משקל לטעויות בביטחון מלא ולזמן תשובה ארוך. ${deck ? '' : `מסומנות ${Math.min(DEFAULT_N, withData.length)} הראשונות.`} אפשר לבחור עד 12.</p>
          <ul class="list-box stack" style="list-style:none;margin:0;padding:0">${items.map(row).join('')}</ul>
          <div class="row" style="gap:8px"><button class="btn" data-make>${icon('screen', 18)} ${deck ? 'עדכון המצגת' : 'יצירת מצגת השיעור'}</button><span class="xs muted" data-count></span></div>
        </div></details></section>`,
    mount(root) {
      const card = root.querySelector('[data-deckcard]'); if (!card) return;
      const boxes = [...card.querySelectorAll('[data-q]')], rboxes = [...card.querySelectorAll('[data-r]')];
      const byKey = Object.fromEntries(sig.blocks.map(r => [rkey(r), r]));
      const count = () => { const n = boxes.filter(b => b.checked).length, m = rboxes.filter(b => b.checked).length; const el = card.querySelector('[data-count]'); if (el) el.textContent = `${n} שאלות, ${m} פסקאות`; };
      [...boxes, ...rboxes].forEach(b => b.addEventListener('change', count)); count();
      card.querySelector('[data-make]')?.addEventListener('click', async e => {
        const ids = boxes.filter(b => b.checked).map(b => b.dataset.q);
        const reading = rboxes.filter(b => b.checked).map(b => byKey[b.dataset.r]).filter(Boolean)
          .map(({ part, block, ratio, back, revisit, readers, question_id }) => ({ part, block, ratio, back, revisit, readers, question_id }));
        if (ids.length > 12 || reading.length > 8 || !(ids.length + reading.length)) { toast('בחרו עד 12 שאלות ועד 8 פסקאות, ולפחות פריט אחד'); return; }
        e.target.disabled = true;
        try { await ctx.api.saveLessonDeck(cid, s.num, ids, reading); toast(deck ? 'המצגת עודכנה' : 'המצגת נוצרה'); ctx.go(`present/${s.num}`); }
        catch (err) { e.target.disabled = false; toast(err.message === 'not_ready' ? 'עוד אין מספיק נתונים' : 'לא נוצרה: ' + err.message); }
      });
      card.querySelector('[data-share]')?.addEventListener('change', async e => {
        try { await ctx.api.shareLessonDeck(cid, s.num, e.target.checked); toast(e.target.checked ? 'המצגת משותפת עם המתמחים' : 'השיתוף הופסק'); }
        catch (err) { e.target.checked = !e.target.checked; toast('לא נשמר: ' + err.message); }
      });
    },
  };
}

// הטקסט של הפסקאות נטען מפרק ההכנה בזמן ההצגה. במצגת נשמרים רק מזהים ונתונים מצטברים
export async function hydrateDeck(ctx, deck, num) {
  if (!deck) return deck;
  const reading = deck.reading?.length ? await ctx.api.getSessionReading(num).catch(() => null) : null;
  const parts = Object.fromEntries((reading?.parts || []).map(p => [p.id, p]));
  deck.reading = (deck.reading || []).map(r => ({ ...r, b: parts[r.part]?.blocks?.[r.block], partTitle: parts[r.part]?.title })).filter(r => r.b);
  return deck;
}

// ---------- המסכים ----------
// לכל שאלה ארבעה מסכים: השאלה, התשובות במחזור, הפתרון, וחשוב לזכור עם המקור
export function deckSeq(deck) {
  const items = deck.items || [], reading = deck.reading || [];
  const ids = new Set(items.map(x => x.question_id));
  const free = reading.filter(r => !r.question_id || !ids.has(r.question_id));
  const seq = [{ kind: 'open', seg: 0 }];
  let seg = 1;
  if (free.length) { free.forEach(r => seq.push({ kind: 'read', r, seg })); seg++; }
  items.forEach((x, k) => {
    reading.filter(r => r.question_id === x.question_id).forEach(r => seq.push({ kind: 'read', r, seg, before: k }));
    ['q', 'dist', 'sol', 'rem'].forEach(part => {
      if (part === 'rem' && !x.solution?.remember && !x.quote) return;
      seq.push({ kind: part, item: x, k, seg });
    });
    seg++;
  });
  seq.push({ kind: 'sum', seg });
  return seq;
}
export function deckSegs(deck) {
  const items = deck.items || [], ids = new Set(items.map(x => x.question_id));
  const free = (deck.reading || []).filter(r => !r.question_id || !ids.has(r.question_id));
  const per = Math.max(5, Math.floor(80 / Math.max(1, items.length + (free.length ? 1 : 0))));
  return [{ title: 'פתיחה', min: 3 }, ...(free.length ? [{ title: 'בקריאה', min: Math.max(4, free.length * 3) }] : []),
    ...items.map((x, k) => ({ title: `שאלה ${k + 1}`, min: per })), { title: 'סיכום', min: 5 }];
}

function optsHtml(x, { dist = false, mark = false } = {}) {
  const top = x.dist.map((v, i) => [v, i]).filter(([, i]) => i !== x.correct).sort((a, b) => b[0] - a[0])[0];
  return `<div class="opts jit">${x.options.map((o, k) => {
    const sh = x.n ? x.dist[k] / x.n : 0;
    const cls = mark && k === x.correct ? 'correct' : mark && top?.[0] && k === top[1] ? 'tempt' : '';
    return `<div class="${cls}"><b>${LETTERS[k]}</b><span style="flex:1">${rich(o)}</span>${dist ? `<span class="share" aria-label="${P(sh)} בחרו בתשובה הזו"><i style="width:${Math.round(sh * 100)}%"></i><em>${P(sh)}</em></span>` : ''}</div>`;
  }).join('')}</div>`;
}

export function deckScreen(ctx, s, deck, x, reveal) {
  const it = x.item, total = deck.items.length, nr = deck.reading?.length || 0;
  const head = it ? `<div style="color:#A9B3C2;font-size:1.1rem">שאלה ${x.k + 1} מתוך ${total} · ${esc(topicName(ctx.topics, it.map_topic))}</div>` : '';
  switch (x.kind) {
    case 'open': return `<div class="xs" style="color:#A9B3C2;font-size:1.2rem">מפגש ${s.num}</div><h1>${bidi(s.title)}</h1>
      <p class="big" style="color:#CBD3DE">המפגש נבנה ממה שעשיתם לפני: ${[nr ? `${nr === 1 ? 'פסקה אחת' : `${nr} פסקאות`} מפרק ההכנה שהתעכבתם עליהן` : '', total ? `${total} שאלות שהמחזור התקשה בהן` : ''].filter(Boolean).join(', ו-')}${deck.readers ? `, לפי הקריאה של ${deck.readers}` : ''}${deck.answered ? `${deck.readers ? ' והתשובות של' : ', לפי התשובות של'} ${deck.answered}` : ''} מתמחים.</p>
      ${total ? '<p style="color:#A9B3C2">בכל שאלה: קודם עונים, אחר כך רואים איך ענה המחזור, ובסוף הפתרון.</p>' : ''}`;
    case 'read': {
      const r = x.r;
      return `<div style="color:#A9B3C2;font-size:1.1rem">בקריאה · ${bidi(r.partTitle || '')}</div>
        <h2 style="margin:0">כאן התעכבתם</h2>
        <div class="deck-read">${renderBlock(r.b)}</div>
        <div class="jit-stat">${readSignals(r).join(' · ')}</div>
        ${x.before != null ? `<div style="color:#A9B3C2">השאלה הבאה בודקת את זה.</div>` : ''}`;
    }
    case 'q': return `${head}<h2 class="deck-stem">${rich(it.stem)}</h2>${optsHtml(it)}<div style="color:#A9B3C2">מה הייתם עונים? ההצבעה לפני שממשיכים.</div>`;
    case 'dist': {
      const top = it.dist.map((v, i) => [v, i]).filter(([, i]) => i !== it.correct).sort((a, b) => b[0] - a[0])[0];
      const why = top?.[0] && it.distractor_rationale?.[top[1]];
      return `${head}<h2 class="deck-stem small-stem">${rich(it.stem)}</h2>${optsHtml(it, { dist: true, mark: reveal >= 1 })}
        <div class="jit-stat">${P(it.ok / Math.max(1, it.n))} מהמחזור ענו נכון${it.cw ? ` · ${P(it.cw / it.n)} טעו והיו בטוחים בתשובה` : ''} · ${it.n} מתמחים ענו</div>
        ${reveal >= 1 ? `<div class="big jit-why" style="max-width:62ch"><strong>התשובה הנכונה: ${LETTERS[it.correct]}'.</strong>${why ? ` הטעות הנפוצה הייתה ${LETTERS[top[1]]}': ${rich(why)}` : ''}</div>` : '<div style="color:#A9B3C2">רווח לחשיפת התשובה הנכונה</div>'}`;
    }
    case 'sol': {
      const steps = it.solution?.steps?.length ? it.solution.steps : [it.explanation];
      const dr = it.distractor_rationale || {};
      const others = Object.keys(dr).filter(k => Number(k) !== it.correct && dr[k]).sort();
      return `${head}<h2>פתרון: ${LETTERS[it.correct]}'. ${rich(it.options[it.correct])}</h2>
        <ol class="deck-steps">${steps.map((t, k) => `<li ${k > reveal ? 'style="visibility:hidden"' : ''}>${rich(t)}</li>`).join('')}</ol>
        ${reveal >= steps.length && others.length ? `<div class="deck-others"><strong>ולמה לא האחרות:</strong>${others.map(k => `<div><b>${LETTERS[k]}'</b> ${rich(dr[k])}</div>`).join('')}</div>` : ''}`;
    }
    case 'rem': return `${head}${it.solution?.remember ? `<div class="hy-line big" style="max-width:62ch"><strong>חשוב לזכור</strong><div>${rich(it.solution.remember)}</div></div>` : ''}
        ${it.quote ? `<div class="deck-src">${srcQuote(it.quote)}</div>` : ''}
        <div style="color:#A9B3C2;font-size:1rem">רפרנס: <bdi dir="ltr">${esc(it.source?.book || '')}${it.source?.chapter ? `, ${esc(it.source.chapter)}` : ''}</bdi></div>`;
    case 'sum': {
      const rem = deck.items.filter(i => i.solution?.remember);
      return `<h2>חשוב לזכור מהמפגש</h2>${rem.length ? `<ol class="deck-steps">${rem.map(i => `<li>${rich(i.solution.remember)}</li>`).join('')}</ol>` : `<p class="big">אפשר לחזור לפסקאות בפרק ההכנה ולשאלות של המפגש.</p>`}`;
    }
  }
  return '';
}
export function deckMaxReveal(x) {
  if (x.kind === 'dist') return 1;
  if (x.kind === 'sol') { const n = x.item.solution?.steps?.length || 1; const o = Object.keys(x.item.distractor_rationale || {}).length; return n - 1 + (o ? 1 : 0); }
  return 0;
}

// ---------- לשונית "המפגש" אצל המתמחים: המצגת כדף לקריאה, אחרי שהמרצה שיתף ----------
export async function residentDeckTab(ctx, s) {
  const deck = await hydrateDeck(ctx, await ctx.api.getLessonDeck(s.num).catch(() => null), s.num);
  if (!deck?.items?.length && !deck?.reading?.length) {
    return { body: `<div class="card empty stack">${icon('screen', 28)}<p>מצגת השיעור נבנית מהשאלות שהמחזור התקשה בהן, ותופיע כאן אחרי שהמרצה ישתף אותה.</p>
      <p class="small muted">בינתיים: קריאה בבית, ואחר כך 20 השאלות של המפגש. התשובות שלכם הן מה שקובע על מה המפגש יתעכב.</p></div>` };
  }
  const item = (x, k) => {
    const dr = x.distractor_rationale || {};
    const steps = x.solution?.steps?.length ? x.solution.steps : [x.explanation];
    return `<section class="card stack" aria-labelledby="dq-${k}">
      <div class="row between"><h2 id="dq-${k}" style="margin:0">שאלה ${k + 1}</h2><span class="xs muted">${esc(topicName(ctx.topics, x.map_topic))}</span></div>
      <div class="stem">${rich(x.stem)}</div>
      <div class="options">${x.options.map((o, i) => `<div class="opt ${i === x.correct ? 'correct' : ''}" style="cursor:default"><span class="letter">${LETTERS[i]}</span><span style="flex:1">${rich(o)}</span><span class="xs muted num">${P(x.n ? x.dist[i] / x.n : 0)}</span></div>`).join('')}</div>
      <p class="xs muted" style="margin:0">האחוזים: איך ענה המחזור (${x.n} מתמחים).</p>
      <h3>הפתרון</h3><ol class="small stack" style="gap:6px;margin:0">${steps.map(t => `<li>${rich(t)}</li>`).join('')}</ol>
      <div class="small muted stack" style="gap:2px">${Object.keys(dr).filter(i => Number(i) !== x.correct).sort().map(i => `<div><strong>${LETTERS[i]}'</strong> – ${rich(dr[i])}</div>`).join('')}</div>
      ${x.solution?.remember ? `<div class="remember"><strong>חשוב לזכור</strong><div>${rich(x.solution.remember)}</div></div>` : ''}
      ${x.quote ? srcQuote(x.quote) : ''}
    </section>`;
  };
  const ritem = r => `<section class="card stack"><div class="row between"><h2 style="margin:0">בקריאה: ${bidi(r.partTitle)}</h2><a class="small" href="#/session/${s.num}/prep/${esc(r.part)}">לחלק המלא</a></div>
      <div class="reading-body">${renderBlock(r.b)}</div><p class="xs muted" style="margin:0">${readSignals(r).filter(t => !t.endsWith('קראו')).join(' · ')}</p></section>`;
  return { body: `<section class="card stack" data-deckpage><h2>מצגת השיעור</h2><p class="small" style="margin:0">מה שהוצג במפגש, לחזרה בבית: ${[deck.reading.length ? `${deck.reading.length} פסקאות מפרק ההכנה שהמחזור התעכב עליהן` : '', deck.items.length ? `${deck.items.length} שאלות שהמחזור התקשה בהן, עם הפתרון בשלבים` : ''].filter(Boolean).join(', ו-')}.</p></section>${deck.reading.map(ritem).join('')}${deck.items.map(item).join('')}` };
}
