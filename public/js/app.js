// נקודת הכניסה: בחירת שרת, התחברות, ניתוב ומבנה העמוד
import { esc, icon, toast } from './ui.js';
import { flushQueue, queueSize } from './offline.js';
import { initAnalytics, setArea } from './analytics.js';
import { mountA11yButton } from './a11y.js';

const cfg = window.APP_CONFIG || {};
let api;
if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
  const { SupabaseBackend } = await import('./backend/supabase.js');
  api = new SupabaseBackend(cfg);
} else {
  const { DemoBackend } = await import('./backend/demo.js');
  api = new DemoBackend('content/');
}

// הגדרות תצוגה מקומיות
const prefs = JSON.parse(localStorage.getItem('stagea-prefs') || '{}');
export function applyPrefs() {
  const dark = prefs.theme === 'dark';   // ברירת המחדל: בהיר
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.text = prefs.text || 'm';
  // התאמות נגישות מהתפריט (a11y.js)
  for (const k of ['contrast', 'links', 'motion', 'spacing']) {
    if (prefs[k]) document.documentElement.dataset[k] = prefs[k]; else delete document.documentElement.dataset[k];
  }
}
export function setPref(k, v) { prefs[k] = v; localStorage.setItem('stagea-prefs', JSON.stringify(prefs)); applyPrefs(); }
export function getPref(k) { return prefs[k]; }
applyPrefs();

// קישורי הזמנה/איפוס מגיעים עם פרטי התחברות ב-hash. קוראים אותם לפני הניתוב.
const authHash = new URLSearchParams(location.hash.startsWith('#access_token') || location.hash.includes('error_description') ? location.hash.slice(1) : '');
let pendingSetPassword = ['invite', 'recovery'].includes(authHash.get('type'));
const authError = authHash.get('error_description');

export const ctx = {
  api, cfg, session: null, profile: null, role: null, topics: [], sessions: [],
  go(path) { if (location.hash !== '#/' + path) location.hash = '#/' + path; else route(); },
  refresh: () => route(),
  isStaff() { return ctx.role === 'admin' || ctx.role === 'lecturer'; },
};

const VIEWS = {
  '': () => import('./views/dashboard.js'),
  sessions: () => import('./views/sessions.js'),
  session: () => import('./views/session.js'),
  quiz: () => import('./views/quiz.js'),
  result: () => import('./views/result.js'),
  practice: () => import('./views/practice.js'),
  bank: () => import('./views/bank.js'),
  exams: () => import('./views/exams.js'),
  glossary: () => import('./views/glossary.js'),
  files: () => import('./views/files.js'),
  admin: () => import('./views/admin.js'),
  settings: () => import('./views/settings.js'),
  me: () => import('./views/usage.js'),
  ask: () => import('./views/ask.js'),
  present: () => import('./views/present.js'),
  live: () => import('./views/live.js'),
  notes: () => import('./views/present.js'),
  login: () => import('./views/login.js'),
  'set-password': () => import('./views/login.js'),
  welcome: () => import('./views/login.js'),
  forgot: () => import('./views/login.js'),
  reset: () => import('./views/login.js'),
  accessibility: () => import('./views/accessibility.js'),
  policies: () => import('./views/policies.js'),
  'my-data': () => import('./views/mydata.js'),
};
const PUBLIC = new Set(['login', 'set-password', 'forgot', 'reset', 'welcome', 'accessibility', 'policies']);

function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  return { name: parts[0] || '', params: parts.slice(1), query: new URLSearchParams(query) };
}

const NAV = [
  ['', 'home', 'בית'],
  ['sessions', 'sessions', 'המפגשים'],
  ['practice', 'review', 'תרגול'],
  ['exams', 'exam', 'מבחני הדמיה'],
  ['ask', 'ask', 'שאלו את החומר'],
  ['glossary', 'glossary', 'מילון מונחים'],
  ['files', 'folder', 'קבצים'],
];

function navHtml(active, due) {
  const item = ([path, ic, label]) => {
    const cur = active === path || (path && path !== 'admin' && active.startsWith(path + '/')) || (path === 'practice' && active === 'bank') ? ' aria-current="page"' : '';
    const count = path === 'practice' && due ? `<span class="count num" title="שאלות לחזרה היום">${due}</span>` : '';
    return `<a class="item" href="#/${path}"${cur} title="${esc(label)}">${icon(ic)}<span class="txt">${esc(label)}</span>${count}</a>`;
  };
  const staff = ctx.isStaff() ? `<div class="nav-group"><div class="label">למרצים</div>${item(['admin', 'admin', 'ניהול המתמחים'])}${item(['admin/cohort', 'sessions', 'לוח המפגשים'])}${item(['admin/track', 'target', 'מי צריך עזרה'])}${item(['admin/usage', 'chart', 'ניתוח שימוש'])}${item(['admin/reminders', 'mail', 'תזכורות'])}${item(['admin/content', 'lock', 'פתיחת חומר'])}${ctx.role === 'admin' ? item(['admin/org', 'users', 'מחזורים ומרצים']) : ''}</div>` : '';
  return `<nav class="nav" aria-label="ניווט ראשי">
    <a class="brand" href="#/"><span class="brand-mark" aria-hidden="true">א</span><span class="brand-name">שלב א'<small>פסיכיאטריה של הילד והמתבגר</small></span></a>
    <div class="nav-group">${NAV.map(item).join('')}${!ctx.isStaff() && cfg.showMyInsights !== false ? item(['me', 'chart', 'ההתקדמות שלי']) : ''}</div>
    ${staff}
    <div class="spacer"></div>
    <div class="nav-group">
      ${item(['settings', 'settings', 'הגדרות'])}
      <button class="item logout" data-logout title="יציאה">${icon('logout')}<span class="txt">יציאה</span></button>
      <a class="a11y-link txt" href="#/policies">מדיניות ותנאי שימוש כלליים</a>
      <a class="a11y-link txt" href="#/accessibility">הצהרת נגישות</a>
    </div></nav>`;
}
// טלפון: ארבעה יעדים קבועים ו"עוד", שפותח את כל השאר. כך כל מה שיש בתפריט הצד זמין גם בטלפון.
function moreItems() {
  const staff = ctx.isStaff();
  return [
    ...(staff ? [['exams', 'exam', 'מבחני הדמיה']] : []),
    ['ask', 'ask', 'שאלו את החומר'],
    ['glossary', 'glossary', 'מילון מונחים'],
    ...(!staff && cfg.showMyInsights !== false ? [['me', 'chart', 'ההתקדמות שלי']] : []),
    ...(staff ? [['admin/cohort', 'sessions', 'לוח המפגשים'], ['admin/track', 'target', 'מי צריך עזרה'], ['admin/usage', 'chart', 'ניתוח שימוש'], ['admin/reminders', 'mail', 'תזכורות'],
      ['admin/content', 'lock', 'פתיחת חומר'], ...(ctx.role === 'admin' ? [['admin/org', 'users', 'מחזורים ומרצים']] : [])] : []),
    ['settings', 'settings', 'הגדרות'],
  ];
}
function bottomNavHtml(active, due) {
  const items = ctx.isStaff()
    ? [['', 'home', 'בית'], ['sessions', 'sessions', 'מפגשים'], ['admin', 'admin', 'מתמחים'], ['practice', 'review', 'תרגול']]
    : [['', 'home', 'בית'], ['sessions', 'sessions', 'מפגשים'], ['practice', 'review', 'תרגול'], ['exams', 'exam', 'מבחנים']];
  const more = moreItems();
  const isCur = p => active === p || (p && p !== 'admin' && active.startsWith(p + '/')) || (p === 'practice' && active === 'bank');
  const moreCur = more.some(([p]) => isCur(p));
  return `<nav class="bottom-nav" aria-label="ניווט">${items.map(([p, ic, l]) => {
    const c = p === 'practice' && due ? `<span class="count num">${due}</span>` : '';
    return `<a href="#/${p}"${isCur(p) ? ' aria-current="page"' : ''}>${icon(ic, 22)}<span>${l}</span>${c}</a>`;
  }).join('')}<button type="button" data-more-nav aria-expanded="false" aria-controls="more-sheet" ${moreCur ? 'aria-current="page"' : ''}>${icon('menu', 22)}<span>עוד</span></button></nav>
  <div class="sheet-back" data-sheet-back hidden></div>
  <div class="sheet" id="more-sheet" role="dialog" aria-label="עוד" hidden>
    ${more.map(([p, ic, l]) => `<a class="sheet-item" href="#/${p}"${isCur(p) ? ' aria-current="page"' : ''}>${icon(ic)}<span>${l}</span></a>`).join('')}
    <button type="button" class="sheet-item logout" data-logout>${icon('logout')}<span>יציאה</span></button>
    <div class="sheet-links small"><a href="#/policies">מדיניות ותנאי שימוש כלליים</a><a href="#/accessibility">הצהרת נגישות</a></div>
  </div>`;
}

let dueCache = 0;
export function setDue(n) { dueCache = n; document.querySelectorAll('.count.num').forEach(c => (c.textContent = n || '')); }

function shell(active, view) {
  const app = document.getElementById('app');
  const aside = view.aside ? `<aside class="aside" aria-label="מידע נוסף">${view.aside}</aside>` : '';
  app.innerHTML = `
    <div class="shell ${view.aside ? '' : 'no-aside'}">
      ${navHtml(active, dueCache)}
      <main id="main" class="main" tabindex="-1">
        <header class="mobile-head">
          <a class="brand" href="#/"><span class="brand-mark" aria-hidden="true">א</span><span class="brand-name">שלב א'</span></a>
          <a class="icon-btn" href="#/settings" aria-label="הגדרות">${icon('settings')}</a>
        </header>
        ${ctx.profile?.is_demo ? `<div class="demo-bar" role="status"><span>מצב התנסות: נכנסתם כמתמחה לדוגמה. אפשר לנסות הכול וההתקדמות נמחקת לאחר מספר ימים.</span><button type="button" class="btn ghost" data-logout>יציאה</button></div>` : ''}
        <div class="inner">${view.main}</div>
      </main>
      ${aside}
    </div>
    ${bottomNavHtml(active, dueCache)}
    ${queueSize() ? `<div class="offline-pill">${queueSize()} תשובות ממתינות לסנכרון</div>` : ''}`;
  app.querySelectorAll('[data-logout]').forEach(b => b.addEventListener('click', async () => { await api.signOut(); ctx.session = null; ctx.profile = null; ctx.go('login'); }));
  const sheet = app.querySelector('#more-sheet'), back = app.querySelector('[data-sheet-back]'), mb = app.querySelector('[data-more-nav]');
  const setSheet = open => { sheet.hidden = back.hidden = !open; mb.setAttribute('aria-expanded', String(open)); if (open) sheet.querySelector('.sheet-item')?.focus(); };
  mb?.addEventListener('click', () => setSheet(sheet.hidden));
  back?.addEventListener('click', () => setSheet(false));
  sheet?.addEventListener('keydown', e => { if (e.key === 'Escape') { setSheet(false); mb.focus(); } });
}

let routeSeq = 0;
async function route() {
  const seq = ++routeSeq;
  const r = parse();
  const loader = VIEWS[r.name];
  if (!loader) return ctx.go('');

  if ((r.name === 'accessibility' || r.name === 'policies') && !ctx.profile) await loadSession().catch(() => false);
  if (!PUBLIC.has(r.name) && !ctx.profile) {
    const ok = await loadSession();
    if (!ok) return ctx.go('login');
  }
  setArea(...areaOf(r));
  // יציאה ממסך מלא של האתר (מצגת, שיעור מקוון): מנקים אותו מיד, גם אם המסך הבא עוד נטען
  const appEl = document.getElementById('app');
  if (!['present', 'notes', 'live'].includes(r.name) && appEl.querySelector(':scope > .present, :scope > .live')) {
    appEl.innerHTML = '<div class="route-wait" role="status">טוען…</div>';
  }
  // טעינה ארוכה: פס התקדמות דק בראש המסך, כדי שיהיה ברור שמשהו קורה
  const slow = setTimeout(() => document.body.classList.add('route-loading'), 250);
  const done = () => { clearTimeout(slow); if (seq === routeSeq) document.body.classList.remove('route-loading'); };
  try {
    const mod = await loader().catch(e => { done(); throw e; });
    const view = await Promise.resolve(mod.default(ctx, r)).finally(done);
    if (seq !== routeSeq || !view) return;
    if (view.bare) {
      document.getElementById('app').innerHTML = view.main;
    } else {
      shell(view.active ?? r.name, view);
    }
    const root = document.getElementById('app');
    await view.mount?.(root);
    // בטלפון שורת הלשוניות נגללת לצד: מוודאים שהלשונית הנבחרת נראית
    root.querySelectorAll('.tabs [aria-current]').forEach(t => { const bar = t.parentElement; if (bar.scrollWidth > bar.clientWidth) bar.scrollLeft += t.getBoundingClientRect().left - bar.getBoundingClientRect().left - 16; });
    if (!view.keepScroll) window.scrollTo(0, 0);
    document.title = (view.title ? view.title + ' | ' : '') + (cfg.programName || "שלב א'");
  } catch (e) {
    console.error(e);
    // קובץ של האתר לא נטען (עדכון גרסה באמצע, או ניתוק רגעי): טוענים את הדף מחדש פעם אחת, בלי להציג שגיאה
    if (/dynamically imported module|Importing a module script failed|error loading dynamically/i.test(e.message || '')) {
      let last = 0; try { last = Number(sessionStorage.getItem('reloadedAt') || 0); } catch {}
      if (Date.now() - last > 60000) { try { sessionStorage.setItem('reloadedAt', String(Date.now())); } catch {} location.reload(); return; }
    }
    if (e.code === 'session_locked' || e.code === 'exam_locked') toast('התוכן הזה עוד לא נפתח');
    const msg = `<div class="alert bad">משהו השתבש בטעינה. כדאי לרענן את הדף. (${esc(e.message)})</div>`;
    const inner = document.getElementById('app').querySelector('.inner');
    if (inner) inner.insertAdjacentHTML('afterbegin', msg);
    else if (ctx.profile) shell(r.name, { main: msg, title: 'שגיאה' });   // שגיאה לפני שהמסגרת נבנתה: לא משאירים מסך ריק

  }
}

// לאיזה אזור נזקף הזמן הפעיל. מודדים רק מתמחים.
function areaOf(r) {
  if (PUBLIC.has(r.name) || !ctx.profile || ctx.isStaff()) return [null];
  if (r.name === 'session') {
    const tab = r.params[1] || 'prep';
    return [tab, Number(r.params[0]) || null, { idle: tab === 'learn' ? 'deck' : tab === 'practice' ? 'quiz' : 'base' }];
  }
  if (r.name === 'quiz') return ['quiz', null, { idle: 'quiz' }];
  return [r.name || 'home'];
}

async function loadSession() {
  const s = await api.getSession();
  if (!s) return false;
  if (!s.profile) {
    await api.signOut();
    toast(s.disabled ? 'הגישה לחשבון הושבתה. אפשר לפנות למרצה.' : 'החשבון לא נמצא. אפשר לפנות למרצה.', 5000);
    return false;
  }
  if (await api.mfaNeeded?.()) { ctx.go('login?mfa=1'); return false; }
  ctx.session = s; ctx.profile = s.profile; ctx.role = s.profile.role;
  api.role = ctx.role; api.uid = s.user.id; api.cohortId = s.profile.cohort_id;
  [ctx.topics, ctx.sessions] = await Promise.all([api.getMapTopics(), api.getSessions()]);
  api.touch();
  if (!ctx.isStaff()) initAnalytics(api);
  api.summary().then(x => setDue(x.review_due)).catch(() => {});
  return true;
}
ctx.reloadSession = async () => { ctx.profile = null; return loadSession(); };


// סנכרון תשובות שנשמרו בזמן ניתוק
window.addEventListener('online', () => flushQueue(api).then(n => { if (n) { toast(`${n} תשובות סונכרנו`); route(); } }));

window.addEventListener('hashchange', route);
mountA11yButton();
if (authError) {
  history.replaceState(null, '', location.pathname + '#/login?expired=1');
} else if (pendingSetPassword) {
  // ממתינים רגע שהספרייה תשמור את ההתחברות מהקישור
  await new Promise(r => setTimeout(r, 300));
  history.replaceState(null, '', location.pathname + '#/set-password');
} else if (location.hash.startsWith('#access_token')) {
  history.replaceState(null, '', location.pathname + '#/');
}
route();
flushQueue(api);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
