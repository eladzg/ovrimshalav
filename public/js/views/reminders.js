// ניהול התזכורות במייל למחזור: מצב (כבוי / ניסיון / שליחה), תצוגה מקדימה לכל תאריך, ויומן של מה שיצא.
import { esc, bidi, toast, modal, confirmBox } from '../ui.js';

const KIND = { live: 'לפני המפגש', open: 'פתיחת הפרק', review: 'חבילת חזרה', pace: 'קצב קריאה', questions: 'שאלות לפני המפגש' };
const MODE = { off: 'כבוי', dry: 'ניסיון: רק רושמים מה היה נשלח', live: 'שליחה אמיתית' };
const MAILKIND = { resident: 'תזכורת', digest: 'סיכום למרצה', live: 'לפני המפגש', test: 'ניסיון', reset: 'איפוס סיסמה' };
const STATUS = { dry: ['gray', 'ניסיון'], sent: ['ok', 'נשלח'], failed: ['bad', 'נכשל'] };
const ERR = {
  not_configured: 'פונקציית השרת reminders עוד לא הוקמה ב-Supabase.',
  demo: 'במצב הדגמה אין תצוגה מקדימה. באתר האמיתי כאן מופיע מה כל מתמחה יקבל.',
  not_allowed: 'אין לכם הרשאה למחזור הזה.',
  email_not_configured: 'שירות המיילים עוד לא הוגדר בשרת (EMAIL_PROVIDER, EMAIL_API_KEY, EMAIL_FROM).',
  jwt_on: 'הפונקציה reminders דורשת JWT. ב-Supabase צריך לכבות בה את Verify JWT.',
  network: 'לא הצלחנו להגיע לפונקציה reminders. כנראה שהיא עוד לא הועלתה ל-Supabase, או שהשם שלה שונה מ-reminders.',
  server_error: 'הפונקציה נכשלה בשרת. הפירוט מופיע ביומני הפונקציה ב-Supabase.',
  nothing_to_send: 'אין מה לשלוח למתמחה הזה בתאריך הזה.',
};
const todayIL = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
const dm = s => { const [, m, d] = String(s).split('-'); return `${+d}.${+m}`; };
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const dayName = s => 'יום ' + DAYS[new Date(s + 'T00:00:00Z').getUTCDay()];

function showMail(subject, html) {
  modal(`<div class="stack"><div class="row between"><strong>${esc(subject)}</strong><button class="btn ghost sm" data-close>סגירה</button></div>
    <iframe title="המייל" sandbox="" style="width:100%;height:75vh;border:1px solid var(--line);border-radius:8px;background:#F1F4F7"></iframe></div>`,
    { label: 'תצוגת מייל', wide: true, onMount: m => { m.querySelector('iframe').srcdoc = html; } });
}

export async function adminReminders(ctx, cid) {
  const { api } = ctx;
  const [cfg, sessions, people, log] = await Promise.all([
    api.getCohortNotify(cid).catch(() => ({ mode: 'off', start_num: 2, lecturer_digest: true })),
    api.getSessions(), api.cohortOverview(cid).catch(() => []), api.getEmailLog(cid).catch(() => [])]);
  const names = Object.fromEntries(people.map(p => [p.id, p.full_name]));
  const html = `
    <section class="card stack" aria-labelledby="rm-h">
      <h2 id="rm-h">תזכורות במייל למתמחים</h2>
      <p class="small" style="margin:0">לכל מתמחה עד שלוש תזכורות בשבוע, לפי מה שהוא עשה בפועל: כשפרק ההכנה נפתח (היום שאחרי המפגש), באמצע השבוע רק למי שמפגר אחרי קצב הקריאה, יומיים לפני המפגש למי שלא סיים את השאלות, לפני המפגש עצמו עם קישור לחדר השיעור (בזמן שהמרצה קובע לכל מפגש, ברירת מחדל חצי שעה), וחבילת חזרה קצרה לפי הנושאים החלשים שלו (אחרי 20 תשובות לפחות). לא בשבת ובחגים; ביום שישי עד 12:00. כל מתמחה יכול לשנות את השעה או להפסיק בהגדרות או בקישור בכל מייל.</p>
      <form class="stack" data-cfg style="gap:12px">
        <fieldset style="border:0;padding:0;margin:0" class="stack"><legend class="small" style="font-weight:600;margin-bottom:6px">מצב</legend>
          ${Object.entries(MODE).map(([k, l]) => `<label class="row small" style="gap:8px"><input type="radio" name="mode" value="${k}" ${cfg.mode === k ? 'checked' : ''}> ${l}</label>`).join('')}</fieldset>
        <label class="row small" style="gap:10px">תזכורת לפני המפגש <select class="input" style="width:auto" name="live">
          ${[['', 'כמו שאר התזכורות'], ['off', 'כבויה'], ['dry', 'ניסיון'], ['live', 'שליחה אמיתית']].map(([v, l]) => `<option value="${v}" ${(cfg.live_mode || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="row small" style="gap:10px">להתחיל לקראת מפגש <select class="input" style="width:auto;max-width:420px" name="start">${sessions.map(s => `<option value="${s.num}" ${s.num === cfg.start_num ? 'selected' : ''}>${s.num}. ${esc(s.title.slice(0, 50))}</option>`).join('')}</select></label>
        <label class="row small" style="gap:8px"><input type="checkbox" name="digest" ${cfg.lecturer_digest ? 'checked' : ''}> סיכום למרצים יומיים לפני כל מפגש (מי מפגר, ואילו שאלות המחזור פספס)</label>
        <div class="row"><button class="btn">שמירה</button></div>
      </form>
    </section>
    <section class="card stack" aria-labelledby="pv-h">
      <h2 id="pv-h">תצוגה מקדימה: מה יישלח</h2>
      <p class="small" style="margin:0">בוחרים תאריך ורואים מי יקבל מייל באותו יום ומה כתוב בו, לפי הנתונים של היום. שום דבר לא נשלח מכאן, חוץ מ"שליחה אליי לניסיון".</p>
      <div class="row" style="gap:10px"><input type="date" class="input ltr" style="width:auto" data-day value="${todayIL()}" aria-label="תאריך"><button class="btn secondary" data-preview>הצגה</button></div>
      <div data-out></div>
    </section>
    <section class="card stack" aria-labelledby="lg-h">
      <h2 id="lg-h">יומן</h2>
      ${log.length ? `<div class="table-wrap"><table class="data wide"><thead><tr><th>תאריך</th><th>למי</th><th>נושא</th><th>מצב</th><th></th></tr></thead><tbody>
        ${log.map(x => `<tr><td class="small nowrap">${dm(x.day)}</td><td class="small">${esc(names[x.user_id] || (x.kind === 'digest' ? 'מרצה' : ''))}${x.kind === 'digest' ? ' <span class="chip gray">סיכום</span>' : x.kind === 'test' ? ' <span class="chip gray">ניסיון</span>' : x.kind === 'live' ? ' <span class="chip gray">לפני המפגש</span>' : ''}</td>
          <td class="small">${esc(x.subject)}${x.topics?.length ? `<div class="xs muted">${x.topics.map(t => KIND[t] || t).join(' · ')}</div>` : ''}</td>
          <td><span class="chip ${STATUS[x.status]?.[0] || 'gray'}" ${x.detail ? `title="${esc(x.detail)}"` : ''}>${STATUS[x.status]?.[1] || esc(x.status)}</span></td>
          <td><button class="btn ghost sm" data-log="${x.id}" data-subj="${esc(x.subject)}">הצגה</button></td></tr>`).join('')}
        </tbody></table></div>` : '<p class="small muted" style="margin:0">עוד לא נשלחו מיילים.</p>'}
    </section>`;

  // כל המיילים שיצאו בפועל, מכל המחזורים (גם איפוסי סיסמה). למנהלים בלבד
  let allHtml = '';
  if (ctx.profile?.role === 'admin') {
    const sent = await api.getSentEmails().catch(() => []);
    allHtml = `<section class="card stack" aria-labelledby="all-h">
      <h2 id="all-h">כל המיילים שנשלחו</h2>
      <p class="small" style="margin:0">מכל המחזורים, כולל איפוסי סיסמה. רק מה שיצא בפועל או נכשל בשליחה, בלי מצב ניסיון. תוכן מייל איפוס לא נשמר, כי יש בו את הסיסמה הזמנית.</p>
      ${sent.length ? `<div class="table-wrap"><table class="data wide"><thead><tr><th>מתי</th><th>למי</th><th>סוג</th><th>נושא</th><th>מצב</th><th></th></tr></thead><tbody>
        ${sent.map(x => `<tr><td class="small nowrap num">${new Date(x.created_at).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
          <td class="small">${esc(x.name || '')}<div class="xs muted ltr">${esc(x.email || '')}</div></td>
          <td class="small nowrap">${MAILKIND[x.kind] || esc(x.kind)}</td><td class="small">${esc(x.subject)}</td>
          <td><span class="chip ${STATUS[x.status]?.[0] || 'gray'}" ${x.detail ? `title="${esc(x.detail)}"` : ''}>${STATUS[x.status]?.[1] || esc(x.status)}</span></td>
          <td>${x.kind === 'reset' ? '' : `<button class="btn ghost sm" data-log="${x.id}" data-subj="${esc(x.subject)}">הצגה</button>`}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="small muted" style="margin:0">עוד לא נשלחו מיילים.</p>'}
    </section>`;
  }
  return {
    html: html + allHtml,
    mount(root) {
      const f = root.querySelector('[data-cfg]');
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const d = new FormData(f), mode = d.get('mode');
        const live = d.get('live') || '';
        const turnsOn = (mode === 'live' && cfg.mode !== 'live') || (live === 'live' && (cfg.live_mode || cfg.mode) !== 'live');
        if (turnsOn && !(await confirmBox('להפעיל שליחה אמיתית של מיילים במחזור הזה?', { ok: 'הפעלה' }))) return;
        try { await api.setCohortNotify(cid, mode, Number(d.get('start')), d.get('digest') === 'on', live); Object.assign(cfg, { mode, live_mode: live || null }); toast('נשמר'); }
        catch (err) { toast('לא נשמר: ' + (err.code || err.message)); }
      });
      root.querySelectorAll('[data-log]').forEach(b => b.onclick = async () => showMail(b.dataset.subj, await api.getEmailHtml(Number(b.dataset.log))));
      const out = root.querySelector('[data-out]');
      root.querySelector('[data-preview]').onclick = async e => {
        const b = e.currentTarget, day = root.querySelector('[data-day]').value || todayIL();
        b.disabled = true; out.innerHTML = '<p class="small muted">מחשבים…</p>';
        try {
          const r = await api.reminders('preview', cid, { day });
          const c = r.ctx;
          const plan = c ? Object.entries(c.targets).sort().map(([d, ks]) => `${dayName(d)} ${dm(d)}: ${ks.map(k => KIND[k] || k).join(', ')}`).join(' · ') : '';
          out.innerHTML = `
            ${!r.configured ? `<div class="alert">${ERR.email_not_configured} אפשר לראות תצוגה מקדימה ולהפעיל מצב ניסיון; לשליחה אמיתית צריך להשלים את ההגדרה.</div>` : ''}
            ${c ? `<p class="small" style="margin:0"><strong>מפגש ${c.next}</strong>. חלון הקריאה מ-${dm(c.start)}, ${c.windowDays} ימים. ימי התזכורות: ${esc(plan)}.</p>` : ''}
            ${r.quiet ? '<p class="small" style="margin:0">התאריך הזה הוא שבת או חג: לא נשלחים מיילים.</p>' : ''}
            ${r.mails.length ? `<ul class="list-box stack" style="list-style:none;margin:0;padding:0">${r.mails.map((m, i) => `<li class="li" style="flex-wrap:wrap;gap:10px">
                <span style="flex:1;min-width:200px"><strong>${esc(m.name)}</strong><span class="xs muted"> · ${String(m.hour).padStart(2, '0')}:00</span><div class="small">${esc(m.subject)}</div><div class="xs muted">${m.kinds.map(k => KIND[k] || k).join(' · ')}</div></span>
                <button class="btn ghost sm" data-show="${i}">הצגה</button><button class="btn ghost sm" data-test="${esc(m.user_id)}">שליחה אליי לניסיון</button></li>`).join('')}</ul>`
              : `<p class="small muted" style="margin:0">אין מיילים למתמחים בתאריך הזה${r.why ? `: ${esc(r.why)}` : ''}.</p>`}
            ${r.digest ? `<div class="row between" style="border-top:1px solid var(--line);padding-top:10px;flex-wrap:wrap;gap:8px"><span class="small"><strong>סיכום למרצים:</strong> ${esc(r.digest.subject)}<div class="xs muted">${r.digest.due ? 'יוצא למרצים בתאריך הזה.' : 'יוצא יומיים לפני כל מפגש. כאן רואים איך הוא ייראה לפי הנתונים של היום.'}</div></span>
              <span class="row" style="gap:6px"><button class="btn ghost sm" data-show-digest>הצגה</button><button class="btn ghost sm" data-test="digest">שליחת הסיכום אליי לניסיון</button></span></div>` : ''}
            ${r.live ? `<div class="row between" style="border-top:1px solid var(--line);padding-top:10px;flex-wrap:wrap;gap:8px"><span class="small"><strong>תזכורת לפני המפגש:</strong> ${esc(r.live.subject)}<div class="xs muted">יוצאת ${r.live.dayBefore ? 'ביום שלפני ' : ''}בסביבות ${esc(r.live.at)} ל-${r.live.count} מתמחים ומרצים, עם קישור לחדר השיעור. את הזמן קובעים לכל מפגש בלשונית לוח המפגשים.</div></span>
              <span class="row" style="gap:6px"><button class="btn ghost sm" data-show-live>הצגה</button><button class="btn ghost sm" data-test="live">שליחה אליי לניסיון</button></span></div>` : ''}
            ${r.off?.length ? `<p class="xs muted" style="margin:0">ביקשו לא לקבל תזכורות: ${r.off.map(esc).join(', ')}.</p>` : ''}`;
          out.querySelectorAll('[data-show]').forEach(x => x.onclick = () => { const m = r.mails[+x.dataset.show]; showMail(m.subject, m.html); });
          out.querySelector('[data-show-digest]')?.addEventListener('click', () => showMail(r.digest.subject, r.digest.html));
          out.querySelector('[data-show-live]')?.addEventListener('click', () => showMail(r.live.subject, r.live.html));
          out.querySelectorAll('[data-test]').forEach(x => x.onclick = async () => {
            x.disabled = true;
            try { const t = await api.reminders('test', cid, { day, user_id: x.dataset.test }); toast(`נשלח אל ${t.to}`); }
            catch (err) { toast('לא נשלח: ' + (ERR[err.code] || err.message), 6000); }
            x.disabled = false;
          });
        } catch (err) {
          out.innerHTML = `<div class="alert ${err.code === 'demo' ? '' : 'bad'}">${esc(ERR[err.code] || 'לא הצלחנו לחשב את התצוגה המקדימה: ' + err.message)}${err.detail?.detail && ERR[err.code] ? `<div class="xs ltr" style="margin-top:6px">${esc(err.detail.detail)}</div>` : ''}</div>`;
        }
        b.disabled = false;
      };
    },
  };
}
