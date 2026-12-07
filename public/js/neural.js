// רשת נוירונים חיה: נקודות שנושמות, קשרים שנוצרים ונמוגים, ואות שמטפס לאורך מסלול
// מנקודת ההתחלה (הכתומה) אל הצומת הבא. כשהאות מגיע לסוף המסלול, הצומת מתלקח, והמסלול
// הבא מתחיל משם. זה הרעיון: כל שלב מדליק את הבא.
// עוצר כשהאיור מחוץ למסך או כשהלשונית ברקע. עם "הפחתת תנועה" מוצגת תמונה סטטית.

const ORANGE = [236, 140, 28];

function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

class Net {
  constructor(el, seed) {
    this.el = el; this.seed = seed;
    this.light = !!el.closest('.deck-title');
    this.base = this.light ? [41, 87, 130] : [143, 175, 204];
    this.cv = document.createElement('canvas');
    this.cv.setAttribute('aria-hidden', 'true');
    el.appendChild(this.cv);
    this.ctx = this.cv.getContext('2d');
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.visible = true;
    this.t0 = performance.now();
    new ResizeObserver(() => this.layout()).observe(el);
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { this.visible = es[0].isIntersecting; if (this.visible) this.kick(); }).observe(el);
    document.addEventListener('visibilitychange', () => this.kick());
    this.layout();
  }

  layout() {
    const r = this.el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr);
    this.cv.style.width = r.width + 'px'; this.cv.style.height = r.height + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = rng(this.seed + 17);
    const n = Math.round(Math.min(90, Math.max(28, (r.width * r.height) / 2600)));
    // נקודות ברשת לא סדירה, עם מקום קטן לנשימה סביב נקודת העוגן
    this.nodes = Array.from({ length: n }, () => ({
      x: 0.04 + R() * 0.92, y: 0.08 + R() * 0.84,
      ph: R() * 6.28, sp: 0.25 + R() * 0.5, amp: 2 + R() * 5, r: 0.9 + R() * 1.5,
    }));
    this.linkD = Math.max(60, Math.min(130, Math.sqrt(r.width * r.height / n) * 1.9));
    this.newPath(R);
    this.kick();
  }

  // המסלול תמיד מטפס: מנקודה נמוכה אל נקודה גבוהה ושמאלית ממנה (קדימה, בכיוון הקריאה בעברית).
  // בכל סבב המסלול במקום אחר באיור, כך שהרשת לא נראית כמו לולאה שחוזרת על עצמה.
  newPath(R = Math.random) {
    const k = 6;
    const first = !this.path;
    const start = first ? { x: 0.84 + R() * 0.08, y: 0.76 + R() * 0.12 } : { x: 0.45 + R() * 0.47, y: 0.62 + R() * 0.28 };
    const end = { x: Math.max(0.07, start.x - (0.32 + R() * 0.3)), y: 0.1 + R() * 0.2 };
    const nx = -(end.y - start.y), ny = end.x - start.x, nl = Math.hypot(nx, ny) || 1;
    const pts = Array.from({ length: k }, (_, i) => {
      const f = i / (k - 1), j = i && i < k - 1 ? (R() - 0.5) * 0.16 : 0;
      return { x: start.x + (end.x - start.x) * f + nx / nl * j, y: start.y + (end.y - start.y) * f + ny / nl * j };
    });
    this.path = pts.map(p => ({ ...p, ph: R() * 6.28 }));
  }

  pos(p, t, scale = 1) {
    return [p.x * this.w + Math.sin(t * (p.sp || 0.4) + p.ph) * (p.amp || 2) * scale, p.y * this.h + Math.cos(t * (p.sp || 0.4) * 0.8 + p.ph) * (p.amp || 2) * scale];
  }

  kick() {
    if (this.raf || !this.w) return;
    const loop = now => {
      this.raf = null;
      this.draw((now - this.t0) / 1000);
      if (!this.still && this.visible && !document.hidden && document.body.contains(this.el)) this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  draw(t) {
    const { ctx, w, h, base } = this;
    if (this.still) t = 4.2;
    ctx.clearRect(0, 0, w, h);
    const P = this.nodes.map(n => this.pos(n, t));
    // קשרים: נוצרים ונמוגים לאט, לפי מרחק ולפי "חיים" משתנים של כל קשר
    ctx.lineWidth = 1;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], d = Math.hypot(dx, dy);
      if (d > this.linkD) continue;
      const life = Math.sin(t * 0.35 + (i * 7 + j * 13) % 31) * 0.5 + 0.5;
      const a = (1 - d / this.linkD) * Math.max(0, life - 0.25) * (this.light ? 0.35 : 0.42);
      if (a < 0.02) continue;
      ctx.strokeStyle = rgba(base, a);
      ctx.beginPath(); ctx.moveTo(P[i][0], P[i][1]); ctx.lineTo(P[j][0], P[j][1]); ctx.stroke();
    }
    for (let i = 0; i < P.length; i++) {
      const n = this.nodes[i];
      const tw = 0.45 + 0.35 * Math.sin(t * 1.3 * n.sp + n.ph);
      ctx.fillStyle = rgba(base, this.light ? tw * 0.8 : tw);
      ctx.beginPath(); ctx.arc(P[i][0], P[i][1], n.r, 0, 6.283); ctx.fill();
    }
    this.drawPath(t, P);
  }

  drawPath(t, P) {
    const { ctx, path, base } = this;
    const SEG = 0.9, HOLD = 1.6, FADE = 0.9;                  // שניות לכל קטע, השהיה בסוף, דעיכה
    const total = SEG * (path.length - 1);
    let c = this.still ? total + 0.2 : (t - (this.cycleStart ?? (this.cycleStart = t)));
    if (c > total + HOLD + FADE) { this.newPath(); this.cycleStart = t; c = 0; }
    const fade = c > total + HOLD ? 1 - (c - total - HOLD) / FADE : 1;
    const pp = path.map(p => this.pos({ ...p, sp: 0.3, amp: 2.5 }, t));
    const head = Math.min(c / SEG, path.length - 1);           // כמה קטעים האות כבר עבר
    // המסלול שכבר עבר: קו בהיר שנשאר
    ctx.lineCap = 'round';
    for (let i = 0; i < path.length - 1; i++) {
      const done = Math.max(0, Math.min(1, head - i));
      const [x1, y1] = pp[i], [x2, y2] = pp[i + 1];
      ctx.strokeStyle = rgba(base, 0.16 * fade); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (done > 0) {
        const e = ease(done);
        const g = ctx.createLinearGradient(x1, y1, x2, y2);
        g.addColorStop(0, rgba(ORANGE, 0.55 * fade)); g.addColorStop(1, rgba(ORANGE, 0.85 * fade));
        ctx.strokeStyle = g; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + (x2 - x1) * e, y1 + (y2 - y1) * e); ctx.stroke();
      }
    }
    // צמתי המסלול: נדלקים כשהאות מגיע אליהם
    pp.forEach(([x, y], i) => {
      const lit = Math.max(0, Math.min(1, head - i + 1));
      const last = i === path.length - 1;
      const r = last ? 4.5 : 3;
      ctx.fillStyle = lit >= 1 ? rgba(ORANGE, (last ? 1 : 0.9) * fade) : rgba(base, 0.75 * fade);
      ctx.beginPath(); ctx.arc(x, y, i === 0 ? 7 : r, 0, 6.283); ctx.fill();
      // גל קטן ברגע ההדלקה
      const since = (c - i * SEG) ;
      if (i > 0 && since > 0 && since < 0.8) {
        ctx.strokeStyle = rgba(ORANGE, (1 - since / 0.8) * 0.6 * fade); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(x, y, r + since * (last ? 34 : 16), 0, 6.283); ctx.stroke();
      }
    });
    // נקודת ההתחלה: הכתום של המותג, עם טבעת שנושמת
    const [sx, sy] = pp[0];
    ctx.strokeStyle = rgba(ORANGE, (0.3 + 0.15 * Math.sin(t * 2)) * fade); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(sx, sy, 11 + Math.sin(t * 2) * 1.5, 0, 6.283); ctx.stroke();
    // האות עצמו, עם זנב
    if (head < path.length - 1 && !this.still) {
      const i = Math.floor(head), f = ease(head - i);
      const [x1, y1] = pp[i], [x2, y2] = pp[i + 1];
      const x = x1 + (x2 - x1) * f, y = y1 + (y2 - y1) * f;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 14);
      g.addColorStop(0, rgba([255, 214, 160], 0.95)); g.addColorStop(0.35, rgba(ORANGE, 0.5)); g.addColorStop(1, rgba(ORANGE, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 14, 0, 6.283); ctx.fill();
    }
    // הצלחה: כשהאות מגיע לסוף, הצומת האחרון מתלקח ומדליק לרגע את הנקודות שסביבו
    if (c >= total) {
      const [ex, ey] = pp[pp.length - 1];
      const b = Math.min(1, (c - total) / 1.2);
      ctx.strokeStyle = rgba(ORANGE, (1 - b) * 0.5 * fade); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ex, ey, 6 + b * 60, 0, 6.283); ctx.stroke();
      const reach = 6 + b * 90;
      P.forEach(([x, y]) => {
        const d = Math.hypot(x - ex, y - ey);
        if (d < reach && d > reach - 40) {
          ctx.strokeStyle = rgba(ORANGE, 0.22 * (1 - b) * fade); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(x, y); ctx.stroke();
          ctx.fillStyle = rgba(ORANGE, 0.7 * (1 - b) * fade); ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 6.283); ctx.fill();
        }
      });
      const halo = ctx.createRadialGradient(ex, ey, 0, ex, ey, 26);
      halo.addColorStop(0, rgba(ORANGE, 0.45 * fade)); halo.addColorStop(1, rgba(ORANGE, 0));
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(ex, ey, 26, 0, 6.283); ctx.fill();
    }
  }
}

// מפעיל כל איור שמתווסף לדף
const started = new WeakSet();
function boot(root = document) {
  root.querySelectorAll?.('[data-neural]').forEach(el => {
    if (started.has(el)) return;
    started.add(el);
    new Net(el, Number(el.dataset.neural) || 1);
  });
}
if (typeof document !== 'undefined') {
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && (n.matches?.('[data-neural]') ? boot(n.parentNode) : boot(n))))).observe(document.documentElement, { childList: true, subtree: true });
  boot();
}
