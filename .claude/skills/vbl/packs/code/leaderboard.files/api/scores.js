// PACK 3: global leaderboard. GET /api/scores → top 10. POST /api/scores {name, score, t, mode} → {rank, top}.
// Talks to Neon over its HTTP SQL endpoint with plain fetch: no npm, no build step.
// Env: DATABASE_URL (set by bin/pack-leaderboard.sh after the bell).
const MAX_PER_SEC = 60;          // plausibility cap: score can't exceed t * MAX_PER_SEC. Tune per game.
const MAX_SCORE = 1e7;
// 40 posts per IP per minute: phones on mobile data share carrier IPs (50 people in one room).

async function sql(query, params = []) {
  const url = process.env.DATABASE_URL;
  const host = new URL(url).hostname;
  const r = await fetch(`https://${host}/sql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': url },
    body: JSON.stringify({ query, params }),
  });
  if (!r.ok) throw new Error(`neon ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).rows;
}
const top = mode => sql(
  'select name, score from scores where mode = $1 order by score desc, created_at asc limit 10', [mode]);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const mode = String((req.query && req.query.mode) || (req.body && req.body.mode) || 'solo').slice(0, 16);
    if (req.method === 'GET') return res.status(200).json({ top: await top(mode) });
    if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const name = String(b.name || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    const score = Math.floor(Number(b.score)), t = Number(b.t);
    if (!name || !Number.isFinite(score) || score < 1 || score > MAX_SCORE || !(t >= 1) || score > t * MAX_PER_SEC)
      return res.status(400).json({ error: 'invalid score' });
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
    const recent = await sql("select count(*)::int as n from scores where ip = $1 and created_at > now() - interval '1 minute'", [ip]);
    if (recent[0].n >= 40) return res.status(429).json({ error: 'slow down' });
    await sql('insert into scores (name, score, mode, ip) values ($1, $2, $3, $4)', [name, score, mode, ip]);
    const rank = await sql('select count(*)::int + 1 as r from scores where mode = $1 and score > $2', [mode, score]);
    return res.status(200).json({ rank: rank[0].r, top: await top(mode) });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'leaderboard unavailable' });
  }
};
