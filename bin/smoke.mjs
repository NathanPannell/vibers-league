#!/usr/bin/env node
// Headless smoke test + screenshots for a game folder. No npm packages: Chrome over CDP.
//   node smoke.mjs [gameDir]                 load the title, start a solo round, play 6 s, fail on any page error
//   --secs N          play N seconds (default 6)          --title-only   don't start a round
//   --shot out.png    screenshot at the end (phone size unless --size)
//   --size WxH        viewport (default 390x844, mobile)   --desktop      1280x800, not mobile
//   --at title|play   when to take the shot (default: end)  --js "expr"    evaluate after load, print the result
//   --url URL         test a live URL instead of serving gameDir (prod checks)
// Exit 0 = no exceptions, no console errors (except the local 404 for /_vercel/insights and /api/* on the static server).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, has = k => argv.includes(k);
const dir = path.resolve(argv[0] && !argv[0].startsWith('--') ? argv[0] : '.');
const secs = +arg('--secs', 6), shot = arg('--shot'), at = arg('--at', 'end'), js = arg('--js'), url0 = arg('--url');
const [W, H] = (arg('--size', has('--desktop') ? '1280x800' : '390x844')).split('x').map(Number), mobile = !has('--desktop') && !arg('--size');
const wait = ms => new Promise(r => setTimeout(r, ms));
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
if (!CHROME) { console.log('STOP: Chrome not found (set CHROME)'); process.exit(2); }
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary' };
let server, url = url0;
if (!url) {
  server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(dir, p); if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${server.address().port}/`;
}
const port = 9300 + (Math.random() * 600 | 0), prof = path.join(process.env.TEMP || '/tmp', 'vbl-smoke-' + port);
const ch = spawn(CHROME, ['--headless=new', '--mute-audio', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
let t; for (let i = 0; i < 60 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x => x.type === 'page'); } catch {} if (!t) await wait(200); }
if (!t) { console.log('STOP: Chrome did not start'); ch.kill(); process.exit(2); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const P = new Map(), errs = [];
const benign = s => /_vercel\/insights|\/api\/|favicon/.test(s);
ws.onmessage = e => { const m = JSON.parse(e.data); if (P.has(m.id)) { P.get(m.id)(m.result || m.error); P.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') errs.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split('\n').slice(0, 3).join(' | '));
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') { const s = m.params.args.map(a => a.value ?? a.description).join(' '); if (!benign(s)) errs.push('console.error: ' + s.slice(0, 300)); }
  else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') { const s = m.params.entry.text + ' ' + (m.params.entry.url || ''); if (!benign(s)) errs.push('log: ' + s.slice(0, 300)); } };
const send = (method, params = {}) => new Promise(r => { P.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r?.result?.value ?? r?.exceptionDetails?.text; };
const snap = async file => { const r = await send('Page.captureScreenshot', { format: file.endsWith('.jpg') ? 'jpeg' : 'png', quality: 85 }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); console.log('shot', file); };
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: mobile ? 2 : 1, mobile });
if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Page.navigate', { url }); await wait(3500);
const loaded = await ev('typeof window.__game');
if (loaded !== 'object') errs.push('window.__game missing: page did not boot');
if (js) console.log('js', JSON.stringify(await ev(js)));
if (shot && at === 'title') await snap(shot);
let res = {};
if (!has('--title-only') && loaded === 'object') {
  await ev("__game.start((window.__game.modes||[])[0] || 'solo')");
  if (shot && at === 'play') { await wait(Math.min(secs, 3) * 1000); await snap(shot); await wait(Math.max(0, secs - 3) * 1000); } else await wait(secs * 1000);
  res = await ev('({ state: __game.state, t: +(__game.t || 0).toFixed(1) })') || {};
  if (res.state === 'play' && !(res.t > 0)) errs.push('clock did not advance: the frame loop is stuck');
}
if (shot && at === 'end') await snap(shot);
ws.close(); ch.kill(); server && server.close();
console.log(errs.length ? 'FAIL' : 'OK', JSON.stringify({ url, size: `${W}x${H}`, ...res }));
for (const e of errs.slice(0, 12)) console.log('  ' + e);
process.exit(errs.length ? 1 : 0);
