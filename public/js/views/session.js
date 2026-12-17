import { sessionWhen, joinButton } from './calendar.js';
import { esc, bidi, rich, icon, constellation, toast, pct, LETTERS } from '../ui.js';
import { renderBlocks, wireBlocks } from './blocks.js';
import { markLearned, fmtShort } from './common.js';
import { readingTab } from './reading.js';
import { deckTab } from './deck.js';

const TABS = [['prep', '1. הכנה בבית'], ['practice', '2. שאלות'], ['listen', '3. פודקאסט'], ['learn', '4. המפגש'], ['discussion', '5. מקרים לדיון'], ['recording', '6. הקלטה'], ['lecturer', 'למרצה']];

export default async function sessionView(ctx, r) {
  const num = Number(r.params[0]);
  const tab = r.params[1] || 'prep';
  const sessions = ctx.sessions.length ? ctx.sessions : (ctx.sessions = await ctx.api.getSessions());
  const s = sessions.find(x => x.num === num);
  if (!s) { ctx.go('sessions'); return null; }
  const staff = ctx.isStaff();
  const tabs = TABS.filter(([k]) => k !== 'lecturer' || staff);

  const head = `
    <section class="banner" style="--accent:${esc(s.accent)};min-height:130px">
      <span class="accent-bar"></span>${constellation(num)}
      <div class="meta">מפגש ${num} · ${sessionWhen(s)}</div>
      <h1>${bidi(s.title)}</h1>
      ${joinButton(s, ctx) ? `<div class="row">${joinButton(s, ctx)}</div>` : ''}
    </section>
    <nav class="tabs" aria-label="שלבי המפגש">${tabs.map(([k, l]) =>
      `<a href="#/session/${num}/${k}" ${k === tab ? 'aria-current="page"' : ''}>${l}</a>`).join('')}
      ${staff ? `<a href="#/present/${num}" style="color:var(--blue)">${icon('screen', 18)}&nbsp;הצגת השיעור</a>` : ''}</nav>`;

  if (!s.accessible) {
    return { active: 'sessions', title: `מפגש ${num}`, main: head + `<div class="card empty">${icon('lock', 28)}<p>החומר ייפתח לקראת המפגש. רוצים לקבל אותו מוקדם יותר? אפשר לבקש מהמרצה.</p></div>` };
  }
  const content = await ctx.api.getSessionContent(num);
  if (!content) {
    return { active: 'sessions', title: `מפגש ${num}`, main: head + `<div class="card empty">החומר של המפגש הזה עוד בהכנה.</div>` };
  }

  let body = '', mount = () => {};
  if (tab === 'prep') ({ body, mount } = await readingTab(ctx, s, r.params[2] && decodeURIComponent(r.params[2]), r.query.get('b')));
  else if (tab === 'learn') {
    // מפגשים עם שקפים מוכנים (מפגש 1) מציגים אותם. בשאר, מצגת השיעור נבנית מנתוני המחזור ומשותפת בידי המרצה
    if (content.learn?.sections?.length) ({ body, mount } = deckTab(ctx, s, content.learn, r.query.get('view'), r.query.get('s')));
    else ({ body, mount } = await (await import('./lessondeck.js')).residentDeckTab(ctx, s));
  }
  else if (tab === 'practice') ({ body, mount } = await practiceTab(ctx, s));
  else if (tab === 'listen') ({ body, mount } = await (await import('./podcast.js')).podcastTab(ctx, s));
  else if (tab === 'discussion') ({ body, mount } = discussionTab(content.discussion));
  else if (tab === 'recording') ({ body, mount } = await (await import('./recordings.js')).recordingTab(ctx, s));
  else if (tab === 'lecturer' && staff) {
    const lect = await ctx.api.getSessionLecturer(num);
    ({ body, mount } = lecturerTab(lect, s));
    // מפגש עם שקפים מוכנים (מפגש 1) שומר את שקפי החיזוק. בשאר, מצגת השיעור היא המצגת היחידה, והיא כבר בנויה מהשאלות הקשות
    const prebuilt = !!lect?.screens?.length;
    const dk = prebuilt ? { html: '' } : await (await import('./lessondeck.js')).deckCard(ctx, s).catch(() => ({ html: '' }));
    // הסקירה לפני המפגש מחושבת מנתוני השימוש וזה לוקח זמן: הלשונית נפתחת מיד, והסקירה נכנסת כשהיא מוכנה
    body = dk.html + '<div data-brief></div>' + body;
    mount = root => { dk.mount?.(root); return import('./usage.js').then(({ lecturerBrief }) => lecturerBrief(ctx, s, { jit: prebuilt })).then(h => {
      const el = root.querySelector('[data-brief]'); if (!el) return;
      if (h) el.outerHTML = h; else el.remove();
    }).catch(() => root.querySelector('[data-brief]')?.remove()); };
  }

  // שאלה חופשית על החומר של המפגש הזה (כשיש פרק קריאה)
  const drawer = s.built !== false && (ctx.cfg?.askEnabled !== false) ? (await import('./ask.js')).askDrawer(ctx, s) : null;
  return {
    active: 'sessions', title: `מפגש ${num}`,
    main: `<div style="--accent:${esc(s.accent)}" class="stack lg">${head}${body}</div>${drawer?.html ?? ''}`,
    mount(root) { mount?.(root); drawer?.mount(root); },
  };
}

async function practiceTab(ctx, s) {
  const sum = await ctx.api.summary();
  const st = sum.sessions.find(x => x.num === s.num);
  const body = `<section class="card stack">
      <h2>20 שאלות בסגנון הבחינה</h2>
      <p>עונים עליהן אחרי הקריאה בבית ולפני המפגש, כדי להגיע למפגש עם מה שעוד לא ברור. שאלה אחת בכל פעם, ואחרי כל תשובה מופיע אם צדקת ולמה. שאלה שטעית בה תחזור אליך אוטומטית בימים הקרובים.</p>
      ${st ? `<div class="row"><span class="chip num">ענית על ${st.answered} מתוך 20</span><span class="chip ${pct(st.correct, st.answered) >= 65 ? 'ok' : 'bad'} num">${pct(st.correct, st.answered)}% תשובות נכונות</span></div>` : ''}
      <div class="row"><button class="btn" data-start>${st ? 'לענות שוב מההתחלה' : 'להתחיל'} ${icon('play', 16)}</button></div>
    </section>`;
  return {
    body,
    mount(root) {
      root.querySelector('[data-start]').onclick = async (e) => {
        e.target.disabled = true;
        try { const a = await ctx.api.startAttempt('session', s.num); ctx.go('quiz/' + a.id); }
        catch (err) { toast('לא הצלחתי להתחיל: ' + err.message); e.target.disabled = false; }
      };
    },
  };
}

function discussionTab(d = {}) {
  const cases = (d.cases || []).map((c, ci) => `<section class="card stack" data-case>
      <div class="row between"><h2>${bidi(c.title)}</h2>${c.basis ? `<span class="xs muted">${bidi(c.basis)}</span>` : ''}</div>
      ${c.stages.map((st, si) => `<div class="case-stage ${si ? 'hidden' : ''}" data-stage="${si}">
        <span class="stage-n">שלב ${si + 1} מתוך ${c.stages.length}</span>
        <div>${rich(st.text)}</div>
        ${st.question ? `<div class="alert"><strong>שאלה לדיון:</strong> ${rich(st.question)}</div>` : ''}
        ${st.reveal ? `<details class="fold"><summary><span class="small">התשובה (לפתוח אחרי הדיון)</span></summary><div class="body small">${rich(st.reveal)}</div></details>` : ''}
      </div>`).join('')}
      ${c.stages.length > 1 ? `<button class="btn secondary" data-next style="align-self:flex-start">להמשך המקרה</button>` : ''}
    </section>`).join('');
  const dilemma = d.dilemma ? `<section class="card stack"><div class="row between"><h2>${bidi(d.dilemma.title)}</h2><span class="chip">דילמה</span></div>
      <div>${rich(d.dilemma.text)}</div>
      ${d.dilemma.questions ? `<ol>${d.dilemma.questions.map(q => `<li>${rich(q)}</li>`).join('')}</ol>` : ''}
      ${(d.dilemma.law || []).map(l => `<div class="small">${bidi(l)}</div>`).join('')}
      ${d.dilemma.discussion ? `<details class="fold"><summary><span class="small">לסיכום הדיון</span></summary><div class="body small">${rich(d.dilemma.discussion)}</div></details>` : ''}</section>` : '';
  const issues = d.issues?.length ? `<section class="card stack"><h2>שאלות פתוחות לדיון</h2><ul class="stack">${d.issues.map(i => `<li>${rich(i)}</li>`).join('')}</ul></section>` : '';
  return {
    body: cases + dilemma + issues || '<div class="card empty">חומרי הדיון בהכנה.</div>',
    mount(root) {
      root.querySelectorAll('[data-case]').forEach(c => {
        const btn = c.querySelector('[data-next]'); if (!btn) return;
        btn.onclick = () => {
          const hidden = c.querySelector('.case-stage.hidden');
          if (hidden) { hidden.classList.remove('hidden'); hidden.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
          if (!c.querySelector('.case-stage.hidden')) btn.remove();
        };
      });
    },
  };
}

function lecturerTab(l, s) {
  if (!l) return { body: '<div class="card empty">חומרי המרצה בהכנה.</div>' };
  const total = (l.plan || []).reduce((a, p) => a + p.min, 0);
  return {
    body: `
    <section class="card stack"><div class="row between"><h2>מטרות למידה</h2>${l.screens?.length ? `<a class="btn" href="#/present/${s.num}">${icon('screen', 18)} הצגת השיעור במסך מלא</a>` : ''}</div>
      <ol>${(l.objectives || []).map(o => `<li>${rich(o)}</li>`).join('')}</ol></section>
    ${l.plan?.length ? `<section class="card stack"><h2>תוכנית השיעור · ${total} דקות</h2>
      <div class="table-wrap"><table class="data"><thead><tr><th>דקות</th><th>חלק</th><th>מה עושים</th><th>מסכים</th></tr></thead><tbody>
      ${(l.plan || []).map(p => `<tr><td class="num">${p.min}</td><td><strong>${bidi(p.title)}</strong></td><td class="small">${rich(p.what || '')}</td><td class="xs muted">${(p.screens || []).length}</td></tr>`).join('')}
      </tbody></table></div></section>` : ''}
    ${l.pitfalls?.length ? `<section class="card stack"><h2>טעויות נפוצות של מתמחים</h2><ul>${l.pitfalls.map(p => `<li>${rich(p)}</li>`).join('')}</ul></section>` : ''}
    ${l.checks?.length ? `<section class="card stack"><h2>שאלות לשאול את הכיתה</h2>
      ${(l.checks || []).map((c, i) => `<details class="fold"><summary><span>${i + 1}. ${rich(c.q)}</span></summary><div class="body small">
        <ol type="1" style="list-style:none;padding:0">${c.options.map((o, k) => `<li>${LETTERS[k]}. ${rich(o)}${k === c.answer ? ' <span class="chip ok">נכון</span>' : ''}</li>`).join('')}</ol>
        <div>${rich(c.explain)}</div></div></details>`).join('')}</section>` : ''}
    ${l.screens?.length ? `<section class="card stack"><h2>מה להגיד בכל מסך</h2>
      ${l.screens.map((x, i) => `<div class="stack" style="gap:4px;border-bottom:1px solid var(--line);padding-bottom:10px"><strong>${i + 1}. ${bidi(x.title || x.q || '')}</strong><div class="small">${rich(x.notes || '')}</div></div>`).join('')}</section>` : ''}`,
  };
}
