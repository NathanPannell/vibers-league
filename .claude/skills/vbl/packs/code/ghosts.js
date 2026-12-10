// ---- PACK: ghosts (replays + death spots + live presence + live leaderboard + projector view) ----
// The GAME section must define:
//   ghostPos(p)    → [x, y, s]  the player's WORLD position (any units, ±3000) and a small int state (pose, gravity…)
//   toScreen(x, y) → [sx, sy] on screen, or null when off-screen
// Optional: drawGhost(g, sx, sy, alpha) and drawBody(b, sx, sy) to draw them in the game's own art style.
// Solo runs all use today's ROOM SEED, so every player gets the same course and replays line up.
// Use rng() for everything in the world; Math.random only for cosmetics (particles, shake).
const GH = (() => {
  const API = '/api/ghosts', HZ = 6, LIVE_MS = 500, screen = new URLSearchParams(location.search).has('screen');
  const day = new Date().toISOString().slice(0, 10);
  let h = 2166136261; for(const c of THEME.key + day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const ROOM_SEED = h | 0;
  const me = Math.random().toString(36).slice(2, 10);
  const SYL = ['ZO','KA','MI','RU','BE','TO','NI','LA','VO','PE','JU','SA'];
  let name = store.get('initials', '') || store.get('ghostName', '');
  if(!name){ name = (SYL[Math.random()*12|0] + SYL[Math.random()*12|0][0]); store.set('ghostName', name); }
  let ghosts = [], bodies = [], top = [], playing = 0, live = new Map(), rec = [], recT = 0, liveT = 0, sending = false, posted = false, rank = 0, online = false;

  // same course for everyone in solo
  const solo = MODES.find(m => m.id === 'solo');
  if(solo){ solo.onPick = id => start(id, ROOM_SEED); solo.onRestart = id => start(id, ROOM_SEED); }
  const soloRun = () => players.length === 1 && !players[0].remote;

  async function api(op, body){
    try {
      const r = await fetch(`${API}?op=${op}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
      if(!r.ok) throw 0; online = true; return await r.json();
    } catch { online = false; return null; }
  }
  async function loadRuns(){
    const j = await api('runs'); if(!j) return;
    top = j.top; playing = j.playing;
    ghosts = j.ghosts.filter(g => Array.isArray(g.path) && g.path.length >= 3);
    bodies = ghosts.map(g => { const p = g.path, n = p.length - 3; return { name: g.name, x: p[n] / 10, y: p[n + 1] / 10, s: p[n + 2] }; });
  }
  function merge(rows){
    const now = performance.now(), seen = new Set();
    for(const r of rows){
      seen.add(r.id); const o = live.get(r.id);
      if(o){ const dtr = Math.max(0.05, (now - o.at) / 1000); o.vx = (r.x - o.tx) / dtr; o.vy = (r.y - o.ty) / dtr; Object.assign(o, { tx: r.x, ty: r.y, s: r.s, score: r.score, name: r.name, at: now }); }
      else live.set(r.id, { ...r, tx: r.x, ty: r.y, vx: 0, vy: 0, at: now });
    }
    for(const k of live.keys()) if(!seen.has(k)) live.delete(k);
  }
  async function tickLive(){
    if(sending) return; sending = true;
    let j;
    if(screen) j = await api('live');
    else if(state === 'play' && soloRun() && players[0].alive){
      const [x, y, s] = GAME.ghostPos(players[0]);
      j = await api('live', { id: me, name, x, y, s, score: players[0].score });
    }
    if(j) merge(j.live);
    sending = false;
  }

  on('start', () => { rec = []; recT = 0; posted = false; rank = 0; live.clear(); });
  on('update', dt => {
    if(!soloRun()) return;
    const p = players[0];
    if(p.alive){ recT += dt; while(recT >= 1 / HZ && rec.length < 5997){ recT -= 1 / HZ; const [x, y, s] = GAME.ghostPos(p); rec.push(Math.round(x * 10), Math.round(y * 10), s | 0); } }
    liveT += dt; if(liveT * 1000 >= LIVE_MS){ liveT = 0; tickLive(); }
    for(const o of live.values()){ const age = Math.min(0.6, (performance.now() - o.at) / 1000), k = Math.min(1, dt * 10);
      const gx = o.tx + o.vx * age, gy = o.ty + o.vy * age; o.x += (gx - o.x) * k; o.y += (gy - o.y) * k; }
  });
  on('over', async () => {
    if(!soloRun() || posted) return; posted = true;
    const p = players[0], [x, y, s] = GAME.ghostPos(p);
    rec.push(Math.round(x * 10), Math.round(y * 10), s | 0);
    const j = await api('run', { name, score: p.score, t: Math.max(1, t), mode: 'solo', path: rec });
    if(j) rank = j.rank;
    loadRuns();
  });

  let tags = [];                                  // name tags drawn this frame: skip any that would overlap (stacked ghosts)
  function tag(str, x, y, col, a){ const w = U * 7, hh = U * 2.6;
    if(tags.some(r => Math.abs(r[0] - x) < w && Math.abs(r[1] - y) < hh)) return; tags.push([x, y]); ctx.globalAlpha = a; text(str, x, y, Math.max(10, U * 2), col, 800); ctx.globalAlpha = 1; }
  function drawGhost(g, x, y, a, col){
    const pt = GAME.toScreen(x, y); if(!pt) return;
    if(GAME.drawGhost) GAME.drawGhost(g, pt[0], pt[1], a);
    else { ctx.globalAlpha = a; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(pt[0], pt[1], U * 2.4, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    tag(g.name, pt[0], pt[1] - U * 4.6, col, Math.min(1, a + 0.35));
  }
  on('draw', ({ big, mid, small }) => {
    if(screen) return drawScreen(big, mid, small);
    if(state === 'title'){
      text(`You are ${name}` + (online ? ` · ${playing} playing now` : ''), CX, H - small * 4.6, small, 'rgba(255,255,255,.75)', 700);
      return;
    }
    if(!soloRun()) return;
    tags = [];
    // live players first, so their tags win
    for(const o of live.values()) drawGhost(o, o.x, o.y, 0.6, THEME.accent);
    // death spots of the replayed runs
    for(const b of bodies){ const pt = GAME.toScreen(b.x, b.y); if(!pt) continue;
      if(GAME.drawBody) GAME.drawBody(b, pt[0], pt[1]);
      else { ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = U * 0.6; const r = U * 1.6;
        ctx.beginPath(); ctx.moveTo(pt[0] - r, pt[1] - r); ctx.lineTo(pt[0] + r, pt[1] + r); ctx.moveTo(pt[0] + r, pt[1] - r); ctx.lineTo(pt[0] - r, pt[1] + r); ctx.stroke(); }
      tag(b.name, pt[0], pt[1] + U * 3.2, 'rgba(255,255,255,.6)', 0.6); }
    // replays, time-aligned with this run
    const i = Math.floor(t * HZ), f = t * HZ - i;
    for(const g of ghosts){ const p = g.path, k = i * 3; if(k + 5 >= p.length) continue;
      drawGhost(g, (p[k] + (p[k + 3] - p[k]) * f) / 10, (p[k + 1] + (p[k + 4] - p[k + 1]) * f) / 10, 0.3, '#c9d3ff'); }
    // live leaderboard, top right
    if(state === 'play' && live.size){
      const rows = [...live.values(), { name: name + ' (you)', score: players[0].score, you: 1 }].sort((a, b) => b.score - a.score).slice(0, 5);
      const x = W - small * 0.8, y0 = Math.max(70, U * 11);
      text(`LIVE · ${live.size + 1}`, x, y0, small * 0.9, THEME.accent, 800, 'right');
      rows.forEach((r, n) => text(`${r.name}  ${r.score}`, x, y0 + (n + 1) * small * 1.25, small * 0.9, r.you ? THEME.accent : 'rgba(255,255,255,.8)', 700, 'right'));
    }
    if(state === 'over' && rank) text(`#${rank} in the room today`, CX, CY + mid * 3, mid, THEME.accent, 800);
  });

  // projector view: ?screen=1
  function drawScreen(big, mid, small){
    ctx.fillStyle = THEME.bg; ctx.fillRect(0, 0, W, H);
    const s = Math.min(W / 60, H / 40);
    text(THEME.name, CX, s * 4, s * 3.2, THEME.fg, 900);
    text(`Scan the QR or open ${location.host}`, CX, s * 7.4, s * 1.3, '#cfe', 600);
    const col = (title, rows, x, accent) => {
      text(title, x, s * 11, s * 1.6, accent, 900);
      rows.slice(0, 10).forEach((r, n) => text(`${n + 1}. ${r.name}   ${r.score}`, x, s * 14 + n * s * 2.3, s * 1.5, n === 0 ? THEME.accent : '#fff', 700));
      if(!rows.length) text('…waiting for players', x, s * 14, s * 1.3, 'rgba(255,255,255,.5)', 600);
    };
    col(`PLAYING NOW · ${live.size}`, [...live.values()].sort((a, b) => b.score - a.score), W * 0.3, THEME.players[1]);
    col('TOP TODAY', top, W * 0.7, THEME.accent);
    text(`${ghosts.length ? bodies.length + ' recent runs ended · ' : ''}updates live`, CX, H - s * 2, s * 1.1, 'rgba(255,255,255,.5)', 600);
  }
  if(screen){
    inputLock = true; for(const el of [modesEl, shareBtn, muteBtn]) el.style.display = 'none';
    setInterval(tickLive, 1000); setInterval(loadRuns, 5000);
  }
  loadRuns();
  return { get name(){ return name; }, set name(v){ name = String(v).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || name; store.set('ghostName', name); },
           get live(){ return live; }, get ghosts(){ return ghosts; }, get online(){ return online; }, ROOM_SEED, reload: loadRuns };
})();
window.__gh = GH;   // test hook
