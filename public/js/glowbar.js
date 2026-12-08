// פס התקדמות: קפסולה כהה, מילוי עדין שמתמלא מימין לשמאל (RTL), ובתוכו נקודות חיות שזזות מעט ו"נושמות". כל אלמנט עם data-glow="0..1" ו-data-tone="ok|done|behind|idle" מופעל לבד.
// עוצר כשלא נראה על המסך. עם "הפחתת תנועה": מילוי סטטי בלי ניצוצות.

const TONES = { ok: [88, 170, 240], done: [70, 205, 140], behind: [240, 168, 70], idle: [120, 140, 165] };
const stillMq = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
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
      if ((!(stillMq || document.documentElement.dataset.motion === 'reduce') || growing) && this.visible && !document.hidden && document.body.contains(this.el)) this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  draw(t) {
    const { ctx, w, h, c } = this;
    const pad = 4, x = pad, y = pad, bw = w - pad * 2, bh = h - pad * 2;
    const grow = (stillMq || document.documentElement.dataset.motion === 'reduce') ? 1 : 1 - Math.pow(1 - Math.min(1, t / 1.3), 3);
    const v = this.v * grow, fw = bw * v;
    ctx.clearRect(0, 0, w, h);
    // המסגרת: קפסולה כהה עם קו זוהר עדין
    capsule(ctx, x, y, bw, bh);
    ctx.fillStyle = '#0D1828'; ctx.fill();
    ctx.save(); ctx.shadowColor = rgba(c, 0.7); ctx.shadowBlur = 3;
    ctx.strokeStyle = rgba(c, this.v ? 0.55 : 0.25); ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
    if (fw < 1) return;
    // המילוי, מימין לשמאל
    const fx = x + bw - fw;
    ctx.save(); capsule(ctx, x, y, bw, bh); ctx.clip();
    const g = ctx.createLinearGradient(x + bw, 0, fx, 0);
    g.addColorStop(0, rgba(c, 0.14)); g.addColorStop(1, rgba(c, 0.3));
    ctx.fillStyle = g; ctx.fillRect(fx, y, fw, bh);
    // נקודות חיות: כל אחת זזה מעט סביב מקומה ו"נושמת" (גודל ובהירות עולים ויורדים לאט)
    for (const p of this.parts) {
      const wx = (stillMq || document.documentElement.dataset.motion === 'reduce') ? 0 : Math.sin(t * p.sp * 6 + p.ph) * 3;
      const wy = (stillMq || document.documentElement.dataset.motion === 'reduce') ? 0 : Math.cos(t * p.sp * 5 + p.ph * 1.3) * 1.2;
      const px = x + bw - p.x * fw + wx;
      const py = y + 2 + p.y * (bh - 4) + wy;
      const br = (stillMq || document.documentElement.dataset.motion === 'reduce') ? 0.6 : 0.5 + 0.5 * Math.sin(t * (0.8 + p.sp * 4) + p.ph);
      ctx.fillStyle = rgba(mix(c, 0.55), 0.25 + 0.6 * br);
      ctx.beginPath(); ctx.arc(px, py, p.s * (0.55 + 0.35 * br), 0, 6.283); ctx.fill();
    }
    ctx.restore();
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
