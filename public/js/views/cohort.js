// ניהול המחזור: מועד קבוע למפגשים, בדיקת חגים, ולוח שהמתמחים מוסיפים ליומן.
import { esc, bidi, icon, toast, copyText, confirmBox } from '../ui.js';
import { DAYS, plan, altDays, short, dayName, alignTo, feedUrl, addDays, holidayOn, timeRange as fmtRange } from '../schedule.js';

export async function adminCohort(ctx, cid, cohorts) {
  const { api } = ctx;
  const [cohort, saved, sessions] = await Promise.all([api.getCohort(cid), api.getCohortSchedule(cid), api.getSessions()]);
  const list = sessions.map(s => ({ num: s.num, title: s.title }));
  const hasSaved = Object.keys(saved).length > 0;
  const savedDays = Object.values(saved).map(x => x.date).sort();
  const firstFuture = () => savedDays.find(d => d >= new Date().toISOString().slice(0, 10));
  const st = {
    weekday: cohort?.meet_weekday ?? 4,
    start: cohort?.meet_start?.slice(0, 5) || '16:00',
    end: cohort?.meet_end?.slice(0, 5) || '17:30',
    location: cohort?.meet_location || '',
    first: firstFuture() || alignTo(sessions[0]?.date || new Date().toISOString().slice(0, 10), cohort?.meet_weekday ?? 4),
  };
  // מצב העריכה: תאריך לכל מפגש, והערות על הזזות. מפגש שכבר התקיים נעול.
  const today = new Date().toISOString().slice(0, 10);
  let days = Object.fromEntries(Object.entries(saved).map(([n, x]) => [n, x.date]));
  let notes = {};
  // כמה זמן לפני כל מפגש יוצא מייל התזכורת עם הקישור לחדר (בדקות). ברירת מחדל: חצי שעה. 0: בלי תזכורת
  const remind = Object.fromEntries(list.map(x => [x.num, saved[x.num]?.remind ?? 30]));
  const rnote = Object.fromEntries(list.map(x => [x.num, saved[x.num]?.remindNote || '']));
  const remindCell = (n, past) => {
    if (past) return '<span class="xs muted">—</span>';
    const v = remind[n] ?? 30, h = Math.floor(v / 60), m = v % 60;
    return `<span class="row nowrap" style="gap:4px" role="group" aria-label="תזכורת במייל לפני מפגש ${n}">
      <select class="input sm" data-rh="${n}" aria-label="שעות">${Array.from({ length: 13 }, (_, i) => `<option value="${i}" ${i === h ? 'selected' : ''}>${i} ש'</option>`).join('')}</select>
      <select class="input sm" data-rm="${n}" aria-label="דקות">${[0, 15, 30, 45].map(i => `<option value="${i}" ${i === m ? 'selected' : ''}>${i} ד'</option>`).join('')}</select>
      ${v ? '' : '<span class="xs muted">בלי</span>'}
      ${hasSaved && saved[n] ? `<button type="button" class="btn ghost sm" data-sendnow="${n}">שליחה עכשיו</button>` : ''}</span>
      <input class="input sm" data-rnote="${n}" maxlength="500" value="${esc(rnote[n] || '')}" placeholder="הודעה מיוחדת למפגש (לא חובה)" aria-label="הודעה מיוחדת במייל של מפגש ${n}" style="margin-top:6px;width:100%;min-width:220px">`;
  };
  const name = cohorts.find(c => c.id === cid)?.name || cohort?.name || '';

  const form = `
    <section class="card stack">
      <div class="row between"><h2>מועד קבוע למפגשים</h2>${hasSaved ? '<span class="chip ok">יש לוח שמור</span>' : '<span class="chip gray">עוד אין לוח</span>'}</div>
      <p class="small muted" style="margin:0">בוחרים יום ושעה. המערכת בונה תאריך לכל אחד מ-${list.length} המפגשים, בודקת חגים, ומציעה מה לעשות כשיש התנגשות. המתמחים יראו את הלוח במסך הבית ויוכלו להוסיף אותו ליומן בטלפון.</p>
      <form class="cohort-form" data-form>
        <div class="field"><label for="cw">יום בשבוע</label><select id="cw" name="weekday" class="input">${[0, 1, 2, 3, 4].map(d => `<option value="${d}" ${d === st.weekday ? 'selected' : ''}>${DAYS[d]}</option>`).join('')}</select></div>
        <div class="field"><label for="cs">משעה</label><input id="cs" name="start" type="time" class="input ltr" value="${st.start}" required></div>
        <div class="field"><label for="ce">עד שעה</label><input id="ce" name="end" type="time" class="input ltr" value="${st.end}" required></div>
        <div class="field"><label for="cf">${hasSaved ? 'המפגש הבא' : 'המפגש הראשון'}</label><input id="cf" name="first" type="date" class="input ltr" value="${st.first}" required></div>
        <div class="field wide"><label for="cl">מקום או קישור</label><input id="cl" name="location" class="input" value="${esc(st.location)}" placeholder="חדר ישיבות, או קישור לזום או ל-Teams (יוצג למתמחים ככפתור כניסה לשיעור)"></div>
        <div class="field btns"><button class="btn" type="submit">${hasSaved ? 'בנייה מחדש' : 'בניית הלוח'}</button></div>
      </form>
      <p class="xs muted" style="margin:0">לכל מפגש אפשר לקבוע בטבלה כמה זמן לפניו יוצא למתמחים ולמרצים מייל עם קישור לחדר השיעור (ברירת מחדל: חצי שעה; 0 שעות ו-0 דקות: בלי מייל). אפשר גם להוסיף הודעה מיוחדת למפגש, שתופיע במייל. השינויים נכנסים לתוקף בשמירת הלוח; "שליחה עכשיו" שולחת מיד, עם ההודעה שבתיבה.</p>
      ${hasSaved ? '<p class="xs muted" style="margin:0">שינוי שעה או מקום חל על כל המפגשים אחרי השמירה. "בנייה מחדש" מחשבת מחדש רק מפגשים שעוד לא התקיימו, החל מהתאריך שבשדה "המפגש הבא". שינוי של מפגש בודד עושים ישירות בטבלה.</p>' : ''}
    </section>
    <section class="card stack" data-plan></section>
    <section class="card stack" data-share></section>`;

  return {
    html: form,
    mount(root) {
      const f = root.querySelector('[data-form]');
      const planBox = root.querySelector('[data-plan]');
      const read = () => { const d = Object.fromEntries(new FormData(f)); d.weekday = Number(d.weekday); return d; };
      const past = n => hasSaved && saved[n] && saved[n].date < today;
      const note = (n, t) => { (notes[n] ??= []).push(t); };
      // בנייה: לכל המפגשים, או בלוח שמור רק למפגשים שעוד לא התקיימו
      const build = () => {
        const st2 = read();
        const todo = list.filter(x => !past(x.num));
        const rows = plan({ first: st2.first, weekday: st2.weekday, sessions: todo });
        notes = {};
        rows.forEach(r => { days[r.num] = r.day; r.moved.forEach(m => note(r.num, `הוזז מ-${short(m.from)} (${m.holiday.name})`)); });
      };
      // דחייה או הקדמה בשבוע של מפגש וכל מה שאחריו. חג או ערב חג שנופלים בדרך נדחים שוב, עם הערה.
      const shiftFrom = (n, dir) => {
        const later = list.filter(x => x.num >= n && !past(x.num) && days[x.num]);
        if (dir > 0) {
          later.forEach(x => { days[x.num] = addDays(days[x.num], 7); });
          note(n, 'נדחה בשבוע ידנית');
          later.forEach((x, i) => {
            let g = 0;
            while (holidayOn(days[x.num])?.level === 'block' && g++ < 4) {
              note(x.num, `הוזז מ-${short(days[x.num])} (${holidayOn(days[x.num]).name})`);
              later.slice(i).forEach(y => { days[y.num] = addDays(days[y.num], 7); });
            }
          });
          return;
        }
        // הקדמה: כל מפגש זז שבוע אחורה. אם נופל על חג, עובר ליום אחר באותו שבוע.
        // אם אין יום פנוי, או שהוא היה מקדים את המפגש הקודם, ההקדמה נעצרת שם והשאר נשארים במקומם.
        const prevOf = x => { const i = list.findIndex(y => y.num === x.num); return i > 0 ? days[list[i - 1].num] : null; };
        let first = true;
        for (const x of later) {
          let d = addDays(days[x.num], -7);
          const h = holidayOn(d);
          if (h?.level === 'block') {
            const alt = altDays(d).sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]))[0];
            if (!alt) { if (first) toast('אין יום פנוי בשבוע הקודם בגלל ' + h.name); break; }
            note(x.num, `הוקדם ל${dayName(alt[1])} בגלל ${h.name}`); d = alt[1];
          }
          const prev = prevOf(x);
          if (prev && d <= prev) { if (first) toast('אי אפשר להקדים: המפגש הקודם באותו שבוע'); break; }
          days[x.num] = d;
          if (first) note(n, 'הוקדם בשבוע ידנית');
          first = false;
        }
      };
      const draw = () => {
        const s = read();
        if (s.end <= s.start) { planBox.innerHTML = '<div class="alert bad">שעת הסיום צריכה להיות אחרי שעת ההתחלה.</div>'; return; }
        const rows = list.filter(x => days[x.num]).map(x => ({ ...x, day: days[x.num], holiday: holidayOn(days[x.num]), past: past(x.num) }));
        if (!rows.length) { planBox.innerHTML = ''; return; }
        const sorted = rows.map(r => r.day).sort();
        const clash = rows.filter(r => rows.some(o => o !== r && o.day === r.day)).length;
        const outOfOrder = rows.some((r, i) => i && r.day < rows[i - 1].day);
        const blocked = rows.filter(r => r.holiday?.level === 'block' && !r.past).length;
        const warned = rows.filter(r => r.holiday?.level === 'warn' && !r.past).length;
        const moved = Object.keys(notes).length;
        planBox.innerHTML = `
          <div class="row between"><h2>${hasSaved ? 'הלוח' : 'הלוח המוצע'}</h2>
            <span class="small muted">${rows.length} מפגשים, ${short(sorted[0])} עד ${short(sorted[sorted.length - 1])} · ${fmtRange(s.start, s.end)}</span></div>
          <p class="small" style="margin:0">${[
            moved ? `<strong>${moved}</strong> מפגשים הוזזו` : (hasSaved ? '' : 'אין מפגשים שהוזזו'),
            blocked ? `<strong style="color:var(--bad)">${blocked} נופלים על חג או ערב חג</strong>` : '',
            warned ? `${warned} עם הערה לשיקולכם (חול המועד, פורים, ימי זיכרון)` : '',
            clash ? `<strong style="color:var(--bad)">${clash} מפגשים באותו תאריך</strong>` : '',
            outOfOrder ? '<strong style="color:var(--bad)">סדר המפגשים התהפך באחד המקומות</strong>' : '',
            ctx.cfg.examDate && sorted[sorted.length - 1] > ctx.cfg.examDate ? '<strong style="color:var(--bad)">המפגש האחרון אחרי תאריך הבחינה</strong>' : '',
          ].filter(Boolean).join(' · ')}</p>
          <div class="table-wrap"><table class="data sched wide"><thead><tr><th>מפגש</th><th>תאריך</th><th>הערה</th><th>תזכורת במייל לפני</th><th>שינוי</th></tr></thead><tbody>
          ${rows.map(r => {
            const alts = altDays(r.day);
            const n = [
              ...(notes[r.num] || []).map(t => `<span class="xs">${esc(t)}</span>`),
              r.holiday ? `<span class="chip ${r.holiday.level === 'block' ? 'bad' : 'warn'}">${esc(r.holiday.name)}</span>` : '',
            ].filter(Boolean).join(' ');
            return `<tr class="${r.holiday?.level === 'block' && !r.past ? 'is-block' : ''} ${r.past ? 'is-past' : ''}">
              <td class="small"><span class="num">${r.num}.</span> ${bidi(r.title)}</td>
              <td class="small nowrap"><strong>${dayName(r.day)}</strong> ${short(r.day)}</td>
              <td>${n || '<span class="xs muted">—</span>'}</td>
              <td>${remindCell(r.num, r.past)}</td>
              <td>${r.past ? '<span class="xs muted">התקיים</span>' : `<select class="input sm" data-act="${r.num}" aria-label="שינוי למפגש ${r.num}">
                <option value="">ללא שינוי</option>
                <option value="later">לדחות בשבוע, וכל הבאים אחריו</option>
                <option value="earlier">להקדים בשבוע, וכל הבאים אחריו</option>
                ${alts.map(([o, d]) => `<option value="off:${o}">רק אותו: ${o < 0 ? 'להקדים' : 'לדחות'} ל${dayName(d)} ${short(d)}</option>`).join('')}
                <option value="manual">רק אותו: תאריך אחר…</option>
              </select>`}</td></tr>`;
          }).join('')}
          </tbody></table></div>
          <div class="row" style="gap:12px"><button class="btn" data-save>שמירת הלוח</button>
            <span class="xs muted">אחרי השמירה הלוח מתעדכן אצל המתמחים מיד, וביומנים של מי שנרשם למנוי בדרך כלל תוך כמה שעות.</span></div>`;
        planBox.querySelectorAll('[data-rnote]').forEach(inp => inp.oninput = () => { rnote[Number(inp.dataset.rnote)] = inp.value; });
        planBox.querySelectorAll('[data-sendnow]').forEach(btn => btn.onclick = async () => {
          const n = Number(btn.dataset.sendnow);
          if (!(await confirmBox(`לשלוח עכשיו לכל המתמחים והמרצים של המחזור מייל עם קישור לחדר השיעור של מפגש ${n}?`, { ok: 'שליחה' }))) return;
          btn.disabled = true;
          try {
            const r = await api.reminders('send_live', cid, { num: n, note: rnote[n] || '' });
            toast(`נשלח ל-${r.sent}` + (r.already ? `, ${r.already} כבר קיבלו היום` : '') + (r.failed ? `, ${r.failed} נכשלו` : ''), 6000);
          } catch (err) {
            toast({ demo: 'במצב הדגמה לא נשלחים מיילים.', past_session: 'המפגש כבר התקיים.', no_session: 'המפגש עוד לא נשמר בלוח.' }[err.code] || 'לא נשלח: ' + (err.message || err.code), 6000);
          }
          btn.disabled = false;
        });
        planBox.querySelectorAll('[data-rh], [data-rm]').forEach(sel => sel.onchange = () => {
          const n = Number(sel.dataset.rh || sel.dataset.rm);
          remind[n] = Number(planBox.querySelector(`[data-rh="${n}"]`).value) * 60 + Number(planBox.querySelector(`[data-rm="${n}"]`).value);
          const td = sel.closest('td'); const off = td.querySelector('.xs');
          if (!remind[n] && !off) td.querySelector('.row').insertAdjacentHTML('beforeend', '<span class="xs muted">בלי</span>');
          if (remind[n] && off) off.remove();
        });
        planBox.querySelectorAll('[data-act]').forEach(sel => sel.onchange = () => {
          const n = Number(sel.dataset.act), v = sel.value;
          if (v === 'later') shiftFrom(n, 1);
          else if (v === 'earlier') shiftFrom(n, -1);
          else if (v.startsWith('off:')) { note(n, 'הועבר ליום אחר באותו שבוע'); days[n] = addDays(days[n], Number(v.slice(4))); }
          else if (v === 'manual') {
            const inp = document.createElement('input'); inp.type = 'date'; inp.className = 'input sm ltr'; inp.value = days[n];
            sel.replaceWith(inp); inp.focus();
            inp.onchange = () => { if (inp.value) { days[n] = inp.value; note(n, 'תאריך ידני'); draw(); } };
            return;
          }
          draw();
        });
        planBox.querySelector('[data-save]').onclick = async e => {
          const b = e.currentTarget;
          if (clash) { toast('יש שני מפגשים באותו תאריך. כדאי לתקן לפני השמירה.'); return; }
          b.disabled = true;
          const loc = (f.elements.location.value || '').trim();   // המקום נקרא ברגע השמירה (שינוי שלו לא מצייר מחדש את הטבלה)
          try {
            await api.saveCohortSchedule(cid, { weekday: s.weekday, start: s.start, end: s.end, location: loc },
              rows.map(r => ({ num: r.num, day: r.day, start: s.start, end: s.end, location: loc, note: r.holiday ? r.holiday.name : '', remind: remind[r.num] ?? 30, remind_note: (rnote[r.num] || '').trim() })));
            ctx.sessions = await api.getSessions();
            toast('הלוח נשמר');
            ctx.refresh();
          } catch (err) { toast('לא נשמר: ' + err.message); b.disabled = false; }
        };
      };
      f.addEventListener('submit', e => { e.preventDefault(); build(); draw(); });
      ['start', 'end'].forEach(k => f.elements[k].addEventListener('change', draw));
      if (!hasSaved) build();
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
