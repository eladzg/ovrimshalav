// חישובי ניתוח השימוש. פונקציות טהורות: מקבלות אירועים ותוכן, מחזירות מספרים.
// משמשות גם את הלוח האישי, גם את לוח הצוות וגם את התדריך למרצה.
const WPM = 130;
export const MIN_READERS = 3;   // מתחת לזה לא מדרגים פסקה או שאלה

export const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const by = (arr, f) => arr.reduce((m, x) => ((m[f(x)] ??= []).push(x), m), {});

export function blockText(b) {
  const raw = b.text || b.q || b.title || b.caption || b.law || (b.items || []).map(i => i.front || i.text || i).join(' · ') || (b.a ? `${b.a.title} / ${b.b.title}` : '') || (b.steps || []).filter(x => typeof x === 'string').join(' ← ');
  return String(raw).replace(/\*\*|__|==/g, '').replace(/\s+/g, ' ').trim();
}
export const blockWords = b => Math.max(8, JSON.stringify(b).replace(/"[a-z]+":/gi, ' ').split(/\s+/).length * 0.8);
const expSec = b => Math.max(5, blockWords(b) / WPM * 60);

// סכימת אירועי קריאה לכל משתמש וחלק
function readAgg(events) {
  const m = {};
  for (const e of events) {
    if (e.kind !== 'read') continue;
    const k = e.user_id + '|' + e.part;
    const x = (m[k] ??= { user: e.user_id, part: e.part, sec: 0, blocks: {}, back: {}, depth: -1, n: e.data.n || 0, visits: new Set(), last: e.at });
    x.sec += e.data.sec || 0;
    for (const [i, s] of Object.entries(e.data.blocks || {})) x.blocks[i] = (x.blocks[i] || 0) + s;
    for (const [i, s] of Object.entries(e.data.back || {})) x.back[i] = (x.back[i] || 0) + s;
    x.depth = Math.max(x.depth, e.data.depth ?? -1);
    if (e.data.v) x.visits.add(e.data.v);
    if (e.at > x.last) x.last = e.at;
  }
  return Object.values(m);
}
const fullyRead = x => x.n && x.depth >= x.n - 2;

// מהירות קריאה אישית: יחס בין הזמן בפועל לזמן הצפוי, בחלקים שנקראו עד הסוף
function speedFactors(agg, partsById) {
  const f = {};
  for (const [u, rows] of Object.entries(by(agg, x => x.user))) {
    let s = 0, e = 0;
    rows.forEach(x => { const p = partsById[x.part]; if (p && fullyRead(x)) { s += Math.min(x.sec, p.minutes * 180); e += p.minutes * 60; } });
    f[u] = e > 600 ? clamp(s / e, 0.5, 2) : 1;
  }
  return f;
}

export function readingStats(events, reading, residents = null) {
  const parts = reading?.parts || [];
  const partsById = Object.fromEntries(parts.map(p => [p.id, p]));
  const agg = readAgg(events).filter(x => partsById[x.part] && (!residents || residents.has(x.user)));
  const speed = speedFactors(agg, partsById);
  const byPart = by(agg, x => x.part);
  const rows = parts.map((p, k) => {
    const rs = byPart[p.id] || [];
    const exp = p.minutes * 60;
    const ratios = rs.map(x => Math.min(x.sec, exp * 3) / exp / (speed[x.user] || 1));
    const blocks = p.blocks.map((b, i) => {
      const readers = rs.filter(x => x.blocks[i]);
      const e = expSec(b);
      const r = readers.map(x => Math.min(x.blocks[i], e * 4 + 30) / e / (speed[x.user] || 1));
      const back = readers.reduce((a, x) => a + (x.back[i] || 0), 0) / (readers.length || 1);
      const ratio = mean(r);
      return { i, type: b.type, text: blockText(b), readers: readers.length, ratio, back, friction: ratio == null ? null : ratio + back * 0.6 };
    });
    return {
      id: p.id, k, title: p.title, minutes: p.minutes, readers: rs.length,
      medianMin: rs.length ? median(rs.map(x => x.sec)) / 60 : null,
      ratio: median(ratios),
      visits: mean(rs.map(x => x.visits.size || 1)),
      revisitPct: rs.length ? rs.filter(x => x.visits.size > 1).length / rs.length : null,
      skimPct: rs.length ? rs.filter((x, j) => ratios[j] < 0.4 || !fullyRead(x)).length / rs.length : null,
      back: mean(rs.map(x => Object.values(x.back).reduce((a, y) => a + y, 0))),
      blocks,
    };
  });
  const hardBlocks = rows.flatMap(r => r.blocks.filter(b => b.readers >= MIN_READERS && b.friction != null && b.text).map(b => ({ ...b, part: r.id, partTitle: r.title, partK: r.k })))
    .sort((a, b) => b.friction - a.friction).slice(0, 10);
  return { parts: rows, hardBlocks, speed };
}

// כיסוי הקריאה לכל משתמש: כמה מהחלקים נקראו עד הסוף, וזמן מול הצפוי
export function readingCoverage(events, reading, user) {
  const parts = reading?.parts || [];
  const agg = readAgg(events.filter(e => e.user_id === user));
  const ids = new Set(parts.map(p => p.id));
  const mine = agg.filter(x => ids.has(x.part));
  const exp = parts.reduce((a, p) => a + p.minutes, 0);
  return { done: mine.filter(fullyRead).length, total: parts.length, min: mine.reduce((a, x) => a + x.sec, 0) / 60, expMin: exp, started: mine.length > 0 };
}

// ---------- שאלות ----------
function firstAnswers(events, residents) {
  const first = {};
  for (const e of events) {
    if (e.kind !== 'q' || e.data.choice == null || (residents && !residents.has(e.user_id))) continue;
    const k = e.user_id + '|' + e.part;
    if (!first[k] || e.at < first[k].at) first[k] = e;
  }
  return Object.values(first);
}
function corr(xs, ys) {
  const n = xs.length; if (n < 3) return null;
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const a = xs[i] - mx, b = ys[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

export function questionStats(events, questions = {}, residents = null) {
  const fa = firstAnswers(events, residents);
  const byUser = by(fa, e => e.user_id);
  const tot = Object.fromEntries(Object.entries(byUser).map(([u, a]) => [u, { n: a.length, ok: a.filter(e => e.data.ok).length }]));
  return Object.entries(by(fa, e => e.part)).map(([qid, rows]) => {
    const n = rows.length, ok = rows.filter(e => e.data.ok).length;
    const xs = rows.map(e => (e.data.ok ? 1 : 0));
    const ys = rows.map(e => { const t = tot[e.user_id]; return t.n > 1 ? (t.ok - (e.data.ok ? 1 : 0)) / (t.n - 1) : 0.5; });
    const key = rows.find(e => e.data.key != null)?.data.key ?? null;
    const dist = [0, 0, 0, 0]; rows.forEach(e => dist[e.data.choice]++);
    const changed = rows.filter(e => (e.data.picks || []).length > 1);
    const q = questions[qid] || {};
    const s = {
      qid, n, p: ok / n, rpb: corr(xs, ys), key, dist, stem: q.stem || '', mt: rows[0].data.mt, diff: rows[0].data.diff, num: rows[0].num,
      medianSec: median(rows.map(e => e.data.sec || 0)), fastPct: rows.filter(e => e.data.fast).length / n,
      changedToRight: changed.filter(e => e.data.ok).length, changedToWrong: changed.filter(e => !e.data.ok && e.data.picks[0] === key).length,
    };
    s.flags = flagsFor(s);
    return s;
  }).sort((a, b) => a.p - b.p);
}
function flagsFor(s) {
  const f = [];
  if (s.n < 5) return f;
  if (s.n >= 8 && s.rpb != null && s.rpb < -0.15) f.push(['bad', 'החזקים טועים יותר מהחלשים. כדאי לבדוק את התשובה הנכונה ואת הניסוח']);
  if (s.p < 0.25) f.push(['bad', 'רוב המתמחים טועים. כדאי לוודא שהמפתח נכון, או ללמד את הנקודה מחדש']);
  if (s.p > 0.95) f.push(['gray', 'כמעט כולם עונים נכון. אפשר להקשות']);
  if (s.key != null && s.n >= 15) s.dist.forEach((c, i) => { if (i !== s.key && c === 0) f.push(['gray', `אף אחד לא בחר במסיח ${'אבגד'[i]}'. אפשר להחליף אותו במסיח טוב יותר`]); });
  if (s.key != null) { const top = s.dist.map((c, i) => [c, i]).filter(([, i]) => i !== s.key).sort((a, b) => b[0] - a[0])[0]; if (top && top[0] > s.dist[s.key]) f.push(['bad', `מסיח ${'אבגד'[top[1]]}' נבחר יותר מהתשובה הנכונה`]); }
  return f;
}

// ---------- משתמש בודד ----------
export function userSummary(events, uid) {
  const mine = events.filter(e => e.user_id === uid);
  const t = mine.filter(e => e.kind === 'time');
  const day = d => new Date(d).toLocaleDateString('en-CA');
  const days = {};
  t.forEach(e => { days[day(e.at)] = (days[day(e.at)] || 0) + e.data.sec; });
  const last14 = Array.from({ length: 14 }, (_, k) => { const d = new Date(Date.now() - (13 - k) * 86400000); return { d, min: (days[day(d)] || 0) / 60 }; });
  const areaMin = a => t.filter(e => e.data.area === a).reduce((x, e) => x + e.data.sec, 0) / 60;
  const qs = mine.filter(e => e.kind === 'q' && e.data.choice != null);
  const wrong = qs.filter(e => !e.data.ok);
  const changed = qs.filter(e => (e.data.picks || []).length > 1);
  const last = mine.reduce((m, e) => (e.at > m ? e.at : m), '');
  // רצף ימים ברציפות עד היום (או אתמול)
  let streak = 0; for (let k = 0; k < 60; k++) { const d = day(Date.now() - k * 86400000); if (days[d] >= 120) streak++; else if (k > 0) break; }
  return {
    last14, totalMin: t.reduce((x, e) => x + e.data.sec, 0) / 60, min14: last14.reduce((a, x) => a + x.min, 0),
    readMin: areaMin('prep'), practiceMin: areaMin('practice') + areaMin('quiz'), deckMin: areaMin('learn'),
    q: qs.length, ok: qs.filter(e => e.data.ok).length, medianSec: median(qs.map(e => e.data.sec || 0)),
    fastPct: qs.length ? qs.filter(e => e.data.fast).length / qs.length : null,
    fbAfterWrong: median(wrong.map(e => e.data.fb || 0)),
    changedToRight: changed.filter(e => e.data.ok).length, changedToWrong: changed.filter(e => !e.data.ok && e.data.picks[0] === e.data.key).length,
    changed: changed.length, streak, last: last || null, activeDays14: last14.filter(x => x.min >= 2).length,
  };
}

// ---------- משפך לכל מפגש ----------
export function funnel(events, num, reading, residentIds) {
  const res = [...residentIds];
  const ev = events.filter(e => e.num === num);
  const cov = Object.fromEntries(res.map(u => [u, readingCoverage(ev, reading, u)]));
  const qCount = u => ev.filter(e => e.user_id === u && e.kind === 'q').length;
  return {
    residents: res.length,
    started: res.filter(u => cov[u].started).length,
    read80: res.filter(u => cov[u].total && cov[u].done / cov[u].total >= 0.8).length,
    questions: res.filter(u => qCount(u) >= 10).length,
    slides: res.filter(u => ev.some(e => e.user_id === u && e.kind === 'slide')).length,
    podcast: res.filter(u => ev.filter(e => e.user_id === u && e.kind === 'time' && e.data.area === 'podcast').reduce((a, e) => a + e.data.sec, 0) >= 120).length,
    discussion: res.filter(u => ev.some(e => e.user_id === u && e.kind === 'time' && e.data.area === 'discussion')).length,
    cov,
  };
}
