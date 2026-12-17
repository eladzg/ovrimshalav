// מצב הדגמה: עובד בלי שרת, שומר הכול בדפדפן בלבד.
// מיועד לצפייה ולבדיקה לפני הקמת Supabase. במצב הזה התשובות נטענות לדפדפן, ולכן הוא לא מתאים לשימוש אמיתי.
import { demoUsage, DEMO_PEOPLE } from './demo-usage.js';
import { fullText, terms } from '../material.js';
const KEY = 'stagea-demo-v1';
const GAPS = [1, 3, 7, 14];
const DAY = 86400000;
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export class DemoBackend {
  constructor(base = 'content/') {
    this.base = base;
    this.demo = true;
    this.s = JSON.parse(localStorage.getItem(KEY) || 'null') || {
      user: null, attempts: {}, answers: {}, review: {}, bookmarks: [], open: { session: {}, exam: {} }, overrides: [],
    };
  }
  _save() { localStorage.setItem(KEY, JSON.stringify(this.s)); }
  async _json(path) {
    this._c ??= {};
    if (!(path in this._c)) {
      this._c[path] = fetch(this.base + path).then(r => (r.ok ? r.json() : null)).catch(() => null);
    }
    return this._c[path];
  }
  async _all() {
    if (this._allQ) return this._allQ;
    const man = await this._json('manifest.json');
    const qs = [];
    for (const f of man?.questions ?? []) (await this._json('questions/' + f))?.forEach(q => qs.push(q));
    for (const f of man?.exams ?? []) (await this._json('exams/' + f))?.forEach(q => qs.push(q));
    // נוסח הדגמה: שאלות המפגש הראשון, כדי לבדוק את מצב הבחינה מקצה לקצה
    qs.filter(q => q.session === 1).forEach((q, i) => qs.push({ ...q, id: 'demo-' + q.id, session: undefined, exam: 0, ord: i }));
    this._allQ = Object.fromEntries(qs.map(q => [q.id, q]));
    return this._allQ;
  }
  _public(q) {
    const { correct, explanation, distractorRationale, quote, ...rest } = q;
    return { id: q.id, session: q.session ?? null, exam: q.exam ?? null, ord: q.ord ?? 0, map_topic: q.mapTopic, difficulty: q.difficulty,
      stem: q.stem, options: q.options, source: q.source, verify: !!q.verify };
  }
  _fb(q) {
    return { question_id: q.id, correct_index: q.correct, explanation: q.explanation, distractor_rationale: q.distractorRationale || {}, quote: q.quote || null, solution: q.solution || null,
      source: q.source, map_topic: q.mapTopic, verify: !!q.verify };
  }
  get role() { return this.s.user?.role; }
  set role(v) { /* נקבע בהתחברות */ }
  get uid() { return 'demo-user'; }
  set uid(v) { /* קבוע במצב הדגמה */ }

  // ---------- התחברות ----------
  async getSession() {
    if (!this.s.user) return null;
    return { user: { id: 'demo-user', email: this.s.user.email }, profile: { id: 'demo-user', ...this.s.user } };
  }
  async signIn(email, password, role = 'resident') {
    if (!email) throw Object.assign(new Error('missing'), { code: 'invalid_credentials' });
    this.s.user = { email, full_name: email.split('@')[0], role, privacy_ack_at: null, cohort_id: 'demo' };
    this._save();
  }
  async signOut() { this.s.user = null; this._save(); }
  // התנסות: מתמחה לדוגמה שקרא חלק מהפרק וענה על חלק מהשאלות
  async startDemo() {
    this.s = { user: { email: '', full_name: 'מתמחה לדוגמה', role: 'resident', privacy_ack_at: new Date().toISOString(), cohort_id: 'demo', is_demo: true },
      attempts: {}, answers: {}, review: {}, bookmarks: [], open: this.s.open || { session: {}, exam: {} }, overrides: [], askedDemo: this.s.askedDemo };
    this._save();
    const r = await this.getSessionReading(1);
    for (const p of (r?.parts || []).slice(0, Math.ceil((r?.parts?.length || 0) * 0.7))) await this.setReadingPart(1, p.id, true);
    const a = await this.startAttempt('session', 1);
    const all = await this._all();
    for (const [i, qid] of a.question_ids.slice(0, 14).entries()) {
      const key = all[qid].correct;
      const ch = Math.random() < 0.65 ? key : (key + 1 + Math.floor(Math.random() * 3)) % 4;
      const rc = Math.random(), conf = ch === key ? (rc < 0.5 ? 2 : rc < 0.85 ? 1 : 0) : (rc < 0.35 ? 2 : rc < 0.7 ? 1 : 0);
      await this.answer(a.id, qid, ch, { index: i + 1, confidence: conf });
      (this.s.events ||= []).push({ user_id: 'demo-user', kind: 'q', num: 1, part: qid, at: new Date(Date.now() - (40 - i) * 120000).toISOString(),
        data: { att: 'session', mt: all[qid].mapTopic, diff: all[qid].difficulty, sec: 25 + Math.floor(Math.random() * 50), fb: 6, picks: [ch], choice: ch, ok: ch === key, key, conf, fast: false } });
    }
    this._save();
    await this.submit?.(a.id);
  }
  async setPassword() {}
  onAuth() {}
  touch() {}
  async ackPrivacy() { this.s.user.privacy_ack_at = new Date().toISOString(); this._save(); }
  async mfaStatus() { return []; }
  async mfaNeeded() { return false; }

  // ---------- תוכן ----------
  async getMapTopics() { return (await this._json('map.json')) ?? []; }
  _staff() { return this.role === 'lecturer' || this.role === 'admin'; }
  async getSessions() {
    const sch = await this._json('schedule.json');
    const man = await this._json('manifest.json');
    const built = new Set(man?.sessions ?? []);
    return (sch?.sessions ?? []).map(s => {
      const is_open = this.s.open.session[s.num] ?? built.has(s.num);
      const ov = this.s.overrides.some(o => o.kind === 'session' && o.ref === s.num);
      return { ...s, ...(this.s.schedule?.[s.num] || {}), is_open, accessible: this._staff() || is_open || ov, built: built.has(s.num) };
    });
  }
  async getSessionContent(num) {
    const sess = (await this.getSessions()).find(s => s.num === num);
    if (!sess?.accessible) return null;
    const c = await this._json(`sessions/session-${String(num).padStart(2, '0')}.json`);
    return c ? { learn: c.learn, discussion: c.discussion } : null;
  }
  async getSessionReading(num) {
    const sess = (await this.getSessions()).find(s => s.num === num);
    if (!sess?.accessible) return null;
    return await this._json(`reading/session-${String(num).padStart(2, '0')}.json`);
  }
  async getReadingProgress(num) { return new Set((this.s.reading ||= {})[num] || []); }
  async setReadingPart(num, part, on) {
    const r = (this.s.reading ||= {}); const set = new Set(r[num] || []);
    on ? set.add(part) : set.delete(part); r[num] = [...set]; this._save();
  }
  async getSessionLecturer(num) {
    if (!this._staff()) return null;
    const c = await this._json(`sessions/session-${String(num).padStart(2, '0')}.json`);
    return c?.lecturer ?? null;
  }
  async getExams() {
    const sch = await this._json('schedule.json');
    const list = [{ num: 0, title: 'מבחן לדוגמה (20 שאלות ממפגש 1)', opens_on: null, duration_min: 30, demo: true }, ...(sch?.exams ?? [])];
    return list.map(e => {
      const is_open = this.s.open.exam[e.num] ?? (e.num === 0);
      return { ...e, is_open, accessible: this._staff() || is_open };
    });
  }
  async getGlossary() { return (await this._json('glossary.json')) ?? []; }
  async getQuestions(ids) {
    const all = await this._all();
    return Object.fromEntries(ids.filter(id => all[id]).map(id => [id, this._public(all[id])]));
  }
  async listQuestions() {
    const all = await this._all();
    const sessions = await this.getSessions();
    const ok = new Set(sessions.filter(s => s.accessible).map(s => s.num));
    const submittedExams = new Set(Object.values(this.s.attempts).filter(a => a.kind === 'exam' && a.submitted_at).map(a => a.ref));
    return Object.values(all).filter(q => (q.session && ok.has(q.session)) || (q.exam != null && submittedExams.has(q.exam))).map(q => this._public(q));
  }
  async myWrongIds() {
    const s = new Set();
    for (const [aid, m] of Object.entries(this.s.answers)) {
      const a = this.s.attempts[aid];
      for (const [qid, x] of Object.entries(m)) if (x.is_correct === false && (a.mode === 'practice' || a.submitted_at)) s.add(qid);
    }
    return s;
  }
  async listBookmarks() { return new Set(this.s.bookmarks); }
  async toggleBookmark(qid, on) {
    this.s.bookmarks = this.s.bookmarks.filter(x => x !== qid);
    if (on) this.s.bookmarks.push(qid);
    this._save();
  }

  // ---------- מנוע המבחנים ----------
  async startAttempt(kind, ref = null, opts = {}) {
    const all = await this._all();
    const shuffle = arr => arr.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    let ids = [], mode = 'practice', deadline = null, is_first = false;
    if (kind === 'session') {
      ids = Object.values(all).filter(q => q.session === ref).sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0)).map(q => q.id);
    } else if (kind === 'exam') {
      const open = Object.values(this.s.attempts).find(a => a.kind === 'exam' && a.ref === ref && !a.submitted_at);
      if (open) return open;
      const ex = (await this.getExams()).find(e => e.num === ref);
      if (!ex?.accessible) throw Object.assign(new Error('exam_locked'), { code: 'exam_locked' });
      ids = Object.values(all).filter(q => q.exam === ref).sort((a, b) => a.ord - b.ord).map(q => q.id);
      mode = 'exam'; deadline = new Date(Date.now() + ex.duration_min * 60000 * (this.s.user?.exam_time_pct || 100) / 100).toISOString();
      is_first = !Object.values(this.s.attempts).some(a => a.kind === 'exam' && a.ref === ref && a.submitted_at);
    } else if (kind === 'mixed') {
      const pool = (await this.listQuestions()).filter(q => q.session && (!opts.topics || opts.topics.includes(q.map_topic)));
      ids = shuffle(pool).slice(0, opts.count ?? 20).map(q => q.id);
    } else if (kind === 'mistakes') {
      const now = Date.now();
      ids = Object.entries(this.s.review).filter(([, r]) => new Date(r.due_at).getTime() <= now)
        .sort((a, b) => (b[1].reason === 'confident_wrong') - (a[1].reason === 'confident_wrong') || new Date(a[1].due_at) - new Date(b[1].due_at)).map(([q]) => q).slice(0, opts.count ?? 50);
    } else if (kind === 'daily') {
      const now = Date.now(), n = opts.count ?? 20;
      ids = Object.entries(this.s.review).filter(([, r]) => new Date(r.due_at).getTime() <= now)
        .sort((a, b) => (b[1].reason === 'confident_wrong') - (a[1].reason === 'confident_wrong') || new Date(a[1].due_at) - new Date(b[1].due_at)).map(([q]) => q).slice(0, n);
      const recentOk = new Set();
      for (const [aid, m] of Object.entries(this.s.answers)) for (const [qid, x] of Object.entries(m))
        if (x.is_correct && now - new Date(this.s.attempts[aid].started_at).getTime() < 7 * 86400000) recentOk.add(qid);
      const pool = (await this.listQuestions()).filter(q => q.session && (!opts.topics || opts.topics.includes(q.map_topic)) && !ids.includes(q.id) && !recentOk.has(q.id));
      ids = ids.concat(shuffle(pool).slice(0, Math.max(0, n - ids.length)).map(q => q.id));
    } else if (kind === 'bank') {
      const allowed = new Set((await this.listQuestions()).map(q => q.id));
      ids = (opts.ids ?? []).filter(id => allowed.has(id));
    }
    const a = { id: uid(), user_id: 'demo-user', kind, mode, ref, question_ids: ids, current_index: 0, is_first,
      started_at: new Date().toISOString(), deadline, submitted_at: null, score: null, total: null };
    this.s.attempts[a.id] = a; this.s.answers[a.id] = {}; this._save();
    return a;
  }
  async getAttemptState(id) {
    const a = this.s.attempts[id];
    if (!a) throw Object.assign(new Error('not_found'), { code: 'not_found' });
    const answers = Object.entries(this.s.answers[id] || {}).map(([qid, x]) => ({
      question_id: qid, choice: x.choice, flagged: x.flagged, confidence: x.confidence ?? null, is_correct: a.mode === 'practice' || a.submitted_at ? x.is_correct : null }));
    return { attempt: a, answers };
  }
  // אותו מנוע חזרה כמו בשרת: נכונות + ביטחון
  _review(qid, ok, conf = null) {
    const r = this.s.review[qid], at = d => new Date(Date.now() + d * DAY).toISOString();
    if (!ok) { this.s.review[qid] = { step: 0, stability: 1, reason: conf === 2 ? 'confident_wrong' : 'wrong', due_at: at(1) }; return; }
    if (!r) {
      if (conf === 0) this.s.review[qid] = { step: 0, stability: 2, reason: 'guessed', due_at: at(2) };
      else if (conf === 1) this.s.review[qid] = { step: 0, stability: 5, reason: 'unsure', due_at: at(5) };
      return;
    }
    if (new Date(r.due_at).getTime() > Date.now()) return;
    const s = r.stability ?? 1, c = conf ?? 2;
    const nxt = c === 0 ? Math.max(s, 2) : c === 1 ? Math.max(s * 1.6, 3) : Math.max(s * 2.5, 4);
    if (nxt >= 30) delete this.s.review[qid];
    else this.s.review[qid] = { step: (r.step ?? 0) + 1, stability: nxt, reason: c === 0 ? 'guessed' : c === 1 ? 'unsure' : 'review', due_at: at(nxt) };
  }

  async answer(attemptId, qid, choice, { flagged = null, index = null, confidence = null } = {}) {
    const a = this.s.attempts[attemptId]; const all = await this._all();
    if (!a || a.submitted_at || !a.question_ids.includes(qid)) throw Object.assign(new Error('not_allowed'), { code: 'not_allowed' });
    if (index != null) a.current_index = index;
    const m = this.s.answers[attemptId];
    if (a.mode === 'exam') {
      m[qid] = { ...(m[qid] || {}), choice: choice ?? m[qid]?.choice ?? null, flagged: flagged ?? m[qid]?.flagged ?? false, confidence: confidence ?? m[qid]?.confidence ?? null, answered_at: new Date().toISOString() };
      this._save(); return { saved: true };
    }
    const q = all[qid];
    if (m[qid]?.choice != null) return { ...this._fb(q), choice: m[qid].choice, is_correct: m[qid].is_correct };
    const ok = q.correct === choice;
    m[qid] = { choice, is_correct: ok, flagged: !!flagged, confidence, answered_at: new Date().toISOString() };
    this._review(qid, ok, confidence); this._save();
    return { ...this._fb(q), choice, is_correct: ok, confidence };
  }
  async flag(attemptId, qid, flagged) {
    const m = this.s.answers[attemptId]; m[qid] = { ...(m[qid] || { choice: null }), flagged }; this._save();
  }
  async submit(attemptId) {
    const a = this.s.attempts[attemptId]; const all = await this._all(); const m = this.s.answers[attemptId];
    if (!a.submitted_at) {
      if (a.mode === 'exam') {
        for (const qid of a.question_ids) {
          const x = m[qid];
          if (x && x.choice != null) { x.is_correct = all[qid].correct === x.choice; this._review(qid, x.is_correct, x.confidence ?? null); }
          else this._review(qid, false);
        }
      }
      a.submitted_at = new Date().toISOString(); a.total = a.question_ids.length;
      a.score = Object.values(m).filter(x => x.is_correct).length;
      this._save();
    }
    return this.review(attemptId);
  }
  async review(attemptId) {
    const a = this.s.attempts[attemptId]; const all = await this._all(); const m = this.s.answers[attemptId] || {};
    const items = [];
    for (const qid of a.question_ids) {
      const x = m[qid];
      if (a.submitted_at || (a.mode === 'practice' && x?.choice != null))
        if (x?.choice != null || a.submitted_at) items.push({ ...this._fb(all[qid]), choice: x?.choice ?? null, is_correct: !!x?.is_correct, flagged: !!x?.flagged });
    }
    let topics = [];
    if (a.submitted_at) {
      const t = {};
      for (const qid of a.question_ids) { const mt = all[qid].mapTopic; t[mt] ??= { map_topic: mt, total: 0, correct: 0 }; t[mt].total++; if (m[qid]?.is_correct) t[mt].correct++; }
      topics = Object.values(t).sort((x, y) => x.map_topic - y.map_topic);
    }
    return { attempt: a, items, topics, passed: a.submitted_at && a.total ? a.score / a.total >= 0.65 : null };
  }
  async summary() {
    let answered = 0, correct = 0; const sess = {};
    for (const [aid, m] of Object.entries(this.s.answers)) {
      const a = this.s.attempts[aid];
      for (const x of Object.values(m)) {
        if (a.mode === 'practice' && x.choice != null) { answered++; if (x.is_correct) correct++; }
      }
      if (a.kind === 'session') {
        sess[a.ref] ??= { num: a.ref, answered: new Set(), correct: new Set() };
        for (const [qid, x] of Object.entries(m)) if (x.choice != null) { sess[a.ref].answered.add(qid); if (x.is_correct) sess[a.ref].correct.add(qid); }
      }
    }
    const days = {};
    for (const [aid, m] of Object.entries(this.s.answers)) {
      if (this.s.attempts[aid]?.mode !== 'practice') continue;
      for (const x of Object.values(m)) if (x.choice != null && x.answered_at) { const d = new Date(x.answered_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); days[d] = (days[d] || 0) + 1; }
    }
    const reading = [];
    const man = await this._json('manifest.json');
    for (const n of man?.sessions ?? []) {
      const r = await this._json(`reading/session-${String(n).padStart(2, '0')}.json`);
      if (r?.parts?.length) { const ids = new Set(r.parts.map(p => p.id)); reading.push({ num: n, total: r.parts.length, done: ((this.s.reading || {})[n] || []).filter(x => ids.has(x)).length }); }
    }
    return {
      reading, practice_days: Object.entries(days).map(([d, n]) => ({ d, n })),
      review_due: Object.values(this.s.review).filter(r => new Date(r.due_at).getTime() <= Date.now()).length,
      answered, correct,
      sessions: Object.values(sess).map(s => ({ num: s.num, answered: s.answered.size, correct: s.correct.size })),
      exams: Object.values(this.s.attempts).filter(a => a.kind === 'exam').map(a => ({ num: a.ref, score: a.score, total: a.total, is_first: a.is_first,
        submitted_at: a.submitted_at, in_progress: !a.submitted_at, attempt_id: a.id })),
    };
  }
  async topicStats() {
    const all = await this._all(); const t = {};
    for (const [aid, m] of Object.entries(this.s.answers)) {
      const a = this.s.attempts[aid];
      if (!(a.mode === 'practice' || a.submitted_at)) continue;
      for (const [qid, x] of Object.entries(m)) {
        if (x.choice == null) continue;
        const mt = all[qid]?.mapTopic; if (!mt) continue;
        t[mt] ??= { map_topic: mt, answered: 0, correct: 0 }; t[mt].answered++; if (x.is_correct) t[mt].correct++;
      }
    }
    return Object.values(t);
  }

  // ---------- מדידת שימוש ----------
  async logEvents(rows) {
    const ev = (this.s.events ||= []);
    rows.forEach(r => ev.push({ user_id: 'demo-user', ...r }));
    if (ev.length > 6000) this.s.events = ev.slice(-6000);
    this._save();
  }
  async _demoUsage() {
    if (this._usage) return this._usage;
    const man = await this._json('manifest.json');
    const readings = {}, slidesBySession = {};
    for (const n of man?.sessions ?? []) {
      const pad = String(n).padStart(2, '0');
      const r = await this._json(`reading/session-${pad}.json`); if (r) readings[n] = r;
      const c = await this._json(`sessions/session-${pad}.json`);
      if (c?.learn?.sections) slidesBySession[n] = c.learn.sections.flatMap(x => [x.title, x.title]);
    }
    const qs = Object.values(await this._all()).filter(q => q.session);
    return (this._usage = demoUsage({ readings, questions: qs, slidesBySession }));
  }
  async getEvents({ num = null, kinds = null, user = null, since = null } = {}) {
    const own = this.s.events || [];
    const all = this._staff() ? (await this._demoUsage()).concat(own) : own;
    return all.filter(e => (num == null || e.num === num) && (!kinds || kinds.includes(e.kind)) && (!user || e.user_id === user) && (!since || e.at >= since));
  }

  // ---------- מרצה ומנהל (נתוני הדגמה) ----------
  async setOpen(kind, ref, open) { this.s.open[kind][ref] = open; this._save(); }
  async setOverride(userId, kind, ref, on) {
    this.s.overrides = this.s.overrides.filter(o => !(o.user === userId && o.kind === kind && o.ref === ref));
    if (on) this.s.overrides.push({ user: userId, kind, ref }); this._save();
  }
  async cohorts() { return [{ id: 'demo', name: 'מחזור הדגמה 2027' }]; }
  async getCohort() { return { id: 'demo', name: 'מחזור הדגמה 2027', cal_token: null, ...(this.s.cohortMeet || {}) }; }
  // הקלטות בהדגמה: נשמרות בדפדפן בלבד; קובץ שמועלה מוצג רק עד רענון הדף
  async getCohortEvents(cid, opts = {}) { return this.getEvents(opts); }
  async getNotifyPrefs() { return this.s.notify || { email_on: true, hour: 19 }; }
  async setNotifyPrefs(on, hour) { this.s.notify = { email_on: on, hour }; this._save(); return this.s.notify; }
  async getCohortNotify() { return this.s.cohortNotify || { mode: 'off', start_num: 2, lecturer_digest: true }; }
  async setCohortNotify(cid, mode, start, digest, live = null) { this.s.cohortNotify = { mode, start_num: start, lecturer_digest: digest, live_mode: live || null }; this._save(); return this.s.cohortNotify; }
  async getEmailLog() { return []; }
  async getSentEmails() { return []; }
  async getEmailHtml() { return ''; }
  async reminders() { throw Object.assign(new Error('demo'), { code: 'demo' }); }
  async recordingCohort() { return 'demo'; }
  async getRecordings(num) { return (this.s.recordings || []).filter(r => r.num === num); }
  async addRecordingLink(num, title, url) {
    if (!/^https:\/\//i.test(url)) throw new Error('הקישור צריך להתחיל ב-https://');
    (this.s.recordings ||= []).push({ id: 'r' + Date.now(), cohort_id: 'demo', num, title, url, created_at: new Date().toISOString() }); this._save();
  }
  async uploadRecording(num, title, file, onProgress = () => {}) {
    onProgress(1); (this._blobs ||= {});
    const id = 'r' + Date.now(); this._blobs[id] = URL.createObjectURL(file);
    (this.s.recordings ||= []).push({ id, cohort_id: 'demo', num, title, path: `demo/${num}/${file.name}`, size_bytes: file.size, created_at: new Date().toISOString() }); this._save();
  }
  async liveJoin() { throw Object.assign(new Error('demo'), { code: 'demo' }); }
  async liveRecordings() { return []; }
  async liveUsage() { return { monthly_cap: 9000, alert_pct: 80, max_participants: 40, grace_min: 30, usage_month: new Date().toISOString().slice(0, 7), usage_minutes: 2700, usage_checked_at: new Date().toISOString(), ...(this.s.liveLimits || {}) }; }
  async setLiveLimits(v) { this.s.liveLimits = { ...(this.s.liveLimits || {}), ...v }; this._save(); }
  async liveDeleteRecording() {}
  async recordingUrl(rec) { if (rec.url) return rec.url; const u = this._blobs?.[rec.id]; if (!u) throw new Error('בהדגמה הקובץ נשמר רק עד רענון הדף'); return u; }
  async deleteRecording(rec) { this.s.recordings = (this.s.recordings || []).filter(r => r.id !== rec.id); this._save(); }
  // קבצים משותפים בהדגמה: הקובץ עצמו נשמר רק עד רענון הדף
  async getFiles() { return { cid: 'demo', url: this.s.filesUrl || null, files: (this.s.files || []).map(f => ({ ...f, mine: true, by: this.s.user?.full_name || '' })) }; }
  async setFilesUrl(url) { this.s.filesUrl = url || null; this._save(); return this.s.filesUrl; }
  async uploadFile(file, num, onProgress = () => {}) {
    const id = 'f' + Date.now(); (this._fblobs ??= {})[id] = URL.createObjectURL(file); onProgress(1);
    (this.s.files ??= []).unshift({ id, num: num || null, name: file.name, size_bytes: file.size, mime: file.type, created_at: new Date().toISOString() }); this._save();
  }
  async fileUrl(f) { const u = this._fblobs?.[f.id]; if (!u) throw new Error('בהדגמה הקובץ נשמר רק עד רענון הדף'); return u; }
  async deleteFile(f) { this.s.files = (this.s.files || []).filter(x => x.id !== f.id); this._save(); }
  async getCohortSchedule() { return this.s.schedule || {}; }
  async saveCohortSchedule(cid, st, rows) {
    this.s.cohortMeet = { meet_weekday: st.weekday, meet_start: st.start, meet_end: st.end, meet_location: st.location };
    this.s.schedule = Object.fromEntries(rows.map(r => [r.num, { date: r.day, start_time: r.start, end_time: r.end, location: r.location, note: r.note || '', remind: r.remind ?? 30, remindNote: r.remind_note || '' }]));
    this._save(); return rows.length;
  }
  // הוראה בזמן אמת: אותו חישוב כמו jit_brief בשרת, על נתוני ההדגמה
  async jitBrief(cid, num, limit = 3) {
    if (!this._staff()) throw new Error('not_allowed');
    const people = (await this.cohortOverview(cid)).filter(p => !p.disabled && p.activated_at);
    const res = new Set(people.map(p => p.id));
    const ev = (await this.getEvents({ num, kinds: ['q'] })).filter(e => res.has(e.user_id) && e.data?.att === 'session')
      .sort((a, b) => (a.at < b.at ? -1 : 1));
    const first = new Map();
    for (const e of ev) { const k = e.user_id + '|' + e.part; if (!first.has(k)) first.set(k, e); }
    const st = {};
    for (const e of first.values()) {
      const x = (st[e.part] ??= { question_id: e.part, n: 0, ok: 0, cw: 0, dist: [0, 0, 0, 0] });
      x.n++; if (e.data.ok) x.ok++; else if (e.data.conf === 2) x.cw++; x.dist[e.data.choice]++;
    }
    const all = await this._all();
    const items = Object.values(st).filter(x => x.n >= 3 && x.ok / x.n < 0.8 && all[x.question_id])
      .map(x => ({ ...x, score: 1 - x.ok / x.n + 0.5 * x.cw / x.n })).sort((a, b) => b.score - a.score).slice(0, limit)
      .map(({ score, ...x }) => { const q = all[x.question_id]; return { ...x, stem: q.stem, options: q.options, map_topic: q.mapTopic, source: q.source,
        correct: q.correct, explanation: q.explanation, distractor_rationale: q.distractorRationale || {} }; });
    return { residents: res.size, answered: new Set([...first.values()].map(e => e.user_id)).size, items };
  }

  // מצגת השיעור בהדגמה: אותו חישוב כמו בשרת, על נתוני השימוש של ההדגמה
  async _deckStats(cid, num) {
    const people = (await this.cohortOverview(cid)).filter(p => !p.disabled && p.activated_at);
    const res = new Set(people.map(p => p.id));
    const ev = (await this.getEvents({ num, kinds: ['q'] })).filter(e => res.has(e.user_id) && e.data?.att === 'session').sort((a, b) => (a.at < b.at ? -1 : 1));
    const first = new Map();
    for (const e of ev) { const k = e.user_id + '|' + e.part; if (!first.has(k)) first.set(k, e); }
    const st = {}, per = {};
    for (const e of first.values()) {
      const x = (st[e.part] ??= { n: 0, ok: 0, cw: 0, dist: [0, 0, 0, 0] });
      x.n++; if (e.data.ok) x.ok++; else if (e.data.conf === 2) x.cw++; x.dist[e.data.choice]++;
      per[e.user_id] = (per[e.user_id] || 0) + 1;
    }
    const rd = {};
    for (const e of await this.getEvents({ num, kinds: ['read'] })) if (res.has(e.user_id)) (rd[e.user_id] ||= new Set()).add(e.part);
    const ans = Object.keys(per).filter(u => per[u] >= 5), rdu = Object.keys(rd).filter(u => rd[u].size >= 3);
    return { residents: res.size, answered: ans.length, readers: rdu.length, active: new Set([...ans, ...rdu]).size, st };
  }
  async lessonCandidates(cid, num) {
    if (!this._staff()) throw new Error('not_allowed');
    const { residents, answered, readers, active, st } = await this._deckStats(cid, num);
    const need = Math.max(Math.min(3, residents), Math.ceil(residents * 0.5), 1);
    const all = Object.values(await this._all()).filter(q => q.session === num);
    const score = x => x.n ? (1 - x.ok / x.n) + 0.5 * x.cw / x.n : -1;
    const items = all.map(q => ({ question_id: q.id, ord: q.ord, map_topic: q.mapTopic, stem: q.stem, options: q.options, correct: q.correct, ...(st[q.id] || { n: 0, ok: 0, cw: 0, dist: [0, 0, 0, 0] }) }))
      .sort((a, b) => ((a.n >= 3) === (b.n >= 3) ? score(b) - score(a) || a.ord - b.ord : a.n >= 3 ? -1 : 1));
    const nq = items.filter(x => x.n >= 3).length;
    const d = this.s.decks?.[num];
    return { residents, answered, readers, active, need, questions_with_data: nq, ready: residents > 0 && active >= need && (nq >= 3 || readers >= need), items,
      deck: d ? { created_at: d.created_at, shared: d.shared, ids: d.items.map(x => x.question_id), reading: d.reading || [], answered: d.answered, readers: d.readers } : null };
  }
  async saveLessonDeck(cid, num, ids, reading = []) {
    const c = await this.lessonCandidates(cid, num);
    if (!c.ready) throw new Error('not_ready');
    const by = Object.fromEntries(c.items.map(x => [x.question_id, x]));
    const items = ids.filter(id => by[id]).map(id => { const { question_id, n, ok, cw, dist } = by[id]; return { question_id, n, ok, cw, dist }; });
    const rd = reading.slice(0, 8).map(({ part, block, ratio, back, revisit, readers, question_id }) => ({ part, block, ratio, back, revisit, readers, question_id: by[question_id] ? question_id : null }));
    (this.s.decks ||= {})[num] = { items, reading: rd, residents: c.residents, answered: c.answered, readers: c.readers, shared: this.s.decks?.[num]?.shared || false, created_at: new Date().toISOString() };
    this._save(); return { count: items.length };
  }
  async shareLessonDeck(cid, num, on) { const d = this.s.decks?.[num]; if (!d) throw new Error('no_deck'); d.shared = !!on; this._save(); return d.shared; }
  async getLessonDeck(num) {
    const d = this.s.decks?.[num]; if (!d || (!this._staff() && !d.shared)) return null;
    const all = await this._all();
    return { ...d, items: d.items.map(x => { const q = all[x.question_id]; return { ...x, stem: q.stem, options: q.options, map_topic: q.mapTopic, source: q.source,
      correct: q.correct, explanation: q.explanation, distractor_rationale: q.distractorRationale || {}, quote: q.quote || null, solution: q.solution || null }; }) };
  }
  async cohortOverview() {
    const people = DEMO_PEOPLE.map(([n, e, last, acc], i) => ({ id: 'p' + i, full_name: n, email: e, disabled: false, invited_at: new Date(Date.now() - 20 * DAY).toISOString(),
      activated_at: last == null ? null : new Date(Date.now() - 18 * DAY).toISOString(),
      last_seen_at: last == null ? null : new Date(Date.now() - last * DAY).toISOString(),
      answered: acc ? 40 + i * 7 : 0, correct: acc ? Math.round((40 + i * 7) * acc / 100) : 0,
      last_practice: last == null || !acc ? null : new Date(Date.now() - last * DAY).toISOString(), exams: [], overrides: [], exam_time_pct: this.s.examTime?.['p' + i] || 100 }));
    return people;
  }
  async cohortTopicStats() {
    const map = await this.getMapTopics();
    return map.slice(0, 12).map((t, i) => ({ map_topic: t.num, answered: 30 + i * 3, correct: Math.round((30 + i * 3) * (0.48 + (i % 5) * 0.09)) }));
  }
  async cohortTopWrong() {
    const all = Object.values(await this._all()).filter(q => q.session === 1).slice(0, 5);
    return all.map((q, i) => ({ question_id: q.id, stem: q.stem, map_topic: q.mapTopic, session: 1, exam: null, answered: 5, wrong: 4 - (i % 3) }));
  }
  async createCohort(name) { return { id: 'demo2', name }; }
  // הדגמה בלבד: חיפוש מילים פשוט, בלי מודל. מחזיר את הפסקאות המתאימות ביותר כציטוט.
  async ask({ question, num }) {
    if (this.s.user?.is_demo) {
      if (this.s.askedDemo) throw Object.assign(new Error('demo_limit'), { code: 'demo_limit' });
      this.s.askedDemo = true; this._save();
    }
    const q = terms(question);
    const sess = (await this.getSessions()).filter(s => s.accessible && (num == null || s.num === num));
    const hits = [];
    for (const s of sess) {
      const r = await this.getSessionReading(s.num);
      for (const p of r?.parts || []) (p.blocks || []).forEach((b, i) => {
        const t = fullText(b); if (!t || b.type === 'h') return;
        const words = terms(t + ' ' + p.title);
        const score = q.filter(w => words.some(x => x.includes(w) || w.includes(x))).length / (q.length || 1);
        if (score > 0.34) hits.push({ score, text: t, src: { num: s.num, part: p.id, b: i, partTitle: p.title, session: s.title } });
      });
    }
    hits.sort((a, b) => b.score - a.score);
    const top = hits.slice(0, 3);
    if (!top.length) return { answer: num != null ? 'לא מצאתי את זה בחומר של המפגש הזה.' : 'לא מצאתי את זה בחומר של התוכנית.', sources: [], remaining: null, demo: true };
    const cut = t => t.length > 260 ? t.slice(0, 260).replace(/\s\S*$/, '') + '…' : t;
    return { answer: top.map((h, i) => `${cut(h.text)} [${i + 1}]`).join('\n\n'), sources: top.map(h => h.src), remaining: null, demo: true };
  }
  async verifyLink() {}
  // איפוס סיסמה בהדגמה: הסיסמה הזמנית היא תמיד Temp2345abcd
  async resetRequest() { return { ok: true }; }
  async resetVerify(email, code) { return code === 'Temp2345abcd'; }
  async resetComplete(email, code, password) {
    if (code !== 'Temp2345abcd') throw Object.assign(new Error('invalid_code'), { code: 'invalid_code' });
    await this.signIn(email, password);
  }
  async lecturers() { return [{ id: 'demo-user', full_name: this.s.user?.full_name, email: this.s.user?.email, role: this.role, activated_at: new Date().toISOString() }, { id: 'demo-lec2', full_name: 'ד"ר מרצה לדוגמה', email: 'lecturer2@example.com', role: 'lecturer', activated_at: null }]; }
  async cohortLecturers() { return [{ cohort_id: 'demo', lecturer_id: 'demo-user' }]; }
  async assignLecturer() {}
  async myData() {
    const u = this.s.user || {};
    return { exported_at: new Date().toISOString(), profile: { full_name: u.full_name, email: u.email, role: u.role },
      attempts: Object.values(this.s.attempts).map(({ question_ids, ...a }) => a),
      answers: Object.entries(this.s.answers).flatMap(([aid, m]) => Object.entries(m).map(([qid, x]) => ({ question_id: qid, ...x }))),
      review_queue: Object.entries(this.s.review || {}).map(([qid, r]) => ({ question_id: qid, ...r })),
      reading_progress: Object.entries(this.s.reading || {}).flatMap(([num, parts]) => parts.map(part => ({ session: Number(num), part }))),
      bookmarks: this.s.bookmarks, usage_events: (this.s.events || []).filter(e => e.user_id === 'demo-user'),
      ask_questions: [], requests: this.s.delReq ? [this.s.delReq] : [] };
  }
  async myDeletionRequest() { return this.s.delReq?.status === 'open' ? this.s.delReq : null; }
  async requestDeletion() { this.s.delReq ||= { kind: 'delete', status: 'open', created_at: new Date().toISOString() }; this.s.delReq.status = 'open'; this._save(); return this.s.delReq; }
  async cancelDeletion() { if (this.s.delReq) this.s.delReq.status = 'cancelled'; this._save(); }
  async setExamTime(userId, pct) { (this.s.examTime ||= {})[userId] = pct; this._save(); return pct; }
  async manage(action, payload) {
    const link = () => `${location.origin}${location.pathname}#demo-link-${uid()}`;
    const exp = new Date(Date.now() + DAY).toISOString();
    if (action === 'invite') return { email: payload.email, user_id: uid(), link: link(), expires_at: exp, full_name: payload.full_name };
    if (action === 'invite_bulk') return { results: payload.rows.map(r => ({ ...r, user_id: uid(), link: link(), expires_at: exp })) };
    if (action === 'reset_link') return { link: link(), expires_at: exp };
    return { ok: true };
  }
}
