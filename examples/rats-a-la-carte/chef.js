// CHEF3D: the villain of Rats à la Carte. An original clay chef ("Chef Gaston Pâté") who stands behind the counter (plain script, needs W3).
//   const chef = CHEF3D.build(W3, { x: 0, z: -8, cw: 6, cd: 5 })  -> THREE.Group, already added to W3.scene. x/z = where he stands,
//                                                                     cw/cd = counter half sizes (only used for contact shadows).
//   CHEF3D.update(chef, s) every frame, s = { t, dt, action, phase, strike, target: { x, z, alongX, dir, r }, look: { x, z } }
//     action: 'idle'|'knife'|'pin'|'soup'|'pan'|'trap'|'burner'|'win'|'lose' · phase 0..1 = wind-up during the warning
//     strike: true at/after the hit (rising edge = hit). target in WORLD coords (counter top is y = 0).
//     target.alongX: the tool's long axis runs along x (knife blade, rolling pin axis). target.dir: pin push direction (+1/-1, default +1).
//   Tools are hidden again ~0.35-0.9 s after the hit (CHEF3D.HOLD) so the game's own hazard takes over.
// ONE draw call: every part (body, face, arms, hands, all five tools) is merged into one mesh; 28 rigid "bones" are uniform
// matrices applied in the vertex shader (no SkinnedMesh). Same painted-matcap clay language as world3d / rats.js.
window.CHEF3D = (() => {
  const hx = h => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, eOut = k => { k = clamp(k, 0, 1); return 1 - (1 - k) * (1 - k) * (1 - k); };
  const COL = {
    jacket: hx('#f7f1e6'), jacketSh: hx('#e9dfcf'), button: hx('#2e1832'), kerchief: hx('#e5384f'), skin: hx('#f6bc98'), cheek: hx('#ee7c78'),
    nose: hx('#f19a82'), hair: hx('#3b2618'), eye: hx('#fffaf0'), pupil: hx('#1d1020'), mouth: hx('#5a1f2e'), tongue: hx('#e8697a'),
    steel: hx('#d6dde4'), wood: hx('#8a4f2c'), iron: hx('#3a3440'), pot: hx('#b8c4cf'), soup: hx('#e8742e'), trapWood: hx('#e2b277'),
    spark: hx('#ffb31f'), apron: hx('#efe7d8'),
  };
  // bones
  const B = { torso: 0, head: 1, eyeA: 2, eyeB: 3, pupA: 4, pupB: 5, browA: 6, browB: 7, musA: 8, musB: 9, mouth: 10, toque: 11,
    uaA: 12, faA: 13, hA: 14, fiA: 15, uaB: 16, faB: 17, hB: 18, fiB: 19, knife: 20, pin: 21, pot: 22, stream: 23, pan: 24, trap: 25, spark: 26, cheese: 27, n: 28 };
  const HIP = [0, -1.4, 0], NECK = [0, 2.0, 0.05], SHO = 1.08, SHY = 1.45, LU = 1.45, LF = 1.45;
  const EYE = [0.3, 2.98, 0.78], BROW = [0.32, 3.32, 0.76], MUS = [0, 2.5, 0.98], TOQ = [0, 3.5, 0];
  const HOLD = { knife: 0.42, pan: 0.42, pin: 0.14, soup: 0.95, trap: 0.55, burner: 0.4, toss: 0.6 };

  const VS = `
uniform float uTime, uBoil, uFogN, uFogF, uSeed; uniform vec3 uFocus; uniform mat4 uBone[${B.n}];
attribute float aPart, aG;
varying vec3 vN, vV, vW, vP, vCol; varying float vFog, vG, vSeed;
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  mat4 M = uBone[int(aPart + 0.5)];
  vec3 n = normalize(mat3(M) * normal);
  vec3 p = (M * vec4(position, 1.0)).xyz;
  p += n * (n3(position * 7.0 + floor(uBoil) * 1.37 + uSeed) - 0.5) * 0.02 * (1.0 - aG);   // stop-motion boil
  vP = position; vCol = color; vG = aG; vSeed = uSeed + aPart * 0.37;
  vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz;
  vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv;
  vN = normalize(normalMatrix * n); vV = -mv.xyz;
  vFog = smoothstep(uFogN, uFogF, length(wp.xz - uFocus.xz)) + smoothstep(-0.6, -3.4, wp.y) * 0.85;
}`;
  const FS = `
uniform float uTime, uBoil; uniform vec3 uFogCol; uniform sampler2D uMatcap, uGlossCap;
varying vec3 vN, vV, vW, vP, vCol; varying float vFog, vG, vSeed;
const vec3 PLUM = vec3(0.18, 0.094, 0.196), CREAM = vec3(1.0, 0.965, 0.886);
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 bump(vec3 n, float h, float k){ vec3 sp = -vV, sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1); vec2 dh = vec2(dFdx(h), dFdy(h)) * k; vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); return normalize(abs(det) * n - g); }
void main(){
  vec3 n0 = normalize(vN), v = vec3(0.0, 0.0, 1.0);
  vec3 q = vP * 2.6 + vSeed + floor(uBoil) * 0.013;
  float h = n3(q) * 0.35 + n3(q * 3.1 + 2.0) * 0.12;
  for (int i = 0; i < 2; i++) { vec3 c = vec3(h31(vec3(vSeed, float(i), 1.0)), h31(vec3(float(i), vSeed, 2.0)), h31(vec3(2.0, float(i), vSeed))) - 0.5;
    float r = distance(vP * 1.4, c * 3.0 + vec3(0.0, 1.5, 0.0)); h += sin(r * 60.0) * 0.02 * smoothstep(0.35, 0.05, r); }   // thumbprints
  vec3 n = vG > 0.5 ? n0 : bump(n0, h, 0.12);
  vec3 m = texture2D(uMatcap, n.xy * 0.49 + 0.5).rgb;
  vec3 base = vCol * (0.95 + n3(q * 0.5) * 0.1);
  vec3 sh = mix(base, PLUM, 0.5) * 0.9, li = mix(base, CREAM, 0.1);
  vec3 c = mix(sh, li, m.r) + m.g * 0.2 * CREAM * (1.0 - vG) + m.b * 0.4 * mix(base, vec3(0.75, 0.85, 1.0), 0.6);
  float ndv = clamp(dot(n0, v), 0.0, 1.0);
  c = mix(c, PLUM * 0.45, smoothstep(0.74, 0.98, 1.0 - ndv) * 0.7 * (1.0 - 0.4 * m.r));             // soft ink at the silhouette
  if (vG > 0.5) {                                                                                       // glossy: steel, eyes, pupils
    vec3 g = texture2D(uGlossCap, n0.xy * 0.49 + 0.5).rgb;
    c = mix(base * 0.5, base * 1.12, g.r) + g.g * CREAM * 0.7;
    c = mix(c, CREAM, smoothstep(0.86, 0.93, dot(n0, normalize(vec3(-0.5, 0.62, 0.62)))) * 0.8);
  }
  c *= 1.0 - step(0.985, h31(floor(vP * 30.0) + vSeed)) * 0.18 * (1.0 - vG);
  gl_FragColor = vec4(mix(c, uFogCol, clamp(vFog, 0.0, 1.0)), 1.0);
}`;

  // ---------------- geometry ----------------
  function build(W3, o = {}) {
    const T = W3.THREE, V = (x, y, z) => new T.Vector3(x, y, z);
    const P = [], N = [], C = [], A = [], G = [], I = []; let base = 0;
    const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
      new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(sx, sy, sz));
    const add = (geo, part, col, gloss = 0, mtx) => {
      if (mtx) geo.applyMatrix4(mtx);
      const p = geo.attributes.position, nm = geo.attributes.normal;
      for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(nm.getX(i), nm.getY(i), nm.getZ(i));
        const c = typeof col === 'function' ? col(p.getX(i), p.getY(i), p.getZ(i)) : col; C.push(c[0], c[1], c[2]); A.push(part); G.push(gloss); }
      if (geo.index) for (let i = 0; i < geo.index.count; i++) I.push(geo.index.getX(i) + base); else for (let i = 0; i < p.count; i++) I.push(i + base);
      base += p.count;
    };
    const sph = (r, w = 14, h = 10) => new T.SphereGeometry(r, w, h);
    const ell = (rx, ry, rz, w = 14, h = 10, deform) => { const g = sph(1, w, h), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); let r = [x * rx, y * ry, z * rz]; if (deform) r = deform(x, y, z, r); p.setXYZ(i, ...r); }
      g.computeVertexNormals(); return g; };
    const cap = (r, len, rs = 10) => new T.CapsuleGeometry(r, len, 4, rs);
    const cyl = (rt, rb, h, s = 16, open = false) => new T.CylinderGeometry(rt, rb, h, s, 1, open);
    const box = (w, h, d, r = 0.05) => W3.geo.rbox(w, h, d, r, 2);

    // --- torso (bone 0): pear-shaped double-breasted jacket, collar, neckerchief, buttons, apron ---
    const prof = [[0, -2.9], [1.25, -2.9], [1.42, -1.6], [1.5, -0.4], [1.42, 0.6], [1.22, 1.4], [0.95, 1.85], [0.55, 2.05], [0, 2.1]].map(([r, y]) => new T.Vector2(r, y));
    const tor = new T.LatheGeometry(prof, 22); tor.scale(1, 1, 0.82); tor.computeVertexNormals();
    add(tor, B.torso, (x, y, z) => (z > 0 && Math.abs(x - 0.18) < 0.05 && y > -0.8 && y < 1.8) ? COL.jacketSh : y < -0.55 && z > 0.2 ? COL.apron : COL.jacket);
    add(box(2.6, 0.12, 1.3, 0.06), B.torso, COL.jacketSh, 0, M(0, -0.55, 0.62, -0.08));                              // apron string / waist seam
    for (let r = 0; r < 3; r++) for (const sx of [-1, 1]) {                                                           // two button columns
      const y = 1.25 - r * 0.62, zx = 0.5 + 0.1 * r; add(sph(0.13, 10, 8), B.torso, COL.button, 1, M(0.18 + sx * 0.42, y, Math.sqrt(Math.max(0, 1 - Math.pow((0.18 + sx * 0.42) / 1.45, 2))) * 1.2 * 0.82 + 0.02, 0, 0, 0, 1, 1, 0.6)); }
    add(new T.TorusGeometry(0.62, 0.14, 8, 18), B.torso, COL.jacket, 0, M(0, 1.98, 0.02, Math.PI / 2 - 0.15, 0, 0, 1, 1, 0.85));   // collar
    add(sph(0.24, 12, 9), B.torso, COL.kerchief, 0, M(0, 1.86, 0.66, 0, 0, 0, 1.15, 0.85, 0.8));                      // neckerchief knot
    for (const sx of [-1, 1]) add(new T.ConeGeometry(0.2, 0.62, 8), B.torso, COL.kerchief, 0, M(sx * 0.16, 1.5, 0.7, 0.25, 0, Math.PI + sx * 0.35, 1, 1, 0.45));
    add(new T.TorusGeometry(0.56, 0.1, 6, 16), B.torso, COL.kerchief, 0, M(0, 1.93, 0.05, Math.PI / 2 - 0.15, 0, 0, 1, 1, 0.85));   // kerchief band

    // --- head (bone 1) ---
    add(ell(0.88, 0.95, 0.84, 18, 14), B.head, COL.skin, 0, M(0, 2.82, 0.06));
    add(ell(0.31, 0.3, 0.34, 16, 12, (x, y, z, r) => [r[0] * (1 + 0.12 * Math.max(0, -y)), r[1], r[2]]), B.head, COL.nose, 0, M(0, 2.68, 0.98, -0.15));                                           // big bulb nose
    for (const sx of [-1, 1]) {
      add(ell(0.28, 0.2, 0.12, 12, 8), B.head, COL.cheek, 0, M(sx * 0.5, 2.55, 0.74, 0, sx * 0.55, 0));               // rosy cheeks
      add(ell(0.14, 0.22, 0.12, 10, 8), B.head, COL.skin, 0, M(sx * 0.88, 2.8, 0.02));                                // ears
      add(ell(0.16, 0.4, 0.2, 10, 8), B.head, COL.hair, 0, M(sx * 0.8, 3.08, -0.05, 0, 0, sx * 0.15));                  // sideburns
      add(ell(0.23, 0.27, 0.12, 16, 12), sx > 0 ? B.eyeA : B.eyeB, COL.eye, 1, M(sx * EYE[0], EYE[1], EYE[2]));
      add(ell(0.26, 0.1, 0.13, 14, 8, (x, y, z, r) => [r[0], Math.max(r[1], -0.01), r[2]]), sx > 0 ? B.eyeA : B.eyeB, COL.skin, 0, M(sx * EYE[0], EYE[1] + 0.2, EYE[2] - 0.01, 0.25, 0, 0));   // heavy upper lid         // eye whites
      add(ell(0.115, 0.13, 0.06, 12, 8), sx > 0 ? B.pupA : B.pupB, COL.pupil, 1, M(sx * EYE[0], EYE[1] - 0.02, EYE[2] + 0.1));
      add(sph(0.035, 6, 5), sx > 0 ? B.pupA : B.pupB, COL.eye, 1, M(sx * EYE[0] - 0.04, EYE[1] + 0.03, EYE[2] + 0.16));   // catchlight
      // brows: chunky tapered sausage, pivot at its centre
      const bg = ell(0.27, 0.085, 0.1, 12, 8, (x, y, z, r) => [r[0], r[1] * (1.15 - 0.5 * x * sx) + 0.03 * (1 - x * x), r[2]]);
      add(bg, sx > 0 ? B.browA : B.browB, COL.hair, 0, M(sx * BROW[0], BROW[1], BROW[2], -0.2, sx * 0.3, 0));
      // moustache: a chain of clay lumps from under the nose out to an upturned curl
      const pts = [[0.08, 2.5, 1.02, 0.17], [0.3, 2.47, 0.98, 0.18], [0.52, 2.46, 0.88, 0.16], [0.72, 2.5, 0.74, 0.135], [0.88, 2.6, 0.62, 0.11], [0.96, 2.74, 0.55, 0.09], [0.94, 2.86, 0.52, 0.075], [0.86, 2.92, 0.52, 0.06]];
      for (const [x, y, z, r] of pts) add(sph(r, 10, 8), sx > 0 ? B.musA : B.musB, COL.hair, 0, M(sx * x, y, z, 0, 0, 0, 1, 0.82, 1));
    }
    add(ell(0.26, 0.16, 0.1, 12, 8), B.mouth, COL.mouth, 0, M(MUS[0], 2.3, 0.86));                                     // mouth (opens by scale)
    add(ell(0.14, 0.07, 0.06, 10, 6), B.mouth, COL.tongue, 0, M(0, 2.24, 0.92));
    // toque (bone 11): band + pleated tube + puffy mushroom top
    const pleat = (g, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), s = 1 + k * Math.abs(Math.sin(a * 5));
      p.setX(i, x * s); p.setZ(i, z * s); } g.computeVertexNormals(); return g; };
    add(cyl(0.86, 0.84, 0.42, 24), B.toque, COL.jacket, 0, M(0, 3.62, 0.0));
    add(pleat(new T.CylinderGeometry(1.0, 0.84, 1.1, 30, 3, true), 0.1), B.toque, COL.jacket, 0, M(0, 4.35, 0));
    add(pleat(ell(1.22, 0.82, 1.12, 30, 12, (x, y, z, r) => [r[0], r[1] + (y > 0 ? 0 : 0.1) - 0.08 * Math.cos(Math.atan2(z, x) * 7) * (1 - y * y), r[2]]), 0.09), B.toque, COL.jacket, 0, M(0.06, 5.0, -0.03, 0, 0, 0.08));

    // --- arms: sleeve (upper) + rolled cuff & bare forearm; built along +y from 0 to 1 and stretched per frame ---
    for (const sd of [1, -1]) {
      const ua = sd > 0 ? B.uaA : B.uaB, fa = sd > 0 ? B.faA : B.faB, hd = sd > 0 ? B.hA : B.hB, fi = sd > 0 ? B.fiA : B.fiB;
      add(cap(0.36, 0.55, 12), ua, COL.jacket, 0, M(0, 0.5, 0, 0, 0, 0, 1, 1.05, 1));
      add(cap(0.22, 0.75, 10), fa, COL.skin, 0, M(0, 0.55, 0));
      add(new T.TorusGeometry(0.27, 0.12, 8, 14), fa, COL.jacket, 0, M(0, 0.14, 0, Math.PI / 2));                    // rolled cuff
      // hand (fist mitten), origin = grip centre, +y = toward the knuckles, +z = back of the hand
      add(ell(0.42, 0.4, 0.32, 16, 12), hd, COL.skin, 0, M(0, 0, 0));
      for (let f = 0; f < 3; f++) add(cap(0.135, 0.16, 8), hd, COL.skin, 0, M((f - 1) * 0.23 * sd - 0.05 * sd, 0.3, -0.1, 1.2, 0, 0));   // curled fingers
      add(cap(0.135, 0.24, 8), hd, COL.skin, 0, M(-sd * 0.4, 0.12, -0.08, 0.4, 0, sd * 0.7));                         // thumb
      add(cap(0.125, 0.38, 8), fi, COL.skin, 0, M(0, 0.26, 0));                                                     // index finger (own bone)
    }

    // --- tools (each its own bone, hidden by zero scale) ---
    // knife: origin = grip; blade along +x, spine up (+y), edge at y = -0.72
    add(cap(0.15, 0.85, 8), B.knife, COL.wood, 0, M(0, 0, 0, 0, 0, Math.PI / 2));
    for (const x of [-0.3, 0.2]) add(sph(0.06, 6, 5), B.knife, COL.steel, 1, M(x, 0, 0.15));
    const bl = new T.Shape(); bl.moveTo(0.55, 0.16); bl.lineTo(3.9, 0.12); bl.quadraticCurveTo(3.7, -0.5, 3.0, -0.62); bl.lineTo(0.7, -0.74); bl.quadraticCurveTo(0.5, -0.5, 0.55, 0.16);
    const blade = new T.ExtrudeGeometry(bl, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 1, curveSegments: 6 }); blade.translate(0, 0, -0.035);
    add(blade, B.knife, COL.steel, 1);
    add(box(0.14, 0.4, 0.22, 0.05), B.knife, COL.steel, 1, M(0.5, -0.02, 0));
    // rolling pin: axis x, centre origin
    add(cyl(0.36, 0.36, 3.1, 18), B.pin, hx('#f3dcae'), 0, M(0, 0, 0, 0, 0, Math.PI / 2));
    for (const sx of [-1, 1]) { add(cyl(0.12, 0.12, 0.5, 8), B.pin, COL.kerchief, 0, M(sx * 1.8, 0, 0, 0, 0, Math.PI / 2)); add(sph(0.19, 10, 8), B.pin, COL.kerchief, 0, M(sx * 2.12, 0, 0)); }
    // soup pot: centre origin, opening +y, handles on ±x
    const potP = [[0, -0.55], [0.78, -0.55], [0.88, -0.4], [0.9, 0.45], [0.98, 0.52], [0.86, 0.55], [0.8, 0.45], [0.8, -0.4], [0, -0.42]].map(([r, y]) => new T.Vector2(r, y));
    const potG = new T.LatheGeometry(potP, 22); potG.computeVertexNormals(); add(potG, B.pot, COL.pot, 1);
    add(cyl(0.8, 0.8, 0.04, 20), B.pot, COL.soup, 0, M(0, 0.32, 0));
    for (const sx of [-1, 1]) add(new T.TorusGeometry(0.2, 0.07, 6, 10), B.pot, COL.iron, 1, M(sx * 0.98, 0.2, 0, 0, 0, Math.PI / 2));
    add(cyl(0.2, 0.26, 1, 10, true), B.stream, COL.soup, 0, M(0, -0.5, 0));                                         // pour stream (unit length, down)
    for (let k = 0; k < 3; k++) add(sph(0.16 - k * 0.03, 8, 6), B.stream, COL.soup, 0, M((k - 1) * 0.18, -1 + 0.04 * k, 0.1 * k));
    // frying pan: grip origin, handle along +x, pan centre at x = 2.35, cooking surface up
    add(cap(0.12, 1.3, 8), B.pan, COL.wood, 0, M(0.45, 0.08, 0, 0, 0, Math.PI / 2 - 0.08));
    const panP = [[0, 0], [1.05, 0], [1.2, 0.1], [1.32, 0.34], [1.24, 0.36], [1.1, 0.14], [0, 0.12]].map(([r, y]) => new T.Vector2(r, y));
    const panG = new T.LatheGeometry(panP, 26); panG.computeVertexNormals(); add(panG, B.pan, COL.iron, 1, M(2.35, 0, 0));
    // mousetrap: centre bottom origin, long side along x
    add(box(1.2, 0.14, 0.62, 0.04), B.trap, COL.trapWood, 0, M(0, 0.07, 0));
    add(new T.TorusGeometry(0.26, 0.035, 5, 12, Math.PI), B.trap, COL.steel, 1, M(0.15, 0.15, 0, -Math.PI / 2 + 0.3, 0, 0, 1.6, 1, 1));
    add(cyl(0.07, 0.07, 0.5, 8), B.trap, COL.steel, 1, M(0.0, 0.17, 0, Math.PI / 2));
    add(box(0.24, 0.06, 0.18, 0.02), B.trap, hx('#ffd166'), 0, M(-0.35, 0.17, 0));                                  // cheese bait
    // snap spark: 6 little clay sparks around the origin
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; add(new T.ConeGeometry(0.07, 0.36, 5), B.spark, COL.spark, 0, M(Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0, 0, 0, a - Math.PI / 2)); }

    const ch = new T.Shape(); ch.moveTo(-0.5, -0.3); ch.lineTo(0.55, -0.3); ch.lineTo(-0.5, 0.35); ch.lineTo(-0.5, -0.3);
    const chg = new T.ExtrudeGeometry(ch, { depth: 0.45, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 2 }); chg.translate(0, 0, -0.22);
    add(chg, B.cheese, hx('#ffc94a')); for (const [x, y] of [[-0.2, -0.05], [0.05, -0.15], [-0.35, 0.15]]) add(sph(0.08, 8, 6), B.cheese, hx('#e8a52a'), 0, M(x, y, 0.27, 0, 0, 0, 1, 1, 0.4));
    const geo = new T.BufferGeometry(), f = (a, n) => new T.Float32BufferAttribute(a, n);
    geo.setAttribute('position', f(P, 3)); geo.setAttribute('normal', f(N, 3)); geo.setAttribute('color', f(C, 3));
    geo.setAttribute('aPart', f(A, 1)); geo.setAttribute('aG', f(G, 1)); geo.setIndex(I);
    geo.boundingSphere = new T.Sphere(V(0, 2, 4), 14);

    const mat = W3.mat.clay('#ffffff');               // shares the world clock, fog and matcap uniforms
    const gloss = W3.mat.matte('#ffffff', { gloss: true }).uniforms.uMatcap.value;
    const bones = Array.from({ length: B.n }, () => new T.Matrix4());
    Object.assign(mat.uniforms, { uGlossCap: { value: gloss }, uBone: { value: bones } });
    mat.vertexShader = VS; mat.fragmentShader = FS; mat.vertexColors = true; mat.needsUpdate = true;
    const mesh = new T.Mesh(geo, mat); mesh.frustumCulled = false;
    const root = new T.Group(); root.add(mesh); root.position.set(o.x ?? 0, 0, o.z ?? -8); root.scale.setScalar(o.scale ?? 1.2); W3.scene.add(root);
    root.mesh = mesh;
    root.userData = { chef: true, W3, T, bones, o: { cw: o.cw ?? 6, cd: o.cd ?? 5, shadows: o.shadows !== false }, tris: I.length / 3, st: init(T) };
    pose(root, { t: 0, dt: 0, action: 'idle' });
    return root;
  }

  // ---------------- animation state ----------------
  function spr(v) { return { v, w: 0 }; }
  function step(s, target, k, z, dt) {                 // damped spring, 2 substeps
    const h = dt / 2; for (let i = 0; i < 2; i++) { s.w += (k * (target - s.v) - 2 * z * Math.sqrt(k) * s.w) * h; s.v += s.w * h; } return s.v;
  }
  function vspr(x, y, z) { return [spr(x), spr(y), spr(z)]; }
  function vstep(s, t, k, z, dt) { return [step(s[0], t[0], k, z, dt), step(s[1], t[1], k, z, dt), step(s[2], t[2], k, z, dt)]; }
  function init(T) {
    return { act: 'idle', st: -1, pph: 0, prevStrike: false, side: 1,
      hA: vspr(1.7, 0.3, 3.3), hB: vspr(-1.7, 0.3, 3.3), lean: spr(0), twist: spr(0), slide: spr(0), hy: spr(0), hp: spr(0.2), hr: spr(0), bob: spr(0),
      sqz: spr(1), brow: spr(0), browL: spr(0), mouth: spr(0), fiA: spr(0), fiB: spr(0), tk: spr(0), tilt: spr(0), toqX: spr(0), toqZ: spr(0),
      pupX: spr(0), pupY: spr(0), wide: spr(0), actT: 0, toss0: null, pot: vspr(0, 1.9, 2.0), potSg: 1, potT: null, musT: 0, mus: spr(0), blinkT: 2, blink: 1, spark: spr(0), lastHead: [0, 0], tool: -1, toolVis: 0,
      m: { a: new T.Matrix4(), b: new T.Matrix4(), q: new T.Quaternion(), e: new T.Euler(), v: new T.Vector3(), s: new T.Vector3(), u: new T.Vector3(), x: new T.Vector3(), y: new T.Vector3(), z: new T.Vector3(), p: new T.Vector3() } };
  }

  // ---------------- per frame ----------------
  function pose(root, s) {
    const U = root.userData, S = U.st, T = U.T, W3 = U.W3, bones = U.bones, m = S.m;
    const Q = (x, y, z) => m.q.setFromEuler(m.e.set(x, y, z, 'YXZ'));
    const dt = clamp(s.dt ?? 0.016, 0, 0.05), t = s.t ?? performance.now() / 1000;
    const act0 = s.action || 'idle', act = act0 === 'smack' ? (s.tool === 'knife' ? 'knife' : 'pan') : act0, ph = clamp(s.phase || 0, 0, 1), strike = !!s.strike;
    // --- strike clock: rising edge = hit; a new wind-up (phase drops) or a new action resets it ---
    if (act0 !== S.act || ph < S.pph - 0.25) { if (act0 !== S.act) S.actT = 0; S.act = act0; S.st = -1; } S.actT += dt;
    const justHit = strike && !S.prevStrike;
    if (strike && !S.prevStrike) S.st = 0; else if (S.st >= 0) S.st += dt;
    S.prevStrike = strike; S.pph = ph;
    const st = S.st, hit = st >= 0, hold = HOLD[act] ?? 0.4, rec = hit && st > hold + 0.12;   // rec = recovering after the follow-through
    const R = root.position, SC = root.scale.x, tg = s.target || { x: 0, z: 0 }, lk = s.look || tg;
    const tx = ((tg.x ?? 0) - R.x) / SC, tz = ((tg.z ?? 0) - R.z) / SC, lx = ((lk.x ?? 0) - R.x) / SC, lz = ((lk.z ?? 0) - R.z) / SC;
    if (!hit && ph < 0.05 && act !== 'idle') S.side = tx >= 0 ? 1 : -1;
    const sd = S.side, attacking = !['idle', 'win', 'lose', 'cheer'].includes(act);
    const near = Math.hypot(tx, tz);

    // ---------- targets ----------
    const edge = 3 - 0.1, breathe = Math.sin(t * 2.1);
    let lean = 0.06 + breathe * 0.015, twist = 0, slide = clamp(lx * 0.12, -1, 1), bob = 0, sqz = 1 + breathe * 0.012;
    let hy = clamp(Math.atan2(lx, lz) * 0.8, -0.6, 0.6), hp = clamp(0.25 - lz * 0.02, 0.0, 0.2), hr = Math.sin(t * 0.7) * 0.04;
    let wide = 0, brow = 0.35 + Math.sin(t * 0.5) * 0.15, browL = 0, mouth = 0, fiA = 0, fiB = 0, tk = 0, tilt = 0, spark = 0;
    // idle: A hand drums the counter edge, B hand alternates between the counter and twirling the moustache
    const tapping = (t % 5) < 2.4, twirl = Math.sin(t * 0.45) > 0.35;
    let hA = [1.75, 0.3 + (tapping ? Math.max(0, Math.sin(t * 13)) * 0.12 : 0), edge + 0.4];
    let hB = twirl ? [-1.05 + Math.cos(t * 5) * 0.1, 2.75 + Math.sin(t * 5) * 0.08, 1.0] : [-1.75, 0.3, edge + 0.4];
    fiA = tapping ? 0.5 + 0.5 * Math.sin(t * 26) : 0.15; fiB = twirl ? 0.6 : 0;
    let kH = 90, zH = 0.7, kB = 90, tool = -1;
    // body sliding along the counter toward the action
    if (attacking) { slide = clamp(tx * 0.3, -2.2, 2.2); twist = clamp(Math.atan2(tx - slide, tz) * 0.45, -0.5, 0.5); hy = clamp(Math.atan2(tx - slide, tz) * 0.6, -0.6, 0.6); hp = clamp(0.2 - tz * 0.02, -0.05, 0.15); brow = 1; }
    const tPos = [tx, 0, tz], wind = eOut(ph / 0.65), tremble = ph > 0.7 && !hit ? Math.sin(t * 70) * 0.05 * (ph - 0.7) / 0.3 : 0;
    const reach = clamp(0.15 + (tz - 3) * 0.055, 0.1, 0.7);
    const hand = sd > 0 ? 'A' : 'B';
    const setH = (v) => { if (hand === 'A') hA = v; else hB = v; };
    const setF = (v) => { if (hand === 'A') fiA = v; else fiB = v; };
    const other = (v) => { if (hand === 'A') hB = v; else hA = v; };
    const strikeK = () => { kH = 1300; zH = 0.42; };

    if (act === 'knife' && !rec) {
      tool = B.knife; const dirS = tg.alongX ? [-sd, 0, 0] : [0, 0, 1];
      const strikeP = [tx - dirS[0] * 2.25, 0.74, tz - dirS[2] * 2.25];
      if (!hit) { setH([lerp(sd * 1.75, sd * 1.4, wind) + tremble, lerp(0.8, 5.6, wind) + ph * 0.45, lerp(2.6, -0.6, wind) - ph * 0.4]); lean = lerp(0.05, -0.34, wind); wide = ph > 0.35 ? 1 : 0; tk = 0; mouth = ph > 0.8 ? 0.25 : 0; kH = 140; }
      else { setH(strikeP); lean = reach + 0.12; tk = 1; mouth = 1; strikeK(); sqz = 0.86; }
      other([-sd * 1.8, 0.3, edge + 0.3]);
    }
    if (act === 'pan' && !rec) {
      tool = B.pan; const d = [tx - sd * 1.1, 0, tz - 0.6], dl = Math.hypot(d[0], d[2]) || 1; d[0] /= dl; d[2] /= dl;
      if (!hit) { setH([sd * 1.6 + tremble, lerp(0.8, 4.7, wind) + ph * 0.35, lerp(2.5, 0.5, wind) - ph * 0.35]); lean = lerp(0.05, -0.34, wind); wide = ph > 0.35 ? 1 : 0; tk = 0; kH = 140; mouth = ph > 0.8 ? 0.3 : 0; }
      else { setH([tx - d[0] * 2.35, 0.2, tz - d[2] * 2.35]); lean = reach; tk = 1; mouth = 0.9; strikeK(); sqz = 0.92; }
      other([-sd * 1.8, 0.3, edge + 0.3]); S.panDir = d;
    }
    if (act === 'pin' && !rec) {
      tool = B.pin; const ax = tg.alongX ? [1, 0, 0] : [0, 0, 1], pd = (tg.dir ?? 1), push = tg.alongX ? [0, 0, pd] : [pd, 0, 0];
      let c;
      if (!hit) { const k1 = eOut(ph / 0.5), k2 = ease((ph - 0.5) / 0.3), back = ease((ph - 0.75) / 0.25) * 0.6;
        c = [lerp(0, tx, k1) - push[0] * back, lerp(1.7, lerp(1.3, 0.34, k2), k1), lerp(1.8, tz, k1) - push[2] * back]; lean = lerp(0.1, reach * 0.8, k1); kH = 160; mouth = 0.1; }
      else { c = [tx + push[0] * 1.4, 0.34, tz + push[2] * 1.4]; lean = reach + 0.1; strikeK(); mouth = 0.8; }
      hA = [c[0] + ax[0] * 1.85 * (ax[0] ? 1 : 0) + (ax[2] ? 0.4 : 0), c[1] + 0.05, c[2] + ax[2] * 1.85]; hB = [c[0] - ax[0] * 1.85 - (ax[2] ? 0.4 : 0), c[1] + 0.05, c[2] - ax[2] * 1.85];
      if (ax[2]) { hA = [c[0] + 0.05, c[1] + 0.05, c[2] - 1.85]; hB = [c[0] - 0.05, c[1] + 0.05, c[2] + 1.85]; }
      kB = kH; S.pinC = c; S.pinAx = ax; S.pinRoll = (S.pinRoll || 0) + dt * (hit ? 9 : 0);
      if (hit && st > hold) { hA = [1.6, 0.5, edge + 0.2]; hB = [-1.6, 0.5, edge + 0.2]; }
    }
    if (act === 'soup' && !rec) {
      tool = B.pot; const sg = tx >= 0 ? 1 : -1; let c;
      if (!hit) { const k1 = eOut(ph / 0.6); c = [lerp(0, tx - sg * 1.5, k1), lerp(1.9, 2.6, k1) + Math.sin(t * 9) * 0.04, lerp(2.0, tz, k1)]; tilt = 0.12 + ease((ph - 0.6) / 0.4) * 0.3 + Math.sin(t * 5) * 0.05; lean = lerp(0.1, reach * 0.7, k1); }
      else { c = [tx - sg * 1.5, 2.3, tz]; tilt = 1.85; lean = reach * 0.7 + 0.05; mouth = 0.6; }
      kH = 420; zH = 0.7; S.potT = c; S.potSg = sg;
    }
    if (act === 'trap' && !rec) {
      tool = B.trap; browL = 0.8;
      if (!hit) { const k1 = eOut(ph / 0.75); setH([lerp(sd * 1.4, tx, k1) + Math.sin(t * 6) * 0.05 * k1, lerp(1.6, 1.0, k1) + Math.sin(t * 8) * 0.06, lerp(2.4, tz, k1)]); lean = lerp(0.08, reach, k1); kH = 70; mouth = 0; }
      else { setH(st < 0.18 ? [tx, 0.34, tz] : [tx, 1.6, tz - 0.6]); lean = reach; kH = 600; zH = 0.45; }
      other([-sd * 1.8, 0.3, edge + 0.3]); fiB = hand === 'A' ? 1 : 0; if (hand === 'B') fiA = 1;
      if (hit && st >= 0.18) S.trapAt = [tx, tz]; else S.trapAt = null;
    }
    if (act === 'burner' && !rec) {
      const snap = [-sd * 1.35, 3.3 + (hit ? 0.25 : 0), 0.7], sh = [sd * SHO + slide, SHY + 0.2, 0.3], d = [tx - sh[0], -sh[1], tz - sh[2]], dl = Math.hypot(...d);
      const point = [sh[0] + d[0] / dl * Math.min(dl - 0.5, 4.4), sh[1] + d[1] / dl * Math.min(dl - 0.5, 4.4), sh[2] + d[2] / dl * Math.min(dl - 0.5, 4.4)];
      if (!hit) { const k1 = eOut(ph / 0.5); setH(point.map((v, i) => lerp([sd * 1.7, 0.3, 3.2][i], v, k1))); setF(k1); other(snap.map((v, i) => lerp([-sd * 1.7, 0.3, 3.2][i], v, k1))); browL = 0.9 * k1; kH = 120; }
      else { setH(point); setF(1); other(snap); spark = st < 0.25 ? 1 : 0; strikeK(); mouth = 0.5; }
      kB = kH; lean = 0.15;
    }
    const AT = S.actT;
    if (act === 'win') { const l = Math.abs(Math.sin(t * 11)), alt = Math.sin(t * 11);
      hA = [2.0 + alt * 0.3, 4.9 + Math.max(0, alt) * 0.8, 0.8]; hB = [-2.0 + alt * 0.3, 4.9 + Math.max(0, -alt) * 0.8, 0.8]; hp = -0.4; hy = Math.sin(t * 3) * 0.2; hr = Math.sin(t * 5.5) * 0.18;
      bob = l * 0.4; mouth = 0.75 + l * 0.25; brow = -0.7; lean = -0.22 + Math.sin(t * 5.5) * 0.06; twist = Math.sin(t * 2.75) * 0.25; fiA = fiB = 0.8; kH = kB = 320; zH = 0.45; wide = 0; }
    if (act === 'lose') {
      if (AT < 1.8) { const sh = Math.sin(AT * 17); hA = [1.0, 3.25, 0.55]; hB = [-1.0, 3.25, 0.55]; hy = sh * 0.38; hp = -0.15; hr = sh * 0.05; mouth = 0.9; brow = -1; wide = 1; lean = -0.1; bob = Math.abs(sh) * 0.05; }
      else { hB = [-0.15, 3.05, 1.25]; hA = [1.75, 0.3, edge + 0.3]; hp = 0.45 + Math.sin(t * 2) * 0.05; hy = Math.sin(t * 2.3) * 0.25; hr = -0.15; brow = -1; mouth = 0.25; lean = 0.3 + Math.sin(t * 1.5) * 0.03; sqz = 0.94; }
      fiA = fiB = 0; kH = kB = 160; zH = 0.6; }
    if (act === 'cheer') { const pu = Math.max(0, Math.sin(t * 9)); const sg = lx >= 0 ? 1 : -1;
      if (sg > 0) { hA = [1.5, 3.3 + pu * 1.6, 0.9]; hB = [-1.75, 0.3, edge + 0.3]; } else { hB = [-1.5, 3.3 + pu * 1.6, 0.9]; hA = [1.75, 0.3, edge + 0.3]; }
      fiA = fiB = 0; mouth = 0.6 + pu * 0.4; brow = -0.6; bob = pu * 0.18; hp = -0.2; hr = -sg * 0.12; lean = -0.1 + pu * 0.08; kH = kB = 420; zH = 0.45; }
    if (act === 'warn') { const sh = [sd * SHO + slide, SHY + 0.2, 0.3], d = [tx - sh[0], -sh[1] + 0.6, tz - sh[2]], dl = Math.hypot(...d), r = Math.min(dl - 0.5, 4.6) + Math.sin(t * 14) * 0.12;
      setH([sh[0] + d[0] / dl * r, sh[1] + d[1] / dl * r, sh[2] + d[2] / dl * r]); setF(1); other([-sd * 0.5, 2.35, 1.3]); if (hand === 'A') fiB = 0.3; else fiA = 0.3;
      mouth = 0.85 + Math.sin(t * 16) * 0.15; brow = -0.9; wide = 1; lean = 0.28 + Math.sin(t * 16) * 0.02; hp = -0.1; kH = kB = 260; zH = 0.55; }
    if (act === 'toss' && !rec) { tool = B.cheese;
      const sh = [sd * SHO + slide, SHY + 0.2, 0.3], d = [tx - sh[0], 0, tz - sh[2]], dl = Math.hypot(...d) || 1;
      if (!hit) { setH([sd * 1.5 + tremble, lerp(0.8, 3.9, wind), lerp(2.4, -0.9, wind)]); lean = lerp(0.05, -0.32, wind); twist = -sd * 0.3 * wind; wide = ph > 0.4 ? 1 : 0; kH = 150; mouth = 0.15; browL = 0.8; brow = 0.2; }
      else { setH([sh[0] + d[0] / dl * 3.2, 2.0, sh[2] + d[2] / dl * 3.2]); lean = 0.4; twist = sd * 0.3; strikeK(); mouth = 0.9; brow = -0.4; }
      other([-sd * 1.8, 0.3, edge + 0.3]); }
    if (attacking && rec && st < hold + 1.5 && act !== 'warn') {   // the cackle: head back, shoulders shaking, hands rubbing
      const c = st * 21, k = 1 - ease((st - hold - 1.1) / 0.4);
      bob = Math.abs(Math.sin(c)) * 0.14 * k; hr = Math.sin(c) * 0.1 * k; hp = -0.3 * k; mouth = (0.55 + 0.4 * Math.abs(Math.sin(c))) * k; brow = 0.8; browL = 0.7; lean = -0.12 * k;
      if (act0 === 'smack' || act0 === 'toss') { brow = -0.4; browL = 0; } else { hA = [0.32 + Math.sin(c * 0.5) * 0.12, 1.5, 1.6]; hB = [-0.32 + Math.sin(c * 0.5) * 0.12, 1.45, 1.6]; kH = kB = 260; }
    }

    // ---------- springs ----------
    let PM = null;
    if (act === 'soup' && !rec && S.potT) {
      const PC = vstep(S.pot, S.potT, hit ? 220 : 120, 0.55, dt), TLp = step(S.tilt, tilt, hit ? 140 : 80, 0.5, dt);
      PM = m.a.compose(m.p.set(...PC), Q(0, 0, -S.potSg * TLp), m.s.set(1, 1, 1)).clone(); S.potM = PM;
      const h1 = new T.Vector3(1.12, 0.2, 0).applyMatrix4(PM), h2 = new T.Vector3(-1.12, 0.2, 0).applyMatrix4(PM);
      hA = [h1.x, h1.y + 0.1, h1.z]; hB = [h2.x, h2.y + 0.1, h2.z];
    } else { const P0 = [(S.hA[0].v + S.hB[0].v) / 2, (S.hA[1].v + S.hB[1].v) / 2, (S.hA[2].v + S.hB[2].v) / 2]; S.pot.forEach((q, i) => { q.v = P0[i]; q.w = 0; }); S.tilt.v = 0; S.tilt.w = 0; }
    const both = ['pin', 'soup', 'burner', 'win', 'lose', 'cheer', 'warn'].includes(act) || (attacking && rec);
    const kA = both || hand === 'A' ? kH : 90, kBB = both || hand === 'B' ? kH : 90, zA = both || hand === 'A' ? zH : 0.7, zB = both || hand === 'B' ? zH : 0.7;
    if (justHit) { S.toqX.w += 10; S.mus.w += 16; S.sqz.v = Math.min(S.sqz.v, 0.84); S.bob.w -= 3; }
    if (justHit && (act === 'knife' || act === 'pan' || act === 'trap' || act === 'pin' || act === 'toss')) {   // smear frame: the tool is already 85% of the way down on the hit frame
      const sp = sd > 0 || act === 'pin' ? [[S.hA, hA]] : [[S.hB, hB]]; if (act === 'pin') sp.push([S.hB, hB]);
      for (const [Hs, Ht] of sp) Hs.forEach((q, i) => { q.v = lerp(q.v, Ht[i], 0.85); q.w = (Ht[i] - q.v) * 12; });
      S.tk.v = 0.9; S.lean.v = lerp(S.lean.v, lean, 0.7);
    }
    const HA = vstep(S.hA, hA, kA, zA, dt), HB = vstep(S.hB, hB, kBB, zB, dt);
    for (const H of [HA, HB]) if (H[1] < 0.2 && Math.abs(H[0] * SC + R.x) < U.o.cw + 0.4 && H[2] * SC + R.z > -U.o.cd - 0.4) { H[1] = 0.2; }   // no hands through the counter
    for (const [Hs, H] of [[S.hA, HA], [S.hB, HB]]) if (Hs[1].v < 0.2 && H[1] === 0.2) { Hs[1].v = 0.2; if (Hs[1].w < 0) Hs[1].w *= -0.35; }   // bounce off it
    const kb = attacking && hit && !rec ? 900 : 60;
    const L = step(S.lean, lean, attacking && hit && !rec ? 500 : 60, 0.45, dt), TW = step(S.twist, twist, 60, 0.8, dt), SL = step(S.slide, slide, 25, 0.9, dt);
    const BOB = step(S.bob, bob, 300, 0.5, dt), SQ = step(S.sqz, sqz, kb, 0.3, dt);
    const HY = step(S.hy, hy, 70, 0.6, dt), HP = step(S.hp, hp, 70, 0.6, dt), HR = step(S.hr, hr, 70, 0.6, dt);
    const BR = step(S.brow, brow, 120, 0.5, dt), BL = step(S.browL, browL, 120, 0.5, dt);
    const MO0 = S.mouth.v, MO = step(S.mouth, mouth, 260, 0.4, dt), WI = step(S.wide, wide, 200, 0.45, dt);
    const FA = step(S.fiA, fiA, 300, 0.6, dt), FB = step(S.fiB, fiB, 300, 0.6, dt);
    const TK = step(S.tk, tk, hit ? 900 : 120, hit ? 0.45 : 0.7, dt), SPK = step(S.spark, spark, 500, 0.35, dt);
    // toque: secondary wobble driven by head motion
    const dHY = HY - S.lastHead[0], dHP = HP - S.lastHead[1]; S.lastHead = [HY, HP];
    if (dt > 0) { S.toqX.w -= dHP * 20; S.toqZ.w += dHY * 14 + (HR - (S.lastHR ?? HR)) * 30; S.toqX.w += S.bob.w * dt * 9; S.mus.w += (MO - MO0) * 10; } S.lastHR = HR;
    const TQX = step(S.toqX, 0, 70, 0.16, dt), TQZ = step(S.toqZ, 0, 70, 0.16, dt);
    // blinks + moustache twitch
    S.blinkT -= dt; if (S.blinkT < 0) { S.blinkT = 2 + Math.random() * 3; S.blink = 0; } S.blink = Math.min(1, S.blink + dt * 9);
    const bl = act === 'lose' ? 0.25 : (act === 'win' ? 0.35 : Math.max(0.08, ease(S.blink * 1.4 - 0.2)));
    S.musT -= dt; if (S.musT < 0) { S.musT = 1.2 + Math.random() * 2.5; S.mus.w += (Math.random() < 0.5 ? -1 : 1) * 9; }
    const MU = step(S.mus, 0, 260, 0.2, dt);
    const PX = step(S.pupX, clamp(Math.atan2((attacking ? tx : lx) - SL, attacking ? tz : lz) * 0.12, -0.07, 0.07) - (act === 'lose' ? 0 : 0), 200, 0.7, dt), PY = step(S.pupY, attacking ? -0.04 : -0.02, 200, 0.7, dt);

    // ---------- bone matrices ----------
    const pivot = (out, parent, piv, rx, ry, rz, sx = 1, sy = 1, sz = 1, tx2 = 0, ty2 = 0, tz2 = 0) => {   // parent * T(piv+t) R S T(-piv)
      m.a.compose(m.p.set(piv[0] + tx2, piv[1] + ty2, piv[2] + tz2), Q(rx, ry, rz), m.s.set(sx, sy, sz));
      m.b.makeTranslation(-piv[0], -piv[1], -piv[2]); out.multiplyMatrices(m.a, m.b); if (parent) out.premultiply(parent); return out; };
    const torso = pivot(bones[B.torso], null, HIP, L, TW, 0, 1 / Math.sqrt(SQ), SQ, 1 / Math.sqrt(SQ), SL, BOB, 0);
    const head = pivot(bones[B.head], torso, NECK, HP - L * 0.85, HY - TW * 0.5, HR);
    for (const k of [1, -1]) {
      const e = [k * EYE[0], EYE[1], EYE[2]];
      pivot(bones[k > 0 ? B.eyeA : B.eyeB], head, e, 0, 0, 0, 1 + WI * 0.22, bl * (1 + WI * 0.3), 1);
      pivot(bones[k > 0 ? B.pupA : B.pupB], head, e, 0, 0, 0, 1 - WI * 0.25, bl * (1 - WI * 0.25), 1, PX, PY, 0.02 * WI);
      const ang = BR * 0.38 * k + (k > 0 ? BL * 0.0 : 0), lift = (k > 0 ? BL * 0.16 : 0) - BR * 0.05 + (act === 'win' ? 0.06 : 0);
      pivot(bones[k > 0 ? B.browA : B.browB], head, [k * BROW[0], BROW[1], BROW[2]], 0, 0, ang * (k > 0 ? 1 : 1) * 1 - (k > 0 ? BL * 0.3 : 0), 1, 1, 1, 0, lift, 0);
      pivot(bones[k > 0 ? B.musA : B.musB], head, [0, MUS[1], MUS[2]], 0, 0, k * (MU * 0.25 * (k > 0 ? 1 : -0.6) - MO * 0.08), 1 + Math.abs(MU) * 0.08, 1, 1, 0, MO * 0.05, 0);
    }
    pivot(bones[B.mouth], head, [0, 2.3, 0.86], 0, 0, 0, 1 + MO * 0.25, 0.25 + MO * 1.6, 1, 0, -MO * 0.08, 0);
    pivot(bones[B.toque], head, TOQ, clamp(TQX * 0.3, -0.5, 0.5), 0, clamp(TQZ * 0.3, -0.5, 0.5) + Math.sin(t * 1.3) * 0.015, 1, 1 + (1 - SQ) * 1.5, 1);
    // arms: shoulder (in torso space) -> elbow (rubber-hose bend, stretches when out of reach) -> hand
    const seg = (out, a, b, thick = 1) => { const y = m.y.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = y.length() || 1e-4; y.multiplyScalar(1 / len);
      const x = m.x.crossVectors(y, Math.abs(y.z) < 0.9 ? m.u.set(0, 0, 1) : m.u.set(1, 0, 0)).normalize(), z = m.z.crossVectors(x, y);
      out.makeBasis(x.multiplyScalar(thick), y.multiplyScalar(len), z.multiplyScalar(thick)).setPosition(a[0], a[1], a[2]); return len; };
    for (const k of [1, -1]) {
      const H = k > 0 ? HA : HB;
      const sv = m.p.set(k * SHO, SHY, 0.1).applyMatrix4(torso), sh = [sv.x, sv.y, sv.z];
      const d = [H[0] - sh[0], H[1] - sh[1], H[2] - sh[2]], dl = Math.hypot(...d) || 1e-4, mid = [(sh[0] + H[0]) / 2, (sh[1] + H[1]) / 2, (sh[2] + H[2]) / 2];
      // bend outward and down, perpendicular to the arm
      let bd = [k * 1, -0.6, -0.2]; const dd = (bd[0] * d[0] + bd[1] * d[1] + bd[2] * d[2]) / (dl * dl); bd = [bd[0] - d[0] * dd, bd[1] - d[1] * dd, bd[2] - d[2] * dd];
      const bl2 = Math.hypot(...bd) || 1, bend = Math.sqrt(Math.max(0, Math.pow((LU + LF) / 2, 2) - Math.pow(dl / 2, 2))) * 0.9 + 0.12;
      const el = [mid[0] + bd[0] / bl2 * bend, mid[1] + bd[1] / bl2 * bend, mid[2] + bd[2] / bl2 * bend];
      const thin = clamp(Math.sqrt((LU + LF) / Math.max(dl, LU + LF)), 0.62, 1);   // stretched arms get thinner (keeps the volume)
      seg(bones[k > 0 ? B.uaA : B.uaB], sh, el, thin);
      seg(bones[k > 0 ? B.faA : B.faB], el, H, Math.max(0.7, thin));
      // hand: +y continues the forearm, back of the hand faces up
      const fy = m.y.set(H[0] - el[0], H[1] - el[1], H[2] - el[2]).normalize();
      const fx = m.x.crossVectors(fy, m.u.set(0, 1, 0)); if (fx.lengthSq() < 1e-4) fx.set(1, 0, 0); fx.normalize();
      const fz = m.z.crossVectors(fx, fy).normalize(); if (fz.y < 0) { fz.negate(); fx.negate(); }
      const hm = bones[k > 0 ? B.hA : B.hB].makeBasis(fx, fy, fz).setPosition(H[0] + fy.x * 0.05, H[1] + fy.y * 0.05, H[2] + fy.z * 0.05);
      const fv = k > 0 ? FA : FB;
      m.a.compose(m.p.set(0, 0.3, -0.05), Q(lerp(1.75, 0, clamp(fv, 0, 1)), 0, 0), m.s.set(1, 1, 1)); bones[k > 0 ? B.fiA : B.fiB].multiplyMatrices(hm, m.a);
    }
    // tools
    const zero = b => bones[b].makeScale(0, 0, 0);
    for (const b of [B.knife, B.pin, B.pot, B.stream, B.pan, B.trap, B.spark, B.cheese]) zero(b);
    const basis = (out, dir, up, pos, sc = 1) => { const x = m.x.set(...dir).normalize(); const u = m.u.set(...up); const z = m.z.crossVectors(x, u).normalize(); const y = m.y.crossVectors(z, x).normalize();
      out.makeBasis(x.multiplyScalar(sc), y.multiplyScalar(sc), z.multiplyScalar(sc)).setPosition(pos[0], pos[1], pos[2]); return out; };
    const HT = sd > 0 ? HA : HB, shadowsAt = [];
    const visible = attacking && !rec && (!hit || st < hold);
    if (tool === B.knife && visible) {
      const dirS = tg.alongX ? [-sd, 0, 0] : [0, 0, 1], k = clamp(TK, 0, 1.2);
      const dir = [lerp(0, dirS[0], k), lerp(1, 0, k) , lerp(-0.35, dirS[2], k)], roll = tg.alongX ? [0, 0.55, -0.85] : [-sd * 0.8, 0.6, 0];
      const up = [lerp(0, roll[0], k), lerp(0.35, roll[1], k), lerp(-1, roll[2], k)];
      basis(bones[B.knife], dir, up, HT, 1); const c = [HT[0] + dir[0] * 2, HT[2] + dir[2] * 2]; shadowsAt.push([c[0], c[1], 1.0, HT[1]]);
    }
    if (tool === B.pan && visible) {
      const d = S.panDir || [0, 0, 1], k = clamp(TK, 0, 1.2);
      const dir = [lerp(sd * 0.35, d[0], k), lerp(0.85, 0, k), lerp(-0.4, d[2], k)], up = [0, lerp(0.35, 1, k), lerp(0.95, 0, k)];
      basis(bones[B.pan], dir, up, HT, 1); shadowsAt.push([HT[0] + dir[0] * 2.35, HT[2] + dir[2] * 2.35, 1.3, HT[1]]);
    }
    if (tool === B.pin && visible && S.pinC) {
      const c = [(HA[0] + HB[0]) / 2, (HA[1] + HB[1]) / 2 - 0.05, (HA[2] + HB[2]) / 2];
      m.a.makeRotationX(S.pinRoll || 0); basis(bones[B.pin], S.pinAx, [0, 1, 0], c, 1).multiply(m.a); shadowsAt.push([c[0], c[2], 1.6, c[1]]);
    }
    if (tool === B.pot && visible && S.potM) {
      bones[B.pot].copy(S.potM); const c = new T.Vector3().setFromMatrixPosition(S.potM); shadowsAt.push([c.x, c.z, 1.0, c.y]);
      if (hit && st < hold) { const lip = m.p.set(S.potSg * 0.95, 0.5, 0).applyMatrix4(S.potM), len = Math.max(0.1, lip.y) * ease(st / 0.08) * (st > hold - 0.2 ? ease((hold - st) / 0.2) : 1);
        m.b.compose(m.v.set(lip.x, lip.y, lip.z), m.q.identity(), m.s.set(1.3, len, 1.3)); bones[B.stream].copy(m.b); }
    }
    if (tool === B.trap && attacking && !rec && (!hit || st < hold)) {
      const at = S.trapAt ? [S.trapAt[0], 0, S.trapAt[1]] : [HT[0], HT[1] - 0.32, HT[2]];
      m.a.compose(m.p.set(...at), Q(0, Math.atan2(tx, tz) * 0.5, 0), m.s.set(1.5, 1.5, 1.5)); bones[B.trap].copy(m.a); shadowsAt.push([at[0], at[2], 0.8, at[1]]);
    }
    if (tool === B.cheese && visible) {
      if (justHit || (hit && !S.toss0)) S.toss0 = [HT[0], HT[1], HT[2]]; if (!hit) S.toss0 = null;
      let c = [HT[0], HT[1] + 0.35, HT[2] + 0.2], spin = 0;
      if (hit && S.toss0) { const k = clamp(st / 0.5, 0, 1), a = S.toss0; c = [lerp(a[0], tx, k), lerp(a[1], 0.3, k) + Math.sin(k * Math.PI) * 2.6, lerp(a[2], tz, k)]; spin = st * 14; }
      m.a.compose(m.p.set(...c), Q(spin, spin * 0.6, 0.3), m.s.setScalar(1.25)); bones[B.cheese].copy(m.a); shadowsAt.push([c[0], c[2], 0.6, c[1]]);
    }
    if (SPK > 0.02) { const H2 = sd > 0 ? HB : HA; m.a.compose(m.p.set(H2[0], H2[1] + 0.55, H2[2] + 0.2), Q(0, 0, t * 6), m.s.setScalar(Math.max(0, SPK) * 1.5)); bones[B.spark].copy(m.a); }
    U.mesh = root.mesh; root.mesh.material.uniforms.uBone.value = bones;
    // contact shadows on the counter (hands + tool), world coords
    if (U.o.shadows && W3.shadow) {
      const on = (x, z) => Math.abs(x) < U.o.cw + 0.2 && Math.abs(z) < U.o.cd + 0.2;
      for (const H of [HA, HB]) { const x = H[0] * SC + R.x, z = H[2] * SC + R.z; if (on(x, z)) W3.shadow(x, z, 0.5, 0.42 * clamp(1 - H[1] / 6, 0.15, 1)); }
      for (const [x0, z0, r, y] of shadowsAt) { const x = x0 * SC + R.x, z = z0 * SC + R.z; if (on(x, z)) W3.shadow(x, z, SC * r * (0.7 + 0.3 * clamp(1 - y / 5, 0, 1)), 0.45 * clamp(1 - y / 7, 0.2, 1)); }
    }
  }

  return { build, update: pose, B, HOLD, COL };
})();
