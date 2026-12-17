// מערכת ניהול למרצה ולמנהל
import { esc, bidi, rich, icon, toast, modal, confirmBox, copyText, fmtDate, fmtDateTime, relDays, pct, heatmap, download } from '../ui.js';
import { topicName, fmtShort } from './common.js';

const TABS = [['people', 'מתמחים'], ['cohort', 'לוח המפגשים'], ['track', 'מי צריך עזרה'], ['usage', 'ניתוח שימוש'], ['reminders', 'תזכורות'], ['content', 'פתיחת חומר'], ['org', 'מחזורים ומרצים']];

// הסבר לכישלון הרשאה בפונקציית ניהול המשתמשים
const WHY = {
  no_token: 'השרת לא קיבל את פרטי ההתחברות. כדאי לצאת ולהיכנס מחדש',
  bad_token: 'השרת לא זיהה את ההתחברות. כדאי לצאת ולהיכנס מחדש; אם זה חוזר, מפתחות הפונקציה בשרת לא תקינים',
  no_profile: 'לחשבון אין פרופיל במסד הנתונים',
  profile_read_failed: 'הפונקציה בשרת לא מצליחה לקרוא את מסד הנתונים (מפתח השרת)',
  disabled: 'החשבון מושבת',
  role_resident: 'החשבון מוגדר כמתמחה ולא כמרצה או מנהל',
};
export default async function adminView(ctx, r) {
  if (!ctx.isStaff()) { ctx.go(''); return null; }
  const { api } = ctx;
  const tab0 = r.params[0] || 'people';
  const tab = tab0 === 'org' && ctx.role !== 'admin' ? 'people' : tab0;   // מחזורים ומרצים: מנהל בלבד
  const cohorts = await api.cohorts();
  const cid = r.query.get('c') || localStorage.getItem('stagea-cohort') || cohorts[0]?.id;
  if (cid) localStorage.setItem('stagea-cohort', cid);
  const isAdmin = ctx.role === 'admin';
  const tabs = TABS.filter(([k]) => k !== 'org' || isAdmin);

  const H1 = { people: 'ניהול המתמחים', cohort: 'לוח המפגשים', track: 'מי צריך עזרה', usage: 'ניתוח שימוש', reminders: 'תזכורות במייל', content: 'פתיחת חומר', org: 'מחזורים ומרצים' };
  const head = `<div class="section-head"><h1>${H1[tab] || 'ניהול המתמחים'}</h1>
      ${cohorts.length > 1 ? `<label class="row small">מחזור <select class="input" style="width:auto" data-cohort>${cohorts.map(c => `<option value="${c.id}" ${c.id === cid ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` : cohorts[0] ? `<span class="chip">${esc(cohorts[0].name)}</span>` : ''}</div>
    ${api.demo ? '<div class="alert">מצב הדגמה: הנתונים כאן לדוגמה, והקישורים שנוצרים אינם אמיתיים.</div>' : ''}
    <nav class="tabs" aria-label="ניהול">${tabs.map(([k, l]) => `<a href="#/admin/${k}" ${k === tab ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;

  if (!cid && tab !== 'org' && tab !== 'content') {
    return { active: 'admin', title: 'ניהול', main: head + `<div class="card empty">אין עדיין מחזורים. ${isAdmin ? '<a href="#/admin/org">ליצירת מחזור</a>' : 'השיוך למחזור נעשה על ידי אחראי התוכנית.'}</div>` };
  }
  const usage = async (c, id) => (await import('./usage.js')).adminUsage(c, id, r);
  const cohort = async (c, id, all) => (await import('./cohort.js')).adminCohort(c, id, all);
  const reminders = async (c, id) => (await import('./reminders.js')).adminReminders(c, id);
  const body = await ({ people, cohort, track, usage, reminders, content, org }[tab] || people)(ctx, cid, cohorts);
  return {
    active: tab === 'people' ? 'admin' : 'admin/' + tab, title: H1[tab] || 'ניהול', main: head + body.html,
    mount(root) {
      root.querySelector('[data-cohort]')?.addEventListener('change', e => { localStorage.setItem('stagea-cohort', e.target.value); ctx.refresh(); });
      body.mount?.(root);
    },
  };
}

// ---------- קישור בטוח ----------
// הקישור של Supabase חד-פעמי, ו-WhatsApp/iMessage פותחים אותו לבד כדי ליצור תצוגה מקדימה, וכך "שורפים" אותו.
// לכן שולחים קישור לדף באתר שלנו (#/welcome), והקוד החד-פעמי מנוצל רק כשהאדם לוחץ "המשך".
export function safeLink(link) {
  try {
    const u = new URL(link), t = u.searchParams.get('token'), k = u.searchParams.get('type');
    if (t && k) return `${location.origin}${location.pathname}#/welcome?t=${encodeURIComponent(t)}&k=${encodeURIComponent(k)}`;
  } catch { /* קישור הדגמה */ }
  return link;
}

// ---------- הודעת הזמנה מוכנה ----------
function inviteMessage(name, link, expires, reset = false) {
  const when = expires ? new Date(expires).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  return reset
    ? `שלום ${name || ''},\nזה קישור לקביעת סיסמה חדשה לאתר ההכנה לשלב א':\n${link}\nהקישור חד-פעמי${when ? ` ובתוקף עד ${when}` : ''}.`
    : `שלום ${name || ''},\nהוזמנת לאתר ההכנה לבחינת שלב א' בפסיכיאטריה של הילד והמתבגר.\nלקביעת סיסמה וכניסה:\n${link}\nהקישור חד-פעמי${when ? ` ובתוקף עד ${when}` : ''}. אם פג תוקפו, אפשר לבקש ממני קישור חדש.`;
}
function linkModal(title, name, res, reset = false) {
  res = { ...res, link: safeLink(res.link) };
  const text = inviteMessage(name, res.link, res.expires_at, reset);
  modal(`<h2>${esc(title)}</h2>
    <p class="small">מעתיקים את ההודעה ושולחים אותה בוואטסאפ, ב-SMS או במייל. לחיצה על הקישור מובילה לקביעת סיסמה ולכניסה לאתר.</p>
    <div class="field"><label>ההודעה</label><textarea class="input" rows="6" readonly>${esc(text)}</textarea></div>
    <div class="row"><button class="btn" data-c2>${icon('copy', 16)} העתקת ההודעה</button><button class="btn ghost" data-close>סגירה</button></div>
    <details class="fold"><summary><span class="small">רק הקישור, בלי ההודעה</span></summary><div class="body"><div class="field"><label>הקישור</label><div class="copybox"><input class="input" readonly value="${esc(res.link)}" aria-label="קישור"><button class="btn secondary" data-c1>${icon('copy', 16)} העתקה</button></div></div>
    </div></details>
    ${res.expires_at ? `<p class="xs muted">הקישור בתוקף עד ${fmtDateTime(res.expires_at)}. אחרי זה מפיקים חדש מטבלת המתמחים.</p>` : ''}`, {
    label: title,
    onMount: m => { m.querySelector('[data-c1]').onclick = () => copyText(res.link); m.querySelector('[data-c2]').onclick = () => copyText(text); },
  });
}

// ---------- מתמחים ----------
async function people(ctx, cid, cohorts = []) {
  const { api } = ctx;
  const cname = cohorts.find(c => c.id === cid)?.name || '';
  const rows = await api.cohortOverview(cid);
  const [sessions, exams] = await Promise.all([api.getSessions(), api.getExams()]);
  const delReqs = rows.filter(p => p.delete_requested_at);
  const status = p => p.delete_requested_at ? '<span class="chip bad">ביקש מחיקה</span>' : p.disabled ? '<span class="chip gray">הגישה הושבתה</span>' : p.activated_at ? '<span class="chip ok">פעיל</span>' : '<span class="chip">הוזמן, עוד לא נכנס</span>';
  const html = `
    <div class="row between">
      <p class="muted small" style="margin:0">${rows.length} מתמחים במחזור <strong>${esc(cname)}</strong>${cohorts.length > 1 ? ' · מחליפים מחזור בבחירה למעלה' : ''}</p>
      <div class="row"><button class="btn sm ghost" data-export>${icon('download', 16)} ייצוא ל-Excel</button>
      <button class="btn" data-add>${icon('admin', 18)} הוספת מתמחה</button></div>
    </div>
    ${delReqs.length ? `<div class="alert bad" role="status"><strong>בקשות מחיקה:</strong> ${delReqs.map(p => esc(p.full_name)).join(', ')}. כדי למחוק, לוחצים "עוד" בשורה של המתמחה ואז "מחיקת החשבון וכל הנתונים".</div>` : ''}
    <section class="card tight">
      ${rows.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>שם</th><th>מצב</th><th>כניסה אחרונה</th><th>שאלות</th><th>מבחני הדמיה</th><th></th></tr></thead><tbody>
      ${rows.map(p => `<tr><td><strong>${esc(p.full_name)}</strong><div class="xs muted ltr">${esc(p.email)}</div></td><td>${status(p)}</td>
        <td class="small">${p.last_seen_at ? relDays(p.last_seen_at) : '<span class="muted">עוד לא</span>'}</td>
        <td class="small num">${p.answered ? `${p.answered} · ${pct(p.correct, p.answered)}% נכונות` : '<span class="muted">—</span>'}</td>
        <td class="small num">${p.exams.length ? p.exams.map(e => `<span class="chip ${e.score / e.total >= .65 ? 'ok' : 'bad'}">${e.num}: ${pct(e.score, e.total)}%</span>`).join(' ') : '<span class="muted">—</span>'}</td>
        <td><div class="row" style="gap:6px;flex-wrap:nowrap">
          <button class="btn sm secondary" data-link="${p.id}" data-name="${esc(p.full_name)}" data-act="${p.activated_at ? 1 : 0}">${p.activated_at ? 'קישור לסיסמה חדשה' : 'קישור כניסה'}</button>
          <button class="btn sm ghost" data-more="${p.id}">עוד</button></div></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty"><p>עוד אין מתמחים. לוחצים על "הוספת מתמחה", ושולחים לכל אחד את הקישור שמתקבל.</p></div>'}
    </section>
    <p class="small muted">האתר לא שולח מיילים. לכל מתמחה מתקבל קישור כניסה חד-פעמי עם הודעה מוכנה, ואותו שולחים בוואטסאפ, ב-SMS או במייל. אם הקישור פג (אחרי 24 שעות), מפיקים חדש באותו כפתור.</p>`;

  return {
    html,
    mount(root) {
      root.querySelector('[data-add]').onclick = () => addModal(ctx, cid);
      root.querySelectorAll('[data-link]').forEach(b => b.onclick = async () => {
        try {
          const res = await api.manage('reset_link', { user_id: b.dataset.link });
          linkModal(b.dataset.act === '1' ? 'קישור לסיסמה חדשה' : 'קישור כניסה חדש', b.dataset.name, res, b.dataset.act === '1');
        } catch (err) { toast('לא הצלחתי להפיק קישור: ' + err.message); }
      });
      root.querySelectorAll('[data-more]').forEach(b => b.onclick = () => moreModal(ctx, rows.find(p => p.id === b.dataset.more), sessions, exams, cohorts, cid));
      root.querySelector('[data-export]')?.addEventListener('click', () => exportExcel(ctx, cid, rows));
    },
  };
}

function addModal(ctx, cid) {
  modal(`<h2>הוספת מתמחה</h2>
    <form class="stack" data-one>
      <div class="field"><label for="nm">שם מלא</label><input id="nm" name="full_name" class="input" required autofocus></div>
      <div class="field"><label for="ml">דואר אלקטרוני</label><input id="ml" name="email" class="input ltr" type="email" dir="ltr" required></div>
      <div class="row"><button class="btn">יצירת קישור כניסה</button><button type="button" class="btn ghost" data-close>ביטול</button></div>
    </form>
    <details class="fold"><summary><span class="small">יש לך רשימה של כמה מתמחים? (קובץ Excel או CSV)</span></summary><div class="body">
      <p class="small">ב-Excel: עמודה אחת עם שמות ועמודה אחת עם כתובות דואר. שומרים בתור "CSV UTF-8" ומעלים כאן.</p>
      <input type="file" accept=".csv,text/csv" class="input" data-csv aria-label="קובץ רשימה">
      <div data-csv-out></div></div></details>`, {
    label: 'הוספת מתמחה',
    onMount: (m, close) => {
      m.querySelector('[data-one]').addEventListener('submit', async e => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target));
        try {
          const res = await ctx.api.manage('invite', { ...fd, cohort_id: cid });
          close(); linkModal('המתמחה נוסף', fd.full_name, res); setTimeout(() => ctx.refresh(), 50);
        } catch (err) { toast(err.code === 'user_exists' ? 'כבר יש חשבון עם הכתובת הזו. אפשר להפיק עבורו קישור מהטבלה.' : 'ההוספה נכשלה: ' + (err.code || err.message) + (err.detail?.why ? ` (${WHY[err.detail.why.startsWith('bad_token') ? 'bad_token' : err.detail.why] || ''} · ${err.detail.why})` : ''), 7000); }
      });
      m.querySelector('[data-csv]').addEventListener('change', async e => {
        const file = e.target.files[0]; if (!file) return;
        const rowsIn = parseCsv(await file.text());
        const out = m.querySelector('[data-csv-out]');
        if (!rowsIn.length) { out.innerHTML = '<div class="alert bad">לא מצאתי בקובץ כתובות דואר. כדאי לוודא שיש בו עמודה עם כתובות.</div>'; return; }
        out.innerHTML = `<p class="small">נמצאו ${rowsIn.length} מתמחים.</p><button class="btn" data-go>להוסיף את כולם</button>`;
        out.querySelector('[data-go]').onclick = async () => {
          out.innerHTML = '<p class="small">מוסיף...</p>';
          try {
            const { results } = await ctx.api.manage('invite_bulk', { rows: rowsIn, cohort_id: cid });
            results.forEach(r => { if (r.link) r.link = safeLink(r.link); });
            const ok = results.filter(r => r.link);
            const allText = ok.map(r => inviteMessage(r.full_name, r.link, r.expires_at)).join('\n\n------\n\n');
            out.innerHTML = `<div class="row"><span class="chip ok">${ok.length} נוספו</span>${results.length - ok.length ? `<span class="chip bad">${results.length - ok.length} לא נוספו</span>` : ''}</div>
              <p class="small">לכל מתמחה יש הודעה מוכנה עם הקישור שלו. אפשר להעתיק אחת-אחת, או את כולן יחד.</p>
              <div class="table-wrap"><table class="data"><tbody>
              ${results.map(r => `<tr><td>${esc(r.full_name || r.email)}</td><td>${r.link
                ? `<button class="btn sm secondary" data-one-msg="${esc(r.link)}" data-n="${esc(r.full_name || '')}" data-x="${esc(r.expires_at)}">${icon('copy', 14)} העתקת ההודעה</button>`
                : `<span class="chip bad">${r.error === 'user_exists' ? 'כבר קיים' : r.error === 'invalid_email' ? 'כתובת לא תקינה' : 'נכשל'}</span>`}</td></tr>`).join('')}</tbody></table></div>
              <div class="row"><button class="btn sm" data-all>${icon('copy', 16)} העתקת כל ההודעות</button><button class="btn sm ghost" data-dl>${icon('download', 16)} הורדה כקובץ</button></div>`;
            out.querySelector('[data-all]').onclick = () => copyText(allText);
            out.querySelector('[data-dl]').onclick = () => download('invite-links.csv', new Blob(['﻿שם,דואר,קישור\n' + ok.map(r => [r.full_name, r.email, r.link].map(csvCell).join(',')).join('\n')], { type: 'text/csv' }));
            out.querySelectorAll('[data-one-msg]').forEach(b => b.onclick = () => copyText(inviteMessage(b.dataset.n, b.dataset.oneMsg, b.dataset.x)));
            ctx.refresh();
          } catch (err) { out.innerHTML = `<div class="alert bad">${esc(err.message)}</div>`; }
        };
      });
    },
  });
}

function moreModal(ctx, p, sessions, exams, cohorts = [], cid = null) {
  const others = cohorts.filter(c => c.id !== cid);
  modal(`<h2>${esc(p.full_name)}</h2>
    <p class="small muted" style="margin:0">במחזור: <strong>${esc(cohorts.find(c => c.id === cid)?.name || '')}</strong></p>
    <div class="stack">
      ${others.length ? `<div class="row" style="gap:8px"><select class="input" data-cto style="flex:1" aria-label="מחזור חדש">${others.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
        <button class="btn secondary" data-move>העברה למחזור</button></div>` : ''}
      <button class="btn secondary" data-ov>${icon('lock', 16)} פתיחת חומר לפני המועד</button>
      <div class="row" style="gap:8px"><label for="xt" class="small" style="flex:1">תוספת זמן בבחינות (התאמת נגישות)</label>
        <select class="input" id="xt" data-xt style="width:auto">${[[100, 'ללא'], [125, '25%'], [150, '50%'], [200, 'פי 2']].map(([v, l]) => `<option value="${v}" ${(p.exam_time_pct || 100) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <button class="btn ghost" data-dis>${p.disabled ? 'להחזיר את הגישה' : 'להשבית את הגישה (אפשר להחזיר אחר כך)'}</button>
      <button class="btn danger" data-del>${icon('x', 16)} מחיקת החשבון וכל הנתונים</button>
      <button class="btn ghost" data-close>סגירה</button>
    </div>`, {
    onMount: (m, close) => {
      m.querySelector('[data-ov]').onclick = () => { close(); overrideModal(ctx, p, sessions, exams); };
      m.querySelector('[data-xt]').onchange = async e => {
        const v = Number(e.target.value);
        try { await ctx.api.setExamTime(p.id, v); p.exam_time_pct = v; toast(v === 100 ? 'הזמן בבחינות חזר לרגיל' : 'תוספת הזמן נשמרה. היא תחול מהבחינה הבאה שתתחיל'); }
        catch (err) { toast('השמירה נכשלה: ' + (err.code || err.message)); }
      };
      m.querySelector('[data-move]')?.addEventListener('click', async () => {
        const to = m.querySelector('[data-cto]').value;
        try { await ctx.api.manage('set_cohort', { user_id: p.id, cohort_id: to }); close(); toast('המתמחה הועבר למחזור ' + (cohorts.find(c => c.id === to)?.name || '')); ctx.refresh(); }
        catch (e) { toast('ההעברה נכשלה: ' + (e.code || e.message)); }
      });
      m.querySelector('[data-dis]').onclick = async () => {
        await ctx.api.manage('set_disabled', { user_id: p.id, disabled: !p.disabled }); close(); toast(p.disabled ? 'הגישה הוחזרה' : 'הגישה הושבתה'); ctx.refresh();
      };
      m.querySelector('[data-del]').onclick = async () => {
        close();
        if (!(await confirmBox(`למחוק את ${p.full_name} ואת כל הנתונים (תשובות, ציונים, התקדמות)? אי אפשר לבטל את זה.`, { ok: 'למחוק לצמיתות', danger: true }))) return;
        await ctx.api.manage('delete_user', { user_id: p.id }); toast('נמחק'); ctx.refresh();
      };
    },
  });
}

function overrideModal(ctx, p, sessions, exams) {
  const has = (k, n) => p.overrides?.some(o => o.kind === k && o.ref === n);
  const lockedS = sessions.filter(s => !s.is_open), lockedE = exams.filter(e => !e.is_open && !e.demo);
  modal(`<h2>פתיחה מוקדמת ל${esc(p.full_name)}</h2>
    <p class="small">התוכן ייפתח רק למתמחה הזה, לפני המועד הכללי.</p>
    <div class="stack">${lockedS.map(s => `<label class="row small"><input type="checkbox" data-k="session" data-n="${s.num}" ${has('session', s.num) ? 'checked' : ''}> מפגש ${s.num} · ${bidi(s.title)}</label>`).join('') || '<p class="muted small">כל המפגשים פתוחים.</p>'}</div>
    <div class="stack">${lockedE.map(e => `<label class="row small"><input type="checkbox" data-k="exam" data-n="${e.num}" ${has('exam', e.num) ? 'checked' : ''}> ${esc(e.title)}</label>`).join('')}</div>
    <button class="btn" data-close>סיום</button>`, {
    onMount: m => m.querySelectorAll('input[type=checkbox]').forEach(c => c.onchange = async () => {
      try { await ctx.api.setOverride(p.id, c.dataset.k, Number(c.dataset.n), c.checked); p.overrides = (p.overrides || []).filter(o => !(o.kind === c.dataset.k && o.ref === Number(c.dataset.n))); if (c.checked) p.overrides.push({ kind: c.dataset.k, ref: Number(c.dataset.n) }); }
      catch (e) { toast('לא נשמר: ' + e.message); c.checked = !c.checked; }
    }),
  });
}

function parseCsv(text) {
  const out = [];
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const cells = line.split(/[,;\t]/).map(c => c.trim().replace(/^"|"$/g, ''));
    const email = cells.find(c => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c));
    if (!email) continue;
    const name = cells.filter(c => c && c !== email).join(' ');
    out.push({ email: email.toLowerCase(), full_name: name });
  }
  return out;
}
const csvCell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;

// ---------- מעקב קבוצתי ----------
async function track(ctx, cid) {
  const { api } = ctx;
  const [rows, stats, wrong] = await Promise.all([api.cohortOverview(cid), api.cohortTopicStats(cid), api.cohortTopWrong(cid, 20)]);
  const inactive = rows.filter(p => !p.disabled && (!p.last_practice || Date.now() - new Date(p.last_practice) > 7 * 86400000));
  const html = `
    <div class="stats">
      <div class="stat"><span class="ico">${icon('users')}</span><div><div class="l">נכנסו לאתר</div><div class="v num">${rows.filter(p => p.activated_at && !p.disabled).length} מתוך ${rows.length}</div></div></div>
      <div class="stat"><span class="ico">${icon('target')}</span><div><div class="l">תשובות נכונות בממוצע</div><div class="v num">${(() => { const a = rows.reduce((s, p) => s + p.answered, 0), c = rows.reduce((s, p) => s + p.correct, 0); return a ? pct(c, a) + '%' : '—'; })()}</div></div></div>
      <div class="stat"><span class="ico">${icon('clock')}</span><div><div class="l">לא תרגלו השבוע</div><div class="v num">${inactive.length}</div></div></div>
    </div>
    <section class="card stack"><h2>איפה הקבוצה חלשה</h2><p class="small muted">כל משבצת היא אחד מ-45 נושאי הבחינה. כתום: פחות מ-65% תשובות נכונות.</p>${heatmap(ctx.topics, stats, { onPick: n => toast(`נושא ${n}: ${topicName(ctx.topics, n)}`) })}</section>
    <section class="card stack"><h2>השאלות שהכי הרבה טועים בהן</h2>
      <p class="small muted">כדאי לעבור עליהן בשיעור. מופיעות שאלות שלפחות שניים ענו עליהן.</p>
      ${wrong.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>שאלה</th><th>נושא</th><th>מאיפה</th><th>טעויות</th></tr></thead><tbody>
        ${wrong.map(w => `<tr><td class="small">${rich(w.stem.slice(0, 160))}${w.stem.length > 160 ? '…' : ''}</td><td class="num">${w.map_topic}</td>
          <td class="small">${w.session ? `מפגש ${w.session}` : `מבחן הדמיה ${w.exam}`}</td><td><span class="chip bad num">${w.wrong} מתוך ${w.answered} טעו</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">עוד אין מספיק תשובות.</p>'}</section>
    <section class="card stack"><h2>לא תרגלו בשבוע האחרון</h2>
      ${inactive.length ? `<div class="list-box">${inactive.map(p => `<div class="li"><span>${esc(p.full_name)}</span><span class="small muted">${p.last_practice ? 'תרגול אחרון ' + relDays(p.last_practice) : p.activated_at ? 'אין עדיין תרגול' : 'החשבון לא הופעל'}</span></div>`).join('')}</div>` : '<p class="muted small">כולם תרגלו השבוע.</p>'}</section>
    <section class="card stack"><div class="row between"><h2>כל המתמחים</h2><button class="btn sm ghost" data-export>${icon('download', 16)} ייצוא ל-Excel</button></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>שם</th><th>שאלות</th><th>נכונות</th><th>תרגול אחרון</th>${Array.from({ length: 10 }, (_, i) => `<th class="num" title="מבחן הדמיה ${i + 1}">מ${i + 1}</th>`).join('')}</tr></thead><tbody>
      ${rows.map(p => `<tr><td>${esc(p.full_name)}</td><td class="num">${p.answered}</td><td class="num">${p.answered ? pct(p.correct, p.answered) + '%' : '—'}</td><td class="small">${p.last_practice ? relDays(p.last_practice) : '—'}</td>
        ${Array.from({ length: 10 }, (_, i) => { const e = p.exams.find(x => x.num === i + 1); return `<td class="num small">${e ? pct(e.score, e.total) + '%' : ''}</td>`; }).join('')}</tr>`).join('')}
      </tbody></table></div></section>`;
  return { html, mount(root) { root.querySelector('[data-export]').onclick = () => exportExcel(ctx, cid, rows, stats, wrong); } };
}

async function exportExcel(ctx, cid, rows, stats, wrong) {
  try {
    const XLSX = await import('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm');
    stats ??= await ctx.api.cohortTopicStats(cid);
    wrong ??= await ctx.api.cohortTopWrong(cid, 50);
    const wb = XLSX.utils.book_new();
    const people = rows.map(p => ({
      'שם': p.full_name, 'דואר': p.email, 'סטטוס': p.disabled ? 'מושבת' : p.activated_at ? 'פעיל' : 'הוזמן',
      'כניסה אחרונה': p.last_seen_at ? fmtDate(p.last_seen_at) : '', 'תשובות בתרגול': p.answered, 'אחוז הצלחה': p.answered ? pct(p.correct, p.answered) : '',
      ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => { const e = p.exams.find(x => x.num === i + 1); return [`נוסח ${i + 1}`, e ? pct(e.score, e.total) : '']; })),
    }));
    const topics = ctx.topics.map(t => { const s = stats.find(x => x.map_topic === t.num); return { 'נושא': t.num, 'שם הנושא': t.title, 'תשובות': s ? Number(s.answered) : 0, 'אחוז הצלחה': s ? pct(Number(s.correct), Number(s.answered)) : '' }; });
    const hard = wrong.map(w => ({ 'מזהה': w.question_id, 'שאלה': w.stem, 'נושא': w.map_topic, 'מקור': w.session ? `מפגש ${w.session}` : `נוסח ${w.exam}`, 'נענתה': Number(w.answered), 'שגויות': Number(w.wrong) }));
    for (const [name, data] of [['מתמחים', people], ['נושאי מפה', topics], ['שאלות קשות', hard]]) {
      const ws = XLSX.utils.json_to_sheet(data); ws['!views'] = [{ RTL: true }]; XLSX.utils.book_append_sheet(wb, ws, name);
    }
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.writeFile(wb, `stage-a-report-${new Date().toISOString().slice(0, 10)}.xlsx`);
  } catch (e) { toast('הייצוא נכשל: ' + e.message); }
}

// ---------- פתיחת תוכן ----------
// טעינת תוכן מקובץ: שולחים בחלקים כדי שכל בקשה תישאר קטנה
async function loadBundle(ctx, file, out) {
  const say = t => { out.textContent = t; };
  let b;
  try { b = JSON.parse(await file.text()); } catch { return say('הקובץ לא נקרא. צריך לבחור את content-bundle.json.'); }
  if (!b.map || !b.sessions || !b.questions) return say('זה לא קובץ תוכן של האתר.');
  const bad = b.questions.find(q => q.options?.length !== 4 || !(q.correct >= 0 && q.correct <= 3) || !q.explanation);
  if (bad) return say(`שאלה ${bad.id} לא תקינה. הטעינה בוטלה.`);
  const steps = [{ map: b.map, sessions: b.sessions, exams: b.exams || [], glossary: b.glossary || [] },
    ...(b.content || []).map(c => ({ content: [c] })),
    ...Array.from({ length: Math.ceil(b.questions.length / 100) }, (_, i) => ({ questions: b.questions.slice(i * 100, i * 100 + 100) }))];
  try {
    for (let i = 0; i < steps.length; i++) { say(`טוען… ${i + 1} מתוך ${steps.length}`); await ctx.api.loadContent(steps[i]); }
    say(`נטען: ${(b.content || []).length} מפגשים, ${b.questions.length} שאלות ו-${(b.glossary || []).length} מונחים. מצב הפתיחה של המפגשים לא השתנה.`);
    toast('התוכן נטען');
  } catch (e) { say('הטעינה נעצרה: ' + e.message + '. אפשר לנסות שוב, טעינה חוזרת לא מכפילה נתונים.'); }
}

async function content(ctx) {
  const [sessions, exams] = await Promise.all([ctx.api.getSessions(), ctx.api.getExams()]);
  const canLoad = ctx.role === 'admin' && ctx.api.loadContent;
  const sw = (k, n, on) => `<label class="row small" style="gap:8px"><input type="checkbox" data-open="${k}" data-n="${n}" ${on ? 'checked' : ''}> ${on ? 'פתוח' : 'סגור'}</label>`;
  return {
    html: `<section class="card stack"><h2>מפגשים</h2><p class="small muted">כשמסמנים "פתוח", כל המתמחים רואים את החומר והשאלות של המפגש. מומלץ לפתוח כמה ימים לפני המפגש.</p>
      <div class="table-wrap"><table class="data"><thead><tr><th>#</th><th>מפגש</th><th>תאריך</th><th>פתוח</th></tr></thead><tbody>
      ${sessions.map(s => `<tr><td class="num">${s.num}</td><td>${bidi(s.title)}</td><td class="num small">${fmtShort(s.date)}</td><td>${sw('session', s.num, s.is_open)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="card stack"><h2>מבחני הדמיה</h2><p class="small muted">לפי התוכנית: המבחן הראשון אחרי מפגש 18, וכולם פתוחים עד מפגש 23.</p>
      <div class="table-wrap"><table class="data"><thead><tr><th>מבחן</th><th>מועד מתוכנן</th><th>פתוח</th></tr></thead><tbody>
      ${exams.filter(e => !e.demo).map(e => `<tr><td>${esc(e.title.replace('נוסח', 'מבחן הדמיה'))}</td><td class="num small">${fmtShort(e.opens_on)}</td><td>${sw('exam', e.num, e.is_open)}</td></tr>`).join('')}</tbody></table></div></section>
      ${canLoad ? `<section class="card stack"><h2>עדכון התוכן</h2>
        <p class="small">כשמפגש חדש מוכן מקבלים קובץ <span class="ltr">content-bundle.json</span> ומעלים אותו כאן. הקובץ מעדכן חומרים, שאלות ומילון, ולא משנה מה פתוח ומה סגור. הקובץ כולל את התשובות, ולכן לא שולחים אותו למתמחים.</p>
        <input type="file" accept=".json,application/json" class="input" data-bundle aria-label="קובץ תוכן" style="max-width:420px">
        <p class="small" data-bundle-out aria-live="polite"></p></section>` : ''}`,
    mount(root) {
      root.querySelector('[data-bundle]')?.addEventListener('change', e => e.target.files[0] && loadBundle(ctx, e.target.files[0], root.querySelector('[data-bundle-out]')));
      root.querySelectorAll('[data-open]').forEach(c => c.onchange = async () => {
        try { await ctx.api.setOpen(c.dataset.open, Number(c.dataset.n), c.checked); c.parentElement.lastChild.textContent = c.checked ? ' פתוח' : ' סגור'; toast(c.checked ? 'נפתח' : 'נסגר'); }
        catch (e) { toast('לא נשמר: ' + e.message); c.checked = !c.checked; }
      });
    },
  };
}

// ---------- מחזורים ומרצים (מנהל) ----------
// שיעור מקוון: שימוש החודש מול התקרה. ל-Daily אין תקרת חיוב, אז האתר אוכף תקרה משלו.
function liveCard(u) {
  if (!u) return '';
  const pct = u.monthly_cap ? Math.min(100, Math.round(u.usage_minutes * 100 / u.monthly_cap)) : 0;
  const n = v => Number(v || 0).toLocaleString('he-IL');
  const cost = Math.max(0, u.usage_minutes - 10000) * 0.004;
  const tone = !u.monthly_cap ? 'var(--accent)' : pct >= 100 ? 'var(--bad, #B42318)' : pct >= u.alert_pct ? '#B54708' : 'var(--accent)';
  return `<section class="card stack" aria-labelledby="lv-h" data-livecard>
      <h2 id="lv-h">שיעור מקוון: שימוש ותקרה</h2>
      <p class="small muted" style="margin:0">החיוב ב-Daily הוא לפי דקות משתתף: אנשים כפול זמן. מפגש של 15 איש במשך שעה וחצי הוא כ-1,350 דקות. 10,000 הדקות הראשונות בכל חודש חינם, ואחריהן כ-0.004 דולר לדקה. ל-Daily אין תקרת חיוב, ולכן האתר עוצר כאן לבד.</p>
      <div><div class="row between small"><strong>${n(u.usage_minutes)} דקות החודש</strong><span class="muted">${u.monthly_cap ? `תקרה ${n(u.monthly_cap)} · ${pct}%` : 'בלי תקרה'}</span></div>
        <div style="height:10px;border-radius:6px;background:var(--line);overflow:hidden;margin-top:6px" role="img" aria-label="${pct}% מהתקרה"><div style="height:100%;width:${u.monthly_cap ? pct : 0}%;background:${tone}"></div></div>
        <div class="xs muted" style="margin-top:6px">עלות משוערת החודש: <bdi dir="ltr">$${cost.toFixed(2)}</bdi>${u.usage_checked_at ? ` · עודכן ${new Date(u.usage_checked_at).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}` : ''}</div></div>
      <form class="grid" data-livelim style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));align-items:end">
        <div class="field"><label for="lv-cap">תקרה בדקות לחודש</label><input id="lv-cap" name="monthly_cap" class="input" type="number" min="0" step="500" value="${u.monthly_cap}"><span class="xs muted">0 = בלי תקרה</span></div>
        <div class="field"><label for="lv-al">התראה במייל באחוז</label><input id="lv-al" name="alert_pct" class="input" type="number" min="10" max="99" value="${u.alert_pct}"></div>
        <div class="field"><label for="lv-mx">משתתפים בחדר, לכל היותר</label><input id="lv-mx" name="max_participants" class="input" type="number" min="2" max="200" value="${u.max_participants}"></div>
        <div class="field"><label for="lv-gr">סגירת החדר אחרי המפגש (דקות)</label><input id="lv-gr" name="grace_min" class="input" type="number" min="0" max="240" step="5" value="${u.grace_min}"></div>
        <button class="btn secondary">שמירה</button></form>
      <p class="xs muted" style="margin:0">בהגעה לתקרה לא נפתחות שיחות חדשות עד סוף החודש. שיחה שכבר רצה ממשיכה, ואפשר לחזור אליה אחרי ניתוק. ההתראה נשלחת למנהלים פעם אחת באחוז שנקבע ופעם אחת בתקרה.</p>
    </section>`;
}

async function org(ctx, cid, cohorts) {
  const [lects, links, lu] = await Promise.all([ctx.api.lecturers(), ctx.api.cohortLecturers(), ctx.cfg?.live === 'daily' ? ctx.api.liveUsage().catch(() => null) : null]);
  return {
    html: `${liveCard(lu)}<section class="card stack"><h2>מחזורים</h2>
        <form class="row" data-cohort-new><input class="input" name="name" placeholder="לדוגמה: מחזור 2027" required style="max-width:280px" aria-label="שם המחזור"><button class="btn">יצירת מחזור</button></form>
        <div class="table-wrap"><table class="data"><thead><tr><th>מחזור</th>${lects.map(l => `<th>${esc(l.full_name || l.email)}</th>`).join('')}</tr></thead><tbody>
        ${cohorts.map(c => `<tr><td><strong>${esc(c.name)}</strong></td>${lects.map(l => `<td><input type="checkbox" aria-label="${esc(l.full_name)} במחזור ${esc(c.name)}" data-cl="${c.id}" data-l="${l.id}" ${links.some(x => x.cohort_id === c.id && x.lecturer_id === l.id) ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}
        </tbody></table></div></section>
      <section class="card stack"><h2>הוספת מרצה</h2>
        <form class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));align-items:end" data-lect>
          <div class="field"><label for="ln">שם מלא</label><input id="ln" name="full_name" class="input" required></div>
          <div class="field"><label for="le">דואר אלקטרוני</label><input id="le" name="email" class="input ltr" dir="ltr" type="email" required></div>
          <div class="field"><label for="lr">תפקיד</label><select id="lr" name="role" class="input"><option value="lecturer">מרצה</option><option value="admin">מנהל</option></select></div>
          <button class="btn">יצירת חשבון וקישור</button></form>
        <div class="list-box">${lects.map(l => `<div class="li"><span>${esc(l.full_name)} <span class="xs muted ltr">${esc(l.email)}</span>
            ${l.activated_at ? '' : '<span class="chip gray">עוד לא נכנס</span>'}</span>
          <span class="row" style="gap:8px;flex-wrap:nowrap"><span class="chip">${l.role === 'admin' ? 'מנהל' : 'מרצה'}</span>
            ${l.id !== ctx.api.uid ? `<button class="btn sm secondary" data-llink="${l.id}">${l.activated_at ? 'קישור לסיסמה חדשה' : 'שליחת הזמנה מחדש'}</button>` : ''}</span></div>`).join('')}</div>
      </section>`,
    mount(root) {
      root.querySelector('[data-livelim]')?.addEventListener('submit', async e => {
        e.preventDefault();
        const v = Object.fromEntries([...new FormData(e.target)].map(([k, x]) => [k, Math.round(Number(x))]));
        try { await ctx.api.setLiveLimits(v); toast('ההגדרות נשמרו'); ctx.refresh(); } catch (err) { toast('לא נשמר: ' + err.message); }
      });
      root.querySelector('[data-cohort-new]').addEventListener('submit', async e => {
        e.preventDefault(); await ctx.api.createCohort(new FormData(e.target).get('name')); toast('המחזור נוצר'); ctx.refresh();
      });
      root.querySelectorAll('[data-cl]').forEach(c => c.onchange = async () => {
        try { await ctx.api.assignLecturer(c.dataset.cl, c.dataset.l, c.checked); toast('עודכן'); } catch (e) { toast(e.message); c.checked = !c.checked; }
      });
      root.querySelectorAll('[data-llink]').forEach(b => b.onclick = async () => {
        const l = lects.find(x => x.id === b.dataset.llink); b.disabled = true;
        try {
          const res = await ctx.api.manage('reset_link', { user_id: l.id });
          l.activated_at ? linkModal('קישור לסיסמה חדשה', l.full_name, res, true) : linkModal('הזמנה מחדש', l.full_name, res);
        } catch (err) { toast('לא הצלחתי להפיק קישור: ' + (err.code || err.message)); }
        finally { b.disabled = false; }
      });
      root.querySelector('[data-lect]').addEventListener('submit', async e => {
        e.preventDefault(); const fd = Object.fromEntries(new FormData(e.target));
        try { const res = await ctx.api.manage('invite', { ...fd, cohort_id: null }); linkModal('החשבון נוצר', fd.full_name, res); }
        catch (err) { toast('היצירה נכשלה: ' + (err.code || err.message)); }
      });
    },
  };
}
