#!/usr/bin/env node
// Share card for WhatsApp / iMessage / Slack / X: a real picture of the game + correct meta tags.
// Run from the game folder once the game has its real look (by 50:00), then ship:
//   node ../vibers-league/bin/og.mjs "Title" "One-sentence pitch" [--at title|play]   → og.jpg + meta tags in index.html
//   node ../vibers-league/bin/og.mjs --check [url]                                    → what WhatsApp will see on prod
// WhatsApp rules it enforces: absolute https og:image, image ≤ 300 KB (bigger ones show no picture), 1200x630,
// og:title + og:description present, and a ?v= on the image URL so a changed card isn't hidden by WhatsApp's cache.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
const argv = process.argv.slice(2), has = k => argv.includes(k), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const meta = (html, re) => (html.match(re) || [])[1];

async function check(url) {
  const page = await (await fetch(url, { headers: { 'user-agent': 'WhatsApp/2.23.20.0 A' } })).text();
  const img = meta(page, /<meta property="og:image" content="([^"]+)"/), title = meta(page, /<meta property="og:title" content="([^"]+)"/),
    desc = meta(page, /<meta property="og:description" content="([^"]+)"/);
  const bad = [];
  if (!title || /__TITLE__/.test(title)) bad.push('og:title missing or still a template token');
  if (!desc || /__DESC__|\\'/.test(desc)) bad.push('og:description missing, a template token, or has a stray backslash');
  if (!img || !/^https:\/\//.test(img)) bad.push('og:image must be an absolute https URL');
  let kb = 0, type = '';
  if (img) { const r = await fetch(img); const b = Buffer.from(await r.arrayBuffer()); kb = Math.round(b.length / 1024); type = r.headers.get('content-type') || '';
    if (!r.ok) bad.push(`og:image returns ${r.status}`); if (!/^image\//.test(type)) bad.push(`og:image content-type is ${type}`);
    if (kb > 300) bad.push(`og:image is ${kb} KB: WhatsApp shows no picture above ~300 KB`); }
  console.log(JSON.stringify({ url, title, desc, img, kb, type }, null, 1));
  console.log(bad.length ? 'FAIL\n  ' + bad.join('\n  ') : 'OK: WhatsApp will show the picture, title and description (a link pasted before this change may stay cached in old chats)');
  process.exit(bad.length ? 1 : 0);
}

if (has('--check')) {
  const html = fs.existsSync('index.html') ? fs.readFileSync('index.html', 'utf8') : '';
  const url = argv.find(a => /^https?:/.test(a)) || meta(html, /<meta property="og:url" content="([^"]+)"/);
  if (!url) { console.log('STOP: give the URL: og.mjs --check https://…'); process.exit(1); }
  await check(url);
} else {
  const [title, desc] = argv.filter(a => !a.startsWith('--') && !['title', 'play'].includes(a));
  if (!title || !desc) { console.log('usage: og.mjs "Title" "One-sentence pitch" [--at title|play]  ·  og.mjs --check [url]'); process.exit(1); }
  let html = fs.readFileSync('index.html', 'utf8');
  const site = (meta(html, /<meta property="og:url" content="([^"]+)"/) || '').replace(/\/$/, '');
  if (!/^https:\/\//.test(site)) { console.log('STOP: og:url in index.html is not the https site URL (new-game.sh sets it)'); process.exit(1); }
  // 1. picture: the real game at 1200x630 (title screen by default; --at play for an action shot)
  const at = arg('--at', 'title'), png = path.resolve('og-shot.png');
  execFileSync('node', [path.join(here, 'smoke.mjs'), '.', '--size', '1200x630', '--shot', png, '--at', at, '--secs', '4', ...(at === 'title' ? ['--title-only'] : [])], { stdio: 'inherit' });
  // 2. ≤ 300 KB jpeg: re-encode in headless Chrome (canvas.toBlob), stepping quality down until it fits
  const out = path.resolve('og.jpg'), b64 = fs.readFileSync(png).toString('base64');
  const conv = path.resolve('work/og/index.html'); fs.mkdirSync(path.dirname(conv), { recursive: true });
  fs.writeFileSync(conv, `<script>window.__go=async q=>{const i=new Image();i.src='data:image/png;base64,${b64}';await i.decode();const c=document.createElement('canvas');c.width=1200;c.height=630;c.getContext('2d').drawImage(i,0,0,1200,630);return c.toDataURL('image/jpeg',q).split(',')[1];};window.__game={}</script>`);
  let q = 0.86, data;
  for (; q > 0.4; q -= 0.08) {
    const r = execFileSync('node', [path.join(here, 'smoke.mjs'), path.dirname(conv), '--title-only', '--js', `window.__go(${q.toFixed(2)})`], { encoding: 'utf8' }).split('\n').find(l => l.startsWith('js '));
    data = Buffer.from(JSON.parse(r.slice(3)), 'base64'); if (data.length <= 280 * 1024) break;
  }
  fs.writeFileSync(out, data); fs.rmSync(png, { force: true });
  // 3. meta tags: title, description, image with a cache-buster, size + type + alt
  const v = Date.now().toString(36), img = `${site}/og.jpg?v=${v}`;
  const set = (re, tag) => { html = re.test(html) ? html.replace(re, tag) : html.replace('</head>', tag + '\n</head>'); };
  set(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  set(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`);
  set(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`);
  set(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`);
  set(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${img}">`);
  set(/<meta property="og:image:type" content="[^"]*">/, `<meta property="og:image:type" content="image/jpeg">`);
  set(/<meta property="og:image:alt" content="[^"]*">/, `<meta property="og:image:alt" content="${esc(title)}: game screenshot">`);
  set(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${img}">`);
  set(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${esc(title)}">`);
  set(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${esc(desc)}">`);
  fs.writeFileSync('index.html', html);
  console.log(`og.jpg ${Math.round(data.length / 1024)} KB (q ${q.toFixed(2)}) · meta tags set · image ${img}\nNext: ship, then node ${path.join(here, 'og.mjs').replace(/\\/g, '/')} --check`);
}
