// "המידע שלי": כל מה שנשמר על המשתמש המחובר, בסיכום קריא ובקובץ להורדה.
import { esc, icon } from '../ui.js';

const ROWS = [
  ['answers', 'תשובות לשאלות', 'כל תשובה, אם הייתה נכונה, רמת הביטחון והזמן'],
  ['attempts', 'תרגולים ומבחנים', 'מתי התחלתם ומתי סיימתם, והציון'],
  ['review_queue', 'שאלות בתור החזרה', 'מתי כל שאלה תחזור, ולמה'],
  ['reading_progress', 'חלקי קריאה שסימנתם', 'איזה חלק ומתי'],
  ['bookmarks', 'סימניות', 'שאלות ששמרתם'],
  ['usage_events', 'נתוני שימוש', 'זמן פעיל באזורים ובחלקי קריאה, זמן לשאלה, צפייה במצגת ובפודקאסט'],
  ['ask_questions', 'שאלות ל"שאלו את החומר"', 'נוסח השאלה ומתי נשאלה'],
];

export default async function myDataView(ctx) {
  const d = await ctx.api.myData();
  const p = d.profile || {};
  const n = k => (Array.isArray(d[k]) ? d[k].length : 0);
  return {
    active: 'settings', title: 'המידע שלי',
    main: `<p class="small"><a href="#/settings">חזרה להגדרות</a></p>
      <h1>המידע שלי</h1>
      <section class="card stack">
        <h2>פרטי החשבון</h2>
        <dl class="kv small">
          <dt>שם</dt><dd>${esc(p.full_name || '')}</dd>
          <dt>דואר</dt><dd><bdi dir="ltr">${esc(p.email || '')}</bdi></dd>
          ${p.cohort ? `<dt>מחזור</dt><dd>${esc(p.cohort)}</dd>` : ''}
          ${p.exam_time_pct > 100 ? `<dt>תוספת זמן בבחינות</dt><dd>${p.exam_time_pct - 100}%</dd>` : ''}
        </dl>
        <p class="xs muted" style="margin:0">טעות בשם או בדואר? אפשר לבקש תיקון מהמרצה של המחזור.</p>
      </section>
      <section class="card stack">
        <h2>נתוני למידה ושימוש</h2>
        <div class="table-wrap"><table class="data"><thead><tr><th>סוג</th><th>מה כולל</th><th>רשומות</th></tr></thead><tbody>
          ${ROWS.map(([k, l, h]) => `<tr><td><strong>${l}</strong></td><td class="small">${h}</td><td class="num">${n(k)}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="small" style="margin:0">את הנתונים האלה רואים רק אתם, המרצים של המחזור ואחראי התוכנית. הם לא מועברים למעסיק. <a href="#/policies">למדיניות המלאה</a></p>
        <button type="button" class="btn secondary" data-dl style="align-self:flex-start">${icon('download', 16)} הורדת כל המידע (קובץ JSON)</button>
      </section>`,
    mount(root) {
      root.querySelector('[data-dl]').onclick = () => {
        const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `my-data-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      };
    },
  };
}
