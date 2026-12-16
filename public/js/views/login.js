import { esc, constellation, toast, icon } from '../ui.js';

const ERR = {
  'Invalid login credentials': 'הדואר או הסיסמה שגויים.',
  invalid_credentials: 'הדואר או הסיסמה שגויים.',
  'Email not confirmed': 'החשבון עוד לא הופעל. יש לפתוח את קישור ההזמנה שהתקבל מהמרצה.',
  'User is banned': 'הגישה לחשבון הושבתה. אפשר לפנות למרצה.',
};
const msg = e => {
  const m = String(e.message || '');
  if (/at least one character of each/i.test(m) || e.code === 'weak_password') return 'הסיסמה צריכה לכלול אות קטנה ואות גדולה באנגלית וגם ספרה.';
  if (/should be different/i.test(m) || e.code === 'same_password') return 'הסיסמה החדשה צריכה להיות שונה מהקודמת.';
  if (/at least \d+ characters/i.test(m)) return 'הסיסמה קצרה מדי (לפחות 10 תווים).';
  return ERR[e.message] || ERR[e.code] || e.message;
};
// דרישות הסיסמה (כמו בהגדרות השרת): 10 תווים, אות קטנה ואות גדולה באנגלית, ספרה
const RULES = [
  ['len', 'לפחות 10 תווים', p => p.length >= 10],
  ['lower', 'אות קטנה באנגלית (a-z)', p => /[a-z]/.test(p)],
  ['upper', 'אות גדולה באנגלית (A-Z)', p => /[A-Z]/.test(p)],
  ['digit', 'ספרה (0-9)', p => /[0-9]/.test(p)],
];
const rulesHtml = () => `<ul class="pw-rules" data-rules aria-live="polite">${RULES.map(([k, t]) => `<li data-rule="${k}"><span class="pw-ico" aria-hidden="true"></span>${t}</li>`).join('')}</ul>`;
const paintRules = (root, p) => RULES.forEach(([k, , ok]) => { const li = root.querySelector(`[data-rule="${k}"]`); const on = ok(p); li.classList.toggle('ok', on); li.querySelector('.pw-ico').innerHTML = on ? icon('check', 14) : ''; });

export default async function loginView(ctx, r) {
  const mode = r.name;
  const side = `<div class="side">${constellation(3)}
    <h1>עוברים שלב</h1>
    <p>פורטל למידה למתמחים ברפואה שמכין אתכם לשלב הבא</p></div>`;

  if (mode === 'forgot') {
    return { bare: true, title: 'שכחתי סיסמה', main: `<div class="auth">${side}<div class="form"><div class="stack" style="width:min(380px,100%)">
      <h2>שכחת סיסמה?</h2><p>אפשר לבקש מהמרצה קישור איפוס. הקישור חד-פעמי, ודרכו קובעים סיסמה חדשה.</p>
      <a class="btn ghost" href="#/login" style="align-self:flex-start">חזרה להתחברות</a></div></div></div>` };
  }

  if (mode === 'welcome') {
    const t = r.query.get('t') || '', k = r.query.get('k') === 'recovery' ? 'recovery' : 'invite';
    return {
      bare: true, title: k === 'invite' ? 'ברוכים הבאים' : 'סיסמה חדשה',
      main: `<div class="auth">${side}<div class="form"><div class="stack" style="width:min(380px,100%)">
        <h2>${k === 'invite' ? 'ברוכים הבאים' : 'קביעת סיסמה חדשה'}</h2>
        <p>${k === 'invite' ? 'הוזמנת לאתר ההכנה לבחינת שלב א\'. בשלב הבא קובעים סיסמה, ואיתה נכנסים מכל מכשיר.' : 'בשלב הבא קובעים סיסמה חדשה לחשבון.'}</p>
        <div class="alert bad hidden" data-err></div>
        <button class="btn" data-go ${t ? '' : 'disabled'}>המשך לקביעת סיסמה</button></div></div></div>`,
      mount(root) {
        const err = root.querySelector('[data-err]');
        if (!t) { err.textContent = 'הקישור חסר או לא שלם. כדאי לבקש מהמרצה קישור חדש.'; err.classList.remove('hidden'); return; }
        root.querySelector('[data-go]').onclick = async e => {
          e.currentTarget.disabled = true;
          try { await ctx.api.verifyLink(t, k); ctx.go('set-password'); }
          catch { err.textContent = 'הקישור פג תוקף או שכבר נעשה בו שימוש. אפשר לבקש מהמרצה קישור חדש.'; err.classList.remove('hidden'); }
        };
      },
    };
  }

  if (mode === 'set-password') {
    const s = await ctx.api.getSession();
    if (!s && !ctx.api.demo) {
      return { bare: true, main: `<div class="auth">${side}<div class="form"><div class="stack" style="width:min(380px,100%)">
        <h2>הקישור לא תקף</h2><p>ייתכן שכבר השתמשת בו, או שפג תוקפו. אפשר לבקש מהמרצה קישור חדש.</p>
        <a class="btn ghost" href="#/login" style="align-self:flex-start">להתחברות</a></div></div></div>` };
    }
    return {
      bare: true, title: 'קביעת סיסמה',
      main: `<div class="auth">${side}<div class="form"><form data-form novalidate>
        <h2>קביעת סיסמה</h2><p class="small muted">${esc(s?.user?.email || '')}</p>
        <div class="field"><label for="p1">סיסמה חדשה</label><input id="p1" class="input" type="password" autocomplete="new-password" minlength="10" required></div>
        <div class="field"><label for="p2">שוב, לאימות</label><input id="p2" class="input" type="password" autocomplete="new-password" required></div>
        <div class="xs muted">הסיסמה צריכה לכלול:</div>${rulesHtml()}
        <div class="alert bad hidden" data-err></div>
        <button class="btn">שמירה וכניסה</button>
        <p class="xs muted">בשמירה אתם מאשרים את <a href="#/policies" target="_blank" rel="noopener">המדיניות ותנאי השימוש</a>.</p></form></div></div>`,
      mount(root) {
        root.querySelector('#p1').addEventListener('input', e => paintRules(root, e.target.value));
        root.querySelector('[data-form]').addEventListener('submit', async e => {
          e.preventDefault();
          const p1 = root.querySelector('#p1').value, p2 = root.querySelector('#p2').value, err = root.querySelector('[data-err]');
          err.classList.add('hidden');
          const miss = RULES.filter(([, , ok]) => !ok(p1)).map(([, t]) => t);
          if (miss.length) { paintRules(root, p1); err.textContent = 'חסר בסיסמה: ' + miss.join(', ') + '.'; return err.classList.remove('hidden'); }
          if (p1 !== p2) { err.textContent = 'שתי הסיסמאות לא זהות.'; return err.classList.remove('hidden'); }
          try { await ctx.api.setPassword(p1); toast('הסיסמה נשמרה'); await ctx.reloadSession(); ctx.api.ackPrivacy?.().catch(() => {}); ctx.go(''); }
          catch (ex) { err.textContent = msg(ex); err.classList.remove('hidden'); }
        });
      },
    };
  }

  const expired = r.query.get('expired');
  const mfa = r.query.get('mfa');
  if (mfa) {
    const factors = await ctx.api.mfaStatus();
    return {
      bare: true, title: 'אימות דו-שלבי',
      main: `<div class="auth">${side}<div class="form"><form data-form>
        <h2>אימות דו-שלבי</h2><p class="small">הקלידו את הקוד בן 6 הספרות מאפליקציית האימות.</p>
        <div class="field"><label for="code">קוד</label><input id="code" class="input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></div>
        <div class="alert bad hidden" data-err></div><button class="btn">אישור</button></form></div></div>`,
      mount(root) {
        root.querySelector('[data-form]').addEventListener('submit', async e => {
          e.preventDefault();
          try { await ctx.api.mfaVerify(factors[0].id, root.querySelector('#code').value.trim()); await ctx.reloadSession(); ctx.go(''); }
          catch (ex) { const el = root.querySelector('[data-err]'); el.textContent = 'הקוד שגוי או שפג תוקפו.'; el.classList.remove('hidden'); }
        });
      },
    };
  }

  const demo = ctx.api.demo;
  return {
    bare: true, title: 'התחברות',
    main: `<div class="auth">${side}<div class="form"><form data-form>
      <h2>התחברות</h2>
      ${expired ? '<div class="alert bad">הקישור פג תוקף או שכבר נעשה בו שימוש. אפשר לבקש מהמרצה קישור חדש.</div>' : ''}
      ${demo ? '<div class="alert">מצב הדגמה: אין חיבור לשרת. כל כתובת וסיסמה יתקבלו, והנתונים נשמרים רק בדפדפן הזה.</div>' : ''}
      <div class="field"><label for="em">דואר אלקטרוני</label><input id="em" class="input ltr" type="email" autocomplete="username" required dir="ltr"></div>
      <div class="field"><label for="pw">סיסמה</label><input id="pw" class="input" type="password" autocomplete="current-password" ${demo ? '' : 'required'}></div>
      ${demo ? `<div class="field"><label for="role">להיכנס בתור</label><select id="role" class="input"><option value="resident">מתמחה</option><option value="lecturer">מרצה</option><option value="admin">מנהל</option></select></div>` : ''}
      <div class="alert bad hidden" data-err></div>
      <button class="btn">כניסה</button>
      <a href="#/forgot" class="small">שכחתי סיסמה</a>
      <p class="xs muted" style="margin:0">הכניסה לאתר כפופה ל<a href="#/policies">מדיניות ותנאי השימוש</a>.</p></form>
      ${(window.APP_CONFIG || {}).demoEntry === false ? '' : `<div class="demo-entry">
        <p class="small">רוצים להתרשם? אפשר להיכנס כמתמחה לדוגמה, ללא הרשמה.</p>
        <button type="button" class="btn secondary" data-demo>כניסה להתנסות</button>
        <div class="alert bad hidden" data-demo-err></div>
      </div>`}</div></div>`,
    mount(root) {
      root.querySelector('#em').focus();
      const demoBtn = root.querySelector('[data-demo]');
      if (demoBtn) demoBtn.onclick = async e => {
        const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'מכינים את ההתנסות…';
        try {
          await ctx.api.startDemo();
          if (await ctx.reloadSession()) ctx.go('');
        } catch (ex) {
          const el = root.querySelector('[data-demo-err]');
          const m = String(ex.message || ex.code || '');
          el.innerHTML = (/anonymous.*disabled|anonymous_provider_disabled/i.test(m) ? 'ההתנסות עוד לא הופעלה. אפשר לנסות שוב מאוחר יותר.'
            : 'לא הצלחנו להיכנס להתנסות. כדאי לנסות שוב בעוד דקה.') + `<br><span class="xs ltr" dir="ltr">${m.replace(/[<>&]/g, '').slice(0, 160)}</span>`;
          el.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'כניסה להתנסות';
        }
      };
      root.querySelector('[data-form]').addEventListener('submit', async e => {
        e.preventDefault();
        const btn = e.target.querySelector('button'); btn.disabled = true;
        try {
          await ctx.api.signIn(root.querySelector('#em').value, root.querySelector('#pw').value, root.querySelector('#role')?.value);
          if (await ctx.api.mfaNeeded?.()) return ctx.go('login?mfa=1');
          const ok = await ctx.reloadSession();
          if (ok) ctx.go(''); else btn.disabled = false;
        } catch (ex) {
          const el = root.querySelector('[data-err]'); el.textContent = msg(ex); el.classList.remove('hidden'); btn.disabled = false;
        }
      });
    },
  };
}
