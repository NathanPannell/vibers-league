// TWIST: the room graveyard. GET → the 40 most recent deaths from every player. POST {d, s} → record one.
async function sql(query, params = []) {
  const url = process.env.DATABASE_URL, host = new URL(url).hostname;
  const r = await fetch(`https://${host}/sql`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': url }, body: JSON.stringify({ query, params }) });
  if (!r.ok) throw new Error(`neon ${r.status}`);
  return (await r.json()).rows;
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'POST') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const d = Math.round(Number(b.d)), s = Number(b.s) < 0 ? -1 : 1;
      if (!(d >= 100 && d <= 100000)) return res.status(400).json({ error: 'invalid' });
      await sql('insert into graves (d, s) values ($1, $2)', [d, s]);
    }
    const rows = await sql('select d, s from graves order by id desc limit 40');
    return res.status(200).json({ graves: rows });
  } catch (e) { console.error(e); return res.status(500).json({ error: 'graveyard unavailable' }); }
};
