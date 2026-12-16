// לשונית "הקלטה": ההקלטות של המפגש לכל המחזור. קישור חיצוני (Zoom, Drive, OneDrive) או קובץ שהועלה לאתר.
// הצוות מוסיף ומוחק; המתמחים צופים. ההרשאות נאכפות בשרת (RLS על הטבלה ועל הדלי הפרטי).
import { esc, bidi, icon, toast } from '../ui.js';

const mb = b => (b ? `${Math.round(b / 1048576)} MB` : '');
const when = iso => new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' });
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

export async function recordingTab(ctx, s) {
  const staff = ctx.isStaff();
  let recs = [];
  try { recs = await ctx.api.getRecordings(s.num); } catch (e) { return { body: `<div class="card empty">לא הצלחנו לטעון את ההקלטות: ${esc(e.message)}</div>` }; }
  // הקלטות מהשיעור המקוון באתר (Daily): נשמרות אוטומטית כשהמרצה מקליט
  if (ctx.cfg?.live === 'daily') {
    const live = await ctx.api.liveRecordings(s.num).catch(() => []);
    recs = [...live.map((d, i) => ({ id: 'd:' + d.id, daily: d.id, link: d.link, title: `השיעור המקוון${live.length > 1 ? ` (חלק ${i + 1})` : ''}`,
      created_at: new Date(d.start_ts * 1000).toISOString(), dur: d.duration })), ...recs];
  }

  const item = r => `<li class="li rec" data-rec="${esc(r.id)}" style="flex-wrap:wrap;gap:12px">
      <span class="ico" aria-hidden="true">${icon('video', 22)}</span>
      <span style="flex:1;min-width:180px"><span style="font-weight:600;display:block">${bidi(r.title || `הקלטת מפגש ${s.num}`)}</span>
        <span class="xs muted">${when(r.created_at)}${r.dur ? ` · ${Math.round(r.dur / 60)} דקות` : ''}${r.url ? ` · <bdi dir="ltr">${esc(host(r.url))}</bdi>` : (r.size_bytes ? ` · <bdi dir="ltr">${mb(r.size_bytes)}</bdi>` : '')}</span></span>
      <button class="btn" data-watch>${icon('play', 16)} צפייה</button>
      ${staff ? `<button class="btn ghost" data-del aria-label="מחיקת ההקלטה">מחיקה</button>` : ''}
      <div class="rec-player" data-player style="flex-basis:100%"></div>
    </li>`;

  const list = recs.length
    ? `<ul class="list-box stack" style="list-style:none;margin:0;padding:0">${recs.map(item).join('')}</ul>`
    : `<p class="muted" style="margin:0">${staff ? 'עוד לא נוספה הקלטה למפגש הזה.' : 'ההקלטה של המפגש תופיע כאן אחרי המפגש.'}</p>`;

  const form = staff ? `
    <section class="card stack" aria-labelledby="rec-add-h">
      <h2 id="rec-add-h">הוספת הקלטה</h2>
      <p class="small muted" style="margin:0">${ctx.cfg?.live === 'daily' ? 'שיעור שהוקלט בחדר השיעור באתר מופיע כאן לבד, כמה דקות אחרי סיום ההקלטה. ' : ''}אפשר גם להדביק קישור להקלטה (Zoom, Teams, Google Drive, OneDrive) או להעלות קובץ וידאו.</p>
      <form class="stack" data-link style="gap:10px">
        <div class="field"><label for="rt">כותרת</label><input id="rt" name="title" class="input" value="הקלטת מפגש ${s.num}"></div>
        <div class="field"><label for="ru">קישור להקלטה</label><input id="ru" name="url" class="input ltr" dir="ltr" type="url" placeholder="https://" required></div>
        <div class="row"><button class="btn" type="submit">הוספת הקישור</button></div>
      </form>
      <div class="stack" style="gap:8px;border-top:1px solid var(--line);padding-top:12px">
        <label class="btn secondary" style="align-self:flex-start;cursor:pointer">${icon('upload', 16)} העלאת קובץ וידאו
          <input type="file" accept="video/*,audio/*" data-file class="sr-only"></label>
        <div class="xs muted" data-up-status>הקובץ נשמר באתר בתיקייה פרטית של המחזור. בתוכנית החינמית של Supabase אפשר להעלות קבצים עד 50 MB בלבד; להקלטה ארוכה עדיף קישור.</div>
        <progress max="1" value="0" data-prog hidden style="width:100%"></progress>
      </div>
    </section>` : '';

  return {
    body: `<section class="card stack" aria-labelledby="rec-h">
        <h2 id="rec-h">ההקלטה של המפגש</h2>${list}
      </section>${form}
      <p class="xs muted" style="margin:0">ההקלטות מיועדות למתמחי המחזור בלבד. אין להעביר אותן הלאה.</p>`,
    mount(root) {
      root.querySelectorAll('[data-rec]').forEach(li => {
        const r = recs.find(x => x.id === li.dataset.rec);
        li.querySelector('[data-watch]').onclick = async e => {
          const b = e.currentTarget; b.disabled = true;
          try {
            if (r.daily && !r.link) throw new Error('ההקלטה עוד בעיבוד. כדאי לנסות שוב בעוד כמה דקות.');
            const url = r.daily ? r.link : await ctx.api.recordingUrl(r);
            if (r.url) { window.open(url, '_blank', 'noopener'); b.disabled = false; return; }
            const box = li.querySelector('[data-player]');
            box.innerHTML = `<video controls preload="metadata" playsinline style="width:100%;max-height:70vh;border-radius:10px;background:#000" src="${esc(url)}"></video>`;
            box.querySelector('video').play().catch(() => {});
            b.remove();
          } catch (err) { toast('לא הצלחנו לפתוח את ההקלטה: ' + err.message); b.disabled = false; }
        };
        li.querySelector('[data-del]')?.addEventListener('click', async () => {
          if (!confirmDel()) return;
          try { await (r.daily ? ctx.api.liveDeleteRecording(s.num, r.daily) : ctx.api.deleteRecording(r)); toast('ההקלטה נמחקה'); ctx.refresh(); }
          catch (err) { toast('לא נמחקה: ' + err.message); }
        });
      });
      const f = root.querySelector('[data-link]');
      f?.addEventListener('submit', async e => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(f));
        const url = d.url.trim();
        if (!/^https:\/\//i.test(url)) { toast('הקישור צריך להתחיל ב-https://'); return; }
        const b = f.querySelector('button'); b.disabled = true;
        try { await ctx.api.addRecordingLink(s.num, d.title.trim(), url); toast('ההקלטה נוספה'); ctx.refresh(); }
        catch (err) { toast('לא נוספה: ' + err.message); b.disabled = false; }
      });
      const inp = root.querySelector('[data-file]');
      inp?.addEventListener('change', async () => {
        const file = inp.files[0]; if (!file) return;
        const status = root.querySelector('[data-up-status]'), prog = root.querySelector('[data-prog]');
        const title = (root.querySelector('#rt')?.value || '').trim() || file.name;
        prog.hidden = false; prog.value = 0; status.textContent = `מעלה את ${file.name} (${mb(file.size)})…`;
        try {
          await ctx.api.uploadRecording(s.num, title, file, v => { prog.value = v; });
          toast('הקובץ הועלה'); ctx.refresh();
        } catch (err) {
          prog.hidden = true; inp.value = '';
          status.textContent = err.message === 'too_large'
            ? 'הקובץ גדול מהמותר בתוכנית הנוכחית של Supabase. אפשר להוסיף קישור להקלטה במקום, או לשדרג לתוכנית Pro.'
            : 'ההעלאה נכשלה: ' + err.message;
        }
      });
    },
  };
}

// מחיקה היא פעולה שאי אפשר לבטל: אישור קצר בתוך הדף, בלי חלון קופץ של הדפדפן
let armed = 0;
function confirmDel() {
  const now = Date.now();
  if (now - armed < 4000) { armed = 0; return true; }
  armed = now; toast('ללחוץ שוב על "מחיקה" כדי לאשר');
  return false;
}
