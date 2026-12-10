// Simulated players against /api/ghosts (v2). Usage: node ghost-load.mjs <url> [players] [seconds] [racers]
// Bots: `racers` of them queue for races (op=queue → start on the slot → room r<slot>), the rest play solo.
// Every bot polls op=lobby on its "title screen", posts op=live every 400 ms with a 12 Hz trail, posts op=run on death.
// Prints latency per op, status codes, and race matchmaking results (how many bots shared each slot).
const [url, N, DUR, NR] = [process.argv[2], +process.argv[3] || 50, +process.argv[4] || 60, +process.argv[5] || 0];
const lat = {}, codes = {}; let sent = 0; const slots = {};
const L = 'ABCDEFGHJKLMNPRSTVWXYZ', sleep = ms => new Promise(r => setTimeout(r, ms));
async function call(op, body){
  const t0 = performance.now(); let j = null;
  try { const r = await fetch(`${url}/api/ghosts?op=${op}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    const txt = await r.text(); codes[`${op} ${r.status}`] = (codes[`${op} ${r.status}`] || 0) + 1; if(r.ok) j = JSON.parse(txt); }
  catch (e) { const k = `${op} ERR ${(e.cause && e.cause.code) || e.message}`.slice(0, 60); codes[k] = (codes[k] || 0) + 1; }
  (lat[op] ||= []).push(performance.now() - t0); sent++; return j;
}
async function player(i){
  const id = 'bot' + i + Math.random().toString(36).slice(2, 6), name = L[i % 22] + L[(i * 7) % 22] + 'B', racer = i < NR;
  const end = Date.now() + DUR * 1000; let off = 0;
  await sleep(Math.random() * 1500);
  while(Date.now() < end){
    await call('runs'); await call('lobby');
    let room = 'solo';
    { const j = await call('live', { id, name, room, st: 'play', x: 0, y: 0, s: 1, score: 0 }); if(j) off = j.now - Date.now(); }   // clock sync
    if(racer){
      let slot = 0;
      for(;;){ const j = await call('queue', { id, name, slot }); if(!j) break; off = j.now - Date.now(); slot = j.slot;
        const left = slot - (Date.now() + off); if(left <= 1200){ await sleep(Math.max(0, left)); break; } await sleep(700); }
      room = 'r' + slot; (slots[slot] ||= []).push(name);
    }
    const life = 15 + Math.random() * 30, t0 = Date.now(); let g = 1, trail = []; const path = [-12];
    while((Date.now() - t0) / 1000 < life && Date.now() < end){       // sample at 12 Hz in real time, post every 5 samples (~400 ms)
      for(let k = 0; k < 5; k++){ const t = (Date.now() - t0) / 1000, x = 38 * t, y = g * 28.4; if(Math.random() < 0.05) g = -g;
        path.push(Math.round(x * 10), Math.round(y * 10), g); trail.push([Date.now() + off, +x.toFixed(2), y, g]); await sleep(83); }
      const t = (Date.now() - t0) / 1000;
      call('live', { id, name, room, st: 'play', x: 38 * t, y: g * 28.4, s: g, score: Math.floor(t * 1.5), trail: trail.splice(0) });
    }
    await call('run', { name, score: Math.floor(life * 1.5), t: life, mode: racer ? 'race' : 'solo', path });
  }
}
const t0 = Date.now();
await Promise.all(Array.from({ length: N }, (_, i) => player(i)));
await sleep(1500);
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]) : '-'; };
const secs = (Date.now() - t0) / 1000;
console.log(`${N} players (${NR} racing), ${secs.toFixed(0)} s, ${sent} requests (${(sent / secs).toFixed(0)}/s)`);
for(const k of Object.keys(lat)) console.log(`${k.padEnd(6)} n=${lat[k].length} p50=${pct(lat[k], .5)}ms p95=${pct(lat[k], .95)}ms max=${pct(lat[k], 1)}ms`);
console.log(JSON.stringify(codes));
if(NR){ const sz = Object.values(slots).map(a => a.length); console.log(`races: ${sz.length}, racers per race: ${sz.join(' ')}`); }
