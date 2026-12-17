// שמירת מעטפת האתר וחומרי קריאה שכבר נפתחו, לשימוש בלי חיבור
const SHELL = 'stagea-shell-v48';
const DATA = 'stagea-data-v1';
const SHELL_FILES = ['./', 'index.html', 'css/app.css', 'config.js', 'manifest.webmanifest', 'icons/icon.svg',
  'js/app.js', 'js/ui.js', 'js/offline.js', 'js/backend/supabase.js', 'js/backend/demo.js', 'js/backend/demo-usage.js', 'js/analytics.js', 'js/insights.js', 'js/schedule.js', 'js/holidays.js', 'js/neural.js', 'js/glowbar.js', 'js/material.js', 'js/a11y.js', 'js/last.js', 'js/tts.js',
  ...['dashboard', 'sessions', 'session', 'quiz', 'result', 'practice', 'bank', 'exams', 'glossary', 'admin', 'settings', 'present', 'login', 'common', 'blocks', 'deck', 'reading', 'usage', 'cohort', 'calendar', 'tasks', 'podcast', 'ask', 'accessibility', 'policies', 'mydata', 'lessondeck', 'files', 'live'].map(v => `js/views/${v}.js`)];

self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => ![SHELL, DATA].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // קובצי שמע: ישר מהרשת, בלי מטמון. הדפדפן מבקש אותם בחלקים (Range), ומטמון שמחזיר את כל הקובץ שובר את הנגינה בספארי
  if (url.pathname.includes('/audio/') && !url.pathname.endsWith('.json')) return;
  // תוכן המפגשים, המפה והמילון (קריאה בלבד): רשת קודם, ואם אין חיבור – מהזיכרון
  const readable = /\/rest\/v1\/(session_content|sessions|map_topics|glossary|session_lecturer)/.test(url.pathname) || url.pathname.includes('/content/');
  if (readable) {
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(DATA).then(c => c.put(req, copy)); return res; })
      .catch(() => caches.match(req)));
    return;
  }
  // קבצי האתר עצמו: רשת קודם, כדי שעדכון (כולל config.js) ייראה מיד. בלי חיבור: מהזיכרון
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req)));
    return;
  }
  // גופנים וספריות חיצוניות עם גרסה קבועה: מהזיכרון קודם
  if (url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com') || url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); } return res; })));
  }
});
