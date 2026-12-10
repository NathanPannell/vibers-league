// PACK: ghosts. One dependency-free Vercel function on Neon's HTTP SQL endpoint.
//   GET  ?op=runs → { ghosts: [12 runs to replay: top 4 today + 8 most recent], top: [today's top 10], playing: n }
//   GET  ?op=live → { live: [everyone seen in the last 5 s] }                       (projector view)
//   POST ?op=live {id, name, x, y, s, score} → { live: [everyone else, last 5 s] }  (one query: upsert + read)
//   POST ?op=run  {name, score, t, mode, path} → { rank }                           (path: flat [x*10, y*10, s, ...] at 6 Hz)
const MAX_PER_SEC = 60, MAX_PATH = 6000;
async function sql(query, params = []) {
  const url = process.env.DATABASE_URL, host = new URL(url).hostname;
  const r = await fetch(`https://${host}/sql`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': url }, body: JSON.stringify({ query, params }) });
  if (!r.ok) throw new Error(`neon ${r.status}: ${(await r.text()).slice(0, 160)}`);
  return (await r.json()).rows;
}
const clean = n => String(n || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || '???';
const num = v => (Number.isFinite(+v) ? +v : 0);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const op = String((req.query && req.query.op) || '');
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (op === 'live' && req.method === 'POST') {
      const id = String(b.id || '').slice(0, 24); if (!id) return res.status(400).json({ error: 'id' });
      const rows = await sql(`with up as (
          insert into live (id, name, x, y, s, score, updated_at) values ($1, $2, $3, $4, $5, $6, now())
          on conflict (id) do update set name = excluded.name, x = excluded.x, y = excluded.y, s = excluded.s, score = excluded.score, updated_at = now())
        select id, name, x, y, s, score from live where updated_at > now() - interval '5 seconds' and id <> $1 order by score desc limit 60`,
        [id, clean(b.name), num(b.x), num(b.y), Math.round(num(b.s)) | 0, Math.max(0, Math.round(num(b.score)))]);
      if (Math.random() < 0.02) sql("delete from live where updated_at < now() - interval '2 minutes'").catch(() => {});
      return res.status(200).json({ live: rows });
    }
    if (op === 'live') {
      return res.status(200).json({ live: await sql("select id, name, x, y, s, score from live where updated_at > now() - interval '5 seconds' order by score desc limit 60") });
    }
    if (op === 'run' && req.method === 'POST') {
      const score = Math.floor(num(b.score)), t = num(b.t), path = Array.isArray(b.path) ? b.path.slice(0, MAX_PATH).map(v => Math.round(num(v))) : [];
      if (score < 0 || score > t * MAX_PER_SEC + 5 || path.length < 3) return res.status(400).json({ error: 'invalid run' });
      await sql('insert into runs (name, score, mode, path) values ($1, $2, $3, $4)', [clean(b.name), score, String(b.mode || 'solo').slice(0, 16), JSON.stringify(path)]);
      const r = await sql("select count(*)::int + 1 as r from runs where created_at > now() - interval '24 hours' and score > $1", [score]);
      return res.status(200).json({ rank: r[0].r });
    }
    res.setHeader('Vercel-CDN-Cache-Control', 'max-age=3, stale-while-revalidate=10');   // 50 phones share one DB read every 3 s
    const [ghosts, top, playing] = await Promise.all([
      sql(`(select name, score, path from runs where created_at > now() - interval '24 hours' order by score desc limit 4)
           union all (select name, score, path from runs order by created_at desc limit 8)`),
      sql("select name, max(score) as score from runs where created_at > now() - interval '24 hours' group by name order by score desc limit 10"),
      sql("select count(*)::int as n from live where updated_at > now() - interval '5 seconds'"),
    ]);
    return res.status(200).json({ ghosts, top, playing: playing[0].n });
  } catch (e) { console.error(e); return res.status(500).json({ error: 'ghosts unavailable' }); }
};
