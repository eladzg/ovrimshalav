// "הכנה בבית": פרק הקריאה המלא לפני המפגש. חלק אחד בכל פעם, עם תוכן עניינים והתקדמות שנשמרת.
import { esc, bidi, icon, toast, icdAttr } from '../ui.js';
import { renderBlocks, wireBlocks } from './blocks.js';
import { markLearned } from './common.js';
import { trackReading } from '../analytics.js';
import { setLast } from '../last.js';
import { ttsBar, mountTts } from '../tts.js';

// המקום האחרון בקריאה: נשמר בדפדפן בזמן הגלילה, ומושווה למדידת הקריאה בשרת (כדי להמשיך גם ממכשיר אחר)
const POS_KEY = n => 'stagea-pos-' + n;
function readPos(n) { try { return JSON.parse(localStorage.getItem(POS_KEY(n)) || 'null'); } catch { return null; } }
async function lastPosition(ctx, num, parts) {
  const local = readPos(num);
  let server = null;
  try {
    const ev = (await ctx.api.getEvents({ num, kinds: ['read'], user: ctx.api.uid })).filter(e => e.data?.depth >= 0 && e.part);
    const e = ev.sort((a, b) => (a.at < b.at ? 1 : -1))[0];
    if (e) server = { part: e.part, b: e.data.depth, at: e.at };
  } catch { /* בלי חיבור: רק מה שבדפדפן */ }
  const ok = x => x && parts.some(p => p.id === x.part);
  // מדידת השרת נשלחת רגע אחרי היציאה מהעמוד, ולכן היא גוברת רק כשהיא חדשה בהרבה (קריאה ממכשיר אחר)
  if (ok(local) && (!ok(server) || new Date(server.at) - new Date(local.at) < 3 * 60000)) return local;
  return ok(server) ? server : null;
}

const hours = m => m < 60 ? `${m} דקות` : (m % 60 < 8 ? `כ-${Math.round(m / 60)} שעות` : `כ-${Math.floor(m / 60)} שעות ו-${m % 60} דקות`);

export async function readingTab(ctx, s, partId, focusB = null) {
  const reading = await ctx.api.getSessionReading(s.num).catch(() => null);
  if (!reading?.parts?.length) {
    return { body: `<div class="card empty">${icon('book', 28)}<p>פרק הקריאה למפגש הזה עוד בהכנה. בינתיים אפשר לעבור על <a href="#/session/${s.num}/learn">החומר של המפגש</a>.</p></div>` };
  }
  const parts = reading.parts;
  const all = partId === 'all';
  if (all) partId = null;
  let done = await ctx.api.getReadingProgress(s.num).catch(() => new Set());
  const firstUnread = parts.find(p => !done.has(p.id)) || parts[0];
  const idx = Math.max(0, parts.findIndex(p => p.id === (partId || firstUnread.id)));
  const part = parts[idx];
  const left = parts.filter(p => !done.has(p.id)).reduce((a, p) => a + p.minutes, 0);
  const url = id => `#/session/${s.num}/prep/${id}`;
  const pos = !partId && !all && done.size < parts.length ? await lastPosition(ctx, s.num, parts) : null;
  const resumeHref = pos ? `${url(pos.part)}?b=${Number(pos.b) || 0}` : url(firstUnread.id);
  const markBtn = p => `<button class="btn ${done.has(p.id) ? 'secondary' : ''}" data-markread="${esc(p.id)}" aria-pressed="${done.has(p.id)}">${done.has(p.id) ? `${icon('check', 16)} סימנת שקראת` : 'סיימתי את החלק הזה'}</button>`;

  const head = `<section class="card reading-head">
      <div class="stack" style="gap:6px">
        <h2>קריאה לפני המפגש</h2>
        <p class="small" style="margin:0">${esc(reading.intro || '')}</p>
        <p class="xs muted" style="margin:0">${parts.length} חלקים · ${hours(reading.minutes)} קריאה בסך הכול</p>
      </div>
      <div class="reading-meter">
        <div class="row between small"><span data-count>קראת ${done.size} מתוך ${parts.length} חלקים</span><span class="muted" data-left>${left ? `נשארו ${hours(left)}` : 'סיימת את כל הפרק'}</span></div>
        <div class="progress" aria-hidden="true"><span data-bar style="width:${Math.round(100 * done.size / parts.length)}%"></span></div>
        ${!partId && !all && (done.size || pos) && done.size < parts.length ? `<a class="btn secondary" href="${resumeHref}" style="align-self:flex-start">להמשיך מאיפה שעצרתי</a>` : ''}
      </div>
    </section>`;

  const toc = `<details class="card reading-toc" open data-toc>
      <summary><span>תוכן הפרק</span><span class="xs muted">${all ? 'הכול ברצף' : `חלק ${idx + 1} מתוך ${parts.length}`}</span></summary>
      <ol>${parts.map((p, k) => `<li><a href="${url(p.id)}" ${!all && k === idx ? 'aria-current="page"' : ''} data-part="${esc(p.id)}">
        <span class="mark ${done.has(p.id) ? 'done' : ''}" aria-hidden="true">${done.has(p.id) ? icon('check', 14) : k + 1}</span>
        <span class="t">${bidi(p.title)}</span><span class="m num">${p.minutes}′</span>
        <span class="sr-only">${done.has(p.id) ? 'נקרא' : 'לא נקרא'}, ${p.minutes} דקות</span></a></li>`).join('')}</ol>
      <div class="reading-mode">${all
        ? `<a class="btn ghost" href="${url(firstUnread.id)}">${icon('book', 16)} חלק אחד בכל פעם</a>`
        : `<a class="btn ghost" href="${url('all')}" data-allmode>${icon('book', 16)} לקרוא את כל הפרק ברצף</a><span class="xs muted">כל ${parts.length} החלקים בעמוד אחד ארוך</span>`}</div>
      <details class="srcs"><summary class="xs">המקורות של הפרק</summary><ul class="xs">${(reading.sources || []).map(x => `<li>${bidi(x)}</li>`).join('')}</ul></details>
    </details>`;

  const prev = parts[idx - 1], next = parts[idx + 1];
  const article = `<article class="card learn reading-body" id="reading-part" data-apart="${esc(part.id)}">
      <div class="xs muted">חלק ${idx + 1} מתוך ${parts.length} · כ-${part.minutes} דקות קריאה</div>
      <h2 class="part-title">${bidi(part.title)}</h2>
      ${part.source ? `<div class="src" style="margin-top:-4px">${bidi(part.source)}</div>` : ''}
      ${ttsBar()}
      ${idx === 0 ? `<p class="small muted legend"><span class="chip hy">חשוב לבחינה</span> נשאל הרבה בבחינות · <span class="chip verify">לאימות</span> עוד לא נבדק מול המקור · בסוף כל חלק יש שאלות קצרות לבדיקה עצמית</p>` : ''}
      ${renderBlocks(part.blocks, { tag: true })}
      ${icdAttr(part.blocks)}
      <footer class="reading-foot">
        ${prev ? `<a class="btn ghost" href="${url(prev.id)}">${icon('chevron-right', 16)} הקודם</a>` : '<span></span>'}
        ${markBtn(part)}
        ${next ? `<a class="btn ghost" href="${url(next.id)}">הבא ${icon('chevron-left', 16)}</a>` : `<a class="btn ghost" href="#/session/${s.num}/practice">לשאלות ${icon('chevron-left', 16)}</a>`}
      </footer>
    </article>`;

  const legend = `<p class="small muted legend"><span class="chip hy">חשוב לבחינה</span> נשאל הרבה בבחינות · <span class="chip verify">לאימות</span> עוד לא נבדק מול המקור · בסוף כל חלק יש שאלות קצרות לבדיקה עצמית</p>`;
  const longArticle = `<article class="card learn reading-body reading-all" id="reading-part">
      ${legend}
      ${ttsBar()}
      ${parts.map((p, k) => `<section class="reading-sec" id="part-${esc(p.id)}" data-sec="${esc(p.id)}" data-apart="${esc(p.id)}">
        <div class="xs muted">חלק ${k + 1} מתוך ${parts.length} · כ-${p.minutes} דקות קריאה</div>
        <h2 class="part-title">${bidi(p.title)}</h2>
        ${p.source ? `<div class="src" style="margin-top:-4px">${bidi(p.source)}</div>` : ''}
        ${renderBlocks(p.blocks, { tag: true })}
        ${icdAttr(p.blocks)}
        <div class="reading-foot">${markBtn(p)}<span class="xs muted">${k + 1 < parts.length ? 'הסימון נשמר, והקריאה ממשיכה כאן למטה' : ''}</span></div>
      </section>`).join('')}
      <footer class="reading-foot"><span class="small muted">זה סוף הפרק.</span><a class="btn" href="#/session/${s.num}/practice">לשאלות ${icon('play', 16)}</a></footer>
    </article>`;

  return {
    body: `<div class="reading stack lg">${head}<div class="reading-grid">${toc}${all ? longArticle : article}</div></div>`,
    mount(root) {
      wireBlocks(root);
      trackReading(root, s.num);
      // הקראה בקול: בסוף חלק ממשיכים לבא אחריו (בעמוד הרציף פשוט ממשיכים בגלילה)
      const TTS_NEXT = 'stagea-tts-next';
      const auto = !all && sessionStorage.getItem(TTS_NEXT) === part.id; sessionStorage.removeItem(TTS_NEXT);
      mountTts(root.querySelector('#reading-part'), { autoStart: auto, onEnd: all ? null : () => { if (next) { sessionStorage.setItem(TTS_NEXT, next.id); ctx.go(`session/${s.num}/prep/${next.id}`); } } });
      // שמירת המקום: הפסקה שחוצה את השליש העליון של המסך
      let tPos = 0;
      const onScroll = () => {
        if (!document.body.contains(root.querySelector('.reading'))) return window.removeEventListener('scroll', onScroll);
        if (Date.now() - tPos < 700) return; tPos = Date.now();
        const line = innerHeight * 0.3; let hit = null;
        for (const el of root.querySelectorAll('[data-apart] [data-b]')) { if (el.getBoundingClientRect().top <= line) hit = el; else break; }
        if (!hit) return;
        const pid = hit.closest('[data-apart]').dataset.apart, b = Number(hit.dataset.b);
        try { localStorage.setItem(POS_KEY(s.num), JSON.stringify({ part: pid, b, at: new Date().toISOString() })); } catch { /* */ }
        setLast({ kind: 'read', num: s.num, href: `${url(pid)}?b=${b}`, label: `קריאה לפני מפגש ${s.num}`, sub: parts.find(p => p.id === pid)?.title || '' });
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      const tocEl = root.querySelector('[data-toc]');
      if (window.matchMedia('(max-width: 1023px)').matches) tocEl.open = false;
      if (partId) setTimeout(() => {
        const b = focusB != null && root.querySelector(`#reading-part [data-b="${Number(focusB)}"]`);
        if (b) { b.scrollIntoView({ block: 'center' }); b.classList.add('flash'); }
        else root.querySelector('#reading-part')?.scrollIntoView({ block: 'start' });
      }, 0);
      const save = async (btn, id) => {
        const on = !done.has(id);
        btn.disabled = true;
        try { await ctx.api.setReadingPart(s.num, id, on); }
        catch (e) { toast('לא הצלחתי לשמור. כדאי לבדוק את החיבור ולנסות שוב.'); btn.disabled = false; return null; }
        on ? done.add(id) : done.delete(id);
        if (done.size === parts.length) { markLearned(s.num); toast('סיימת את כל פרק הקריאה. עכשיו 20 השאלות, לפני המפגש.'); }
        return on;
      };
      if (all) {
        // תוכן העניינים גולל לחלק בתוך העמוד, בלי לצאת ממצב הרצף
        root.querySelectorAll('[data-toc] [data-part]').forEach(a => a.onclick = e => {
          e.preventDefault();
          root.querySelector(`#part-${CSS.escape(a.dataset.part)}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
          if (window.matchMedia('(max-width: 1023px)').matches) tocEl.open = false;
        });
        const refresh = () => {
          const pct = Math.round(100 * done.size / parts.length);
          const left = parts.filter(p => !done.has(p.id)).reduce((a, p) => a + p.minutes, 0);
          root.querySelector('[data-count]').textContent = `קראת ${done.size} מתוך ${parts.length} חלקים`;
          root.querySelector('[data-left]').textContent = left ? `נשארו ${hours(left)}` : 'סיימת את כל הפרק';
          root.querySelector('[data-bar]').style.width = pct + '%';
          parts.forEach((p, k) => {
            const m = root.querySelector(`[data-toc] [data-part="${CSS.escape(p.id)}"] .mark`);
            if (m) { m.classList.toggle('done', done.has(p.id)); m.innerHTML = done.has(p.id) ? icon('check', 14) : String(k + 1); }
          });
        };
        root.querySelectorAll('[data-markread]').forEach(btn => btn.onclick = async () => {
          const id = btn.dataset.markread;
          const on = await save(btn, id);
          if (on === null) return;
          btn.disabled = false;
          btn.classList.toggle('secondary', on);
          btn.setAttribute('aria-pressed', on);
          btn.innerHTML = on ? `${icon('check', 16)} סימנת שקראת` : 'סיימתי את החלק הזה';
          refresh();
        });
        // הדגשת החלק הנוכחי בתוכן העניינים בזמן הגלילה
        if ('IntersectionObserver' in window) {
          const io = new IntersectionObserver(es => es.forEach(en => {
            if (!en.isIntersecting) return;
            root.querySelectorAll('[data-toc] [data-part]').forEach(a => a.dataset.part === en.target.dataset.sec ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
          }), { rootMargin: '-15% 0px -75% 0px' });
          root.querySelectorAll('[data-sec]').forEach(x => io.observe(x));
        }
        return;
      }
      const btn = root.querySelector("[data-markread]");
      btn.onclick = async () => {
        const on = await save(btn, part.id);
        if (on === null) return;
        if (on && next) { ctx.go(`session/${s.num}/prep/${next.id}`); return; }
        if (on && !next && done.size === parts.length) { ctx.go(`session/${s.num}/practice`); return; }
        ctx.go(`session/${s.num}/prep/${part.id}`);
      };
    },
  };
}
