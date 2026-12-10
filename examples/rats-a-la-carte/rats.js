// RATS: hand-made clay rats for Rats à la Carte (plain script, no modules). Needs the world3d pack (W3) loaded.
//   const g = RATS.build(W3, i)   -> THREE.Group for variant i (cycles past RATS.count). Not added to the scene: W3.add(g).
//                                    Feet at y = 0, nose to tail base ~1 unit (tail ~0.9 extra). Faces +x when rotation.y = 0,
//                                    so for a heading dir = atan2(vz, vx) set g.rotation.y = -dir.
//   RATS.pose(g, s)               -> every frame. s = { t, speed: 0..1, air, vy, dead, dir }. Drives run cycle, bounce, tail,
//                                    ears, whiskers, blinks, squash/stretch, smooth turning + lean, death flop, and a blob shadow.
//   RATS.names[i], RATS.cols[i]   -> variant name and its main fur colour (hex) for tags / splats.
// One draw call per rat (all parts merged, vertex colours, parts animated in the vertex shader), ~2.4k triangles.
// W3.jump(g) / W3.land(g, k) also work on a rat (they feed its stretch / squash).
window.RATS = (() => {
  const hx = h => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const sst = (e0, e1, x) => { const k = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
  const PINK = '#f49aa6', PINK_D = '#e07c8c', EYE = '#1d1020';

  // ---------- variants: real fancy-rat coats, each with one extra detail ----------
  const V = [
    { name: 'Snow',      fur: '#f6f1e8', belly: '#ffffff', eye: '#b0153a', detail: 'bigEars' },              // white, ruby eyes, big pink ears
    { name: 'Slate',     fur: '#6f7680', belly: '#c4c2c4', detail: 'rings' },                                 // grey with a ringed tail
    { name: 'Cocoa',     fur: '#5c3524', belly: '#ecd3b5', detail: 'scarf', scarf: '#e5384f' },              // chocolate + red neckerchief
    { name: 'Berkshire', fur: '#262130', belly: '#f6f1e8', detail: 'blaze', whisk: '#f6f1e8' },              // black, white belly + face blaze
    { name: 'Ginger',    fur: '#ec7a26', belly: '#fde6c4', detail: 'dumbo' },                                 // orange, low round dumbo ears
    { name: 'Siamese',   fur: '#f1e3c6', belly: '#faf1de', points: '#4a2d22', detail: 'points' },             // cream with dark points
    { name: 'Patch',     fur: '#f6f1e8', belly: '#ffffff', patch: '#262130', detail: 'patch' },               // white, black eye patch + back spot
    { name: 'Hooded',    fur: '#f6f1e8', belly: '#ffffff', hood: '#5a6f96', detail: 'hood' },                 // white with a blue hood + back stripe
    { name: 'Blue',      fur: '#8fa6c8', belly: '#e2e8f2', detail: 'scarf', scarf: '#ffb31f' },              // silver-blue + mustard neckerchief
    { name: 'Lilac',     fur: '#a986a6', belly: '#efe2ee', detail: 'tuft' },                                  // dove-lilac with a little head tuft
  ];

  // ---------- shaders (same painted-matcap language as world3d's clay, parts animated on the GPU) ----------
  const NOISE = `
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
  const VS = `
uniform float uTime, uBoil, uFogN, uFogF, uSeed; uniform vec3 uFocus;
uniform vec4 uA;   // x run phase, y run amount, z squash (y scale), w air (0..1)
uniform vec4 uB;   // x ear L flick, y ear R flick, z eye open (0..1), w nose/whisker twitch
uniform vec4 uC;   // x head yaw, y head pitch, z tail clock, w dead (0..1)
uniform vec4 uD;   // x body pitch, y bob, z lean (roll), w ears back (0..1)
attribute float aPart, aT, aG; attribute vec3 aPiv;
varying vec3 vN, vV, vW, vP, vCol; varying float vFog, vG, vSeed, vT;
${NOISE}
vec3 rx(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }
vec3 ry(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
vec3 rz(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z); }
const vec3 NECK = vec3(0.16, 0.36, 0.0), HIP = vec3(-0.05, 0.26, 0.0);
void main(){
  vec3 p = position, n = normal; float part = floor(aPart + 0.5);
  float ph = uA.x, run = uA.y, air = uA.w, dead = uC.w;
  vP = position; vT = aT; vG = aG; vCol = color; vSeed = uSeed;
  // eyes: blink (squash toward the eye centre)
  if (part == 2.0) { p = aPiv + (p - aPiv) * vec3(1.0, max(0.12, uB.z), 1.0); }
  // ears: fold back when running, flick outward at idle
  if (part == 3.0 || part == 4.0) { float sd = part == 3.0 ? 1.0 : -1.0, fl = part == 3.0 ? uB.x : uB.y;
    vec3 q = p - aPiv; q = rz(q, uD.w * 0.75); q = rx(q, fl * sd * 0.6); p = aPiv + q;
    n = rx(rz(n, uD.w * 0.75), fl * sd * 0.6); }
  // whiskers + nose: sniff twitch
  if (part == 5.0) { float sd = sign(p.z + 1e-4); vec3 q = p - aPiv; q = ry(q, uB.w * 0.35 * sd); q = rz(q, uB.w * 0.2); p = aPiv + q; }
  if (part == 6.0) { p += (p - aPiv) * uB.w * 0.25; }
  // head group: turn + nod around the neck
  if (part >= 1.0 && part <= 6.0) { vec3 q = p - NECK; q = rz(q, uC.y); q = ry(q, uC.x); p = NECK + q; n = ry(rz(n, uC.y), uC.x); }
  // legs: gallop (fronts together, backs opposite, slight L/R offset), reach in the air, splay when dead
  if (part >= 7.0 && part <= 10.0) {
    bool front = part < 8.5; float sd = mod(part, 2.0) < 0.5 ? 1.0 : -1.0;   // 7 FL, 8 FR, 9 BL, 10 BR
    float lp = ph + (front ? 0.0 : 3.1416) + sd * 0.45;
    float a = sin(lp) * 0.95 * run;
    a = mix(a, front ? 0.75 : -0.9, air);
    a += dead * (front ? 0.5 : -0.4) + dead * sin(uTime * 22.0 + part) * 0.12 * step(0.5, dead);
    vec3 q = p - aPiv; q = rz(q, a); q = rx(q, -sd * dead * 0.35);
    p = aPiv + q + vec3(0.0, max(0.0, cos(lp)) * 0.05 * run, 0.0);
    n = rx(rz(n, a), -sd * dead * 0.35);
  }
  // tail: travelling S-wave, streams + lifts when running, curls a little at idle
  if (part == 11.0) { float w = aT, k = w * w;
    float sw = sin(uC.z * (2.2 + run * 5.0) - w * 4.5) * (0.28 - run * 0.12) * k;
    p.z += sw + sin(uC.z * 0.7) * 0.12 * k * (1.0 - run);
    p.y += (run * 0.16 + air * 0.2) * w * (1.0 - w * 0.5) + sin(uC.z * (2.2 + run * 5.0) - w * 4.0) * 0.04 * k;
    p.x += run * 0.12 * k; }
  // stop-motion boil: tiny re-sculpt at the clay clock (10 fps)
  p += n * (n3(position * 9.0 + uBoil * 1.37 + uSeed) - 0.5) * 0.012;
  // whole body: spine pitch + bob (gallop), turn lean, squash about the feet
  vec3 q = p - HIP; q = rz(q, uD.x); p = HIP + q; n = rz(n, uD.x);
  p.y += uD.y;
  p = rx(p, uD.z); n = rx(n, uD.z);
  float sy = uA.z; p.y *= sy; p.xz *= inversesqrt(max(sy, 0.3));
  // dead: roll onto the back, feet up
  if (dead > 0.001) { vec3 c = vec3(0.0, 0.33, 0.0); vec3 r = rx(p - c, dead * 3.1416); p = c + r; p.y += (0.0 - 0.0) ; n = rx(n, dead * 3.1416); p.y -= dead * 0.03; }
  vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz;
  vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv;
  vN = normalize(normalMatrix * n); vV = -mv.xyz;
  vFog = smoothstep(uFogN, uFogF, length(wp.xz - uFocus.xz)) + smoothstep(-0.6, -3.0, wp.y);
}`;
  const FS = `
uniform float uTime, uBoil; uniform vec3 uFogCol; uniform sampler2D uMatcap, uGlossCap;
varying vec3 vN, vV, vW, vP, vCol; varying float vFog, vG, vSeed, vT;
const vec3 PLUM = vec3(0.18, 0.094, 0.196), CREAM = vec3(1.0, 0.965, 0.886);
${NOISE}
vec3 bump(vec3 n, float h, float k){ vec3 sp = -vV, sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1); vec2 dh = vec2(dFdx(h), dFdy(h)) * k; vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); return normalize(abs(det) * n - g); }
void main(){
  vec3 n0 = normalize(vN), v = vec3(0.0, 0.0, 1.0);
  vec3 q = vP * 4.0 + vSeed + floor(uBoil) * 0.013;
  float h = n3(q) * 0.35 + n3(q * 3.1 + 2.0) * 0.12;                      // soft clay lumps
  vec3 n = vG > 0.5 ? n0 : bump(n0, h, 0.1);
  vec3 m = texture2D(uMatcap, n.xy * 0.49 + 0.5).rgb;
  vec3 base = vCol * (0.95 + n3(q * 0.6) * 0.1);
  vec3 sh = mix(base, PLUM, 0.5) * 0.9, li = mix(base, CREAM, 0.12);
  vec3 c = mix(sh, li, m.r) + m.g * 0.22 * CREAM * (1.0 - vG) + m.b * 0.4 * mix(base, vec3(0.75, 0.85, 1.0), 0.6);
  float ndv = clamp(dot(n0, v), 0.0, 1.0);
  c += pow(1.0 - ndv, 2.5) * 0.28 * mix(base, CREAM, 0.6) * smoothstep(0.35, 0.8, m.r) * (1.0 - vG);   // fuzzy lit fur edge
  c = mix(c, PLUM * 0.5, smoothstep(0.72, 0.97, 1.0 - ndv) * 0.6 * (1.0 - 0.5 * m.r));              // soft ink at the silhouette
  if (vG > 0.5) {                                                                                       // glossy beads (eyes, nose)
    vec3 g = texture2D(uGlossCap, n0.xy * 0.49 + 0.5).rgb;
    c = mix(base * 0.55, base * 1.15, g.r) + g.g * CREAM * 0.6;
    float hl = smoothstep(0.86, 0.93, dot(n0, normalize(vec3(-0.5, 0.62, 0.62))));
    c = mix(c, CREAM, hl * (vG > 0.9 ? 1.0 : 0.7));
  }
  gl_FragColor = vec4(mix(c, uFogCol, clamp(vFog, 0.0, 1.0)), 1.0);
}`;

  // ---------- geometry builder: merge parts with colour / part id / pivot / gloss attributes ----------
  function Builder(T) {
    const P = [], N = [], C = [], A = [], TT = [], G = [], PV = [], I = []; let base = 0;
    const smooth = geo => {                                 // vertex normals averaged across UV seams
      geo.computeVertexNormals(); const p = geo.attributes.position, nm = geo.attributes.normal, map = new Map();
      for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; let e = map.get(k); if (!e) map.set(k, e = [0, 0, 0, []]);
        e[0] += nm.getX(i); e[1] += nm.getY(i); e[2] += nm.getZ(i); e[3].push(i); }
      for (const e of map.values()) { const l = Math.hypot(e[0], e[1], e[2]) || 1; for (const i of e[3]) nm.setXYZ(i, e[0] / l, e[1] / l, e[2] / l); }
      return geo;
    };
    return {
      smooth,
      add(geo, o) {                                         // o: { col | colFn(x,y,z,nx,ny,nz,i), part, piv, gloss, tFn(i) }
        const p = geo.attributes.position, nm = geo.attributes.normal;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = nm.getX(i), ny = nm.getY(i), nz = nm.getZ(i);
          P.push(x, y, z); N.push(nx, ny, nz);
          const c = o.colFn ? o.colFn(x, y, z, nx, ny, nz, i) : o.col; C.push(c[0], c[1], c[2]);
          A.push(o.part || 0); TT.push(o.tFn ? o.tFn(i) : 0); G.push(o.gloss || 0); const pv = o.piv || [0, 0, 0]; PV.push(pv[0], pv[1], pv[2]);
        }
        if (geo.index) for (let i = 0; i < geo.index.count; i++) I.push(geo.index.getX(i) + base); else for (let i = 0; i < p.count; i++) I.push(i + base);
        base += p.count;
      },
      done() {
        const g = new T.BufferGeometry(), f = (a, n) => new T.Float32BufferAttribute(a, n);
        g.setAttribute('position', f(P, 3)); g.setAttribute('normal', f(N, 3)); g.setAttribute('color', f(C, 3));
        g.setAttribute('aPart', f(A, 1)); g.setAttribute('aT', f(TT, 1)); g.setAttribute('aG', f(G, 1)); g.setAttribute('aPiv', f(PV, 3));
        g.setIndex(I); g.computeBoundingSphere(); g.boundingSphere.radius += 0.6; return g;
      },
    };
  }

  // ellipsoid with an optional per-vertex deformation (unit sphere coords in, local offset out), then placed
  function ell(T, B, rx, ry, rz, ws, hs, deform, mtx) {
    const g = new T.SphereGeometry(1, ws, hs), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); let r = [x * rx, y * ry, z * rz]; if (deform) r = deform(x, y, z, r); p.setXYZ(i, r[0], r[1], r[2]); }
    B.smooth(g); if (mtx) g.applyMatrix4(mtx); return g;
  }
  const M = (T, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'XYZ')), new T.Vector3(s, s, s));

  // tapered tube along a path, aT = 0 at the base .. 1 at the tip
  function tube(T, path, rad, segs = 18, sides = 7) {
    const pos = [], nor = [], idx = [], ts = [];
    const up = new T.Vector3(0, 1, 0);
    for (let s = 0; s <= segs; s++) {
      const w = s / segs, a = path(w), b = path(Math.min(1, w + 0.01)), a0 = path(Math.max(0, w - 0.01));
      const tg = new T.Vector3(b[0] - a0[0], b[1] - a0[1], b[2] - a0[2]).normalize();
      const nx = new T.Vector3().crossVectors(tg, up).normalize(), ny = new T.Vector3().crossVectors(nx, tg).normalize(), r = rad(w);
      for (let k = 0; k <= sides; k++) { const an = k / sides * Math.PI * 2, cx = Math.cos(an), cy = Math.sin(an);
        const nn = new T.Vector3().addScaledVector(nx, cx).addScaledVector(ny, cy);
        pos.push(a[0] + nn.x * r, a[1] + nn.y * r, a[2] + nn.z * r); nor.push(nn.x, nn.y, nn.z); ts.push(w); }
    }
    for (let s = 0; s < segs; s++) for (let k = 0; k < sides; k++) { const a = s * (sides + 1) + k, b = a + sides + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    g.userData.ts = ts; return g;
  }

  // ---------- one rat ----------
  const shared = {}; let W3R = null;
  function build(W3, i = 0, o = {}) {
    W3R = W3;
    const T = W3.THREE, v = V[((i % V.length) + V.length) % V.length], B = Builder(T);
    const fur = hx(v.fur), belly = hx(v.belly), pink = hx(PINK), pinkD = hx(PINK_D), eye = hx(v.eye || EYE);
    const dark = v.points ? hx(v.points) : null, patch = v.patch ? hx(v.patch) : null, hood = v.hood ? hx(v.hood) : null;
    const pinkPts = dark ? mix(pink, dark, 0.55) : pink;

    // fur colour by position + normal: belly underneath, then the coat pattern
    const coat = (x, y, z, nx, ny, nz, head) => {
      let c = mix(fur, belly, sst(head ? 0.05 : -0.15, head ? -0.5 : -0.6, ny));
      if (head) c = mix(c, belly, sst(0.36, 0.5, x) * sst(0.1, -0.4, ny) * 0.7);           // pale muzzle underside
      if (v.detail === 'blaze' && head) c = mix(c, belly, sst(0.05, 0.03, Math.abs(z)) * sst(0.18, 0.3, x) * sst(-0.1, 0.25, ny));
      if (v.detail === 'blaze' && !head) c = mix(c, belly, sst(-0.05, -0.35, ny));
      if (dark) { if (head) c = mix(c, dark, sst(0.28, 0.5, x) * 0.9); else c = mix(c, mix(c, dark, 0.45), sst(-0.2, -0.42, x)); }
      if (patch) { const d = head ? Math.hypot(x - 0.36, y - 0.5, z - 0.13) : Math.hypot((x + 0.14) * 0.8, y - 0.5, (z + 0.05) * 1.1);
        c = mix(c, patch, sst(head ? 0.1 : 0.17, head ? 0.07 : 0.13, d + Math.sin(x * 40 + z * 30) * 0.012)); }
      if (hood) { if (head) c = mix(c, hood, 1);
        else c = mix(c, hood, Math.max(sst(0.02, 0.1, x) * sst(-0.4, -0.1, ny), sst(0.07, 0.04, Math.abs(z)) * sst(0.1, 0.4, ny))); }
      return c;
    };

    // body: pear-shaped, fat bottom, centred a bit back
    B.add(ell(T, B, 0.4, 0.24, 0.22, 18, 12, (x, y, z, r) => { const k = 1 + 0.2 * -x; return [r[0], r[1] * k + 0.02 * (1 - x * x), r[2] * k]; }, M(T, -0.06, 0.28, 0)),
      { part: 0, colFn: (x, y, z, nx, ny, nz) => coat(x, y, z, nx, ny, nz, false) });
    // haunches: round thigh bumps that make the silhouette read as "rat" from above
    for (const sd of [1, -1]) B.add(ell(T, B, 0.15, 0.12, 0.08, 10, 7, null, M(T, -0.21, 0.19, sd * 0.165)),
      { part: 0, colFn: (x, y, z, nx, ny, nz) => coat(x, y, z, nx, ny, nz, false) });
    // head: teardrop with a pointy, slightly dropped snout
    const head = ell(T, B, 0.23, 0.2, 0.2, 18, 12, (x, y, z, r) => {
      if (x > 0) { const k = 1 - 0.62 * Math.pow(x, 1.4); return [r[0] * (1 + 0.65 * x), r[1] * k - 0.045 * x * x, r[2] * k]; } return r; }, M(T, 0.26, 0.42, 0));
    B.add(head, { part: 1, colFn: (x, y, z, nx, ny, nz) => coat(x, y, z, nx, ny, nz, true) });
    // cheeks
    for (const sd of [1, -1]) B.add(ell(T, B, 0.08, 0.07, 0.06, 8, 6, null, M(T, 0.34, 0.36, sd * 0.1)), { part: 1, colFn: (x, y, z, nx, ny, nz) => coat(x, y, z, nx, ny, nz, true) });
    // nose: pink bead at the snout tip
    const tip = [0.64, 0.38, 0];
    B.add(ell(T, B, 0.045, 0.038, 0.048, 8, 6, null, M(T, tip[0], tip[1], 0)), { part: 6, piv: tip, gloss: 0.6, col: dark ? mix(pinkD, dark, 0.5) : pinkD });
    // eyes: big glossy beads, set forward on the head so they show from above and from the front
    const eR = 0.058;
    for (const sd of [1, -1]) { const c = [0.4, 0.485, sd * 0.125];
      B.add(ell(T, B, eR, eR, eR, 10, 8, null, M(T, c[0], c[1], c[2])), { part: 2, piv: c, gloss: 1, col: eye }); }
    // ears: round cups, fur outside, pink inside
    const dumbo = v.detail === 'dumbo', big = v.detail === 'bigEars';
    for (const sd of [1, -1]) {
      const er = dumbo ? 0.17 : big ? 0.17 : 0.145, ex = dumbo ? 0.2 : 0.2, ey = dumbo ? 0.55 : 0.62, ez = sd * (dumbo ? 0.2 : 0.15);
      const piv = [ex, ey - er * 0.6, ez - sd * 0.03], part = sd > 0 ? 3 : 4;
      const tilt = dumbo ? sd * 1.05 : sd * 0.5, back = dumbo ? 0.35 : 0.75;
      const outer = ell(T, B, 0.03, er, er * 0.95, 11, 7, (x, y, z, r) => [r[0] - 0.025 * (1 - y * y - z * z), r[1], r[2]], M(T, ex, ey, ez, tilt, 0, back));
      const earCol = hood ? hood : dark ? dark : fur;
      B.add(outer, { part, piv, col: earCol });
      const inner = ell(T, B, 0.012, er * 0.72, er * 0.68, 9, 5, null, M(T, ex + 0.022, ey - er * 0.08, ez, tilt, 0, back));
      B.add(inner, { part, piv, col: dark ? mix(pink, dark, 0.35) : pink });
    }
    // whiskers: three thin strands a side, fanned
    const wc = hx(v.whisk || (fur[0] + fur[1] + fur[2] > 1.8 ? '#7a6470' : '#f3e9dc'));
    for (const sd of [1, -1]) for (let k = 0; k < 3; k++) {
      const len = 0.26, g = new T.CylinderGeometry(0.0045, 0.009, len, 3, 1); g.translate(0, len / 2, 0);
      const base = [0.58, 0.38, sd * 0.04];
      g.applyMatrix4(M(T, base[0], base[1], base[2], sd * (1.25 + k * 0.22), 0, -1.1 + (k - 1) * 0.18));
      B.add(g, { part: 5, piv: base, col: wc });
    }
    // legs: short fur leg + pink hand (front) / long pink foot (back)
    const legs = [[7, 0.17, 0.12, 1], [8, 0.17, -0.12, -1], [9, -0.2, 0.17, 1], [10, -0.2, -0.17, -1]];
    for (const [part, lx, lz, sd] of legs) {
      const front = part < 9, piv = [lx, front ? 0.24 : 0.22, lz];
      const lg = new T.CapsuleGeometry(front ? 0.05 : 0.055, front ? 0.09 : 0.1, 2, 6); lg.applyMatrix4(M(T, lx + (front ? 0.03 : -0.01), front ? 0.1 : 0.12, lz));
      B.add(lg, { part, piv, col: mix(dark ? mix(fur, dark, 0.5) : fur, belly, 0.12) });
      const ft = ell(T, B, front ? 0.055 : 0.1, 0.028, front ? 0.045 : 0.05, 8, 5, null, M(T, lx + (front ? 0.05 : 0.02), 0.025, lz));
      B.add(ft, { part, piv, col: v.detail === 'blaze' ? hx('#fbe2e2') : pinkPts });
    }
    // tail: long, tapered, pink, lazy S on the ground
    const tbase = [-0.38, 0.2, 0];
    const tg = tube(T, w => [tbase[0] - 0.92 * w, 0.03 + (tbase[1] - 0.03) * Math.pow(1 - w, 2.2) + 0.05 * w * w, 0.14 * Math.sin(w * 3.4) * w],
      w => 0.06 * (1 - w * 0.8), 20, 7);
    const ts = tg.userData.ts, tailC = dark ? null : v.detail === 'rings' ? null : pink;
    B.add(tg, { part: 11, piv: tbase, tFn: k => ts[k], colFn: (x, y, z, nx, ny, nz, k) => {
      const w = ts[k]; if (dark) return mix(pink, mix(pink, dark, 0.7), sst(0.1, 0.6, w));
      if (v.detail === 'rings') return mix(pink, hx('#b87d88'), Math.sin(w * 40) > 0.1 ? 0.8 : 0);
      return mix(pink, pinkD, w * 0.5); } });
    // details
    if (v.detail === 'scarf') {
      const sc = hx(v.scarf);
      const ring = new T.TorusGeometry(0.17, 0.04, 6, 18); ring.applyMatrix4(M(T, 0.12, 0.36, 0, 0, Math.PI / 2, 0.45));
      B.add(ring, { part: 0, colFn: (x, y, z) => mix(sc, [1, 0.97, 0.9], (Math.sin(Math.atan2(z, y - 0.36) * 9) > 0.55) ? 0.6 : 0) });
      const flap = new T.ConeGeometry(0.1, 0.16, 4, 1); flap.applyMatrix4(M(T, 0.2, 0.21, 0, 0, Math.PI / 4, Math.PI - 0.5));
      flap.scale(1, 1, 1); B.add(flap, { part: 0, col: sc });
    }
    if (v.detail === 'tuft') {
      for (let k = 0; k < 3; k++) { const c = new T.ConeGeometry(0.035, 0.13, 6, 1); c.applyMatrix4(M(T, 0.24 + k * 0.03, 0.6, (k - 1) * 0.035, (k - 1) * 0.5, 0, 0.35 - k * 0.15));
        B.add(c, { part: 1, col: mix(fur, hx('#3b2618'), 0.35) }); }
    }

    const geo = B.done();
    // material: start from W3 clay (shares the world clock, fog and matcap uniforms) and swap in the rat shaders
    const mat = W3.mat.clay('#ffffff');
    if (!shared.gloss) shared.gloss = W3.mat.matte('#ffffff', { gloss: true }).uniforms.uMatcap.value;
    Object.assign(mat.uniforms, { uGlossCap: { value: shared.gloss }, uA: { value: new T.Vector4(0, 0, 1, 0) }, uB: { value: new T.Vector4(0, 0, 1, 0) },
      uC: { value: new T.Vector4(0, 0, 0, 0) }, uD: { value: new T.Vector4(0, 0, 0, 0) } });
    mat.vertexShader = VS; mat.fragmentShader = FS; mat.vertexColors = true; mat.extensions = mat.extensions || {}; mat.needsUpdate = true;
    const mesh = new T.Mesh(geo, mat), turn = new T.Group(), root = new T.Group();
    turn.add(mesh); root.add(turn);
    const s = o.scale || 1; mesh.scale.setScalar(s);
    root.userData = { rat: true, variant: i % V.length, name: v.name, col: v.fur, mesh, turn, mat, s: 0, sv: 0,
      R: { ph: Math.random() * 6, run: 0, sq: 1, sqv: 0, air: 0, wasAir: false, lastVy: 0, yaw: null, lean: 0, ear: [0, 0], earV: [0, 0], earT: 1 + Math.random() * 2,
        blinkT: 1 + Math.random() * 3, blink: 1, sniffT: Math.random() * 2, sniff: 0, look: 0, lookT: 0, nod: 0, dead: 0, deadV: 0, tail: Math.random() * 10, last: performance.now(), seed: Math.random() * 100 } };
    root.mesh = mesh;
    return root;
  }

  // ---------- per-frame animation ----------
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function pose(g, s = {}) {
    const u = g.userData, R = u.R; if (!R) return;
    const tn = performance.now(), dt = Math.min(0.05, Math.max(0, (tn - R.last) / 1000)); R.last = tn;
    const spd = Math.max(0, Math.min(1, s.speed || 0)), air = !!s.air, dead = !!s.dead, vy = s.vy || 0, t = tn / 1000;
    // W3.jump / W3.land compatibility: they poke userData.sv / .s
    if (u.sv > 0.01) { R.sqv += 4; } if (u.s < -0.01) { R.sqv -= 6 * Math.min(1, -u.s * 3); } u.sv = 0; u.s = 0;
    // smooth turning: the root yaw is set by the game; the inner group eases the visible heading toward it
    const target = g.rotation.y;
    if (R.yaw === null) R.yaw = target;
    const d = wrap(target - R.yaw), turnK = 1 - Math.exp(-dt * 16); R.yaw += d * turnK;
    u.turn.rotation.y = wrap(R.yaw - target);
    R.lean += ((-d * 0.5 * spd) - R.lean) * (1 - Math.exp(-dt * 10));
    // run cycle
    R.run += (spd - R.run) * (1 - Math.exp(-dt * 10));
    if (!dead) R.ph += dt * (7 + 13 * spd) * (air ? 0.2 : 1) * (spd > 0.03 ? 1 : 0.5 * R.run);
    R.air += ((air ? 1 : 0) - R.air) * (1 - Math.exp(-dt * 14));
    // squash / stretch spring (underdamped, so it overshoots like clay with a wire inside)
    if (R.wasAir && !air && !dead) R.sqv -= 3 + Math.min(5, Math.abs(R.lastVy) * 0.6);
    R.wasAir = air; if (air) R.lastVy = vy;
    const sqT = air ? 1 + Math.max(-0.08, Math.min(0.16, vy * 0.025)) : 1;
    R.sqv += (-(R.sq - sqT) * 260 - 13 * R.sqv) * dt; R.sq += R.sqv * dt; R.sq = Math.max(0.6, Math.min(1.4, R.sq));
    // ears: random flicks at idle, folded back when running
    R.earT -= dt; if (R.earT < 0 && !dead) { const k = Math.random() < 0.5 ? 0 : 1; R.earV[k] += (Math.random() < 0.5 ? 1 : -1) * 9; if (Math.random() < 0.3) R.earV[1 - k] += 7; R.earT = 0.8 + Math.random() * 2.6 + spd * 2; }
    for (let k = 0; k < 2; k++) { R.earV[k] += (-R.ear[k] * 300 - 10 * R.earV[k]) * dt; R.ear[k] += R.earV[k] * dt; }
    // blinks
    R.blinkT -= dt; if (R.blinkT < 0) { R.blink = 0; R.blinkT = 1.8 + Math.random() * 3.5; if (Math.random() < 0.2) R.blinkT = 0.25; }
    R.blink = Math.min(1, R.blink + dt * 9);
    // sniffing: quick nose/whisker bursts, mostly at idle
    R.sniffT -= dt; if (R.sniffT < 0) R.sniffT = 1 + Math.random() * 2.5;
    const sniffing = R.sniffT < 0.55 ? 1 : 0; R.sniff = sniffing * Math.sin(t * 38) * (1 - R.run * 0.7) + (1 - sniffing) * Math.sin(t * 3) * 0.15;
    // idle head: looks around, small nods; when running, head forward and low
    R.lookT -= dt; if (R.lookT < 0) { R.lookTarget = (Math.random() - 0.5) * 1.1; R.nodTarget = (Math.random() - 0.3) * 0.3; R.lookT = 0.7 + Math.random() * 2; }
    const lk = (R.lookTarget || 0) * (1 - R.run), nd = (R.nodTarget || 0) * (1 - R.run) - R.run * 0.12 - R.air * 0.1;
    R.look += (lk - R.look) * (1 - Math.exp(-dt * 9)); R.nod += (nd - R.nod) * (1 - Math.exp(-dt * 9));
    // death flop with a little bounce
    R.deadV += (((dead ? 1 : 0) - R.dead) * 160 - 9 * R.deadV) * dt; R.dead = Math.max(0, Math.min(1.15, R.dead + R.deadV * dt));
    if (!dead && R.dead < 0.02) { R.dead = 0; R.deadV = 0; }
    R.tail += dt;
    // gallop body: pitch rocks, bob on each bound; idle breathing
    const gal = Math.sin(R.ph), bob = Math.abs(Math.sin(R.ph)) * 0.07 * R.run * (1 - R.air) + Math.sin(t * 2.6 + R.seed) * 0.006 * (1 - R.run);
    const pitch = -gal * 0.16 * R.run * (1 - R.air) + R.air * Math.max(-0.35, Math.min(0.35, vy * 0.05));
    const m = u.mat.uniforms;
    m.uA.value.set(R.ph, R.run * (1 - R.air), R.sq, R.air);
    m.uB.value.set(R.ear[0], R.ear[1], dead ? 0.15 : R.blink, R.sniff);
    m.uC.value.set(R.look, R.nod, R.tail, Math.min(1, R.dead));
    m.uD.value.set(pitch, bob, R.lean, Math.max(R.run * 0.9, R.air * 0.6));
    // blob shadow (pooled, one draw call for all): shrinks and fades in the air
    if (api.shadow !== false && g.visible && W3R && g.position.y > -0.05) { const h = Math.max(0, g.position.y); W3R.shadow(g.position.x, g.position.z, 0.36 / (1 + h * 0.4), 0.38 / (1 + h * 0.7)); }
  }

  var api = { count: V.length, names: V.map(v => v.name), cols: V.map(v => v.fur), build, pose, shadow: true };
  return api;
})();
