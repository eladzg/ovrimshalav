import { esc, icon, toast } from '../ui.js';
import { setPref, getPref } from '../app.js';

export default async function settingsView(ctx) {
  const staff = ctx.isStaff();
  const factors = await ctx.api.mfaStatus?.().catch(() => []) ?? [];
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
      </section>
      <section class="card stack"><h2>החשבון שלי</h2>
        <p class="small">${esc(ctx.profile.full_name)} · <span class="ltr">${esc(ctx.profile.email)}</span></p>
        <p class="small muted">כדי לשנות סיסמה, אפשר לבקש מהמרצה קישור איפוס.</p>
        ${staff && !ctx.api.demo ? `<div class="stack"><h3>אימות דו-שלבי</h3>
          ${factors.length ? '<span class="chip ok" style="align-self:flex-start">פעיל</span>' : `<p class="small">מומלץ למרצים ולמנהל: בכל כניסה יתבקש גם קוד מאפליקציית אימות (Google Authenticator, Microsoft Authenticator וכדומה).</p>
          <button class="btn secondary" data-mfa style="align-self:flex-start">${icon('lock', 18)} הפעלת אימות דו-שלבי</button><div data-mfa-box></div>`}</div>` : ''}
      </section>
      <section class="card stack"><h2>פרטיות</h2>
        <p class="small">נשמרים רק שם, כתובת דואר, המחזור ונתוני הלמידה, ובנוסף תיעוד כללי של השימוש במערכת לשיפור החומרים. רואים אותם רק אתם, המרצים של המחזור ואחראי התוכנית. הנתונים מאוחסנים באירופה. אפשר לבקש מהמרצה למחוק את החשבון ואת כל הנתונים.</p></section>
      <section class="card stack"><h2>התקנה כאפליקציה</h2>
        <p class="small">בטלפון או בטאבלט: בתפריט הדפדפן בוחרים "הוספה למסך הבית". חומרי קריאה שכבר נפתחו יהיו זמינים גם בלי חיבור.</p></section>`,
    mount(root) {
      root.querySelectorAll('input[name=theme]').forEach(i => i.onchange = () => { setPref('theme', i.value); ctx.refresh(); });
      root.querySelectorAll('input[name=text]').forEach(i => i.onchange = () => { setPref('text', i.value); ctx.refresh(); });
      root.querySelector('[data-mfa]')?.addEventListener('click', async () => {
        try {
          const f = await ctx.api.mfaEnroll();
          const box = root.querySelector('[data-mfa-box]');
          box.innerHTML = `<div class="stack"><p class="small">סרקו את הקוד באפליקציית האימות, והקלידו את הקוד בן 6 הספרות שמופיע בה.</p>
            <img src="${f.totp.qr_code}" alt="קוד QR להגדרת אימות דו-שלבי" width="180" height="180" style="background:#fff;padding:8px;border-radius:8px">
            <p class="xs muted">או הקלידו ידנית: <span class="ltr">${esc(f.totp.secret)}</span></p>
            <div class="row"><input class="input" style="max-width:160px" inputmode="numeric" maxlength="6" data-code aria-label="קוד אימות"><button class="btn" data-verify>אישור</button></div></div>`;
          box.querySelector('[data-verify]').onclick = async () => {
            try { await ctx.api.mfaVerify(f.id, box.querySelector('[data-code]').value.trim()); toast('האימות הדו-שלבי הופעל'); ctx.refresh(); }
            catch (e) { toast('הקוד שגוי. אפשר לנסות שוב.'); }
          };
        } catch (e) { toast(e.message); }
      });
    },
  };
}
