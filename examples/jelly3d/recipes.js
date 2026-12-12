// CLAY recipes: worked examples for the clay3d pack (copy into a game and change them). Needs world3d + clay3d, call inside W3.go.
//   const fox = CLAY_RECIPES.fox({ look: 'clay' });  W3.scene.add(fox);  CLAY.act(fox, 'run');
//   const house = CLAY_RECIPES.house();   const trees = CLAY.scatter(CLAY_RECIPES.treeKit(), [{ x, z, s }], { wind: 1 });
// Conventions: y up, +z = the character's front, feet on y = 0, about 1.5 units tall. Colours are hex; a colour function
// (x, y, z) => hex|[r,g,b] paints soft gradients (CLAY.mix(a, b, t) with CLAY.ss(edge0, edge1, x)).
window.CLAY_RECIPES = (() => {
  const ss = (...a) => CLAY.ss(...a), mix = (...a) => CLAY.mix(...a);
  const R = {};

  // ---------------- fox: round body, big head with cheek tufts, tapered snout, glossy eyes, dark socks and ear tips, bushy tail ----------------
  R.fox = (o = {}) => {
    const OR = o.fur || '#f47b2c', DEEP = o.deep || '#d6561c', CR = o.cream || '#fff0db', DK = o.dark || '#3b2633', PK = '#ffb4ae', INK = '#1d1420';
    const K = CLAY.kit({ look: o.look || 'plush', boil: o.boil });
    K.bone('body', null, [0, 0.28, 0]).bone('head', 'body', [0, 0.72, 0.02])
     .bone('earL', 'head', [0.2, 1.28, -0.02]).bone('earR', 'head', [-0.2, 1.28, -0.02])
     .bone('eyeL', 'head', [0.16, 1.06, 0.35]).bone('eyeR', 'head', [-0.16, 1.06, 0.35]).bone('mouth', 'head', [0, 0.855, 0.45])
     .bone('armL', 'body', [0.21, 0.64, 0.04]).bone('armR', 'body', [-0.21, 0.64, 0.04])
     .bone('legL', 'body', [0.12, 0.28, 0]).bone('legR', 'body', [-0.12, 0.28, 0])
     .bone('tail1', 'body', [0, 0.34, -0.2]).bone('tail2', 'tail1', [0, 0.46, -0.5]).bone('tail3', 'tail2', [0, 0.76, -0.68]);
    // torso: pear, cream bib
    K.ell('body', [0.25, 0.3, 0.23], { at: [0, 0.5, 0], seg: [28, 20], deform: (x, y, z, q) => [q[0] * (1 + 0.2 * Math.max(0, -y)), q[1], q[2] * (1 + 0.12 * Math.max(0, -y))],
      col: (x, y, z) => mix(mix(OR, DEEP, ss(0, -0.2, z) * 0.5), CR, ss(0.06, 0.2, z) * ss(0.2, 0.07, Math.abs(x)) * ss(0.25, 0.35, y)) });
    K.ell('body', [0.21, 0.1, 0.18], { at: [0, 0.73, 0.05], col: (x, y, z) => mix(OR, CR, ss(0.02, 0.16, z)) });           // neck ruff
    // head
    K.ell('head', [0.43, 0.36, 0.37], { at: [0, 1.02, 0.02], seg: [36, 26],
      deform: (x, y, z, q) => [q[0] * (1 + 0.06 * Math.max(0, -y)), q[1] * (1 - 0.06 * Math.max(0, z)), q[2]],
      col: (x, y, z) => mix(mix(OR, DEEP, Math.max(ss(1.15, 1.36, y) * 0.45, ss(-0.1, -0.34, z) * 0.35)), CR, ss(0.14, 0.3, z) * ss(1.02, 0.9, y) + ss(0.3, 0.4, Math.abs(x)) * ss(0.98, 0.86, y)) });
    const fluff = (bone, at, r, rot, col) => K.ell(bone, r, { at, rot, seg: [20, 14], col,       // a soft fur tuft: teardrop that tapers to a rounded point along +y
      deform: (x, y, z, q) => { const t = (y + 1) / 2; return [q[0] * (1.1 - 0.5 * t * t), q[1] + 0.1 * r[1] * t * t, q[2] * (1.05 - 0.45 * t * t)]; } });   // soft egg lobe, never a spike
    for (const sx of [1, -1]) {                                                                    // cheek ruffs: two soft tufts each, swept back
      const cc = (x, y, z) => mix(OR, CR, ss(0.3, 0.44, Math.abs(x)));
      fluff('head', [sx * 0.37, 0.9, 0.06], [0.08, 0.095, 0.075], [0.2, 0, -sx * 1.85], cc);
      fluff('head', [sx * 0.34, 0.835, 0.1], [0.065, 0.075, 0.065], [0.1, 0, -sx * 2.3], cc);
    }
    // crown cowlick + back-of-head fur swirl (what the chase camera looks at)
    fluff('head', [0.02, 1.35, 0.06], [0.075, 0.085, 0.06], [0.7, 0, -0.35], (x, y, z) => mix(OR, DEEP, 0.3));
    fluff('head', [-0.06, 1.34, 0.0], [0.06, 0.07, 0.05], [0.5, 0, 0.6], (x, y, z) => mix(OR, DEEP, 0.3));
    K.ell('head', [0.155, 0.115, 0.2], { at: [0, 0.915, 0.33], seg: [24, 16], deform: (x, y, z, q) => { const f = Math.max(0, z); return [q[0] * (1 - 0.42 * f), q[1] * (1 - 0.3 * f) + 0.02 * f, q[2]]; },
      col: (x, y, z) => mix(CR, OR, ss(0.93, 1.0, y) * ss(0.08, 0.0, Math.abs(x)) * 0.8) });                                // snout
    K.ell('head', [0.058, 0.044, 0.048], { at: [0, 0.955, 0.515], gloss: 1, col: INK });                                       // nose
    K.ell('mouth', [0.05, 0.024, 0.02], { at: [0, 0.855, 0.45], col: '#6a2335' });
    for (const [sx, e] of [[1, 'eyeL'], [-1, 'eyeR']]) {
      K.ell(e, [0.068, 0.088, 0.036], { at: [sx * 0.16, 1.06, 0.345], rot: [0, sx * 0.4, 0], gloss: 1, col: INK });
      K.sph(e, 0.022, { at: [sx * 0.145, 1.095, 0.378], gloss: 1, col: '#ffffff', seg: [10, 8] });
      K.sph(e, 0.01, { at: [sx * 0.178, 1.035, 0.37], gloss: 1, col: '#ffffff', seg: [8, 6] });
      K.ell('head', [0.075, 0.042, 0.02], { at: [sx * 0.265, 0.935, 0.3], rot: [0, sx * 0.62, 0], col: '#ff8ea4' });             // blush
      const ear = sx > 0 ? 'earL' : 'earR';
      const leaf = (cup) => (x, y, z, q) => { const t = (y + 1) / 2, w = 1.08 - 0.9 * Math.pow(t, 1.25);    // ear leaf: wide base, rounded point, cupped front
        return [q[0] * w, q[1] + 0.02 * t * t, z > 0 ? q[2] - cup * (1 - Math.min(1, x * x * 1.4)) * (1 - t * t * 0.6) * z : q[2]]; };
      const ER = [-0.12, -sx * 0.12, -sx * 0.32], EA = [sx * 0.235, 1.44, -0.04];
      K.ell(ear, [0.15, 0.2, 0.075], { at: EA, rot: ER, seg: [28, 20], deform: leaf(0.11),
        col: (x, y, z) => mix(mix(OR, DEEP, ss(1.4, 1.5, y) * 0.5), DK, ss(1.5, 1.6, y)) });
      K.ell(ear, [0.095, 0.145, 0.03], { at: [EA[0] - sx * 0.008, EA[1] - 0.025, EA[2] + 0.03], rot: ER, seg: [22, 16], deform: leaf(0.05),
        col: (x, y, z) => mix(CR, PK, ss(1.36, 1.52, y)) });                                                  // inner ear
      for (const [dx, dy, rz, r] of [[0.0, 1.3, 0, 0.05], [sx * 0.045, 1.31, -sx * 0.5, 0.04], [-sx * 0.04, 1.305, sx * 0.45, 0.038]])   // fur tufts in the ear
        fluff(ear, [EA[0] + dx - sx * 0.02, dy, EA[2] + 0.06], [r, r * 1.6, r * 0.7], [-0.15, 0, rz - sx * 0.3], (x, y, z) => mix(CR, '#ffffff', ss(1.3, 1.4, y)));
      K.cap(sx > 0 ? 'armL' : 'armR', 0.066, 0.18, { at: [sx * 0.26, 0.53, 0.06], rot: [0, 0, sx * 0.22], col: (x, y, z) => mix(OR, DK, ss(0.5, 0.42, y)) });
      const leg = sx > 0 ? 'legL' : 'legR';
      K.cap(leg, 0.085, 0.1, { at: [sx * 0.12, 0.2, 0], col: (x, y, z) => mix(OR, DK, ss(0.24, 0.15, y)) });
      K.ell(leg, [0.09, 0.064, 0.13], { at: [sx * 0.12, 0.062, 0.04], col: DK });
      K.ell(leg, [0.055, 0.012, 0.05], { at: [sx * 0.12, 0.004, 0.0], col: '#ffa3ad' });                     // sole pad
      for (const tx of [-0.04, 0, 0.04]) K.sph(leg, 0.019, { at: [sx * 0.12 + tx, 0.01, 0.105 - Math.abs(tx) * 0.4], seg: [10, 8], col: '#ffa3ad' });   // toe beans
      K.ell(sx > 0 ? 'armL' : 'armR', [0.05, 0.035, 0.05], { at: [sx * 0.29, 0.42, 0.075], col: DK });     // round mitten paws
    }
    // tail: one smooth bushy tube in three overlapping segments (one per bone), white tip
    const tp = u => [0.04 * Math.sin(u * 3), 0.34 + 0.56 * Math.pow(u, 1.25), -0.2 - 0.5 * Math.sin(u * 1.55)];
    const trad = u => 0.07 + 0.14 * Math.pow(Math.sin(Math.min(1, u * 1.05) * Math.PI * 0.94), 0.8);
    const tcol = (x, y, z) => mix(mix(OR, DEEP, 0.2), CR, ss(0.74, 0.86, y));
    [[0, 0.4, 'tail1'], [0.36, 0.72, 'tail2'], [0.68, 1, 'tail3']].forEach(([a, b, bn]) => {
      const pts = []; for (let i = 0; i <= 6; i++) pts.push(tp(a + (b - a) * i / 6));
      K.tube(bn, pts, t => trad(a + (b - a) * t), 0, { steps: 14, seg: [18], col: tcol, caps: true }); });
    const tip = tp(1);                                                                                             // flame tip
    fluff('tail3', [tip[0], tip[1] - 0.01, tip[2] - 0.02], [0.095, 0.11, 0.09], [-0.5, 0, 0.15], (x, y, z) => CR);
    fluff('tail3', [tip[0] + 0.05, tip[1] - 0.04, tip[2] + 0.01], [0.06, 0.07, 0.06], [-0.3, 0, -0.7], (x, y, z) => CR);
    fluff('tail3', [tip[0] - 0.05, tip[1] - 0.05, tip[2] - 0.01], [0.055, 0.065, 0.055], [-0.4, 0, 0.8], (x, y, z) => CR);
    return K.build({ size: o.size ?? 1 });
  };

  // ---------------- mushroom house: glazed ceramic cap with cream spots, clay stem, arched wooden door, glowing windows, chimney ----------------
  R.house = (o = {}) => {
    const T = CLAY.W3.THREE, g = new T.Group();
    const RED = o.cap || '#d8283a', RED2 = '#ff6a70', STEM = '#f3e2c6', WOOD = '#8b5232', GOLD = '#ffcf5a', MOSS = '#6cbf58';
    const cap = CLAY.kit({ look: 'ceramic', detail: o.detail ?? 1 });
    const CY0 = 1.32, RX = 1.08, RY = 0.66;
    cap.ell(null, [RX, RY, RX], { at: [0, CY0, 0], seg: [44, 28],
      deform: (x, y, z, q) => y >= -0.05 ? [q[0], q[1] - 0.04 * Math.sin(Math.atan2(z, x) * 6) * (1 - y), q[2]] : [q[0] * (1 + 0.1 * y), -RY * 0.05 + y * 0.14, q[2] * (1 + 0.1 * y)],
      col: (x, y, z) => y < CY0 - 0.02 ? mix('#f4d9bd', '#e8c3a0', ss(0.2, 0.9, Math.hypot(x, z))) : mix(RED, RED2, ss(CY0 + 0.15, CY0 - 0.02, y) * 0.6) });
    const q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), e = new T.Euler();
    const spots = [[0.4, 1.1, 0.2], [1.35, 0.75, 0.17], [2.4, 0.95, 0.22], [3.3, 0.7, 0.15], [4.3, 1.05, 0.2], [5.3, 0.72, 0.18], [0.9, 0.38, 0.13], [2.9, 0.38, 0.12], [4.9, 0.36, 0.13], [0, 1.45, 0.14]];
    for (const [a, el, r] of spots) { const n = new T.Vector3(Math.sin(a) * Math.cos(el) / RX, Math.sin(el) / RY, Math.cos(a) * Math.cos(el) / RX).normalize();
      const p = [Math.sin(a) * Math.cos(el) * RX, CY0 + Math.sin(el) * RY, Math.cos(a) * Math.cos(el) * RX]; e.setFromQuaternion(q.setFromUnitVectors(up, n), 'YXZ');
      cap.ell(null, [r, 0.03, r * 0.9], { at: p, rot: [e.x, e.y, e.z], col: '#fff6ea', seg: [16, 8] }); }
    const capM = cap.build(); g.add(capM);
    const base = CLAY.kit({ look: 'clay', boil: 0, detail: o.detail ?? 1 });
    base.lathe(null, [[0, 0], [0.7, 0], [0.77, 0.08], [0.75, 0.45], [0.68, 0.9], [0.62, 1.2], [0.5, 1.32], [0, 1.32]], { seg: [36], col: (x, y, z) => mix('#e7d1ad', STEM, ss(0, 0.5, y)) });
    // door: arch of planks with a frame and a gold knob
    base.ell(null, [0.22, 0.34, 0.06], { at: [0, 0.3, 0.73], deform: (x, y, z, q) => [q[0], Math.max(q[1], -0.3), q[2]], col: (x, y, z) => mix(WOOD, '#6d3f26', Math.abs(Math.sin(x * 38)) * 0.5) });
    base.torus(null, 0.25, 0.04, { at: [0, 0.32, 0.74], arc: Math.PI, seg: [20, 8], col: '#c79a6a' });
    base.sph(null, 0.03, { at: [0.12, 0.3, 0.8], gloss: 1, col: GOLD, seg: [10, 8] });
    for (const [ang, y, r] of [[0.75, 0.8, 0.12], [-0.85, 0.6, 0.1]]) { const sr = y < 0.45 ? 0.76 : 0.75 - (y - 0.45) * 0.16 + 0.015, x = Math.sin(ang) * sr, z = Math.cos(ang) * sr, a = ang;
      base.ell(null, [r, r, 0.04], { at: [x, y, z], rot: [0, a, 0], gloss: 1, col: '#ffd977' });
      base.torus(null, r + 0.02, 0.025, { at: [x * 1.02, y, z * 1.02], rot: [0, a, 0], col: '#c79a6a', seg: [18, 6] });
      base.cyl(null, 0.006, 0.006, r * 2, { at: [x * 1.04, y, z * 1.04], rot: [0, a, 0], col: '#c79a6a' }); }
    base.cyl(null, 0.1, 0.12, 0.55, { at: [0.48, 1.86, -0.32], rot: [0, 0, 0.08], col: '#b49bd8' });
    base.torus(null, 0.11, 0.035, { at: [0.5, 2.12, -0.32], rot: [Math.PI / 2, 0, 0], col: '#9a7fc4' });
    for (const [x, z, s] of [[0.1, 0.98, 1], [0, 1.18, 0.8]]) base.ell(null, [0.28 * s, 0.05, 0.14 * s], { at: [x * 0.2, 0.04, z], col: '#c9bda8' });   // steps
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.3; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.5) continue;   // moss lumps, door gap
      base.sph(null, 0.1 + 0.05 * Math.sin(i * 7), { at: [Math.sin(a) * 0.76, 0.05, Math.cos(a) * 0.76], col: mix(MOSS, '#8fd46e', (i % 3) / 3) }); }
    for (const [x, z, c] of [[0.55, 0.75, '#ff8fb1'], [-0.62, 0.7, '#ffd35c'], [0.85, 0.25, '#b48cff']]) R._flower(base, x, z, c, 0.6);
    g.add(base.build());
    g.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    return g;
  };
  R._flower = (K, x, z, col, s = 1) => {
    K.cyl(null, 0.012 * s, 0.014 * s, 0.22 * s, { at: [x, 0.11 * s, z], col: '#5aa64a' });
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; K.ell(null, [0.05 * s, 0.02 * s, 0.032 * s], { at: [x + Math.cos(a) * 0.045 * s, 0.23 * s, z + Math.sin(a) * 0.045 * s], rot: [0, -a, 0], col, seg: [10, 6] }); }
    K.sph(null, 0.028 * s, { at: [x, 0.24 * s, z], col: '#ffe08a', seg: [8, 6] });
  };

  // ---------------- set dressing kits (static, for CLAY.scatter) ----------------
  const lumpy = (amp, f = 4) => (x, y, z, q) => { const n = 1 + amp * Math.sin(x * f + 1.3) * Math.sin(y * f * 1.3 + 0.7) * Math.sin(z * f * 0.9 + 2.1); return [q[0] * n, q[1] * n, q[2] * n]; };
  R.treeKit = (o = {}) => { const K = CLAY.kit({ look: o.look || 'clay', boil: 0, detail: o.detail ?? 0.55 }), L = o.leaf || '#5fb35a', L2 = o.leaf2 || '#9adc6e', BR = '#8a5a3a';
    K.cyl(null, 0.11, 0.17, 1.1, { at: [0, 0.55, 0], col: (x, y, z) => mix('#6d4128', BR, ss(0, 0.8, y)) });
    for (const [x, y, z, r] of [[0, 1.55, 0, 0.62], [0.36, 1.3, 0.12, 0.44], [-0.34, 1.32, -0.1, 0.46], [0.05, 1.95, -0.05, 0.4]])
      K.ell(null, [r, r * 0.92, r], { at: [x, y, z], seg: [22, 16], deform: lumpy(0.07), col: (X, Y, Z) => mix(L, L2, ss(1.1, 2.2, Y + Z * 0.3) * 0.8) });
    return K; };
  R.pineKit = (o = {}) => { const K = CLAY.kit({ look: o.look || 'clay', boil: 0, detail: o.detail ?? 0.55 }), L = o.leaf || '#3f9a73', L2 = '#6cc796';
    K.cyl(null, 0.08, 0.12, 0.5, { at: [0, 0.25, 0], col: '#7a4c30' });
    for (let i = 0; i < 3; i++) K.cone(null, 0.62 - i * 0.15, 0.75, { at: [0, 0.75 + i * 0.45, 0], round: true, seg: [18], col: (X, Y, Z) => mix(L, L2, ss(0.4, 2.2, Y) * 0.7) });
    return K; };
  R.bushKit = (o = {}) => { const K = CLAY.kit({ look: o.look || 'clay', boil: 0, detail: o.detail ?? 0.55 }), L = o.leaf || '#5db368';
    for (const [x, y, z, r] of [[0, 0.32, 0, 0.42], [0.36, 0.24, 0.1, 0.3], [-0.34, 0.24, 0.05, 0.32], [0.05, 0.22, 0.3, 0.28]])
      K.ell(null, [r, r * 0.85, r], { at: [x, y, z], seg: [18, 12], deform: lumpy(0.08, 5), col: (X, Y, Z) => mix(L, '#9be07a', ss(0.1, 0.7, Y) * 0.7) });
    if (o.berries !== false) for (let i = 0; i < 6; i++) { const a = i * 1.7; K.sph(null, 0.045, { at: [Math.cos(a) * 0.38, 0.32 + 0.12 * Math.sin(i * 3), Math.sin(a) * 0.38], gloss: 1, col: '#ff4f6d', seg: [8, 6] }); }
    return K; };
  R.rockKit = (o = {}) => { const K = CLAY.kit({ look: o.look || 'clay', boil: 0, detail: o.detail ?? 0.55 });
    K.ell(null, [0.5, 0.32, 0.42], { at: [0, 0.22, 0], seg: [20, 14], deform: lumpy(0.12, 3), col: (X, Y, Z) => mix('#8d93a6', '#c3c8d6', ss(0, 0.5, Y)) });
    K.ell(null, [0.26, 0.18, 0.24], { at: [0.42, 0.12, 0.1], seg: [14, 10], deform: lumpy(0.1, 4), col: '#a7adbf' });
    return K; };
  R.flowersKit = (o = {}) => { const K = CLAY.kit({ look: 'clay', boil: 0, detail: o.detail ?? 0.55 });
    [[0, 0, '#ff8fb1'], [0.18, 0.1, '#ffd35c'], [-0.15, 0.12, '#b48cff'], [0.05, -0.18, '#ffffff']].forEach(([x, z, c]) => R._flower(K, x, z, c, 1));
    for (let i = 0; i < 5; i++) { const a = i * 1.3; K.cone(null, 0.03, 0.3, { at: [Math.cos(a) * 0.2, 0.15, Math.sin(a) * 0.2], rot: [0.2 * Math.sin(a), 0, 0.2 * Math.cos(a)], col: '#68b85a' }); }
    return K; };
  R.grassKit = (o = {}) => { const K = CLAY.kit({ look: 'velvet', boil: 0, detail: o.detail ?? 0.55 });
    for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 0.08 + (i % 3) * 0.05; K.cone(null, 0.035, 0.32 + (i % 3) * 0.08, { at: [Math.cos(a) * r, 0.16, Math.sin(a) * r], rot: [0.25 * Math.sin(a), 0, 0.25 * Math.cos(a)], seg: [6], col: (X, Y, Z) => mix('#4f9e46', '#a6e07c', ss(0, 0.4, Y)) }); }
    return K; };
  // a wooden fence hurdle, 1 unit tall, 3 wide (scale y in the game for hurdle height)
  R.fence = (o = {}) => { const K = CLAY.kit({ look: 'clay', boil: 0, detail: o.detail ?? 0.8 }), W = o.width ?? 3, WD = o.wood || '#c98a4f';
    for (const x of [-W / 2 + 0.1, W / 2 - 0.1]) { K.cap(null, 0.09, 0.85, { at: [x, 0.5, 0], col: (X, Y, Z) => mix('#8a5a34', WD, ss(0, 1, Y)) }); K.sph(null, 0.11, { at: [x, 1.0, 0], col: WD }); }
    for (const y of [0.35, 0.72]) K.add(null, CLAY.W3.geo.rbox(W - 0.2, 0.17, 0.12, 0.05, 2), { at: [0, y, 0.04], rot: [0, 0, (y - 0.5) * 0.06], col: (X, Y, Z) => mix(WD, '#e0a868', Math.abs(Math.sin(X * 5)) * 0.4) });
    for (let i = 0; i < 5; i++) { const x = -W / 2 + 0.45 + i * (W - 0.9) / 4; K.add(null, CLAY.W3.geo.rbox(0.16, 0.86, 0.08, 0.04, 2), { at: [x, 0.5, -0.04], col: mix(WD, '#a86b3c', (i % 2) * 0.4) }); }
    const m = K.build(); m.traverse(c => { if (c.isMesh) c.castShadow = c.receiveShadow = true; }); return m; };
  return R;
})();
