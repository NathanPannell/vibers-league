#!/usr/bin/env node
// VBL action tracker: one timeline per game in <game>/timeline.tsv.
// Active game = cwd if it has .clock, else the path in dryruns/.game.
//   node bin/track.mjs start <game-folder> [label] | log <event> [ms] [detail] | hook prompt|stop | now | report
// Columns: iso time, clock mm:ss, event, ms, detail.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pointer = path.join(kit, 'dryruns', '.game');
const [cmd, ...args] = process.argv.slice(2);
function gameDir() {
  if (fs.existsSync(path.join(process.cwd(), '.clock'))) return process.cwd();
  if (fs.existsSync(pointer)) { const d = fs.readFileSync(pointer, 'utf8').trim(); if (fs.existsSync(path.join(d, '.clock'))) return d; }
  return null;
}
const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const clean = (s) => String(s ?? '').replace(/[\t\r\n]+/g, ' ').slice(0, 160);
const t0of = (dir) => Number(fs.readFileSync(path.join(dir, '.clock'), 'utf8'));
function append(dir, event, ms = '', detail = '') {
  const now = Date.now();
  fs.appendFileSync(path.join(dir, 'timeline.tsv'), [new Date(now).toISOString(), mmss(now - t0of(dir)), event, ms, clean(detail)].join('\t') + '\n');
}
function rows(dir) {
  const f = path.join(dir, 'timeline.tsv');
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => {
    const [iso, clock, event, ms, detail] = l.split('\t');
    return { t: Date.parse(iso), clock, event, ms: ms === '' || ms == null ? null : Number(ms), detail };
  });
}
const fmt = (v) => (v >= 60000 ? mmss(v) : (v / 1000).toFixed(1) + 's');
const stats = (xs) => {
  if (!xs.length) return 'none yet';
  const sum = xs.reduce((a, b) => a + b, 0);
  return `n=${xs.length}  avg ${fmt(sum / xs.length)}  min ${fmt(Math.min(...xs))}  max ${fmt(Math.max(...xs))}  total ${fmt(sum)}`;
};
if (cmd === 'start') {
  const dir = path.resolve(args[0] || process.cwd());
  fs.writeFileSync(path.join(dir, '.clock'), String(Date.now()));
  fs.writeFileSync(pointer, dir);
  append(dir, 'clock-start', '', args.slice(1).join(' '));
  console.log(`CLOCK STARTED ${new Date().toLocaleTimeString()}  timeline: ${path.join(dir, 'timeline.tsv')}`);
} else if (cmd === 'log') {
  const dir = gameDir(); if (!dir) process.exit(0);
  const [event, ms, ...rest] = args;
  append(dir, event, ms ?? '', rest.join(' '));
  if (event === 'ship') { // iteration = latest prompt -> the ship that lands it
    const r = rows(dir);
    const lastPrompt = [...r].reverse().find((x) => x.event === 'prompt');
    const prevShip = r.filter((x) => x.event === 'ship').slice(-2, -1)[0];
    if (lastPrompt && (!prevShip || prevShip.t < lastPrompt.t)) append(dir, 'iteration', Date.now() - lastPrompt.t, `prompt at ${lastPrompt.clock}: ${lastPrompt.detail}`);
  }
} else if (cmd === 'hook') {
  let input = ''; try { input = fs.readFileSync(0, 'utf8'); } catch {}
  const dir = gameDir(); if (!dir) process.exit(0);
  let j = {}; try { j = JSON.parse(input || '{}'); } catch {}
  const who = process.env.VBL_ROLE || (j.session_id ? 's:' + String(j.session_id).slice(0, 6) : '');   // two chats share one timeline
  if (args[0] === 'prompt') append(dir, 'prompt', '', (who ? `[${who}] ` : '') + (j.prompt || ''));
  else if (args[0] === 'stop') {
    const lp = [...rows(dir)].reverse().find((x) => x.event === 'prompt');
    append(dir, 'turn-end', lp ? Date.now() - lp.t : '', (who ? `[${who}] ` : '') + (lp ? `turn for prompt at ${lp.clock}` : ''));
  }
} else if (cmd === 'now') {
  const dir = gameDir(); if (!dir) { console.log('no clock running'); process.exit(0); }
  const el = Date.now() - t0of(dir);
  console.log(`${mmss(el)} elapsed, ${mmss(Math.max(0, 3600000 - el))} left (twist 30:00, freeze 55:00)`);
} else if (cmd === 'report') {
  const dir = gameDir(); if (!dir) { console.log('no clock running'); process.exit(0); }
  const r = rows(dir);
  const ms = (e) => r.filter((x) => x.event === e && x.ms != null && !isNaN(x.ms)).map((x) => x.ms);
  console.log(`Game: ${dir}\nClock: ${mmss(Date.now() - t0of(dir))} elapsed\n`);
  console.log(`Ships (save -> live on prod)   ${stats(ms('ship'))}`);
  console.log(`  vercel deploy step           ${stats(ms('deploy-vercel'))}`);
  console.log(`  wait until served            ${stats(ms('deploy-live'))}`);
  console.log(`Iterations (prompt -> live)    ${stats(ms('iteration'))}`);
  console.log(`Claude turns (prompt -> done)  ${stats(ms('turn-end'))}`);
  console.log(`Prompts                        ${r.filter((x) => x.event === 'prompt').length}`);
  { const pub = r.filter((x) => x.event === 'publish'); if (pub.length) console.log(`Asset publishes                ${pub.length}  (${[...new Set(pub.map((x) => String(x.detail).split(':')[0]))].join(', ')})`); }
  for (const e of ['new-game', 'bell', 'rollback', 'pack']) if (ms(e).length) console.log(`${e.padEnd(31)}${stats(ms(e))}`);
  console.log('\nTimeline');
  for (const x of r) console.log(`  ${x.clock}  ${x.event.padEnd(13)} ${(x.ms == null || isNaN(x.ms) ? '' : fmt(x.ms)).padStart(7)}  ${x.detail}`);
} else console.log('usage: track.mjs start <dir> [label] | log <event> [ms] [detail] | hook prompt|stop | now | report');
