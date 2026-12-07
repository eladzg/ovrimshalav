// מוח חי: נקודות שמסודרות בצורת מוח אנושי (מבט מהצד: אונות, חריצים, מוחון וגזע מוח),
// מחוברות לשכנים הקרובים כמו נוירונים. נוירונים יורים מעצמם, האות עובר לאורך הקשרים לשכנים,
// וחלק מהם יורים בתורם, כך שהפעילות מתפשטת במפלים קטנים. מדי כמה שניות גל חזק עולה מגזע המוח
// ומדליק את כל קליפת המוח: רגע של "הבנה".
// עוצר כשהאיור מחוץ למסך או כשהלשונית ברקע. עם "הפחתת תנועה" מוצגת תמונה סטטית.

const ORANGE = [236, 140, 28];
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ---------- צורת המוח (ריבוע יחידה, y כלפי מטה, המצח משמאל) ----------
const AR = 1.32;
const CEREBRUM = [[0.10, 0.50], [0.07, 0.40], [0.09, 0.29], [0.15, 0.19], [0.24, 0.11], [0.35, 0.06], [0.47, 0.04], [0.59, 0.05],
  [0.70, 0.09], [0.80, 0.16], [0.88, 0.25], [0.93, 0.36], [0.94, 0.47], [0.91, 0.56], [0.85, 0.62], [0.76, 0.63], [0.68, 0.66],
  [0.60, 0.69], [0.50, 0.71], [0.40, 0.70], [0.31, 0.66], [0.24, 0.61], [0.20, 0.57], [0.15, 0.58]];
const STEM = [[0.57, 0.68], [0.60, 0.96], [0.67, 0.96], [0.69, 0.70]];
const CEREB = { cx: 0.77, cy: 0.71, rx: 0.13, ry: 0.085 };
const SULCI = [
  [[0.25, 0.53], [0.33, 0.50], [0.42, 0.46], [0.52, 0.42], [0.62, 0.40]],          // החריץ הצידי (סילביוס)
  [[0.53, 0.05], [0.51, 0.16], [0.48, 0.27], [0.46, 0.38]],                         // החריץ המרכזי
  [[0.14, 0.33], [0.22, 0.25], [0.31, 0.19], [0.40, 0.15]],                         // פיתול מצחי עליון
  [[0.16, 0.44], [0.25, 0.38], [0.34, 0.33], [0.40, 0.30]],                         // פיתול מצחי תחתון
  [[0.60, 0.14], [0.66, 0.24], [0.74, 0.32], [0.83, 0.38]],                         // אונה קודקודית
  [[0.80, 0.22], [0.86, 0.33], [0.88, 0.46]],                                       // אונה עורפית
  [[0.31, 0.60], [0.42, 0.58], [0.53, 0.56], [0.64, 0.53], [0.74, 0.52]],           // פיתול רקתי
];
function pip(P, x, y) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
  }
  return c;
}
function along(L, n) {
  const seg = []; let tot = 0;
  for (let i = 1; i < L.length; i++) { const d = Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); seg.push(d); tot += d; }
  return Array.from({ length: n }, (_, k) => {
    let at = (k + 0.5) / n * tot, i = 0;
    while (i < seg.length - 1 && at > seg[i]) { at -= seg[i]; i++; }
    const f = seg[i] ? at / seg[i] : 0;
    return [L[i][0] + (L[i + 1][0] - L[i][0]) * f, L[i][1] + (L[i + 1][1] - L[i][1]) * f];
  });
}
const inCereb = (x, y) => ((x - CEREB.cx) / CEREB.rx) ** 2 + ((y - CEREB.cy) / CEREB.ry) ** 2 <= 1;
const inBrain = (x, y) => pip(CEREBRUM, x, y) || inCereb(x, y) || pip(STEM, x, y);

function brainPoints(n, R) {
  const pts = [];
  const j = () => (R() - 0.5) * 0.012;
  const nOut = Math.round(n * 0.3), nSul = Math.round(n * 0.22), nCb = Math.round(n * 0.1), nStem = Math.round(n * 0.05);
  along(CEREBRUM.concat([CEREBRUM[0]]), nOut).forEach(([x, y]) => pts.push([x + j(), y + j(), 'cortex']));
  const sulLen = SULCI.map(L => L.length);
  const tot = sulLen.reduce((a, b) => a + b, 0);
  SULCI.forEach((L, i) => along(L, Math.max(3, Math.round(nSul * sulLen[i] / tot))).forEach(([x, y]) => pts.push([x + j(), y + j(), 'cortex'])));
  for (let k = 0; k < nCb; k++) {                                         // מוחון: שורות דקות (folia)
    const a = (k / nCb) * Math.PI * 2, r = 0.55 + 0.45 * ((k * 7) % 5) / 4;
    pts.push([CEREB.cx + Math.cos(a) * CEREB.rx * r, CEREB.cy + Math.sin(a) * CEREB.ry * r, 'cereb']);
  }
  along(STEM.slice(0, 2), Math.ceil(nStem / 2)).concat(along(STEM.slice(2), Math.floor(nStem / 2))).forEach(([x, y]) => pts.push([x, y, 'stem']));
  for (let g = 0; pts.length < n && g < n * 80; g++) {
    const x = R(), y = R();
    if (pip(CEREBRUM, x, y)) pts.push([x, y, 'cortex']);
  }
  return pts;
}

class Brain {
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
    // המוח ממורכז ומותאם לגודל האיור
    const pad = 0.07, iw = r.width * (1 - 2 * pad), ih = r.height * (1 - 2 * pad);
    const bh = Math.min(ih, iw / AR), bw = bh * AR, ox = (r.width - bw) / 2, oy = (r.height - bh) / 2;
    const n = Math.round(Math.min(190, Math.max(90, (bw * bh) / 650)));
    this.nodes = brainPoints(n, R).map(([x, y, kind]) => ({
      x: ox + x * bw, y: oy + y * bh, kind, ph: R() * 6.28, sp: 0.3 + R() * 0.5, amp: 0.6 + R() * 1.4, r: 0.8 + R() * 1.1,
      v: 0, ref: 0,
    }));
    // נקודות רקע מעטות סביב המוח
    for (let k = 0; k < 16; k++) {
      const x = R() * r.width, y = R() * r.height;
      if (!inBrain((x - ox) / bw, (y - oy) / bh)) this.nodes.push({ x, y, kind: 'bg', ph: R() * 6.28, sp: 0.3, amp: 2, r: 0.8, v: 0, ref: 0 });
    }
    // קשרים: כל נוירון לשלושה-ארבעה השכנים הקרובים (לא לנקודות הרקע)
    const N = this.nodes, maxD = bh * 0.14, edges = new Map(), adj = N.map(() => []);
    N.forEach((a, i) => {
      if (a.kind === 'bg') return;
      const near = N.map((b, j) => [j, Math.hypot(a.x - b.x, a.y - b.y)]).filter(([j, d]) => j !== i && N[j].kind !== 'bg' && d < maxD).sort((p, q) => p[1] - q[1]).slice(0, 3 + (i % 2));
      near.forEach(([j, d]) => { const k = i < j ? i + '-' + j : j + '-' + i; if (!edges.has(k)) { edges.set(k, { a: Math.min(i, j), b: Math.max(i, j), d, ph: R() * 6.28 }); adj[i].push([j, d]); adj[j].push([i, d]); } });
    });
    this.edges = [...edges.values()]; this.adj = adj;
    this.stem = N.map((n, i) => i).filter(i => N[i].kind === 'stem');
    this.pulses = []; this.nextSpont = 0; this.nextWave = 2.5; this.boostUntil = -1;
    this.bw = bw; this.bh = bh;
    if (this.still) { for (let k = 0; k < 14; k++) N[Math.floor(R() * N.length)].v = 0.4 + R() * 0.6; }
    this.kick();
  }

  // אזורים שבהם יש טקסט מעל האיור: המלבנים של שורות הטקסט עצמן (לא של כל הקופסה), ושל כפתורים
  textRects() {
    const box = this.el.parentElement; if (!box) return [];
    const cr = this.cv.getBoundingClientRect(), out = [];
    const add = r => { if (r.width && r.height && r.right > cr.left && r.left < cr.right && r.bottom > cr.top && r.top < cr.bottom) out.push([r.left - cr.left, r.top - cr.top, r.width, r.height]); };
    const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.textContent.trim() && !this.el.contains(n) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    const range = document.createRange();
    for (let n; (n = walk.nextNode());) { range.selectNodeContents(n); for (const r of range.getClientRects()) add(r); }
    box.querySelectorAll('.btn, button, input').forEach(b => { if (!this.el.contains(b)) add(b.getBoundingClientRect()); });
    return out;
  }

  kick() {
    if (this.raf || !this.w) return;
    let prev = null;
    const loop = now => {
      this.raf = null;
      const t = (now - this.t0) / 1000, dt = prev == null ? 0 : Math.min(0.05, t - prev); prev = t;
      if (!this.still) this.step(t, dt);
      if (!this.masks || t - (this.maskAt || 0) > 0.5) { this.masks = this.textRects(); this.maskAt = t; }
      this.draw(t);
      if (!this.still && this.visible && !document.hidden && document.body.contains(this.el)) this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  fire(i, t, p) {
    const n = this.nodes[i];
    if (t < n.ref) return;
    n.v = 1; n.ref = t + 0.9;
    const speed = this.bh * 1.1;                      // כמה מהר האות עובר לאורך קשר
    for (const [j, d] of this.adj[i]) {
      if (this.pulses.length > 500) break;
      this.pulses.push({ a: i, b: j, t0: t + Math.random() * 0.05, dur: d / speed + 0.05, p });
    }
  }

  step(t, dt) {
    const N = this.nodes;
    const boost = t < this.boostUntil;
    // ירי ספונטני: נוירון אקראי בקליפה
    if (t >= this.nextSpont) {
      const i = Math.floor(Math.random() * N.length);
      if (N[i].kind !== 'bg') this.fire(i, t, 0.42);
      this.nextSpont = t + 0.12 + Math.random() * 0.3;
    }
    // גל: מגזע המוח כלפי מעלה, עם סיכוי העברה גבוה
    if (t >= this.nextWave && this.stem.length) {
      this.stem.forEach(i => this.fire(i, t, 0.9));
      this.boostUntil = t + 1.6;
      this.nextWave = t + 7 + Math.random() * 3;
    }
    // אותות שהגיעו ליעד: הנוירון יורה בסבירות p
    const keep = [];
    for (const q of this.pulses) {
      if (t >= q.t0 + q.dur) { if (Math.random() < (boost ? Math.max(q.p, 0.82) : q.p)) this.fire(q.b, t, boost ? 0.85 : q.p * 0.92); }
      else keep.push(q);
    }
    this.pulses = keep;
    // דעיכה של ההפעלה
    const k = Math.exp(-dt / 0.45);
    for (const n of N) n.v *= k;
  }

  draw(t) {
    const { ctx, w, h, base, nodes: N } = this;
    ctx.clearRect(0, 0, w, h);
    const P = N.map(n => [n.x + Math.sin(t * n.sp + n.ph) * n.amp, n.y + Math.cos(t * n.sp * 0.8 + n.ph) * n.amp]);
    // הקשרים: קבועים, עמומים, ומאירים מעט כששני הקצוות פעילים
    ctx.lineWidth = 0.8;
    for (const e of this.edges) {
      const act = Math.max(N[e.a].v, N[e.b].v);
      const a = (this.light ? 0.18 : 0.2) + 0.08 * Math.sin(t * 0.6 + e.ph) + act * 0.35;
      ctx.strokeStyle = act > 0.15 ? rgba(ORANGE, a * act) : rgba(base, a);
      ctx.beginPath(); ctx.moveTo(P[e.a][0], P[e.a][1]); ctx.lineTo(P[e.b][0], P[e.b][1]); ctx.stroke();
    }
    // אותות בדרך: נקודת אור קטנה עם זנב קצר
    ctx.lineCap = 'round';
    for (const q of this.pulses) {
      const f = (t - q.t0) / q.dur; if (f <= 0 || f >= 1) continue;
      const [x1, y1] = P[q.a], [x2, y2] = P[q.b];
      const x = x1 + (x2 - x1) * f, y = y1 + (y2 - y1) * f, tf = Math.max(0, f - 0.25);
      ctx.strokeStyle = rgba(ORANGE, 0.55); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x1 + (x2 - x1) * tf, y1 + (y2 - y1) * tf); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = rgba([255, 214, 160], 0.9); ctx.beginPath(); ctx.arc(x, y, 1.3, 0, 6.283); ctx.fill();
    }
    // הנוירונים: נקודה בסיסית שנושמת, והילה כתומה כשהם יורים
    for (let i = 0; i < N.length; i++) {
      const n = N[i], [x, y] = P[i];
      const tw = 0.45 + 0.3 * Math.sin(t * 1.2 * n.sp + n.ph);
      ctx.fillStyle = rgba(base, (n.kind === 'bg' ? 0.3 : 0.85) * tw);
      ctx.beginPath(); ctx.arc(x, y, n.r, 0, 6.283); ctx.fill();
      if (n.v > 0.05) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 3 + n.v * 7);
        g.addColorStop(0, rgba([255, 220, 170], 0.95 * n.v)); g.addColorStop(0.35, rgba(ORANGE, 0.6 * n.v)); g.addColorStop(1, rgba(ORANGE, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 3 + n.v * 7, 0, 6.283); ctx.fill();
      }
    }
    // איפה שיש טקסט מעל: מחלישים את האיור לחצי שקוף, עם שוליים רכים
    if (this.masks?.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      if ('filter' in ctx) ctx.filter = 'blur(6px)';
      ctx.beginPath();
      for (const [x, y, w2, h2] of this.masks) ctx.rect(x - 6, y - 4, w2 + 12, h2 + 8);
      ctx.fill();
      ctx.restore();
    }
  }
}

// מפעיל כל איור שמתווסף לדף
const started = new WeakSet();
function boot(root = document) {
  root.querySelectorAll?.('[data-neural]').forEach(el => {
    if (started.has(el)) return;
    started.add(el);
    new Brain(el, Number(el.dataset.neural) || 1);
  });
}
if (typeof document !== 'undefined') {
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && (n.matches?.('[data-neural]') ? boot(n.parentNode) : boot(n))))).observe(document.documentElement, { childList: true, subtree: true });
  boot();
}
