// Hero background animation (illustrative only, no market data).
// Hero: an abstract signal-convergence field. Four families of strands (the
// legend's signal types) flow through three analysis planes into one focal
// point. It is illustrative only and contains no simulated market data.
(() => {
  const canvas = $("#signal-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let energy = 0,
    energyBase = 0,
    energyTarget = 0,
    w = 0,
    h = 0,
    scale = 1,
    frame = 0,
    visible = true,
    base = null,
    strands = [],
    particles = [],
    px = 0,
    py = 0,
    tx = 0,
    ty = 0,
    t0 = performance.now();
  const families = [
    [143, 230, 193],
    [180, 196, 188],
    [143, 230, 193],
    [180, 196, 188],
  ];
  function focus() {
    return { x: w * 0.72 + px * 14, y: h * 0.5 + py * 10 };
  }
  function build() {
    strands = [];
    const f = focus();
    for (let fam = 0; fam < 4; fam++) {
      const sy = h * (0.16 + fam * 0.225);
      for (let i = 0; i < 14; i++) {
        const o = (i - 6.5) * h * 0.0042,
          spread = (fam - 1.5) * h * 0.012 + o * 0.25;
        strands.push({
          fam,
          p0: { x: w * 0.02, y: sy + o },
          p1: { x: w * 0.34, y: sy + o * 1.1 },
          p2: { x: w * 0.5, y: f.y + spread * 2.2 },
          p3: { x: f.x, y: f.y + spread * 0.2 },
          accent: fam === 0 || fam === 2,
          i,
        });
      }
    }
    const keep = particles.length;
    particles = keep
      ? particles.map((p, k) => ({ ...p, s: strands[(k * 7) % strands.length] }))
      : Array.from({ length: Math.min(110, Math.round(w / 9)) }, (_, k) => ({
          s: strands[(k * 7) % strands.length],
          t: Math.random(),
          v: 0.035 + Math.random() * 0.05,
          r: 0.6 + Math.random() * 1.3,
        }));
    // Static layer: strands, planes and scale ticks rendered once per resize/parallax step.
    if (!base || base.width !== canvas.width || base.height !== canvas.height) {
      base = document.createElement("canvas");
      base.width = canvas.width;
      base.height = canvas.height;
    }
    const b = base.getContext("2d");
    b.setTransform(1, 0, 0, 1, 0, 0);
    b.clearRect(0, 0, base.width, base.height);
    b.setTransform(scale, 0, 0, scale, 0, 0);
    b.strokeStyle = "rgba(226,240,233,.07)";
    b.lineWidth = 1;
    for (let x = w * 0.08; x < w; x += w * 0.06) {
      b.beginPath();
      b.moveTo(x, h * 0.06);
      b.lineTo(x, h * 0.06 + 5);
      b.moveTo(x, h * 0.94);
      b.lineTo(x, h * 0.94 - 5);
      b.stroke();
    }
    for (const s of strands) {
      const g = b.createLinearGradient(s.p0.x, 0, s.p3.x, 0),
        c = families[s.fam].join(",");
      g.addColorStop(0, `rgba(${c},0)`);
      g.addColorStop(0.35, `rgba(${c},${s.accent ? 0.22 : 0.12})`);
      g.addColorStop(1, `rgba(${c},${s.accent ? 0.5 : 0.26})`);
      b.strokeStyle = g;
      b.lineWidth = s.i === 6 || s.i === 7 ? 0.9 : 0.55;
      b.beginPath();
      b.moveTo(s.p0.x, s.p0.y);
      b.bezierCurveTo(s.p1.x, s.p1.y, s.p2.x, s.p2.y, s.p3.x, s.p3.y);
      b.stroke();
    }
    for (let k = 0; k < 3; k++) {
      const x = w * (0.42 + k * 0.085),
        top = h * (0.14 + k * 0.07),
        bot = h * (0.86 - k * 0.07),
        sl = w * 0.045;
      b.beginPath();
      b.moveTo(x, top);
      b.lineTo(x + sl, top + h * 0.05);
      b.lineTo(x + sl, bot + h * 0.05);
      b.lineTo(x, bot);
      b.closePath();
      const g = b.createLinearGradient(x, 0, x + sl, 0);
      g.addColorStop(0, "rgba(143,230,193,.02)");
      g.addColorStop(1, "rgba(143,230,193,.085)");
      b.fillStyle = g;
      b.fill();
      b.strokeStyle = "rgba(143,230,193,.22)";
      b.lineWidth = 0.7;
      b.stroke();
    }
  }
  function at(s, t) {
    const u = 1 - t;
    return {
      x: u * u * u * s.p0.x + 3 * u * u * t * s.p1.x + 3 * u * t * t * s.p2.x + t * t * t * s.p3.x,
      y: u * u * u * s.p0.y + 3 * u * u * t * s.p1.y + 3 * u * t * t * s.p2.y + t * t * t * s.p3.y,
    };
  }
  function draw(now, dt) {
    ctx.clearRect(0, 0, w, h);
    if (base) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(base, 0, 0);
      ctx.restore();
    }
    const f = focus(),
      time = (now - t0) / 1000;
    ctx.globalCompositeOperation = "lighter";
    for (const p of particles) {
      p.t += p.v * dt * (1 + energy * 3.2);
      if (p.t > 1) p.t -= 1;
      const q = at(p.s, p.t),
        near = Math.pow(p.t, 3),
        a = Math.sin(Math.PI * Math.min(1, p.t * 1.15)) * 0.9;
      ctx.fillStyle = `rgba(${p.s.accent ? "200,245,225" : "226,240,233"},${(0.25 + near * 0.75) * a})`;
      ctx.beginPath();
      ctx.arc(q.x, q.y, p.r * (1 + near * 0.6), 0, 6.283);
      ctx.fill();
    }
    // Focal glow and slow concentric rings: the point where evidence converges.
    const glow = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, h * 0.22);
    glow.addColorStop(0, `rgba(143,230,193,${0.28 + energy * 0.3})`);
    glow.addColorStop(0.4, "rgba(143,230,193,.06)");
    glow.addColorStop(1, "rgba(143,230,193,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(f.x, f.y, h * 0.22, 0, 6.283);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    for (let k = 0; k < 3; k++) {
      const ph = (time * (0.22 + energy * 0.5) + k / 3) % 1,
        r = 8 + ph * h * 0.2;
      ctx.strokeStyle = `rgba(143,230,193,${0.45 * (1 - ph)})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, 6.283);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(200,245,225,.9)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y - h * 0.075);
    ctx.lineTo(f.x, f.y + h * 0.075);
    ctx.stroke();
    ctx.fillStyle = "#e6fff4";
    ctx.shadowColor = "#8fe6c1";
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 3.2 + energy * 2.5, 0, 6.283);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  let lastT = performance.now(),
    builtAt = { x: 0, y: 0 };
  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    px += (tx - px) * 0.05;
    py += (ty - py) * 0.05;
    energyTarget = Math.max(energyBase, energyTarget - dt * 0.9);
    energy += (energyTarget - energy) * Math.min(1, dt * 4);
    if (Math.abs(px - builtAt.x) > 0.04 || Math.abs(py - builtAt.y) > 0.04) {
      build();
      builtAt = { x: px, y: py };
    }
    draw(now, dt);
    if (visible && !document.hidden && !reduced.matches) frame = requestAnimationFrame(loop);
  }
  function start() {
    cancelAnimationFrame(frame);
    lastT = performance.now();
    if (reduced.matches) {
      draw(performance.now(), 0);
      return;
    }
    frame = requestAnimationFrame(loop);
  }
  function size() {
    const r = canvas.getBoundingClientRect();
    w = r.width;
    h = r.height;
    if (!w || !h) return;
    scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    build();
    if (reduced.matches) {
      for (const p of particles) p.t = Math.random();
      draw(performance.now(), 0);
    }
  }
  new ResizeObserver(size).observe(canvas);
  size();
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) start();
    else cancelAnimationFrame(frame);
  }).observe(canvas);
  if (matchMedia("(pointer:fine)").matches)
    addEventListener(
      "pointermove",
      (e) => {
        tx = (e.clientX / innerWidth) * 2 - 1;
        ty = (e.clientY / innerHeight) * 2 - 1;
      },
      { passive: true },
    );
  reduced.addEventListener("change", start);
  document.addEventListener("oracle:energy", (e) => {
    const d = e.detail || {};
    if ("base" in d) energyBase = d.base;
    if ("pulse" in d) energyTarget = Math.min(1, Math.max(energyTarget, d.pulse));
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && visible) start();
  });
  start();
})();

$('.header-nav a[href="#history-panel"]').addEventListener("click", () => {
  $("#history-panel").open = true;
});
