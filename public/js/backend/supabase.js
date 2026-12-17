// חיבור ל-Supabase: התחברות, תוכן, מנוע המבחנים וניהול.
// כל בדיקת תשובה נעשית בשרת (פונקציות RPC); התשובות הנכונות לא מגיעות לדפדפן מראש.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export class SupabaseBackend {
  constructor({ supabaseUrl, supabaseAnonKey }) {
    this.url = supabaseUrl.replace(/\/$/, '');
    this.sb = createClient(this.url, supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
    });
    this.demo = false;
    this.cache = {};
    this.key = supabaseAnonKey;
    this.sb.auth.onAuthStateChange((_e, sess) => { this._token = sess?.access_token || null; });
  }
  // קריאה לפונקציית שרת עם האסימון של המשתמש המחובר במפורש (אחרי רענון אם פג), ולא עם המפתח הציבורי
  async _invoke(name, opts) {
    let { data } = await this.sb.auth.getSession();
    let token = data.session?.access_token;
    if (data.session && data.session.expires_at && data.session.expires_at * 1000 < Date.now() + 60000) {
      const r = await this.sb.auth.refreshSession(); token = r.data.session?.access_token || token;
    }
    return this.sb.functions.invoke(name, token ? { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } } : opts);
  }
  async _rpc(fn, args = {}) {
    const { data, error } = await this.sb.rpc(fn, args);
    if (error) throw normalize(error);
    return data;
  }
  async _sel(q) {
    const { data, error } = await q;
    if (error) throw normalize(error);
    return data;
  }

  // ---------- התחברות ----------
  async getSession() {
    const { data } = await this.sb.auth.getSession();
    const user = data.session?.user;
    if (!user) return null;
    const { data: profile } = await this.sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (!profile || profile.disabled) return { user, profile: null, disabled: !!profile?.disabled };
    return { user, profile };
  }
  async signIn(email, password) {
    const { error } = await this.sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw normalize(error);
  }
  async signOut() { await this.sb.auth.signOut(); this.cache = {}; }
  // התנסות: כניסה אנונימית, ואז הכנת "מתמחה לדוגמה" בשרת (קריאה חלקית ותשובות אקראיות)
  async startDemo() {
    const { error } = await this.sb.auth.signInAnonymously();
    if (error) throw normalize(error);
    try { await this._rpc('start_demo'); }
    catch (e) { await this.sb.auth.signOut().catch(() => {}); throw e; }   // לא משאירים משתמש אנונימי חצי מוכן
  }
  // קישור הזמנה או איפוס שנשלח דרך #/welcome: מנצלים את הקוד החד-פעמי רק עכשיו, בלחיצה
  async verifyLink(token_hash, type) {
    const { error } = await this.sb.auth.verifyOtp({ token_hash, type });
    if (error) throw normalize(error);
  }
  async setPassword(password) {
    const { error } = await this.sb.auth.updateUser({ password });
    if (error) throw normalize(error);
    await this._rpc('mark_activated');
  }
  onAuth(cb) { this.sb.auth.onAuthStateChange((event) => cb(event)); }
  touch() { return this._rpc('touch').catch(() => {}); }
  loadContent(p) { return this._rpc('admin_load_content', { p }); }

  // ---------- מדידת שימוש ----------
  // נשלח ישירות ל-REST כדי שאפשר יהיה לשלוח גם ברגע סגירת הדף (keepalive)
  async logEvents(rows, { keepalive = false } = {}) {
    const token = this._token || (await this.sb.auth.getSession()).data.session?.access_token;
    if (!token) throw new Error('no_session');
    const r = await fetch(`${this.url}/rest/v1/events`, {
      method: 'POST', keepalive,
      headers: { apikey: this.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(rows),
    });
    if (!r.ok) throw new Error('events_' + r.status);
  }
  async getEvents({ num = null, kinds = null, user = null, since = null } = {}) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      let q = this.sb.from('events').select('user_id,kind,num,part,data,at').order('id').range(from, from + 999);
      if (num != null) q = q.eq('num', num);
      if (kinds) q = q.in('kind', kinds);
      if (user) q = q.eq('user_id', user);
      if (since) q = q.gte('at', since);
      const rows = await this._sel(q);
      out.push(...rows);
      if (rows.length < 1000 || out.length >= 80000) break;
    }
    return out;
  }
  // נתוני השימוש של מחזור בקריאה אחת (פונקציה בשרת), עם מטמון קצר כדי שמעבר בין תצוגות יהיה מיידי.
  // אם הפונקציה עוד לא קיימת בשרת (schema ישן): חוזרים לקריאה הישנה, בדפים.
  async getCohortEvents(cid, { num = null, kinds = null, since = null, fresh = false } = {}) {
    const key = JSON.stringify([cid, num, kinds, since]);
    const c = (this._evCache ||= {})[key];
    if (!fresh && c && Date.now() - c.at < 180000) return c.data;
    let data;
    try { data = await this._rpc('cohort_events', { p_cohort: cid, p_num: num, p_kinds: kinds, p_since: since }); }
    catch (e) {
      if (!/cohort_events|PGRST202|function/i.test(`${e.code} ${e.message}`)) throw e;
      data = await this.getEvents({ num, kinds, since });
    }
    this._evCache[key] = { at: Date.now(), data };
    return data;
  }
  // ---------- תזכורות במייל ----------
  async getNotifyPrefs() { return (await this._sel(this.sb.from('notify_prefs').select('email_on, hour').eq('user_id', this.uid)))[0] || { email_on: true, hour: 19 }; }
  setNotifyPrefs(on, hour) { return this._rpc('set_notify_prefs', { p_on: on, p_hour: hour }); }
  async getCohortNotify(cid) { return (await this._sel(this.sb.from('cohort_notify').select('*').eq('cohort_id', cid)))[0] || { mode: 'off', start_num: 2, lecturer_digest: true, live_mode: null }; }
  setCohortNotify(cid, mode, start, digest, live = null) { return this._rpc('set_cohort_notify', { p_cohort: cid, p_mode: mode, p_start: start, p_digest: digest, p_live: live || '' }); }
  getEmailLog(cid) { return this._sel(this.sb.from('email_log').select('id, user_id, kind, num, day, topics, subject, status, detail, created_at').eq('cohort_id', cid).order('created_at', { ascending: false }).limit(80)); }
  async getSentEmails() {
    const rows = await this._sel(this.sb.from('email_log').select('id, user_id, kind, subject, status, detail, created_at').in('status', ['sent', 'failed']).order('created_at', { ascending: false }).limit(200));
    const ids = [...new Set(rows.map(r => r.user_id).filter(Boolean))];
    const ppl = ids.length ? await this._sel(this.sb.from('profiles').select('id, full_name, email').in('id', ids)) : [];
    const by = Object.fromEntries(ppl.map(p => [p.id, p]));
    return rows.map(r => ({ ...r, name: by[r.user_id]?.full_name || '', email: by[r.user_id]?.email || '' }));
  }
  async getEmailHtml(id) { return (await this._sel(this.sb.from('email_log').select('html').eq('id', id)))[0]?.html || ''; }
  async reminders(action, cid, payload = {}) {
    const { data, error } = await this._invoke('reminders', { body: { action, cohort: cid, ...payload } });
    if (error) {
      let detail = null;
      try { detail = await error.context?.json?.(); } catch { /* ignore */ }
      const st = error.context?.status;
      const code = detail?.error || (st === 404 ? 'not_configured' : st === 401 ? 'jwt_on' : st ? 'http_' + st : 'network');
      throw Object.assign(new Error(detail?.detail || code), { code, detail });
    }
    return data;
  }
  // איפוס סיסמה עצמי (פונקציית השרת password-reset, בלי התחברות)
  async _reset(action, payload) {
    const { data, error } = await this.sb.functions.invoke('password-reset', { body: { action, ...payload } });
    if (error) {
      let detail = null;
      try { detail = await error.context?.json?.(); } catch { /* ignore */ }
      const st = error.context?.status;
      const code = detail?.error || (st === 404 ? 'not_configured' : st ? 'http_' + st : 'network');
      throw Object.assign(new Error(code), { code, detail });
    }
    return data;
  }
  resetRequest(email) { return this._reset('request', { email: email.trim().toLowerCase() }); }
  async resetVerify(email, code) { try { return !!(await this._reset('verify', { email: email.trim().toLowerCase(), code })).ok; } catch { return false; } }
  async resetComplete(email, code, password) {
    await this._reset('complete', { email: email.trim().toLowerCase(), code, password });
    await this.signIn(email, password);
    await this._rpc('mark_activated').catch(() => {});
  }
  ackPrivacy() { return this._rpc('ack_privacy'); }
  async mfaStatus() {
    const { data } = await this.sb.auth.mfa.listFactors();
    return data?.totp?.filter(f => f.status === 'verified') ?? [];
  }
  async mfaEnroll() {
    const { data, error } = await this.sb.auth.mfa.enroll({ factorType: 'totp' });
    if (error) throw normalize(error);
    return data; // { id, totp: { qr_code, secret } }
  }
  async mfaVerify(factorId, code) {
    const { data: ch, error: e1 } = await this.sb.auth.mfa.challenge({ factorId });
    if (e1) throw normalize(e1);
    const { error } = await this.sb.auth.mfa.verify({ factorId, challengeId: ch.id, code });
    if (error) throw normalize(error);
  }
  async mfaNeeded() {
    const { data } = await this.sb.auth.mfa.getAuthenticatorAssuranceLevel();
    return data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
  }

  // ---------- תוכן ----------
  async getMapTopics() { return this.cache.map ??= await this._sel(this.sb.from('map_topics').select('*').order('num')); }
  async getSessions() {
    const [rows, overrides] = await Promise.all([
      this._sel(this.sb.from('sessions').select('*').order('num')),
      this._sel(this.sb.from('access_overrides').select('*').eq('kind', 'session')).catch(() => []),
    ]);
    const staff = this.role === 'admin' || this.role === 'lecturer';
    const mine = new Set(overrides.filter(o => o.user_id === this.uid).map(o => o.ref));
    const sched = await this._schedule(this._cohortForSchedule());
    return rows.map(r => ({ ...r, ...sched[r.num], accessible: staff || r.is_open || mine.has(r.num) }));
  }
  // לוח המפגשים של המחזור: התאריך של המחזור גובר על התאריך הכללי של התוכנית
  _cohortForSchedule() { return this.role === 'resident' ? this.cohortId : localStorage.getItem('stagea-cohort'); }
  async _schedule(cid) {
    if (!cid) return {};
    const rows = await this._sel(this.sb.from('cohort_schedule').select('*').eq('cohort_id', cid)).catch(() => []);
    return Object.fromEntries(rows.map(x => [x.num, { date: x.day, start_time: x.start_time.slice(0, 5), end_time: x.end_time.slice(0, 5), location: x.location, note: x.note, remind: x.remind_before ?? 30, remindNote: x.remind_note || '' }]));
  }
  async getCohort(cid) {
    return this._sel(this.sb.from('cohorts').select('id, name, meet_weekday, meet_start, meet_end, meet_location, cal_token').eq('id', cid).maybeSingle());
  }
  async getCohortSchedule(cid) { return this._schedule(cid); }
  myData() { return this._rpc('my_data'); }
  async myDeletionRequest() { return (await this._sel(this.sb.from('data_requests').select('status, created_at').eq('user_id', this.uid).eq('status', 'open')))[0] || null; }
  requestDeletion(note = '') { return this._rpc('request_deletion', { p_note: note }); }
  cancelDeletion() { return this._rpc('cancel_deletion_request'); }
  setExamTime(userId, pct) { return this._rpc('set_exam_time', { p_user: userId, p_pct: pct }); }
  // ---------- מצגת השיעור ----------
  lessonCandidates(cid, num) { return this._rpc('lesson_deck_candidates', { p_cohort: cid, p_num: num }); }
  saveLessonDeck(cid, num, ids, reading = []) { return this._rpc('save_lesson_deck', { p_cohort: cid, p_num: num, p_ids: ids, p_reading: reading }); }
  shareLessonDeck(cid, num, on) { return this._rpc('set_lesson_deck_shared', { p_cohort: cid, p_num: num, p_shared: !!on }); }
  async getLessonDeck(num) {
    const cid = this.role === 'resident' ? null : await this.recordingCohort();
    return this._rpc('get_lesson_deck', { p_num: num, p_cohort: cid });
  }
  jitBrief(cid, num, limit = 3) { return this._rpc('jit_brief', { p_cohort: cid, p_num: num, p_limit: limit }); }
  // ---------- הקלטות של מפגשים ----------
  async recordingCohort() {
    if (this.role === 'resident') return this.cohortId || null;
    return localStorage.getItem('stagea-cohort') || (await this.cohorts())[0]?.id || null;
  }
  async getRecordings(num) {
    const cid = await this.recordingCohort(); if (!cid) return [];
    return this._sel(this.sb.from('session_recordings').select('*').eq('cohort_id', cid).eq('num', num).order('created_at'));
  }
  async addRecordingLink(num, title, url) {
    const cid = await this.recordingCohort();
    return this._sel(this.sb.from('session_recordings').insert({ cohort_id: cid, num, title, url }));
  }
  // העלאה ישירה לדלי הפרטי, עם התקדמות. קובץ גדול מהמותר בתוכנית נדחה בשרת (413).
  async uploadRecording(num, title, file, onProgress = () => {}) {
    const cid = await this.recordingCohort();
    const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'mp4';
    const path = `${cid}/${num}/${crypto.randomUUID()}.${ext}`;
    const token = (await this.sb.auth.getSession()).data.session?.access_token;
    await new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', `${this.url}/storage/v1/object/recordings/${path}`);
      x.setRequestHeader('Authorization', `Bearer ${token}`); x.setRequestHeader('apikey', this.key);
      x.setRequestHeader('Content-Type', file.type || 'video/mp4'); x.setRequestHeader('x-upsert', 'false');
      x.upload.onprogress = e => e.lengthComputable && onProgress(e.loaded / e.total);
      x.onload = () => (x.status < 300 ? resolve() : reject(new Error(x.status === 413 || /size/i.test(x.responseText) ? 'too_large' : 'upload_' + x.status)));
      x.onerror = () => reject(new Error('network'));
      x.send(file);
    });
    try { await this._sel(this.sb.from('session_recordings').insert({ cohort_id: cid, num, title, path, size_bytes: file.size })); }
    catch (e) { await this.sb.storage.from('recordings').remove([path]).catch(() => {}); throw e; }
  }
  async recordingUrl(rec) {
    if (rec.url) return rec.url;
    const { data, error } = await this.sb.storage.from('recordings').createSignedUrl(rec.path, 4 * 3600);
    if (error) throw normalize(error);
    return data.signedUrl;
  }
  async deleteRecording(rec) {
    if (rec.path) await this.sb.storage.from('recordings').remove([rec.path]);
    return this._sel(this.sb.from('session_recordings').delete().eq('id', rec.id));
  }
  // ---------- קבצים משותפים של המחזור ----------
  async getFiles() {
    const cid = await this.recordingCohort(); if (!cid) return { cid: null, files: [], url: null };
    const [files, url] = await Promise.all([
      this._sel(this.sb.from('cohort_files').select('id, num, name, size_bytes, mime, created_by, created_at, path').eq('cohort_id', cid).order('created_at', { ascending: false })),
      this._rpc('cohort_files_url', { p_cohort: cid }).catch(() => null)]);
    const ids = [...new Set(files.map(f => f.created_by))];
    const ppl = ids.length ? await this._sel(this.sb.from('profiles').select('id, full_name').in('id', ids)).catch(() => []) : [];
    const by = Object.fromEntries(ppl.map(p => [p.id, p.full_name]));
    return { cid, url, files: files.map(f => ({ ...f, by: by[f.created_by] || '', mine: f.created_by === this.uid })) };
  }
  async setFilesUrl(url) { return this._rpc('set_cohort_files_url', { p_cohort: await this.recordingCohort(), p_url: url }); }
  async uploadFile(file, num, onProgress = () => {}) {
    const cid = await this.recordingCohort();
    const ext = (file.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6);
    const path = `${cid}/files/${crypto.randomUUID()}${ext ? '.' + ext : ''}`;
    const token = (await this.sb.auth.getSession()).data.session?.access_token;
    await new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', `${this.url}/storage/v1/object/cohort-files/${path}`);
      x.setRequestHeader('Authorization', `Bearer ${token}`); x.setRequestHeader('apikey', this.key);
      x.setRequestHeader('Content-Type', file.type || 'application/octet-stream'); x.setRequestHeader('x-upsert', 'false');
      x.upload.onprogress = e => e.lengthComputable && onProgress(e.loaded / e.total);
      x.onload = () => (x.status < 300 ? resolve() : reject(new Error(x.status === 413 || /size/i.test(x.responseText) ? 'too_large' : 'upload_' + x.status)));
      x.onerror = () => reject(new Error('network'));
      x.send(file);
    });
    try { await this._sel(this.sb.from('cohort_files').insert({ cohort_id: cid, num: num || null, name: file.name.slice(0, 200), path, size_bytes: file.size, mime: file.type || '' })); }
    catch (e) { await this.sb.storage.from('cohort-files').remove([path]).catch(() => {}); throw e; }
  }
  async fileUrl(f) {
    const { data, error } = await this.sb.storage.from('cohort-files').createSignedUrl(f.path, 3600, { download: f.name });
    if (error) throw normalize(error);
    return data.signedUrl;
  }
  async deleteFile(f) {
    await this.sb.storage.from('cohort-files').remove([f.path]).catch(() => {});
    return this._sel(this.sb.from('cohort_files').delete().eq('id', f.id));
  }
  saveCohortSchedule(cid, settings, rows) { return this._rpc('save_cohort_schedule', { p_cohort: cid, p_settings: settings, p_rows: rows }); }
  async getSessionContent(num) {
    const row = await this._sel(this.sb.from('session_content').select('learn, discussion').eq('num', num).maybeSingle());
    return row;
  }
  async getSessionReading(num) {
    const k = 'reading' + num;
    if (this.cache[k] !== undefined) return this.cache[k];
    const row = await this._sel(this.sb.from('session_content').select('reading').eq('num', num).maybeSingle());
    return (this.cache[k] = row?.reading?.parts?.length ? row.reading : null);
  }
  async getReadingProgress(num) {
    const rows = await this._sel(this.sb.from('reading_progress').select('part').eq('num', num).eq('user_id', this.uid));
    return new Set(rows.map(r => r.part));
  }
  async setReadingPart(num, part, on) {
    if (on) await this._sel(this.sb.from('reading_progress').upsert({ user_id: this.uid, num, part }, { onConflict: 'user_id,num,part', ignoreDuplicates: true }));
    else await this._sel(this.sb.from('reading_progress').delete().eq('user_id', this.uid).eq('num', num).eq('part', part));
  }
  async getSessionLecturer(num) {
    const row = await this._sel(this.sb.from('session_lecturer').select('lecturer').eq('num', num).maybeSingle());
    return row?.lecturer ?? null;
  }
  async getExams() {
    const [rows, overrides] = await Promise.all([
      this._sel(this.sb.from('exams').select('*').order('num')),
      this._sel(this.sb.from('access_overrides').select('*').eq('kind', 'exam')).catch(() => []),
    ]);
    const staff = this.role === 'admin' || this.role === 'lecturer';
    const mine = new Set(overrides.filter(o => o.user_id === this.uid).map(o => o.ref));
    return rows.map(r => ({ ...r, accessible: staff || r.is_open || mine.has(r.num) }));
  }
  async getGlossary() { return this.cache.glossary ??= await this._sel(this.sb.from('glossary').select('*').order('term_he')); }
  async getQuestions(ids) {
    if (!ids.length) return {};
    const out = {};
    for (let i = 0; i < ids.length; i += 150) {
      const rows = await this._sel(this.sb.from('questions')
        .select('id, session, exam, ord, map_topic, difficulty, stem, options, source, verify').in('id', ids.slice(i, i + 150)));
      rows.forEach(r => out[r.id] = r);
    }
    return out;
  }
  async listQuestions() {
    return this._sel(this.sb.from('questions').select('id, session, exam, ord, map_topic, difficulty, stem, options, source, verify')
      .order('session').order('ord'));
  }
  async myWrongIds() {
    const rows = await this._sel(this.sb.from('answers').select('question_id, attempts!inner(user_id)')
      .eq('is_correct', false).eq('attempts.user_id', this.uid));
    return new Set(rows.map(r => r.question_id));
  }
  async listBookmarks() { return new Set((await this._sel(this.sb.from('bookmarks').select('question_id'))).map(r => r.question_id)); }
  async toggleBookmark(qid, on) {
    if (on) await this._sel(this.sb.from('bookmarks').insert({ user_id: this.uid, question_id: qid }));
    else await this._sel(this.sb.from('bookmarks').delete().eq('question_id', qid).eq('user_id', this.uid));
  }

  // ---------- מנוע המבחנים ----------
  startAttempt(kind, ref = null, opts = {}) {
    return this._rpc('start_attempt', { p_kind: kind, p_ref: ref, p_count: opts.count ?? 20, p_topics: opts.topics ?? null, p_question_ids: opts.ids ?? null });
  }
  getAttemptState(id) { return this._rpc('get_attempt_state', { p_attempt: id }); }
  answer(attemptId, qid, choice, { flagged = null, index = null, confidence = null } = {}) {
    return this._rpc('answer_question', { p_attempt: attemptId, p_qid: qid, p_choice: choice, p_flagged: flagged, p_index: index, p_confidence: confidence });
  }
  flag(attemptId, qid, flagged) { return this._rpc('flag_question', { p_attempt: attemptId, p_qid: qid, p_flagged: flagged }); }
  submit(attemptId) { return this._rpc('submit_attempt', { p_attempt: attemptId }); }
  review(attemptId) { return this._rpc('get_attempt_review', { p_attempt: attemptId }); }
  summary() { return this._rpc('my_summary'); }
  topicStats() { return this._rpc('my_topic_stats'); }

  // ---------- מרצה ומנהל ----------
  setOpen(kind, ref, open) { return this._rpc('set_open', { p_kind: kind, p_ref: ref, p_open: open }); }
  setOverride(userId, kind, ref, on) { return this._rpc('set_override', { p_user: userId, p_kind: kind, p_ref: ref, p_on: on }); }
  async cohorts() { return this._sel(this.sb.from('cohorts').select('*').eq('is_demo', false).order('created_at')); }
  cohortOverview(cid) { return this._rpc('cohort_overview', { p_cohort: cid }); }
  cohortTopicStats(cid) { return this._rpc('cohort_topic_stats', { p_cohort: cid }); }
  cohortTopWrong(cid, limit = 20) { return this._rpc('cohort_top_wrong', { p_cohort: cid, p_limit: limit }); }
  async createCohort(name) { return this._sel(this.sb.from('cohorts').insert({ name }).select().single()); }
  async lecturers() { return this._sel(this.sb.from('profiles').select('id, full_name, email, role, disabled, activated_at').in('role', ['lecturer', 'admin'])); }
  async cohortLecturers() { return this._sel(this.sb.from('cohort_lecturers').select('*')); }
  async assignLecturer(cohortId, lecturerId, on) {
    if (on) return this._sel(this.sb.from('cohort_lecturers').insert({ cohort_id: cohortId, lecturer_id: lecturerId }));
    return this._sel(this.sb.from('cohort_lecturers').delete().eq('cohort_id', cohortId).eq('lecturer_id', lecturerId));
  }
  async ask({ question, num = null, history = [] }) {
    const { data, error } = await this._invoke('ask', { body: { question, num, history, device: deviceId() } });
    if (error) {
      let detail = null;
      try { detail = await error.context?.json?.(); } catch { /* ignore */ }
      throw Object.assign(new Error(detail?.error || error.message), { code: detail?.error || (error.context?.status === 404 ? 'not_configured' : 'network'), detail });
    }
    return data;
  }
  // שיעור מקוון (Daily) דרך פונקציית השרת live
  async live(action, payload = {}) {
    const cohort = this.role === 'resident' ? undefined : await this.recordingCohort();
    const { data, error } = await this._invoke('live', { body: { action, cohort, ...payload } });
    if (error) {
      let detail = null;
      try { detail = await error.context?.json?.(); } catch { /* ignore */ }
      const code = detail?.error || (error.context?.status === 404 ? 'not_configured' : 'network');
      throw Object.assign(new Error(code), { code });
    }
    return data;
  }
  liveJoin(num) { return this.live('join', { num }); }
  liveUsage() { return this.live('usage'); }
  async setLiveLimits(v) { return this._sel(this.sb.from('live_limits').update({ ...v, updated_at: new Date().toISOString() }).eq('id', true)); }
  async liveRecordings(num) { return (await this.live('recordings', { num })).recordings || []; }
  liveDeleteRecording(num, id) { return this.live('delete_recording', { num, id }); }
  async manage(action, payload = {}) {
    const { data, error } = await this._invoke('manage-users', { body: { action, ...payload } });
    if (error) {
      let detail = null;
      try { detail = await error.context?.json?.(); } catch { /* ignore */ }
      throw Object.assign(new Error(detail?.error || error.message), { code: detail?.error, detail });
    }
    return data;
  }
}

// מזהה מכשיר אקראי, לצורך מגבלת השאלה האחת בהתנסות בלבד
export function deviceId() {
  try {
    let d = localStorage.getItem('stagea-device');
    if (!d) { d = crypto.randomUUID(); localStorage.setItem('stagea-device', d); }
    return d;
  } catch { return null; }
}

function normalize(e) {
  const err = new Error(e.message || 'error');
  err.code = e.code || e.message;
  return err;
}
