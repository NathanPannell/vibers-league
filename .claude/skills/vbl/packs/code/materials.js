// ---- PACK: materials (alive materials: jelly, slime, glass, ice, chrome, bubble, clay, fur + animation kit, backdrops, post passes, presets) ----
// One committed, ALIVE material look instead of flat shapes with glow. Reference + screenshots: packs/art/README.md, gallery: packs/art/gallery.html
// Headline looks are redrawn every frame (jelly, slime, glass, ice, chrome, bubble, clay, fur); crochet/knit/felt/paper/riso are secondary (baked textures).
//   MAT.style('jelly')                palette + backdrop + post pass for one look; also sets THEME.bg/accent/players
//   GAME.draw(){ MAT.backdrop(); ... MAT.body(p) / MAT.block(x,y,w,h,col,obj) ... ; MAT.fx(); MAT.hud(); }
//   events: MAT.jump(p) MAT.land(p) MAT.hit(p) MAT.blink(p) MAT.melt(p) MAT.splat(x,y,r,col) MAT.shatter(x,y,r) MAT.crack(o) MAT.pop(x,y,r)
//   on('draw', () => MAT.post());     full-frame pass (grain / riso / paper) over everything, HUD included
// All positions are centres, sizes in CSS px (use U). Textures are baked once into offscreen canvases (keyed by colour + size bucket);
// soft bodies, refraction, eyes and effects are recomputed every frame. State lives on the objects you pass (obj._m, obj._soft).
const MAT_CTX = () => ctx;
const MAT = (() => {
  const TAU = Math.PI * 2;
  let ctx = MAT_CTX(), clockOv = null, dprOv = null, stepFps = 0;   // swappable, so MAT.bake can record into offscreen frames
  const raw = () => clockOv ?? performance.now() / 1000;
  const clock = () => { const t = raw(); return stepFps ? Math.floor(t * stepFps) / stepFps : t; };
  const dpr = () => dprOv || Math.max(1, Math.min(2, (ctx.canvas.width / W) || 1));
  const stats = { bakes: 0, bakeMs: 0, size: 0 };

  // ---------- rng + colour ----------
  const rng32 = s => () => { s = s + 0x6D2B79F5 | 0; let x = Math.imul(s ^ s >>> 15, 1 | s); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
  const rgbMemo = new Map();
  const hex = h => { let c = rgbMemo.get(h); if (c) return c; let s = String(h).replace('#', ''); if (s.length === 3) s = [...s].map(x => x + x).join(''); const n = parseInt(s.slice(0, 6), 16) || 0; c = [n >> 16 & 255, n >> 8 & 255, n & 255]; rgbMemo.set(h, c); return c; };
  const DARK = [46, 24, 50], LIGHT = [255, 246, 226];        // shadows lean plum, highlights lean cream (never pure black/white)
  const lerp = (a, b, k) => a + (b - a) * k;
  const mixc = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const shadeC = (col, k) => { const c = hex(col); return k < 0 ? mixc(c, DARK, Math.min(1, -k)) : mixc(c, LIGHT, Math.min(1, k)); };
  const tone = (col, k, a = 1) => css(shadeC(col, k), a);
  const toHex = c => '#' + c.map(v => (Math.max(0, Math.min(255, v | 0)) + 256).toString(16).slice(1)).join('');
  const shadeHex = (col, k) => toHex(shadeC(col, k));

  // ---------- bake cache ----------
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const cache = new Map(), bigCache = new Map();
  function bake(key, w, h, paint, store = cache, max = 320) {
    let c = store.get(key);
    if (c) { store.delete(key); store.set(key, c); return c; }           // LRU touch
    const t0 = performance.now();
    c = canvas(w, h); c.s = 1; c.ax = 0; c.ay = 0;
    paint(c.getContext('2d'), c);
    store.set(key, c); if (store.size > max) store.delete(store.keys().next().value);
    stats.bakes++; stats.bakeMs += performance.now() - t0; stats.size = cache.size + bigCache.size;
    return c;
  }
  const qz = v => Math.max(2, Math.round(Math.exp(Math.round(Math.log(Math.max(2, v)) * 20) / 20)));  // ~5% size buckets
  // draw a baked sprite: c.s = device px per css px, (c.ax, c.ay) = anchor in css px
  function blit(c, x, y, sx = 1, sy = 1) { const k = 1 / c.s; ctx.drawImage(c, x - c.ax * sx, y - c.ay * sy, c.width * k * sx, c.height * k * sy); }

  // ---------- shapes ----------
  // points around (0,0) for a shape of half-size hw x hh; wob = low-frequency wobble, jit = per-point jitter
  function outline(shape, hw, hh, rnd, wob = 0, jit = 0, n = 0) {
    let pts = [];
    if (shape === 'tri' || shape === 'star' || shape === 'diamond') {
      let vs;
      if (shape === 'tri') vs = [[0, -hh], [hw, hh * 0.85], [-hw, hh * 0.85]];
      else if (shape === 'diamond') vs = [[0, -hh], [hw, 0], [0, hh], [-hw, 0]];
      else { vs = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? 0.46 : 1; vs.push([Math.cos(a) * hw * k, Math.sin(a) * hh * k]); } }
      const per = n || Math.max(3, Math.round(Math.max(hw, hh) / (shape === 'star' ? 10 : 6)));
      for (let i = 0; i < vs.length; i++) { const [ax, ay] = vs[i], [bx, by] = vs[(i + 1) % vs.length]; for (let j = 0; j < per; j++) pts.push([lerp(ax, bx, j / per), lerp(ay, by, j / per)]); }
    } else {
      const m = n || Math.max(22, Math.min(110, Math.round((hw + hh) / 2.2)));
      const ex = shape === 'rect' || shape === 'box' ? 5 : 2;          // superellipse: 2 = ellipse, 5 = soft box
      for (let i = 0; i < m; i++) { const a = i / m * TAU, c = Math.cos(a), s = Math.sin(a); pts.push([hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / ex), hh * Math.sign(s) * Math.pow(Math.abs(s), 2 / ex)]); }
    }
    const p1 = rnd() * TAU, p2 = rnd() * TAU, f1 = 2 + (rnd() * 2 | 0), f2 = 5 + (rnd() * 3 | 0), amp = wob + (shape === 'blob' ? 0.1 : 0);
    return pts.map(([x, y]) => { const a = Math.atan2(y / hh, x / hw), k = 1 + amp * (Math.sin(a * f1 + p1) * 0.6 + Math.sin(a * f2 + p2) * 0.4) + jit * (rnd() - 0.5); return [x * k, y * k]; });
  }
  function pathPoly(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); }
  function pathSmooth(g, pts) {
    const n = pts.length; g.beginPath(); const p = pts[n - 1], q = pts[0]; g.moveTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    g.closePath();
  }
  function walk(pts, step, f) {           // call f(x, y, tangentAngle) every `step` px along a closed outline
    let acc = step / 2;
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax);
      while (acc < L) { f(lerp(ax, bx, acc / L), lerp(ay, by, acc / L), ang); acc += step; }
      acc -= L;
    }
  }

  // ---------- shared sprites ----------
  function shadow(x, y, rx, ry = rx * 0.3, a = 0.32) {
    const c = bake('shadow', 64, 64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(40,20,36,1)'); gr.addColorStop(0.45, 'rgba(40,20,36,.55)'); gr.addColorStop(1, 'rgba(40,20,36,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
    const pa = ctx.globalAlpha; ctx.globalAlpha = pa * a; ctx.drawImage(c, x - rx, y - ry, rx * 2, ry * 2); ctx.globalAlpha = pa;
  }
  const glowSprite = () => bake('glow', 64, 64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(1, 'rgba(255,250,235,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  // paper fibre tile (white with warm fibres): multiply it over anything to make it paper
  const fibreTile = () => bake('fibre', 256, 256, g => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); const rnd = rng32(99);
    g.lineCap = 'round';
    for (let i = 0; i < 900; i++) {
      const x = rnd() * 256, y = rnd() * 256, a = rnd() * TAU, L = 3 + rnd() * 12, bend = (rnd() - 0.5) * 8, al = 0.06 + rnd() * 0.16;
      g.strokeStyle = `rgba(${110 + rnd() * 40 | 0},${90 + rnd() * 30 | 0},${70 + rnd() * 20 | 0},${al})`; g.lineWidth = 0.5 + rnd() * 0.7;
      for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
        const X = x + ox, Y = y + oy; if (X < -20 || X > 276 || Y < -20 || Y > 276) continue;
        g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * L / 2 - Math.sin(a) * bend, Y + Math.sin(a) * L / 2 + Math.cos(a) * bend, X + Math.cos(a) * L, Y + Math.sin(a) * L); g.stroke();
      }
    }
    for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(90,70,50,${rnd() * 0.18})`; g.fillRect(rnd() * 256, rnd() * 256, 1, 1); }
  });
  const noiseTile = i => bake('noise' + i, 128, 128, g => {
    const id = g.createImageData(128, 128), d = id.data, rnd = rng32(1234 + i * 77);
    for (let k = 0; k < d.length; k += 4) { const v = (rnd() + rnd() + rnd()) / 3 * 255; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255; }
    g.putImageData(id, 0, 0);
  });
  const feltTile = col => bake(`felttile|${col}`, 160, 160, g => {     // tileable felt fibres in one colour (alpha tile, draw over a fill)
    const r2 = rng32(5); g.lineWidth = 0.7; g.lineCap = 'round';
    for (let i = 0; i < 2600; i++) { const x = r2() * 160, y = r2() * 160, a = r2() * TAU, l = 1.5 + r2() * 4; g.strokeStyle = tone(col, (r2() - 0.5) * 0.6, 0.6);
      for (const ox of [-160, 0, 160]) for (const oy of [-160, 0, 160]) { if (x + ox < -8 || x + ox > 168 || y + oy < -8 || y + oy > 168) continue; g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } }
  });
  const vignette = () => bake('vignette', 256, 256, g => { const gr = g.createRadialGradient(128, 128, 60, 128, 128, 182); gr.addColorStop(0, 'rgba(46,24,50,0)'); gr.addColorStop(1, 'rgba(46,24,50,1)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); });

  // ---------- yarn: one loop (a leg of a stitch) with ply twist ----------
  const DYE = [0, -0.06, 0.06, -0.11, 0.1];
  function loopSprite(col, w, h, v = 0) {
    const s = dpr();
    return bake(`loop|${col}|${w.toFixed(1)}|${h.toFixed(1)}|${v}|${s}`, w * s + 2, h * s + 2, (g, c) => {
      c.s = s; c.ax = c.width / s / 2; c.ay = c.height / s / 2; g.translate(c.width / 2, c.height / 2); g.scale(s, s);
      const dk = DYE[v % DYE.length], rx = w / 2, ry = h / 2;
      g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU);
      const gr = g.createLinearGradient(-rx, 0, rx, 0);
      gr.addColorStop(0, tone(col, dk - 0.42)); gr.addColorStop(0.32, tone(col, dk + 0.2)); gr.addColorStop(0.62, tone(col, dk + 0.02)); gr.addColorStop(1, tone(col, dk - 0.5));
      g.fillStyle = gr; g.fill();
      const gl = g.createLinearGradient(0, -ry, 0, ry);
      gl.addColorStop(0, tone(col, -0.55, 0.65)); gl.addColorStop(0.28, tone(col, 0, 0)); gl.addColorStop(0.72, tone(col, 0, 0)); gl.addColorStop(1, tone(col, -0.6, 0.7));
      g.fillStyle = gl; g.fill();
      g.save(); g.clip(); g.lineWidth = Math.max(0.45, w * 0.09);
      const st = Math.max(1.6, w * 0.5);
      for (let yy = -ry - w; yy < ry + w; yy += st) {                     // ply twist
        g.strokeStyle = tone(col, dk - 0.4, 0.55); g.beginPath(); g.moveTo(-rx, yy); g.lineTo(rx, yy - w * 0.7); g.stroke();
        g.strokeStyle = tone(col, dk + 0.4, 0.4); g.beginPath(); g.moveTo(-rx, yy + st * 0.35); g.lineTo(rx, yy + st * 0.35 - w * 0.7); g.stroke();
      }
      g.restore();
      g.strokeStyle = tone(col, -0.6, 0.55); g.lineWidth = Math.max(0.5, w * 0.06); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.stroke();
    });
  }
  // knit "V" stitch: two slanted loops meeting at the bottom
  function vSprite(col, sw, v = 0) {
    const s = dpr();
    return bake(`v|${col}|${sw.toFixed(1)}|${v}|${s}`, sw * 1.3 * s, sw * 1.25 * s, (g, c) => {
      c.s = s; c.ax = sw * 0.65; c.ay = sw * 0.62; g.scale(s, s); g.translate(c.ax, c.ay);
      const L = loopSprite(col, sw * 0.44, sw * 0.98, v), lw = L.width / L.s, lh = L.height / L.s;
      for (const side of [-1, 1]) { g.save(); g.translate(side * sw * 0.22, 0); g.rotate(side * 0.45); g.drawImage(L, -lw / 2, -lh / 2, lw, lh); g.restore(); }
    });
  }
  function knitInto(g, x0, y0, w, h, colorAt, sw) {
    const ph = sw * 0.72, cols = Math.ceil(w / sw) + 1, rows = Math.ceil(h / ph) + 2;
    g.fillStyle = tone(colorAt(0, 0), -0.68); g.fillRect(x0, y0, w, h);
    for (let r = -1; r < rows; r++) for (let c = 0; c < cols; c++) {
      const hsh = Math.imul(c * 73856093 ^ r * 19349663, 83492791) >>> 0, v = hsh % 11 < 8 ? hsh % 3 : 3 + (hsh >> 4) % 2;
      const sp = vSprite(colorAt(c, r), sw, v);
      g.drawImage(sp, x0 + c * sw + sw / 2 - sp.ax, y0 + r * ph - sp.ay, sp.width / sp.s, sp.height / sp.s);
    }
  }
  function edging(g, pts, col, sw) {      // crochet picot edge: loops standing across the outline
    const L = loopSprite(col, sw * 0.5, sw * 0.78, 0), lw = L.width / L.s, lh = L.height / L.s;
    walk(pts, sw * 0.46, (x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); g.drawImage(L, -lw / 2, -lh / 2, lw, lh); g.restore(); });
  }

  // ---------- googly / bead / clay eyes ----------
  // eyes in the current transform: googly (fur/paper/felt), bead (crochet/jelly/slime), clay. o.lid 0..1 closes them, o.look [x,y]
  function eyes(x, y, r, kind, o) {
    const tm = clock(), seed = o.seed || 1, sep = r * 0.34, ey = y - r * 0.14;
    const lx = o.look ? o.look[0] : Math.sin(tm * 0.9 + seed) * 0.6, ly = o.look ? o.look[1] : Math.cos(tm * 1.3 + seed * 2) * 0.4;
    const lid = o.lid ?? (((tm + seed * 1.37) % 3.7) < 0.12 ? 1 : 0);
    if (kind === 'bead') {                                              // safety eyes / gummy dots + stitched cheeks
      for (const sx of [-1, 1]) {
        const ex = x + sx * sep, er = r * 0.12;
        ctx.save(); ctx.translate(ex, ey); ctx.scale(1, Math.max(0.12, 1 - lid));
        ctx.fillStyle = '#1d1418'; ctx.beginPath(); ctx.arc(0, 0, er, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(-er * 0.35, -er * 0.4, er * 0.3, 0, TAU); ctx.fill(); ctx.restore();
        if (kind === 'bead' && o.cheeks !== false) { ctx.fillStyle = 'rgba(232,96,120,.35)'; ctx.beginPath(); ctx.ellipse(ex + sx * r * 0.12, ey + r * 0.22, r * 0.1, r * 0.05, 0, 0, TAU); ctx.fill(); }
      }
      return;
    }
    for (const sx of [-1, 1]) {
      const er = r * (kind === 'clay' ? 0.17 : 0.2) * (sx > 0 ? 1.08 : 1), ex = x + sx * sep;
      ctx.save(); ctx.translate(ex, ey); ctx.scale(1, Math.max(0.1, 1 - lid));
      ctx.fillStyle = '#fbf6ea'; ctx.beginPath(); ctx.arc(0, 0, er, 0, TAU); ctx.fill();
      ctx.strokeStyle = kind === 'clay' ? 'rgba(60,40,40,.35)' : 'rgba(30,20,30,.55)'; ctx.lineWidth = Math.max(1, er * 0.12); ctx.stroke();
      ctx.fillStyle = '#1d1418'; ctx.beginPath(); ctx.arc(lx * er * 0.42, ly * er * 0.42 + er * 0.12, er * 0.5, 0, TAU); ctx.fill();
      if (kind !== 'clay') { ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(-er * 0.35, -er * 0.4, er * 0.18, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  }

  // =================================================================== FUR
  // wind -1/0/1: strands stream to that side (crossfaded with the neutral sprite by speed)
  function furSprite(r, col, seed, wind = 0) {
    const s = dpr(), L = r * 0.36, R = r + L * (wind ? 1.6 : 1) + 2, size = R * 2;
    return bake(`fur|${r}|${col}|${seed}|${wind}|${s}`, size * s, size * s, (g, c) => {
      c.s = s; c.ax = c.ay = R; g.scale(s, s); g.translate(R, R);
      const rnd = rng32(seed * 977 + r * 13), ph = rnd() * TAU;
      g.fillStyle = tone(col, -0.6); g.beginPath(); g.arc(0, 0, r * 0.9, 0, TAU); g.fill();
      const N = Math.min(4200, Math.round(r * r * 1.7 + 300)); g.lineCap = 'round';
      const lw = Math.max(0.6, r * 0.026);
      for (let i = 0; i < N; i++) {
        const f = i / N, a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.97, px = Math.cos(a) * d, py = Math.sin(a) * d, out = d / r;
        const comb = Math.PI / 2 + 0.9 * Math.sin(px * 0.11 + ph) * Math.cos(py * 0.09), w8 = out * out;   // interior hair falls down, rim hair points out
        const dir = Math.atan2(lerp(Math.sin(comb), Math.sin(a), w8), lerp(Math.cos(comb), Math.cos(a), w8)) + (rnd() - 0.5) * 0.6;
        let dx = Math.cos(dir), dy = Math.sin(dir);
        let len = L * (0.5 + rnd() * 0.6) * (0.75 + out * 0.4);
        if (wind) { const k = out * out * 1.6; dx += wind * k; dy -= 0.2 * k; const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n; len *= 1 + 0.7 * out * Math.max(0, dx * wind); }
        const lit = Math.max(0, (-0.55 * Math.cos(a) - 0.83 * Math.sin(a))) * out;                 // light from top-left
        const k = -0.5 + f * 0.62 + lit * 0.45 - (1 - out) * 0.05 + (rnd() - 0.5) * 0.22 - Math.max(0, Math.sin(a)) * out * 0.18;
        g.strokeStyle = tone(col, k); g.lineWidth = lw * (0.6 + rnd() * 0.7);
        const ex = px + dx * len, ey = py + dy * len + len * 0.22, bend = (rnd() - 0.5) * len * 0.9;
        g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo((px + ex) / 2 - dy * bend, (py + ey) / 2 + dx * bend, ex, ey); g.stroke();
      }
    });
  }
  // a ring of strands that grows over an eye's rim, so the eye sits IN the fur instead of on top of it
  function furRim(er, col) {
    const s = dpr(), R = er * 1.75;
    return bake(`furrim|${er.toFixed(1)}|${col}|${s}`, R * 2 * s, R * 2 * s, (g, c) => {
      c.s = s; c.ax = c.ay = R; g.scale(s, s); g.translate(R, R); const rnd = rng32(77); g.lineCap = 'round';
      const n = Math.round(30 + er * 7);
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, top = Math.max(0, -Math.sin(a)), r0 = er * (1.12 + rnd() * 0.5), r1 = er * (0.8 + rnd() * 0.16 - top * 0.22), b = a + (rnd() - 0.5) * 0.7;
        g.strokeStyle = tone(col, -0.35 + rnd() * 0.55 + top * 0.25); g.lineWidth = Math.max(0.6, er * 0.085) * (0.6 + rnd() * 0.7);
        const x0 = Math.cos(a) * r0, y0 = Math.sin(a) * r0, x1 = Math.cos(b) * r1, y1 = Math.sin(b) * r1;
        g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (rnd() - 0.5) * er * 0.3, (y0 + y1) / 2 + (rnd() - 0.5) * er * 0.3, x1, y1); g.stroke();
      }
    });
  }
  function furFace(rq, col, o, m, tm) {      // local coords: body centre at (0, -rq)
    const er = rq * 0.21, ey = -rq - rq * 0.1, sep = rq * 0.36, seed = o.seed || 1;
    const lid = m && m.blink > 0 ? 1 : (((tm + seed * 1.37) % 3.7) < 0.13 ? 1 : 0);
    const lx = o.look ? o.look[0] : m ? Math.max(-0.9, Math.min(0.9, m.vx / (rq * 8))) : Math.sin(tm * 0.9 + seed) * 0.6;
    const ly = o.look ? o.look[1] : m ? Math.max(-0.7, Math.min(0.7, m.vy / (rq * 10))) : Math.cos(tm * 1.3 + seed * 2) * 0.35;
    const rim = furRim(qz(er * 4) / 4, col);
    for (const sx of [-1, 1]) {
      const ex = sx * sep, e = er * (sx > 0 ? 1.06 : 1);
      shadow(ex, ey + e * 0.15, e * 1.6, e * 1.4, 0.75);                                   // recess the eye sits in
      ctx.fillStyle = '#fbf6ea'; ctx.beginPath(); ctx.arc(ex, ey, e, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d1418'; ctx.beginPath(); ctx.arc(ex + lx * e * 0.42, ey + ly * e * 0.42 + e * 0.1, e * 0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(ex - e * 0.35, ey - e * 0.4, e * 0.17, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(46,24,50,.28)'; ctx.beginPath(); ctx.ellipse(ex, ey - e * 0.55, e * 0.95, e * 0.45, 0, Math.PI, TAU); ctx.fill();   // brow shadow
      if (lid) { ctx.fillStyle = tone(col, -0.1); ctx.beginPath(); ctx.arc(ex, ey, e * 1.04, 0, TAU); ctx.fill(); ctx.strokeStyle = tone(col, -0.6, 0.8); ctx.lineWidth = Math.max(1, e * 0.12); ctx.beginPath(); ctx.arc(ex, ey - e * 0.2, e * 0.8, 0.5, Math.PI - 0.5); ctx.stroke(); }
      blit(rim, ex, ey, e / (rim.ax / 1.75), e / (rim.ax / 1.75));
    }
  }
  // o.state: pass the game object so speed drives wind streaming, gaze and squash (MAT.body does this)
  function fur(x, y, r, col, o = {}) {
    const rq = qz(r), seed = o.seed || 1, tm = clock(), ph = seed * 1.7, sway = o.sway ?? 1, m = o.state ? motion(o.state) : null;
    const vx = m ? m.vx : (o.vx || 0), wind = Math.max(-1, Math.min(1, -vx / (r * 7) + (o.wind || 0)));
    const sp = furSprite(rq, col, seed, 0), spW = Math.abs(wind) > 0.06 ? furSprite(rq, col, seed, Math.sign(wind)) : null;
    const hop = o.bounce ? Math.abs(Math.sin(tm * 5 + ph)) * r * 0.35 * o.bounce : 0;
    if (o.shadow !== false) shadow(x, y + r * 0.92, r * (1 - hop / r * 0.5), r * 0.26, 0.4 * (1 - hop / r));
    const k = r / rq;
    ctx.save(); ctx.translate(x, y + r - hop);
    ctx.transform(1, 0, Math.sin(tm * 1.7 + ph) * 0.08 * sway + wind * 0.22, 1, 0, 0);    // sway + lean into the wind, around the feet
    ctx.scale((o.sx || 1) * k, (o.sy || 1) * k);
    blit(sp, 0, -rq);
    if (spW) { const pa = ctx.globalAlpha; ctx.globalAlpha = pa * Math.min(1, Math.abs(wind) * 1.3); blit(spW, 0, -rq); ctx.globalAlpha = pa; }
    if (o.face) furFace(rq, col, o, m, tm);
    ctx.restore();
  }

  // =================================================================== CROCHET (amigurumi ball)
  function crochetSprite(r, col, sw, seed) {
    const s = dpr(), R = r + 3;
    return bake(`cro|${r}|${col}|${sw.toFixed(1)}|${seed}|${s}`, R * 2 * s, R * 2 * s, (g, c) => {
      c.s = s; c.ax = c.ay = R; g.scale(s, s); g.translate(R, R);
      g.fillStyle = tone(col, -0.7); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
      const tilt = 0.32, nr = Math.max(4, Math.round(Math.PI * r / (sw * 0.78)));
      for (let i = 0; i < nr; i++) {
        const lat = -Math.PI / 2 + (i + 0.5) / nr * Math.PI, hw = r * Math.cos(lat), yy = r * Math.sin(lat) * Math.cos(tilt);
        const ns = Math.max(1, Math.round(Math.PI * hw / (sw * 0.86)));
        for (let j = 0; j < ns; j++) {
          const lon = -Math.PI / 2 + (j + 0.5) / ns * Math.PI, fx = Math.cos(lon), px = hw * Math.sin(lon), py = yy + hw * fx * Math.sin(tilt) * 0.6;
          const fy = Math.max(0.35, Math.cos(lat - tilt * 0.6)), v = (i * 7 + j * 3 + seed) % 5;
          const sp = vSprite(col, sw, v), w = sp.width / sp.s * Math.max(0.3, fx), h = sp.height / sp.s * fy;
          g.drawImage(sp, px - sp.ax * Math.max(0.3, fx), py - sp.ay * fy, w, h);
        }
      }
      const gr = g.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.05, 0, 0, r * 1.05);
      gr.addColorStop(0, 'rgba(255,246,226,.22)'); gr.addColorStop(0.45, 'rgba(255,246,226,0)'); gr.addColorStop(0.8, 'rgba(46,24,50,.18)'); gr.addColorStop(1, 'rgba(46,24,50,.6)');
      g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();
      g.strokeStyle = tone(col, -0.2, 0.25); g.lineWidth = 1; g.lineCap = 'round';           // fuzz halo
      const rnd = rng32(seed + r);
      for (let i = 0; i < r * 3; i++) { const a = rnd() * TAU, d = r * (0.96 + rnd() * 0.04), l = 1 + rnd() * r * 0.06, b = a + (rnd() - 0.5) * 1.6; g.beginPath(); g.moveTo(Math.cos(a) * d, Math.sin(a) * d); g.lineTo(Math.cos(a) * d + Math.cos(b) * l, Math.sin(a) * d + Math.sin(b) * l); g.stroke(); }
    });
  }
  function crochet(x, y, r, col, o = {}) {
    const rq = qz(r), sw = o.stitch || Math.max(4.5, rq * 0.2), sp = crochetSprite(rq, col, sw, o.seed || 1), tm = clock(), ph = (o.seed || 1) * 2.1;
    if (o.shadow !== false) shadow(x, y + r * 0.93, r * 0.95, r * 0.22, 0.45);
    const bob = Math.abs(Math.sin(tm * 2.6 + ph)) * (o.bounce ?? 1), k = r / rq;
    ctx.save(); ctx.translate(x, y + r); ctx.rotate(Math.sin(tm * 1.3 + ph) * 0.05);
    ctx.scale((o.sx || 1) * k * (1 + 0.03 * (1 - bob)), (o.sy || 1) * k * (1 - 0.03 * (1 - bob)));
    blit(sp, 0, -rq); ctx.restore();
    if (o.face) eyes(x, y + r * 0.05, r, 'bead', o);
  }

  // =================================================================== KNIT (flat pieces: blocks, walls, platforms)
  function knit(x, y, w, h, col, o = {}) {
    const sw = o.stitch || Math.max(6, U * 1.6), shape = o.shape || 'rect', seed = o.seed || 1, edge = o.edge || shadeHex(col, -0.3);
    const qw = qz(w), qh = qz(h), s = dpr(), m = Math.max(8, Math.min(qw, qh) * 0.14) + sw * 0.5;
    const c = bake(`knit|${shape}|${qw}|${qh}|${col}|${o.stripe}|${edge}|${sw.toFixed(1)}|${seed}|${s}`, (qw + m * 2) * s, (qh + m * 2) * s, (g, c) => {
      c.s = s; c.ax = qw / 2 + m; c.ay = qh / 2 + m; g.scale(s, s); g.translate(c.ax, c.ay);
      const pts = outline(shape, qw / 2, qh / 2, rng32(seed * 31 + qw), 0.01, 0);
      g.save(); g.shadowColor = 'rgba(40,20,36,.42)'; g.shadowBlur = 7 * s; g.shadowOffsetY = Math.max(2, Math.min(qw, qh) * 0.07); pathSmooth(g, pts); g.fillStyle = tone(col, -0.6); g.fill(); g.restore();
      g.save(); pathSmooth(g, pts); g.clip();
      knitInto(g, -qw / 2 - sw, -qh / 2 - sw, qw + sw * 2, qh + sw * 2, (cc, rr) => (o.stripe && ((rr % 6) + 6) % 6 < 2) ? o.stripe : col, sw);
      const gr = g.createRadialGradient(-qw * 0.25, -qh * 0.3, 0, 0, 0, Math.max(qw, qh) * 0.72);
      gr.addColorStop(0, 'rgba(255,246,226,.2)'); gr.addColorStop(0.55, 'rgba(255,246,226,0)'); gr.addColorStop(1, 'rgba(46,24,50,.38)');
      g.fillStyle = gr; g.fillRect(-qw, -qh, qw * 2, qh * 2);
      g.restore();
      edging(g, pts, edge, sw);
    });
    ctx.save(); ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot); blit(c, 0, 0, w / qw, h / qh); ctx.restore();
  }

  // =================================================================== MOTION (state on obj._m): squash/stretch, hit wobble, blink, melt, breathing
  function motion(o) {
    const now = raw(); let m = o._m;
    if (!m) m = o._m = { sx: 1, sy: 1, vsx: 0, vsy: 0, rot: 0, vrot: 0, t: now, px: o.x, py: o.y, vx: 0, vy: 0, blink: 0, melt: 0, meltV: 0, ph: Math.random() * TAU };
    const dt = Math.min(1 / 30, Math.max(0, now - m.t)); m.t = now;
    if (dt > 0) {
      const vx = (o.x - m.px) / dt, vy = (o.y - m.py) / dt; m.px = o.x; m.py = o.y;
      if (Math.abs(vx) < 4000 && Math.abs(vy) < 4000) { m.vx = lerp(m.vx, vx, Math.min(1, dt * 12)); m.vy = lerp(m.vy, vy, Math.min(1, dt * 12)); }
      const K = 260, D = 10;                                       // under-damped springs: overshoot = cartoon bounce
      m.vsx += (-K * (m.sx - 1) - D * m.vsx) * dt; m.vsy += (-K * (m.sy - 1) - D * m.vsy) * dt; m.sx += m.vsx * dt; m.sy += m.vsy * dt;
      m.vrot += (-K * m.rot - D * m.vrot) * dt; m.rot += m.vrot * dt;
      m.blink = Math.max(0, m.blink - dt);
      if (m.meltV) m.melt = Math.max(0, Math.min(1, m.melt + m.meltV * dt));
    }
    return m;
  }
  // combined pose: springs + breathing + lean into motion + melt
  function pose(o, R, breathe = 1) {
    const m = motion(o), br = 1 + 0.025 * breathe * Math.sin(clock() * 2.3 + m.ph), lean = Math.max(-0.18, Math.min(0.18, m.vx / (R * 45)));
    return { m, sx: m.sx / br * (1 + m.melt * 0.9), sy: m.sy * br * (1 - m.melt * 0.8), rot: m.rot + lean };
  }
  const kick = (o, a) => { const J = o._soft; if (!J) return; const R = o.r || Math.max(o.w, o.h) / 2; for (let i = 0; i < JN; i++) J.v[i] += R * 5 * a * Math.cos(2 * i / JN * TAU); };  // + = sides out, top/bottom in
  const squash = (o, a = 1) => { const m = motion(o); m.vsy -= 6 * a; m.vsx += 5 * a; kick(o, a); };      // land
  const stretch = (o, a = 1) => { const m = motion(o); m.vsy += 5 * a; m.vsx -= 4 * a; kick(o, -a * 0.7); }; // jump
  const hit = (o, a = 1, dir) => { const m = motion(o); m.vrot += (dir ?? (Math.random() < 0.5 ? -1 : 1)) * 7 * a; m.vsx += 3 * a; m.vsy -= 2 * a; if (o._soft) wobble(o, a); };
  const blink = o => { motion(o).blink = 0.14; };
  const melt = (o, speed = 1) => { motion(o).meltV = speed; };     // speed < 0 reforms

  // =================================================================== SOFT BODIES: jelly, slime, chrome, bubble (20-point spring ring, state on obj._soft)
  const JN = 20;
  const SOFT = { jelly: [230, 6.5, 380], slime: [95, 3.5, 240], chrome: [330, 9, 420], bubble: [60, 1.4, 160] };   // stiffness, damping, neighbour coupling
  function restPt(shape, i, hw, hh) {
    const a = i / JN * TAU, c = Math.cos(a), s = Math.sin(a);
    if (shape === 'box') return [hw * Math.sign(c) * Math.pow(Math.abs(c), 0.5), hh * Math.sign(s) * Math.pow(Math.abs(s), 0.5)];
    return [hw * c, hh * s];
  }
  function softSim(o, R, kind) {
    const now = raw(); let J = o._soft;
    if (!J) J = o._soft = { d: new Float32Array(JN), v: new Float32Array(JN), px: o.x, py: o.y, vx: 0, vy: 0, t: now, seed: (Math.random() * 1000) | 0, drips: [] };
    const dt = Math.min(1 / 30, Math.max(0, now - J.t)); J.t = now; J.dt = dt;
    if (dt <= 0) return J;
    const vx = (o.x - J.px) / dt, vy = (o.y - J.py) / dt;
    let ax = vx - J.vx, ay = vy - J.vy; J.px = o.x; J.py = o.y; J.vx = vx; J.vy = vy;
    if (Math.abs(ax) > R * 60 || Math.abs(ay) > R * 60) { ax = ay = 0; J.vx = J.vy = 0; }   // teleport: ignore
    for (let i = 0; i < JN; i++) { const a = i / JN * TAU; J.v[i] -= (ax * Math.cos(a) + ay * Math.sin(a)) * 0.3; }
    if (kind === 'bubble') for (let i = 0; i < JN; i++) J.v[i] += Math.sin(now * 3 + i * 1.7 + J.seed) * R * 0.6 * dt * 60 * 0.05;   // film shimmer
    const [K, D, C] = SOFT[kind], steps = 3, h = dt / steps, lim = R * 0.45;
    for (let st = 0; st < steps; st++) {
      let mean = 0; for (let i = 0; i < JN; i++) mean += J.d[i]; mean /= JN;
      for (let i = 0; i < JN; i++) { const l = J.d[(i + JN - 1) % JN], r = J.d[(i + 1) % JN]; J.v[i] += (-K * J.d[i] - D * J.v[i] + C * (l + r - 2 * J.d[i]) - K * 0.9 * mean) * h; }
      for (let i = 0; i < JN; i++) J.d[i] = Math.max(-lim, Math.min(lim, J.d[i] + J.v[i] * h));
    }
    return J;
  }
  function impulse(o, ax, ay) { const J = o._soft; if (!J) return; const R = o.r || Math.max(o.w, o.h) / 2; for (let i = 0; i < JN; i++) { const a = i / JN * TAU; J.v[i] += (ax * Math.cos(a) + ay * Math.sin(a)) * R * 6; } }
  function poke(o, px, py, power = 1) {
    const J = o._soft || o._jelly; if (!J) return; const R = o.r || Math.max(o.w, o.h) / 2, pa = Math.atan2(py - o.y, px - o.x);
    for (let i = 0; i < JN; i++) { const c = Math.cos(i / JN * TAU - pa); if (c > 0) J.v[i] -= power * R * 9 * c * c * c * c; }
  }
  function wobble(o, amt = 1) { const J = o._soft; if (!J) return; const R = o.r || Math.max(o.w, o.h) / 2; for (let i = 0; i < JN; i++) J.v[i] += amt * R * 5 * Math.sin(i / JN * TAU * 2 + Math.random()); }
  const jpts = Array.from({ length: JN }, () => [0, 0]);
  function softPts(J, shape, hw, hh, R, tm, sit, widen) {
    for (let i = 0; i < JN; i++) {
      const [rx, ry] = restPt(shape, i, hw, hh), k = 1 + (J ? J.d[i] / R : 0) + 0.018 * Math.sin(tm * 3.1 + i * 0.9 + (J ? J.seed : 7));
      let px = rx * k, py = ry * k;
      if (sit && py > hh * sit) { py = hh * sit + (py - hh * sit) * 0.25; px *= widen; }   // flat contact with the ground
      jpts[i][0] = px; jpts[i][1] = py;
    }
    return jpts;
  }
  // shared driver: sim, refraction grab, pose transform (feet-anchored), then the kind's renderer in local coords
  function soft(kind, o, opt, render) {
    const hw = o.w ? o.w / 2 : o.r, hh = o.h ? o.h / 2 : o.r, R = Math.max(hw, hh), col = opt.col || o.col || P.p1;
    const shape = opt.shape || o.shape || (o.w ? 'box' : 'circle'), tm = clock();
    const J = opt.static ? null : softSim(o, R, kind), p = opt.static ? null : pose(o, R, kind === 'chrome' ? 0.4 : 1);
    const pts = softPts(J, shape, hw, hh, R, tm, opt.sit === false ? 0 : (kind === 'slime' ? 0.72 : kind === 'bubble' ? 0 : 0.84), kind === 'slime' ? 1.12 : 1.04);
    let img = null;
    if (render.grab && opt.refract !== false) { const RR = R * 1.35; img = grab(o.x - RR, o.y - RR, RR * 2, RR * 2); img.R = RR; }
    ctx.save(); ctx.translate(o.x, o.y + hh);
    if (p) { ctx.rotate(p.rot); ctx.scale(p.sx, p.sy); }
    ctx.translate(0, -hh);
    render(pts, { hw, hh, R, col, c: hex(col), J, tm, img, melt: p ? p.m.melt : 0, opt, o });
    if (opt.face && (!p || p.m.melt < 0.6)) eyes(0, hh * 0.1, R, 'bead', { seed: J ? J.seed : 7, lid: p && p.m.blink > 0 ? 1 : undefined, cheeks: kind !== 'chrome' });
    ctx.restore();
  }
  function drawGrab(img, scale = 1, dx = 0, dy = 0, flipY = false) {   // draw the grabbed backdrop region centred on local (0,0)
    const RR = img.R * scale; ctx.save(); ctx.translate(dx, dy); if (flipY) ctx.scale(1, -1);
    ctx.drawImage(gscr, 0, 0, img[0], img[1], -RR, -RR, RR * 2, RR * 2); ctx.restore();
  }

  // --- jelly: refracts the scene behind, translucent, rim light, bubbles, specular that rides the wobble
  const RJELLY = Object.assign(function (pts, s) {
    const { hw, hh, R, col, c, J, tm, img } = s;
    shadow(0, hh * 0.9, hw * 1.08, hh * 0.24, 0.3);
    const pool = ctx.createRadialGradient(hw * 0.1, hh * 0.92, 0, hw * 0.1, hh * 0.92, hw * 1.1);   // coloured light through the jelly
    pool.addColorStop(0, css(mixc(c, LIGHT, 0.25), 0.55)); pool.addColorStop(1, css(c, 0));
    ctx.fillStyle = pool; ctx.save(); ctx.translate(0, hh * 0.92); ctx.scale(1, 0.25); ctx.beginPath(); ctx.arc(0, 0, hw * 1.1, 0, TAU); ctx.fill(); ctx.restore();
    pathSmooth(ctx, pts); ctx.save(); ctx.clip();
    if (img) { const sk = J ? (J.d[0] - J.d[10]) * 0.6 : 0, sv = J ? (J.d[5] - J.d[15]) * 0.6 : 0; drawGrab(img, 0.82, sk, sv); }   // lensed, shrunk view that swims as it wobbles
    const body = ctx.createRadialGradient(hw * 0.22, hh * 0.38, 0, hw * 0.1, hh * 0.1, R * 1.35);
    body.addColorStop(0, css(mixc(c, LIGHT, 0.45), img ? 0.55 : 0.78)); body.addColorStop(0.5, css(c, img ? 0.62 : 0.7)); body.addColorStop(1, css(shadeC(col, -0.45), 0.92));
    ctx.fillStyle = body; ctx.fillRect(-R * 2, -R * 2, R * 4, R * 4);
    pathSmooth(ctx, pts); ctx.lineWidth = R * 0.22; ctx.strokeStyle = css(shadeC(col, -0.3), 0.32); ctx.stroke();
    ctx.translate(-R * 0.07, -R * 0.08); pathSmooth(ctx, pts); ctx.lineWidth = R * 0.07; ctx.strokeStyle = css(mixc(c, LIGHT, 0.6), 0.55); ctx.stroke();
    ctx.restore();
    pathSmooth(ctx, pts); ctx.lineWidth = Math.max(1, R * 0.03); ctx.strokeStyle = css(shadeC(col, -0.55), 0.75); ctx.stroke();
    const br = rng32(J ? J.seed : 7);
    for (let i = 0; i < 4; i++) {
      const bx = (br() - 0.5) * hw * 1.1, by = (br() - 0.2) * hh * 0.9 + Math.sin(tm * 1.5 + i) * R * 0.02, rr = R * (0.025 + br() * 0.05);
      ctx.beginPath(); ctx.arc(bx, by, rr, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill(); ctx.lineWidth = Math.max(0.8, rr * 0.3); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
    }
    const hi = J ? J.d[Math.round(JN * 0.625) % JN] / R : 0;
    ctx.save(); ctx.translate(-hw * 0.42 * (1 + hi), -hh * 0.5 * (1 + hi)); ctx.rotate(-0.65);
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.24, R * 0.1, 0, 0, TAU); ctx.fill(); ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.arc(-hw * 0.1, -hh * 0.66 * (1 + hi), R * 0.05, 0, TAU); ctx.fill();
  }, { grab: true });
  const jelly = (o, opt = {}) => soft('jelly', o, opt, RJELLY);

  // --- slime: opaque-ish goo, sags wide, wet streak highlights, suspended specks, drips that stretch and fall
  const RSLIME = function (pts, s) {
    const { hw, hh, R, col, c, J, tm, melt, opt, o } = s;
    ctx.fillStyle = css(shadeC(col, -0.35), 0.35); ctx.beginPath(); ctx.ellipse(0, hh * 0.78, hw * 1.25 * (1 + melt), hh * 0.2, 0, 0, TAU); ctx.fill();   // wet puddle
    if (J && (opt.drip ?? true)) {                               // drips hang from the underside while airborne, else run down the sides
      const air = Math.abs(J.vy) > R * 0.5 || opt.sit === false;
      if (J.drips.length < 3 && Math.random() < J.dt * 1.6) J.drips.push({ u: (Math.random() - 0.5) * 1.4, len: 0, max: R * (0.35 + Math.random() * 0.5), v: R * (0.4 + Math.random() * 0.5) });
      for (let i = J.drips.length - 1; i >= 0; i--) {
        const d = J.drips[i]; d.len += d.v * J.dt * (air ? 2.2 : 0.6);
        const bx = d.u * hw * 0.8, by = air ? hh * 0.85 : hh * 0.35, L = air ? d.len : Math.min(d.len, hh * 0.45), w0 = R * 0.16, tip = R * (0.07 + 0.04 * L / d.max);
        ctx.fillStyle = css(c, 0.95); ctx.beginPath(); ctx.moveTo(bx - w0, by - R * 0.1); ctx.quadraticCurveTo(bx - w0 * 0.25, by + L * 0.6, bx - tip, by + L); ctx.arc(bx, by + L, tip, Math.PI, 0, true); ctx.quadraticCurveTo(bx + w0 * 0.25, by + L * 0.6, bx + w0, by - R * 0.1); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(bx - tip * 0.35, by + L - tip * 0.2, tip * 0.3, 0, TAU); ctx.fill();
        if (d.len >= d.max) { if (air) addFx('drop', o.x + bx, o.y + by + L, tip, col, { ground: o.ground ?? o.y + hh + R * 2.5 }); J.drips.splice(i, 1); }
      }
    }
    pathSmooth(ctx, pts);
    const g = ctx.createLinearGradient(0, -hh, 0, hh); g.addColorStop(0, css(mixc(c, LIGHT, 0.3), 0.93)); g.addColorStop(0.6, css(c, 0.93)); g.addColorStop(1, css(shadeC(col, -0.4), 0.96));
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    const br = rng32(J ? J.seed : 3);
    for (let i = 0; i < 7; i++) { const sx = (br() - 0.5) * hw * 1.5 + Math.sin(tm * 0.7 + i) * R * 0.05, sy = (br() - 0.4) * hh * 1.2 + Math.cos(tm * 0.6 + i * 2) * R * 0.05; ctx.fillStyle = css(shadeC(col, -0.45), 0.4); ctx.beginPath(); ctx.arc(sx, sy, R * (0.03 + br() * 0.04), 0, TAU); ctx.fill(); }
    pathSmooth(ctx, pts); ctx.lineWidth = R * 0.18; ctx.strokeStyle = css(shadeC(col, -0.4), 0.3); ctx.stroke();
    ctx.restore();
    pathSmooth(ctx, pts); ctx.lineWidth = Math.max(1, R * 0.03); ctx.strokeStyle = css(shadeC(col, -0.6), 0.8); ctx.stroke();
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.75)';                                   // wet streaks follow the top-left edge
    ctx.lineWidth = R * 0.09; ctx.beginPath(); ctx.moveTo(pts[13][0] * 0.78, pts[13][1] * 0.78); ctx.quadraticCurveTo(pts[14][0] * 0.85, pts[14][1] * 0.85, pts[15][0] * 0.78, pts[15][1] * 0.78); ctx.stroke();
    ctx.lineWidth = R * 0.05; ctx.beginPath(); ctx.moveTo(pts[11][0] * 0.8, pts[11][1] * 0.8); ctx.lineTo(pts[11][0] * 0.72, pts[11][1] * 0.72 - R * 0.06); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(pts[16][0] * 0.7, pts[16][1] * 0.7, R * 0.045, 0, TAU); ctx.fill();
  };
  const slime = (o, opt = {}) => soft('slime', o, opt, RSLIME);

  // --- liquid chrome: environment reflection (sky / horizon / ground), the real scene mirrored in, hard highlights
  const RCHROME = Object.assign(function (pts, s) {
    const { hw, hh, R, col, c, img } = s;
    shadow(0, hh * 0.9, hw * 1.05, hh * 0.22, 0.5);
    pathSmooth(ctx, pts);
    const tint = (k, a = 1) => css(mixc(mixc([210, 215, 222], c, 0.35), k < 0 ? [20, 18, 26] : [255, 255, 255], Math.abs(k)), a);
    const g = ctx.createLinearGradient(0, -hh, 0, hh);
    g.addColorStop(0, tint(0.75)); g.addColorStop(0.38, tint(0.05)); g.addColorStop(0.5, tint(-0.75)); g.addColorStop(0.56, tint(-0.35)); g.addColorStop(0.8, tint(0.1)); g.addColorStop(1, tint(-0.6));
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    if (img) { ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.75; drawGrab(img, 0.75, 0, hh * 0.25, true); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }  // the world, mirrored
    const rim = ctx.createRadialGradient(-hw * 0.15, -hh * 0.15, R * 0.5, 0, 0, R * 1.05); rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(15,12,20,.65)');
    ctx.fillStyle = rim; ctx.fillRect(-R * 2, -R * 2, R * 4, R * 4);
    ctx.translate(R * 0.06, R * 0.07); pathSmooth(ctx, pts); ctx.lineWidth = R * 0.08; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();  // bounce light bottom-right
    ctx.restore();
    ctx.save(); ctx.translate(-hw * 0.38, -hh * 0.48); ctx.rotate(-0.6); ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.beginPath(); ctx.ellipse(0, 0, R * 0.3, R * 0.08, 0, 0, TAU); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hw * 0.05, -hh * 0.68, R * 0.045, 0, TAU); ctx.fill();
    pathSmooth(ctx, pts); ctx.lineWidth = Math.max(1, R * 0.025); ctx.strokeStyle = 'rgba(20,18,26,.7)'; ctx.stroke();
  }, { grab: true });
  const chrome = (o, opt = {}) => soft('chrome', o, opt, RCHROME);

  // --- soap bubble: nearly invisible film, thin-film iridescence swirling in the rim, window reflection
  const RBUBBLE = function (pts, s) {
    const { R, tm, J } = s, sd = J ? J.seed : 1;
    pathSmooth(ctx, pts);
    const body = ctx.createRadialGradient(0, 0, R * 0.55, 0, 0, R * 1.02); body.addColorStop(0, 'rgba(255,255,255,0)'); body.addColorStop(1, 'rgba(255,255,255,.22)');
    ctx.fillStyle = body; ctx.fill();
    ctx.save(); ctx.clip();
    const film = ctx.createConicGradient ? ctx.createConicGradient(tm * 0.7 + sd, 0, 0) : ctx.createLinearGradient(-R, -R, R, R);
    [['#ff5fd2', 0], ['#ffd25f', 0.18], ['#5fffb2', 0.36], ['#5fc8ff', 0.54], ['#b05fff', 0.72], ['#ff5fd2', 1]].forEach(([cc, k]) => film.addColorStop(k, cc));
    ctx.globalAlpha = 0.42; ctx.strokeStyle = film; ctx.lineWidth = R * 0.34; pathSmooth(ctx, pts); ctx.stroke();
    ctx.globalAlpha = 0.22; ctx.lineWidth = R * 0.12;                                       // swirling bands drifting over the top of the film
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(Math.sin(tm * 0.5 + k + sd) * R * 0.15, -R * (0.35 - k * 0.12), R * (0.75 - k * 0.12), R * 0.22, Math.sin(tm * 0.3 + k) * 0.4, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.restore();
    pathSmooth(ctx, pts); ctx.lineWidth = Math.max(1, R * 0.025); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.stroke();
    ctx.save(); ctx.translate(-R * 0.42, -R * 0.42); ctx.rotate(-0.5); ctx.fillStyle = 'rgba(255,255,255,.85)'; const q = R * 0.13, gp = R * 0.03;
    for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { ctx.beginPath(); ctx.rect(a * (q + gp), b * (q * 1.2 + gp), q, q * 1.2); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = R * 0.05; ctx.beginPath(); ctx.arc(0, 0, R * 0.8, 0.3, 1.2); ctx.stroke();
  };
  const bubble = (o, opt = {}) => soft('bubble', o, Object.assign({ sit: false }, opt), RBUBBLE);

  // --- goo bridge: draw BEFORE two soft bodies; a neck that thins as they part (merge / split)
  function goo(a, b, col, kind = 'slime') {
    const ra = a.r || Math.max(a.w, a.h) / 2, rb = b.r || Math.max(b.w, b.h) / 2, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), reach = (ra + rb) * 1.55;
    if (d > reach || d < 1) return 0;
    const k = 1 - (d - (ra + rb) * 0.6) / (reach - (ra + rb) * 0.6), neck = Math.min(ra, rb) * Math.max(0.05, Math.min(0.85, k)), ux = dx / d, uy = dy / d, nx = -uy, ny = ux;
    const A1 = [a.x + nx * ra * 0.7, a.y + ny * ra * 0.7], A2 = [a.x - nx * ra * 0.7, a.y - ny * ra * 0.7], B1 = [b.x + nx * rb * 0.7, b.y + ny * rb * 0.7], B2 = [b.x - nx * rb * 0.7, b.y - ny * rb * 0.7], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    ctx.beginPath(); ctx.moveTo(A1[0], A1[1]); ctx.quadraticCurveTo(mx + nx * neck, my + ny * neck, B1[0], B1[1]); ctx.lineTo(B2[0], B2[1]); ctx.quadraticCurveTo(mx - nx * neck, my - ny * neck, A2[0], A2[1]); ctx.closePath();
    const c = hex(col || a.col || P.p1);
    ctx.fillStyle = kind === 'chrome' ? 'rgba(150,155,165,.95)' : css(c, kind === 'jelly' ? 0.7 : 0.93); ctx.fill();
    ctx.strokeStyle = kind === 'chrome' ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.45)'; ctx.lineWidth = Math.max(1, neck * 0.15);
    ctx.beginPath(); ctx.moveTo(lerp(A1[0], mx, 0.3), lerp(A1[1], my, 0.3) - neck * 0.3); ctx.quadraticCurveTo(mx + nx * neck * 0.6, my + ny * neck * 0.6, lerp(B1[0], mx, 0.3), lerp(B1[1], my, 0.3) - neck * 0.3); ctx.stroke();
    return k;
  }

  // =================================================================== ICE (refracting block, frost, chiselled facets, growing cracks)
  function frostSprite(qw, qh, seed) {
    const s = dpr(), m = 3;
    return bake(`frost|${qw}|${qh}|${seed}|${s}`, (qw + m * 2) * s, (qh + m * 2) * s, (g, c) => {
      c.s = s; c.ax = qw / 2 + m; c.ay = qh / 2 + m; g.scale(s, s); g.translate(c.ax, c.ay);
      const rnd = rng32(seed * 41 + qw), pts = outline('rect', qw / 2, qh / 2, rnd, 0.015, 0.035, 16); c.pts = pts;
      pathPoly(g, pts); g.save(); g.clip();
      for (let i = 0; i < 3; i++) { g.fillStyle = `rgba(255,255,255,${0.06 + rnd() * 0.12})`; g.beginPath(); g.moveTo((rnd() - 0.5) * qw, -qh / 2); g.lineTo((rnd() - 0.2) * qw, (rnd() - 0.5) * qh); g.lineTo((rnd() - 0.5) * qw, qh / 2); g.lineTo(-qw / 2, (rnd() - 0.5) * qh); g.fill(); }   // facets
      const top = g.createLinearGradient(0, -qh / 2, 0, -qh / 2 + qh * 0.3); top.addColorStop(0, 'rgba(255,255,255,.5)'); top.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = top; g.fillRect(-qw, -qh, qw * 2, qh * 0.8);
      for (let i = 0; i < qw * qh / 60; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.5})`; g.fillRect((rnd() - 0.5) * qw, (rnd() - 0.5) * qh, 1, 1); }
      for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.8; g.beginPath(); g.arc((rnd() - 0.5) * qw * 0.7, (rnd() - 0.5) * qh * 0.7, 0.8 + rnd() * 2.2, 0, TAU); g.stroke(); }   // trapped air
      g.lineWidth = Math.max(3, Math.min(qw, qh) * 0.12); g.strokeStyle = 'rgba(255,255,255,.45)'; if ('filter' in g) g.filter = 'blur(2px)'; pathPoly(g, pts); g.stroke(); g.filter = 'none';   // frosted edge
      g.restore();
      g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,255,255,.9)'; pathPoly(g, pts); g.stroke();
    });
  }
  function ice(o, opt = {}) {
    const w = o.w || o.r * 2, h = o.h || o.r * 2, tint = opt.tint || o.col || '#bfe3ef', c = hex(tint), qw = qz(w), qh = qz(h), seed = opt.seed || o.id || 1;
    const m = o.x !== undefined && !opt.static ? motion(o) : null, [pw, ph] = grab(o.x - w * 0.6, o.y - h * 0.6, w * 1.2, h * 1.2), tm = clock();
    shadow(o.x, o.y + h * 0.5, w * 0.55, Math.min(w, h) * 0.1, 0.35);
    const fr = frostSprite(qw, qh, seed), kx = w / qw, ky = h / qh;
    ctx.save(); ctx.translate(o.x, o.y); if (m) ctx.rotate(m.rot * 0.5); ctx.scale(kx, ky);
    pathPoly(ctx, fr.pts); ctx.save(); ctx.clip();
    ctx.drawImage(gscr, 0, 0, pw, ph, -qw * 0.62 + qw * 0.04, -qh * 0.62 + qh * 0.05, qw * 1.24, qh * 1.24);           // magnified, offset view through the block
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = css(c, 0.8); ctx.fillRect(-qw, -qh, qw * 2, qh * 2); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(235,248,255,.28)'; ctx.fillRect(-qw, -qh, qw * 2, qh * 2);
    if (o._crack) for (const cr of o._crack) {                                                                        // cracks grow in over 0.15 s
      const n = Math.max(1, Math.floor(cr.pts.length * Math.min(1, (tm - cr.t) / 0.15)));
      for (const [st, lw] of [['rgba(30,60,90,.35)', 2.2], ['rgba(255,255,255,.95)', 1.1]]) { ctx.strokeStyle = st; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(cr.pts[0][0], cr.pts[0][1]); for (let i = 1; i < n; i++) ctx.lineTo(cr.pts[i][0], cr.pts[i][1]); ctx.stroke(); }
    }
    ctx.restore();
    blit(fr, 0, 0);
    const tw = Math.max(0, Math.sin(tm * 2.5 + seed * 3)) * Math.min(qw, qh) * 0.12;                                   // glint
    if (tw > 0.5) { ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.2; const gx = qw * 0.28, gy = -qh * 0.3; ctx.beginPath(); ctx.moveTo(gx - tw, gy); ctx.lineTo(gx + tw, gy); ctx.moveTo(gx, gy - tw); ctx.lineTo(gx, gy + tw); ctx.stroke(); }
    ctx.restore();
  }
  // add a crack from a point (default random); returns true on the hit that shatters it (3rd by default)
  function crack(o, px, py, max = 3) {
    const w = o.w || o.r * 2, h = o.h || o.r * 2, qw = qz(w), qh = qz(h), sx = qw / w, sy = qh / h;
    const x0 = px === undefined ? (Math.random() - 0.5) * qw * 0.5 : (px - o.x) * sx, y0 = py === undefined ? (Math.random() - 0.5) * qh * 0.5 : (py - o.y) * sy;
    o._crack = o._crack || []; const now = clock();
    for (let b = 0; b < 3; b++) { let x = x0, y = y0, a = Math.random() * TAU; const pts = [[x, y]]; for (let i = 0; i < 7; i++) { a += (Math.random() - 0.5) * 1.1; x += Math.cos(a) * Math.min(qw, qh) * 0.12; y += Math.sin(a) * Math.min(qw, qh) * 0.12; pts.push([x, y]); } o._crack.push({ pts, t: now }); }
    if (o.x !== undefined) hit(o, 0.5);
    o._hits = (o._hits || 0) + 1;
    if (o._hits >= max) { shatter(o.x, o.y, Math.max(w, h) / 2, { tint: '#d8f0f8', w, h }); o._crack = null; o._hits = 0; return true; }
    return false;
  }

  // =================================================================== FX: one-shot effects, analytic in age (so they can be baked). Draw with MAT.fx() each frame.
  const FX = [];
  function addFx(kind, x, y, r, col, extra) { if (FX.length > 60) FX.shift(); const e = Object.assign({ kind, x, y, r, col: col || P.p1, t0: clock(), seed: (Math.random() * 1e6) | 0 }, extra); FX.push(e); return e; }
  const G = r => r * 28;                                            // gravity scaled to object size (px/s^2)
  function ballistic(e, rnd, i, n, a, spread = 2.6, power = [3, 7]) {
    const ang = -Math.PI / 2 + (rnd() - 0.5) * spread, sp = e.r * (power[0] + rnd() * (power[1] - power[0])), vx = Math.cos(ang) * sp, vy = Math.sin(ang) * sp, g = G(e.r), ground = e.ground ?? e.y + e.r;
    const tl = (-vy + Math.sqrt(vy * vy + 2 * g * (ground - e.y))) / g;
    if (a < tl) return { fly: true, x: e.x + vx * a, y: e.y + vy * a + 0.5 * g * a * a, vx, vy: vy + g * a };
    return { fly: false, x: e.x + vx * tl, y: ground, since: a - tl };
  }
  const FXDRAW = {
    splat(e, a) {                                                   // death: droplets fly and land as decals, puddle spreads (style: jelly | slime | clay | chrome)
      const dur = 2.2; if (a > dur) return false;
      if (e.style === 'clay') a = Math.floor(a * 8) / 8;            // stop-motion
      const rnd = rng32(e.seed), c = hex(e.col), fade = Math.min(1, (dur - a) / 0.5), ground = e.ground ?? e.y + e.r, clay = e.style === 'clay', metal = e.style === 'chrome';
      const pa = ctx.globalAlpha; ctx.globalAlpha = pa * fade;
      const pw = e.r * 1.5 * (1 - Math.exp(-a * 10));
      ctx.fillStyle = metal ? 'rgba(170,175,185,.95)' : css(c, clay ? 1 : 0.8); ctx.beginPath(); ctx.ellipse(e.x, ground - pw * 0.08, pw, pw * 0.22, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(e.x - pw * 0.3, ground - pw * 0.14, pw * 0.3, pw * 0.05, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 11; i++) {
        const p = ballistic(e, rnd, i, 11, a), rr = e.r * (0.1 + rnd() * 0.16);
        if (p.fly) { const sp = Math.hypot(p.vx, p.vy), st = clay ? 1 : 1 + Math.min(1.2, sp / (e.r * 12)); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.vy, p.vx)); ctx.fillStyle = metal ? '#c9ccd2' : css(c, clay ? 1 : 0.85); ctx.beginPath(); ctx.ellipse(0, 0, rr * st, rr / Math.sqrt(st), 0, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(-rr * 0.3, -rr * 0.3, rr * 0.3, 0, TAU); ctx.fill(); ctx.restore(); }
        else { const sp = Math.min(1, p.since * 12); ctx.fillStyle = metal ? '#b9bcc4' : css(clay ? c : shadeC(e.col, -0.1), clay ? 1 : 0.8); ctx.beginPath(); ctx.ellipse(p.x, p.y - rr * 0.15, rr * (1 + sp * 0.9), rr * (0.45 - sp * 0.15), 0, 0, TAU); ctx.fill(); }
      }
      ctx.globalAlpha = pa;
    },
    drop(e, a) {                                                    // a single falling drip that splats small
      const g = G(e.r * 3), y = e.y + 0.5 * g * a * a, ground = e.ground ?? e.y + e.r * 30;
      if (a > 1.6) return false; const c = hex(e.col);
      if (y < ground) { ctx.fillStyle = css(c, 0.92); ctx.beginPath(); ctx.ellipse(e.x, y, e.r * 0.9, e.r * 1.3, 0, 0, TAU); ctx.fill(); }
      else { const k = Math.min(1, (a - Math.sqrt(2 * (ground - e.y) / g)) * 8); ctx.globalAlpha *= Math.max(0, 1 - (a - 1) / 0.6); ctx.fillStyle = css(c, 0.85); ctx.beginPath(); ctx.ellipse(e.x, ground, e.r * (1 + k * 1.5), e.r * 0.4, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    },
    shatter(e, a) {                                                 // shards carry the captured pixels of whatever was there
      const dur = 1.3; if (a > dur) return false;
      const rnd = rng32(e.seed), fade = Math.min(1, (dur - a) / 0.4), g = G(e.r), n = e.shards.length;
      const pa = ctx.globalAlpha;
      for (let i = 0; i < n; i++) {
        const s = e.shards[i], t = a, x = s.cx + s.vx * t, y = s.cy + s.vy * t + 0.5 * g * t * t, rot = s.spin * t;
        ctx.save(); ctx.globalAlpha = pa * fade; ctx.translate(x, y); ctx.rotate(rot);
        ctx.beginPath(); ctx.moveTo(s.p[0][0], s.p[0][1]); ctx.lineTo(s.p[1][0], s.p[1][1]); ctx.lineTo(s.p[2][0], s.p[2][1]); ctx.closePath();
        ctx.save(); ctx.clip(); if (e.img) ctx.drawImage(e.img, e.x - e.hw - s.cx, e.y - e.hh - s.cy, e.hw * 2, e.hh * 2);
        ctx.fillStyle = css(hex(e.tint), 0.35); ctx.fillRect(-e.r * 2, -e.r * 2, e.r * 4, e.r * 4); ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
      }
      if (a < 0.12) { ctx.save(); ctx.globalAlpha = pa * (1 - a / 0.12); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; for (let i = 0; i < 8; i++) { const an = i / 8 * TAU, r0 = e.r * (0.6 + a * 8), r1 = r0 + e.r * 0.5; ctx.beginPath(); ctx.moveTo(e.x + Math.cos(an) * r0, e.y + Math.sin(an) * r0); ctx.lineTo(e.x + Math.cos(an) * r1, e.y + Math.sin(an) * r1); ctx.stroke(); } ctx.restore(); }
      ctx.globalAlpha = pa;
    },
    pop(e, a) {                                                     // bubble pop: snap ring, film shreds, mist droplets
      const dur = 0.45; if (a > dur) return false; const k = a / dur, rnd = rng32(e.seed), pa = ctx.globalAlpha;
      ctx.globalAlpha = pa * (1 - k); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = Math.max(1, e.r * 0.05 * (1 - k)); ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (1 + k * 0.6), 0, TAU); ctx.stroke();
      const hues = ['#ff5fd2', '#ffd25f', '#5fffb2', '#5fc8ff'];
      for (let i = 0; i < 10; i++) { const an = rnd() * TAU, d = e.r * (1 + k * (1.2 + rnd())), l = 0.3 + rnd() * 0.4; ctx.strokeStyle = hues[i % 4]; ctx.lineWidth = Math.max(1, e.r * 0.04); ctx.beginPath(); ctx.arc(e.x, e.y + k * k * e.r * 0.8, d, an, an + l); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 12; i++) { const an = rnd() * TAU, d = e.r * (1 + k * 2.2 * (0.5 + rnd())); ctx.beginPath(); ctx.arc(e.x + Math.cos(an) * d, e.y + Math.sin(an) * d + k * k * e.r, Math.max(0.8, e.r * 0.04), 0, TAU); ctx.fill(); }
      ctx.globalAlpha = pa;
    },
  };
  // MAT.fx(): draw + expire all effects. MAT.fx(region): only those spawned inside {x,y,w,h} (split screens, galleries)
  function fx(rg) { const now = clock(); for (let i = FX.length - 1; i >= 0; i--) { const e = FX[i]; if (rg && (e.x < rg.x || e.x > rg.x + rg.w || e.y < rg.y || e.y > rg.y + rg.h)) continue; if (FXDRAW[e.kind](e, now - e.t0) === false) FX.splice(i, 1); } }
  const splat = (x, y, r, col, style = 'jelly', ground) => addFx('splat', x, y, r, col, { style, ground });
  const pop = (x, y, r) => addFx('pop', x, y, r, '#ffffff');
  function shatter(x, y, r, o = {}) {                               // call while the object is still on screen (e.g. in update, before the next clear)
    const hw = (o.w || r * 2) / 2 * 1.15, hh = (o.h || r * 2) / 2 * 1.15, m = ctx.getTransform(), img = canvas(hw * 2 * m.a, hh * 2 * m.d);
    try { img.getContext('2d').drawImage(ctx.canvas, (x - hw) * m.a + m.e, (y - hh) * m.d + m.f, hw * 2 * m.a, hh * 2 * m.d, 0, 0, img.width, img.height); } catch (e) {}
    // two-ring radial fracture: inner fan + outer ring split into triangles -> ~30 shards of mixed size
    const n = 10, cuts = Array.from({ length: n }, (_, i) => (i + Math.random() * 0.7) / n * TAU), cx0 = (Math.random() - 0.5) * hw * 0.3, cy0 = (Math.random() - 0.5) * hh * 0.3, shards = [];
    const ring = (a, k) => [Math.cos(a) * hw * k, Math.sin(a) * hh * k], tris = [];
    for (let i = 0; i < n; i++) {
      const a0 = cuts[i], a1 = cuts[(i + 1) % n] + (i === n - 1 ? TAU : 0), k0 = 0.45 + Math.random() * 0.15, k1 = 0.45 + Math.random() * 0.15, I0 = ring(a0, k0), I1 = ring(a1, k1), O0 = ring(a0, 1.25), O1 = ring(a1, 1.25), Om = ring((a0 + a1) / 2, 1.25);
      tris.push([[cx0, cy0], I0, I1], [I0, O0, Om], [I0, Om, I1], [I1, Om, O1]);
    }
    for (const T of tris) {
      const cx = (T[0][0] + T[1][0] + T[2][0]) / 3, cy = (T[0][1] + T[1][1] + T[2][1]) / 3, d = Math.hypot(cx, cy) || 1, sp = r * (1.2 + Math.random() * 2.6) * (0.6 + d / Math.max(hw, hh));
      shards.push({ p: T.map(q => [q[0] - cx, q[1] - cy]), cx: x + cx, cy: y + cy, vx: cx / d * sp, vy: cy / d * sp - r * (1.5 + Math.random() * 2), spin: (Math.random() - 0.5) * 7 });
    }
    return addFx('shatter', x, y, r, o.tint, { shards, img, hw, hh, tint: o.tint || '#d6efe9' });
  }

  // =================================================================== BAKE: record any animation into sprite frames at load
  // MAT.bake(w, h, frames, fps, (t, i) => { ...MAT calls around (0,0)... }) -> clip.draw(x, y, t) ; clip.ms, clip.bytes
  function bakeClip(w, h, frames, fps, fn, scale) {
    const s = scale || dpr(), t0 = performance.now(), list = [], saveCtx = ctx, saveClock = clockOv, saveDpr = dprOv, saveFx = FX.splice(0);
    dprOv = s;
    try {
      for (let i = 0; i < frames; i++) {
        const c = canvas(w * s, h * s), g = c.getContext('2d'); g.setTransform(s, 0, 0, s, w * s / 2, h * s / 2);
        ctx = g; clockOv = 1000 + i / fps; fn(i / fps, i); fx(); list.push(c);
      }
    } finally { ctx = saveCtx; clockOv = saveClock; dprOv = saveDpr; FX.length = 0; FX.push(...saveFx); }
    return {
      frames: list, fps, w, h, ms: performance.now() - t0, bytes: frames * Math.ceil(w * s) * Math.ceil(h * s) * 4,
      draw(x, y, t, loop = true) { let i = Math.floor(t * fps); if (i >= frames) { if (!loop) return false; i %= frames; } ctx.drawImage(list[i], x - w / 2, y - h / 2, w, h); return true; },
    };
  }

  // =================================================================== GLASS (refracts what is already drawn)
  let gscr = null;
  function grab(x, y, w, h) {             // copy a css-px region of the main canvas (current transform applied) into scratch
    const m = ctx.getTransform(), sx = x * m.a + m.e, sy = y * m.d + m.f, sw = w * m.a, sh = h * m.d, pw = Math.ceil(sw), ph = Math.ceil(sh);
    if (!gscr) gscr = canvas(pw, ph);
    if (gscr.width < pw || gscr.height < ph) { gscr.width = Math.max(gscr.width, pw); gscr.height = Math.max(gscr.height, ph); }
    const g = gscr.getContext('2d'); g.clearRect(0, 0, pw, ph); g.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, pw, ph);
    return [pw, ph];
  }
  function glass(x, y, r, tint = '#d6efe9', o = {}) {
    const zoom = o.zoom || 1.6, sr = r * zoom, [pw, ph] = grab(x - sr, y - sr, sr * 2, sr * 2), c = hex(tint);
    if (o.shadow !== false) {
      shadow(x + r * 0.15, y + r * 0.98, r * 0.95, r * 0.22, 0.35);
      const pa = ctx.globalAlpha; ctx.globalAlpha = pa * 0.75; ctx.drawImage(glowSprite(), x + r * 0.15 - r * 0.42, y + r * 0.96 - r * 0.09, r * 0.84, r * 0.18); ctx.globalAlpha = pa;   // caustic
    }
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.save(); ctx.clip();
    ctx.save(); ctx.scale(-1, -1); ctx.drawImage(gscr, 0, 0, pw, ph, -r, -r, r * 2, r * 2); ctx.restore();   // inverted + shrunk: a glass ball
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = css(c, 0.55); ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
    const rim = ctx.createRadialGradient(-r * 0.1, -r * 0.1, r * 0.4, 0, 0, r);
    rim.addColorStop(0, css(c, 0)); rim.addColorStop(0.72, css(mixc(c, DARK, 0.3), 0.18)); rim.addColorStop(0.9, css(mixc(c, DARK, 0.55), 0.55)); rim.addColorStop(1, css(mixc(c, LIGHT, 0.7), 0.85));
    ctx.fillStyle = rim; ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.lineWidth = r * 0.06; ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0.15, 1.35); ctx.stroke();  // secondary reflection
    ctx.lineWidth = r * 0.05; ctx.strokeStyle = 'rgba(90,210,255,.42)'; ctx.beginPath(); ctx.arc(0, 0, r * 0.93, 2.2, 3.9); ctx.stroke();      // dispersion fringe
    ctx.strokeStyle = 'rgba(255,140,60,.4)'; ctx.beginPath(); ctx.arc(0, 0, r * 0.93, -0.7, 0.6); ctx.stroke();
    ctx.save(); ctx.translate(-r * 0.42, -r * 0.44); ctx.rotate(-0.5); ctx.fillStyle = 'rgba(255,255,255,.88)';                     // window reflection
    const q = r * 0.15, gp = r * 0.035;
    for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(a * (q + gp), b * (q * 1.2 + gp), q, q * 1.2, q * 0.25) : ctx.rect(a * (q + gp), b * (q * 1.2 + gp), q, q * 1.2); ctx.fill(); }
    ctx.restore();
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.lineWidth = Math.max(1, r * 0.025); ctx.strokeStyle = css(mixc(c, DARK, 0.6), 0.6); ctx.stroke();
    ctx.restore();
  }
  function pane(x, y, w, h, tint = '#d6efe9', o = {}) {
    const pad = Math.max(w, h) * 0.1, [pw, ph] = grab(x - w / 2 - pad, y - h / 2 - pad, w + pad * 2, h + pad * 2), c = hex(tint), e = Math.min(w, h) * 0.13, rr = Math.min(w, h) * 0.1;
    shadow(x + w * 0.04, y + h * 0.5, w * 0.5, Math.min(w, h) * 0.08, 0.3);
    ctx.save(); ctx.translate(x, y);
    const rect = (ins, rad) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w / 2 + ins, -h / 2 + ins, w - ins * 2, h - ins * 2, rad) : ctx.rect(-w / 2 + ins, -h / 2 + ins, w - ins * 2, h - ins * 2); };
    rect(0, rr); ctx.save(); ctx.clip();
    const fx = -w / 2 - pad, fy = -h / 2 - pad, fw = w + pad * 2, fh = h + pad * 2;
    ctx.drawImage(gscr, 0, 0, pw, ph, fx * 1.08 + w * 0.035, fy * 1.08 + h * 0.025, fw * 1.08, fh * 1.08);        // thick glass: shifted + magnified
    ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w, h); ctx.roundRect ? ctx.roundRect(-w / 2 + e, -h / 2 + e, w - e * 2, h - e * 2, rr * 0.6) : ctx.rect(-w / 2 + e, -h / 2 + e, w - e * 2, h - e * 2);
    ctx.save(); ctx.clip('evenodd'); ctx.drawImage(gscr, 0, 0, pw, ph, fx * 1.3 - w * 0.06, fy * 1.3 - h * 0.05, fw * 1.3, fh * 1.3);    // bevel bends harder
    ctx.fillStyle = css(mixc(c, DARK, 0.4), 0.25); ctx.fillRect(-w, -h, w * 2, h * 2); ctx.restore();
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = css(c, 0.75); ctx.fillRect(-w, -h, w * 2, h * 2); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(-w, -h, w * 2, h * 2);
    ctx.rotate(-0.6); ctx.fillStyle = 'rgba(255,255,255,.32)'; ctx.fillRect(-w * 0.15, -h * 2, Math.min(w, h) * 0.16, h * 4); ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(Math.min(w, h) * 0.1, -h * 2, Math.min(w, h) * 0.06, h * 4);
    ctx.restore();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.85)'; rect(2, rr); ctx.stroke();
    ctx.lineWidth = Math.max(1.5, e * 0.25); ctx.strokeStyle = css(mixc(c, DARK, 0.55), 0.6); rect(0, rr); ctx.stroke();
    ctx.restore();
  }

  // =================================================================== CLAY (matte, fingerprints, 8 fps boil)
  function claySprite(shape, qw, qh, col, seed, v) {
    const s = dpr(), m = 4;
    return bake(`clay|${shape}|${qw}|${qh}|${col}|${seed}|${v}|${s}`, (qw + m * 2) * s, (qh + m * 2) * s, (g, c) => {
      c.s = s; c.ax = qw / 2 + m; c.ay = qh / 2 + m; g.scale(s, s); g.translate(c.ax, c.ay);
      const R = Math.max(qw, qh) / 2, rnd = rng32(seed * 101 + 7), vr = rng32(seed * 101 + 7 + v * 9973);
      const pts = outline(shape, qw / 2 * 0.95, qh / 2 * 0.95, rnd, 0.04, 0).map(([x, y], i, A) => { const a = i / A.length * TAU, k = 1 + 0.018 * Math.sin(a * 7 + seed) + 0.014 * Math.sin(a * 3 + v * 2.1) + (vr() - 0.5) * 0.004; return [x * k, y * (k + (y > 0 ? 0.02 : 0))]; });
      pathSmooth(g, pts); g.fillStyle = col; g.fill();
      g.save(); g.clip();
      const gr = g.createRadialGradient(-qw * 0.28, -qh * 0.34, R * 0.05, -qw * 0.05, -qh * 0.05, R * 1.25);
      gr.addColorStop(0, tone(col, 0.3)); gr.addColorStop(0.42, tone(col, 0.02)); gr.addColorStop(0.78, tone(col, -0.22)); gr.addColorStop(1, tone(col, -0.5));
      g.fillStyle = gr; g.fillRect(-qw, -qh, qw * 2, qh * 2);
      const sp = Math.max(1.1, Math.min(2, R * 0.022));                                  // fingerprints: fine broken ridge arcs, light + dark pairs
      for (let f = 0; f < Math.min(12, 2 + (R > 30 ? 2 : 0) + Math.floor(qw * qh / 9000)); f++) {
        const fx = (rnd() - 0.5) * qw * 0.65, fy = (rnd() - 0.5) * qh * 0.65, rot = rnd() * TAU, rings = 5 + (rnd() * 5 | 0), base = 2 + rnd() * 3;
        g.save(); g.translate(fx + (vr() - 0.5) * 0.5, fy + (vr() - 0.5) * 0.5); g.rotate(rot); g.lineWidth = sp * 0.38;
        for (let j = 0; j < rings; j++) { let a = -0.9 + rnd() * 0.4; const end = 0.9 + rnd() * 0.5, rr = (base + j) * sp;
          while (a < end) { const seg = 0.25 + rnd() * 0.7; g.strokeStyle = tone(col, 0.3, 0.32); g.beginPath(); g.ellipse(0, 0, rr * 1.4, rr, 0, a, Math.min(end, a + seg)); g.stroke();
            g.strokeStyle = tone(col, -0.35, 0.22); g.beginPath(); g.ellipse(0, sp * 0.4, rr * 1.4, rr, 0, a, Math.min(end, a + seg)); g.stroke(); a += seg + 0.08 + rnd() * 0.3; } }
        g.restore();
      }
      g.strokeStyle = tone(col, -0.45, 0.35); g.lineWidth = Math.max(1, Math.min(2.5, R * 0.03)); g.lineCap = 'round';   // smoothing smears (kept off the face area)
      for (let i = 0; i < 3; i++) { const side = i % 2 ? 1 : -1, sx = side * qw * (0.12 + rnd() * 0.22), sy = qh * (0.12 + rnd() * 0.25), L2 = Math.min(40, R * (0.15 + rnd() * 0.2)); g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + L2 / 2, sy - L2 * 0.25, sx + L2, sy + L2 * 0.05); g.stroke(); }
      for (let i = 0; i < 4; i++) {                                         // thumb dents: dark top lip, light bottom lip
        const dx = (i % 2 ? 1 : -1) * qw * (0.18 + rnd() * 0.22), dy = qh * (rnd() < 0.5 ? -0.3 : 0.22) * (0.6 + rnd() * 0.5), dr = Math.min(9, R * (0.07 + rnd() * 0.08));
        g.fillStyle = tone(col, -0.25, 0.22); g.beginPath(); g.ellipse(dx, dy, dr, dr * 0.7, rnd(), 0, TAU); g.fill();
        g.strokeStyle = tone(col, 0.35, 0.35); g.lineWidth = Math.max(0.8, dr * 0.18); g.beginPath(); g.ellipse(dx, dy + dr * 0.15, dr, dr * 0.7, 0, 0.2, Math.PI - 0.2); g.stroke();
      }
      for (let i = 0; i < R * 2.2; i++) { g.fillStyle = rnd() < 0.5 ? tone(col, -0.45, 0.25) : tone(col, 0.4, 0.3); g.fillRect((rnd() - 0.5) * qw, (rnd() - 0.5) * qh, 0.6 + rnd(), 0.6 + rnd()); }
      g.fillStyle = 'rgba(255,246,226,.2)'; g.beginPath(); g.ellipse(-qw * 0.22, -qh * 0.28, qw * 0.16, qh * 0.08, -0.5, 0, TAU); g.fill();   // waxy sheen
      g.restore();
      g.save(); if ('filter' in g) g.filter = 'blur(1px)'; pathSmooth(g, pts); g.strokeStyle = tone(col, -0.55, 0.45); g.lineWidth = 2; g.stroke(); g.restore();
    });
  }
  function clay(x, y, r, col, o = {}) {      // o.sx/sy/rot: pose (feet-anchored); eyes ride the same transform
    const w = o.w || r * 2, h = o.h || r * 2, shape = o.shape || (o.w ? 'rect' : 'ball'), seed = o.seed || 1, step = Math.floor(raw() * (o.fps || 8));
    const qw = qz(w), qh = qz(h), sp = claySprite(shape, qw, qh, col, seed, (step + seed) % 3), jr = rng32(step * 7 + seed), sx = o.sx || 1, sy = o.sy || 1;
    if (o.shadow !== false) shadow(x, y + h * 0.47, w * 0.52 * sx, Math.min(w, h) * 0.12, 0.5);
    ctx.save(); ctx.translate(x + (jr() - 0.5) * 0.9, y + h / 2 + (jr() - 0.5) * 0.9); ctx.rotate((jr() - 0.5) * 0.02 + (o.rot || 0)); ctx.scale(sx, sy);
    ctx.save(); ctx.scale(w / qw, h / qh); blit(sp, 0, -qh / 2); ctx.restore();
    if (o.face) eyes(0, -h / 2, Math.min(w, h) / 2, 'clay', o);
    ctx.restore();
  }

  // =================================================================== PAPER cut-out + FELT
  function flatSprite(kind, shape, qw, qh, col, seed, v, thread) {
    const s = dpr(), m = Math.max(6, Math.min(qw, qh) * 0.1) + 4;
    return bake(`${kind}|${shape}|${qw}|${qh}|${col}|${seed}|${v}|${thread}|${s}`, (qw + m * 2) * s, (qh + m * 2) * s, (g, c) => {
      c.s = s; c.ax = qw / 2 + m; c.ay = qh / 2 + m; g.scale(s, s); g.translate(c.ax, c.ay);
      const rnd = rng32(seed * 53 + v * 7 + qw), paper = kind === 'paper', R = Math.max(qw, qh) / 2;
      const per = paper ? Math.max(10, Math.round((qw + qh) / 7)) : 0;
      const pts = outline(shape, qw / 2 * 0.96, qh / 2 * 0.96, rnd, paper ? 0.012 : 0.02, paper ? 0.03 : 0.012, shape === 'rect' || shape === 'circle' || shape === 'blob' ? per : 0);
      const path = () => paper ? pathPoly(g, pts) : pathSmooth(g, pts);
      g.save(); g.shadowColor = paper ? 'rgba(60,32,24,.42)' : 'rgba(40,20,36,.4)'; g.shadowBlur = (paper ? 5 : 8) * s;
      g.shadowOffsetX = paper ? 2 + qw * 0.015 : 1; g.shadowOffsetY = paper ? 3 + qh * 0.025 : 3; path(); g.fillStyle = col; g.fill(); g.restore();
      g.save(); path(); g.clip();
      if (paper) {
        g.globalCompositeOperation = 'multiply'; g.fillStyle = g.createPattern(fibreTile(), 'repeat'); g.save(); g.translate(rnd() * 256, rnd() * 256); g.fillRect(-qw - 256, -qh - 256, qw * 2 + 512, qh * 2 + 512); g.restore();
        g.globalCompositeOperation = 'source-over';
        const lg = g.createLinearGradient(0, -qh / 2, 0, qh / 2); lg.addColorStop(0, 'rgba(255,246,226,.12)'); lg.addColorStop(1, 'rgba(46,24,50,.08)'); g.fillStyle = lg; g.fillRect(-qw, -qh, qw * 2, qh * 2);
        g.translate(1.2, 1.4); path(); g.strokeStyle = 'rgba(255,250,240,.55)'; g.lineWidth = 1.6; g.stroke();          // lit lip (top-left)
      } else {
        g.fillStyle = g.createPattern(feltTile(col), 'repeat'); g.save(); g.translate(rnd() * 160, rnd() * 160); g.fillRect(-qw - 160, -qh - 160, qw * 2 + 320, qh * 2 + 320); g.restore();
        const n = Math.min(4000, qw * qh * 0.05); g.lineWidth = 0.6;                               // felt: fibre tile + a few stray curls
        for (let i = 0; i < n; i++) { const x0 = (rnd() - 0.5) * qw, y0 = (rnd() - 0.5) * qh, a = rnd() * TAU, l = 2 + rnd() * 4; g.strokeStyle = tone(col, (rnd() - 0.3) * 0.5, 0.5); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + Math.cos(a + 1) * l, y0 + Math.sin(a + 1) * l, x0 + Math.cos(a) * l * 1.5, y0 + Math.sin(a) * l * 1.5); g.stroke(); }
        const gr = g.createRadialGradient(-qw * 0.2, -qh * 0.25, 0, 0, 0, R * 1.1); gr.addColorStop(0, 'rgba(255,246,226,.12)'); gr.addColorStop(1, 'rgba(46,24,50,.3)'); g.fillStyle = gr; g.fillRect(-qw, -qh, qw * 2, qh * 2);
      }
      g.restore();
      if (paper) { path(); g.strokeStyle = 'rgba(255,248,236,.9)'; g.lineWidth = 1.1; g.stroke(); }                     // white core at the cut
      else {
        g.lineCap = 'round';                                                                       // fuzzy felt edge
        walk(pts, 1.1, (x, y, a) => { const l = 1 + rnd() * 2.6, b = a - Math.PI / 2 + (rnd() - 0.5) * 2.2; g.strokeStyle = tone(col, (rnd() - 0.4) * 0.5, 0.8); g.lineWidth = 0.7; g.beginPath(); g.moveTo(x - Math.cos(b) * l * 0.5, y - Math.sin(b) * l * 0.5); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke(); });
        const ins = Math.max(3.5, Math.min(qw, qh) * 0.09), sc = pts.map(([x, y]) => { const L = Math.hypot(x, y) || 1; return [x * (1 - ins / L), y * (1 - ins / L)]; });
        g.lineWidth = Math.max(1.4, Math.min(qw, qh) * 0.025);                                     // running stitch in embroidery thread
        walk(sc, 7, (x, y, a) => {
          const dx = Math.cos(a) * 2.2, dy = Math.sin(a) * 2.2;
          g.strokeStyle = 'rgba(40,20,36,.35)'; g.beginPath(); g.moveTo(x - dx + 0.6, y - dy + 0.9); g.lineTo(x + dx + 0.6, y + dy + 0.9); g.stroke();
          g.strokeStyle = thread; g.beginPath(); g.moveTo(x - dx, y - dy); g.lineTo(x + dx, y + dy); g.stroke();
        });
      }
    });
  }
  function paper(x, y, w, h, col, o = {}) {
    const qw = qz(w), qh = qz(h), v = o.boil ? Math.floor(clock() * 4) % 2 : 0, sp = flatSprite('paper', o.shape || 'rect', qw, qh, col, o.seed || 1, v, '');
    ctx.save(); ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot); blit(sp, 0, 0, w / qw, h / qh); ctx.restore();
    if (o.face) eyes(x, y, Math.min(w, h) / 2, 'googly', o);
  }
  function felt(x, y, w, h, col, o = {}) {
    const qw = qz(w), qh = qz(h), sp = flatSprite('felt', o.shape || 'rect', qw, qh, col, o.seed || 1, 0, o.thread || '#f4ead6');
    ctx.save(); ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot); blit(sp, 0, 0, w / qw, h / qh); ctx.restore();
    if (o.face) eyes(x, y, Math.min(w, h) / 2, 'googly', o);
  }

  // =================================================================== BACKDROPS (baked once per size + palette)
  function vig(g, w, h, a = 0.32) { g.globalAlpha = a; g.drawImage(vignette(), -w * 0.1, -h * 0.1, w * 1.2, h * 1.2); g.globalAlpha = 1; }
  function fibreOver(g, w, h, a, rnd) { g.save(); g.globalAlpha = a; g.globalCompositeOperation = 'multiply'; g.fillStyle = g.createPattern(fibreTile(), 'repeat'); g.translate(-(rnd() * 256 | 0), -(rnd() * 256 | 0)); g.fillRect(0, 0, w + 256, h + 256); g.restore(); }
  function mottle(g, w, h, rnd, col, n = 40, a = 0.05) { for (let i = 0; i < n; i++) { g.fillStyle = tone(col, rnd() < 0.5 ? -0.4 : 0.4, a * rnd()); g.beginPath(); g.arc(rnd() * w, rnd() * h, 20 + rnd() * Math.max(w, h) * 0.15, 0, TAU); g.fill(); } }
  const BACK = {
    knit(g, w, h, p, rnd) {                                       // Fair Isle jumper: oatmeal field, bands + diamond motif
      const sw = Math.max(9, U * 2.1);
      knitInto(g, 0, 0, w, h, (c, r) => {
        const k = ((r % 30) + 30) % 30, cc = ((c % 6) + 6) % 6;
        if (k < 11) return p.bg;
        if (k < 13 || (k >= 18 && k < 20)) return p.p1;
        if (k < 18) { const rr = k - 13; return Math.abs(cc - 3) + Math.abs(rr - 2) <= 2 ? p.p2 : p.bg; }
        if (k === 25) return c % 4 === 0 ? p.accent : p.bg;
        return p.bg;
      }, sw);
      g.fillStyle = css(hex(p.ink), 0.12); g.fillRect(0, 0, w, h);
      vig(g, w, h, 0.3);
    },
    granny(g, w, h, p, rnd) {                                     // granny-square blanket
      const sz = Math.max(70, U * 19), cols = Math.ceil(w / sz) + 1, rows = Math.ceil(h / sz) + 1, step = sz / 2 / 4.4;
      g.fillStyle = tone(p.ink, 0.05); g.fillRect(0, 0, w, h);
      const hues = [p.p1, p.p2, p.p3, p.accent];
      for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
        const cx = (gx + 0.5) * sz - (cols * sz - w) / 2, cy = (gy + 0.5) * sz - (rows * sz - h) / 2;
        const order = hues.slice().sort(() => rnd() - 0.5), rc = [order[0], order[1], order[2], p.bg];
        for (let k = 0; k < 4; k++) {
          const hk = (k + 0.55) * step, col = rc[k], L = loopSprite(col, step * 0.5, step * 1.12, (gx + gy + k) % 5), lw = L.width / L.s, lh = L.height / L.s;
          for (let side = 0; side < 4; side++) {
            g.save(); g.translate(cx, cy); g.rotate(side * Math.PI / 2);
            const nc = k + 1;
            for (let i = 0; i <= nc; i++) {
              if (k === 0 && i === nc) continue;
              const xx = k === 0 ? 0 : lerp(-hk * 0.88, hk * 0.88, i / nc);
              for (let d = -1; d <= 1; d++) g.drawImage(L, xx + d * step * 0.4 - lw / 2, -hk - lh / 2 + step * 0.08 * Math.abs(d), lw, lh);
            }
            g.restore();
          }
        }
      }
      g.fillStyle = css(hex(p.ink), 0.38); g.fillRect(0, 0, w, h);                 // calm it down so game objects pop
      vig(g, w, h, 0.3);
    },
    felt(g, w, h, p, rnd) {
      g.fillStyle = p.bg; g.fillRect(0, 0, w, h); mottle(g, w, h, rnd, p.bg, 50, 0.08);
      g.fillStyle = g.createPattern(feltTile(p.bg), 'repeat'); g.fillRect(0, 0, w, h);
      vig(g, w, h, 0.35);
    },
    paper(g, w, h, p, rnd) { g.fillStyle = p.bg; g.fillRect(0, 0, w, h); mottle(g, w, h, rnd, p.bg, 30, 0.06); fibreOver(g, w, h, 0.9, rnd); vig(g, w, h, 0.22); },
    kraft(g, w, h, p, rnd) {
      g.fillStyle = '#c39a6b'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(90,60,30,.05)';
      for (let x = 0; x < w; x += 7) g.fillRect(x, 0, 3, h);
      mottle(g, w, h, rnd, '#c39a6b', 40, 0.08); fibreOver(g, w, h, 1, rnd); fibreOver(g, w, h, 0.6, rnd); vig(g, w, h, 0.3);
    },
    paperscape(g, w, h, p, rnd) {                                 // layered torn-paper hills over a paper sky
      BACK.paper(g, w, h, p, rnd);
      const layers = [p.p3, p.p2, p.p1];
      layers.forEach((col, i) => {
        const top = h * (0.62 + i * 0.1), sp = flatSprite('paper', 'blob', w * 1.4, h * 0.6, col, 11 + i, 0, '');
        g.drawImage(sp, w * 0.5 - sp.ax + (i - 1) * w * 0.12, top - sp.ay + h * 0.3, sp.width / sp.s, sp.height / sp.s);
      });
    },
    clay(g, w, h, p, rnd) {                                       // rolled plasticine slab: smears, fingerprints, tool marks
      g.fillStyle = p.bg; g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,246,226,.12)'); gr.addColorStop(1, 'rgba(46,24,50,.12)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.lineCap = 'round'; if ('filter' in g) g.filter = 'blur(1.5px)';
      for (let i = 0; i < (w * h) / 700; i++) { const x = rnd() * w, y = rnd() * h, l = 20 + rnd() * 110; g.strokeStyle = tone(p.bg, rnd() < 0.5 ? -0.35 : 0.4, 0.08 + rnd() * 0.12); g.lineWidth = 3 + rnd() * 10; const a = (rnd() - 0.5) * 0.7; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + Math.sin(a) * l / 2 + (rnd() - 0.5) * 10, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      g.filter = 'none';
      for (let f = 0; f < (w * h) / 25000; f++) { const fx = rnd() * w, fy = rnd() * h, rot = rnd() * TAU; g.save(); g.translate(fx, fy); g.rotate(rot); g.lineWidth = 0.7;
        for (let j = 2; j < 9; j++) { g.strokeStyle = tone(p.bg, 0.35, 0.3); g.beginPath(); g.ellipse(0, 0, j * 2.4, j * 1.7, 0, -0.8, 0.9); g.stroke(); g.strokeStyle = tone(p.bg, -0.3, 0.18); g.beginPath(); g.ellipse(0, 0.8, j * 2.4, j * 1.7, 0, -0.8, 0.9); g.stroke(); } g.restore(); }
      for (let i = 0; i < (w * h) / 20000; i++) { const x = rnd() * w, y = rnd() * h, l = 30 + rnd() * 60; g.strokeStyle = tone(p.bg, -0.4, 0.25); g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (rnd() - 0.5) * 4); g.stroke(); g.strokeStyle = tone(p.bg, 0.5, 0.35); g.beginPath(); g.moveTo(x, y + 1.2); g.lineTo(x + l, y + 1.2); g.stroke(); }  // tool marks
      for (let i = 0; i < 30; i++) { g.fillStyle = tone(p.bg, rnd() < 0.5 ? -0.5 : 0.5, 0.35); g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
      vig(g, w, h, 0.3);
    },
    gingham(g, w, h, p, rnd) {                                    // picnic tablecloth (shows jelly/glass translucency)
      const sz = Math.max(18, U * 5.5); g.fillStyle = p.bg; g.fillRect(0, 0, w, h);
      g.fillStyle = css(hex(p.p1), 0.42); for (let x = 0; x < w; x += sz * 2) g.fillRect(x, 0, sz, h); for (let y = 0; y < h; y += sz * 2) g.fillRect(0, y, w, sz);
      g.lineWidth = 0.6;
      for (let y = 0; y < h; y += 2.2) { g.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.07})`; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      for (let x = 0; x < w; x += 2.2) { g.strokeStyle = `rgba(60,30,40,${0.03 + rnd() * 0.05})`; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      fibreOver(g, w, h, 0.5, rnd); vig(g, w, h, 0.28);
    },
    stripes(g, w, h, p, rnd) {                                    // awning stripes: high-contrast detail for glass to bend
      const sz = Math.max(20, U * 6); g.fillStyle = p.bg; g.fillRect(0, 0, w, h);
      g.fillStyle = p.p1; for (let x = 0; x < w + sz; x += sz * 2) { g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= h; y += 20) g.lineTo(x + Math.sin(y * 0.01 + x) * 1.5, y); for (let y = h; y >= 0; y -= 20) g.lineTo(x + sz + Math.sin(y * 0.012 + x) * 1.5, y); g.fill(); }
      g.fillStyle = p.accent; for (let y = sz * 3; y < h; y += sz * 5) g.fillRect(0, y, w, Math.max(3, sz * 0.18));
      fibreOver(g, w, h, 0.8, rnd); vig(g, w, h, 0.25);
    },
    tiles(g, w, h, p, rnd) {                                      // glazed ceramic tiles: reflective world for slime / chrome / bubbles
      const sz = Math.max(30, U * 9), gr = Math.max(2, sz * 0.06);
      g.fillStyle = tone(p.bg, -0.45); g.fillRect(0, 0, w, h);
      for (let y = 0; y < h + sz; y += sz) for (let x = 0; x < w + sz; x += sz) {
        const x0 = x + gr / 2, y0 = y + gr / 2, s = sz - gr;
        g.beginPath(); g.roundRect ? g.roundRect(x0, y0, s, s, s * 0.08) : g.rect(x0, y0, s, s);
        g.fillStyle = tone(p.bg, (rnd() - 0.5) * 0.1); g.fill();
        const gl = g.createLinearGradient(x0, y0, x0 + s, y0 + s); gl.addColorStop(0, 'rgba(255,255,255,.22)'); gl.addColorStop(0.45, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(46,24,50,.14)'); g.fillStyle = gl; g.fill();
        g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + s * 0.1, y0 + 1.5); g.lineTo(x0 + s * 0.9, y0 + 1.5); g.stroke();
        if (rnd() < 0.2) { g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = s * 0.08; g.beginPath(); g.moveTo(x0 + s * 0.2, y0 + s * 0.75); g.lineTo(x0 + s * 0.75, y0 + s * 0.2); g.stroke(); }
      }
      vig(g, w, h, 0.3);
    },
    frost(g, w, h, p, rnd) {                                      // frosted window: ice crystals + speckle, cool vignette
      g.fillStyle = p.bg; g.fillRect(0, 0, w, h); mottle(g, w, h, rnd, p.bg, 40, 0.12);
      g.strokeStyle = '#ffffff'; g.lineCap = 'round'; g.lineWidth = 0.8;
      for (let i = 0; i < (w * h) / 2200; i++) {
        const x = rnd() * w, y = rnd() * h, s = 2 + rnd() * 8, a0 = rnd(); g.globalAlpha = 0.2 + rnd() * 0.5; g.beginPath();
        for (let k = 0; k < 6; k++) { const a = a0 + k * Math.PI / 3, bx = x + Math.cos(a) * s * 0.55, by = y + Math.sin(a) * s * 0.55; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a + 0.6) * s * 0.3, by + Math.sin(a + 0.6) * s * 0.3); }
        g.stroke();
      }
      g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < (w * h) / 300; i++) g.fillRect(rnd() * w, rnd() * h, 1, 1);
      const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75); gr.addColorStop(0, 'rgba(50,100,135,0)'); gr.addColorStop(1, 'rgba(50,100,135,.35)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    },
  };
  BACK.crochet = BACK.granny; BACK.riso = BACK.paper;
  function backdrop(style, o = {}) {
    style = style || cur.backdrop; const x = o.x || 0, y = o.y || 0, w = Math.ceil(o.w || W), h = Math.ceil(o.h || H), s = Math.min(dpr(), 1.5);
    const c = bake(`bd|${style}|${w}|${h}|${palKey}|${s}`, w * s, h * s, g => { g.scale(s, s); (BACK[style] || BACK.paper)(g, w, h, P, rng32(w * 7 + h)); }, bigCache, 12);
    ctx.drawImage(c, x, y, w, h);
  }

  // =================================================================== POST passes (full frame, device px)
  let pscr = null; const pats = new Map();
  const pat = (key, tile) => { let p = pats.get(key); if (!p) { p = ctx.createPattern(tile, 'repeat'); pats.set(key, p); } return p; };
  function halftoneTile(cell) {
    const c = Math.max(4, Math.round(cell));
    return bake(`ht|${c}`, c, c, g => {                          // dots on a 45 degree grid (corners + centre), white paper between
      g.fillStyle = '#fff'; g.fillRect(0, 0, c, c);
      for (const [x, y] of [[0, 0], [c, 0], [0, c], [c, c], [c / 2, c / 2]]) { const gr = g.createRadialGradient(x, y, 0, x, y, c * 0.42); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.6, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - c, y - c, c * 2, c * 2); }
    });
  }
  let frameNo = 0;
  function post(style, o = {}) {
    style = style || cur.post; if (!style || style === 'none') return;
    frameNo++;
    const d = dpr(), x = (o.x || 0) * d, y = (o.y || 0) * d, w = (o.w || W) * d, h = (o.h || H) * d, amt = o.amount ?? 1;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    const fillPat = (p, ox, oy, sc = 1, rot = 0) => { ctx.save(); ctx.translate(x + ox, y + oy); ctx.scale(sc, sc); ctx.fillStyle = p;
      if (rot) { ctx.rotate(rot); const R = Math.hypot(w, h) / sc; ctx.fillRect(-R, -R, R * 2, R * 2); } else ctx.fillRect(-ox / sc - 2, -oy / sc - 2, w / sc + 4, h / sc + 4); ctx.restore(); };
    const grain = a => { const i = frameNo % 3, sc = Math.max(1, d * 0.75); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = a; fillPat(pat('n' + i, noiseTile(i)), (frameNo * 37) % 128, (frameNo * 71) % 128, sc); };
    if (style === 'grain') { grain(0.2 * amt); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.25 * amt; ctx.drawImage(vignette(), x - w * 0.1, y - h * 0.1, w * 1.2, h * 1.2); }
    else if (style === 'paper') { ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.55 * amt; fillPat(pat('fibre', fibreTile()), 0, 0, d); grain(0.1 * amt); }
    else if (style === 'riso') {
      const sw = Math.ceil(w / 2), sh = Math.ceil(h / 2);                      // 1. ink misregistration: tinted half-res copy, offset, multiplied
      if (!pscr) pscr = canvas(sw, sh); if (pscr.width < sw || pscr.height < sh) { pscr.width = Math.max(pscr.width, sw); pscr.height = Math.max(pscr.height, sh); }
      const g = pscr.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(ctx.canvas, x, y, w, h, 0, 0, sw, sh);
      g.globalCompositeOperation = 'screen'; g.fillStyle = o.ink || cur.ink2 || '#ff48b0'; g.fillRect(0, 0, sw, sh); g.globalCompositeOperation = 'source-over';
      const off = Math.max(2, U * 0.5) * d;                                      // darken: paper stays clean, ghost only shows beside shapes
      ctx.globalCompositeOperation = 'darken'; ctx.globalAlpha = 0.9 * amt; ctx.drawImage(pscr, 0, 0, sw, sh, x + off, y - off * 0.6, w, h);
      ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.42 * amt; fillPat(pat('ht', halftoneTile(Math.max(6, U * 1.5) * d)), 0, 0, 1, 0.26); // 2. halftone screen, 15 degrees
      grain(0.22 * amt);                                                         // 3. paper tooth + ink speckle
      ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.45 * amt; fillPat(pat('fibre', fibreTile()), 0, 0, d);
    }
    ctx.restore();
  }

  // =================================================================== STYLE presets
  // palette roles: bg (backdrop field), p1-p3 (objects / players), accent (score, pickups), ink (dark text, outlines)
  // tier: 'headline' = alive, redrawn every frame (recommended); 'secondary' = baked textures (kept for completeness)
  const STYLES = {
    jelly:   { tier: 'headline', bg: '#f5ecdc', p1: '#e5384a', p2: '#7cc242', p3: '#f19a26', accent: '#7a4bb3', ink: '#3d2530', backdrop: 'gingham', post: 'grain', body: 'jelly', block: 'jelly', brief: 'bouncy, physics, food, match-3, cute chaos' },
    slime:   { tier: 'headline', bg: '#cfc6dc', p1: '#8ccf3f', p2: '#e04f9b', p3: '#f39a2b', accent: '#2fa9bd', ink: '#2c2236', backdrop: 'tiles', post: 'grain', body: 'slime', block: 'slime', brief: 'gross-out, lab, monsters, merge/split mechanics, sticky platformer' },
    glass:   { tier: 'headline', bg: '#f3ece0', p1: '#2a7f87', p2: '#f2a07b', p3: '#f2c14e', accent: '#c4473a', ink: '#23313a', backdrop: 'stripes', post: 'grain', body: 'glass', block: 'pane', brief: 'marbles, potions, precise aiming, breakables' },
    ice:     { tier: 'headline', bg: '#dcecf2', p1: '#e2533b', p2: '#bfe3ef', p3: '#2f6f8f', accent: '#f2b33b', ink: '#1f3340', backdrop: 'frost', post: 'grain', body: 'jelly', block: 'ice', brief: 'winter, sliding, breakout, smash-the-blocks' },
    chrome:  { tier: 'headline', bg: '#e3d5bf', p1: '#c9ccd2', p2: '#d9a441', p3: '#b87363', accent: '#2f7f86', ink: '#2a2622', backdrop: 'tiles', post: 'grain', body: 'chrome', block: 'pane', brief: 'liquid metal, sci-fi without neon, T-1000 merge, heavy physics' },
    bubble:  { tier: 'headline', bg: '#2f6f6a', p1: '#f2c14e', p2: '#e86f5a', p3: '#f4ead6', accent: '#ffd25f', ink: '#1d2b2a', backdrop: 'tiles', post: 'grain', body: 'bubble', block: 'pane', brief: 'floaty, calm, popping, bath-time, rhythm' },
    clay:    { tier: 'headline', bg: '#e6d3b3', p1: '#d9583b', p2: '#2f8f8a', p3: '#e4b13a', accent: '#7a5bb5', ink: '#4a2f26', backdrop: 'clay', post: 'grain', body: 'clay', block: 'clay', brief: 'stop-motion, silly, food fight, brawler' },
    fur:     { tier: 'headline', bg: '#e7b9a5', p1: '#ef6a4f', p2: '#8f6bd1', p3: '#9cbf4e', accent: '#f3c84b', ink: '#3a2238', backdrop: 'felt', post: 'grain', body: 'fur', block: 'felt', brief: 'monsters, creatures, party, chaotic multiplayer' },
    crochet: { tier: 'secondary', bg: '#efe2c8', p1: '#d0603f', p2: '#e3a72f', p3: '#6f9a72', accent: '#3d8087', ink: '#3b2733', backdrop: 'granny', post: 'grain', body: 'crochet', block: 'knit', brief: 'cosy, handmade' },
    knit:    { tier: 'secondary', bg: '#ece0c9', p1: '#a8323e', p2: '#2f5d50', p3: '#d9a53f', accent: '#5b86a8', ink: '#33262c', backdrop: 'knit', post: 'grain', body: 'crochet', block: 'knit', brief: 'winter, holiday' },
    felt:    { tier: 'secondary', bg: '#3e6b52', p1: '#d1493f', p2: '#efc35a', p3: '#e9dcc4', accent: '#7fb2c9', ink: '#22302a', backdrop: 'felt', post: 'grain', body: 'felt', block: 'felt', brief: 'storybook, board-game' },
    paper:   { tier: 'secondary', bg: '#efe5d0', p1: '#e2533b', p2: '#2d4a7a', p3: '#7a8b3a', accent: '#f0b23b', ink: '#2b2220', backdrop: 'paper', post: 'paper', body: 'paper', block: 'paper', brief: 'pop-up book, theatre' },
    riso:    { tier: 'secondary', bg: '#f2ecdc', p1: '#0078bf', p2: '#ff48b0', p3: '#ffd000', accent: '#00a95c', ink: '#262335', backdrop: 'paper', post: 'riso', body: 'paper', block: 'paper', ink2: '#ff48b0', brief: 'zine, gig poster, score attack' },
  };
  let cur = STYLES.jelly, P = cur, palKey = '';
  const api = {
    styles: Object.keys(STYLES), headline: Object.keys(STYLES).filter(k => STYLES[k].tier === 'headline'), secondary: Object.keys(STYLES).filter(k => STYLES[k].tier === 'secondary'),
    palette: [], colors: {}, stats,
    style(name, o = {}) {
      cur = Object.assign({}, STYLES[name] || STYLES.jelly, o.override || {}); cur.name = STYLES[name] ? name : 'jelly'; P = cur;
      palKey = [cur.bg, cur.p1, cur.p2, cur.p3, cur.accent, cur.ink].join('');
      api.colors = { bg: cur.bg, p1: cur.p1, p2: cur.p2, p3: cur.p3, accent: cur.accent, ink: cur.ink };
      api.palette = [cur.bg, cur.p1, cur.p2, cur.p3, cur.accent, cur.ink];
      if (o.theme !== false && typeof THEME !== 'undefined') {
        THEME.bg = cur.ink; THEME.accent = cur.accent; THEME.players = [cur.p1, cur.p2, cur.p3, cur.accent];
        if (document.body) document.body.style.background = cur.ink; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = cur.ink;
      }
      if (o.warm !== false && typeof W === 'number') setTimeout(() => { try { const s = Math.min(dpr(), 1.5), w = Math.ceil(W), h = Math.ceil(H); bake(`bd|${cur.backdrop}|${w}|${h}|${palKey}|${s}`, w * s, h * s, g => { g.scale(s, s); BACK[cur.backdrop](g, w, h, P, rng32(w * 7 + h)); }, bigCache, 12); } catch (e) {} }, 0);  // warm the backdrop off the first frame
      return cur;
    },
    get current() { return cur.name; },
    // materials
    fur, crochet, knit, jelly, slime, chrome, bubble, ice, glass, pane, clay, paper, felt, shadow, backdrop, post, tone, shadeHex,
    // animation: state lives on the object you pass (obj._m motion springs, obj._soft spring ring)
    motion, squash, stretch, hit, blink, melt, poke, wobble, crack, goo,
    land: squash, jump: stretch,
    // one-shot effects: spawn, then call MAT.fx() once per frame after drawing objects
    fx, splat, pop, shatter, drip: (x, y, r, col, ground) => addFx('drop', x, y, r, col, { ground }),
    get effects() { return FX.length; },
    bake: bakeClip,
    stopMotion(fps) { stepFps = fps || 0; },                        // quantise idle animation + effects to N fps (whole-scene stop-motion)
    setClock(t) { clockOv = t; },                                   // tests / benchmarks only
    // one-call style-aware drawing: obj needs x, y, r (+ col). Motion + soft-body state is kept on obj.
    body(o, opt = {}) {
      const col = opt.col || o.col || cur.p1, r = o.r || U * 4, b = opt.as || cur.body, f = Object.assign({ face: true, seed: o.id || 1 }, opt);
      if (b === 'jelly') return jelly(o, f); if (b === 'slime') return slime(o, f); if (b === 'chrome') return chrome(o, f); if (b === 'bubble') return bubble(o, f);
      if (b === 'ice') return ice(o, f);
      const p = pose(o, r);
      if (b === 'fur') fur(o.x, o.y, r, col, Object.assign({ state: o, sx: p.sx * (opt.sx || 1), sy: p.sy * (opt.sy || 1) }, f));
      else if (b === 'clay') clay(o.x, o.y, r, col, Object.assign({}, f, { sx: p.sx * (opt.sx || 1), sy: p.sy * (opt.sy || 1), rot: p.rot, lid: p.m.blink > 0 ? 1 : undefined }));
      else if (b === 'glass') glass(o.x, o.y, r, opt.col || '#d9efe9', f);
      else if (b === 'crochet') crochet(o.x, o.y, r, col, Object.assign({}, f, { sx: p.sx, sy: p.sy }));
      else if (b === 'felt') { shadow(o.x, o.y + r, r, r * 0.25, 0.3); felt(o.x, o.y, r * 2, r * 2, col, Object.assign({ shape: 'circle' }, f)); }
      else paper(o.x, o.y, r * 2, r * 2, col, Object.assign({ shape: 'circle' }, f));
    },
    // obstacles / platforms / walls in the current style. Pass the game object as `obj` so soft blocks can wobble and ice can crack.
    block(x, y, w, h, col, obj, opt = {}) {
      col = col || cur.p2; const b = opt.as || cur.block;
      const holder = () => { const o = obj || { x, y }; o.x = x; o.y = y; o.w = w; o.h = h; o.col = o.col || col; return o; };
      if (b === 'knit') knit(x, y, w, h, col, opt); else if (b === 'felt') felt(x, y, w, h, col, opt); else if (b === 'clay') clay(x, y, 0, col, Object.assign({ w, h, shape: 'rect' }, opt));
      else if (b === 'pane') pane(x, y, w, h, col, opt);
      else if (b === 'ice') ice(holder(), Object.assign({ static: !obj, tint: col }, opt));
      else if (b === 'jelly' || b === 'slime' || b === 'chrome') soft(b, holder(), Object.assign({ col, shape: 'box', static: !obj }, opt), b === 'jelly' ? RJELLY : b === 'slime' ? RSLIME : RCHROME);
      else paper(x, y, w, h, col, opt);
    },
    // a strip behind the template HUD (score/level are white text): keeps it readable on light backdrops
    hud(h) {
      const multi = typeof players !== 'undefined' && players.length > 1 && W < 600;   // template puts 2P scores lower on phones
      h = h || Math.max(multi ? 100 : 64, U * 13); const b = cur.block, col = cur.ink;
      if (b === 'knit') knit(W / 2, h / 2 - h * 0.2, W + 60, h * 1.2, col, { stitch: Math.max(6, U * 1.5) });
      else if (b === 'clay') clay(W / 2, h / 2 - h * 0.2, 0, col, { w: W + 60, h: h * 1.2, shape: 'rect', fps: 4 });
      else if (b === 'felt') felt(W / 2, h / 2 - h * 0.15, W + 60, h * 1.2, col);
      else paper(W / 2, h / 2 - h * 0.2, W + 60, h * 1.2, col);
    },
  };
  api.style('jelly', { theme: false, warm: false });
  return api;

})();
