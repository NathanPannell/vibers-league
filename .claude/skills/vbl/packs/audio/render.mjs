#!/usr/bin/env node
// Render every AUD style and sfx to WAV with headless Chrome (OfflineAudioContext), print levels.
//   node render.mjs            → renders/*.wav + renders/levels.json, prints a table, exits 1 on a failed check
//   node render.mjs --serve    → just serve render.html for live audition in your own browser
//   --style-file my-style.js   → also load a file of AUD.add('name', {...}) calls (a game's own style)
//   --only name[,name]         → render only these styles · --no-sfx → skip the sfx renders (fast: ~10 s per style)
// No npm packages. Chrome: $CHROME, or the usual install paths.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');                 // packs/ (so ../code/audio.js resolves)
const out = path.join(here, 'renders');
const argv = process.argv.slice(2), arg = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const serveOnly = argv.includes('--serve'), styleFile = arg('--style-file') && path.resolve(arg('--style-file'));
if(styleFile && !fs.existsSync(styleFile)){ console.log('STOP: no file ' + styleFile); process.exit(1); }
const query = [styleFile && 'extra=/extra.js', arg('--only') && 'only=' + encodeURIComponent(arg('--only')), argv.includes('--no-sfx') && 'nosfx=1'].filter(Boolean);
fs.mkdirSync(out, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wav': 'audio/wav', '.md': 'text/plain' };
let results = null, chrome = null, finished = false;

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if(req.method === 'POST'){
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      if(u.pathname === '/save'){
        const name = u.searchParams.get('name') || '';
        if(!/^[\w.-]+\.wav$/.test(name)){ res.writeHead(400); return res.end('bad name'); }
        fs.writeFileSync(path.join(out, name), body); process.stdout.write('.');
      } else if(u.pathname === '/results'){
        results = JSON.parse(body.toString()); fs.writeFileSync(path.join(out, 'levels.json'), JSON.stringify(results, null, 2));
      } else if(u.pathname === '/log') console.log('\n' + body.toString());
      res.writeHead(200); res.end('ok');
    });
    return;
  }
  if(u.pathname === '/extra.js' && styleFile){ res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }); return res.end(fs.readFileSync(styleFile)); }
  if(u.pathname === '/done'){ res.writeHead(200); res.end('bye'); return finish(); }
  const file = path.normalize(path.join(root, decodeURIComponent(u.pathname)));
  if(!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()){ res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});

function findChrome(){
  const c = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  return c.find(p => p && fs.existsSync(p));
}

const f1 = x => (x >= 0 ? ' ' : '') + x.toFixed(1);
function finish(){
  if(finished) return; finished = true;
  if(chrome) try { chrome.kill(); } catch {}
  server.close();
  if(!results){ console.log('\nNo results (see errors above).'); process.exit(1); }
  console.log('\n\nMUSIC (dBFS)       peak   rms  | L1 rms | L5 rms  L5 peak | full L5: peak   rms   st400max | end peak');
  let bad = 0;
  for(const r of results.music){
    const ok = r.buildPeak < -1 && r.fullPeak < -1 && r.endPeak < -1 && r.fullRms >= -19 && r.fullRms <= -13;
    if(!ok) bad++;
    console.log(`${r.style.padEnd(16)} RMS by level L1..L5: ${r.perL.map(x => x === null ? '-' : x.toFixed(1)).join(' / ')}   CPU at L5: ${r.srcPerSec.toFixed(0)} sources/s, ${r.maxVoices} max concurrent`);
    console.log(`${''.padEnd(16)} full L5: crest ${r.crest.toFixed(1)} dB, energy >2 kHz ${r.hf2.toFixed(1)} %, >4 kHz ${r.hf4.toFixed(1)} %, >8 kHz ${r.hf8.toFixed(2)} %, in clipper knee ${r.knee.toFixed(3)} %`);
    console.log(`${(r.style + '_build').padEnd(16)} ${f1(r.buildPeak)} ${f1(r.buildRms)} | ${f1(r.L1rms)} | ${f1(r.L5rms)}  ${f1(r.L5peak)}  |        ${f1(r.fullPeak)} ${f1(r.fullRms)}  ${f1(r.fullST400max)}  | ${f1(r.endPeak)}  ${ok ? 'ok' : 'CHECK'}`);
  }
  console.log('\nSFX (dBFS)   peak   st100max  over-music');
  for(const r of results.sfx){
    const light = ['press', 'click', 'pop', 'jump', 'land', 'shoot', 'whoosh'].includes(r.sfx), ok = r.peak < -1 && r.overMusic >= (light ? -6 : 3);
    if(!ok) bad++;
    console.log(`${r.sfx.padEnd(9)} ${f1(r.peak)}   ${f1(r.st100max)}     ${(r.overMusic >= 0 ? '+' : '') + r.overMusic.toFixed(1)}  ${ok ? 'ok' : 'CHECK'}`);
  }
  if(results.sampled){
    console.log('\nSAMPLED lofiS: cold load ' + results.sampled.coldLoadMs.toFixed(0) + ' ms total');
    for(const [g, v] of Object.entries(results.sampled.perInstrument)) console.log(`  ${g.padEnd(20)} ${v.files} files ${(v.bytes / 1024).toFixed(0)} KB  fetched ${v.fetchMs.toFixed(0)} ms  ready ${v.readyMs.toFixed(0)} ms  failed ${v.failed}`);
    const c = results.sampled.compare; console.log(`  synth lofi L4: peak ${f1(c.synth.peak)} rms ${f1(c.synth.rms)} >4k ${c.synth.hf4.toFixed(1)} %   sampled: peak ${f1(c.sampled.peak)} rms ${f1(c.sampled.rms)} >4k ${c.sampled.hf4.toFixed(1)} %`);
  }
  for(const r of results.mix){ const ok = r.peak < -1; if(!ok) bad++; console.log(`mix_${r.style}  peak ${f1(r.peak)} rms ${f1(r.rms)} ${ok ? 'ok' : 'CHECK'}`); }
  console.log(`\nTargets: peak < -1 dBFS; music full-intensity RMS -19..-13 (aim -18..-14); feedback sfx short-term max >= +3 dB over music median, light ticks (press click pop jump land shoot whoosh) >= -6 dB.`);
  console.log(`WAVs: ${out}`);
  process.exit(bad ? 1 : 0);
}

server.listen(0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/audio/render.html`;
  if(serveOnly){ console.log('Audition page: ' + url + (query.length ? '?' + query.join('&') : '') + '  (Ctrl+C to stop)'); return; }
  const exe = findChrome();
  if(!exe){ console.log('STOP: Chrome not found; set CHROME=/path/to/chrome'); process.exit(1); }
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'aud-chrome-'));
  chrome = spawn(exe, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', `--user-data-dir=${prof}`, url + '?' + ['auto=1', ...query].join('&')], { stdio: 'ignore' });
  process.stdout.write('rendering');
  setTimeout(() => { console.log('\nSTOP: timed out after 300 s'); finish(); }, 300000);
});
