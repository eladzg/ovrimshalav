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


// ---------- צורות הבסיס ----------
// בכל סבב הנקודות מתארגנות לצורה אחרת, והרשת צומחת מהבסיס שלה אל הפסגה.
// קואורדינטות בריבוע יחידה (y כלפי מטה). ar = יחס רוחב לגובה של הצורה.
const poly = pts => ({
  outline(n) { return resample(pts.concat([pts[0]]), n); },
  inside: (x, y) => pip(pts, x, y),
});
function pip(P, x, y) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
  }
  return c;
}
function resample(L, n) {
  const seg = []; let tot = 0;
  for (let i = 1; i < L.length; i++) { const d = Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); seg.push(d); tot += d; }
  const out = [];
  for (let k = 0; k < n; k++) {
    let at = (k + 0.5) / n * tot, i = 0;
    while (i < seg.length - 1 && at > seg[i]) { at -= seg[i]; i++; }
    const f = seg[i] ? at / seg[i] : 0;
    out.push([L[i][0] + (L[i + 1][0] - L[i][0]) * f, L[i][1] + (L[i + 1][1] - L[i][1]) * f]);
  }
  return out;
}
const ring = (cx, cy, rx, ry, wob = 0, k = 9, n = 60) => Array.from({ length: n }, (_, i) => {
  const a = i / n * 6.283, r = 1 + wob * Math.sin(a * k);
  return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r];
});
const inEll = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

const SHAPES = [
  { name: 'brain', ar: 1.3, base: [0.56, 0.97], top: [0.42, 0.1],
    outline(n) {
      const a = Math.round(n * 0.62), b = Math.round(n * 0.18);
      return resample(ring(0.47, 0.42, 0.45, 0.32, 0.045, 11, 120), a)
        .concat(resample(ring(0.7, 0.74, 0.15, 0.09, 0.03, 7, 60), b))
        .concat(resample([[0.53, 0.68], [0.55, 0.97], [0.6, 0.97], [0.6, 0.7]], n - a - b));
    },
    inside: (x, y) => inEll(x, y, 0.47, 0.42, 0.44, 0.31) || inEll(x, y, 0.7, 0.74, 0.14, 0.08) || (x > 0.53 && x < 0.6 && y > 0.68 && y < 0.97) },
  { name: 'head', ar: 0.82, base: [0.52, 0.99], top: [0.5, 0.07], ...poly([
    [0.62, 1.0], [0.64, 0.8], [0.78, 0.66], [0.84, 0.44], [0.78, 0.22], [0.64, 0.1], [0.48, 0.07], [0.33, 0.13],
    [0.25, 0.27], [0.24, 0.36], [0.16, 0.47], [0.23, 0.52], [0.21, 0.57], [0.25, 0.6], [0.22, 0.65], [0.27, 0.73],
    [0.4, 0.77], [0.42, 0.87], [0.4, 1.0]]) },
  { name: 'mountain', ar: 1.45, base: [0.95, 0.99], top: [0.46, 0.08], ...poly([
    [0, 1], [0.16, 0.64], [0.26, 0.72], [0.46, 0.08], [0.6, 0.4], [0.7, 0.3], [0.86, 0.62], [1, 1]]) },
  { name: 'stairs', ar: 1.2, base: [0.95, 0.97], top: [0.08, 0.03], ...poly([
    [1, 1], [1, 0.8], [0.8, 0.8], [0.8, 0.6], [0.6, 0.6], [0.6, 0.4], [0.4, 0.4], [0.4, 0.2], [0.2, 0.2], [0.2, 0.02], [0, 0.02], [0, 1]]) },
  { name: 'tree', ar: 0.95, base: [0.5, 0.99], top: [0.5, 0.05],
    outline(n) {
      const a = Math.round(n * 0.78);
      const crown = ring(0.5, 0.34, 0.36, 0.28, 0.08, 6, 120);
      return resample(crown, a).concat(resample([[0.44, 1], [0.46, 0.6], [0.54, 0.6], [0.56, 1]], n - a));
    },
    inside: (x, y) => inEll(x, y, 0.5, 0.34, 0.35, 0.27) || (x > 0.44 && x < 0.56 && y > 0.55 && y < 1) },
];

// דגימת נקודות לצורה, בתוך מלבן הציור (בקואורדינטות מנורמלות של הקנבס)
function sampleShape(sh, n, w, h, R) {
  const pad = 0.08, iw = w * (1 - 2 * pad), ih = h * (1 - 2 * pad);
  const sh_h = Math.min(ih, iw / sh.ar), sh_w = sh_h * sh.ar;
  const ox = (w - sh_w) / 2, oy = (h - sh_h) / 2;
  const map = ([x, y]) => [(ox + x * sh_w) / w, (oy + y * sh_h) / h];
  const no = Math.round(n * 0.5);
  const pts = sh.outline(no).map(([x, y]) => [x + (R() - 0.5) * 0.02, y + (R() - 0.5) * 0.02]);
  for (let g = 0; pts.length < n && g < n * 60; g++) {
    const x = R(), y = R();
    if (sh.inside(x, y)) pts.push([x, y]);
  }
  return { pts: pts.map(map), base: map(sh.base), top: map(sh.top) };
}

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
    const n = Math.round(Math.min(130, Math.max(60, (r.width * r.height) / 1400)));
    this.nShape = Math.round(n * 0.78);
    this.nodes = Array.from({ length: n }, (_, i) => ({
      x: R(), y: R(), ph: R() * 6.28, sp: 0.25 + R() * 0.5, amp: 1.5 + R() * 3, r: 0.9 + R() * 1.3, inShape: i < this.nShape,
    }));
    this.linkD = Math.max(34, Math.min(90, Math.sqrt(r.width * r.height / n) * 1.55));
    this.shapeIdx = (this.seed - 1) % SHAPES.length;
    this.applyShape(R, false);
    this.newPath();
    this.kick();
  }

  // מעבר לצורה: לכל נקודה נקבע יעד חדש. הנקודות שבצורה משובצות לפי סדר, כדי שהמעבר ייראה כמו התארגנות ולא כמו פיצוץ
  applyShape(R = Math.random, animate = true) {
    const sh = SHAPES[this.shapeIdx];
    const { pts, base, top } = sampleShape(sh, this.nShape, this.w, this.h, R);
    const key = p => p[1] * 0.6 + p[0];
    const order = this.nodes.slice(0, this.nShape).map((n, i) => i).sort((a, b) => key([this.nodes[a].x, this.nodes[a].y]) - key([this.nodes[b].x, this.nodes[b].y]));
    const sorted = pts.slice().sort((a, b) => key(a) - key(b));
    order.forEach((ni, k) => { const n = this.nodes[ni]; n.fx = n.x; n.fy = n.y; [n.tx, n.ty] = sorted[k] || [R(), R()]; });
    for (let i = this.nShape; i < this.nodes.length; i++) {               // נקודות רקע: מפוזרות סביב
      const n = this.nodes[i]; n.fx = n.x; n.fy = n.y; n.tx = R(); n.ty = R();
    }
    this.anchorBase = base; this.anchorTop = top;
    if (!animate) this.nodes.forEach(n => { n.x = n.tx; n.y = n.ty; });
    this.morph = animate ? { t0: null, dur: 1.6 } : null;
  }

  // סבב חדש: מוצא בבסיס הצורה ויעד בפסגה שלה
  newPath() {
    const N = this.nodes, A = N.map(n => [n.x * this.w, n.y * this.h]);
    this.A = A;
    const near = ([x, y]) => N.reduce((m, n, i) => (n.inShape && Math.hypot(n.x - x, n.y - y) < Math.hypot(N[m].x - x, N[m].y - y) ? i : m), 0);
    const start = near(this.anchorBase), target = near(this.anchorTop);
    this.g = { start, target, lit: new Map([[start, -1]]), order: [start], edges: [], next: null, doneAt: null, t0: null };
  }

  // קפיצה אחת או שתיים: מצומת מואר (בדרך כלל מהאחרונים) אל שכן שעוד לא מואר, עם נטייה לכיוון היעד
  grow(t) {
    const G = this.g, A = this.A, T = A[G.target], reach = this.linkD * 1.2;
    const d = (i, j) => Math.hypot(A[i][0] - A[j][0], A[i][1] - A[j][1]);
    const n = 1 + (Math.random() < 0.5) + (Math.random() < 0.25);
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
      if (best) G.edges.push({ a: best[0], b: best[1], t0: t, dur: 0.22 + Math.random() * 0.14 });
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
      const both = this.nodes[i].inShape && this.nodes[j].inShape;
      const a = (1 - d / this.linkD) * Math.max(both ? 0.35 : 0, life - 0.25 + (both ? 0.3 : 0)) * (this.light ? 0.35 : 0.42) * (both ? 1 : 0.5);
      if (a < 0.02) continue;
      ctx.strokeStyle = rgba(base, a);
      ctx.beginPath(); ctx.moveTo(P[i][0], P[i][1]); ctx.lineTo(P[j][0], P[j][1]); ctx.stroke();
    }
    for (let i = 0; i < P.length; i++) {
      const n = this.nodes[i];
      const tw = 0.45 + 0.35 * Math.sin(t * 1.3 * n.sp + n.ph);
      ctx.fillStyle = rgba(base, (this.light ? tw * 0.8 : tw) * (n.inShape ? 1 : 0.45));
      ctx.beginPath(); ctx.arc(P[i][0], P[i][1], n.r, 0, 6.283); ctx.fill();
    }
    this.drawPath(t, P);
  }

  drawPath(t, P) {
    const { ctx, base } = this;
    if (this.morph) {                                              // הנקודות בדרך לצורה הבאה: בלי צמיחה
      this.morph.t0 ??= t;
      const k = Math.min(1, (t - this.morph.t0) / this.morph.dur), e = ease(k);
      this.nodes.forEach(n => { n.x = n.fx + (n.tx - n.fx) * e; n.y = n.fy + (n.ty - n.fy) * e; });
      if (k < 1) return;
      this.morph = null;
    }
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
    if (G.doneAt == null && t >= G.next) { this.grow(t); G.next = t + 0.16 + Math.random() * 0.14; if (G.edges.length > 70 && !G.edges.some(e => e.b === G.target)) G.edges.push({ a: G.order[G.order.length - 1], b: G.target, t0: t, dur: 0.4 }); }
    for (const e of G.edges) if (!G.lit.has(e.b) && t >= e.t0 + e.dur) { G.lit.set(e.b, t); G.order.push(e.b); if (e.b === G.target) G.doneAt = t; }
    let fade = 1;
    if (G.doneAt != null && t > G.doneAt + HOLD) fade = Math.max(0, 1 - (t - G.doneAt - HOLD) / FADE);
    if (G.doneAt != null && t > G.doneAt + HOLD + FADE) {
      this.shapeIdx = (this.shapeIdx + 1) % SHAPES.length;
      this.applyShape();
      this.g = null; return;
    }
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
