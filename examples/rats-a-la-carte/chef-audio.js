// chef-audio.js: French bistro musette score + kitchen sfx for the rat/chef game. Self-contained (no AUD pack needed).
// API: CHEF_AUDIO.init(ctx, destNode, { muted: () => bool })  start(seed)  stop()  intensity(0..1)  duck(onBool)  sfx.*(at?)
// intensity < 0.5 = café arrangement (quiet tune passed between accordion, clarinet, guitar; harp arpeggios; room for the voice); >= 0.5 = full band.
// Song: D harmonic-minor musette waltz (3/4). Intro, A (theme), B (F major, higher), A, C (D major lift), break (clarinet solo),
// clarinet takes the theme (A), B, A, turnaround on A7, then loops to A. 128 bars: 2:47 at intensity 0 (138 bpm), 2:01 at intensity 1 (190 bpm).
(function(){
'use strict';
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function mulberry(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

let ctx = null, master, musicBus, duckG, vduck, veq, vOn = false, sfxBus, verbIn, noiseBuf, reed, accMusic, accSfx, out;
const CA = window.CHEF_AUDIO = { muted: false };
let mutedFn = null;
const isMuted = () => !!(typeof CA.muted === 'function' ? CA.muted() : CA.muted) || !!(mutedFn && mutedFn());

// ---------- graph ----------
CA.init = function(c, dest, opts){
  if(ctx === c && c) return CA;
  ctx = c; if(!ctx) return CA;
  out = dest || ctx.destination;
  mutedFn = opts && typeof opts.muted === 'function' ? opts.muted : mutedFn;
  master = ctx.createGain(); master.gain.value = isMuted() ? 0 : 1;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -8; comp.knee.value = 6; comp.ratio.value = 10; comp.attack.value = 0.001; comp.release.value = 0.12;
  master.connect(comp); comp.connect(out);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.55;
  duckG = ctx.createGain(); musicBus.connect(duckG);
  // voice duck (CHEF_AUDIO.duck): gain + a dip in the speech band, separate from the sfx ducks
  veq = F('peaking', 1300, 0.6); veq.gain.value = 0; vduck = ctx.createGain();
  duckG.connect(veq); veq.connect(vduck); vduck.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ? 0.3 : 0.5; sfxBus.connect(master);
  // small bistro room
  const len = Math.floor(ctx.sampleRate * 1.3), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for(let ch = 0; ch < 2; ch++){ const d = ir.getChannelData(ch); let lp = 0; for(let i = 0; i < len; i++){ lp += 0.35 * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.exp(-i / ctx.sampleRate * 4.2); } }
  const conv = ctx.createConvolver(); conv.buffer = ir; verbIn = ctx.createGain(); verbIn.gain.value = 0.5;
  const vret = ctx.createGain(); vret.gain.value = 0.6; verbIn.connect(conv); conv.connect(vret); vret.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  { const d = noiseBuf.getChannelData(0); for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  // reed wave: odd harmonics stronger, even present (free-reed accordion)
  const N = 24, re = new Float32Array(N), im = new Float32Array(N);
  for(let n = 1; n < N; n++) im[n] = (n % 2 ? 1 : 0.6) / n * (n > 7 ? 0.7 : 1);
  reed = ctx.createPeriodicWave(re, im);
  accMusic = accBus(musicBus, -0.08, 0.16); accSfx = accBus(sfxBus, 0, 0.22);
  return CA;
};
function accBus(dest, pan, send){
  // shared bellows tremolo
  const g = ctx.createGain(); g.gain.value = 1;
  const lfo = ctx.createOscillator(), dep = ctx.createGain(); lfo.frequency.value = 5.6; dep.gain.value = 0.11;
  lfo.connect(dep); dep.connect(g.gain); lfo.start();
  const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(dest);
  const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(verbIn);
  return g;
}
function G(v){ const g = ctx.createGain(); g.gain.value = v; return g; }
function F(type, f, q){ const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if(q != null) b.Q.value = q; return b; }
function O(type, f){ const o = ctx.createOscillator(); if(type === 'reed') o.setPeriodicWave(reed); else o.type = type; o.frequency.value = f; return o; }
function send(node, amt){ if(amt){ const s = G(amt); node.connect(s); s.connect(verbIn); } }
function pan(node, p, dest){ const s = ctx.createStereoPanner(); s.pan.value = p; node.connect(s); s.connect(dest); }
function noise(t, d){ const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.start(t, Math.random() * 1.2, d + 0.05); return s; }
function adsr(g, t, a, v, hold, rel){ g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + a + Math.max(0, hold)); g.gain.setTargetAtTime(0, t + a + Math.max(0, hold), rel); }
function perc(g, t, v, dec){ g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0008, t + dec); }

// ---------- instruments ----------
function acc(t, m, d, v, bus, voices){
  const f = mtof(m), lp = F('lowpass', Math.min(2500, f * 5 + 500), 0.6), g = ctx.createGain();
  const det = voices === 2 ? [0, 12] : [0, 13, -11];
  for(const dt of det){ const o = O('reed', f); o.detune.value = dt; o.connect(lp); o.start(t); o.stop(t + d + 0.3); }
  lp.connect(g); adsr(g, t, 0.022, v / det.length * 1.6, d - 0.04, 0.035); g.connect(bus);
}
function pizz(t, m, v){
  const f = mtof(m), o1 = O('sawtooth', f), o2 = O('triangle', f), lp = F('lowpass', 1800, 2), g = ctx.createGain();
  lp.frequency.setValueAtTime(Math.min(f * 16, 1900), t); lp.frequency.exponentialRampToValueAtTime(f * 2.2, t + 0.16);
  const m1 = G(0.45); o1.connect(m1); m1.connect(lp); o2.connect(lp); lp.connect(g); perc(g, t, v, 0.55);
  o1.start(t); o2.start(t); o1.stop(t + 0.6); o2.stop(t + 0.6); g.connect(musicBus); send(g, 0.08);
}
function clar(t, m, d, v){
  const f = mtof(m), o = O('square', f), vib = O('sine', 5.2), vd = G(0), lp = F('lowpass', 1500, 0.7), hp = F('highpass', 180), g = ctx.createGain();
  vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(f * 0.005, t + Math.min(0.5, d));
  vib.connect(vd); vd.connect(o.frequency); o.connect(lp); lp.connect(hp); hp.connect(g);
  adsr(g, t, 0.06, v, d - 0.08, 0.06); o.start(t); vib.start(t); o.stop(t + d + 0.3); vib.stop(t + d + 0.3);
  pan(g, 0.28, musicBus); send(g, 0.25);
}
function mando(t, m, v){
  const f = mtof(m), bp = F('bandpass', 1900, 0.8), g = ctx.createGain();
  for(const dt of [-7, 7]){ const o = O('sawtooth', f); o.detune.value = dt; o.connect(bp); o.start(t); o.stop(t + 0.2); }
  bp.connect(g); perc(g, t, v, 0.16); pan(g, -0.35, musicBus); send(g, 0.15);
}
function pluck(t, m, v, dec, p){   // nylon guitar / harp
  const f = mtof(m), o = O('triangle', f), o2 = O('sawtooth', f), m2 = G(0.22), lp = F('lowpass', 2400, 0.8), g = ctx.createGain();
  lp.frequency.setValueAtTime(Math.min(f * 7, 2800), t); lp.frequency.exponentialRampToValueAtTime(Math.max(f * 2, 300), t + 0.35);
  o.connect(lp); o2.connect(m2); m2.connect(lp); lp.connect(g); perc(g, t, v, dec || 0.9);
  o.start(t); o2.start(t); o.stop(t + (dec || 0.9) + 0.05); o2.stop(t + (dec || 0.9) + 0.05);
  pan(g, p == null ? 0.25 : p, musicBus); send(g, 0.22);
}
function swish(t, d, v, dest){
  const s = noise(t, d), bp = F('bandpass', 2400, 0.6), lp = F('lowpass', 5200), g = ctx.createGain();
  s.connect(bp); bp.connect(lp); lp.connect(g);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.55); g.gain.linearRampToValueAtTime(0, t + d);
  pan(g, 0.12, dest || musicBus);
}
function tap(t, v, dest){
  const s = noise(t, 0.12), bp = F('bandpass', 1700, 0.9), lp = F('lowpass', 6000), g = ctx.createGain();
  s.connect(bp); bp.connect(lp); lp.connect(g); perc(g, t, v, 0.11);
  const o = O('triangle', 210), og = ctx.createGain(); o.frequency.exponentialRampToValueAtTime(150, t + 0.05); o.connect(og); perc(og, t, v * 0.5, 0.06); o.start(t); o.stop(t + 0.08);
  pan(g, 0.1, dest || musicBus); og.connect(dest || musicBus); send(g, 0.1);
}
function kick(t, v, dest){
  const o = O('sine', 130), g = ctx.createGain(); o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
  o.connect(g); perc(g, t, v, 0.22); o.start(t); o.stop(t + 0.25); g.connect(dest || musicBus);
  const o2 = O('triangle', 260), g2 = ctx.createGain(); o2.frequency.exponentialRampToValueAtTime(110, t + 0.05); o2.connect(g2); perc(g2, t, v * 0.35, 0.06); o2.start(t); o2.stop(t + 0.08); g2.connect(dest || musicBus);
}

// ---------- the song ----------
const HM = [0, 2, 3, 5, 7, 8, 11], MAJ = [0, 2, 4, 5, 7, 9, 11];
const KEYS = { Dm: { t: 62, s: HM }, F: { t: 65, s: MAJ }, D: { t: 62, s: MAJ } };
const SECS = {
  intro: { key: 'Dm', ch: '1 5:7 1 5:7', lead: null, kind: 'intro' },
  A:     { key: 'Dm', ch: '1 1 4 4 5:7 5:7 1 1 6 6 4 4 5:7 5:7 1 1', lead: 'A', tgt: 4, kind: 'A' },
  B:     { key: 'F',  ch: '1 1 6 6 2 2 5:7 5:7 1 1 6 6 2 5:7 1 1', lead: 'B', tgt: 7, kind: 'B' },
  C:     { key: 'D',  ch: '1 1 4 4 5:7 5:7 1 1 4 4 1 6 2 5:7 1 1', lead: 'C', tgt: 6, kind: 'C' },
  brk:   { key: 'Dm', ch: '1 1 4 4 6 6 5:7 5:7', lead: null, clar: 'K', tgt: 2, kind: 'break' },
  Ac:    { key: 'Dm', ch: '1 1 4 4 5:7 5:7 1 1 6 6 4 4 5:7 5:7 1 1', lead: null, clar: 'A', tgt: 4, kind: 'A-clarinet' },
  turn:  { key: 'Dm', ch: '5:7 5:7 5:7 5:7', lead: 'T', tgt: 4, kind: 'turn' },
};
const FORM = ['intro', 'A', 'B', 'A', 'C', 'brk', 'Ac', 'B', 'A', 'turn'];   // loops back to index 1 (A)
// one bar of 3/4 = 6 eighths; numbers are scale-step offsets from a chord tone on beat 1; '-' tie, '.' rest
const ARCH = [0, 1, 3, 1, 0, 2, 4, -1];   // phrase contour the anchors follow
const PAT = [
  [0, '-', 1, 0, -1, '-'], [0, '-', '-', '-', 2, '-'], [0, 1, 2, '-', 1, 0], [0, '-', -1, 0, 2, '-'],
  [0, 1, 2, 3, 4, '-'], [0, '-', 2, '-', 4, '-'], [0, -1, 0, '-', 2, '-'], [0, '-', 1, '-', -1, '-'], [0, 2, 1, 0, -1, -2],
];
const LONG = [[0, '-', '-', '-', 1, '-'], [0, '-', '-', '-', -1, '-'], [0, '-', 2, '-', 1, '-'], [0, '-', -1, '-', 1, '-'], [0, '-', 2, '-', '-', '-']];
const CAD = [[0, '-', '-', '-', '.', '.'], [0, '-', '-', '-', -1, '-'], [0, '-', '-', '-', 1, '-']];
const TURN = [[0, 1, 2, 3, 4, 5], [6, 5, 4, 3, 2, 1], [0, 1, 2, 3, 4, '-'], [0, '-', '-', '-', '.', '.']];

function stepMidi(k, s){ const o = Math.floor(s / 7); return k.t + 12 * o + k.s[((s % 7) + 7) % 7]; }
function chordOf(tok){ const [d, x] = tok.split(':'); const r = +d - 1; const st = [r, r + 2, r + 4]; if(x === '7') st.push(r + 6); return { r, st, tok }; }

function buildSong(seed){
  const rng = mulberry(seed * 9301 + 49297);
  const pick = a => a[Math.floor(rng() * a.length)];
  const deal = a => { const b = a.slice(); for(let i = b.length - 1; i > 0; i--){ const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const plans = {};
  function plan(name, bars){
    if(plans[name]) return plans[name];
    let p;
    if(name === 'T') p = TURN;
    else {
      const src = name === 'B' ? LONG.concat(PAT.slice(0, 3)) : PAT;
      const d = deal(src), P = d.slice(0, 4), Q = [d[4 % d.length], d[5 % d.length], pick(src), pick(LONG)];
      const c1 = pick(CAD), c2 = pick(CAD);
      p = bars === 8 ? [P[0], P[1], P[2], c1, P[0], P[1], P[3], 'F'] : [P[0], P[1], P[2], c1, P[0], P[1], P[3], c2, Q[0], Q[1], Q[2], Q[3], P[0], P[1], P[2], 'F'];
    }
    return (plans[name] = p);
  }
  function melody(sec, chords, which){
    const k = KEYS[sec.key], pl = plan(which, chords.length), res = []; let prev = sec.tgt;
    chords.forEach((c, i) => {
      let pat = pl[i % pl.length];
      const fin = pat === 'F'; if(fin) pat = CAD[0];
      const offs = pat.filter(x => typeof x === 'number'), lo = Math.min(...offs), hi = Math.max(...offs);
      let best = null, bs = 1e9;
      for(let o = -14; o <= 21; o++){
        if(!c.st.some(s => ((s - o) % 7 + 7) % 7 === 0)) continue;           // o must be a chord tone
        if(fin && ((o - c.r) % 7 + 7) % 7) continue;                         // final bar lands on the root
        if(o + lo < -2 || o + hi > 12) continue;                             // range C4..A5 (D minor)
        const sc = 0.6 * Math.abs(o - prev) + (o === prev ? 3 : 0) + 0.5 * Math.abs(o - (sec.tgt + ARCH[i % 8]));
        if(sc < bs){ bs = sc; best = o; }
      }
      const bar = [];
      for(let j = 0; j < 6; j++){
        const x = pat[j];
        if(typeof x !== 'number'){ bar.push(null); continue; }
        let len = 1; while(j + len < 6 && pat[j + len] === '-') len++;
        bar.push({ m: stepMidi(k, best + x), len });
      }
      prev = best + offs[offs.length - 1];
      res.push(bar);
    });
    return res;
  }
  const bars = [], secStart = [];
  let cprev = 57;
  FORM.forEach((name, si) => {
    const sec = SECS[name], k = KEYS[sec.key], chords = sec.ch.split(' ').map(chordOf);
    const mel = sec.lead ? melody(sec, chords, sec.lead) : null, cm = sec.clar ? melody(sec, chords, sec.clar).map(bar => bar.map(n => n && { m: n.m - (sec.clar === 'A' ? 12 : 0), len: n.len })) : null;
    secStart.push(bars.length);
    chords.forEach((c, i) => {
      const tones = c.st.map(s => stepMidi(k, s));
      const pcs = tones.map(m => m % 12);
      const stab = pcs.slice(0, 3).map(pc => { let m = 55 + ((pc - 55) % 12 + 12) % 12; return m; }).sort((a, b) => a - b);
      if(c.st.length > 3) stab.push(55 + ((pcs[3] - 55) % 12 + 12) % 12);
      const stabLo = pcs.slice(0, 3).map(pc => 50 + ((pc - 50) % 12 + 12) % 12).sort((a, b) => a - b);   // D3..C#4, under the voice
      const root = 40 + ((pcs[0] - 40) % 12 + 12) % 12;   // E2..Eb3; the saw harmonics carry it on phone speakers
      const same = i > 0 && chords[i - 1].tok === c.tok;
      const fifth = root + 7 > 51 ? root - 5 : root + 7;
      // clarinet counter line: nearest chord tone to previous, in G3..G4
      let cbest = cprev, cs = 1e9;
      for(const pc of pcs) for(let m = 55; m <= 67; m++) if(m % 12 === pc){ const s = Math.abs(m - cprev) + (m === cprev ? 0.5 : 0); if(s < cs){ cs = s; cbest = m; } }
      cprev = cbest;
      bars.push({ sec: name, kind: sec.kind, si, i, n: chords.length, mel: mel && mel[i], cmel: cm && cm[i], stab, stabLo, bass: same ? fifth : root, root, counter: cbest, nextRoot: null });
    });
  });
  for(let b = 0; b < bars.length; b++) bars[b].nextRoot = bars[(b + 1) % bars.length === 0 ? secStart[1] : b + 1].root;
  return { bars, loopTo: secStart[1], rng };
}

// ---------- scheduler ----------
let song = null, timer = null, nextT = 0, barIdx = 0, slot = 0, target = 0, cur = 0, playing = false;
const bpm = () => 126 + 64 * Math.pow(cur, 1.3);   // 126 (café) .. 142 at 0.35 .. 178 at 0.85 .. 190
// Café arrangement for intensity < 0.5 (the in-game range): the tune played quietly by a different instrument per section,
// guitar/harp waltz arpeggios, pizzicato bass, brushes; layers drop out and come back by section. No held notes, no stabs.
const CAFE = {
  intro:        { mel: null,   arp: 1, bass: 1, br: 0, dyn: 0.75 },
  A:            { mel: 'acc',  arp: 1, bass: 1, br: 1, dyn: 1 },
  B:            { mel: 'clar', arp: 1, bass: 1, br: 2, dyn: 1.1 },
  C:            { mel: 'gtr',  arp: 1, bass: 1, br: 1, dyn: 1.05 },
  break:        { mel: 'clar', arp: 1, bass: 0, br: 0, dyn: 0.65 },   // the quiet part: harp + clarinet only
  'A-clarinet': { mel: 'clar', arp: 1, bass: 1, br: 1, dyn: 0.85 },
  turn:         { mel: 'acc',  arp: 0, bass: 1, br: 2, dyn: 0.9 },
};
function playCafe(t, sd, b, I){
  const L = CAFE[b.kind] || CAFE.A, dyn = L.dyn * (0.85 + 0.45 * I), n = (b.mel || b.cmel) && (b.mel || b.cmel)[slot];
  let mel = L.mel; if(b.kind === 'A' && b.si === 3) mel = 'gtr+acc';                      // second A: guitar joins the accordion
  if(n && mel){
    const d = n.len * sd * 0.9;
    if(mel === 'clar') clar(t, n.m + (n.m < 60 ? 12 : n.m >= 72 ? -12 : 0), d, 0.075 * dyn);
    if(mel.includes('acc')) acc(t, n.m, d, 0.11 * dyn, accMusic, 2);
    if(mel.includes('gtr')) pluck(t, n.m - (mel === 'gtr' ? 12 : 24), 0.3 * dyn, 0.8, -0.2);
  }
  // waltz arpeggio on guitar/harp: (bass) 3rd 5th top 5th 3rd
  if(L.arp && slot > 0){ const lo = b.stabLo, ord = [null, lo[1], lo[2], lo[0] + 12, lo[2], lo[1]]; pluck(t, ord[slot], (slot === 3 ? 0.15 : 0.11) * dyn, 0.7); }
  if(L.bass && slot === 0) pizz(t, b.bass, 0.42 * dyn);
  if(L.bass && slot === 4 && (b.i & 1) && b.kind !== 'intro') pizz(t, b.bass + 7 > 51 ? b.bass - 5 : b.bass + 7, 0.22 * dyn);
  if(L.br && slot % 2 === 0) swish(t, sd * 2, 0.028 * dyn);
  if(L.br === 2 && (slot === 2 || slot === 4)) tap(t, 0.045 * dyn);
  if(b.i === b.n - 1 && L.br && slot >= 3) tap(t + sd / 2, 0.035 * dyn);                // soft fill into the next section
}
function playSlot(t, sd){
  const b = song.bars[barIdx], I = cur, lead = b.mel && b.mel[slot], sparse = I < 0.5;
  if(sparse) return playCafe(t, sd, b, I);
  // SPARSE (I < 0.5, the in-game range while the chef talks over it): low oom-pah, pizz bass, a quiet beat-1 outline of the
  // tune, brush swishes. Leaves the 300 Hz - 3 kHz speech band mostly free. FULL (I >= 0.5): the whole musette band.
  if(lead){
    const d = lead.len * sd * 0.94, v = 0.2 + 0.06 * I;
    if(sparse){ if(slot === 0) acc(t, lead.m, Math.max(d, sd * 4.5), 0.07, accMusic, 2); }
    else if(I > 0.72 && slot === 0 && lead.len >= 2 && (barIdx & 1)){
      acc(t, lead.m, 0.055, v, accMusic); acc(t + 0.055, lead.m + (lead.m % 12 === 1 ? 1 : 2), 0.055, v, accMusic); acc(t + 0.11, lead.m, d - 0.11, v, accMusic);
    } else acc(t, lead.m, d, v, accMusic);
    if(I > 0.55) acc(t, lead.m - 12, d, 0.08 * (I - 0.4), accMusic, 2);
  }
  // clarinet: solo in the break (beat-1 outline when sparse), sustained counter-line from intensity 0.6
  if(b.cmel && b.cmel[slot]){ const n = b.cmel[slot]; if(!sparse) clar(t, n.m, n.len * sd * 0.95, 0.13); else if(slot === 0) clar(t, n.m, Math.max(n.len, 4.5) * sd, 0.07); }
  else if(!b.cmel && I > 0.6 && slot === 0 && b.kind !== 'intro') clar(t, b.counter, sd * 5.6, 0.05 + 0.05 * I);
  // oom-pah-pah: pizz bass on 1, accordion left-hand chord stabs on 2 and 3 (an octave lower when sparse)
  if(slot === 0) pizz(t, b.bass, 0.5);
  if(slot === 5 && I > 0.55 && b.kind !== 'break') pizz(t, b.nextRoot - 1, 0.32);
  if(slot === 2 || slot === 4){ const v = sparse ? 0.075 : 0.07 + 0.035 * I; for(const m of (sparse ? b.stabLo : b.stab)) acc(t, m, sd * (sparse ? 0.6 : 0.75), v, accMusic, 2); }
  if(slot === 3 && I > 0.85 && b.kind !== 'break'){ for(const m of b.stab) acc(t, m, sd * 0.5, 0.05, accMusic, 2); }
  // mandolin tremolo from 0.6
  if(I > 0.6 && b.kind !== 'break' && slot >= 2){ const top = b.stab[b.stab.length - 1] + 12; mando(t, top, 0.05 * I); mando(t + sd / 2, top, 0.04 * I); }
  // brushes
  if(slot % 2 === 0) swish(t, sd * 2, 0.03 + 0.035 * I);
  if(I >= 0.5 && (slot === 2 || slot === 4)) tap(t, 0.06 + 0.08 * I);
  if(I > 0.7 && slot === 5) tap(t, 0.04);
  if(I > 0.6 && slot === 0 && b.kind !== 'break') kick(t, 0.25 + 0.2 * I);
  if(b.i === b.n - 1 && I >= 0.5 && slot >= 3) tap(t + sd / 2, 0.05 + 0.04 * I);                // fill into the next section
}
function pump(until){
  if(!song || !ctx) return;
  while(nextT < until){
    cur += (target - cur) * 0.08;
    const sd = 30 / bpm();
    playSlot(nextT, sd);
    nextT += sd;
    if(++slot === 6){ slot = 0; if(++barIdx >= song.bars.length) barIdx = song.loopTo; }
  }
}
function tick(){
  if(!ctx) return;
  const m = isMuted();
  master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.03);
  if(!playing) return;
  if(ctx.currentTime > nextT + 0.5) nextT = ctx.currentTime + 0.05;   // tab was hidden: don't burst-catch-up
  pump(ctx.currentTime + 0.18);
}
CA.start = function(seed){
  if(!ctx) return;
  song = buildSong((seed | 0) || 1); barIdx = 0; slot = 0; nextT = ctx.currentTime + 0.08; playing = true;
  duckG.gain.cancelScheduledValues(ctx.currentTime); duckG.gain.setValueAtTime(1, ctx.currentTime);
  if(!timer) timer = setInterval(tick, 40);
};
CA.stop = function(){ playing = false; if(ctx){ duckG.gain.cancelScheduledValues(ctx.currentTime); duckG.gain.setTargetAtTime(0, ctx.currentTime, 0.08); duckG.gain.setValueAtTime(1, ctx.currentTime + 0.6); } };
// duck(on): call every frame while the chef speaks. -9 dB plus a -6 dB dip around 1.3 kHz; 0.1 s attack, 0.4 s release.
CA.duck = function(on, at){
  on = !!on; if(!ctx || on === vOn) return on; vOn = on;
  const t = typeof at === 'number' ? at : ctx.currentTime;
  for(const [p, v] of [[vduck.gain, on ? 0.355 : 1], [veq.gain, on ? -6 : 0]]){ p.cancelScheduledValues(t); p.setTargetAtTime(v, t, on ? 0.1 / 3 : 0.4 / 3); }
  return on;
};
CA.intensity = function(v){ target = Math.max(0, Math.min(1, +v || 0)); if(!playing) cur = target; return target; };
CA.state = () => ({ playing, intensity: +cur.toFixed(2), bpm: Math.round(bpm()), bar: barIdx, section: song ? song.bars[barIdx].sec : null });
CA._pump = pump;                                   // offline renders: CA._pump(untilTime)
CA._song = seed => buildSong(seed);

// ---------- sfx ----------
const last = {}, trims = {};
// per-sound trim in dB (measured against the music at intensity 1: feedback >= +3 dB, light ticks >= -6 dB)
const TRIM = { jump: 3, land: 1, knifeWarn: 5, soupWarn: 6, panWarn: 4, squeak: 5, tick: 6, pinRoll: 2, splash: 1 };
let sfxOut = null;
function S(name, fn){
  return function(at, ...a){
    if(!ctx || isMuted()) return;
    const t = typeof at === 'number' ? at : ctx.currentTime + 0.005;
    if(last[name] != null && t - last[name] < 0.04 && t >= last[name]) return;
    last[name] = t;
    if(!trims[name]){ trims[name] = G(Math.pow(10, (TRIM[name] || 0) / 20)); trims[name].connect(sfxBus); }
    sfxOut = trims[name]; fn(t, ...a);
  };
}
const R = (x = 0.06) => 1 + (Math.random() * 2 - 1) * x;
function duck(t, amt, hold){
  const g = duckG.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - amt, t, 0.012); g.setTargetAtTime(1, t + hold, 0.18);
}
function chirp(t, f0, f1, f2, d, v){
  const o = O('sine', f0), o2 = O('square', f0), vib = O('sine', 28), vd = G(f0 * 0.03), g = ctx.createGain(), m2 = G(0.12), lp = F('lowpass', 5000);
  o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + d * 0.35); o.frequency.linearRampToValueAtTime(f2, t + d);
  o2.frequency.setValueAtTime(f0, t); o2.frequency.linearRampToValueAtTime(f1, t + d * 0.35); o2.frequency.linearRampToValueAtTime(f2, t + d);
  vib.connect(vd); vd.connect(o.frequency); vd.connect(o2.frequency);
  o.connect(g); o2.connect(m2); m2.connect(lp); lp.connect(g);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setValueAtTime(v, t + d * 0.6); g.gain.linearRampToValueAtTime(0, t + d);
  for(const x of [o, o2, vib]){ x.start(t); x.stop(t + d + 0.02); }
  g.connect(sfxOut); return g;
}
function nz(t, d, type, f, q, v, dest, decay){
  const s = noise(t, d), b = F(type, f, q), g = ctx.createGain(); s.connect(b); b.connect(g);
  if(decay === false){ g.gain.setValueAtTime(v, t); } else perc(g, t, v, d);
  g.connect(dest || sfxOut); return { s, b, g };
}
function blip(t, f0, f1, d, v, type, dest){
  const o = O(type || 'sine', f0), g = ctx.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
  o.connect(g); perc(g, t, v, d); o.start(t); o.stop(t + d + 0.02); g.connect(dest || sfxOut); return g;
}
function metal(t, f, ratios, amps, decs, v, sendAmt){
  const g = G(1); g.connect(sfxOut); send(g, sendAmt);
  ratios.forEach((r, i) => { for(const dt of [0, 2.5]){ const o = O('sine', f * r + dt), og = ctx.createGain(); o.connect(og); perc(og, t, v * amps[i] * 0.5, decs[i]); og.connect(g); o.start(t); o.stop(t + decs[i] + 0.05); } });
}
let tickN = 0, chefN = 0;
CA.sfx = {
  // rat hop: tiny squeak + soft push-off
  jump: S('jump', t => { const r = R(); chirp(t, 2300 * r, 3000 * r, 2600 * r, 0.075, 0.09); blip(t, 170 * r, 360 * r, 0.08, 0.28, 'triangle'); nz(t, 0.025, 'highpass', 2500, 0.7, 0.06); }),
  // little paws on the counter
  land: S('land', t => { const r = R(); blip(t, 150 * r, 62, 0.09, 0.45); nz(t, 0.05, 'lowpass', 900, 0.7, 0.22); nz(t + 0.018, 0.015, 'bandpass', 3500, 1, 0.05); }),
  // knife lifted: blade scraping on steel, ringing
  knifeWarn: S('knifeWarn', t => {
    duck(t, 0.3, 0.55);
    const n = nz(t, 0.5, 'bandpass', 2400, 7, 0, null, false);
    n.b.frequency.setValueAtTime(2200, t); n.b.frequency.exponentialRampToValueAtTime(5200, t + 0.42);
    n.g.gain.setValueAtTime(0, t); n.g.gain.linearRampToValueAtTime(0.55, t + 0.3); n.g.gain.linearRampToValueAtTime(0, t + 0.48);
    metal(t + 0.3, 1450 * R(0.03), [1, 1.51, 2.63], [1, 0.6, 0.35], [0.7, 0.5, 0.3], 0.12, 0.3);
  }),
  // chop: cleaver into the wooden board
  chop: S('chop', t => {
    duck(t, 0.5, 0.22);
    nz(t, 0.02, 'bandpass', 2600, 1, 0.5);
    blip(t, 150 * R(), 62, 0.2, 0.9);
    nz(t, 0.14, 'bandpass', 640 * R(), 6, 1.4);
    nz(t + 0.06, 0.08, 'bandpass', 820, 6, 0.4);
    blip(t, 3100, 3050, 0.16, 0.025);
  }),
  // soup about to spill: bubbling simmer (dur seconds)
  soupWarn: S('soupWarn', (t, dur = 1.3) => {
    duck(t, 0.25, dur);
    const bed = nz(t, dur, 'lowpass', 520, 1, 0, null, false);
    bed.g.gain.setValueAtTime(0, t); bed.g.gain.linearRampToValueAtTime(0.16, t + dur * 0.7); bed.g.gain.linearRampToValueAtTime(0, t + dur);
    const n = Math.round(13 * dur);
    for(let i = 0; i < n; i++){
      const bt = t + Math.random() * dur * 0.95, f = 260 + Math.random() * 420, o = O('sine', f), g = ctx.createGain();
      o.frequency.setValueAtTime(f, bt); o.frequency.exponentialRampToValueAtTime(f * 1.9, bt + 0.04);
      o.connect(g); perc(g, bt, 0.12 + 0.1 * (bt - t) / dur, 0.06); o.start(bt); o.stop(bt + 0.07); g.connect(sfxOut);
    }
  }),
  // hot soup hits the counter: glop + splash + sizzle
  splash: S('splash', t => {
    duck(t, 0.45, 0.4);
    blip(t, 190, 55, 0.22, 0.7);
    const sp = nz(t, 0.5, 'bandpass', 1900, 0.8, 0.75); sp.b.frequency.exponentialRampToValueAtTime(450, t + 0.45);
    for(let i = 0; i < 5; i++){ const dt = t + 0.08 + Math.random() * 0.35; blip(dt, 900 + Math.random() * 800, 1900, 0.04, 0.07); }
    const sz = nz(t + 0.05, 1.1, 'highpass', 3200, 0.7, 0, null, false);
    for(let x = 0; x < 1.1; x += 0.012) sz.g.gain.setValueAtTime((Math.random() < 0.35 ? 0.16 : 0.04) * (1 - x / 1.1), t + 0.05 + x);
    sz.g.gain.setValueAtTime(0, t + 1.16);
  }),
  // rolling pin sweeping across: wooden rumble with roll ticks (dur seconds)
  pinRoll: S('pinRoll', (t, dur = 1.3) => {
    duck(t, 0.3, dur);
    const env = G(0); env.connect(sfxOut);
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(1, t + 0.15); env.gain.setValueAtTime(1, t + dur - 0.3); env.gain.linearRampToValueAtTime(0, t + dur);
    const n = nz(t, dur, 'lowpass', 280, 2.5, 0.6, env, false);
    const am = O('sine', 8.5), ad = G(0.3); am.connect(ad); ad.connect(n.g.gain); am.start(t); am.stop(t + dur);
    const o = O('sawtooth', 58), lp = F('lowpass', 320, 1), og = G(0.22); o.frequency.setValueAtTime(52, t); o.frequency.linearRampToValueAtTime(70, t + dur * 0.5); o.frequency.linearRampToValueAtTime(54, t + dur);
    o.connect(lp); lp.connect(og); og.connect(env); o.start(t); o.stop(t + dur);
    for(let x = 0.05; x < dur - 0.1; x += 0.17) nz(t + x, 0.03, 'bandpass', 900 * R(0.15), 3, 0.18, env);
  }),
  // frying pan swung: rising whoosh
  panWarn: S('panWarn', t => {
    duck(t, 0.3, 0.5);
    const n = nz(t, 0.55, 'bandpass', 350, 1.3, 0, null, false);
    n.b.frequency.setValueAtTime(320, t); n.b.frequency.exponentialRampToValueAtTime(2300, t + 0.48);
    n.g.gain.setValueAtTime(0, t); n.g.gain.linearRampToValueAtTime(0.7, t + 0.44); n.g.gain.linearRampToValueAtTime(0, t + 0.54);
  }),
  // pan slam: cast-iron clang + thump
  clang: S('clang', t => {
    duck(t, 0.6, 0.55);
    nz(t, 0.025, 'bandpass', 3000, 1, 0.45);
    blip(t, 115, 44, 0.22, 0.85);
    metal(t, 300 * R(0.04), [1, 2.32, 4.25, 6.63, 9.38], [1, 0.6, 0.4, 0.22, 0.1], [1.3, 0.95, 0.65, 0.45, 0.28], 0.26, 0.35);
  }),
  // rat squished: eek-eek + poof
  squeak: S('squeak', t => {
    duck(t, 0.35, 0.4);
    const r = R(0.08); chirp(t, 2500 * r, 3300 * r, 1700 * r, 0.17, 0.13); chirp(t + 0.19, 2600 * r, 2700 * r, 900 * r, 0.22, 0.11);
    nz(t + 0.02, 0.14, 'lowpass', 1300, 0.7, 0.25);
  }),
  // the chef announces a new hazard: accordion flourish, a different one each time
  chef: S('chef', t => {
    duck(t, 0.6, 0.75);
    const k = KEYS.Dm, v = 0.22, sp = 0.052, which = chefN++ % 3;
    let steps = which === 0 ? [0, 1, 2, 3, 4, 5, 6, 7] : which === 1 ? [4, 6, 8, 10, 11, 10, 8, 7] : [-3, -1, 0, 2, 4, 6, 7, 9];
    steps.forEach((s, i) => acc(t + i * sp, stepMidi(k, s), sp * 0.95, v, accSfx));
    const e = t + steps.length * sp, end = which === 2 ? 9 : 7;
    acc(e, stepMidi(k, end), 0.42, v * 1.1, accSfx);
    for(const m of [62, 65, 69]) acc(e, m, 0.4, 0.09, accSfx, 2);
    blip(e, 147, 70, 0.3, 0.35, 'triangle'); tap(e, 0.18, sfxOut);
  }),
  // round survived: musette fanfare in D major
  survive: S('survive', t => {
    duck(t, 0.9, 2.6);
    const sp = 0.11, run = [62, 66, 69, 74];
    run.forEach((m, i) => { acc(t + i * sp, m, sp * 0.95, 0.22, accSfx); });
    const e = t + run.length * sp;
    acc(e, 78, 0.28, 0.24, accSfx); acc(e + 0.3, 76, 0.14, 0.2, accSfx); acc(e + 0.45, 78, 0.14, 0.2, accSfx); acc(e + 0.6, 81, 1.1, 0.25, accSfx);
    for(const at of [e, e + 0.6]) for(const m of [62, 66, 69, 74]) acc(at, m, at === e ? 0.25 : 1.1, 0.08, accSfx, 2);
    for(let i = 0; i < 8; i++) tap(t + i * 0.055, 0.06 + i * 0.015, sfxOut);
    kick(e, 0.5, sfxOut); kick(e + 0.6, 0.6, sfxOut);
    blip(e + 0.6, 147, 146, 0.9, 0.3, 'triangle');
  }),
  // last-10-seconds tick: wood block tick/tock; tick(at, true) for the final 3 s
  tick: S('tick', (t, urgent) => {
    const f = (tickN++ & 1 ? 950 : 1250) * (urgent ? 1.3 : 1);
    blip(t, f, f * 0.97, 0.06, urgent ? 0.5 : 0.38); nz(t, 0.018, 'bandpass', 2600, 4, 0.25);
  }),
};
CA.SFX = Object.keys(CA.sfx);
})();
