// מחווני משימות בצד מסך הבית: מה נעשה השבוע לקראת המפגש הקרוב, ומה נעשה עד כה מכל מה שכבר היה צריך.
// שלוש משימות קבועות: קריאת פרק ההכנה, 20 שאלות המפגש, וחזרה יומית (יום נספר מ-10 שאלות תרגול).
import { esc } from '../ui.js';

const DAILY_MIN = 10, DAILY_TARGET = 5;
const todayIL = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = s => new Date(s + 'T12:00:00Z').getUTCDay();

// מד חצי עיגול. value בין 0 ל-1, או null כשהמשימה עוד לא רלוונטית
function gauge(value, big, label, tone) {
  const r = 30, C = Math.PI * r, v = value == null ? 0 : Math.max(0, Math.min(1, value));
  return `<div class="gauge ${tone}" role="img" aria-label="${esc(label)}: ${esc(big)}">
    <svg viewBox="0 0 76 44" aria-hidden="true"><path d="M8 38 A30 30 0 0 1 68 38" fill="none" stroke="var(--ice)" stroke-width="7" stroke-linecap="round"/>
      ${v > 0 ? `<path d="M8 38 A30 30 0 0 1 68 38" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(C * v).toFixed(1)} ${C.toFixed(1)}"/>` : ''}</svg>
    <span class="g-val num">${esc(big)}</span><span class="g-lab">${esc(label)}</span></div>`;
}
// סרגל להתקדמות המצטברת
function bar(value, label, detail, tone) {
  const v = value == null ? 0 : Math.max(0, Math.min(1, value));
  return `<div class="tbar ${tone}"><div class="row between"><span class="small">${esc(label)}</span><span class="small num"><strong>${value == null ? '—' : Math.round(v * 100) + '%'}</strong></span></div>
    <div class="progress"><span style="width:${Math.round(v * 100)}%"></span></div><span class="xs muted">${esc(detail)}</span></div>`;
}
const toneOf = (v, expected) => v == null ? 'idle' : v >= 1 ? 'done' : v + 0.001 < expected ? 'behind' : 'ok';

export function taskGauges(sessions, summary) {
  if (!summary?.reading) return '';               // השרת עוד לא עודכן: לא מציגים מחוונים חלקיים
  const today = todayIL();
  const sun = addDays(today, -dow(today));
  const rd = Object.fromEntries(summary.reading.map(r => [r.num, r]));
  const ans = Object.fromEntries((summary.sessions || []).map(s => [s.num, Math.min(20, s.answered)]));
  const days = Object.fromEntries((summary.practice_days || []).map(x => [x.d, x.n]));
  const goodDay = d => (days[d] || 0) >= DAILY_MIN;

  // השבוע: המפגש הקרוב
  const next = sessions.find(s => s.date >= today);
  const open = next && next.accessible && rd[next.num];
  // פיגור מסומן רק כשהמפגש קרוב: קריאה 3 ימים לפני, שאלות יומיים לפני. בחזרה היומית: יותר מיומיים שהוחמצו השבוע
  const left = next ? Math.round((new Date(next.date + 'T12:00:00Z') - new Date(today + 'T12:00:00Z')) / 86400000) : 99;
  const tone = (v, late) => v == null ? 'idle' : v >= 1 ? 'done' : late ? 'behind' : 'ok';
  const rv = open ? rd[next.num].done / rd[next.num].total : null;
  const qv = open ? (ans[next.num] || 0) / 20 : null;
  const weekDays = Array.from({ length: dow(today) + 1 }, (_, k) => addDays(sun, k)).filter(goodDay).length;
  const dv = weekDays / DAILY_TARGET;
  const weekly = `
    <div class="tasks-week">
      ${gauge(rv, open ? `${rd[next.num].done}/${rd[next.num].total}` : '—', 'קריאה', tone(rv, (left <= 3 && rv < 0.6) || left <= 1))}
      ${gauge(qv, open ? `${ans[next.num] || 0}/20` : '—', 'שאלות', tone(qv, left <= 2))}
      ${gauge(dv, `${weekDays}/${DAILY_TARGET}`, 'חזרה יומית', tone(dv, dow(today) + 1 - weekDays > 2))}
    </div>
    <p class="xs muted" style="margin:0">${next ? (open ? `לקראת מפגש ${next.num}. חזרה יומית נספרת ביום שעונים בו על ${DAILY_MIN} שאלות ומעלה.` : `החומר של מפגש ${next.num} עוד לא נפתח. בינתיים, חזרה יומית.`) : 'אין עוד מפגשים בלוח.'}</p>`;

  // עד כה: מפגשים שכבר התקיימו, שיש להם חומר
  const held = sessions.filter(s => s.date < today && rd[s.num]);
  let total = '';
  if (!held.length) total = '<p class="xs muted" style="margin:0">יתחיל להתמלא אחרי המפגש הראשון.</p>';
  else {
    const rDone = held.reduce((a, s) => a + rd[s.num].done, 0), rTot = held.reduce((a, s) => a + rd[s.num].total, 0);
    const qDone = held.reduce((a, s) => a + (ans[s.num] || 0), 0), qTot = held.length * 20;
    const startSun = addDays(held[0].date, -dow(held[0].date));
    const weeks = Math.max(1, Math.round((new Date(sun + 'T12:00:00Z') - new Date(startSun + 'T12:00:00Z')) / (7 * 86400000)) + 1);
    const allDays = Object.keys(days).filter(d => d >= startSun && d <= today && goodDay(d)).length;
    const expected = (weeks - 1) * DAILY_TARGET + Math.min(DAILY_TARGET, dow(today) + 1);
    const tv = (v) => toneOf(v, 0.6);   // מצטבר: מתחת ל-60% מסומן כפיגור
    total = [
      bar(rTot ? rDone / rTot : null, 'קריאה', `${rDone} מתוך ${rTot} חלקים ב-${held.length} מפגשים`, tv(rTot ? rDone / rTot : null)),
      bar(qDone / qTot, 'שאלות המפגשים', `${qDone} מתוך ${qTot}`, tv(qDone / qTot)),
      bar(Math.min(1, allDays / expected), 'חזרה יומית', `${allDays === 1 ? 'יום אחד' : allDays + ' ימים'} מתוך ${expected} מתוכננים`, tv(allDays / expected)),
    ].join('');
  }
  return `<div class="stack tasks">
      <h3>המשימות השבוע</h3>${weekly}
      <h3 style="margin-top:6px">עד כה</h3>${total}
    </div>`;
}
