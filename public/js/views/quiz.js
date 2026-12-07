// מנוע המבחנים: מצב תרגול (משוב מיידי) ומצב בחינה (טיימר, סימון, הגשה)
import { esc, rich, bidi, icon, toast, confirmBox, LETTERS } from '../ui.js';
import { enqueue, pendingFor, isNetwork } from '../offline.js';
import { topicName } from './common.js';
import { setDue } from '../app.js';
import { addSink, addFlusher, track, flush } from '../analytics.js';

const KIND_LABEL = { session: 'שאלות מפגש', exam: 'מבחן הדמיה', mixed: 'תרגול חופשי', mistakes: 'חזרה על טעויות', daily: 'חזרה יומית', bank: 'תרגול' };

export default async function quizView(ctx, r) {
  const id = r.params[0];
  const { api } = ctx;
  const state = await api.getAttemptState(id);
  const a = state.attempt;
  if (a.submitted_at) { ctx.go('result/' + id); return null; }
  const qs = await api.getQuestions(a.question_ids);
  if (!a.question_ids.length) {
    return { active: ['mistakes', 'daily'].includes(a.kind) ? 'practice/review' : 'practice/mixed', main: `<div class="card empty stack"><h2>אין שאלות להצגה</h2><p>${a.kind === 'mistakes' ? 'אין היום שאלות לחזרה.' : 'לא נמצאו שאלות שמתאימות לבחירה.'}</p><a class="btn" href="#/">לבית</a></div>` };
  }
  const exam = a.mode === 'exam';
  const ans = {};   // qid -> { choice, flagged, fb }
  state.answers.forEach(x => ans[x.question_id] = { choice: x.choice, flagged: x.flagged, is_correct: x.is_correct });
  pendingFor(id).forEach(p => { ans[p.qid] = { ...(ans[p.qid] || {}), ...(p.type === 'flag' ? { flagged: p.flagged } : { choice: p.choice, pending: true }) }; });
  if (!exam) {
    const rev = await api.review(id).catch(() => ({ items: [] }));
    rev.items.forEach(it => ans[it.question_id] = { ...(ans[it.question_id] || {}), fb: it, choice: it.choice, is_correct: it.is_correct });
  }
  const bookmarks = await api.listBookmarks().catch(() => new Set());
  const n = a.question_ids.length;
  let idx = Math.min(a.current_index || 0, n - 1);
  if (!exam) { const firstOpen = a.question_ids.findIndex(q => ans[q]?.choice == null); if (firstOpen >= 0 && ans[a.question_ids[idx]]?.choice != null) idx = firstOpen; }

  const title = KIND_LABEL[a.kind] + (a.kind === 'session' ? ` ${a.ref}` : a.kind === 'exam' ? ` ${a.ref}` : '');
  const main = `
    <div class="section-head"><h1 style="font-size:1.5rem">${esc(title)}</h1>
      <div class="row">${exam ? `<span class="timer num" data-timer aria-live="off"></span>` : ''}
        <span class="muted small num" data-pos></span></div></div>
    <div class="progress" aria-hidden="true"><span data-bar style="width:0"></span></div>
    <div class="quiz-layout">
      <section class="card qcard" data-q aria-live="polite"></section>
      <aside class="quiz-side">
        <div class="card tight stack">
          <div class="row between"><strong class="small">כל השאלות</strong><span class="xs muted" data-count></span></div>
          <div class="qnav" data-nav></div>
          ${exam ? '<div class="xs muted row" style="gap:10px"><span><span class="chip" style="padding:0 6px">&nbsp;</span> ענית</span><span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--orange)"></span> לחזור אליה</span></div>' : ''}
        </div>
        <button class="btn ${exam ? '' : 'ghost'}" data-submit>${exam ? 'הגשת המבחן' : 'סיום'}</button>
        ${exam ? '<p class="xs muted">אפשר לעבור בין שאלות ולשנות תשובות עד ההגשה. הכול נשמר, ואפשר להמשיך גם ממכשיר אחר.</p>' : ''}
      </aside>
    </div>`;

  return {
    active: a.kind === 'exam' ? 'exams' : ['mistakes', 'daily'].includes(a.kind) ? 'practice/review' : a.kind === 'session' ? 'sessions' : a.kind === 'bank' ? 'bank' : 'practice/mixed',
    title, main,
    mount(root) {
      const qBox = root.querySelector('[data-q]'), nav = root.querySelector('[data-nav]');
      let timerId = null, busy = false;

      // מדידה: זמן פעיל לכל שאלה, זמן קריאת ההסבר, ושינויי תשובה (במבחן)
      const QAK = 'stagea-qa-' + id;
      let qa = {}; try { qa = JSON.parse(localStorage.getItem(QAK) || '{}'); } catch { qa = {}; }
      const QA = qid => (qa[qid] ??= { sec: 0, fb: 0, picks: [], sent: false });
      let ticks = 0;
      addSink(() => {
        if (!document.body.contains(qBox)) return;
        const qid = a.question_ids[idx]; const x = QA(qid);
        if (!exam && ans[qid]?.choice != null) x.fb++; else x.sec++;
        if (exam && ++ticks % 5 === 0) localStorage.setItem(QAK, JSON.stringify(qa));
      });
      const emitQ = (qid, choice, ok, key) => {
        const q = qs[qid], x = QA(qid);
        if (x.sent || !q) return; x.sent = true;
        const words = (q.stem + ' ' + q.options.join(' ')).split(/\s+/).length;
        track('q', q.session ?? null, qid, { att: a.kind, attempt: id, ex: q.exam ?? null, mt: q.map_topic, diff: q.difficulty || null,
          sec: x.sec, fb: x.fb, picks: x.picks.slice(0, 12), choice, ok, key, fast: choice != null && x.sec < Math.max(6, Math.round(words * 0.12)) });
      };
      const emitAnswered = (exceptCurrent) => {
        if (exam) return;
        a.question_ids.forEach((qid, k) => { const x = ans[qid]; if (x?.fb && x.choice != null && !(exceptCurrent && k === idx)) emitQ(qid, x.choice, x.is_correct, x.fb.correct_index); });
      };
      addFlusher(() => emitAnswered(document.body.contains(qBox)));
      window.addEventListener('hashchange', () => emitAnswered(false), { once: true });

      function renderNav() {
        nav.innerHTML = a.question_ids.map((q, i) => {
          const x = ans[q] || {};
          const cls = [i === idx ? 'current' : '', exam ? (x.choice != null ? 'answered' : '') : (x.is_correct === true ? 'ok' : x.is_correct === false ? 'bad' : x.choice != null ? 'answered' : ''), x.flagged ? 'flagged' : ''].join(' ');
          return `<button class="${cls}" data-go="${i}" aria-label="שאלה ${i + 1}${x.choice != null ? ', נענתה' : ''}${x.flagged ? ', מסומנת' : ''}">${i + 1}</button>`;
        }).join('');
        const answered = a.question_ids.filter(q => ans[q]?.choice != null).length;
        root.querySelector('[data-count]').textContent = `${answered}/${n}`;
        root.querySelector('[data-bar]').style.width = `${(answered / n) * 100}%`;
        root.querySelector('[data-pos]').textContent = `שאלה ${idx + 1} מתוך ${n}`;
      }

      function feedbackHtml(fb, choice) {
        const ok = fb.correct_index === choice;
        const dr = fb.distractor_rationale || {};
        const why = Object.keys(dr).filter(k => Number(k) !== fb.correct_index && dr[k]).sort()
          .map(k => `<div><strong>${LETTERS[k]}'</strong> – ${rich(dr[k])}</div>`).join('');
        return `<div class="feedback">
          <div class="verdict ${ok ? 'ok' : 'bad'}">${ok ? 'נכון.' : `לא נכון. התשובה הנכונה היא ${LETTERS[fb.correct_index]}'.`}</div>
          <div class="why">${rich(fb.explanation)}</div>
          ${why ? `<div class="dr">${why}</div>` : ''}
          <div class="row between xs"><span class="src">${bidi(fb.source?.book || '')}${fb.source?.chapter ? `, ${bidi(fb.source.chapter)}` : ''}</span>
            <span class="muted">${esc(topicName(ctx.topics, fb.map_topic))}</span></div>
          ${fb.verify ? '<span class="chip verify" style="align-self:flex-start">לאימות</span>' : ''}
        </div>`;
      }

      function renderQ() {
        const qid = a.question_ids[idx]; const q = qs[qid]; const x = ans[qid] || {};
        const answered = !exam && x.choice != null;
        const fb = x.fb;
        qBox.innerHTML = `
          <div class="qhead"><span>שאלה ${idx + 1}${q.difficulty ? ` · ${({ easy: 'קלה', medium: 'בינונית', hard: 'קשה' })[q.difficulty]}` : ''}</span>
            <span class="row" style="gap:6px">
              ${exam ? `<button class="btn sm ${x.flagged ? 'secondary' : 'ghost'}" data-flag aria-pressed="${!!x.flagged}">${icon('flag', 16)} ${x.flagged ? 'מסומנת לחזרה' : 'לחזור אליה אחר כך'}</button>` : ''}
              <button class="btn sm ghost" data-bm aria-pressed="${bookmarks.has(qid)}" title="שמירת השאלה">${icon('star', 16)} ${bookmarks.has(qid) ? 'נשמרה' : 'שמירה'}</button>
            </span></div>
          <div class="stem">${rich(q.stem)}</div>
          <div class="options" role="group" aria-label="תשובות">
            ${q.options.map((o, i) => {
              let cls = '';
              if (answered && fb) { if (i === fb.correct_index) cls = 'correct'; else if (i === x.choice) cls = 'wrong'; }
              const pressed = exam && x.choice === i;
              return `<button class="opt ${cls}" data-opt="${i}" ${answered ? 'disabled' : ''} aria-pressed="${pressed}"><span class="letter">${LETTERS[i]}</span><span>${rich(o)}</span></button>`;
            }).join('')}
          </div>
          ${answered && fb ? feedbackHtml(fb, x.choice) : ''}
          ${answered && !fb && x.pending ? '<div class="alert">אין כרגע אינטרנט. התשובה נשמרה, וההסבר יופיע כשהחיבור יחזור.</div>' : ''}
          <div class="row between">
            <button class="btn ghost" data-prev ${idx === 0 ? 'disabled' : ''}>${icon('chevR', 18)} הקודמת</button>
            <button class="btn ${answered || exam ? '' : 'ghost'}" data-next>${idx === n - 1 ? (exam ? 'לרשימת השאלות' : 'סיום') : 'הבאה'} ${icon('chevL', 18)}</button>
          </div>`;
        renderNav();
      }

      async function choose(i) {
        if (busy) return;
        const qid = a.question_ids[idx]; const x = ans[qid] || {};
        if (!exam && x.choice != null) return;
        busy = true;
        if (x.choice !== i) QA(qid).picks.push(i);
        if (exam) {
          ans[qid] = { ...x, choice: i };
          renderQ();
          try { await ctx.api.answer(id, qid, i, { index: idx }); }
          catch (e) {
            if (isNetwork(e)) { enqueue({ type: 'answer', attemptId: id, qid, choice: i, index: idx }); ans[qid].pending = true; }
            else if (e.message?.includes('time_over')) { toast('הזמן הסתיים'); return finish(true); }
            else toast('השמירה נכשלה: ' + e.message);
          }
        } else {
          try {
            const fb = await ctx.api.answer(id, qid, i, { index: idx });
            ans[qid] = { choice: fb.choice, is_correct: fb.is_correct, fb };
          } catch (e) {
            if (isNetwork(e)) { enqueue({ type: 'answer', attemptId: id, qid, choice: i, index: idx }); ans[qid] = { choice: i, pending: true }; }
            else { toast('הבדיקה נכשלה: ' + e.message); }
          }
          renderQ();
          qBox.querySelector('.feedback')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        busy = false;
      }
      function go(i) {
        if (i < 0 || i >= n) return;
        idx = i; renderQ();
        if (exam) ctx.api.answer(id, a.question_ids[idx], null, { index: idx }).catch(() => {});
        qBox.scrollIntoView({ block: 'nearest' });
      }
      async function finish(force = false) {
        if (exam && !force) {
          const left = a.question_ids.filter(q => ans[q]?.choice == null).length;
          const flagged = a.question_ids.filter(q => ans[q]?.flagged).length;
          const msg = `${left ? `לא ענית על ${left} שאלות. ` : ''}${flagged ? `סימנת ${flagged} שאלות לחזור אליהן. ` : ''}אחרי ההגשה אי אפשר לשנות תשובות. להגיש?`;
          if (!(await confirmBox(msg, { ok: 'הגשה' }))) return;
        }
        if (!navigator.onLine) { toast('צריך חיבור לאינטרנט כדי להגיש. התשובות שמורות.'); return; }
        clearInterval(timerId);
        const { flushQueue } = await import('../offline.js');
        await flushQueue(ctx.api);
        await ctx.api.submit(id);
        if (exam) {
          const rv = await ctx.api.review(id).catch(() => null);
          rv?.items.forEach(it => emitQ(it.question_id, it.choice, !!it.is_correct, it.correct_index));
          localStorage.removeItem(QAK);
        } else emitAnswered(false);
        flush();
        ctx.api.summary().then(s => setDue(s.review_due)).catch(() => {});
        ctx.go('result/' + id);
      }

      root.addEventListener('click', async e => {
        const t = e.target.closest('button'); if (!t) return;
        if (t.dataset.opt != null) return choose(Number(t.dataset.opt));
        if (t.dataset.go != null) return go(Number(t.dataset.go));
        if ('prev' in t.dataset) return go(idx - 1);
        if ('next' in t.dataset) {
          if (idx === n - 1) { if (exam) nav.querySelector('button')?.focus(); else finish(); return; }
          return go(idx + 1);
        }
        if ('submit' in t.dataset) return finish();
        if ('flag' in t.dataset) {
          const qid = a.question_ids[idx]; const f = !ans[qid]?.flagged;
          ans[qid] = { ...(ans[qid] || {}), flagged: f }; renderQ();
          ctx.api.flag(id, qid, f).catch(err => { if (isNetwork(err)) enqueue({ type: 'flag', attemptId: id, qid, flagged: f }); });
        }
        if ('bm' in t.dataset) {
          const qid = a.question_ids[idx]; const on = !bookmarks.has(qid);
          on ? bookmarks.add(qid) : bookmarks.delete(qid); renderQ();
          ctx.api.toggleBookmark(qid, on).catch(() => toast('השמירה נכשלה'));
        }
      });

      const KEYMAP = { '1': 0, '2': 1, '3': 2, '4': 3, 'א': 0, 'ב': 1, 'ג': 2, 'ד': 3 };
      const onKey = e => {
        if (!document.body.contains(qBox)) return document.removeEventListener('keydown', onKey);
        if (e.target.closest('input, textarea, select') || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key in KEYMAP) { e.preventDefault(); choose(KEYMAP[e.key]); }
        else if (e.key === 'ArrowLeft') go(idx + 1);       // RTL: שמאלה = הבאה
        else if (e.key === 'ArrowRight') go(idx - 1);
        else if (e.key === 'Enter' && !e.target.closest('button')) { if (idx < n - 1) go(idx + 1); }
      };
      document.addEventListener('keydown', onKey);

      // החלקה בטלפון
      let sx = null, sy = null;
      qBox.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
      qBox.addEventListener('touchend', e => {
        if (sx == null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
        if (Math.abs(dx) > 70 && Math.abs(dy) < 50) go(dx < 0 ? idx + 1 : idx - 1);
      });

      if (exam && a.deadline) {
        const el = root.querySelector('[data-timer]');
        const tick = () => {
          const left = new Date(a.deadline).getTime() - Date.now();
          if (left <= 0) { el.textContent = '00:00:00'; clearInterval(timerId); toast('הזמן הסתיים. המבחן מוגש.'); finish(true); return; }
          const h = Math.floor(left / 3600000), m = Math.floor(left / 60000) % 60, s = Math.floor(left / 1000) % 60;
          el.textContent = [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
          el.classList.toggle('low', left < 10 * 60000);
          el.setAttribute('aria-label', `נותרו ${h} שעות ו-${m} דקות`);
        };
        tick(); timerId = setInterval(tick, 1000);
        window.addEventListener('hashchange', () => clearInterval(timerId), { once: true });
      }
      renderQ();
    },
  };
}
