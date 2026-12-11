// ---- PACK 3: global leaderboard (Neon via /api/scores) ----
// Solo runs only. Title shows the world best; game over shows the top 10 and, for a top-10 score,
// a 3-letter initials box. Any network failure hides the board: the game never depends on it.
const LB = (() => {
  let topList = null, rank = 0, posted = false, busy = false, err = '';
  const box = document.createElement('div');
  box.className = 'ui';
  box.style.cssText = 'left:50%;top:7%;transform:translateX(-50%);display:none;gap:8px;align-items:center;background:rgba(0,0,0,.55);padding:10px 12px;border-radius:14px';
  box.innerHTML = `<span style="color:#ffd34d;font:700 15px system-ui;white-space:nowrap">Top 10!</span>
    <input maxlength="3" autocapitalize="characters" autocomplete="off" spellcheck="false" style="width:4.2em;font:800 20px ui-monospace,monospace;text-transform:uppercase;text-align:center;padding:6px;border-radius:8px;border:0">
    <button style="background:#ffd34d;border:0;border-radius:8px;font:800 15px system-ui;padding:9px 12px;cursor:pointer">Save</button>
    <button data-skip style="background:transparent;color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:8px;font:600 13px system-ui;padding:8px 10px;cursor:pointer">Skip</button>`;
  const input = box.querySelector('input'), btn = box.querySelector('button:not([data-skip])');
  box.querySelector('[data-skip]').addEventListener('click', e => { e.stopPropagation(); show(false); });
  input.value = store.get('initials', '');
  for(const ev of ['pointerdown', 'keydown']) box.addEventListener(ev, e => e.stopPropagation());
  input.addEventListener('keydown', e => { if(e.key === 'Enter') submit(); });
  btn.addEventListener('click', e => { e.stopPropagation(); submit(); });
  document.body.appendChild(box);
  const show = v => { box.style.display = v ? 'flex' : 'none'; inputLock = v; if(v) setTimeout(() => input.focus(), 50); };

  async function load(){
    try { const r = await fetch('/api/scores?mode=solo', { cache: 'no-store' }); if(!r.ok) throw 0; topList = (await r.json()).top; }
    catch { topList = null; }
  }
  const qualifies = s => topList && s > 0 && (topList.length < 10 || s > topList[topList.length - 1].score);
  async function submit(){
    const name = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    if(!name || busy) return;
    busy = true; btn.textContent = '…'; store.set('initials', name);
    try {
      const p = players[0];
      const r = await fetch('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, score: p.score, t: Math.max(1, t), mode: 'solo' }) });
      const j = await r.json(); if(!r.ok) throw new Error(r.status === 429 ? 'Too many scores from here. Try again in a minute.' : 'Could not save the score.');
      topList = j.top; rank = j.rank; posted = true; err = ''; sfx.level();
    } catch (e) { err = String(e.message || 'Could not save the score.').slice(0, 60); }
    busy = false; btn.textContent = 'Save'; show(false);
  }
  on('start', () => { show(false); posted = false; rank = 0; err = ''; });
  on('over', async () => {
    if(players.length !== 1) return;
    await load();
    if(state === 'over' && !posted && qualifies(players[0].score)) show(true);
  });
  on('draw', ({ big, mid, small }) => {
    if(!topList || state === 'play') return;
    if(state === 'title' && topList[0]) uiLine(`World best: ${topList[0].name} ${topList[0].score}`, CX, CY + big * 0.7 + small * 1.6, small, THEME.accent, 700);
    if(state !== 'over' || players.length !== 1) return;
    const wide = W >= 760, n = Math.min(topList.length, wide ? 10 : 5);
    const x = wide ? W - Math.max(150, U * 22) : CX, y0 = wide ? CY - n * small * 0.7 : H * 0.075;
    if(!wide){ uiLine(rank ? `You're #${rank} in the world` : (topList.length ? `World top: ${topList.slice(0, 3).map(r => `${r.name} ${r.score}`).join(' · ')}` : 'Be the first on the world board'), CX, y0 + small * 3.3, small, THEME.accent, 700); return; }
    text('WORLD TOP 10', x, y0 - small * 1.8, small, THEME.accent, 800);
    topList.slice(0, n).forEach((r, i) => text(`${String(i + 1).padStart(2)}. ${r.name.padEnd(3)} ${r.score}`, x, y0 + i * small * 1.4, small,
      rank === i + 1 ? THEME.accent : 'rgba(255,255,255,.85)', 600));
    if(rank > 10) text(`You: #${rank}`, x, y0 + n * small * 1.4 + small * 0.4, small, THEME.accent, 700);
    if(err) text(err, x, y0 + n * small * 1.4 + small * 1.8, small, THEME.danger, 600);
  });
  load();
  return { load, get top(){ return topList; } };
})();
window.__lb = LB;   // test hook
