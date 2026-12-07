// פס התקדמות זוהר: קפסולה כהה, מילוי זוהר שמתמלא מימין לשמאל (RTL), ניצוצות שזורמים לכיוון הראש,
// וראש בהיר בקצה המילוי. כל אלמנט עם data-glow="0..1" ו-data-tone="ok|done|behind|idle" מופעל לבד.
// עוצר כשלא נראה על המסך. עם "הפחתת תנועה": מילוי סטטי בלי ניצוצות.

const TONES = { ok: [88, 170, 240], done: [70, 205, 140], behind: [240, 168, 70], idle: [120, 140, 165] };
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mix = (c, k) => c.map(v => Math.round(v + (255 - v) * k));

function capsule(ctx, x, y, w, h) {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(x + r, y + h); ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
}

class Bar {
  constructor(el) {
    this.el = el;
    this.v = Math.max(0, Math.min(1, Number(el.dataset.glow) || 0));
    this.c = TONES[el.dataset.tone] || TONES.ok;
    this.cv = document.createElement('canvas');
    this.cv.setAttribute('aria-hidden', 'true');
    el.appendChild(this.cv);
    this.ctx = this.cv.getContext('2d');
    this.t0 = performance.now();
    this.parts = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random() * 1.3, sp: 0.04 + Math.random() * 0.12, ph: Math.random() * 6.28 }));
    this.visible = true;
    new ResizeObserver(() => this.size()).observe(el);
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { this.visible = es[0].isIntersecting; this.kick(); }).observe(el);
    document.addEventListener('visibilitychange', () => this.kick());
    this.size();
  }
  size() {
    const r = this.el.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.cv.width = r.width * dpr; this.cv.height = r.height * dpr;
    this.cv.style.width = r.width + 'px'; this.cv.style.height = r.height + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.kick();
  }
  kick() {
    if (this.raf || !this.w) return;
    const loop = now => {
      this.raf = null;
      const t = (now - this.t0) / 1000;
      this.draw(t);
      const growing = t < 1.4;
      if ((!still || growing) && this.visible && !document.hidden && document.body.contains(this.el)) this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  draw(t) {
    const { ctx, w, h, c } = this;
    const pad = 4, x = pad, y = pad, bw = w - pad * 2, bh = h - pad * 2;
    const grow = still ? 1 : 1 - Math.pow(1 - Math.min(1, t / 1.3), 3);
    const v = this.v * grow, fw = bw * v;
    ctx.clearRect(0, 0, w, h);
    // המסגרת: קפסולה כהה עם קו זוהר עדין
    capsule(ctx, x, y, bw, bh);
    ctx.fillStyle = '#0D1828'; ctx.fill();
    ctx.save(); ctx.shadowColor = rgba(c, 0.7); ctx.shadowBlur = 6;
    ctx.strokeStyle = rgba(c, this.v ? 0.55 : 0.25); ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
    if (fw < 1) return;
    // המילוי, מימין לשמאל
    const fx = x + bw - fw;
    ctx.save(); capsule(ctx, x, y, bw, bh); ctx.clip();
    const g = ctx.createLinearGradient(x + bw, 0, fx, 0);
    g.addColorStop(0, rgba(c, 0.18)); g.addColorStop(0.7, rgba(c, 0.38)); g.addColorStop(1, rgba(mix(c, 0.3), 0.75));
    ctx.fillStyle = g; ctx.fillRect(fx, y, fw, bh);
    // הבהוב שעובר לאורך המילוי
    if (!still) {
      const sx = x + bw - ((t * 0.35) % 1.4) * (fw + 60) + 30;
      const sg = ctx.createLinearGradient(sx - 30, 0, sx + 30, 0);
      sg.addColorStop(0, rgba(c, 0)); sg.addColorStop(0.5, rgba(mix(c, 0.6), 0.25)); sg.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = sg; ctx.fillRect(Math.max(fx, sx - 30), y, 60, bh);
    }
    // ניצוצות: זורמים לכיוון הראש ומהבהבים
    for (const p of this.parts) {
      const px = x + bw - ((p.x + (still ? 0 : t * p.sp)) % 1) * fw;
      const py = y + 1.5 + p.y * (bh - 3);
      const a = (0.35 + 0.65 * Math.abs(Math.sin(t * 3 * p.sp * 10 + p.ph))) * (0.4 + 0.6 * (1 - (px - fx) / fw));
      ctx.fillStyle = rgba(mix(c, 0.65), a);
      ctx.beginPath(); ctx.arc(px, py, p.s * 0.75, 0, 6.283); ctx.fill();
    }
    ctx.restore();
    // הראש: נקודה בהירה עם הילה, בקצה המילוי
    const hx = fx + 1, hy = y + bh / 2;
    const pulse = still ? 1 : 0.85 + 0.15 * Math.sin(t * 4);
    const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, bh * 1.6);
    hg.addColorStop(0, rgba([255, 255, 255], 0.9 * pulse)); hg.addColorStop(0.25, rgba(mix(c, 0.5), 0.6 * pulse)); hg.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, bh * 1.6, 0, 6.283); ctx.fill();
  }
}

const started = new WeakSet();
function boot(root) {
  root.querySelectorAll?.('[data-glow]').forEach(el => { if (!started.has(el)) { started.add(el); new Bar(el); } });
}
if (typeof document !== 'undefined') {
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && (n.matches?.('[data-glow]') ? boot(n.parentNode) : boot(n))))).observe(document.documentElement, { childList: true, subtree: true });
  boot(document);
}
