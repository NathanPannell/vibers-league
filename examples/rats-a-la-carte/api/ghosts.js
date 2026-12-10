// PACK: ghosts v2. One dependency-free Vercel function on Neon's HTTP SQL endpoint.
//   GET  ?op=runs  → { ghosts: [replays: top 4 today + 8 most recent], top: [today's top 10] }   (edge-cached 3 s)
//   GET  ?op=lobby → { playing, waiting, now }                                                  (edge-cached 1 s)
//   GET  ?op=live  → { live: [everyone seen in the last 5 s, all rooms] }                       (projector view)
//   POST ?op=live  {id, name, room, st, x, y, s, score, trail:[[t,x,y,s]…]} → { live: [others in the same room], now }
//   POST ?op=queue {id, name, slot?} → { slot (ms epoch when the race starts), racers: [names], now }
//   POST ?op=run   {name, score, t, mode, path} → { rank }        path: [-hz, x*10, y*10, s, …]
// Races start every SLOT ms for everyone queued: no pairing logic, the clock is the matchmaker.
const MAX_PER_SEC = 60, MAX_PATH = 6001, SLOT = 10000;
async function sql(query, params = []) {
  const url = process.env.DATABASE_URL, host = new URL(url).hostname;
  const r = await fetch(`https://${host}/sql`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': url }, body: JSON.stringify({ query, params }) });
  if (!r.ok) throw new Error(`neon ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return (await r.json()).rows;
}
const clean = n => String(n || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || '???';
const num = v => (Number.isFinite(+v) ? +v : 0);
const UPSERT = `insert into live (id, name, room, st, x, y, s, score, trail, updated_at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
  on conflict (id) do update set name = excluded.name, room = excluded.room, st = excluded.st, x = excluded.x, y = excluded.y, s = excluded.s,
  score = excluded.score, trail = excluded.trail, updated_at = now()`;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const op = String((req.query && req.query.op) || '');
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const id = String(b.id || '').slice(0, 24);
    if (op === 'live' && req.method === 'POST') {
      if (!id) return res.status(400).json({ error: 'id' });
      const room = String(b.room || 'solo').slice(0, 24), st = ['play', 'dead'].includes(b.st) ? b.st : 'play';
      const trail = Array.isArray(b.trail) ? b.trail.slice(-15).map(r => (Array.isArray(r) ? r.slice(0, 4).map(v => Math.round(num(v) * 100) / 100) : [0, 0, 0, 0])) : [];
      const rows = await sql(`with up as (${UPSERT})
        select id, name, st, x, y, s, score, trail from live
        where updated_at > now() - interval '5 seconds' and id <> $1 and room = $3 order by score desc limit 60`,
        [id, clean(b.name), room, st, num(b.x), num(b.y), Math.round(num(b.s)) | 0, Math.max(0, Math.round(num(b.score))), JSON.stringify(trail)]);
      if (Math.random() < 0.02) sql("delete from live where updated_at < now() - interval '2 minutes'").catch(() => {});
      return res.status(200).json({ live: rows, now: Date.now() });
    }
    if (op === 'queue' && req.method === 'POST') {
      if (!id) return res.status(400).json({ error: 'id' });
      const now = Date.now(); let slot = Math.round(num(b.slot));
      if (!(slot > now + 300 && slot < now + 3 * SLOT)) {                 // pick a slot: the next one with ≥2 s to go,
        const near = Math.ceil(now / SLOT) * SLOT, far = Math.ceil((now + 2000) / SLOT) * SLOT;
        slot = far;                                                       // or a sooner one that already has racers
        if (near !== far && near - now >= 1000) {
          const c = await sql("select count(*)::int as n from live where room = $1 and updated_at > now() - interval '3 seconds'", ['q' + near]);
          if (c[0].n > 0) slot = near;
        }
      }
      const rows = await sql(`with up as (${UPSERT})
        select name from live where room = $3 and st = 'queue' and updated_at > now() - interval '3 seconds' and id <> $1 limit 20`,
        [id, clean(b.name), 'q' + slot, 'queue', 0, 0, 0, 0, '[]']);
      return res.status(200).json({ slot, racers: rows.map(r => r.name), now: Date.now() });
    }
    if (op === 'lobby') {
      res.setHeader('Vercel-CDN-Cache-Control', 'max-age=1');
      const r = await sql(`select count(*) filter (where st = 'play' and updated_at > now() - interval '5 seconds')::int as playing,
        count(*) filter (where st = 'queue' and updated_at > now() - interval '3 seconds' and substr(room, 2)::bigint > $1)::int as waiting from live`, [Date.now() + 1000]);
      return res.status(200).json({ playing: r[0].playing, waiting: r[0].waiting, now: Date.now() });
    }
    if (op === 'live') {
      return res.status(200).json({ live: await sql("select id, name, room, st, x, y, s, score from live where updated_at > now() - interval '5 seconds' and st <> 'queue' order by score desc limit 60") });
    }
    if (op === 'run' && req.method === 'POST') {
      const score = Math.floor(num(b.score)), t = num(b.t), path = Array.isArray(b.path) ? b.path.slice(0, MAX_PATH).map(v => Math.round(num(v))) : [];
      if (score < 0 || score > t * MAX_PER_SEC + 5 || path.length < 4) return res.status(400).json({ error: 'invalid run' });
      await sql('insert into runs (name, score, mode, path) values ($1, $2, $3, $4)', [clean(b.name), score, String(b.mode || 'solo').slice(0, 16), JSON.stringify(path)]);
      const r = await sql("select count(*)::int + 1 as r from runs where created_at > now() - interval '24 hours' and score > $1", [score]);
      return res.status(200).json({ rank: r[0].r });
    }
    res.setHeader('Vercel-CDN-Cache-Control', 'max-age=3, stale-while-revalidate=10');   // 50 phones share one DB read every 3 s
    const [ghosts, top] = await Promise.all([
      sql(`(select name, score, path from runs where created_at > now() - interval '24 hours' order by score desc limit 4)
           union all (select name, score, path from runs order by created_at desc limit 8)`),
      sql("select name, max(score) as score from runs where created_at > now() - interval '24 hours' group by name order by score desc limit 10"),
    ]);
    return res.status(200).json({ ghosts, top });
  } catch (e) { console.error(e); return res.status(500).json({ error: 'ghosts unavailable' }); }
};
