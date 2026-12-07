// רשת נוירונים חיה: נקודות שנושמות וקשרים שנוצרים ונמוגים. מנקודה כתומה יוצא אות שקופץ
// בין צמתים קרובים, ובכל קפיצה החלק המואר של הרשת גדל, לפעמים גם לענפים צדדיים, עד שהוא
// מגיע לצומת היעד שגבוה ממנו. היעד מתלקח, והסבב הבא מתחיל במקום אחר. כמו מוח שלומד.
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
    this.newPath();
    this.kick();
  }

  // סבב חדש: נקודת מוצא נמוכה ויעד גבוה ממנה, בכיוון אופקי אקראי
  newPath() {
    const N = this.nodes, A = N.map(n => [n.x * this.w, n.y * this.h]);
    this.A = A;
    const low = N.map((n, i) => i).filter(i => N[i].y > 0.6), high = N.map((n, i) => i).filter(i => N[i].y < 0.32);
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    let start = pick(low.length ? low : N.map((n, i) => i)), target = start;
    for (let g = 0; g < 30 && (target === start || Math.hypot(A[target][0] - A[start][0], A[target][1] - A[start][1]) < Math.max(this.w, this.h) * 0.35); g++) target = pick(high.length ? high : N.map((n, i) => i));
    this.g = { start, target, lit: new Map([[start, -1]]), order: [start], edges: [], next: null, doneAt: null, t0: null };
  }

  // קפיצה אחת או שתיים: מצומת מואר (בדרך כלל מהאחרונים) אל שכן שעוד לא מואר, עם נטייה לכיוון היעד
  grow(t) {
    const G = this.g, A = this.A, T = A[G.target], reach = this.linkD * 1.2;
    const d = (i, j) => Math.hypot(A[i][0] - A[j][0], A[i][1] - A[j][1]);
    const n = Math.random() < 0.3 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const branch = k > 0 || Math.random() < 0.18;            // ענף צדדי: בלי נטייה ליעד
      let best = null, bs = -1e9;
      for (const pool of branch ? [G.order] : [G.order.slice(-3), G.order]) {
        for (const a of pool) for (let c = 0; c < A.length; c++) {
          if (G.lit.has(c) || G.edges.some(e => e.b === c)) continue;
          const dc = d(a, c); if (dc > reach || dc < 8) continue;
          const sc = (branch ? 0 : (d(a, G.target) - d(c, G.target)) / this.linkD * 1.6) + Math.random() * 0.9 - dc / reach * 0.3;
          if (sc > bs) { bs = sc; best = [a, c]; }
        }
        if (best) break;
      }
      if (!best && !branch) {                                       // נתקע: מהצומת המואר הקרוב ביותר אל היעד
        const near = G.order.reduce((m, i) => d(i, G.target) < d(m, G.target) ? i : m, G.order[0]);
        best = [near, G.target];
      }
      if (best) G.edges.push({ a: best[0], b: best[1], t0: t, dur: 0.32 + Math.random() * 0.18 });
    }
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
    const { ctx, base } = this;
    if (!this.g) this.newPath();
    const G = this.g;
    const HOLD = 1.8, FADE = 1.0;
    if (this.still && G.doneAt == null) {                          // תמונה סטטית: מריצים את כל הצמיחה מראש
      for (let i = 0; i < 80 && !G.lit.has(G.target); i++) {
        this.grow(0);
        for (const e of G.edges) if (!G.lit.has(e.b)) { G.lit.set(e.b, -1); G.order.push(e.b); }
      }
      G.edges.forEach(e => { e.t0 = -10; });
      G.doneAt = t - 1.3;
    }
    if (G.t0 == null) { G.t0 = t; G.next = t + 0.5; }
    // צמיחה
    if (G.doneAt == null && t >= G.next) { this.grow(t); G.next = t + 0.3 + Math.random() * 0.25; if (G.edges.length > 70 && !G.edges.some(e => e.b === G.target)) G.edges.push({ a: G.order[G.order.length - 1], b: G.target, t0: t, dur: 0.4 }); }
    for (const e of G.edges) if (!G.lit.has(e.b) && t >= e.t0 + e.dur) { G.lit.set(e.b, t); G.order.push(e.b); if (e.b === G.target) G.doneAt = t; }
    let fade = 1;
    if (G.doneAt != null && t > G.doneAt + HOLD) fade = Math.max(0, 1 - (t - G.doneAt - HOLD) / FADE);
    if (G.doneAt != null && t > G.doneAt + HOLD + FADE) { this.newPath(); return; }
    ctx.lineCap = 'round';
    // קשרים מוארים: האות נע לאורכם, והקו נשאר דולק אחריו
    for (const e of G.edges) {
      const p = Math.min(1, Math.max(0, (t - e.t0) / e.dur)); if (!p) continue;
      const [x1, y1] = P[e.a], [x2, y2] = P[e.b], f = ease(p);
      ctx.strokeStyle = rgba(ORANGE, 0.7 * fade); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f); ctx.stroke();
      if (p < 1) {
        const x = x1 + (x2 - x1) * f, y = y1 + (y2 - y1) * f;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 11);
        g.addColorStop(0, rgba([255, 214, 160], 0.95)); g.addColorStop(0.4, rgba(ORANGE, 0.45)); g.addColorStop(1, rgba(ORANGE, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 11, 0, 6.283); ctx.fill();
      }
    }
    // צמתים מוארים, עם גל קטן ברגע ההדלקה
    for (const [i, at] of G.lit) {
      const [x, y] = P[i];
      ctx.fillStyle = rgba(ORANGE, 0.9 * fade); ctx.beginPath(); ctx.arc(x, y, i === G.start ? 6 : 2.6, 0, 6.283); ctx.fill();
      const since = t - at;
      if (at > 0 && since < 0.7 && i !== G.target) { ctx.strokeStyle = rgba(ORANGE, (1 - since / 0.7) * 0.5 * fade); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 3 + since * 18, 0, 6.283); ctx.stroke(); }
    }
    // נקודת המוצא: טבעת שנושמת
    const [sx, sy] = P[G.start];
    ctx.strokeStyle = rgba(ORANGE, (0.3 + 0.15 * Math.sin(t * 2)) * fade); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(sx, sy, 11 + Math.sin(t * 2) * 1.5, 0, 6.283); ctx.stroke();
    // היעד: טבעת עדינה שמחכה. כשהאות מגיע אליו: התלקחות שמדליקה לרגע את הנקודות שסביבו
    const [ex, ey] = P[G.target];
    if (G.doneAt == null) {
      ctx.strokeStyle = rgba(base, 0.35 + 0.2 * Math.sin(t * 3)); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(ex, ey, 7 + Math.sin(t * 3), 0, 6.283); ctx.stroke();
    } else {
      const b = Math.min(1, (t - G.doneAt) / 1.2);
      ctx.strokeStyle = rgba(ORANGE, (1 - b) * 0.55 * fade); ctx.lineWidth = 2;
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
      halo.addColorStop(0, rgba(ORANGE, 0.5 * fade)); halo.addColorStop(1, rgba(ORANGE, 0));
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(ex, ey, 26, 0, 6.283); ctx.fill();
      ctx.fillStyle = rgba(ORANGE, fade); ctx.beginPath(); ctx.arc(ex, ey, 4.5, 0, 6.283); ctx.fill();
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
