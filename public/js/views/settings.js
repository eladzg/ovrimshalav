import { esc, icon, toast, confirmBox } from '../ui.js';
import { setPref, getPref } from '../app.js';

export default async function settingsView(ctx) {
  const staff = ctx.isStaff();
  const factors = await ctx.api.mfaStatus?.().catch(() => []) ?? [];
  const delReq = await ctx.api.myDeletionRequest?.().catch(() => null);
  const np = ctx.profile.is_demo ? null : await ctx.api.getNotifyPrefs?.().catch(() => null);
  const theme = getPref('theme') === 'dark' ? 'dark' : 'light', text = getPref('text') ?? 'm';
  const opt = (name, v, l, cur) => `<label class="chip ${cur === v ? '' : 'gray'}" style="cursor:pointer;padding:8px 14px;font-size:.9rem"><input type="radio" name="${name}" value="${v}" ${cur === v ? 'checked' : ''}> ${l}</label>`;
  return {
    active: 'settings', title: 'הגדרות',
    main: `<h1>הגדרות</h1>
      <section class="card stack"><h2>תצוגה</h2>
        <fieldset class="stack" style="border:0;padding:0;margin:0"><legend class="small" style="font-weight:600;margin-bottom:6px">צבע הרקע</legend>
          <div class="row">${opt('theme', 'light', 'בהיר', theme)}${opt('theme', 'dark', 'כהה (למשמרות לילה)', theme)}</div></fieldset>
        <fieldset class="stack" style="border:0;padding:0;margin:0"><legend class="small" style="font-weight:600;margin-bottom:6px">גודל טקסט</legend>
          <div class="row">${opt('text', 's', 'קטן', text)}${opt('text', 'm', 'רגיל', text)}${opt('text', 'l', 'גדול', text)}${opt('text', 'xl', 'גדול מאוד', text)}</div></fieldset>
        <button type="button" class="btn ghost sm" data-a11y style="align-self:flex-start">${icon('a11y', 16)} עוד התאמות נגישות</button>
      </section>
      ${ctx.profile.is_demo ? `<section class="card stack"><h2>החשבון שלי</h2><p class="small">זה חשבון התנסות של מתמחה לדוגמה. אין לו סיסמה, והוא נמחק לאחר מספר ימים. מתמחים בתוכנית מקבלים חשבון אישי מהמרצה.</p></section>` : `<section class="card stack"><h2>החשבון שלי</h2>
        <p class="small">${esc(ctx.profile.full_name)} · <span class="ltr">${esc(ctx.profile.email)}</span></p>
        <p class="small muted">כדי לשנות סיסמה, אפשר לבקש מהמרצה קישור איפוס.</p>
        ${staff && !ctx.api.demo ? `<div class="stack"><h3>אימות דו-שלבי</h3>
          ${factors.length ? '<span class="chip ok" style="align-self:flex-start">פעיל</span>' : `<p class="small">מומלץ למרצים ולמנהל: בכל כניסה יתבקש גם קוד מאפליקציית אימות (Google Authenticator, Microsoft Authenticator וכדומה).</p>
          <button class="btn secondary" data-mfa style="align-self:flex-start">${icon('lock', 18)} הפעלת אימות דו-שלבי</button><div data-mfa-box></div>`}</div>` : ''}
      </section>`}
      ${np ? `<section class="card stack" aria-labelledby="mail-h"><h2 id="mail-h">תזכורות במייל</h2>
        <p class="small" style="margin:0">${staff ? 'יומיים לפני כל מפגש: סיכום קצר של מצב המחזור.' : 'עד שלוש תזכורות בשבוע: כשפרק ההכנה נפתח, כשכדאי להשלים קריאה או שאלות לפני המפגש, וחבילת חזרה קצרה על מה שכדאי לחזק. לא בשבת ובחגים.'}</p>
        <label class="row small" style="gap:10px"><input type="checkbox" data-mail-on ${np.email_on ? 'checked' : ''}> לקבל תזכורות במייל</label>
        <label class="row small" style="gap:10px">באיזו שעה <select class="input" style="width:auto" data-mail-hour ${np.email_on ? '' : 'disabled'}>${Array.from({ length: 16 }, (_, k) => k + 7).map(h => `<option value="${h}" ${h === np.hour ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select></label>
        <p class="xs muted" style="margin:0">ביום שישי התזכורת מגיעה עד 12:00.</p>
      </section>` : ''}
      <section class="card stack"><h2>פרטיות</h2>
        <p class="small">נשמרים רק שם, כתובת דואר, המחזור ונתוני הלמידה, ובנוסף תיעוד כללי של השימוש במערכת לשיפור החומרים. רואים אותם רק אתם, המרצים של המחזור ואחראי התוכנית. הנתונים מאוחסנים באירופה. אפשר לבקש מהמרצה למחוק את החשבון ואת כל הנתונים. הנתונים לא מועברים למעסיק ולא משמשים להערכה מקצועית.</p><a class="small" href="#/policies">מדיניות ותנאי שימוש כלליים</a></section>
      <section class="card stack" aria-labelledby="mydata-h"><h2 id="mydata-h">המידע שלי</h2>
        <p class="small" style="margin:0">אפשר לראות בכל רגע את כל מה שנשמר עליכם, ולהוריד אותו כקובץ.</p>
        <a class="btn secondary sm" href="#/my-data" style="align-self:flex-start">צפייה במידע שלי</a>
        ${ctx.profile.is_demo ? '' : delReq ? `<div class="alert" role="status">ביקשתם למחוק את החשבון ב-${new Date(delReq.created_at).toLocaleDateString('he-IL')}. הבקשה הועברה לאחראי התוכנית ולמרצי המחזור.
            <button type="button" class="btn ghost sm" data-cancel-del style="margin-inline-start:8px">ביטול הבקשה</button></div>`
          : `<button type="button" class="btn ghost sm" data-del-req style="align-self:flex-start">בקשה למחיקת החשבון וכל הנתונים</button>`}
      </section>
      <section class="card stack"><h2>התקנה כאפליקציה</h2>
        <p class="small">בטלפון או בטאבלט: בתפריט הדפדפן בוחרים "הוספה למסך הבית". חומרי קריאה שכבר נפתחו יהיו זמינים גם בלי חיבור.</p></section>`,
    mount(root) {
      root.querySelector('[data-del-req]')?.addEventListener('click', async () => {
        if (!(await confirmBox('לבקש למחוק את החשבון ואת כל הנתונים (תשובות, התקדמות, תוצאות)? הבקשה תועבר לאחראי התוכנית ולמרצי המחזור. אחרי המחיקה אי אפשר לשחזר.', { ok: 'שליחת הבקשה', danger: true }))) return;
        try { await ctx.api.requestDeletion(); toast('הבקשה נשלחה'); ctx.refresh(); } catch (e) { toast('השליחה נכשלה: ' + (e.code || e.message)); }
      });
      const on = root.querySelector('[data-mail-on]'), hr = root.querySelector('[data-mail-hour]');
      const saveMail = async () => {
        hr.disabled = !on.checked;
        try { await ctx.api.setNotifyPrefs(on.checked, Number(hr.value)); toast(on.checked ? 'נשמר' : 'התזכורות הופסקו'); }
        catch (e) { toast('לא נשמר: ' + (e.code || e.message)); }
      };
      on?.addEventListener('change', saveMail); hr?.addEventListener('change', saveMail);
      root.querySelector('[data-cancel-del]')?.addEventListener('click', async () => { await ctx.api.cancelDeletion(); toast('הבקשה בוטלה'); ctx.refresh(); });
      root.querySelector('[data-a11y]').onclick = async () => (await import('../a11y.js')).openA11y();
      document.addEventListener('a11y-change', () => ctx.refresh(), { once: true });
      root.querySelectorAll('input[name=theme]').forEach(i => i.onchange = () => { setPref('theme', i.value); ctx.refresh(); });
      root.querySelectorAll('input[name=text]').forEach(i => i.onchange = () => { setPref('text', i.value); ctx.refresh(); });
      root.querySelector('[data-mfa]')?.addEventListener('click', async () => {
        try {
          const f = await ctx.api.mfaEnroll();
          const box = root.querySelector('[data-mfa-box]');
          box.innerHTML = `<div class="stack"><p class="small">סרקו את הקוד באפליקציית האימות, והקלידו את הקוד בן 6 הספרות שמופיע בה.</p>
            <img data-qr alt="קוד QR להגדרת אימות דו-שלבי" width="180" height="180" style="background:#fff;padding:8px;border-radius:8px;align-self:flex-start">
            <p class="xs muted">או הקלידו ידנית: <span class="ltr">${esc(f.totp.secret)}</span></p>
            <div class="row"><input class="input ltr" dir="ltr" style="max-width:160px" inputmode="numeric" autocomplete="one-time-code" maxlength="6" data-code aria-label="קוד אימות"><button class="btn" data-verify>אישור</button></div></div>`;
          // Supabase מחזירה את ה-QR כ-SVG גולמי בתוך data URI, עם מירכאות שבורות. מקודדים אותו מחדש ומציבים דרך ה-DOM
          const raw = f.totp.qr_code || '';
          const svg = raw.startsWith('data:') ? decodeURIComponent(raw.slice(raw.indexOf(',') + 1).replace(/%(?![0-9A-Fa-f]{2})/g, '%25')) : raw;
          box.querySelector('[data-qr]').src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
          box.querySelector('[data-code]').focus();
          box.querySelector('[data-verify]').onclick = async () => {
            try { await ctx.api.mfaVerify(f.id, box.querySelector('[data-code]').value.trim()); toast('האימות הדו-שלבי הופעל'); ctx.refresh(); }
            catch (e) { toast('הקוד שגוי. אפשר לנסות שוב.'); }
          };
        } catch (e) { toast(e.message); }
      });
    },
  };
}
