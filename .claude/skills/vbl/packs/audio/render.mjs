#!/usr/bin/env node
// Render every AUD style and sfx to WAV with headless Chrome (OfflineAudioContext), print levels.
//   node render.mjs            → renders/*.wav + renders/levels.json, prints a table, exits 1 on a failed check
//   node render.mjs --serve    → just serve render.html for live audition in your own browser
//   --style-file my-style.js   → also load a file of AUD.add('name', {...}) calls (a game's own style)
//   --only name[,name]         → render only these styles · --no-sfx → skip the sfx renders (fast: ~10 s per style)
//   --compose boss:42[,lofiS:7] → compose + render whole songs (game-like level ramp), print section maps and repetition;
//                                 --secs 60 renders only the first minute (the quick check), --out long names them long_<base>.wav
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
const query = [styleFile && 'extra=/extra.js', arg('--only') && 'only=' + encodeURIComponent(arg('--only')), argv.includes('--no-sfx') && 'nosfx=1',
  arg('--compose') && 'compose=' + encodeURIComponent(arg('--compose')), arg('--secs') && 'secs=' + +arg('--secs'), arg('--out') && 'out=' + encodeURIComponent(arg('--out'))].filter(Boolean);
const T0 = Date.now();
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
        results = JSON.parse(body.toString()); fs.writeFileSync(path.join(out, results.long ? 'long.json' : 'levels.json'), JSON.stringify(results, null, 2));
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
  if(results.long){
    let bad = 0;
    for(const r of results.long){
      const ok = r.peak < -1 && r.rms >= -21 && r.rms <= -13 && r.repeats8 === 0 && r.knee <= 0.3;
      if(!ok) bad++;
      console.log(`\n\n${r.name}: ${r.title}`);
      console.log(`  ${r.bars} bars, ${r.distinct} distinct (${(100 * r.distinct / r.bars).toFixed(0)} %), back-to-back identical 8-bar blocks: ${r.repeats8} (with the level ramp: ${r.repeats8ramp}); loops to A at ${r.loopAt} s`);
      console.log(`  rendered ${r.secs} s: peak ${f1(r.peak)} rms ${f1(r.rms)} crest ${r.crest.toFixed(1)} st400max ${f1(r.st400max)} | >4 kHz ${r.hf4.toFixed(1)} % >8 kHz ${r.hf8.toFixed(2)} % knee ${r.knee.toFixed(3)} % | compose ${r.composeMs.toFixed(0)} ms, render ${(r.renderMs / 1000).toFixed(1)} s  ${ok ? 'ok' : 'CHECK'}`);
      console.log('  time   section     bars  L   rms   layers');
      for(const m of r.map) console.log(`  ${(Math.floor(m.t / 60) + ':' + String(Math.floor(m.t % 60)).padStart(2, '0')).padStart(5)}  ${m.kind.padEnd(10)}  ${String(m.bars).padStart(3)}  ${m.L}  ${f1(m.rms)}  ${m.layers}`);
      console.log(`  file: renders/${r.file} (mono 24 kHz)`);
    }
    console.log(`\nTargets: peak < -1 dBFS, whole-song RMS -21..-13, no back-to-back identical 8-bar block, knee <= 0.3 %. Wall time ${((Date.now() - T0) / 1000).toFixed(1)} s.`);
    process.exit(bad ? 1 : 0);
  }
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
  const lim = arg('--compose') ? 900 : 300; setTimeout(() => { console.log(`\nSTOP: timed out after ${lim} s`); finish(); }, lim * 1000);
});
