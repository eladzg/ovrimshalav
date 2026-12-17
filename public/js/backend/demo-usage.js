// נתוני שימוש מדומים למצב הדגמה: עשרה מתמחים, כדי שאפשר יהיה לראות את מסכי הניתוח.
// הנתונים נוצרים באופן קבוע (אותו זרע), ולא נשמרים.
const DAY = 86400000;

export const DEMO_PEOPLE = [
  ['ד"ר נועה לוי', 'noa@example.com', 2, 74, 0.9, 1.0],
  ['ד"ר יוסי כהן', 'yossi@example.com', 0, 61, 0.7, 1.25],
  ['ד"ר מאיה פרץ', 'maya@example.com', 9, 0, 0.35, 0.9],
  ['ד"ר עמית רוזן', 'amit@example.com', 1, 82, 0.95, 0.8],
  ['ד"ר שירה אבוטבול', 'shira@example.com', null, 0, 0, 1],
  ['ד"ר אורי בן דוד', 'uri@example.com', 3, 68, 0.75, 1.1],
  ['ד"ר טל מזרחי', 'tal@example.com', 1, 77, 0.85, 0.95],
  ['ד"ר הדר גולן', 'hadar@example.com', 12, 55, 0.4, 1.35],
  ['ד"ר רון אשכנזי', 'ron@example.com', 0, 70, 0.8, 1.05],
  ['ד"ר ליאת חדד', 'liat@example.com', 4, 64, 0.65, 1.15],
]; // שם, דואר, ימים מאז כניסה אחרונה, אחוז הצלחה, חריצות, קצב קריאה (1 = לפי הצפוי)

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = str => [...str].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const blockWords = b => JSON.stringify(b).replace(/"[a-z]+":/g, ' ').split(/\s+/).length;

export function demoUsage({ readings, questions, slidesBySession }) {
  const ev = [];
  const now = Date.now();
  DEMO_PEOPLE.forEach(([, , last, acc, dil, speed], pi) => {
    if (last == null) return;
    const uid = 'p' + pi, R = rng(1000 + pi * 97);
    const theta = acc ? (acc - 65) / 12 : -1.2;
    const lastAt = now - last * DAY;
    const dayAt = k => new Date(Math.min(lastAt, now - (20 - k) * DAY) - Math.floor(R() * 8) * 3600000).toISOString();
    const time = (num, area, sec, at) => ev.push({ user_id: uid, kind: 'time', num, part: null, at, data: { area, sec: Math.round(sec) } });

    for (const [num, reading] of Object.entries(readings)) {
      const n = Number(num);
      if (n === 2 && dil < 0.5) continue;               // החלשים לא הגיעו למפגש 2
      const base = n === 1 ? 2 : 10;
      reading.parts.forEach((p, k) => {
        if (R() > dil + 0.15) return;                    // דילוג על חלק
        const at = dayAt(base + Math.floor(k / 4));
        const exp = p.minutes * 60;
        const skim = R() < (1 - dil) * 0.6;
        const weights = p.blocks.map((b, i) => {
          const hard = ['table', 'flow', 'compare'].includes(b.type) || hash(p.id + i) % 9 === 0;
          return blockWords(b) * (hard ? 2.4 : 1) * (0.7 + R() * 0.6);
        });
        const wsum = weights.reduce((a, x) => a + x, 0) || 1;
        const total = exp * speed * (skim ? 0.3 : 0.85 + R() * 0.4);
        const depth = skim && R() < 0.5 ? Math.floor(p.blocks.length * (0.3 + R() * 0.4)) : p.blocks.length - 1;
        const blocks = {}, back = {};
        weights.forEach((w, i) => { if (i <= depth) blocks[i] = Math.round(total * w / wsum); if (w / (blockWords(p.blocks[i]) || 1) > 1.8 && R() < 0.45) back[i] = 1 + Math.floor(R() * 2); });
        const visits = 1 + (R() < 0.25 ? 1 : 0);
        for (let v = 0; v < visits; v++) {
          const part = v ? Object.fromEntries(Object.entries(blocks).map(([i, s]) => [i, Math.round(s * 0.25)])) : blocks;
          const sec = Object.values(part).reduce((a, x) => a + x, 0) + 20;
          ev.push({ user_id: uid, kind: 'read', num: n, part: p.id, at, data: { v: `${uid}${n}${k}${v}`, sec, blocks: part, back: v ? {} : back, depth, n: p.blocks.length } });
          time(n, 'prep', sec, at);
        }
      });
    }

    if (acc) for (const q of questions) {
      if (q.session === 2 && dil < 0.5) continue;
      const flawed = q.id === questions.filter(x => x.session === 1)[6]?.id;   // שאלה "פגומה" להדגמת בדיקת המפתח. כולם עונים עליה, כדי שיהיה מדגם
      if (R() > dil + 0.2 && !flawed) continue;
      const at = dayAt(q.session === 1 ? 6 : 14);
      const b = { easy: -1.1, medium: 0, hard: 1.1 }[q.difficulty] ?? 0;
      const pc = flawed ? 1 / (1 + Math.exp(-(-theta * 2.2 - 0.2))) : 1 / (1 + Math.exp(-(theta * 1.3 - b)));
      const ok = R() < pc && !(flawed && theta > 0.3) || (flawed && theta < -0.3);   // בשאלה הפגומה: החזקים טועים, החלשים צודקים
      const wrong = [0, 1, 2, 3].filter(i => i !== q.correct);
      const order = [...wrong].sort((x, y) => hash(q.id + x) - hash(q.id + y));
      const r = R();
      const choice = ok ? q.correct : r < 0.68 ? order[0] : r < 0.97 ? order[1] : order[2];
      const words = (q.stem + ' ' + q.options.join(' ')).split(/\s+/).length;
      const guess = R() < (1 - dil) * 0.25;
      const sec = guess ? 3 + Math.floor(R() * 4) : Math.round(words * 0.42 * speed * (0.7 + R() * 0.8));
      const changed = R() < 0.08;
      const hc = (hash('c' + uid + q.id) % 1000) / 1000;   // רמת ביטחון, בלי לשנות את רצף ההגרלות
      const conf = ok ? (hc < 0.55 + theta * 0.15 ? 2 : hc < 0.9 ? 1 : 0) : (choice === order[0] && hc < 0.5 ? 2 : hc < 0.75 ? 1 : 0);
      ev.push({ user_id: uid, kind: 'q', num: q.session, part: q.id, at, data: { att: 'session', mt: q.mapTopic, diff: q.difficulty, sec, fb: ok ? 3 + Math.floor(R() * 8) : (dil > 0.6 ? 20 + Math.floor(R() * 50) : 2 + Math.floor(R() * 6)),
        picks: changed ? [order[0], choice] : [choice], choice, ok, key: q.correct, fast: guess, conf } });
      time(q.session, 'practice', sec + 8, at);
    }

    for (const [num, slides] of Object.entries(slidesBySession)) {
      if (R() > dil) continue;
      const at = dayAt(Number(num) === 1 ? 8 : 16);
      slides.forEach((title, i) => {
        if (R() < 0.15) return;
        const sec = Math.round((20 + R() * 50) * (title.length > 30 ? 1.4 : 1));
        ev.push({ user_id: uid, kind: 'slide', num: Number(num), part: String(i), at, data: { sec, title, back: R() < 0.1 ? 1 : 0, full: false } });
      });
    }
  });
  return ev;
}
