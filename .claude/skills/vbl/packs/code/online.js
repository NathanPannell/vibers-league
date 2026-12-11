// ---- PACK 1: online 1v1 by link (WebRTC peer-to-peer, PeerJS public broker) ----
// Both players run the same seeded level (rng), each simulates only their own player and
// streams it to the other ~20x/s. Remote players have p.remote = true: GAME must skip them in
// physics, collisions and scoring. Extra game events: NET.send('type', data) and on('net', msg => ...).
const NET = (() => {
  const LIB = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
  const PREFIX = 'vbl-' + (THEME.key.replace(/[^a-z0-9]/gi, '') || 'game') + '-';
  const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let peer = null, conn = null, me = 0, code = '', status = '', lastSend = 0, lastRecv = 0, timer = null, active = false;
  const mdef = { id: 'online', label: 'Online', sub: 'play a friend', players: 2, remote: [1], onPick: host, onRestart: rematch };
  MODES.push(mdef);

  // --- lobby panel (DOM) ---
  const panel = document.createElement('div');
  panel.className = 'ui';
  const showPanel = v => { panel.style.display = v ? 'flex' : 'none'; };
  panel.style.cssText = 'left:50%;top:58%;transform:translateX(-50%);display:none;flex-direction:column;gap:10px;align-items:center;min-width:260px';
  panel.innerHTML = `<button data-a="copy" style="background:#77ccff;color:#04121f;border:0;border-radius:12px;font:800 17px system-ui;padding:12px 18px;cursor:pointer">Copy invite link</button>
    <button data-a="cancel" style="background:transparent;color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:12px;font:600 15px system-ui;padding:9px 16px;cursor:pointer">Cancel</button>`;
  panel.addEventListener('pointerdown', e => e.stopPropagation());
  panel.addEventListener('click', async e => {
    e.stopPropagation();
    const a = e.target.dataset.a;
    if(a === 'copy'){
      const url = inviteUrl();
      try { if(navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: THEME.name, text: `Play ${THEME.name} with me`, url });
            else { await navigator.clipboard.writeText(url); e.target.textContent = 'Copied! Send it to a friend'; } } catch {}
    }
    if(a === 'cancel') leave('');
  });
  document.body.appendChild(panel);

  const inviteUrl = () => `${location.origin}${location.pathname}?join=${code}`;
  const loadLib = () => window.Peer ? Promise.resolve() : new Promise((ok, fail) => {
    const sc = document.createElement('script'); sc.src = LIB; sc.onload = ok; sc.onerror = () => fail(new Error('lib')); document.head.appendChild(sc);
  });
  function lobby(msg, show){ status = msg; active = true; inputLock = true; modesEl.hidden = true; shareBtn.hidden = true; showPanel(show); }
  function fail(msg){ cleanup(); status = msg; active = true; showPanel(false); inputLock = true; modesEl.hidden = true;
    if(location.search.includes('join=')) history.replaceState(null, '', location.pathname);
    setTimeout(() => { if(status === msg){ active = false; status = ''; inputLock = false; state = 'title'; buildModes(); } }, 6000); }
  function cleanup(){ clearTimeout(timer); try { conn && conn.close(); } catch {} try { peer && peer.destroy(); } catch {} conn = null; peer = null; }
  function leave(msg){ cleanup(); active = false; inputLock = false; status = msg; showPanel(false); if(state !== 'play'){ state = 'title'; buildModes(); } }

  async function host(){
    audio(); me = 0; code = Array.from({ length: 4 }, () => ALPHA[Math.random() * ALPHA.length | 0]).join('');
    state = 'title'; lobby('Setting up…', false);
    try { await loadLib(); } catch { return fail('Online play is unavailable right now (could not load PeerJS).'); }
    peer = new Peer(PREFIX + code);
    peer.on('open', () => lobby(`Game code ${code}: send the invite link to a friend`, true));
    peer.on('connection', c => { if(conn){ c.close(); return; } wire(c); });
    peer.on('error', e => fail(e.type === 'unavailable-id' ? 'Code clash, tap Online again.' : `Online error: ${e.type}`));
  }
  async function join(c){
    audio(); me = 1; code = c.toUpperCase(); lobby(`Joining game ${code}…`, false);
    try { await loadLib(); } catch { return fail('Online play is unavailable right now (could not load PeerJS).'); }
    peer = new Peer();
    peer.on('open', () => {
      wire(peer.connect(PREFIX + code, { reliable: true }));
      timer = setTimeout(() => { if(!conn || !conn.open) fail("Couldn't connect. Try another network, or play 2 players on one screen."); }, 12000);
    });
    peer.on('error', e => fail(e.type === 'peer-unavailable' ? `Game ${code} isn't open any more. Ask for a new link.` : `Online error: ${e.type}`));
  }
  function wire(c){
    conn = c;
    c.on('open', () => { clearTimeout(timer); if(me === 0) rematch(); else lobby('Connected! Starting…', false); });
    c.on('data', onData);
    c.on('close', () => { const wasPlaying = state === 'play'; leave('Your opponent left.');
      if(wasPlaying){ const r = players.find(p => p.remote); if(r && r.alive) kill(r); } });
  }
  function begin(s){ mdef.remote = [1 - me]; active = false; inputLock = false; status = ''; lastRecv = performance.now(); showPanel(false); start('online', s);
    floatText(`You are P${me + 1}`, CX, CY - U*10, THEME.players[me], 2); }
  function rematch(){
    if(!conn || !conn.open){ leave('Not connected.'); return; }
    if(me === 0){ const s = (Math.random() * 2 ** 31) | 0; send('start', { seed: s }); begin(s); }
    else { send('again'); floatText('Asked for a rematch…', CX, CY + U*20, THEME.players[1], 2); }
  }
  function send(type, data = {}){ if(conn && conn.open) conn.send({ type, ...data }); }
  const pick = p => { const o = {}; for(const k in p) if(!['id', 'col', 'remote'].includes(k) && typeof p[k] !== 'object') o[k] = p[k]; return o; };
  function onData(m){
    if(m.type === 'start') begin(m.seed);
    else if(m.type === 'again' && me === 0 && state === 'over') rematch();
    else if(m.type === 'p'){
      lastRecv = performance.now();
      const r = players.find(p => p.remote); if(!r || state !== 'play') return;
      const wasAlive = r.alive; Object.assign(r, m.f); r.alive = wasAlive;
      if(wasAlive && m.f.alive === false) kill(r);
    } else emit('net', m);
  }
  on('update', () => {
    if(mode !== 'online') return;
    const now = performance.now();
    const r = players.find(q => q.remote);
    if(r && r.alive && now - lastRecv > 6000){ status = 'Opponent stopped responding.'; kill(r); } if(now - lastSend < 50) return; lastSend = now;
    const p = players.find(q => !q.remote); if(p) send('p', { f: pick(p) });
  });
  on('kill', p => { if(mode === 'online' && !p.remote) send('p', { f: pick(p) }); });
  on('draw', ({ big, mid, small }) => {
    if(mode === 'online' && state === 'play' && conn && !conn.open) text('Connection lost', CX, H - mid * 3, mid, THEME.danger);
    if(!active && !status) return;
    if(state === 'title' || (state === 'over' && !active)){
      if(state === 'title' && active){ panelBg(); text(THEME.name, CX, CY - big * 2.3, big * 1.1); if(code) text(code, CX, CY - big * 0.9, big * 1.6, THEME.accent, 900); }
      (active ? text : uiLine)(status, CX, CY + (active ? big * 0.2 : big * 2.2), small, '#cfe', 600);
    }
  });
  function panelBg(){ ctx.fillStyle = THEME.bg; ctx.fillRect(0, 0, W, H); }

  const j = new URLSearchParams(location.search).get('join');
  if(j && /^[A-Z0-9]{4}$/i.test(j)) setTimeout(() => join(j), 0);
  return { send, get connected(){ return !!(conn && conn.open); }, get me(){ return me; }, get status(){ return status; } };
})();
window.__net = NET;   // test hook
