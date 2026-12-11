// ---- PACK: ghosts v2 (replays + death spots + live presence + lobby count + race matchmaking + live board + projector) ----
// The GAME section must define:
//   ghostPos(p)    → [x, y, s]  the player's WORLD position (any units, ±3000) and a small int state (pose, gravity…)
//   toScreen(x, y) → [sx, sy] on screen, or null when off-screen
// Optional: drawGhost(g, sx, sy, alpha) and drawBody(b, sx, sy) to draw them in the game's own art style.
// Every run (solo or race) uses today's ROOM SEED, so everyone gets the same course and replays line up.
// Use rng() for everything in the world; Math.random only for cosmetics (particles, shake).
//
// Smoothness: nobody is drawn from "the latest packet". Senders stamp samples (12 Hz) with a shared server clock
// and post them in batches; receivers keep a buffer per player and draw it DELAY ms in the past, interpolating
// between real samples (Catmull-Rom), so movement is as smooth as the sender's own. Replays use the same spline.
// Matchmaking: the clock is the matchmaker. Races start every 10 s for whoever is queued; "1 Player" joins a
// race automatically when someone is already waiting, otherwise it starts at once against the ghosts.
const GH = (() => {
  const API = '/api/ghosts', HZ = 12, POST_MS = 400, SLOT_MS = 10000, screen = new URLSearchParams(location.search).has('screen');
  const day = new Date().toISOString().slice(0, 10);
  let h = 2166136261; for(const c of THEME.key + day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const ROOM_SEED = h | 0;
  const me = Math.random().toString(36).slice(2, 10);
  const SYL = ['ZO','KA','MI','RU','BE','TO','NI','LA','VO','PE','JU','SA'];
  let name = store.get('initials', '') || store.get('ghostName', '');
  if(!name){ name = (SYL[Math.random()*12|0] + SYL[Math.random()*12|0][0]); store.set('ghostName', name); }
  let ghosts = [], bodies = [], top = [], online = false, rank = 0, posted = false;
  let lobby = { playing: 0, waiting: 0 }, room = 'solo', race = null;          // race: { slot, racers[] } while queued
  let rec = [], recT = 0, trail = [], sampT = 0, postT = 0, sending = false, deadPosts = 0;
  const live = new Map();                                                        // id → { name, score, st, buf: [[ts,x,y,s]…], x, y, s }
  let delay = 700, clockOff = 0, bestRtt = 1e9;
  const sNow = () => Date.now() + clockOff;                                       // shared server clock (ms)

  // ---- modes: 1 Player (auto-matchmakes) and Race (wait for the next start) ----
  const solo = MODES.find(m => m.id === 'solo');
  const raceMode = { id: 'race', label: 'Race', sub: 'live · every 10 s', players: 1, onPick: () => queue(), onRestart: () => queue() };
  if(solo){
    solo.sub = solo.sub || 'vs ghosts';
    solo.onPick = id => (lobby.waiting > 0 && online ? queue() : go(id));
    solo.onRestart = id => go(id);
    MODES.splice(MODES.indexOf(solo) + 1, 0, raceMode);
  }
  const go = (id, r = 'solo') => { room = r; start(id, ROOM_SEED); };
  const soloRun = () => players.length === 1 && !players[0].remote;

  async function api(op, body){
    const t0 = Date.now();
    try {
      const r = await fetch(`${API}?op=${op}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
      if(!r.ok) throw 0; online = true; const j = await r.json();
      const rtt = Date.now() - t0;                                                // clock sync from the fastest round trip
      if(j.now && body && rtt < bestRtt + 30){ bestRtt = Math.min(bestRtt, rtt); clockOff = j.now - (t0 + rtt / 2); }
      return j;
    } catch { online = false; return null; }
  }
  async function loadRuns(){
    const j = await api('runs'); if(!j) return;
    top = j.top;
    ghosts = j.ghosts.map(g => {                                                  // path: [-hz, x, y, s, …] (v2) or [x, y, s, …] at 6 Hz (v1)
      const p = g.path; if(!Array.isArray(p)) return null;
      const hz = p[0] < 0 ? -p[0] : 6, d = p[0] < 0 ? p.slice(1) : p;
      return d.length >= 6 ? { name: g.name, score: g.score, hz, d } : null;
    }).filter(Boolean);
    bodies = ghosts.map(g => { const n = g.d.length - 3; return { name: g.name, x: g.d[n] / 10, y: g.d[n + 1] / 10, s: g.d[n + 2] }; });
  }
  async function loadLobby(){ const j = await api('lobby'); if(j){ lobby = j; label(); } }
  function label(){                                                               // live counts on the mode buttons
    const i = MODES.indexOf(raceMode), b = modesEl.children[i]; if(!b) return;
    const w = lobby.waiting;
    b.innerHTML = `Race<small>${w ? `${w} waiting · join now` : 'live · every 10 s'}</small>`;
  }

  // ---- matchmaking ----
  async function queue(){
    if(!online){ go('solo'); return; }
    race = { slot: 0, racers: [] }; inputLock = true; modesEl.hidden = true; shareBtn.hidden = true; state = 'title';
    while(race){
      const left = race.slot ? race.slot - sNow() : 1e9;
      if(left <= 0){ const slot = race.slot; race = null; inputLock = false; go('race', 'r' + slot); return; }
      if(left > 1200){ const j = await api('queue', { id: me, name, slot: race.slot }); if(!race) return;
        if(j){ race.slot = j.slot; race.racers = j.racers; } else { race = null; inputLock = false; go('solo'); return; } }
      await new Promise(r => setTimeout(r, Math.min(700, Math.max(16, left - 1)))); // poll ~1.4 Hz, land exactly on the slot
    }
  }

  // ---- live: batch our samples, read everyone else in our room ----
  async function tickLive(){
    if(sending) return; sending = true;
    let j = null;
    if(screen) j = await api('live');
    else if(soloRun() && (state === 'play' || (state === 'over' && deadPosts-- > 0))){
      const p = players[0], [x, y, s] = GAME.ghostPos(p);
      j = await api('live', { id: me, name, room, st: p.alive ? 'play' : 'dead', x, y, s, score: p.score, trail: trail.splice(0) });
    }
    if(j) merge(j.live);
    sending = false;
  }
  function merge(rows){
    const seen = new Set(), now = sNow();
    for(const r of rows){
      seen.add(r.id); let o = live.get(r.id);
      if(!o){ o = { buf: [], x: r.x, y: r.y, s: r.s }; live.set(r.id, o); }
      Object.assign(o, { name: r.name, score: r.score, st: r.st, room: r.room });
      const last = o.buf.length ? o.buf[o.buf.length - 1][0] : -1;
      for(const q of (r.trail || [])) if(q[0] > last) o.buf.push(q);
      if(!r.trail || !r.trail.length) o.buf.push([now - 200, r.x, r.y, r.s]);   // projector / old clients: positions only
      while(o.buf.length > 60) o.buf.shift();
      if(o.buf.length){ const lag = now - o.buf[o.buf.length - 1][0];           // adapt the playback delay to the network
        delay += (Math.min(1500, Math.max(350, lag + POST_MS + 150)) - delay) * (lag + POST_MS + 150 > delay ? 0.5 : 0.05); }
    }
    for(const k of live.keys()) if(!seen.has(k)) live.delete(k);
  }
  const cr = (a, b, c, d, f) => b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  function sample(buf, at){                                                       // Catmull-Rom between real samples, clamped
    let i = buf.length - 1; while(i > 0 && buf[i][0] > at) i--;
    if(i >= buf.length - 1){ const q = buf[buf.length - 1]; return [q[1], q[2], q[3]]; }   // no newer sample yet: hold
    const p0 = buf[Math.max(0, i - 1)], p1 = buf[i], p2 = buf[i + 1], p3 = buf[Math.min(buf.length - 1, i + 2)];
    const f = Math.max(0, Math.min(1, (at - p1[0]) / Math.max(1, p2[0] - p1[0])));
    if(Math.abs(p2[2] - p1[2]) > 25) return [p1[1] + (p2[1] - p1[1]) * f, f < 0.5 ? p1[2] : p2[2], f < 0.5 ? p1[3] : p2[3]];   // teleport: no overshoot
    return [cr(p0[1], p1[1], p2[1], p3[1], f), cr(p0[2], p1[2], p2[2], p3[2], f), f < 0.5 ? p1[3] : p2[3]];
  }
  function replayAt(g, tt){
    const n = g.d.length / 3, i = Math.floor(tt * g.hz), f = tt * g.hz - i; if(i >= n - 1) return null;
    const at = (k, o) => g.d[Math.max(0, Math.min(n - 1, k)) * 3 + o] / 10;
    const jump = Math.abs(at(i + 1, 1) - at(i, 1)) > 25;
    const x = cr(at(i - 1, 0), at(i, 0), at(i + 1, 0), at(i + 2, 0), f);
    const y = jump ? at(i, 1) + (at(i + 1, 1) - at(i, 1)) * f : cr(at(i - 1, 1), at(i, 1), at(i + 1, 1), at(i + 2, 1), f);
    return [x, y, g.d[(f < 0.5 ? i : i + 1) * 3 + 2]];
  }

  on('start', () => { rec = [-HZ]; recT = 0; trail = []; sampT = 0; posted = false; rank = 0; deadPosts = 0; live.clear(); });
  on('update', dt => {
    if(soloRun() && state === 'play'){
      const p = players[0];
      if(p.alive){
        recT += dt; while(recT >= 1 / HZ && rec.length < 6000){ recT -= 1 / HZ; const [x, y, s] = GAME.ghostPos(p); rec.push(Math.round(x * 10), Math.round(y * 10), s | 0); }
        sampT += dt; if(sampT >= 1 / HZ){ sampT = 0; const [x, y, s] = GAME.ghostPos(p); trail.push([Math.round(sNow()), +x.toFixed(2), +y.toFixed(2), s | 0]); if(trail.length > 15) trail.shift(); }
      }
    }
    postT += dt * 1000; if(postT >= POST_MS){ postT = 0; tickLive(); }
    const at = sNow() - delay;
    for(const o of live.values()) if(o.buf.length){ const [x, y, s] = sample(o.buf, at); o.x = x; o.y = y; o.s = s; }
  });
  on('over', async () => {
    if(!soloRun() || posted) return; posted = true; deadPosts = room === 'solo' ? 2 : 40;   // racers stay listed for the results
    const p = players[0], [x, y, s] = GAME.ghostPos(p);
    rec.push(Math.round(x * 10), Math.round(y * 10), s | 0);
    const j = await api('run', { name, score: p.score, t: Math.max(1, t), mode: room === 'solo' ? 'solo' : 'race', path: rec });
    if(j) rank = j.rank;
    loadRuns();
  });
  setInterval(() => { if(!screen && state !== 'play' && !race && !document.hidden) loadLobby(); }, 3000);

  let tags = [];                                  // name tags drawn this frame: skip any that would overlap (stacked ghosts)
  function tag(str, x, y, col, a){ const w = U * 7, hh = U * 2.6;
    if(tags.some(r => Math.abs(r[0] - x) < w && Math.abs(r[1] - y) < hh)) return; tags.push([x, y]); ctx.globalAlpha = a; text(str, x, y, Math.max(10, U * 2), col, 800); ctx.globalAlpha = 1; }
  function drawGhost(g, x, y, a, col){
    const pt = GAME.toScreen(x, y); if(!pt) return;
    if(GAME.drawGhost) GAME.drawGhost(g, pt[0], pt[1], a);
    else { ctx.globalAlpha = a; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(pt[0], pt[1], U * 2.4, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    tag(g.name, pt[0], pt[1] - U * 4.6, col, Math.min(1, a + 0.35));
  }
  const ord = n => n + (['th','st','nd','rd'][(n % 100 - 20) % 10] || ['th','st','nd','rd'][n % 100] || 'th');
  on('draw', ({ big, mid, small }) => {
    if(screen) return drawScreen(big, mid, small);
    if(race){                                                                      // race lobby: countdown + who's in
      ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(0, 0, W, H);
      const left = race.slot ? Math.max(0, Math.ceil((race.slot - sNow()) / 1000)) : '…';
      text('RACE STARTS IN', CX, CY - big * 2.2, mid, THEME.hintCol, 800);
      text(String(left), CX, CY - big * 0.4, big * 2.4, THEME.accent, 900);
      const who = [name + ' (you)', ...race.racers];
      text(race.racers.length ? `${who.length} racers` : 'waiting for racers…', CX, CY + big * 1.4, mid, '#fff', 800);
      text(who.slice(0, 8).join(' · '), CX, CY + big * 1.4 + mid * 1.6, small, 'rgba(255,255,255,.8)', 700);
      text('same course for everyone · ghosts race too', CX, H - small * 4, small * 0.9, 'rgba(255,255,255,.55)', 600);
      return;
    }
    if(state === 'title' || (state === 'over' && overT > 0.5)){
      const n = lobby.playing, w = lobby.waiting;
      const line = online ? `You are ${name} · ${n} playing now${w ? ` · ${w} waiting to race` : ''}` : `You are ${name}`;
      uiLine(line, CX, H - small * 4.6, small, 'rgba(255,255,255,.75)', 700);
      if(state === 'over' && room !== 'solo') drawResults(mid, small);
      if(state === 'title') return;
    }
    if(!soloRun()) return;
    tags = [];
    for(const o of live.values()) if(o.st !== 'dead') drawGhost(o, o.x, o.y, 0.6, THEME.accent);   // live players first, so their tags win
    for(const b of bodies){ const pt = GAME.toScreen(b.x, b.y); if(!pt) continue;
      if(GAME.drawBody) GAME.drawBody(b, pt[0], pt[1]);
      else { ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = U * 0.6; const r = U * 1.6;
        ctx.beginPath(); ctx.moveTo(pt[0] - r, pt[1] - r); ctx.lineTo(pt[0] + r, pt[1] + r); ctx.moveTo(pt[0] + r, pt[1] - r); ctx.lineTo(pt[0] - r, pt[1] + r); ctx.stroke(); }
      tag(b.name, pt[0], pt[1] + U * 3.2, 'rgba(255,255,255,.6)', 0.6); }
    for(const g of ghosts){ const q = replayAt(g, t); if(q) drawGhost(g, q[0], q[1], 0.3, '#c9d3ff'); }   // replays, time-aligned
    if(state === 'play' && live.size){                                             // live leaderboard, top right
      const rows = [...live.values(), { name: name + ' (you)', score: players[0].score, you: 1 }].sort((a, b) => b.score - a.score).slice(0, 5);
      const x = W - small * 0.8, y0 = Math.max(70, U * 11);
      text(room === 'solo' ? `LIVE · ${live.size + 1}` : `RACE · ${live.size + 1}`, x, y0, small * 0.9, THEME.accent, 800, 'right');
      rows.forEach((r, n) => text(`${r.name}  ${r.score}${r.st === 'dead' ? ' ✕' : ''}`, x, y0 + (n + 1) * small * 1.25, small * 0.9, r.you ? THEME.accent : 'rgba(255,255,255,.8)', 700, 'right'));
    }
    if(state === 'over' && rank && room === 'solo') uiLine(`#${rank} in the room today`, CX, CY + mid * 3, mid, THEME.accent, 800);
  });
  function drawResults(mid, small){
    const rows = [...live.values(), { name: name, score: players[0] ? players[0].score : 0, st: 'dead', you: 1 }].sort((a, b) => b.score - a.score);
    const place = rows.findIndex(r => r.you) + 1, running = rows.filter(r => r.st === 'play').length;
    uiLine(`${ord(place)} of ${rows.length} in this race` + (running ? ` · ${running} still running` : ''), CX, CY + mid * 3, mid, THEME.accent, 800);
  }

  // projector view: ?screen=1
  function drawScreen(big, mid, small){
    ctx.fillStyle = THEME.bg; ctx.fillRect(0, 0, W, H);
    const s = Math.min(W / 60, H / 40);
    text(THEME.name, CX, s * 4, s * 3.2, THEME.fg, 900);
    text(`Scan the QR or open ${location.host}`, CX, s * 7.4, s * 1.3, THEME.hintCol, 600);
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
  loadRuns(); loadLobby();
  return { get name(){ return name; }, set name(v){ name = String(v).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || name; store.set('ghostName', name); },
           get live(){ return live; }, get ghosts(){ return ghosts; }, get online(){ return online; }, get lobby(){ return lobby; },
           get race(){ return race; }, get room(){ return room; }, get delay(){ return delay; }, get clockOff(){ return clockOff; },
           ROOM_SEED, reload: loadRuns, queue };
})();
window.__gh = GH;   // test hook
