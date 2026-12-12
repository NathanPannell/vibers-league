// CAT3D: the scruffy ginger alley cat for Rats à la Carte, same clay language as rats.js (plain script, needs the world3d pack).
//   const g = CAT3D.build(W3, { scale })  -> THREE.Group (not added: W3.add(g)). Feet at y = 0, faces +x at rotation.y = 0.
//                                           ~3.5 units long at the default scale (2.3 nose to tail base, tail curls up behind).
//   CAT3D.pose(g, s) every frame, s = { t, speed: 0..1, crouch: 0..1, pounce: bool, stunned: 0..1, hiss: bool }
//      prowl walk (diagonal pairs, low shoulders), tail lash, swivelling ears, blinks; crouch = butt wiggle, ears flat,
//      pupils blown wide and locked; pounce = long stretch, paws reaching; stunned = wobble, spiral eyes, orbiting stars,
//      tongue out; hiss = arched back, puffed fur and tail, slit pupils, tongue. Also draws its blob shadow.
//   W3.jump(g) / W3.land(g, k) feed its stretch / squash. One draw call, ~4k triangles.
window.CAT3D = (() => {
  const hx = h => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const sst = (e0, e1, x) => { const k = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
  const CREAM = '#fbe6c6', PINK = '#f08a98', STAR = '#ffd23f';
  // three alley cats: same build, different coats + one silhouette detail each
  const V = [
    { name: 'Marmalade', fur: '#e8822e', stripe: '#a8481a', chest: '#fbe6c6', paw: '#fbe6c6', muzzle: '#fbe6c6', belly: 1, bib: 0, sock: 0.12, eye: '#c6e03c', nose: '#d4566e', ear: '#f08a98', detail: 'notch' },   // ginger tabby, bent ear
    { name: 'Tux',       fur: '#4f5662', stripe: null, chest: '#f7f3ea', paw: '#f7f3ea', muzzle: '#f7f3ea', belly: 1, bib: 0.8, sock: 0.2, eye: '#ffb31f', nose: '#e88a9c', ear: '#e7a0ad', detail: 'tufts', blaze: true }, // grey tuxedo, lynx ear tufts
    { name: 'Soot',      fur: '#26212e', stripe: null, chest: '#3a3342', paw: '#2e2836', muzzle: '#3d3645', belly: 0.6, bib: 0, sock: -1, eye: '#8ff03a', nose: '#5a3a4a', ear: '#8a5a6e', detail: 'fluffy', whisk: '#cfc8d8' },  // black cat, bottle-brush tail
  ];

  const NOISE = `
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
  const VS = `
uniform float uTime, uBoil, uFogN, uFogF, uSeed; uniform vec3 uFocus;
uniform vec4 uA;   // x walk phase, y walk amount, z squash (y scale), w pounce (0..1)
uniform vec4 uB;   // x ear L swivel, y ear R swivel, z ears flat (0..1), w whisker twitch
uniform vec4 uC;   // x head yaw, y head pitch, z tail clock, w stunned (0..1)
uniform vec4 uD;   // x body pitch, y bob, z roll, w crouch (0..1)
uniform vec4 uE;   // x eyelid, y pupil width, z hiss (0..1), w tail lash
attribute float aPart, aT, aG; attribute vec3 aPiv;
varying vec3 vN, vV, vW, vP, vCol, vPiv; varying float vFog, vG, vSeed, vT;
${NOISE}
vec3 rx(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }
vec3 ry(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
vec3 rz(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z); }
const vec3 NECK = vec3(0.24, 0.5, 0.0), HIP = vec3(-0.05, 0.34, 0.0), STARC = vec3(0.37, 0.95, 0.0);
void main(){
  vec3 p = position, n = normal; float part = floor(aPart + 0.5);
  float ph = uA.x, run = uA.y, pounce = uA.w, stun = uC.w, crouch = uD.w, hiss = uE.z;
  vP = position; vT = aT; vG = aG; vCol = color; vSeed = uSeed; vPiv = aPiv;
  // puffed fur when hissing (body, head, tail)
  if (part == 0.0 || part == 1.0 || part == 11.0) p += n * hiss * (part == 11.0 ? 0.035 : 0.018) * (0.6 + n3(position * 30.0));
  // body: arched back when hissing, butt wiggle when crouched
  if (part == 0.0) { p.y += hiss * 0.09 * max(0.0, 1.0 - pow((p.x + 0.05) / 0.42, 2.0)) * smoothstep(0.3, 0.5, p.y);
    float bw = smoothstep(0.05, -0.4, p.x); p.z += sin(uTime * 13.0) * crouch * 0.14 * bw; p.y += crouch * 0.07 * bw; }
  // spine wave: the whole body snakes side to side with the stride (reads from a top-down camera)
  if (part == 0.0 || part == 11.0 || part >= 7.0 && part <= 10.0) p.z += sin(ph - p.x * 4.0) * 0.07 * run * smoothstep(0.3, -0.4, p.x);
  // ears: swivel, then flatten out and back
  if (part == 3.0 || part == 4.0) { float sd = part == 3.0 ? 1.0 : -1.0, sw = part == 3.0 ? uB.x : uB.y;
    vec3 q = p - aPiv; q = ry(q, sw); q = rx(q, sd * uB.z * 0.9); q = rz(q, uB.z * 0.5); p = aPiv + q; n = rz(rx(ry(n, sw), sd * uB.z * 0.9), uB.z * 0.5); }
  if (part == 5.0) { float sd = sign(p.z + 1e-4); vec3 q = p - aPiv; q = ry(q, uB.w * 0.3 * sd); p = aPiv + q; }
  // tongue: hidden inside the mouth unless stunned or hissing
  if (part == 12.0) { float k = max(stun, hiss * 0.7); vec3 q = p - aPiv; q *= k; q.y -= stun * 0.02 * sin(uTime * 9.0) * k; p = aPiv + q; }
  // stars: orbit above the head while stunned
  if (part == 13.0) { vec3 q = p - STARC; q = ry(q, uTime * 4.0) * stun; q.y += sin(uTime * 6.0 + aT * 2.1) * 0.04; p = STARC + q; n = ry(n, uTime * 4.0); }
  // head group: turn + nod; dizzy circles when stunned
  if (part >= 1.0 && part <= 6.0 || part == 12.0 || part == 13.0) { vec3 q = p - NECK;
    float yaw = uC.x + stun * sin(uTime * 5.0) * 0.35, nod = uC.y + stun * cos(uTime * 5.0) * 0.2;
    q = rz(q, nod); q = ry(q, yaw); p = NECK + q; n = ry(rz(n, nod), yaw); }
  // legs: prowl (diagonal pairs), reach + kick when pouncing, tuck when crouched
  if (part >= 7.0 && part <= 10.0) {
    bool front = part < 8.5; float sd = mod(part, 2.0) < 0.5 ? 1.0 : -1.0;   // 7 FL, 8 FR, 9 BL, 10 BR
    float lp = ph + (front == (sd > 0.0) ? 0.0 : 3.1416);
    float a = sin(lp) * 0.85 * run;
    a = mix(a, front ? 1.35 : -1.25, pounce);
    a += crouch * (front ? 0.55 : -0.45);
    if (aT > 0.5) { float cl = max(pounce, max(crouch * 0.6, hiss * 0.8)); vec3 tip = aPiv + vec3(0.12, -0.3, 0.0); p = tip + (p - tip) * cl; }   // claws
    vec3 q = p - aPiv; q = rz(q, a); p = aPiv + q + vec3(0.0, max(0.0, cos(lp)) * 0.1 * run, 0.0); n = rz(n, a);
  }
  // tail: question-mark curl, lazy sway, lashing tip
  if (part == 11.0) { float w = aT, k = w * w;
    float lash = uE.w;
    p.z += sin(uC.z * (1.6 + lash * 5.0) - w * 3.5) * (0.12 + lash * 0.2) * k + stun * sin(uTime * 3.0) * 0.1 * k;
    p.y += sin(uC.z * (2.0 + lash * 6.0) - w * 5.0) * 0.04 * k * (1.0 + lash) - pounce * 0.25 * k - crouch * 0.3 * k;
    p.x -= (pounce * 0.3 + crouch * 0.1) * k;
    float st = max(run * 0.85, pounce); p.y -= st * 0.42 * w * (1.0 - 0.3 * w); p.x -= st * 0.35 * w; p.z += sin(ph * 1.0 - w * 3.0) * 0.08 * run * w; }
  // stop-motion boil
  p += n * (n3(position * 7.0 + uBoil * 1.37 + uSeed) - 0.5) * 0.01;
  // whole body: pitch about the hips, bob, roll; crouch low + long, pounce stretched
  vec3 q = p - HIP; q = rz(q, uD.x); p = HIP + q; n = rz(n, uD.x);
  p.y += uD.y; p = rx(p, uD.z); n = rx(n, uD.z);
  float sx = 1.0 + pounce * 0.38 + crouch * 0.06, sy = uA.z * (1.0 - crouch * 0.28);
  p.x *= sx; p.y *= sy; p.z *= inversesqrt(max(sx * sy, 0.3));
  vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz;
  vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv;
  vN = normalize(normalMatrix * n); vV = -mv.xyz;
  vFog = smoothstep(uFogN, uFogF, length(wp.xz - uFocus.xz)) + smoothstep(-0.6, -3.0, wp.y);
}`;
  const FS = `
uniform float uTime, uBoil; uniform vec3 uFogCol, uFur; uniform sampler2D uMatcap, uGlossCap; uniform vec4 uC, uE;
varying vec3 vN, vV, vW, vP, vCol, vPiv; varying float vFog, vG, vSeed, vT;
const vec3 PLUM = vec3(0.18, 0.094, 0.196), CREAM = vec3(1.0, 0.965, 0.886);
${NOISE}
vec3 bump(vec3 n, float h, float k){ vec3 sp = -vV, sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1); vec2 dh = vec2(dFdx(h), dFdy(h)) * k; vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); return normalize(abs(det) * n - g); }
void main(){
  vec3 n0 = normalize(vN), v = vec3(0.0, 0.0, 1.0);
  vec3 q = vP * 4.0 + vSeed + floor(uBoil) * 0.013;
  float h = n3(q) * 0.35 + n3(q * 3.1 + 2.0) * 0.12 + n3(vP * vec3(10.0, 30.0, 30.0)) * 0.05;   // lumps + scruffy fur grain
  vec3 n = vG > 0.5 ? n0 : bump(n0, h, 0.12);
  vec3 m = texture2D(uMatcap, n.xy * 0.49 + 0.5).rgb;
  vec3 base = vCol * (0.95 + n3(q * 0.6) * 0.1);
  vec3 sh = mix(base, PLUM, 0.5) * 0.9, li = mix(base, CREAM, 0.12);
  vec3 c = mix(sh, li, m.r) + m.g * 0.22 * CREAM * (1.0 - vG) + m.b * 0.4 * mix(base, vec3(0.75, 0.85, 1.0), 0.6);
  float ndv = clamp(dot(n0, v), 0.0, 1.0);
  c += pow(1.0 - ndv, 2.5) * 0.28 * mix(base, CREAM, 0.6) * smoothstep(0.35, 0.8, m.r) * (1.0 - vG);
  c = mix(c, PLUM * 0.5, smoothstep(0.72, 0.97, 1.0 - ndv) * 0.6 * (1.0 - 0.5 * m.r));
  if (vG > 0.5) {
    vec3 g = texture2D(uGlossCap, n0.xy * 0.49 + 0.5).rgb;
    c = mix(base * 0.55, base * 1.15, g.r) + g.g * CREAM * 0.6;
    if (vG > 0.9) {                                                  // cat eye: iris, slit pupil, angry lid, spiral when dizzy
      vec3 d = vP - vPiv; float sd = sign(vPiv.z); vec2 e = vec2(d.z * sd, d.y) / 0.082;
      float r = length(e);
      vec3 iris = mix(base * 0.55, base * 1.1, smoothstep(1.0, 0.35, r));
      float pw = uE.y, pupil = smoothstep(pw + 0.06, pw, abs(e.x) / (1.0 - 0.35 * e.y * e.y)) * step(r, 0.92);
      c = mix(iris, PLUM * 0.35, pupil);
      float stun = uC.w;
      if (stun > 0.01) { float a = atan(e.y, e.x); float sp = step(0.5, fract((a / 6.2832) + r * 2.6 - uTime * 1.5));
        c = mix(c, mix(CREAM, PLUM * 0.4, sp), smoothstep(0.0, 0.3, stun)); }
      float lid = uE.x + e.x * 0.45;                                  // lower toward the nose = scowl
      c = mix(c, uFur * 0.93, step(lid, e.y));
      c = mix(c, PLUM * 0.4, smoothstep(0.08, 0.0, abs(e.y - lid)) * step(r, 1.05));   // lash line
      float hl = smoothstep(0.86, 0.93, dot(n0, normalize(vec3(-0.5, 0.62, 0.62)))) * step(e.y, lid - 0.1);
      c = mix(c, CREAM, hl);
    } else c += smoothstep(0.86, 0.93, dot(n0, normalize(vec3(-0.5, 0.62, 0.62)))) * 0.5;
  }
  gl_FragColor = vec4(mix(c, uFogCol, clamp(vFog, 0.0, 1.0)), 1.0);
}`;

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

  let W3R = null, gloss = null;
  function build(W3, k = 0, o = {}) {
    if (typeof k === 'object') { o = k; k = 0; }
    W3R = W3; const T = W3.THREE, B = Builder(T), v = V[((k | 0) % V.length + V.length) % V.length];
    const fur = hx(v.fur), stripe = v.stripe ? hx(v.stripe) : null, cream = hx(v.chest), pink = hx(PINK), chest = cream, paw = hx(v.paw), muzzle = hx(v.muzzle);
    // tabby coat: stripes across the back and flanks, cream chest/belly/muzzle, "M" on the forehead
    const coat = (x, y, z, nx, ny, nz, where) => {
      let c = fur;
      if (where === 'body') {
        const s = Math.sin(x * 30 + Math.sin(z * 9) * 1.4 + Math.sin(y * 13) * 0.8);
        if (stripe) c = mix(c, stripe, sst(0.35, 0.75, s) * sst(-0.55, 0.0, ny) * 0.9);
        c = mix(c, cream, sst(-0.25, -0.65, ny) * v.belly);
        c = mix(c, cream, sst(0.12 - v.bib * 0.12, 0.3 - v.bib * 0.1, x) * sst(0.1 + v.bib * 0.35, -0.3 + v.bib * 0.2, ny) * (v.belly > 0.5 ? 1 : 0.0));   // chest bib
      }
      if (where === 'head') {
        if (stripe) c = mix(c, stripe, sst(0.4, 0.8, Math.sin(z * 55)) * sst(0.45, 0.8, ny) * sst(0.47, 0.36, x) * 0.95);
        c = mix(c, muzzle, sst(0.47, 0.56, x) * sst(0.2 + v.bib * 0.2, -0.3, ny));
        c = mix(c, cream, sst(0.0, -0.6, ny) * v.belly);
        if (v.blaze) c = mix(c, cream, sst(0.045, 0.025, Math.abs(z) - Math.max(0, x - 0.45) * 0.6) * sst(0.4, 0.5, x) * sst(-0.2, 0.3, ny));
      }
      if (where === 'cheek') c = stripe ? mix(mix(fur, cream, 0.35), stripe, sst(0.5, 0.9, Math.sin(y * 70)) * 0.6) : mix(fur, cream, v.bib * 0.8);
      return c;
    };
    const col = w => (x, y, z, nx, ny, nz) => coat(x, y, z, nx, ny, nz, w);

    // body: chunky barrel, deep chest, slightly saggy belly
    B.add(ell(T, B, 0.4, 0.2, 0.19, 22, 14, (x, y, z, r) => { const k = 1 + 0.12 * x; return [r[0], r[1] * k - 0.03 * (1 - x * x) * (y < 0 ? 1 : 0), r[2] * (1 + 0.08 * (1 - x * x))]; }, M(T, -0.04, 0.38, 0)),
      { part: 0, colFn: col('body') });
    // shoulders + haunches
    for (const sd of [1, -1]) {
      B.add(ell(T, B, 0.12, 0.15, 0.08, 10, 8, null, M(T, 0.2, 0.34, sd * 0.13)), { part: 0, colFn: col('body') });
      B.add(ell(T, B, 0.17, 0.17, 0.09, 10, 8, null, M(T, -0.27, 0.34, sd * 0.13)), { part: 0, colFn: col('body') });
    }
    // head: wide, round, a bit flat on top
    B.add(ell(T, B, 0.21, 0.19, 0.23, 20, 14, (x, y, z, r) => [r[0] + (x > 0 ? 0.02 * x : 0), r[1] * (y > 0 ? 0.92 : 1), r[2]], M(T, 0.38, 0.58, 0)), { part: 1, colFn: col('head') });
    // scruffy cheek ruffs (cones pointing out and back) and a chest tuft
    for (const sd of [1, -1]) for (let k = 0; k < 2; k++) {
      const g = new T.ConeGeometry(0.055, 0.12, 6, 1); g.applyMatrix4(M(T, 0.33 - k * 0.04, 0.5 - k * 0.05, sd * (0.2 - k * 0.01), sd * (1.75 + k * 0.25), 0, 1.0 + k * 0.3));
      B.add(g, { part: 1, colFn: col('cheek') });
    }
    for (let k = 0; k < 3; k++) B.add(ell(T, B, 0.06, 0.07, 0.07, 8, 6, null, M(T, 0.3 - Math.abs(k - 1) * 0.02, 0.36 - Math.abs(k - 1) * 0.03, (k - 1) * 0.07, 0, 0, -0.4)), { part: 0, col: chest });
    // brow tufts (scruffy, a little uneven)
    
    // muzzle: two whisker pads + chin, nose
    for (const sd of [1, -1]) B.add(ell(T, B, 0.06, 0.05, 0.06, 10, 7, null, M(T, 0.56, 0.52, sd * 0.048)), { part: 6, piv: [0.56, 0.52, 0], col: muzzle });
    B.add(ell(T, B, 0.045, 0.035, 0.05, 8, 6, null, M(T, 0.55, 0.46, 0)), { part: 6, piv: [0.56, 0.52, 0], col: mix(muzzle, pink, 0.15) });
    B.add(ell(T, B, 0.03, 0.025, 0.04, 8, 6, (x, y, z, r) => [r[0], r[1] * (y > 0 ? 1 : 0.5) , r[2] * (1 - 0.4 * Math.max(0, -y))], M(T, 0.615, 0.57, 0)), { part: 6, piv: [0.56, 0.52, 0], gloss: 0.6, col: hx(v.nose) });
    // tongue (shows when stunned / hissing)
    B.add(ell(T, B, 0.05, 0.015, 0.035, 8, 5, null, M(T, 0.63, 0.44, 0, 0, 0, -0.5)), { part: 12, piv: [0.55, 0.46, 0], col: hx('#ff6f8a'), gloss: 0.5 });
    // eyes: big, front-facing, green-yellow with slit pupils (drawn in the shader)
    for (const sd of [1, -1]) { const c = [0.53, 0.64, sd * 0.098];
      B.add(ell(T, B, 0.045, 0.08, 0.08, 12, 10, null, M(T, c[0], c[1], c[2], 0, sd * 0.25, 0.15)), { part: 2, piv: c, gloss: 1, col: hx(v.eye) }); }
    // ears: big triangles, fur outside, pink inside; the right one is notched/bent (alley cat)
    for (const sd of [1, -1]) {
      const piv = [0.33, 0.7, sd * 0.12], part = sd > 0 ? 3 : 4, bent = sd < 0 && v.detail === 'notch';
      const mk = (r, h, dx, c, tuft) => { if (tuft) { const tg = new T.ConeGeometry(0.04, 0.2, 5, 1); tg.translate(0, h * 0.62 + 0.1, 0); tg.scale(0.55, 1, 1);
          tg.applyMatrix4(M(T, 0.33 + dx, 0.72, sd * 0.13, sd * 0.4, 0, 0.15)); B.add(tg, { part, piv, col: mix(fur, [0.1, 0.08, 0.12], 0.45) }); }
        const g = new T.ConeGeometry(r, h, 4, 1); g.translate(0, h * 0.3, 0); g.scale(0.45, 1, 1); g.rotateY(Math.PI / 4 * 0);
        g.applyMatrix4(M(T, 0.33 + dx, 0.72, sd * 0.13, sd * (bent ? 0.75 : 0.4), 0, bent ? 0.35 : 0.15)); B.add(g, { part, piv, col: c }); };
      mk(0.125, 0.25, 0, fur, v.detail === 'tufts'); mk(0.085, 0.19, 0.025, hx(v.ear));
    }
    // whiskers
    for (const sd of [1, -1]) for (let k = 0; k < 3; k++) {
      const len = 0.3, g = new T.CylinderGeometry(0.004, 0.008, len, 3, 1); g.translate(0, len / 2, 0);
      const base = [0.58, 0.51, sd * 0.07];
      g.applyMatrix4(M(T, base[0], base[1], base[2], sd * (1.35 + k * 0.18), 0, -1.35 + (k - 1) * 0.15));
      B.add(g, { part: 5, piv: base, col: hx(v.whisk || CREAM) });
    }
    // legs: thick, with white socks
    const legs = [[7, 0.22, 0.12], [8, 0.22, -0.12], [9, -0.27, 0.13], [10, -0.27, -0.13]];
    for (const [part, lx, lz] of legs) {
      const front = part < 9, piv = [lx, 0.33, lz];
      const lg = new T.CapsuleGeometry(front ? 0.07 : 0.08, 0.15, 2, 7); lg.applyMatrix4(M(T, lx + (front ? 0.01 : -0.02), 0.16, lz));
      B.add(lg, { part, piv, colFn: (x, y) => mix(fur, paw, sst(v.sock, v.sock - 0.06, y)) });
      B.add(ell(T, B, 0.095, 0.05, 0.08, 9, 6, null, M(T, lx + 0.03, 0.04, lz)), { part, piv, col: paw });
      if (front) for (let c = 0; c < 3; c++) { const cg = new T.ConeGeometry(0.014, 0.06, 4, 1); cg.applyMatrix4(M(T, lx + 0.12, 0.035, lz + (c - 1) * 0.028, 0, 0, -1.35)); B.add(cg, { part, piv, col: hx('#fffaf0'), gloss: 0.6, tFn: () => 1 }); }
    }
    // tail: thick, question-mark curl, ringed, scruffy tip
    const tb = [-0.42, 0.42, 0];
    const tg = tube(T, w => [tb[0] - 0.42 * Math.sin(w * 1.5), tb[1] + 0.55 * w - 0.05 * Math.sin(w * 3.1), 0.06 * Math.sin(w * 2.5)],
      v.detail === 'fluffy' ? (w => 0.085 + 0.045 * Math.sin(w * 3.14) + 0.012 * Math.sin(w * 40)) : (w => 0.065 * (1 - w * 0.25) + 0.015 * Math.sin(w * 3.14)), v.detail === 'fluffy' ? 30 : 22, 8);
    const ts = tg.userData.ts;
    B.add(tg, { part: 11, piv: tb, tFn: k => ts[k], colFn: (x, y, z, nx, ny, nz, k) => stripe ? mix(fur, stripe, Math.sin(ts[k] * 34) > 0.3 ? 0.85 : 0) : v.tip ? mix(fur, hx(v.tip), sst(0.85, 0.95, ts[k])) : fur });
    // stars (dizzy)
    for (let k = 0; k < 3; k++) { const a = k * 2.094, g = new T.OctahedronGeometry(0.09, 0); g.scale(1, 1, 0.45); g.rotateY(a);
      g.translate(0.37 + Math.cos(a) * 0.28, 0.95, Math.sin(a) * 0.28); const t0 = k; B.add(g, { part: 13, col: hx(STAR), gloss: 0.6, tFn: () => t0 }); }

    const geo = B.done();
    const mat = W3.mat.clay('#ffffff');
    if (!gloss) gloss = W3.mat.matte('#ffffff', { gloss: true }).uniforms.uMatcap.value;
    const V4 = (...a) => ({ value: new T.Vector4(...a) });
    Object.assign(mat.uniforms, { uGlossCap: { value: gloss }, uFur: { value: new T.Vector3(...fur) }, uA: V4(0, 0, 1, 0), uB: V4(0, 0, 0, 0), uC: V4(0, 0, 0, 0), uD: V4(0, 0, 0, 0), uE: V4(0.35, 0.12, 0, 0) });
    mat.vertexShader = VS; mat.fragmentShader = FS; mat.vertexColors = true; mat.needsUpdate = true;
    const mesh = new T.Mesh(geo, mat), turn = new T.Group(), root = new T.Group();
    mesh.scale.setScalar(o.scale || 2.3); turn.add(mesh); root.add(turn);
    root.userData = { cat: true, variant: v.name, col: v.fur, mesh, turn, mat, s: 0, sv: 0, scale: o.scale || 2.3,
      R: { ph: 0, run: 0, sq: 1, sqv: 0, yaw: null, roll: 0, ear: [0, 0], earT: 1, earTg: [0, 0], blinkT: 2, blink: 1, look: 0, nod: 0, lookT: 0, tail: 0,
        crouch: 0, pounce: 0, stun: 0, hiss: 0, lash: 0, last: performance.now(), wasP: false, seed: Math.random() * 9 } };
    root.mesh = mesh; return root;
  }

  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function pose(g, s = {}) {
    const u = g.userData, R = u.R; if (!R) return;
    const tn = performance.now(), dt = Math.min(0.05, Math.max(0, (tn - R.last) / 1000)); R.last = tn; const t = tn / 1000;
    const ease = (k) => 1 - Math.exp(-dt * k);
    const spd = Math.max(0, Math.min(1, s.speed || 0)), pounce = !!s.pounce, stunT = Math.max(0, Math.min(1, s.stunned || 0)), crouchT = Math.max(0, Math.min(1, s.crouch || 0)) * (stunT > 0.1 ? 0 : 1);
    if (u.sv > 0.01) R.sqv += 3; if (u.s < -0.01) R.sqv -= 5 * Math.min(1, -u.s * 3); u.sv = 0; u.s = 0;
    // smooth turning + lean
    const target = g.rotation.y; if (R.yaw === null) R.yaw = target;
    const d = wrap(target - R.yaw); R.yaw += d * ease(9); u.turn.rotation.y = wrap(R.yaw - target);
    R.roll += (-d * 0.35 * spd - R.roll) * ease(8);
    R.run += (spd * (pounce ? 0 : 1) - R.run) * ease(8);
    R.ph += dt * (3.5 + 6 * spd) * (spd > 0.03 ? 1 : 0.3 * R.run);
    R.crouch += (crouchT - R.crouch) * ease(10);
    R.pounce += ((pounce ? 1 : 0) - R.pounce) * ease(pounce ? 22 : 8); R.pt = pounce ? (R.pt || 0) + dt : 0;
    R.stun += (stunT - R.stun) * ease(10);
    R.hiss += ((s.hiss ? 1 : 0) - R.hiss) * ease(14);
    if (R.wasP && !pounce) R.sqv -= 5; R.wasP = pounce;
    R.sqv += (-(R.sq - 1) * 220 - 12 * R.sqv) * dt; R.sq = Math.max(0.65, Math.min(1.35, R.sq + R.sqv * dt));
    // ears: swivel toward sounds every so often; flat when crouched / hissing / pouncing
    R.earT -= dt; if (R.earT < 0) { R.earTg = [(Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2]; if (Math.random() < 0.4) R.earTg[Math.random() < 0.5 ? 0 : 1] = 0; R.earT = 0.6 + Math.random() * 2; }
    for (let k = 0; k < 2; k++) R.ear[k] += (R.earTg[k] * (1 - R.crouch) - R.ear[k]) * ease(14);
    const flat = Math.max(R.crouch, R.hiss, R.pounce * 0.8, R.stun * 0.5);
    // blinks (slow, smug), eyelids: half-lidded prowl, wide when crouched or hissing
    R.blinkT -= dt; if (R.blinkT < 0) { R.blink = 0; R.blinkT = 2.5 + Math.random() * 4; } R.blink = Math.min(1, R.blink + dt * 6);
    const lidOpen = 0.62 + 0.25 * Math.max(R.crouch, R.hiss, R.pounce, R.stun);
    const lid = -1.1 + (lidOpen + 1.1) * (R.crouch > 0.5 || R.hiss > 0.5 || R.stun > 0.3 ? 1 : R.blink);
    const pupil = 0.12 + 0.42 * R.crouch * (1 - 0.5 * R.hiss) + 0.2 * R.pounce - 0.03 * R.hiss;
    // head: scans around while prowling; locked dead ahead and low when crouched
    R.lookT -= dt; if (R.lookT < 0) { R.lookTg = (Math.random() - 0.5) * 0.9; R.nodTg = (Math.random() - 0.5) * 0.2; R.lookT = 0.8 + Math.random() * 2; }
    const lk = (R.lookTg || 0) * (1 - R.crouch) * (1 - R.pounce) * (1 - R.stun), nd = (R.nodTg || 0) * (1 - R.crouch) - R.crouch * 0.18 - R.run * 0.08 + R.hiss * 0.12;
    R.look += (lk - R.look) * ease(7); R.nod += (nd - R.nod) * ease(7);
    // tail lash: idle swish, fast lashing when hunting / hissing
    R.lash += (Math.max(R.crouch, R.hiss, R.run * 0.3) - R.lash) * ease(5); R.tail += dt;
    // body: prowl bob + shoulder roll, crouch nose-down, pounce nose-up then level, stunned wobble
    const bob = Math.abs(Math.sin(R.ph)) * 0.025 * R.run + Math.sin(t * 2 + R.seed) * 0.005;
    const pitch = -R.crouch * 0.12 + R.pounce * 0.35 * Math.cos(Math.min(1, (R.pt || 0) / 0.32) * Math.PI);
    const roll = R.roll + Math.sin(R.ph) * 0.04 * R.run + R.stun * Math.sin(t * 7) * 0.16;
    const m = u.mat.uniforms;
    m.uA.value.set(R.ph, R.run, R.sq, R.pounce);
    m.uB.value.set(R.ear[0], R.ear[1], flat, Math.sin(t * 30) * (R.hiss + 0.15 * (1 - R.run)) * (Math.sin(t * 1.3) > 0.4 ? 1 : 0.2));
    m.uC.value.set(R.look, R.nod, R.tail, R.stun);
    m.uD.value.set(pitch, bob, roll, R.crouch);
    m.uE.value.set(lid, pupil, R.hiss, R.lash);
    if (api.shadow !== false && g.visible && W3R && g.position.y > -0.05) { const h = Math.max(0, g.position.y), sc = u.scale / 2.3;
      const yw = g.rotation.y + u.turn.rotation.y, dx = Math.cos(yw) * 0.2 * u.scale * 0.5, dz = -Math.sin(yw) * 0.2 * u.scale * 0.5;
      for (const k of [1, -1]) W3R.shadow(g.position.x + dx * k, g.position.z + dz * k, 0.7 * sc / (1 + h * 0.3), 0.26 / (1 + h * 0.5)); }
  }
  var api = { build, pose, shadow: true, count: V.length, names: V.map(v => v.name), cols: V.map(v => v.fur) };
  return api;
})();
