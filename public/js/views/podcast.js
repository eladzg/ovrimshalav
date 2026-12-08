// לשונית "פודקאסט": האזנה לפני המפגש. נגן משלנו (בלי הנגן של הדפדפן), עם המשך מהמקום שבו עצרו,
// מהירות, דילוג 15 שניות, ושליטה ממסך הנעילה בטלפון.
// הקבצים יושבים באתר עצמו (public/audio), והרשימה ב-public/audio/podcasts.json.
import { esc, bidi, icon } from '../ui.js';
import { addFlusher, track } from '../analytics.js';
import { setLast, clearLast } from '../last.js';

const SPEEDS = [1, 1.25, 1.5, 1.75, 2];
const KEY = n => 'stagea-pod-' + n;
const fmt = s => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const iso = t => `⁦${t}⁩`;      // זמן בתוך טקסט עברי: בידוד LTR

let listCache = null;
export async function getPodcasts() {
  if (listCache) return listCache;
  try { listCache = await (await fetch('audio/podcasts.json', { cache: 'no-cache' })).json(); } catch { listCache = {}; }
  return listCache;
}

export async function podcastTab(ctx, s) {
  const pods = await getPodcasts();
  const pod = pods[s.num];
  const nextLink = `<a class="btn secondary" href="#/session/${s.num}/learn">למפגש ${icon('play', 16)}</a>`;
  if (!pod) {
    return { body: `<div class="card empty stack" style="align-items:center"><p>הפודקאסט של המפגש הזה עוד לא מוכן.</p>${nextLink}</div>` };
  }
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY(s.num)) || '{}'); } catch { /* */ }
  const min = Math.round(pod.sec / 60);
  return {
    body: `
    <section class="card stack pod" aria-labelledby="pod-h">
      <div class="pod-head">
        <span class="pod-art" aria-hidden="true">${icon('headphones', 28)}</span>
        <div><div class="xs muted">פודקאסט לשמיעה לפני המפגש · ${min} דקות</div>
          <h2 id="pod-h" style="margin:2px 0 0">${bidi(pod.title)}</h2></div>
        ${saved.done ? `<span class="chip ok">${icon('check', 14)} הושלם</span>` : ''}
      </div>
      <audio preload="metadata" src="${esc(pod.file)}"></audio>
      <div class="pod-bar">
        <input type="range" min="0" max="${pod.sec}" step="1" value="${Math.floor(saved.pos || 0)}" data-seek aria-label="מיקום בפודקאסט">
        <div class="row between xs muted num"><span data-cur>${iso(fmt(saved.pos))}</span><span data-left>${iso('-' + fmt(pod.sec - (saved.pos || 0)))}</span></div>
      </div>
      <div class="pod-ctl">
        <button class="btn ghost" data-skip="-15" aria-label="15 שניות אחורה">${icon('chevron-right', 18)} 15</button>
        <button class="pod-play" data-play aria-label="נגינה">${icon('play', 28)}</button>
        <button class="btn ghost" data-skip="15" aria-label="15 שניות קדימה">15 ${icon('chevron-left', 18)}</button>
      </div>
      <div class="row between">
        <button class="chip gray pod-speed" data-speed>מהירות ${iso((saved.rate || 1) + '×')}</button>
        <span class="xs muted">${saved.pos > 30 && !saved.done ? `ממשיכים מ-${iso(fmt(saved.pos))}` : 'אפשר לשמוע גם במסך נעול'}</span>
      </div>
    </section>
    ${pod.transcript ? `<details class="card pod-tr" data-tr><summary>תמליל הפודקאסט</summary><div class="stack small" data-tr-body style="margin-top:10px">טוען…</div></details>`
      : `<p class="xs muted" style="margin:0">לפודקאסט עוד אין תמליל. אותו חומר מופיע בכתב <a href="#/session/${s.num}/prep">בפרק ההכנה</a>.</p>`}
    <div class="row" style="justify-content:flex-end">${nextLink}</div>`,
    mount(root) {
      root.querySelector('[data-tr]')?.addEventListener('toggle', async e => {
        const b = root.querySelector('[data-tr-body]'); if (!e.target.open || b.dataset.done) return;
        try { const t = await (await fetch(pod.transcript)).text(); b.innerHTML = t.split(/\n\s*\n/).map(x => `<p style="margin:0">${esc(x.trim())}</p>`).join(''); b.dataset.done = 1; }
        catch { b.textContent = 'לא הצלחנו לטעון את התמליל.'; }
      });
      const a = root.querySelector('audio'), seek = root.querySelector('[data-seek]'), play = root.querySelector('[data-play]');
      const cur = root.querySelector('[data-cur]'), left = root.querySelector('[data-left]'), sp = root.querySelector('[data-speed]');
      let st = { pos: 0, rate: 1, done: false, ...saved };
      const save = () => {
        localStorage.setItem(KEY(s.num), JSON.stringify(st));
        if (st.done) clearLast(`#/session/${s.num}/listen`);
        else if (st.pos > 5) setLast({ kind: 'listen', num: s.num, href: `#/session/${s.num}/listen`, label: `הפודקאסט של מפגש ${s.num}`, sub: `עצרתם ב-${fmt(st.pos)} מתוך ${fmt(pod.sec)}` }, { force: true });
      };
      a.playbackRate = st.rate;
      a.addEventListener('loadedmetadata', () => { if (st.pos && st.pos < a.duration - 5) a.currentTime = st.pos; seek.max = Math.floor(a.duration); });
      const icoPlay = () => { play.innerHTML = icon(a.paused ? 'play' : 'pause', 28); play.setAttribute('aria-label', a.paused ? 'נגינה' : 'השהיה'); };
      play.onclick = () => (a.paused ? a.play() : a.pause());
      a.addEventListener('play', icoPlay); a.addEventListener('pause', () => { icoPlay(); save(); });
      root.querySelectorAll('[data-skip]').forEach(b => b.onclick = () => { a.currentTime = Math.max(0, Math.min(a.duration || pod.sec, a.currentTime + Number(b.dataset.skip))); });
      seek.oninput = () => { a.currentTime = Number(seek.value); };
      sp.onclick = () => { st.rate = SPEEDS[(SPEEDS.indexOf(st.rate) + 1) % SPEEDS.length]; a.playbackRate = st.rate; sp.innerHTML = `מהירות ${iso(st.rate + '×')}`; save(); };
      // מדידה: שניות האזנה בפועל (לא זמן שהדף פתוח), והמקום הכי רחוק שהגיעו אליו
      let last = null, heard = 0, far = 0;
      a.addEventListener('timeupdate', () => {
        const t = a.currentTime, d = a.duration || pod.sec;
        if (!seek.matches(':active')) seek.value = Math.floor(t);
        cur.textContent = iso(fmt(t)); left.textContent = iso('-' + fmt(d - t));
        if (!a.paused && last != null && t > last && t - last < 3) heard += (t - last) / (a.playbackRate || 1);
        last = t; far = Math.max(far, t / d);
        st.pos = t;
        if (!st.done && t / d >= 0.9) { st.done = true; save(); }
        if (Math.floor(t) % 10 === 0) save();
      });
      a.addEventListener('seeking', () => { last = null; });
      a.addEventListener('ended', () => { st.done = true; st.pos = 0; save(); icoPlay(); });
      addFlusher(() => { if (heard >= 1) { track('time', s.num, null, { area: 'podcast', sec: Math.round(heard), pos: Math.round(far * 100) / 100 }); heard = 0; } });
      // מסך הנעילה בטלפון
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: pod.title, artist: `מפגש ${s.num}`, album: "שלב א' – פסיכיאטריה של הילד והמתבגר" });
        navigator.mediaSession.setActionHandler('seekbackward', () => { a.currentTime = Math.max(0, a.currentTime - 15); });
        navigator.mediaSession.setActionHandler('seekforward', () => { a.currentTime = Math.min(a.duration, a.currentTime + 15); });
      }
      // יציאה מהלשונית: עוצרים ושומרים מיקום
      window.addEventListener('hashchange', () => { if (!a.paused) a.pause(); }, { once: true });
    },
  };
}
