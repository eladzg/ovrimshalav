// תור תשובות לזמן ניתוק: נשמר במכשיר ונשלח כשהחיבור חוזר
const KEY = 'stagea-offline-queue';
const read = () => JSON.parse(localStorage.getItem(KEY) || '[]');
const write = q => localStorage.setItem(KEY, JSON.stringify(q));

export function enqueue(item) {
  const q = read().filter(x => !(x.attemptId === item.attemptId && x.qid === item.qid && x.type === item.type));
  q.push({ ...item, at: Date.now() });
  write(q);
}
export function queueSize() { return read().length; }
export function pendingFor(attemptId) { return read().filter(x => x.attemptId === attemptId); }

let flushing = false;
export async function flushQueue(api) {
  if (flushing || !navigator.onLine) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const item of read()) {
      try {
        if (item.type === 'flag') await api.flag(item.attemptId, item.qid, item.flagged);
        else await api.answer(item.attemptId, item.qid, item.choice, { flagged: item.flagged, index: item.index, confidence: item.confidence ?? null });
        sent++;
        write(read().filter(x => !(x.attemptId === item.attemptId && x.qid === item.qid && x.type === item.type)));
      } catch (e) {
        if (isNetwork(e)) break;              // עדיין אין חיבור: מנסים שוב אחר כך
        write(read().filter(x => x !== item && !(x.attemptId === item.attemptId && x.qid === item.qid)));  // שגיאה אמיתית: מוותרים על הפריט
      }
    }
  } finally { flushing = false; }
  return sent;
}
export function isNetwork(e) {
  return !navigator.onLine || /fetch|network|Failed to fetch|NetworkError|Load failed/i.test(String(e?.message || e));
}
