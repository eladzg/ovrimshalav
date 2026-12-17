// מצגת השיעור: נבנית מהשאלות של המפגש שהמחזור התקשה בהן, כשיש מספיק נתונים.
// לכל שאלה: השאלה, התפלגות התשובות במחזור, הפתרון בשלבים, ו"חשוב לזכור" עם המקור.
import { esc, rich, bidi, icon, toast, LETTERS } from '../ui.js';
import { srcQuote } from './blocks.js';
import { topicName } from './common.js';

const P = x => `${Math.round(x * 100)}%`;
const DEFAULT_N = 6;

// ---------- לשונית המרצה: הכרטיס של מצגת השיעור ----------
export async function deckCard(ctx, s) {
  const cid = await ctx.api.recordingCohort();
  if (!cid) return { html: '' };
  const c = await ctx.api.lessonCandidates(cid, s.num).catch(e => ({ error: e.message }));
  if (c.error) return { html: `<section class="card stack"><h2>מצגת השיעור</h2><p class="small muted" style="margin:0">לא הצלחנו לטעון את הנתונים: ${esc(c.error)}</p></section>` };
  const deck = c.deck;
  const withData = c.items.filter(x => x.n >= 3);
  const pre = new Set(deck?.ids || withData.slice(0, DEFAULT_N).map(x => x.question_id));
  const progress = Math.min(1, c.answered / Math.max(1, c.need));

  const intro = `<p class="small" style="margin:0">המצגת נבנית מהשאלות של המפגש שהמחזור התקשה בהן. לכל שאלה: השאלה, איך המחזור ענה, הפתרון בשלבים ו"חשוב לזכור" עם המקור.</p>`;
  const status = `<div class="stack" style="gap:6px">
      <div class="row between small"><span><strong>${c.answered} מתוך ${c.residents}</strong> מתמחים ענו על 5 שאלות של המפגש לפחות</span><span class="muted">נדרשים ${c.need}</span></div>
      <div class="progress" role="img" aria-label="${c.answered} מתוך ${c.need} הנדרשים"><span style="width:${Math.round(progress * 100)}%"></span></div></div>`;

  if (!c.ready) {
    return { html: `<section class="card stack" data-deckcard aria-labelledby="deck-h"><h2 id="deck-h">מצגת השיעור</h2>${intro}${status}
      <p class="small muted" style="margin:0">הכפתור ייפתח כשיענו מספיק מתמחים: לפחות ${c.need}${c.questions_with_data < 3 ? ', ולפחות 3 שאלות שענו עליהן 3 מתמחים' : ''}. אפשר להזכיר למתמחים לענות על השאלות לפני המפגש.</p>
      <button class="btn" disabled>${icon('screen', 18)} יצירת מצגת השיעור</button></section>` };
  }

  const row = x => {
    const wrong = x.n ? 1 - x.ok / x.n : 0;
    const top = x.dist.map((v, i) => [v, i]).filter(([, i]) => i !== x.correct).sort((a, b) => b[0] - a[0])[0];
    return `<li class="li" style="gap:10px;align-items:flex-start">
      <input type="checkbox" data-q="${esc(x.question_id)}" ${pre.has(x.question_id) ? 'checked' : ''} ${x.n < 3 ? 'disabled' : ''} aria-label="לכלול את שאלה ${x.ord}" style="margin-top:4px">
      <span style="flex:1;min-width:0"><span class="small" style="display:block">${x.ord}. ${rich(x.stem.length > 150 ? x.stem.slice(0, 150) + '…' : x.stem)}</span>
        <span class="xs muted">${x.n ? `${P(wrong)} טעו (${x.n} ענו)${x.cw ? ` · ${x.cw} טעו בביטחון מלא` : ''}${top?.[0] ? ` · הטעות הנפוצה: ${LETTERS[top[1]]}'` : ''}` : 'עוד אין מספיק תשובות'}</span></span></li>`;
  };
  return {
    html: `<section class="card stack" data-deckcard aria-labelledby="deck-h">
      <div class="row between" style="gap:10px;flex-wrap:wrap"><h2 id="deck-h" style="margin:0">מצגת השיעור</h2>
        ${deck ? `<span class="row" style="gap:8px"><a class="btn" href="#/present/${s.num}">${icon('screen', 18)} הצגת המצגת</a></span>` : ''}</div>
      ${intro}${status}
      ${deck ? `<p class="small" style="margin:0">המצגת נוצרה ב-${new Date(deck.created_at).toLocaleDateString('he-IL')}, לפי התשובות של ${deck.answered} מתמחים, עם ${deck.ids.length} שאלות. מאז ענו ${c.answered}.</p>
        <label class="row small" style="gap:8px"><input type="checkbox" data-share ${deck.shared ? 'checked' : ''}> לשתף את המצגת עם המתמחים של המחזור (בלשונית "המפגש")</label>` : ''}
      <details class="fold" ${deck ? '' : 'open'}><summary><span class="small">${deck ? 'בחירת שאלות ועדכון לפי הנתונים החדשים' : 'בחירת השאלות למצגת'}</span></summary>
        <div class="body stack" style="gap:8px">
          <p class="xs muted" style="margin:0">השאלות מסודרות מהקשה ביותר למחזור: שיעור הטעות, ועוד משקל לטעויות בביטחון מלא. ${deck ? '' : `מסומנות ${Math.min(DEFAULT_N, withData.length)} הראשונות.`} אפשר לבחור עד 12.</p>
          <ul class="list-box stack" style="list-style:none;margin:0;padding:0">${c.items.map(row).join('')}</ul>
          <div class="row" style="gap:8px"><button class="btn" data-make>${icon('screen', 18)} ${deck ? 'עדכון המצגת' : 'יצירת מצגת השיעור'}</button><span class="xs muted" data-count></span></div>
        </div></details></section>`,
    mount(root) {
      const card = root.querySelector('[data-deckcard]'); if (!card) return;
      const boxes = [...card.querySelectorAll('[data-q]')];
      const count = () => { const n = boxes.filter(b => b.checked).length; const el = card.querySelector('[data-count]'); if (el) el.textContent = `${n} שאלות נבחרו`; return n; };
      boxes.forEach(b => b.addEventListener('change', count)); count();
      card.querySelector('[data-make]')?.addEventListener('click', async e => {
        const ids = boxes.filter(b => b.checked).map(b => b.dataset.q);
        if (!ids.length || ids.length > 12) { toast('בחרו בין שאלה אחת ל-12 שאלות'); return; }
        e.target.disabled = true;
        try { await ctx.api.saveLessonDeck(cid, s.num, ids); toast(deck ? 'המצגת עודכנה' : 'המצגת נוצרה'); ctx.go(`present/${s.num}`); }
        catch (err) { e.target.disabled = false; toast(err.message === 'not_ready' ? 'עוד אין מספיק תשובות' : 'לא נוצרה: ' + err.message); }
      });
      card.querySelector('[data-share]')?.addEventListener('change', async e => {
        try { await ctx.api.shareLessonDeck(cid, s.num, e.target.checked); toast(e.target.checked ? 'המצגת משותפת עם המתמחים' : 'השיתוף הופסק'); }
        catch (err) { e.target.checked = !e.target.checked; toast('לא נשמר: ' + err.message); }
      });
    },
  };
}

// ---------- המסכים ----------
// לכל שאלה ארבעה מסכים: השאלה, התשובות במחזור, הפתרון, וחשוב לזכור עם המקור
export function deckSeq(deck) {
  const seq = [{ kind: 'open', seg: 0 }];
  deck.items.forEach((x, k) => ['q', 'dist', 'sol', 'rem'].forEach(part => {
    if (part === 'rem' && !x.solution?.remember && !x.quote) return;
    seq.push({ kind: part, item: x, k, seg: k + 1 });
  }));
  seq.push({ kind: 'sum', seg: deck.items.length + 1 });
  return seq;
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
  const it = x.item, total = deck.items.length;
  const head = it ? `<div style="color:#A9B3C2;font-size:1.1rem">שאלה ${x.k + 1} מתוך ${total} · ${esc(topicName(ctx.topics, it.map_topic))}</div>` : '';
  switch (x.kind) {
    case 'open': return `<div class="xs" style="color:#A9B3C2;font-size:1.2rem">מפגש ${s.num}</div><h1>${bidi(s.title)}</h1>
      <p class="big" style="color:#CBD3DE">${total} שאלות שהמחזור התקשה בהן, לפי התשובות של ${deck.answered} מתמחים. בכל שאלה: קודם עונים, אחר כך רואים איך ענה המחזור, ובסוף הפתרון.</p>`;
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
      return `<h2>חשוב לזכור מהמפגש</h2>${rem.length ? `<ol class="deck-steps">${rem.map(i => `<li>${rich(i.solution.remember)}</li>`).join('')}</ol>` : `<p class="big">${deck.items.length} שאלות. אפשר לחזור לכל אחת מהן בשאלות של המפגש.</p>`}`;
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
  const deck = await ctx.api.getLessonDeck(s.num).catch(() => null);
  if (!deck?.items?.length) {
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
  return { body: `<section class="card stack" data-deckpage><h2>מצגת השיעור</h2><p class="small" style="margin:0">${deck.items.length} השאלות שהמחזור התקשה בהן, עם הפתרון בשלבים. מה שהוצג במפגש, לחזרה בבית.</p></section>${deck.items.map(item).join('')}` };
}
