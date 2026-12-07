// חלקים משותפים לכמה מסכים
import { esc, pct } from '../ui.js';

const LEARNED = 'stagea-learned';
export function markLearned(num) {
  const s = new Set(JSON.parse(localStorage.getItem(LEARNED) || '[]')); s.add(num);
  localStorage.setItem(LEARNED, JSON.stringify([...s]));
}
export function learnedSet() { return new Set(JSON.parse(localStorage.getItem(LEARNED) || '[]')); }

// סטטוס מפגש: נלמד / תורגל / נשלט
export function sessionStatus(num, summary, totalQ = 20) {
  const s = summary?.sessions?.find(x => x.num === num);
  const learned = learnedSet().has(num);
  if (s && s.answered >= totalQ && pct(s.correct, s.answered) >= 80) return { key: 'mastered', label: 'שולט', cls: 'ok' };
  if (s && s.answered >= Math.ceil(totalQ / 2)) return { key: 'practiced', label: 'עניתי על השאלות', cls: '' };
  if (learned || (s && s.answered)) return { key: 'learned', label: 'קראתי', cls: 'gray' };
  return { key: 'none', label: '', cls: '' };
}

export function nextSession(sessions) {
  const today = new Date().toISOString().slice(0, 10);
  return sessions.find(s => s.date >= today) || sessions[sessions.length - 1];
}

export function topicName(topics, n) { return topics.find(t => t.num === n)?.title ?? `נושא ${n}`; }

export function sessionCard(s, summary) {
  const st = summary?.sessions?.find(x => x.num === s.num);
  const done = st ? Math.min(100, pct(st.answered, 20)) : 0;
  const tag = s.map_topics.length ? (s.map_topics.length > 1 ? 'נושאי מפה ' : 'נושא מפה ') + s.map_topics.join(', ') : 'תחקיר';
  return `<a class="scard" href="#/session/${s.num}" style="--accent:${esc(s.accent || '#295782')}">
    <div class="thumb"><span class="stripe"></span><span class="n num">${s.num}</span><span class="lab">מפגש</span></div>
    <span class="chip" style="align-self:flex-start">${esc(tag)}</span>
    <div class="title">${esc(s.title)}</div>
    <div class="progress" aria-label="התקדמות בתרגול ${done}%"><span style="width:${done}%"></span></div>
    <div class="foot"><span>${st ? `תרגול ${st.answered} מתוך 20` : s.accessible ? 'עוד לא תורגל' : 'ייפתח במועד'}</span><span class="num">${fmt(s.date)}</span></div>
  </a>`;
}
const fmt = d => d ? d.split('-').reverse().join('/').replace(/^(\d\d)\/(\d\d)\/20(\d\d)$/, '$1/$2/$3') : '';
export { fmt as fmtShort };

export function bars(items) {
  if (!items.length) return '<p class="muted small">הגרף יתמלא אחרי התרגול הראשון.</p>';
  const thr = 65;
  return `<div class="bars" role="img" aria-label="אחוז הצלחה בתרגול לפי מפגש">
    <div class="thr" style="bottom:calc(20px + 130px * ${thr / 100})" data-label="סף מעבר 65%"></div>
    ${items.map(i => `<div class="b"><div class="col ${i.rate < thr ? 'under' : ''}" style="height:${Math.max(4, i.rate)}%" title="${i.rate}%"></div><span class="num">${i.label}</span></div>`).join('')}
  </div>`;
}

// חזרה יומית: 15 עד 30 דקות, לפי העומס של הנושאים.
// הנושאים של השבוע ונושאים חלשים נבחרים לפי המשקל שלהם בבחינה; נושא כבד (ADHD, חרדה, פסיכופרמקולוגיה) מקבל חזרה ארוכה יותר.
export const MIN_PER_Q = 1.5; // שאלה עם קריאת ההסבר
export function dailyPlan({ sessions, topics, summary, stats }) {
  const today = new Date().toISOString().slice(0, 10);
  const open = sessions.filter(s => s.accessible && s.map_topics?.length);
  if (!open.length) return null;
  const past = open.filter(s => s.date <= today);
  const week = (past[past.length - 1] || open[0]);
  const w = n => topics.find(t => t.num === n)?.weight ?? 2;
  const openTopics = new Set(open.flatMap(s => s.map_topics));
  const weak = (stats || []).filter(t => openTopics.has(t.map_topic) && t.answered >= 3 && t.correct / t.answered < 0.65)
    .map(t => t.map_topic).sort((a, b) => w(b) - w(a));
  const focus = [...new Set([...week.map_topics, ...weak])];
  const load = Math.max(...week.map_topics.map(w), ...weak.slice(0, 2).map(w), 1);
  // משקל 1-2 שאלות בבחינה: 15 דקות; משקל 7: 30 דקות. שאלות לחזרה שממתינות יכולות להאריך עד 30
  let minutes = Math.round(Math.min(30, Math.max(15, 10 + load * 2.8)) / 5) * 5;
  const due = summary?.review_due || 0;
  minutes = Math.max(minutes, Math.min(30, Math.ceil(due * MIN_PER_Q / 5) * 5));
  const count = Math.round(minutes / MIN_PER_Q);
  const heavy = focus.slice().sort((a, b) => w(b) - w(a))[0];
  const reason = load >= 5
    ? `השבוע בפוקוס ${topicName(topics, heavy)}, נושא כבד בבחינה (כ-${w(heavy)} שאלות)`
    : load >= 3 ? `הנושאים של השבוע בעומס בינוני בבחינה` : `הנושאים של השבוע קלים יחסית בבחינה`;
  return { minutes, count, due, topics: focus, reason, week: week.num };
}

const DAILY = 'stagea-daily-done';
export function markDailyDone() { localStorage.setItem(DAILY, new Date().toISOString().slice(0, 10)); }
export function dailyDoneToday() { return localStorage.getItem(DAILY) === new Date().toISOString().slice(0, 10); }
