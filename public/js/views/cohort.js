// ניהול המחזור: מועד קבוע למפגשים, בדיקת חגים, ולוח שהמתמחים מוסיפים ליומן.
import { esc, bidi, icon, toast, copyText } from '../ui.js';
import { DAYS, plan, summarize, altDays, short, dayName, alignTo, feedUrl, timeRange as fmtRange } from '../schedule.js';

export async function adminCohort(ctx, cid, cohorts) {
  const { api } = ctx;
  const [cohort, saved, sessions] = await Promise.all([api.getCohort(cid), api.getCohortSchedule(cid), api.getSessions()]);
  const list = sessions.map(s => ({ num: s.num, title: s.title }));
  const hasSaved = Object.keys(saved).length > 0;
  const savedDays = Object.values(saved).map(x => x.date).sort();
  const firstSaved = savedDays[0];
  const st = {
    weekday: cohort?.meet_weekday ?? 4,
    start: cohort?.meet_start?.slice(0, 5) || '16:00',
    end: cohort?.meet_end?.slice(0, 5) || '17:30',
    location: cohort?.meet_location || '',
    first: firstSaved || alignTo(sessions[0]?.date || new Date().toISOString().slice(0, 10), cohort?.meet_weekday ?? 4),
  };
  // לוח שמור נטען כתאריכים ידניים, כדי שיוצג בדיוק כפי שנשמר
  let choices = hasSaved ? Object.fromEntries(Object.entries(saved).map(([n, x]) => [n, 'date:' + x.date])) : {};
  const name = cohorts.find(c => c.id === cid)?.name || cohort?.name || '';

  const form = `
    <section class="card stack">
      <div class="row between"><h2>מועד קבוע למפגשים</h2>${hasSaved ? '<span class="chip ok">יש לוח שמור</span>' : '<span class="chip gray">עוד אין לוח</span>'}</div>
      <p class="small muted" style="margin:0">בוחרים יום ושעה. המערכת בונה תאריך לכל אחד מ-${list.length} המפגשים, בודקת חגים, ומציעה מה לעשות כשיש התנגשות. המתמחים יראו את הלוח במסך הבית ויוכלו להוסיף אותו ליומן בטלפון.</p>
      <form class="cohort-form" data-form>
        <div class="field"><label for="cw">יום בשבוע</label><select id="cw" name="weekday" class="input">${[0, 1, 2, 3, 4].map(d => `<option value="${d}" ${d === st.weekday ? 'selected' : ''}>${DAYS[d]}</option>`).join('')}</select></div>
        <div class="field"><label for="cs">משעה</label><input id="cs" name="start" type="time" class="input ltr" value="${st.start}" required></div>
        <div class="field"><label for="ce">עד שעה</label><input id="ce" name="end" type="time" class="input ltr" value="${st.end}" required></div>
        <div class="field"><label for="cf">המפגש הראשון</label><input id="cf" name="first" type="date" class="input ltr" value="${st.first}" required></div>
        <div class="field wide"><label for="cl">מקום או קישור</label><input id="cl" name="location" class="input" value="${esc(st.location)}" placeholder="לדוגמה: חדר ישיבות, קומה 3, או קישור לזום"></div>
        <div class="field btns"><button class="btn" type="submit">${hasSaved ? 'בנייה מחדש' : 'בניית הלוח'}</button></div>
      </form>
      ${hasSaved ? '<p class="xs muted" style="margin:0">"בנייה מחדש" מחשבת את כל התאריכים מההתחלה לפי היום והשעה שבטופס. שינויים ידניים בתאריכים בודדים אפשר לעשות ישירות בטבלה.</p>' : ''}
    </section>
    <section class="card stack" data-plan></section>
    <section class="card stack" data-share></section>`;

  return {
    html: form,
    mount(root) {
      const f = root.querySelector('[data-form]');
      const planBox = root.querySelector('[data-plan]');
      const read = () => { const d = Object.fromEntries(new FormData(f)); d.weekday = Number(d.weekday); return d; };
      const draw = () => {
        const s = read();
        if (s.end <= s.start) { planBox.innerHTML = '<div class="alert bad">שעת הסיום צריכה להיות אחרי שעת ההתחלה.</div>'; return; }
        const rows = plan({ first: s.first, weekday: s.weekday, sessions: list, choices });
        const sum = summarize(rows);
        planBox.innerHTML = `
          <div class="row between"><h2>הלוח המוצע</h2>
            <span class="small muted">${rows.length} מפגשים, ${dayName(sum.first)} ${short(sum.first)} עד ${short(sum.last)} · ${fmtRange(s.start, s.end)}</span></div>
          <p class="small" style="margin:0">${[
            sum.moved ? `<strong>${sum.moved}</strong> הוזזו בגלל חג` : 'אין מפגשים שהוזזו',
            sum.blocked ? `<strong style="color:var(--bad)">${sum.blocked} עדיין נופלים על חג או ערב חג</strong>` : '',
            sum.warned ? `${sum.warned} עם הערה לשיקולכם (חול המועד, פורים, ימי זיכרון)` : '',
            sum.clash ? `<strong style="color:var(--bad)">${sum.clash} מפגשים באותו תאריך</strong>` : '',
            ctx.cfg.examDate && sum.last > ctx.cfg.examDate ? `<strong style="color:var(--bad)">המפגש האחרון אחרי תאריך הבחינה</strong>` : '',
          ].filter(Boolean).join(' · ')}</p>
          <div class="table-wrap"><table class="data sched"><thead><tr><th>מפגש</th><th>תאריך</th><th>הערה</th><th>שינוי</th></tr></thead><tbody>
          ${rows.map(r => {
            const alts = altDays(r.slot);
            const note = [
              ...r.moved.map(m => `<span class="xs">הוזז מ-${short(m.from)} (${esc(m.holiday.name)})</span>`),
              r.holiday ? `<span class="chip ${r.holiday.level === 'block' ? 'bad' : 'warn'}">${esc(r.holiday.name)}</span>` : '',
              r.choice?.startsWith('date:') && !hasSaved ? '<span class="xs muted">תאריך ידני</span>' : '',
            ].filter(Boolean).join(' ');
            const opt = (v, l) => `<option value="${v}" ${(r.choice || '') === v ? 'selected' : ''}>${l}</option>`;
            return `<tr class="${r.holiday?.level === 'block' ? 'is-block' : ''}">
              <td class="small"><span class="num">${r.num}.</span> ${bidi(r.title)}</td>
              <td class="small nowrap"><strong>${dayName(r.day)}</strong> ${short(r.day)}</td>
              <td>${note || '<span class="xs muted">—</span>'}</td>
              <td><select class="input sm" data-choice="${r.num}" aria-label="שינוי למפגש ${r.num}">
                ${opt('', r.moved.length ? 'נדחה בשבוע (אוטומטי)' : 'לפי המועד הקבוע')}
                ${r.holiday || r.moved.length ? opt('keep', 'להשאיר בתאריך המקורי') : ''}
                ${opt('shift', 'לדחות בשבוע, וכל הבאים אחריו')}
                ${alts.map(([o, d]) => opt('off:' + o, `${o < 0 ? 'להקדים' : 'לדחות'} ל${dayName(d)} ${short(d)}`)).join('')}
                ${r.choice?.startsWith('date:') ? opt(r.choice, `תאריך ידני: ${short(r.day)}`) : ''}
                ${opt('manual', 'תאריך אחר…')}
              </select></td></tr>`;
          }).join('')}
          </tbody></table></div>
          <div class="row" style="gap:12px"><button class="btn" data-save>שמירת הלוח</button>
            <span class="xs muted">אחרי השמירה הלוח מופיע אצל המתמחים מיד, וגם ביומנים של מי שכבר הוסיף אותו (בדרך כלל תוך כמה שעות).</span></div>`;
        planBox.querySelectorAll('[data-choice]').forEach(sel => sel.onchange = () => {
          const n = Number(sel.dataset.choice);
          if (sel.value === 'manual') {
            const cur = rows.find(r => r.num === n).day;
            const inp = document.createElement('input'); inp.type = 'date'; inp.className = 'input sm ltr'; inp.value = cur;
            sel.replaceWith(inp); inp.focus();
            inp.onchange = () => { if (inp.value) { choices[n] = 'date:' + inp.value; draw(); } };
            return;
          }
          if (sel.value) choices[n] = sel.value; else delete choices[n];
          draw();
        });
        planBox.querySelector('[data-save]').onclick = async e => {
          const b = e.currentTarget;
          if (sum.clash && !confirmClash()) return;
          b.disabled = true;
          try {
            await api.saveCohortSchedule(cid, { weekday: s.weekday, start: s.start, end: s.end, location: s.location },
              rows.map(r => ({ num: r.num, day: r.day, start: s.start, end: s.end, location: s.location, note: r.holiday ? r.holiday.name : '' })));
            ctx.sessions = await api.getSessions();
            toast('הלוח נשמר');
            ctx.refresh();
          } catch (err) { toast('לא נשמר: ' + err.message); b.disabled = false; }
        };
      };
      const confirmClash = () => { toast('יש שני מפגשים באותו תאריך. כדאי לתקן לפני השמירה.'); return false; };
      f.addEventListener('submit', e => { e.preventDefault(); choices = {}; draw(); });
      ['weekday', 'start', 'end', 'location'].forEach(k => f.elements[k].addEventListener('change', () => { if (hasSaved && k === 'weekday') return; draw(); }));
      f.elements.first.addEventListener('change', () => { if (!hasSaved) { choices = {}; draw(); } });
      draw();

      // שיתוף: קישור המנוי ליומן
      const share = root.querySelector('[data-share]');
      if (!hasSaved) { share.remove(); return; }
      share.innerHTML = cohort?.cal_token ? `
        <h2>הלוח ביומן</h2>
        <p class="small" style="margin:0">כל מתמחה במחזור רואה במסך הבית כפתור "הוספה ליומן". אפשר גם לשלוח את הקישור הזה בקבוצת המחזור: מי שמוסיף אותו מקבל את כל המפגשים, ושינויים בלוח מתעדכנים אצלו לבד.</p>
        <div class="row" style="gap:8px"><input class="input ltr" dir="ltr" readonly value="${esc(feedUrl(cohort.cal_token))}" style="flex:1;min-width:200px" aria-label="קישור ליומן"><button class="btn secondary" data-copy>העתקה</button></div>`
        : '<h2>הלוח ביומן</h2><p class="small muted" style="margin:0">במצב הדגמה אין קישור מנוי. המתמחים יכולים להוריד קובץ יומן מהמסך שלהם.</p>';
      share.querySelector('[data-copy]')?.addEventListener('click', () => copyText(feedUrl(cohort.cal_token)).then(() => toast('הקישור הועתק')));
    },
  };
}
