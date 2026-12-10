// 50 simulated players against /api/ghosts for DURATION seconds. Usage: node ghost-load.mjs <url> [players] [seconds]
const [url, N = 50, DUR = 60] = [process.argv[2], +process.argv[3] || 50, +process.argv[4] || 60];
const lat = { live: [], run: [], runs: [] }, codes = {}; let sent = 0;
const L = 'ABCDEFGHJKLMNPRSTVWXYZ';
async function call(kind, op, body){
  const t0 = performance.now();
  try { const r = await fetch(`${url}/api/ghosts?op=${op}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    await r.text(); codes[`${kind} ${r.status}`] = (codes[`${kind} ${r.status}`] || 0) + 1; }
  catch (e) { codes[`${kind} ERR`] = (codes[`${kind} ERR`] || 0) + 1; }
  lat[kind].push(performance.now() - t0); sent++;
}
async function player(i){
  const id = 'bot' + i + Math.random().toString(36).slice(2, 6), name = L[i % 22] + L[(i * 7) % 22] + 'B';
  const end = Date.now() + DUR * 1000;
  await new Promise(r => setTimeout(r, Math.random() * 500));
  while(Date.now() < end){
    await call('runs', 'runs');
    const life = 15 + Math.random() * 40, t0 = Date.now(); let g = 1; const path = [];
    while((Date.now() - t0) / 1000 < life && Date.now() < end){
      const t = (Date.now() - t0) / 1000, x = 38 * t + 0.27 * t * t, y = g * 28.4; if(Math.random() < 0.3) g = -g;
      for(let k = 0; k < 3; k++) path.push(Math.round(x * 10), Math.round(y * 10), g);
      call('live', 'live', { id, name, x, y, s: g, score: Math.floor(t * 1.5) });   // fire and forget, like the client
      await new Promise(r => setTimeout(r, 500));
    }
    await call('run', 'run', { name, score: Math.floor(life * 1.5), t: life, mode: 'solo', path });
  }
}
const t0 = Date.now();
await Promise.all(Array.from({ length: N }, (_, i) => player(i)));
await new Promise(r => setTimeout(r, 2000));
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]) : '-'; };
console.log(`${N} players, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${sent} requests (${(sent / ((Date.now() - t0) / 1000)).toFixed(0)}/s)`);
for(const k of Object.keys(lat)) console.log(`${k.padEnd(5)} n=${lat[k].length} p50=${pct(lat[k], .5)}ms p95=${pct(lat[k], .95)}ms max=${pct(lat[k], 1)}ms`);
console.log(JSON.stringify(codes));
