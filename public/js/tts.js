// הקראה בקול של פרק הקריאה, בקולות של הדפדפן עצמו (Web Speech API). בלי שרת ובלי עלות.
// עברית בקול עברי, קטעים ארוכים באנגלית (מובאות, שמות כלים) בקול אנגלי. הפסקה שמוקראת מודגשת.
import { icon } from './ui.js';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
const RATES = [0.8, 1, 1.2, 1.5];
const PREF = 'stagea-tts-rate';

// ברירת המחדל: לא בוחרים קול, ורק מציינים שפה. כך המכשיר משתמש בקול שהמשתמש בחר בהגדרות שלו.
// קול אחר נבחר רק אם המשתמש בחר אותו כאן במפורש
const VOICE = 'stagea-tts-voice';
function voices() {
  const all = synth?.getVoices() || [];
  const heList = all.filter(v => /^(he|iw)/i.test(v.lang));
  const want = localStorage.getItem(VOICE);
  return { heList, he: (want && heList.find(v => v.name === want)) || null, en: null };
}

// טקסט של בלוק, בלי תוויות ובלי תרגילי הבדיקה העצמית
function blockText(el) {
  const c = el.cloneNode(true);
  c.querySelectorAll('.chip, button, .icd-attr, figcaption, script, style').forEach(x => x.remove());
  c.querySelectorAll('tr').forEach(tr => { tr.append('. '); });
  c.querySelectorAll('td, th').forEach(td => { td.append(', '); });
  c.querySelectorAll('li').forEach(li => { li.append('. '); });
  return c.textContent.replace(/[*_]{1,2}/g, '').replace(/\s+/g, ' ').replace(/(, )+\./g, '.').trim();
}
// פירוק לקטעים לפי שפה (רצף של 3 מילים באנגלית ומעלה עובר לקול אנגלי), ואחר כך למשפטים קצרים
function chunks(text) {
  const out = [];
  const re = /[A-Za-z][A-Za-z0-9’'"“”()\-–/&%+.,:; ]*[A-Za-z0-9)”"%.]/g;
  let last = 0, m;
  const push = (t, lang) => { t = t.trim(); if (!t) return; for (const s of t.split(/(?<=[.!?…]["”')]?)\s+/)) if (s.trim()) out.push({ t: s.trim(), lang }); };
  while ((m = re.exec(text))) {
    if (m[0].trim().split(/\s+/).length < 3) continue;
    push(text.slice(last, m.index), 'he'); push(m[0], 'en'); last = m.index + m[0].length;
  }
  push(text.slice(last), 'he');
  // משפטים ארוכים מאוד נחתכים (בכרום הקראה ארוכה נעצרת)
  return out.flatMap(c => c.t.length <= 220 ? [c] : c.t.split(/(?<=[,;:])\s+/).reduce((a, s) => { const l = a[a.length - 1]; if (l && (l.t + ' ' + s).length < 220) l.t += ' ' + s; else a.push({ t: s, lang: c.lang }); return a; }, []));
}

export function ttsBar() {
  if (!synth) return '';
  return `<div class="tts" data-tts>
    <button type="button" class="btn ghost sm" data-tts-play aria-pressed="false">${icon('headphones', 16)} <span>הקראה בקול</span></button>
    <button type="button" class="btn ghost sm" data-tts-stop hidden>עצירה</button>
    <label class="xs muted tts-rate tts-voice" hidden>קול <select data-tts-voice class="input"></select></label>
    <label class="xs muted tts-rate" hidden>מהירות <select data-tts-rate class="input">${RATES.map(r => `<option value="${r}">${r === 1 ? 'רגילה' : '×' + r}</option>`).join('')}</select></label>
    <span class="xs muted" data-tts-status aria-live="polite"></span>
  </div>`;
}

// root: האזור שמכיל את הבלוקים. onEnd: מה קורה בסוף (למשל מעבר לחלק הבא). autoStart: להמשיך הקראה שהתחילה בחלק הקודם
export function mountTts(root, { onEnd, autoStart = false } = {}) {
  const bar = root.querySelector('[data-tts]');
  if (!bar || !synth) return;
  const play = bar.querySelector('[data-tts-play]'), stop = bar.querySelector('[data-tts-stop]'), status = bar.querySelector('[data-tts-status]');
  const rateSel = bar.querySelector('[data-tts-rate]'), rateLbl = bar.querySelector('.tts-rate:not(.tts-voice)');
  const voiceSel = bar.querySelector('[data-tts-voice]'), voiceLbl = bar.querySelector('.tts-voice');
  rateSel.value = String(Number(localStorage.getItem(PREF)) || 1);
  const blocks = [...root.querySelectorAll('[data-apart] [data-b]')].filter(el => !el.matches('[data-check]') && !el.closest('[data-check]'));
  let i = 0, k = 0, list = null, state = 'idle', V = null, keep = null, gen = 0, cur = null, started = false, lastErr = '';
  // מצב אבחון: מוסיפים ?ttsdebug לכתובת, ומתחת לכפתור מופיע מה הדפדפן מוסר על הקולות
  const dbg = /ttsdebug/.test(location.hash) ? bar.appendChild(Object.assign(document.createElement('div'), { className: 'xs', dir: 'rtl', style: 'flex-basis:100%;background:var(--ice);padding:6px 8px;border-radius:6px' })) : null;
  const showDbg = () => {
    if (!dbg) return;
    const all = synth.getVoices(), he = all.filter(v => /^(he|iw)/i.test(v.lang));
    dbg.textContent = `אבחון (גרסה 3) · מצב: ${state} · התחיל לדבר: ${started ? 'כן' : 'לא'} · קולות: ${all.length} · בעברית: ${he.map(v => v.name + ' (' + v.lang + ')').join(', ') || 'אין'} · שפות: ${[...new Set(all.map(v => v.lang))].slice(0, 10).join(' ')} · שגיאה: ${lastErr || 'אין'}`;
  };
  if (dbg) { showDbg(); setInterval(() => document.body.contains(dbg) && showDbg(), 1000); }

  const mark = () => { blocks.forEach(b => b.classList.remove('tts-on')); if (state !== 'idle' && blocks[i]) blocks[i].classList.add('tts-on'); };
  const ui = () => {
    play.setAttribute('aria-pressed', state === 'playing');
    play.querySelector('span').textContent = state === 'playing' ? 'השהיה' : state === 'paused' ? 'המשך הקראה' : 'הקראה בקול';
    stop.hidden = rateLbl.hidden = state === 'idle';
    const hl = V?.heList || [];
    voiceLbl.hidden = state === 'idle' || hl.length < 1;
    if (!voiceLbl.hidden && voiceSel.options.length !== hl.length + 1) {
      voiceSel.innerHTML = `<option value="">אוטומטי</option>${hl.map(v => `<option value="${v.name.replace(/"/g, '&quot;')}">${v.name.replace(/</g, '')}</option>`).join('')}`;
      voiceSel.value = localStorage.getItem(VOICE) || '';
    }
    status.textContent = state === 'idle' ? '' : `פסקה ${Math.min(i + 1, blocks.length)} מתוך ${blocks.length}`;
    mark();
  };
  const finish = (done) => {
    gen++; synth.cancel(); clearInterval(keep); state = 'idle'; ui();
    if (done) onEnd?.();
  };
  function speakNext() {
    if (state !== 'playing') return;
    while (i < blocks.length) {
      list ??= chunks(blockText(blocks[i]));
      if (k < list.length) break;
      i++; k = 0; list = null;
      if (i < blocks.length) { ui(); blocks[i].scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    }
    if (i >= blocks.length) return finish(true);
    const c = list[k], my = ++gen;
    const u = new SpeechSynthesisUtterance(c.t);
    const v = c.lang === 'en' ? V.en : V.he;
    if (v) try { u.voice = v; } catch { /* */ }
    u.lang = (c.lang === 'en' ? (V.en?.lang || 'en-US') : (V.he?.lang || 'he-IL')).replace('_', '-');
    u.rate = Number(rateSel.value) || 1;
    u.onend = () => { if (state === 'playing' && my === gen) { k++; speakNext(); } };
    u.onerror = e => {
      lastErr = e.error || 'unknown';
      if (my !== gen || state !== 'playing' || e.error === 'interrupted' || e.error === 'canceled') return;
      if (e.error === 'not-allowed') { state = 'paused'; ui(); status.textContent = 'הדפדפן מבקש לחיצה כדי להמשיך: "המשך הקראה".'; return; }
      if (/unavailable/.test(e.error || '') && c.lang === 'he') { finish(false); status.textContent = 'במכשיר הזה אין קול בעברית. אפשר להתקין אותו בהגדרות ההקראה (טקסט לדיבור) של המכשיר, או לנסות ב-Edge.'; return; }
      k++; speakNext();
    };
    u.onstart = () => { started = true; };
    cur = u;   // שומרים הפניה: בספארי קטע שאין אליו הפניה נמחק באמצע, וההקראה נעצרת
    synth.speak(u);
  }
  // בטלפונים: ההקראה חייבת להתחיל ישירות מהלחיצה (בלי await), ורשימת הקולות מגיעה לפעמים באיחור או ריקה.
  // לכן מדברים מיד עם lang=he-IL, והקול המדויק נבחר כשהרשימה מגיעה.
  synth.addEventListener?.('voiceschanged', () => { V = voices(); if (state !== 'idle') ui(); });
  function start() {
    V = voices();
    // מתחילים מהפסקה הראשונה שנראית על המסך
    if (state === 'idle') { const vis = blocks.findIndex(b => b.getBoundingClientRect().bottom > 80); i = autoStart || vis < 0 ? 0 : vis; k = 0; list = null; }
    gen++; if (synth.speaking || synth.pending) synth.cancel(); state = 'playing'; ui();
    blocks[i]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    // בחלק מהדפדפנים (אייפון) רשימת הקולות מתמלאת רק אחרי שהדיבור התחיל, ואין אירוע שמודיע על כך: בודקים כל שנייה
    clearInterval(keep); keep = setInterval(() => {
      if (!document.body.contains(bar)) return finish(false);
      const n = (V?.heList || []).length; V = voices(); if (V.heList.length !== n) ui();
      showDbg();
    }, 1000);
    started = false;
    speakNext();
    // אם אחרי כמה שניות לא התחיל דיבור: באייפון זה לרוב המתג הצדדי במצב שקט
    const myGen = gen;
    setTimeout(() => {
      if (state === 'playing' && started && !(V?.heList || []).length && /CriOS|FxiOS|EdgiOS/.test(navigator.userAgent))
        status.textContent = 'בדפדפן הזה באייפון אי אפשר לבחור קול, ולכן ההקראה בקול הבסיסי. ב-Safari אפשר לבחור קול.';
      if (state === 'playing' && !started && myGen <= gen) status.textContent = /iPhone|iPad|iPod/.test(navigator.userAgent)
        ? 'לא נשמע כלום? באייפון ההקראה מושתקת כשהמתג בצד הטלפון במצב שקט. מעבירים את המתג למצב צלצול ומגבירים את עוצמת הקול.'
        : 'לא נשמע כלום? כדאי לבדוק את עוצמת הקול ושמותקן קול בעברית בהגדרות ההקראה של המכשיר.';
    }, 3000);
  }
  play.onclick = () => {
    if (state === 'playing') { state = 'paused'; gen++; synth.cancel(); ui(); }   // השהיה: עוצרים ושומרים את המקום (pause לא אמין בטלפונים)
    else start();
  };
  stop.onclick = () => finish(false);
  voiceSel.onchange = () => { voiceSel.value ? localStorage.setItem(VOICE, voiceSel.value) : localStorage.removeItem(VOICE); V = voices(); if (state === 'playing') { gen++; synth.cancel(); speakNext(); } };
  rateSel.onchange = () => { localStorage.setItem(PREF, rateSel.value); if (state === 'playing') { gen++; synth.cancel(); speakNext(); } };
  addEventListener('hashchange', () => { if (state !== 'idle') { state = 'idle'; gen++; synth.cancel(); clearInterval(keep); } }, { once: true });
  if (autoStart) start();
}
