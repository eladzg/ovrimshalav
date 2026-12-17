// קבצים משותפים של המחזור: תיקייה באתר, וקישור לתיקייה חיצונית (Google Drive, OneDrive) שהצוות קובע.
// חברי המחזור רואים ומורידים; רק הצוות שמלמד את המחזור מעלה ומוחק. ההרשאות נאכפות בשרת.
import { esc, bidi, icon, toast, confirmBox } from '../ui.js';

const size = b => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const when = iso => new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' });
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// שם עם סיומת: הסיומת מבודדת כדי שהנקודה לא תקפוץ לצד הלא נכון בעברית
const fname = n => { const m = n.match(/^(.*?)(\.[A-Za-z0-9]{1,6})$/); return m ? `${bidi(m[1])}<bdi dir="ltr" class="muted">${esc(m[2])}</bdi>` : bidi(n); };
const MAX = 50 * 1048576;   // מגבלת קובץ בתוכנית החינמית של Supabase
const folderName = u => /drive\.google|docs\.google/.test(u) ? 'Google Drive' : /sharepoint|onedrive|1drv/.test(u) ? 'OneDrive' : /dropbox/.test(u) ? 'Dropbox' : host(u);

export default async function filesView(ctx) {
  const staff = ctx.isStaff();
  const [{ url, files }, sessions] = await Promise.all([ctx.api.getFiles(), ctx.api.getSessions().catch(() => [])]);
  const title = n => sessions.find(s => s.num === n)?.title || '';

  const row = f => `<li class="li" data-f="${esc(f.id)}" style="gap:12px;flex-wrap:wrap">
      <span class="ico" aria-hidden="true">${icon('text', 20)}</span>
      <span style="flex:1;min-width:200px"><span style="font-weight:600;display:block;word-break:break-word">${fname(f.name)}</span>
        <span class="xs muted">${f.num ? `מפגש ${f.num} · ` : ''}${esc(f.by || '')}${f.by ? ' · ' : ''}${when(f.created_at)} · <bdi dir="ltr">${size(f.size_bytes)}</bdi></span></span>
      <button class="btn secondary sm" data-get>${icon('download', 16)} הורדה</button>
      ${staff ? '<button class="btn ghost sm" data-del>מחיקה</button>' : ''}
    </li>`;

  const main = `
    <div class="section-head"><h1>קבצים</h1><span class="muted small">משותפים לכל המחזור</span></div>
    ${url ? `<section class="card row between" style="gap:12px;flex-wrap:wrap">
        <span><strong>התיקייה המשותפת של המחזור</strong><div class="xs muted">ב-${esc(folderName(url))}</div></span>
        <a class="btn" href="${esc(url)}" target="_blank" rel="noopener">${icon('folder', 16)} פתיחת התיקייה</a></section>` : ''}
    ${staff ? `<section class="card stack" aria-labelledby="fl-h">
        <h2 id="fl-h">קישור לתיקייה חיצונית</h2>
        <p class="small muted" style="margin:0">תיקייה ב-Google Drive, OneDrive או Dropbox שכל המחזור יראה ככפתור בראש העמוד. כדאי לוודא בהגדרות השיתוף של התיקייה שהמתמחים יכולים לפתוח אותה.</p>
        <form class="row" data-url style="gap:8px;flex-wrap:wrap">
          <input class="input ltr" dir="ltr" type="url" name="url" placeholder="https://drive.google.com/…" value="${esc(url || '')}" style="flex:1;min-width:240px" aria-label="קישור לתיקייה">
          <button class="btn secondary">שמירה</button></form></section>` : ''}
    <section class="card stack" aria-labelledby="fu-h">
      <div class="row between" style="gap:10px;flex-wrap:wrap"><h2 id="fu-h" style="margin:0">קבצים באתר</h2>
        ${staff ? `<span class="row" style="gap:8px;flex-wrap:wrap">
          <select class="input sm" data-num aria-label="שיוך למפגש" style="width:auto;flex:none"><option value="">בלי שיוך למפגש</option>
            ${sessions.map(s => `<option value="${s.num}">מפגש ${s.num}</option>`).join('')}</select>
          <label class="btn" style="cursor:pointer">${icon('upload', 16)} העלאת קובץ<input type="file" data-file class="sr-only"></label></span>` : ''}</div>
      <progress max="1" value="0" data-prog hidden style="width:100%"></progress>
      ${files.length ? `<div><select class="input sm" data-filter aria-label="סינון לפי מפגש" style="width:auto;flex:none"><option value="">כל הקבצים</option>
          ${[...new Set(files.map(f => f.num).filter(Boolean))].sort((a, b) => a - b).map(n => `<option value="${n}">מפגש ${n}${title(n) ? ': ' + esc(title(n).slice(0, 40)) : ''}</option>`).join('')}</select></div>
        <ul class="list-box stack" data-list style="list-style:none;margin:0;padding:0">${files.map(row).join('')}</ul>`
        : `<p class="muted" style="margin:0">${staff ? 'עוד אין קבצים. אפשר להעלות סיכום, מאמר או מצגת, וכל המחזור יראה אותם כאן.' : 'עוד אין קבצים. קבצים שהמרצים יעלו יופיעו כאן.'}</p>`}
      <p class="xs muted" style="margin:0">${staff ? 'עד 50 MB לקובץ. ' : ''}הקבצים גלויים רק למחזור ולמרצים שלו${staff ? '. אין להעלות מידע מזהה של מטופלים' : ', ואין להעביר אותם הלאה'}.</p>
    </section>`;

  return {
    active: 'files', title: 'קבצים', main,
    mount(root) {
      root.querySelector('[data-url]')?.addEventListener('submit', async e => {
        e.preventDefault();
        const v = new FormData(e.target).get('url').trim();
        if (v && !/^https:\/\//i.test(v)) { toast('הקישור צריך להתחיל ב-https://'); return; }
        try { await ctx.api.setFilesUrl(v); toast(v ? 'הקישור נשמר' : 'הקישור הוסר'); ctx.refresh(); }
        catch (err) { toast('לא נשמר: ' + err.message); }
      });
      const inp = root.querySelector('[data-file]'), prog = root.querySelector('[data-prog]');
      inp?.addEventListener('change', async () => {
        const file = inp.files[0]; if (!file) return;
        if (file.size > MAX) { toast('הקובץ גדול מ-50 MB. לקובץ כזה עדיף התיקייה החיצונית.', 6000); inp.value = ''; return; }
        prog.hidden = false; prog.value = 0;
        try {
          await ctx.api.uploadFile(file, Number(root.querySelector('[data-num]').value) || null, v => { prog.value = v; });
          toast('הקובץ הועלה'); ctx.refresh();
        } catch (err) {
          prog.hidden = true; inp.value = '';
          toast(err.message === 'too_large' ? 'הקובץ גדול מהמותר.' : 'ההעלאה נכשלה: ' + err.message, 6000);
        }
      });
      root.querySelector('[data-filter]')?.addEventListener('change', e => {
        const n = e.target.value;
        root.querySelectorAll('[data-f]').forEach(li => { const f = files.find(x => x.id === li.dataset.f); li.hidden = !!n && String(f.num) !== n; });
      });
      root.querySelectorAll('[data-f]').forEach(li => {
        const f = files.find(x => x.id === li.dataset.f);
        li.querySelector('[data-get]').onclick = async () => {
          try { const u = await ctx.api.fileUrl(f); const a = document.createElement('a'); a.href = u; a.download = f.name; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); }
          catch (err) { toast('לא הצלחנו להוריד: ' + err.message); }
        };
        li.querySelector('[data-del]')?.addEventListener('click', async () => {
          if (!(await confirmBox(`למחוק את "${f.name}"? אי אפשר לבטל.`, { ok: 'מחיקה', danger: true }))) return;
          try { await ctx.api.deleteFile(f); toast('הקובץ נמחק'); ctx.refresh(); }
          catch (err) { toast('לא נמחק: ' + err.message); }
        });
      });
    },
  };
}
