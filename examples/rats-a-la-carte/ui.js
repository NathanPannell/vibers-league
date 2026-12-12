// Rats à la Carte: DOM landing + game-over screens. Classic script, load after the game script.
// Reads window.__game (state, players, t, optional result / who). Moves the template's #modes and #share into its own
// layout slots (same nodes, so their click handlers keep working) and never blocks canvas taps outside buttons.
// The landing shows the game's real clay rat (RATS.build) in a small second WebGL renderer when the world3d pack is
// reachable as window.W3 (or __game.W3); otherwise an SVG rat.
(() => {
  if (window.__ratsUI) return; window.__ratsUI = true;
  const d = document;
  for (const h of ['https://fonts.googleapis.com', 'https://fonts.gstatic.com']) { const l = d.createElement('link'); l.rel = 'preconnect'; l.href = h; if (h.includes('gstatic')) l.crossOrigin = ''; d.head.appendChild(l); }
  const fonts = d.createElement('link'); fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT@0,9..144,500..900,100;1,9..144,500..900,100&family=Nunito:wght@600..900&display=swap';
  d.head.appendChild(fonts);

  // ---------- clay-style food (soft gradients, rounded, warm) ----------
  let gid = 0;
  const FOOD = {
    baguette: () => { const g = 'rcg' + gid++; return `<svg viewBox="0 0 160 56"><defs>
      <linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4c47a"/><stop offset=".45" stop-color="#dc9845"/><stop offset="1" stop-color="#a8622a"/></linearGradient></defs>
      <path d="M14 34 C10 18 40 10 80 10 C120 10 152 16 148 28 C146 42 112 48 76 48 C40 48 18 46 14 34Z" fill="url(#${g})"/>
      <path d="M30 20 C60 13 110 12 138 20" stroke="#fde3b0" stroke-width="5" stroke-linecap="round" fill="none" opacity=".55"/>
      ${[36, 62, 88, 114].map(x => `<path d="M${x} 36 L${x + 16} 16" stroke="#8e4e1e" stroke-width="7" stroke-linecap="round"/><path d="M${x + 1} 34 L${x + 15} 17" stroke="#f8d79c" stroke-width="3.5" stroke-linecap="round"/>`).join('')}
      <circle cx="146" cy="27" r="3" fill="#fde3b0" opacity=".6"/></svg>`; },
    cheese: () => { const a = 'rcg' + gid++, b = 'rcg' + gid++; return `<svg viewBox="0 0 120 96"><defs>
      <linearGradient id="${a}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe189"/><stop offset="1" stop-color="#f6c64e"/></linearGradient>
      <linearGradient id="${b}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4bd3f"/><stop offset="1" stop-color="#d9962a"/></linearGradient></defs>
      <path d="M12 46 L78 14 L110 34 Z" fill="url(#${a})" stroke="url(#${a})" stroke-width="10" stroke-linejoin="round"/>
      <path d="M12 46 L110 34 L110 74 L12 84 Z" fill="url(#${b})" stroke="url(#${b})" stroke-width="10" stroke-linejoin="round"/>
      <ellipse cx="34" cy="62" rx="9" ry="8" fill="#b97a1c"/><ellipse cx="35" cy="64" rx="6.5" ry="5.5" fill="#d18f26"/>
      <ellipse cx="74" cy="58" rx="12" ry="10" fill="#b97a1c"/><ellipse cx="75" cy="60.5" rx="9" ry="7.5" fill="#d18f26"/>
      <ellipse cx="96" cy="72" rx="6" ry="5" fill="#b97a1c"/><ellipse cx="56" cy="76" rx="5" ry="4" fill="#b97a1c"/>
      <ellipse cx="62" cy="32" rx="8" ry="4" fill="#e9b13c"/><ellipse cx="82" cy="24" rx="4.5" ry="2.4" fill="#e9b13c"/>
      <path d="M20 44 L76 18" stroke="#fff3c4" stroke-width="4" stroke-linecap="round" opacity=".7"/></svg>`; },
    tomato: () => { const a = 'rcg' + gid++; return `<svg viewBox="0 0 100 100"><defs>
      <radialGradient id="${a}" cx=".36" cy=".34" r=".75"><stop offset="0" stop-color="#ff8a66"/><stop offset=".45" stop-color="#e0472f"/><stop offset="1" stop-color="#9c2516"/></radialGradient></defs>
      <path d="M50 22 C74 20 92 36 90 58 C88 80 70 92 50 92 C30 92 12 80 10 58 C8 36 26 20 50 22Z" fill="url(#${a})"/>
      <path d="M50 24 C46 40 46 60 50 90 M34 27 C26 44 26 66 34 86 M66 27 C74 44 74 66 66 86" stroke="#b4301e" stroke-width="2" fill="none" opacity=".35"/>
      <ellipse cx="34" cy="42" rx="9" ry="6" fill="#fff" opacity=".45" transform="rotate(-30 34 42)"/>
      <path d="M50 28 L40 16 L48 22 L44 10 L52 21 L60 12 L56 23 L66 18 L56 28 Z" fill="#4f8a32" stroke="#4f8a32" stroke-width="3" stroke-linejoin="round"/>
      <path d="M50 22 C50 14 52 8 56 4" stroke="#3e6627" stroke-width="5" stroke-linecap="round" fill="none"/></svg>`; },
    garlic: () => { const a = 'rcg' + gid++; return `<svg viewBox="0 0 100 110"><defs>
      <radialGradient id="${a}" cx=".38" cy=".45" r=".7"><stop offset="0" stop-color="#fffdf6"/><stop offset=".6" stop-color="#f1e6d2"/><stop offset="1" stop-color="#cdb8a0"/></radialGradient></defs>
      <path d="M50 8 C54 20 62 26 74 34 C92 46 94 74 78 90 C66 101 34 101 22 90 C6 74 8 46 26 34 C38 26 46 20 50 8Z" fill="url(#${a})"/>
      <path d="M50 22 C44 44 42 70 46 98 M50 22 C58 44 60 70 56 98 M36 34 C24 50 22 74 30 94 M64 34 C76 50 78 74 70 94" stroke="#c9a0b8" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".8"/>
      <ellipse cx="34" cy="56" rx="6" ry="12" fill="#fff" opacity=".6" transform="rotate(12 34 56)"/>
      <path d="M40 100 l-3 6 M50 101 l0 7 M60 100 l3 6" stroke="#b49a7c" stroke-width="2.5" stroke-linecap="round"/></svg>`; },
    croissant: () => { const a = 'rcg' + gid++; const seg = [[22, 58, 12, 16, -40], [40, 44, 16, 20, -20], [62, 38, 20, 23, 0], [84, 44, 16, 20, 20], [102, 58, 12, 16, 40]];
      return `<svg viewBox="0 0 124 90"><defs>
      <radialGradient id="${a}" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#f8cf7e"/><stop offset=".55" stop-color="#df9a42"/><stop offset="1" stop-color="#a65d22"/></radialGradient></defs>
      ${[0, 4, 1, 3, 2].map(i => { const [x, y, rx, ry, r] = seg[i]; return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${a})" stroke="#9a5420" stroke-width="2" transform="rotate(${r} ${x} ${y})"/>
        <ellipse cx="${x - rx * .2}" cy="${y - ry * .45}" rx="${rx * .45}" ry="${ry * .22}" fill="#fde3b0" opacity=".55" transform="rotate(${r} ${x} ${y})"/>`; }).join('')}</svg>`; },
    herbs: () => { const a = 'rcg' + gid++; const leaf = (x, y, r, s) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 0 C10 -12 30 -14 42 0 C30 14 10 12 0 0Z" fill="url(#${a})"/><path d="M2 0 C14 -1 28 -1 38 0" stroke="#bfe08a" stroke-width="2" fill="none" stroke-linecap="round"/></g>`;
      return `<svg viewBox="0 0 100 120"><defs>
      <linearGradient id="${a}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8cc157"/><stop offset="1" stop-color="#3e6627"/></linearGradient></defs>
      <path d="M48 116 C46 90 50 60 56 18" stroke="#4d7a2e" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      ${leaf(50, 92, -150, 0.9)}${leaf(49, 80, -28, 0.95)}${leaf(52, 60, -158, 0.85)}${leaf(52, 48, -32, 0.85)}${leaf(55, 30, -120, 0.7)}${leaf(56, 22, -62, 0.6)}</svg>`; },
  };

  const RAT = `<svg viewBox="0 0 160 110" aria-hidden="true"><defs><radialGradient id="rcrat" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#d9cdb8"/></radialGradient></defs>
    <ellipse cx="80" cy="102" rx="60" ry="7" fill="rgba(90,45,20,.22)"/>
    <path d="M30 86 C6 84 4 62 18 62 C28 62 26 76 40 78" fill="none" stroke="#f49aa6" stroke-width="6" stroke-linecap="round"/>
    <ellipse cx="74" cy="72" rx="44" ry="28" fill="url(#rcrat)"/><path d="M100 54 C120 46 146 60 150 74 C138 82 116 84 102 78 Z" fill="url(#rcrat)"/>
    <circle cx="104" cy="44" r="15" fill="#f6f1e8"/><circle cx="104" cy="44" r="9" fill="#f49aa6"/><circle cx="150" cy="73" r="5.5" fill="#f49aa6"/>
    <circle cx="126" cy="62" r="4.5" fill="#b0153a"/><circle cx="127.5" cy="60.5" r="1.4" fill="#fff"/>
    <path d="M58 98 l-3 6 M92 98 l3 6" stroke="#f49aa6" stroke-width="6" stroke-linecap="round"/></svg>`;

  // ---------- DOM ----------
  const el = (tag, cls, html) => { const e = d.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  // landing
  const title = el('div', 'rc-screen rc-title');
  const scene = el('div', 'rc-scene'); title.appendChild(scene);           // dark kitchen backdrop; the 3D canvas goes in here
  const glc = el('canvas', 'rc-gl3d'); scene.appendChild(glc);
  // [kind, left%, top%, width (in --rc-s), rotation, duration]: a few pieces, at the edges
  const PLACES = [['baguette', -9, 4, 7, -18, 7], ['croissant', 80, 3, 4.6, 12, 7.5], ['herbs', -2, 58, 3.4, -20, 6.2], ['garlic', 87, 60, 3.2, 12, 6.5]];
  PLACES.forEach(([k, x, y, w, r, dur], i) => { const f = el('div', 'rc-food', FOOD[k]()); f.style.left = x + '%'; f.style.top = y + '%';
    f.style.setProperty('--w', w); f.style.setProperty('--r', r + 'deg'); f.style.setProperty('--d', dur + 's'); f.style.setProperty('--dl', (-i * 1.3) + 's'); scene.appendChild(f); });
  scene.appendChild(el('div', 'rc-vig'));
  const tcol = el('div', 'rc-col'); title.appendChild(tcol);
  tcol.appendChild(el('div', 'rc-logo', `<h1 class="rc-rats">Rats</h1><span class="rc-carte">à la Carte</span>`));
  tcol.appendChild(el('div', 'rc-twist', `<b>Twist</b><span>the chef is on your side · cats hunt you</span>`));
  const stage = el('div', 'rc-stage', `<div class="rc-svgrat">${RAT}</div>`); tcol.appendChild(stage);   // layout slot the 3D rat is framed into
  tcol.appendChild(el('div', 'rc-how', `Drag to run · tap <b>JUMP</b> · crew of 5 · grab cheese · 60 s`));
  const tslot = el('div', 'rc-slot'); tcol.appendChild(tslot);
  d.body.appendChild(title);

  // game over
  const over = el('div', 'rc-screen rc-over'); over.appendChild(el('div', 'rc-bg'));
  const ocol = el('div', 'rc-col'); over.appendChild(ocol);
  const head = el('div', 'rc-head', `<h2 class="rc-so">Service over</h2><div class="rc-verdict"></div>`); ocol.appendChild(head);
  const bill = el('div', 'rc-bill'); ocol.appendChild(bill);
  const side = el('div', 'rc-side'); ocol.appendChild(side);
  side.appendChild(el('div', 'rc-hint', 'Tap anywhere for another course'));
  const oslot = el('div', 'rc-slot'); side.appendChild(oslot);
  d.body.appendChild(over);
  const whoT = el('div', 'rc-who'), whoO = el('div', 'rc-who'); title.appendChild(whoT); over.appendChild(whoO);

  const modesEl = d.getElementById('modes'), shareBtn = d.getElementById('share'), muteBtn = d.getElementById('mute');
  if (muteBtn) muteBtn.classList.add('rc-mute');

  // ---------- 3D landing scene (second small renderer, full screen behind the copy; only runs while the landing shows) ----------
  // Wooden counter + cutting board + clay cheese and tomato + the game's real rat, all in W3 clay, own dark-kitchen fog,
  // slow camera sway, framed so the rat sits in the .rc-stage slot.
  const R3 = { st: 'wait', px: 0, py: 0 };
  addEventListener('pointermove', e => { R3.px = e.clientX / innerWidth * 2 - 1; R3.py = e.clientY / innerHeight * 2 - 1; R3.lastMove = performance.now(); }, { passive: true });
  addEventListener('pointerdown', e => { R3.px = e.clientX / innerWidth * 2 - 1; R3.lastMove = performance.now(); if (R3.rat && !R3.air) R3.vy = 4.2; }, { passive: true });
  const w3 = () => window.W3 || (window.__game && window.__game.W3) || (typeof W3 !== 'undefined' ? W3 : null);   // eslint-disable-line no-undef
  const FOG = [0.17, 0.095, 0.06];                              // matches the CSS backdrop at the horizon
  function radialTex(T, stops) { const c = d.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach(([o, col]) => gr.addColorStop(o, col)); x.fillStyle = gr; x.beginPath(); x.arc(64, 64, 63, 0, 7); x.fill();
    const tx = new T.CanvasTexture(c); tx.premultiplyAlpha = false; return tx; }
  function rat3dInit() {
    const W = w3();
    if (!W || !window.RATS || W.failed) { if (performance.now() > 8000 || (W && W.failed) || !window.RATS) R3.st = 'svg'; return; }
    if (!W.ok) return;
    try {
      const T = W.THREE;
      const ren = new T.WebGLRenderer({ canvas: glc, alpha: true, antialias: (devicePixelRatio || 1) < 2, powerPreference: 'low-power', stencil: false });
      ren.outputColorSpace = T.LinearSRGBColorSpace; ren.setClearColor(0x000000, 0);
      const sc = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 60);
      const own = mat => { const u = mat.uniforms; u.uFogN = { value: 2.6 }; u.uFogF = { value: 7.5 }; u.uFocus = { value: new T.Vector3(0, 0, 0) };
        u.uFogCol = { value: new T.Vector3(...FOG) }; return mat; };
      const mesh = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, own(mat)); m.position.set(x, y, z); sc.add(m); return m; };
      // counter top (wood grain via clay strata), its front edge, a cutting board under the rat
      mesh(W.geo.rbox(9, 0.5, 7, 0.14, 3), W.mat.clay('#7a4b2a', { boil: 0, strata: 6, scale: 4 }), 0, -0.25, -1.6);
      mesh(W.geo.rbox(2.3, 0.1, 1.6, 0.06, 3), W.mat.clay('#c08a55', { boil: 0, strata: 4, scale: 2 }), 0, 0.05, 0.05);
      // cheese wedge: extruded triangle with bevel, holes as dark dimples
      const tri = new T.Shape(); tri.moveTo(-0.45, 0); tri.lineTo(0.45, 0); tri.lineTo(0.3, 0.42); tri.closePath();
      const cheeseG = new T.ExtrudeGeometry(tri, { depth: 0.36, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 4 }); cheeseG.translate(0, 0.05, -0.18);
      const cheese = mesh(cheeseG, W.mat.clay('#f4c24a', { boil: 0, lump: 0.02 }), -1.2, 0, -0.85); cheese.rotation.y = 0.35;
      const holeM = own(W.mat.clay('#b97a1c', { boil: 0 }));
      [[-0.17, 0.15, 0.062], [0.1, 0.24, 0.045], [0.02, 0.09, 0.04], [-0.33, 0.08, 0.035]].forEach(([x, y, r]) => { const h = new T.Mesh(new T.CircleGeometry(r, 14), holeM); h.position.set(x, y, 0.236); cheese.add(h); });
      // tomato with a green calyx
      const tom = mesh(new T.SphereGeometry(0.3, 24, 16), W.mat.clay('#d9442e', { boil: 0, lump: 0.03 }), 1.15, 0.27, -0.75); tom.scale.set(1, 0.86, 1);
      const cal = new T.Mesh(new T.CylinderGeometry(0.13, 0.02, 0.05, 5), own(W.mat.clay('#4f8a32', { boil: 0 }))); cal.position.y = 0.3; tom.add(cal);
      const stem = new T.Mesh(new T.CylinderGeometry(0.02, 0.025, 0.12, 6), own(W.mat.clay('#3e6627', { boil: 0 }))); stem.position.y = 0.37; tom.add(stem);
      // a few crumbs for scale
      [[-0.55, 0.85, 0.035], [0.4, -0.75, 0.03], [-0.9, 0.35, 0.025]].forEach(([x, z, r]) => mesh(new T.SphereGeometry(r, 8, 6), W.mat.clay('#d9a066', { boil: 0 }), x, 0.1 + r * 0.5, z));
      // rat: variant 2 'Cocoa' (chocolate clay, red neckerchief)
      const g = RATS.build(W, (window.__game && window.__game.skin) || 0, { scale: 1 }); own(g.userData.mat); sc.add(g);
      // warm light pool on the counter + soft contact shadows (rat, cheese, tomato)
      const pool = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: radialTex(T, [[0, 'rgba(255,190,120,.32)'], [0.5, 'rgba(255,170,100,.1)'], [1, 'rgba(255,170,100,0)']]),
        transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.105, 0); pool.scale.set(4.2, 3.4, 1); sc.add(pool);
      const shTex = radialTex(T, [[0, 'rgba(40,18,8,.75)'], [0.5, 'rgba(40,18,8,.4)'], [1, 'rgba(40,18,8,0)']]);
      const blob = (x, z, sx, sz, y = 0.106) => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.scale.set(sx, sz, 1); sc.add(m); return m; };
      blob(-1.2, -0.8, 1.2, 0.8, 0.004); blob(1.15, -0.72, 0.9, 0.7, 0.004);
      const shadow = blob(0, 0, 1.25, 0.9, 0.107);
      Object.assign(R3, { st: 'gl', T, ren, sc, cam, g, shadow, y: 0, vy: 0, air: false, hopT: 2.5, dir: 1.2, w: 0, h: 0, t0: performance.now(), last: performance.now() });
      R3.rat = g;
      window.__homeRat = i => { const o = R3.g, n = RATS.build(W, i, { scale: 1 }); own(n.userData.mat); n.position.copy(o.position); n.rotation.copy(o.rotation); n.scale.copy(o.scale); sc.remove(o); sc.add(n); R3.g = R3.rat = n; };
    } catch (e) { console.warn('ui.js: 3D landing failed, using SVG', e); R3.st = 'svg'; }
  }
  function rat3dFrame(now) {
    if (R3.st === 'wait') rat3dInit();
    if (R3.st !== 'gl') return;
    const { ren, cam, g, shadow } = R3, dt = Math.min(0.05, (now - R3.last) / 1000); R3.last = now;
    const W = innerWidth, H = innerHeight, sr = stage.getBoundingClientRect(); if (!sr.width || !sr.height) return;
    const key = [W, H, sr.left | 0, sr.top | 0, sr.width | 0, sr.height | 0].join();
    if (key !== R3.key) {                                       // frame the rat into the .rc-stage slot of a full-screen render
      R3.key = key; ren.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); ren.setSize(W, H, false);
      cam.aspect = W / H; const tn = Math.tan(cam.fov * Math.PI / 360);
      R3.dist = Math.max(1.3 * H / (sr.height * 2 * tn), 1.45 * H / (sr.width * 2 * tn));
      const dx = sr.left + sr.width / 2 - W / 2, dy = sr.top + sr.height / 2 - H / 2;
      cam.setViewOffset(W, H, -dx, -dy, W, H);
    }
    // slow camera sway around the rat
    const tt = (now - R3.t0) / 1000, yaw = 0.32 * Math.sin(tt / 6), dist = R3.dist * (1 + 0.03 * Math.sin(tt / 4.3));
    cam.position.set(Math.sin(yaw) * dist, 0.62 + dist * 0.34, Math.cos(yaw) * dist); cam.lookAt(0, 0.62, 0); cam.updateProjectionMatrix();
    // hop now and then
    R3.hopT -= dt; if (R3.hopT < 0 && !R3.air) { R3.vy = 3.8; R3.hopT = 2.2 + Math.random() * 2.5; }
    if (R3.vy > 0 && !R3.air) R3.air = true;
    if (R3.air) { R3.vy -= 14 * dt; R3.y += R3.vy * dt; if (R3.y <= 0) { R3.y = 0; R3.vy = 0; R3.air = false; } }
    // face the camera, turn toward the pointer, look around when it's idle (dir = atan2(vz, vx); +pi/2 faces +z)
    const idle = !R3.lastMove || now - R3.lastMove > 2500, face = Math.atan2(Math.cos(yaw), Math.sin(yaw));
    const want = face + (idle ? 0.55 * Math.sin((now - R3.t0) / 1700) - 0.25 : -R3.px * 1.0);
    R3.dir += (want - R3.dir) * (1 - Math.exp(-dt * 5));
    g.position.set(0, 0.1 + R3.y, 0); g.rotation.y = -R3.dir;
    const sv = RATS.shadow; RATS.shadow = false;                // keep our rat's blob shadow out of the game world
    RATS.pose(g, { t: now / 1000, speed: 0, air: R3.air, vy: R3.vy, dead: false, dir: R3.dir });
    RATS.shadow = sv;
    const k = 1 / (1 + R3.y * 1.2); shadow.scale.set(1.25 * k, 0.9 * k, 1); shadow.material.opacity = k;
    ren.render(R3.sc, cam);
    if (!title.classList.contains('rc-has3d')) title.classList.add('rc-has3d');
  }

  // ---------- result ----------
  const HOW = {   // hazard ids or words -> menu-style cause of death; unknown strings are shown as given
    knife: 'Julienned by a knife', knives: 'Julienned by a knife', pin: 'Flattened by the rolling pin', rollingpin: 'Flattened by the rolling pin',
    'rolling pin': 'Flattened by the rolling pin', soup: 'Drowned in the soup', pan: 'Flipped by the frying pan', fryingpan: 'Flipped by the frying pan',
    'frying pan': 'Flipped by the frying pan', trap: 'Snapped in a mousetrap', mousetrap: 'Snapped in a mousetrap', burner: 'Flambéed on the burner', fire: 'Flambéed on the burner',
    fall: 'Fell off the counter', edge: 'Fell off the counter',
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
  const DUR = 30;
  function result(g) {
    const r = g.result || {}, ps = g.players || [], me = ps.find(p => !p.remote) || ps[0] || {};
    const t = typeof g.t === 'number' ? g.t : 0;
    const score = r.score != null ? r.score : (me.score || 0);
    const won = r.won != null ? !!r.won : (me.alive === true || t >= DUR);
    let place = r.place, of = r.of;
    if (place == null && ps.length > 1) { const s = [...ps].sort((a, b) => (b.score || 0) - (a.score || 0)); place = s.indexOf(me) + 1; of = ps.length; }
    const how = r.how ? (HOW[String(r.how).toLowerCase()] || String(r.how)) : null;
    const best = r.best;
    const newBest = r.newBest != null ? !!r.newBest : (best != null && score > 0 && score >= best);
    return { won, how, place, of, score, best, newBest, t: Math.min(DUR, t) };
  }
  function renderOver(g) {
    const R = result(g);
    over.classList.toggle('rc-won', R.won);
    head.querySelector('.rc-verdict').textContent = R.won ? 'You survived the chef!' : (R.how || 'The chef got you');
    const row = (a, b) => `<div class="rc-row"><span>${a}</span><i></i><b>${b}</b></div>`;
    bill.innerHTML = `<h3>L'addition</h3>`
      + row('Survived', R.t.toFixed(1) + ' s')
      + (R.place ? row('Place', `${ord(R.place)} of ${R.of}`) : '')
      + `<div class="rc-rule"></div><div class="rc-row rc-total"><span>Total</span><i></i><b>${esc(R.score)}</b></div>`
      + `<div class="rc-stamp">${R.newBest ? 'New best' : R.won ? 'Survived' : 'Served'}</div>`;
  }

  // ---------- state loop ----------
  let last = null, since = 0, sig = '';
  function home(node, slot, first) { if (node && node.parentNode !== slot) first ? slot.insertBefore(node, slot.firstChild) : slot.appendChild(node); }
  function frame(now) {
    requestAnimationFrame(frame);
    const g = window.__game; if (!g) return;
    let s = g.state;
    // race countdown runs in 'title' with #modes hidden: get out of the way so the canvas countdown shows
    if (s === 'title' && modesEl && modesEl.hidden && modesEl.children.length > 1) s = 'lobby';
    if (s !== last) {
      last = s; since = now;
      title.classList.toggle('rc-on', s === 'title');
      over.classList.toggle('rc-on', s === 'over');
      over.classList.remove('rc-ready');
      if (s === 'title') home(modesEl, tslot, true);
      if (s === 'over') { home(shareBtn, oslot); home(modesEl, oslot); renderOver(g); sig = JSON.stringify(g.result || null); }
    }
    const who = typeof g.who === 'string' ? g.who : '';   // optional: 'You are ZOP · 12 playing now'
    if (whoT.textContent !== who) { whoT.textContent = who; whoO.textContent = who; }
    if (s === 'title') rat3dFrame(now);                    // the 3D rat renders only while the landing is up
    if (s === 'over') {
      if (now - since > 500) over.classList.add('rc-ready');
      const k = JSON.stringify(g.result || null); if (k !== sig) { sig = k; renderOver(g); }   // result may land a frame after 'over'
    }
  }
  requestAnimationFrame(frame);
})();

// ---- home extras: pick your name + rat colour, top-5 leaderboard; Home button on the results ----
(function () {
  const d = document, g = () => window.__game;
  const css = d.createElement('style'); css.textContent = `
  .rc-pick{display:flex;flex-direction:column;align-items:center;gap:8px;margin:6px 0;pointer-events:auto}
  .rc-pick input{font:900 18px Nunito,system-ui;text-align:center;width:180px;padding:8px 12px;border-radius:999px;border:2px solid #f3e3c3;background:#fff8ea;color:#3a1f10;text-transform:uppercase;outline:none}
  .rc-sw{display:flex;gap:7px;flex-wrap:wrap;justify-content:center;max-width:300px}
  .rc-sw button{width:28px;height:28px;border-radius:50%;border:3px solid rgba(255,255,255,.35);cursor:pointer;padding:0;box-shadow:0 3px 0 rgba(0,0,0,.35)}
  .rc-sw button.on{border-color:#ffd34d;transform:scale(1.18)}
  .rc-lb{position:fixed;right:12px;top:58px;z-index:6;background:rgba(28,14,8,.78);color:#fff3dc;border:1px solid rgba(255,220,160,.35);border-radius:14px;padding:8px 12px;font:800 12px/1.5 Nunito,system-ui;min-width:120px;pointer-events:none}
  .rc-lb h4{margin:0 0 2px;font:900 13px Fraunces,Georgia,serif;color:#ffd34d}
  .rc-lb div{display:flex;justify-content:space-between;gap:10px}
  .rc-homeb{font:900 17px Nunito,system-ui;padding:12px 22px;border-radius:999px;border:2px solid #f3e3c3;background:#fff8ea;color:#3a1f10;cursor:pointer;box-shadow:0 4px 0 rgba(0,0,0,.3);margin-top:8px;pointer-events:auto}
  @media (max-width:420px){.rc-lb{top:calc(8px + env(safe-area-inset-top));left:8px;right:auto;min-width:0;padding:5px 8px;font-size:10px;line-height:1.35}.rc-lb h4{font-size:11px}}`;
  d.head.appendChild(css);
  const stop = e => e.stopPropagation();
  function build() {
    const how = d.querySelector('.rc-how'); if (!how || !g() || !g().setName) return setTimeout(build, 300);
    const pick = d.createElement('div'); pick.className = 'rc-pick';
    const inp = d.createElement('input'); inp.maxLength = 10; inp.placeholder = 'YOUR NAME'; inp.value = g().name || ''; inp.setAttribute('aria-label', 'Your name');
    inp.addEventListener('change', () => { inp.value = g().setName(inp.value); });
    const sw = d.createElement('div'); sw.className = 'rc-sw';
    const cols = (window.RATS && RATS.cols) || ['#9b8a7a'];
    cols.forEach((c, i) => { const b = d.createElement('button'); b.style.background = c; b.setAttribute('aria-label', 'Rat colour ' + ((window.RATS && RATS.names[i]) || i));
      if (i === g().skin) b.classList.add('on');
      b.addEventListener('click', e => { e.stopPropagation(); g().setSkin(i); if (window.__homeRat) window.__homeRat(i); sw.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
      sw.appendChild(b); });
    pick.append(inp, sw);
    for (const ev of ['pointerdown', 'pointerup', 'click', 'touchstart', 'keydown', 'keyup']) pick.addEventListener(ev, stop);
    how.parentNode.insertBefore(pick, how);
    const lb = d.createElement('div'); lb.className = 'rc-lb'; d.body.appendChild(lb);
    const home = d.createElement('button'); home.className = 'rc-homeb'; home.textContent = '🏠 Home';
    for (const ev of ['pointerdown', 'pointerup', 'touchstart']) home.addEventListener(ev, stop);
    home.addEventListener('click', e => { e.stopPropagation(); g().home(); });
    setInterval(() => {
      const s = g().state, top = (g().top || []).slice(0, 5);
      lb.style.display = s === 'title' ? '' : 'none';
      lb.innerHTML = '<h4>🏆 Top crews</h4>' + (top.length ? '' : '<div>be the first!</div>') + top.map((r, i) => `<div><span>${i + 1}. ${String(r.name || '???').replace(/[<>&]/g, '')}</span><b>${r.score | 0}</b></div>`).join('');
      const slot = d.querySelector('.rc-over.rc-on .rc-slot, .rc-on .rc-oslot') || (s === 'over' && d.getElementById('modes') && d.getElementById('modes').parentNode);
      if (s === 'over' && slot && home.parentNode !== slot) slot.appendChild(home);
      if (s !== 'over' && home.parentNode) home.remove();
    }, 300);
  }
  build();
})();
