// ---- PACK: audio (data-driven music engine, 5 styles, layered sfx; AUD.style('lofi')) ----
// Upgrades the template's `sfx` and `music` IN PLACE: the same calls (sfx.point(), music.start()...) now
// go through a mix bus (compressor, generated reverb, delay, soft clipper) and a real song engine.
// Songs are DATA (key, tempo, chords, 16-step patterns, melody, form): a new style is a new object, see
// AUD.add(). Layers follow `level`: L1 pad+kick/hats, L2 +snare+bass, L3 +arp, L4 +lead, L5 hype.
// Level up = stinger, game over = win/lose cadence. Respects muted, paused and state.
// Pick a style: THEME.sound = 'lofi' (or AUD.style('lofi')). Docs: packs/audio/README.md.
const AUD = (() => {
  // ---------------- theory ----------------
  const PC = { C:0, 'C#':1, Db:1, D:2, 'D#':3, Eb:3, E:4, F:5, 'F#':6, Gb:6, G:7, 'G#':8, Ab:8, A:9, 'A#':10, Bb:10, B:11 };
  const SCALES = { major:[0,2,4,5,7,9,11], minor:[0,2,3,5,7,8,10], dorian:[0,2,3,5,7,9,10], mixo:[0,2,4,5,7,9,10],
                   harm:[0,2,3,5,7,8,11], lydian:[0,2,4,6,7,9,11], phryg:[0,1,3,5,7,8,10] };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const mod12 = n => ((n % 12) + 12) % 12;
  const sdeg = (sc, d) => { const i = d - 1, o = Math.floor(i / 7); return sc[i - o * 7] + 12 * o; };   // degree → semitones
  const ACC = s => s === 'b' ? -1 : s === '#' ? 1 : 0;

  // Chord tokens (one per bar, 'a+b' = two chords in a bar): diatonic '1'..'7' built from the scale,
  // + '7' '9' 'add9' 's4' 's2'; forced quality 'M' 'm' 'D7' (dominant) 'M7' 'm7' 'dim'; chromatic 'b6' 'b7' '#4dim';
  // slash bass '1/3'. Examples in a minor key: '1 6 7 5M' = i VI VII V.
  function parseChord(tok, sc){
    const m = /^([b#]?)([1-7])(D7|M7|m7|M|m|7|9|s4|s2|add9|dim)?(?:\/([b#]?)([1-7]))?$/.exec(tok);
    if(!m) throw new Error('AUD: bad chord "' + tok + '"');
    const acc = ACC(m[1]), d = +m[2], q = m[3] || '', st = k => sdeg(sc, d + k) - sdeg(sc, d);
    let iv;
    if(acc || /^(D7|M7|m7|M|m|dim)$/.test(q)){
      const minor = q === 'm' || q === 'm7' || q === 'dim';
      iv = [0, minor ? 3 : 4, q === 'dim' ? 6 : 7];
      if(q === 'D7' || q === 'm7' || q === '7' || q === '9') iv.push(10);
      if(q === 'M7') iv.push(11);
      if(q === '9' || q === 'add9') iv.push(14);
      if(q === 's4') iv[1] = 5; if(q === 's2') iv[1] = 2;
    } else {
      iv = [0, st(2), st(4)];
      if(q === '7' || q === '9') iv.push(st(6));
      if(q === '9' || q === 'add9') iv.push(st(8));
      if(q === 's4') iv[1] = st(3); if(q === 's2') iv[1] = st(1);
    }
    const root = sdeg(sc, d) + acc, bass = m[5] ? sdeg(sc, +m[5]) + ACC(m[4]) : root;
    return { root: mod12(root), iv, bass: mod12(bass), name: tok };
  }
  // Voice leading: pick the inversion/octave inside [lo, hi] that moves least from the previous voicing.
  function voiceChord(ch, key, prev, lo, hi){
    let best = null, bc = 1e9; const n = ch.iv.length, mid = (lo + hi) / 2;
    for(let inv = 0; inv < n; inv++){
      const shape = ch.iv.map((x, i) => x + (i < inv ? 12 : 0)).sort((a, b) => a - b);
      for(let o = 1; o <= 8; o++){
        const r = 12 * o + mod12(key + ch.root), v = shape.map(x => r + x);
        if(v[0] < lo || v[n - 1] > hi) continue;
        const c = (prev ? v.reduce((s, x) => s + Math.min(...prev.map(p => Math.abs(p - x))), 0) : 0) + 0.4 * Math.abs((v[0] + v[n - 1]) / 2 - mid);
        if(c < bc){ bc = c; best = v; }
      }
    }
    return best || ch.iv.map(x => 60 + mod12(key + ch.root) + x);
  }
  const clean = s => (s || '').replace(/[\s|]/g, '');
  function flat(p, nb){ p = clean(p); if(!p) return null; let s = ''; for(let i = 0; i < nb * 16; i++) s += p[i % p.length]; return s; }
  function hold(s, i, end){ let n = 1; while(i + n < end && s[i + n] === '-') n++; return n; }
  // Melody: bars split by '|', tokens by spaces; 4, 8 or 16 tokens per bar (quarters, 8ths, 16ths).
  // Token: scale degree 1-7 with optional b/# and octave marks ' (up) , (down); '-' holds, '.' rests.
  function melody(str, nb, sc, base){
    if(!str) return null;
    const bars = str.split('|').map(b => b.trim()).filter(Boolean).map(b => b.split(/\s+/)), seq = [];
    for(let b = 0; b < nb; b++){
      const toks = bars[b % bars.length], w = 16 / toks.length;
      if(w !== Math.floor(w)) throw new Error('AUD: melody bar needs 1, 2, 4, 8 or 16 tokens: "' + toks.join(' ') + '"');
      for(const tk of toks) for(let k = 0; k < w; k++) seq.push(k === 0 ? tk : (tk === '.' ? '.' : '-'));
    }
    const notes = [];
    seq.forEach((tk, i) => {
      if(tk === '.' || tk === '-') return;
      const m = /^([b#]?)([1-7])(['’,]*)$/.exec(tk);
      if(!m) throw new Error('AUD: bad melody token "' + tk + '"');
      const oct = (m[3].match(/['’]/g) || []).length - (m[3].match(/,/g) || []).length;
      notes.push({ i, m: base + sdeg(sc, +m[2]) + ACC(m[1]) + 12 * oct, len: hold(seq, i, seq.length) });
    });
    return notes;
  }
  function flatDrums(d, nb){ const o = {}; for(const k in d || {}){ const f = flat(d[k], nb); if(f) o[k] = f; } return o; }
  function compile(name, S){
    const sc = SCALES[S.scale] || SCALES.major, key = PC[S.key] !== undefined ? PC[S.key] : 0, I = S.inst, secs = {};
    for(const sn in S.sections){
      const raw = S.sections[sn], r = Object.assign({}, raw.like ? S.sections[raw.like] : {}, raw);
      const bars = r.chords.trim().split(/\s+/), nb = bars.length;
      const dr = flatDrums(r.drums, nb), hyp = flatDrums(Object.assign({}, r.drums, S.hype), nb);
      const fill = r.fill === undefined ? S.fill : r.fill, fl = {};
      for(const k in fill || {}) fl[k] = clean(fill[k]);
      secs[sn] = { nb, chords: bars.map(b => b.split('+').map(t => parseChord(t, sc))),
        pad: flat(r.pad === undefined ? 'x---------------' : r.pad, nb), bass: flat(r.bass, nb), arp: flat(r.arp, nb),
        lead: I.lead ? melody(r.lead, nb, sc, 12 * ((I.lead.oct || 5) + 1) + key) : null,
        drums: dr, hdrums: hyp, fill: fill ? fl : null, crash: r.crash !== false };
    }
    for(const f of S.form) if(!secs[f]) throw new Error('AUD: form names missing section ' + f);
    return Object.assign({}, S, { name, sc, keyPc: key, secs, kit: S.kit || {}, layers: Object.assign({ pad:1, pad2:2, drums:1, bass:2, arp:3, lead:4, hype:5 }, S.layers) });
  }

  // ---------------- styles (data) ----------------
  const STYLES = {
    // Upbeat chiptune-pop: pulse waves, octave-bouncing bass, I-V-vi-iii-IV canon progression.
    chip: { title: 'Upbeat chiptune-pop', bpm: 148, accel: 0.02, key: 'E', scale: 'major', vol: 0.8, duck: 0.12,
      inst: {
        pad:  { type: 'pad', wave: 'p25', voices: 1, cut: 2200, a: 0.004, d: 0.12, s: 0.45, r: 0.04, vol: 0.2, range: [52, 69], rev: 0.12 },
        bass: { type: 'bass', wave: 'p25', sub: 0.5, oct: 2, cut: 1100, env: 1.5, fdec: 0.06, q: 0.5, s: 0.9, vol: 0.24, gate: 0.8 },
        arp:  { type: 'pluck', wave: 'p25', cut: 2400, env: 1, fdec: 0.03, dec: 0.1, shift: 12, vol: 0.08, dly: 0.25 },
        lead: { type: 'lead', wave: 'square', wave2: 'triangle', det: 5, vib: 16, cut: 2600, oct: 4, a: 0.008, s: 0.75, vol: 0.13, dly: 0.2, rev: 0.16, gate: 0.85, hypeOct: -12 },
      },
      kit: { kwave: 'triangle', kf0: 190, kf1: 55, kdec: 0.22, sf: 1600, sdec: 0.13, hf: 7500, k: 1, s: 0.5, h: 0.2, y: 0.35, lp: 9000 },
      fill: { s: '..x.x.xx', k: 'x.......' },
      hype: { h: 'xgxgxgxgxgxgxgxg' },
      form: ['A', 'B', 'A', 'C', 'B'],
      sections: {
        A: { chords: '1 5 6 3 4 1 4 5',
             pad: '..x-..x-..x-..x-',
             bass: 'R.O.R.O.R.O.R.Oa',
             arp: '0123432101234321',
             drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
             lead: "5 . 5 6 5 . 3 . | 2 . 2 3 2 . 7, . | 1 . 3 . 6 . 5 . | 5 - - . 3 . 2 . | 6 . 6 5 4 . 3 . | 3 - - . 5 . 1' . | 6 . 4 . 6 . 1' . | 7 . 2' . 5 - - ." },
        B: { like: 'A', chords: '4 5 3 6 4 5 1 5',
             bass: 'R.ROR.RO5.5O5.Oa',
             drums: { k: 'x.....x.x...x...', s: '....x.......x..x', h: 'xxxxxxxxxxxxxxxx' },
             lead: "1' . 6 . 1' . 6 5 | 7 . 5 . 7 . 2' . | 3' - 2' 1' 7 . 5 . | 6 - - . 1' . 3' . | 4' - 3' . 1' - 6 . | 2' - 1' . 7 . 5 . | 1' . 5 . 3 . 5 . | 2' - - - 7 - 5 ." },
        C: { like: 'A', chords: '6 4 1 5 6 4 2 5', pad: 'x-------x-------', lead: null,
             arp: '0124212401242124', bass: 'R.......R...R.a.',
             drums: { k: 'x.......x.......', h: '..x...x...x...x.' } },
      } },

    // Cozy lo-fi: swung 16ths, FM electric piano 9th chords, tape wobble, vinyl crackle, soft kit.
    lofi: { title: 'Cozy lo-fi', bpm: 80, key: 'F', scale: 'major', vol: 0.6, swing: 0.22, human: 0.012, wobble: 9, crackle: 0.05, duck: 0.18,
      inst: {
        pad:  { type: 'ep', ratio: 1, idx: 1.1, cut: 2600, d: 1.8, s: 0.35, r: 0.5, vol: 0.34, range: [48, 67], rev: 0.3 },
        bass: { type: 'bass', wave: 'sawtooth', sub: 0.7, oct: 2, cut: 520, env: 0.8, fdec: 0.12, q: 1, s: 0.85, vol: 0.336, gate: 0.9 },
        arp:  { type: 'fm', ratio: 3, idx: 0.9, idec: 0.12, dec: 0.8, shift: 12, vol: 0.163, rev: 0.35, dly: 0.2 },
        lead: { type: 'lead', wave: 'triangle', wave2: 'sine', det: 3, vib: 14, cut: 2000, oct: 4, a: 0.04, s: 0.8, r: 0.2, vol: 0.24, rev: 0.3, dly: 0.25, gate: 0.92 },
      },
      kit: { kf0: 125, kf1: 45, kdec: 0.38, sf: 900, sdec: 0.2, sbody: 0.25, hf: 6500, hdec: 0.035, lp: 5200, rev: 0.12, k: 1, s: 0.6, h: 0.28 },
      fill: { s: '.....g.x', k: 'x.....x.' },
      hype: { p: '..x...x...x...x.' },
      form: ['A', 'B', 'A', 'C'],
      sections: {
        A: { chords: '29 59 17 69 29 59 17 17',
             pad: 'x---------x-----',
             bass: 'R-----..R-..5-.a',
             arp: '0..1..2.3..2..1.',
             drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.g.x.g.x.g.x.gx' },
             lead: ". . 6 5 3 . . . | . . . . 2 3 2 . | 7 . . 5 . . 3 . | . . 1 2 3 - - . | . . 6 5 3 . 1 . | 2 . . 4 3 . 2 . | 3 - - - . . . . | . . . . . . 5 7" },
        B: { like: 'A', chords: '47 37 69 69 27 37 47 5s4+5',
             arp: '2..1..0.2..3..4.',
             lead: "3' - - . 1' . 7 . | 5 - - . . . . . | 1' . 7 . 6 . 5 . | 3 - - . . . . . | 6 . 5 . 4 . 3 . | 5 - - . 7 . 5 . | 6 - - - 5 - 3 - | 2 - - - . . . ." },
        C: { like: 'A', chords: '47 47 37 69', lead: null, pad: 'x-------x-------', arp: '0.1.2.3.4.3.2.1.',
             drums: { k: 'x...............', h: '....x.......x...' }, crash: false },
      } },

    // Tense synthwave chase: four-on-the-floor, rolling 16th saw bass, i-VI-VII and a V-major turn.
    chase: { title: 'Tense synthwave chase', bpm: 132, accel: 0.025, key: 'A', scale: 'minor', vol: 0.8, duck: 0.35, dlyBeats: 0.75,
      inst: {
        pad:  { type: 'pad', wave: 'sawtooth', voices: 3, det: 14, cut: 1500, a: 0.25, d: 1, s: 0.8, r: 0.4, vol: 0.2, range: [48, 67], rev: 0.35 },
        bass: { type: 'bass', wave: 'sawtooth', sub: 0.5, oct: 2, cut: 480, env: 5, fdec: 0.05, q: 4, s: 0.55, vol: 0.272, gate: 0.7 },
        arp:  { type: 'pluck', wave: 'sawtooth', cut: 1300, env: 4, fdec: 0.035, dec: 0.15, shift: 12, vol: 0.125, dly: 0.3, rev: 0.12 },
        lead: { type: 'lead', wave: 'sawtooth', wave2: 'square', det: 7, vib: 15, cut: 3000, oct: 4, a: 0.02, s: 0.75, vol: 0.156, dly: 0.3, rev: 0.25, gate: 0.95, hypeOct: 12 },
      },
      kit: { kf0: 165, kf1: 45, kdec: 0.33, sf: 1300, sdec: 0.16, hf: 9000, k: 1, s: 0.6, c: 0.5, h: 0.3, rev: 0.12 },
      fill: { s: 'x.x.xxxx', t: '....3.2.' },
      hype: { h: 'xxoxxxoxxxoxxxox' },
      form: ['A', 'A2', 'B', 'C', 'B'],
      sections: {
        A: { chords: '1 1 6 7 1 1 6 5M',
             pad: 'x---------------',
             bass: 'R.RrR.RrR.RrO.Rr',
             arp: '0124212401242124',
             drums: { k: 'x...x...x...x...', c: '....x.......x...', h: '..o...o...o...o.' },
             lead: null },
        A2: { like: 'A',
             lead: "1 . 2 3 - - 5 . | 4 3 2 3 - - . . | 3 - - 1 6, - - . | 7, - 2 - 4 - 2 - | 1 . 2 3 - - 5 . | 6 5 4 3 - - . . | 3 - 4 - 3 - 1 - | 5 - 4 - 2 - #7, -" },
        B: { like: 'A', chords: '4 4 6 6 1 1 5M 5M',
             drums: { k: 'x...x...x...x...', c: '....x.......x...', s: '...........g..g.', h: '..o...o...o...o.' },
             lead: "1' - - - 6 - - - | 4' - - - 3' - 1' - | 3' - - - 1' - - - | 6 - 1' - 3' - 4' - | 5' - - - 3' - - - | 1' - 2' - 3' - 1' - | #7 - - - 2' - - - | 5' - - - 4' - 2' -" },
        C: { like: 'A', chords: '6 7 1 1 6 7 5M 5M', lead: null, pad: 'x-------x-------',
             drums: { k: 'x.......x.......', h: 'x.x.x.x.x.x.x.x.' } },
      } },

    // Whimsical cartoon: marimba melody and oom-pah (bass on 1 and 3, marimba chords on 2 and 4), woodblock, shuffle.
    toon: { title: 'Whimsical cartoon / marimba', bpm: 116, key: 'F', scale: 'major', vol: 1.0, swing8: 0.5, duck: 0,
      inst: {
        pad:  { type: 'fm', ratio: 4, idx: 1.3, idec: 0.05, dec: 0.45, att: 0.006, vol: 0.32, range: [52, 70], rev: 0.18 },
        bass: { type: 'bass', wave: 'sawtooth', sub: 0.6, oct: 2, cut: 650, env: 1.2, fdec: 0.08, q: 1, s: 0.6, vol: 0.32, gate: 0.55 },
        arp:  { type: 'pluck', wave: 'triangle', cut: 3000, env: 1.5, fdec: 0.04, dec: 0.14, shift: 12, vol: 0.2, rev: 0.15 },
        lead: { type: 'fm', ratio: 4, idx: 1.6, idec: 0.06, dec: 0.6, att: 0.006, oct: 4, vol: 0.36, rev: 0.26, dly: 0.1, hypeOct: -12 },
      },
      kit: { kf0: 120, kf1: 60, kdec: 0.16, sf: 2000, sdec: 0.1, hf: 7000, k: 0.75, s: 0.4, w: 0.32, p: 0.16, h: 0.15, y: 0.35, lp: 8000 },
      fill: { w: 'x.x.xxx.', t: '......1.' },
      hype: { h: '..x...x...x...x.' },
      form: ['A', 'B', 'A', 'C'],
      sections: {
        A: { chords: '1 6 2 5 1 4 5 1',
             pad: '....x.......x...',
             bass: 'R.......5.......',
             arp: '..0...1...2...1.',
             drums: { k: 'x.......x.......', w: '....x.......x...', p: 'x.xx.xx.x.xx.xx.' },
             lead: "1 . 3 . 5 . 1' . | 6 . 5 . 3 . 1 . | 2 . 4 . 6 . 4 . | 5 . #4 5 7 . 5 . | 3 . 5 . 1' . 5 . | 4 . 6 . 1' . 6 . | 5 . 7 . 2' . 7 . | 1' . 5 . 1 . . ." },
        B: { like: 'A', chords: '4 4 3 6 2 2 5 5',
             bass: 'R.......5...R.a.',
             lead: "4 - 3 4 6 - 4 . | 1' - 6 . 4 - . . | 3 - 5 - 7 - 5 - | 6 . 5 . 6 . 1' . | 2' . 1' . 7 . 6 . | 4 . 6 . 2' - - . | 5 . 7 . 2' . 5' . | 4' - 3' - 2' - 7 ." },
        C: { like: 'A', chords: '6 3 4 1 6 3 2 5', lead: null, pad: 'x.......x.......', arp: '0.1.2.1.0.1.2.3.',
             drums: { k: 'x...............', w: '....x.......x...' } },
      } },

    // Epic boss: D harmonic-minor turns, galloping bass, string ostinato, toms, heroic lead an octave-doubled at L5.
    boss: { title: 'Epic boss fight', bpm: 152, accel: 0.015, key: 'D', scale: 'minor', vol: 0.45, duck: 0.25,
      inst: {
        pad:  { type: 'pad', wave: 'sawtooth', voices: 3, det: 10, cut: 1300, a: 0.06, d: 0.6, s: 0.7, r: 0.3, vol: 0.18, range: [45, 65], rev: 0.45 },
        bass: { type: 'bass', wave: 'sawtooth', sub: 0.7, oct: 2, cut: 550, env: 3, fdec: 0.05, q: 2, s: 0.7, vol: 0.256, gate: 0.75 },
        arp:  { type: 'pluck', wave: 'sawtooth', cut: 1500, env: 2, fdec: 0.05, dec: 0.12, shift: 0, vol: 0.1, rev: 0.25 },
        lead: { type: 'lead', wave: 'sawtooth', wave2: 'triangle', det: 9, vib: 20, cut: 1700, oct: 4, a: 0.05, s: 0.8, vol: 0.15, rev: 0.4, dly: 0.15, gate: 0.95, hypeOct: -12 },
      },
      kit: { kf0: 140, kf1: 40, kdec: 0.45, sf: 900, sdec: 0.2, hf: 7500, rev: 0.22, k: 1, s: 0.6, t: 0.55, h: 0.15, y: 0.35, lp: 9000 },
      fill: { t: '1.1.2.2.3.3.3333' },
      hype: { h: 'x.xxx.xxx.xxx.xx' },
      form: ['A', 'B', 'C', 'B'],
      sections: {
        A: { chords: '1 6 7 1 1 6 4 5M',
             pad: 'x-------x-------',
             bass: 'R.RRR.RRR.RRR.RR',
             arp: '0201030102010401',
             drums: { k: 'x.....x.x.....x.', s: '....x.......x...', t: '..............3.' },
             lead: "5 - - - 1' - - - | 1' - - 7 6 - - - | 7 - - - 4 - 2 - | 3 - 2 - 1 - - - | 5 - - - 1' - 2' - | 3' - - - 2' - 1' - | 6 - 4 - 1' - 6 - | #7 - 2' - 5' - - -" },
        B: { like: 'A', chords: '6 7 1 1 6 7 5M 5M',
             pad: 'x--x--x-x--x--x-',
             drums: { k: 'x.x...x.x.x...x.', s: '....x.......x...', t: '..3.......3...3.' },
             lead: "1' - - - 3' - - - | 2' - - - 4' - - - | 5' - 4' - 3' - 2' - | 1' - - - - - 5 - | 6 - 1' - 3' - 6' - | 7 - 2' - 4' - 7' - | 5' - - - #7 - 2' - | 5 - - - - - - -" },
        C: { like: 'A', chords: '4 4 1 1 6 6 5M 5M', lead: null, pad: 'x---------------',
             bass: 'R.......R.......',
             drums: { k: 'x.......x.......', t: '1...2...3...2.3.' } },
      } },
  };
  // Opt-in SAMPLED variant of lofi: real electric piano + string pad (FluidR3_GM via midi-js-soundfonts, CC BY 3.0)
  // and a LinnDrum LM-2 kit, streamed from CDNs (~250 KB). Every voice falls back to the synth until (or unless) it loads.
  STYLES.lofiS = Object.assign({}, STYLES.lofi, {
    title: 'Cozy lo-fi, sampled EP + strings + LinnDrum (CDN, opt-in)',
    credit: 'Samples: FluidR3_GM (Frank Wen) via midi-js-soundfonts by Benjamin Gleitzman, CC BY 3.0; LinnDrum LM-2 via smpldsnds/drum-machines',
    inst: Object.assign({}, STYLES.lofi.inst, {
      pad:  { type: 'sf', gm: 'electric_piano_1', notes: ['C3', 'Gb3', 'C4', 'Gb4'], a: 0.004, d: 2.2, s: 0.55, r: 0.45, cut: 4200, vol: 0.34, gain: 9, range: [48, 67], rev: 0.3, fb: STYLES.lofi.inst.pad },
      pad2: { type: 'sf', gm: 'string_ensemble_1', notes: ['C3', 'Gb3', 'C4', 'Gb4'], a: 0.35, d: 1, s: 0.9, r: 0.7, cut: 2600, vol: 0.12, gain: 7, rev: 0.45,
              fb: { type: 'pad', wave: 'sawtooth', voices: 2, det: 10, cut: 1100, a: 0.35, r: 0.7 } },
    }),
    kit: Object.assign({}, STYLES.lofi.kit, { s: 0.75, h: 0.35, samples: { name: 'LM-2', base: 'https://smpldsnds.github.io/drum-machines/LM-2/', fmt: 'm4a',
      map: { k: 'kick', s: 'snare-m', c: 'clap', h: 'hhclosed', o: 'hhopen', y: 'crash', t1: 'tom-h', t2: 'tom-m', t3: 'tom-l', p: 'cabasa', w: 'stick-m' } } }),
  });

  // ---------------- engine state ----------------
  let A = null, B = null, NB = null, CRK = null, IR = null;
  const W = {};                                   // custom periodic waves (pulse 25 %, 12.5 %)
  const songs = {};
  let cur = 'chase', song = null, pending = null, playing = false, sess = null, SX = null, timer = null;
  let pos = { sec: 0, bar: 0, t: 0, n: 0, prev: null }, forcedL = null, AT = null, lastMuted = null;
  let musicVol = 1, sfxVol = 1, fileLoop = null, fileSrc = null, BRIGHT = 1;
  const LOOK = 0.25;                              // seconds of lookahead; bars are scheduled on AC time
  const env = (n, d) => { try { return n(); } catch { return d; } };
  const isMuted = () => env(() => muted, false), isPaused = () => env(() => paused, false), gstate = () => env(() => state, 'play');
  const glevel = () => forcedL || Math.max(1, env(() => level, 1) | 0);

  function ensure(){
    const ac = env(() => AC, null);
    if(!ac) return false;
    if(!B || B.ac !== ac) build(ac);
    return true;
  }
  const G = (v = 1) => { const g = A.createGain(); g.gain.value = v; return g; };
  function filt(type, f, q){ const b = A.createBiquadFilter(); b.type = type; b.frequency.value = f; if(q !== undefined) b.Q.value = q; return b; }
  function build(ac){
    A = ac; const sr = ac.sampleRate;
    B = { ac, offline: typeof OfflineAudioContext !== 'undefined' && ac instanceof OfflineAudioContext };
    NB = ac.createBuffer(1, sr * 3, sr); { const d = NB.getChannelData(0); for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    CRK = ac.createBuffer(1, sr * 2, sr); { const d = CRK.getChannelData(0); let e = 0;      // vinyl: sparse clicks + faint hiss
      for(let i = 0; i < d.length; i++){ if(Math.random() < 0.0005) e = (Math.random() * 2 - 1) * 0.8; d[i] = e + (Math.random() * 2 - 1) * 0.015; e *= 0.6; } }
    IR = ac.createBuffer(2, Math.floor(sr * 2.2), sr);                                        // generated reverb impulse
    for(let c = 0; c < 2; c++){ const d = IR.getChannelData(c); let y = 0;
      for(let i = 0; i < d.length; i++){ const t = i / sr, a = 0.85 - 0.65 * Math.min(1, t / 1.6);   // darker as it decays
        y += a * ((Math.random() * 2 - 1) - y); d[i] = t < 0.012 ? 0 : y * Math.exp(-6.9 * t / 2.2); } }
    for(const [k, duty] of [['p25', 0.25], ['p12', 0.125]]){
      const n = 40, re = new Float32Array(n), im = new Float32Array(n);
      for(let i = 1; i < n; i++){ re[i] = Math.sin(2 * Math.PI * i * duty) / (i * Math.PI); im[i] = (1 - Math.cos(2 * Math.PI * i * duty)) / (i * Math.PI); }
      W[k] = ac.createPeriodicWave(re, im);
    }
    // bus: music → sfx-duck → mix ; sfx → mix ; reverb + delay returns → mix ; mix → comp → mute → soft clip → out
    B.mix = G(1); B.music = G(0.55 * musicVol); B.mduck = G(1); B.sfxIn = G(0.9 * sfxVol); B.sfxWet = G(1);
    B.music.connect(B.mduck).connect(B.mix); B.sfxIn.connect(B.mix);
    B.revIn = G(1); const hp = filt('highpass', 240), conv = ac.createConvolver(); conv.normalize = true; conv.buffer = IR;
    B.revOut = G(0.55); B.revIn.connect(hp).connect(conv).connect(B.revOut).connect(B.mix);
    B.dlyIn = G(1); B.dly = ac.createDelay(2); B.dly.delayTime.value = 0.34; const fb = G(0.33), dlp = filt('lowpass', 2600);
    B.dlyOut = G(0.7); B.dlyIn.connect(B.dly); B.dly.connect(dlp).connect(fb).connect(B.dly); B.dly.connect(B.dlyOut).connect(B.mix);
    B.sfxWet.connect(B.sfxIn); const sr2 = G(0.3); B.sfxWet.connect(sr2).connect(B.revIn);
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 2.5; comp.attack.value = 0.004; comp.release.value = 0.2;
    B.master = G(isMuted() ? 0 : 1); lastMuted = isMuted();
    const clip = ac.createWaveShaper(), N = 2048, curve = new Float32Array(N), K = 0.6, C = 0.88;   // linear to 0.6, never above 0.88 (-1.1 dBFS)
    for(let i = 0; i < N; i++){ const x = (i / (N - 1) * 2 - 1) * 2, ax = Math.abs(x); curve[i] = Math.sign(x) * (ax <= K ? ax : K + (C - K) * Math.tanh((ax - K) / (C - K))); }
    clip.curve = curve; const pre = G(0.5);                                                    // curve spans ±2.0 of input
    B.mix.connect(comp).connect(B.master).connect(pre).connect(clip).connect(ac.destination);
    if(!B.offline && !timer) timer = setInterval(tick, 50);
    flushLoads();
  }

  // ---------------- voices ----------------
  function osc(type, f, t){ const o = A.createOscillator(); if(W[type]) o.setPeriodicWave(W[type]); else o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); return o; }
  function adsr(t, end, a, d, s, r, peak){
    const g = A.createGain(), p = g.gain, e = Math.max(end, t + a);
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + a); p.setTargetAtTime(peak * s, t + a, d / 3); p.setTargetAtTime(0, e, r / 4);
    return [g, e + r * 1.3];
  }
  const wob = o => { if(SX && SX.wob) SX.wob.connect(o.detune); };
  function nz(t, dur, type, f, v, out, q){
    const s = A.createBufferSource(); s.buffer = NB; const fl = filt(type, f, q), g = A.createGain();
    g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t + 0.001, dur / 4);
    s.connect(fl).connect(g).connect(out); s.start(t, Math.random() * Math.max(0, 2.9 - dur * 1.3)); s.stop(t + dur * 1.3 + 0.02);
    return { s, fl, g };
  }
  function sweep(t, type, f0, f1, dur, v, out, a = 0.003){        // pitched blip: exp pitch slide + exp decay
    const o = osc(type, f0, t), g = A.createGain();
    if(f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, dur / 3.5);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur * 1.6 + 0.03); return o;
  }
  const VO = {
    pad(t, ns, dur, v, P, out){
      const nv = P.voices || 2, f = filt('lowpass', P.cut * 0.5, P.q || 0.5), cut = P.cut * BRIGHT;
      f.frequency.setValueAtTime(cut * 0.5, t); f.frequency.setTargetAtTime(cut, t, (P.a || 0.05) + 0.08);
      const [g, end] = adsr(t, t + dur, P.a || 0.05, P.d || 0.5, P.s ?? 0.8, P.r || 0.3, v / Math.sqrt(ns.length * nv));
      for(const m of ns) for(let k = 0; k < nv; k++){
        const o = osc(P.wave || 'sawtooth', hz(m), t); o.detune.value = (nv > 1 ? (k / (nv - 1) - 0.5) * 2 : 0) * (P.det || 8);
        wob(o); o.connect(f); o.start(t); o.stop(end);
      }
      f.connect(g).connect(out);
    },
    ep(t, ns, dur, v, P, out){                                    // FM electric piano (tine)
      const [g, end] = adsr(t, t + dur, 0.004, P.d || 1.2, P.s ?? 0.35, P.r || 0.4, v / Math.sqrt(ns.length)), f = filt('lowpass', (P.cut || 2800) * BRIGHT);
      for(const m of ns){
        const fr = hz(m), c = osc('sine', fr, t), mo = osc('sine', fr * (P.ratio || 1), t), mg = A.createGain();
        mg.gain.setValueAtTime(fr * (P.idx || 1.2), t); mg.gain.setTargetAtTime(fr * 0.12, t, 0.25);
        mo.connect(mg).connect(c.frequency); wob(c); c.connect(f); c.start(t); mo.start(t); c.stop(end); mo.stop(end);
      }
      f.connect(g).connect(out);
    },
    fm(t, ns, dur, v, P, out){                                    // bell / marimba / kalimba
      const dec = P.dec || 0.6, g = A.createGain(), end = t + dec * 1.3 + 0.03, at = P.att || 0.002;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v / Math.sqrt(ns.length), t + at); g.gain.setTargetAtTime(0, t + at, dec / 5);
      for(const m of ns){
        const fr = hz(m), c = osc('sine', fr, t), mo = osc('sine', fr * (P.ratio || 3.5), t), mg = A.createGain();
        mg.gain.setValueAtTime(fr * (P.idx || 2), t); mg.gain.setTargetAtTime(0, t, (P.idec || 0.3) / 3);
        mo.connect(mg).connect(c.frequency); wob(c); c.connect(g); c.start(t); mo.start(t); c.stop(end); mo.stop(end);
      }
      g.connect(out);
    },
    pluck(t, ns, dur, v, P, out){
      const dec = P.dec || 0.2, f = filt('lowpass', P.cut * (1 + (P.env || 3)), P.q || 1), g = A.createGain(), end = t + dec * 1.3 + 0.02;
      f.frequency.setTargetAtTime(P.cut * BRIGHT, t, P.fdec || 0.05);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v / Math.sqrt(ns.length), t + 0.003); g.gain.setTargetAtTime(0, t + 0.003, dec / 4);
      for(const m of ns){ const o = osc(P.wave || 'square', hz(m), t); wob(o); o.connect(f); o.start(t); o.stop(end); }
      f.connect(g).connect(out);
    },
    bass(t, ns, dur, v, P, out){
      const fr = hz(ns[0]), f = filt('lowpass', P.cut * (1 + (P.env || 3) * v), P.q ?? 2);
      f.frequency.setTargetAtTime(P.cut, t + 0.005, P.fdec || 0.08);
      const [g, end] = adsr(t, t + dur, 0.004, 0.25, P.s ?? 0.8, 0.05, v);
      const o = osc(P.wave || 'sawtooth', fr, t); o.connect(f); o.start(t); o.stop(end);
      if(P.sub){ const s = osc('sine', fr, t), sg = G(P.sub); s.connect(sg).connect(g); s.start(t); s.stop(end); }
      f.connect(g).connect(out);
    },
    lead(t, ns, dur, v, P, out){
      const f = filt('lowpass', P.cut * 1.6 * BRIGHT, 0.7), [g, end] = adsr(t, t + dur, P.a || 0.01, 0.2, P.s ?? 0.7, P.r || 0.12, v / Math.SQRT2);
      f.frequency.setTargetAtTime(P.cut * BRIGHT, t, 0.12);
      let vg = null;
      if(P.vib && dur > 0.22){ const l = osc('sine', 5.5, t); vg = A.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(P.vib, t + Math.min(0.35, dur * 0.6)); l.connect(vg); l.start(t); l.stop(end); }
      for(const [w, d] of [[P.wave, -(P.det || 5)], [P.wave2 || P.wave, P.det || 5]]){
        const o = osc(w || 'sawtooth', hz(ns[0]), t); o.detune.value = d; if(vg) vg.connect(o.detune); wob(o); o.connect(f); o.start(t); o.stop(end);
      }
      f.connect(g).connect(out);
    },
  };
  const play = (P, t, ns, dur, v, out) => (VO[P.type] || VO.pluck)(t, ns, dur, v, P, out);

  // ---------------- sampled instruments (opt-in; CDN; synth fallback per note) ----------------
  const GM = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/';
  const NN = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const nMidi = n => { const m = /^([A-G]b?)(-?\d)$/.exec(n); return NN.indexOf(m[1]) + 12 * (+m[2] + 1); };
  const SFB = {}, RAW = {}, DEC = {}, SFSTAT = {};
  const tms = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function sfUrls(S){
    const out = [];
    for(const k in S.inst){ const P = S.inst[k]; if(P && P.type === 'sf') for(const n of P.notes) out.push({ g: P.gm, url: (P.base || GM) + P.gm + '-mp3/' + n + '.mp3' }); }
    const D = S.kit && S.kit.samples; if(D) for(const k in D.map) out.push({ g: 'drums ' + D.name, url: D.base + D.map[k] + '.' + (D.fmt || 'm4a') });
    return out;
  }
  function prefetch(S){                         // download only (no AudioContext needed): starts at page load
    for(const u of sfUrls(S)){
      if(RAW[u.url]) continue;
      const st = SFSTAT[u.g] = SFSTAT[u.g] || { files: 0, bytes: 0, failed: 0, t0: tms(), fetchMs: 0, readyMs: 0 };
      st.files++;
      RAW[u.url] = fetch(u.url).then(r => { if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(b => { st.bytes += b.byteLength; st.fetchMs = Math.max(st.fetchMs, tms() - st.t0); return b; })
        .catch(() => { st.failed++; return null; });
    }
  }
  function decodeAll(S){                        // after the first tap: decode, then voices switch from synth to samples
    if(!S || !ensure()) return Promise.resolve();
    prefetch(S);
    return Promise.all(sfUrls(S).map(u => DEC[u.url] = DEC[u.url] || RAW[u.url]
      .then(b => b && new Promise((ok, no) => A.decodeAudioData(b.slice(0), ok, no)))
      .then(buf => { if(buf) SFB[u.url] = buf; const st = SFSTAT[u.g]; st.readyMs = Math.max(st.readyMs, tms() - st.t0); })
      .catch(() => { SFSTAT[u.g].failed++; })));
  }
  VO.sf = (t, ns, dur, v, P, out) => {
    const pts = P._pts || (P._pts = P.notes.map(n => [nMidi(n), (P.base || GM) + P.gm + '-mp3/' + n + '.mp3']));
    const pick = m => { let b = null, bd = 99; for(const p of pts){ const d = Math.abs(m - p[0]); if(SFB[p[1]] && d < bd){ bd = d; b = p; } } return bd <= 7 ? b : null; };
    const hits = ns.map(m => [m, pick(m)]);
    if(hits.some(h => !h[1])) return play(P.fb || { type: 'pluck', cut: 2000 }, t, ns, dur, v, out);
    const [g, end] = adsr(t, t + dur, P.a || 0.005, P.d || 1, P.s ?? 0.8, P.r || 0.3, v * (P.gain || 1) / Math.sqrt(ns.length)), f = filt('lowpass', (P.cut || 9000) * BRIGHT, 0.5);   // gain: GM samples peak near -22 dBFS
    for(const [m, p] of hits){ const s = A.createBufferSource(); s.buffer = SFB[p[1]]; s.playbackRate.value = Math.pow(2, (m - p[0]) / 12); wob(s); s.connect(f); s.start(t); s.stop(Math.min(end, t + s.buffer.duration / s.playbackRate.value)); }
    f.connect(g).connect(out);
  };

  // drums: k kick, s snare, c clap, h hat (x closed / o open), t toms (1 high 2 mid 3 low), w woodblock, p shaker, y crash
  const DR = {
    k(t, v, o, K){
      const os = osc(K.kwave || 'sine', K.kf0 || 150, t), g = A.createGain(), dec = K.kdec || 0.32;
      os.frequency.exponentialRampToValueAtTime(K.kf1 || 48, t + (K.kpd || 0.07));
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.002); g.gain.setTargetAtTime(0, t + 0.012, dec / 4);
      os.connect(g).connect(o); os.start(t); os.stop(t + dec * 1.4 + 0.02);
      nz(t, 0.008, 'highpass', 1800, v * 0.35, o);
      duckKick(t, v);
    },
    s(t, v, o, K){
      nz(t, K.sdec || 0.16, 'highpass', K.sf || 1200, v * 0.7, o);
      nz(t, 0.05, 'bandpass', 2500, v * 0.4, o, 0.8);
      sweep(t, 'triangle', 200, 160, 0.08, v * (K.sbody ?? 0.55), o, 0.001);
    },
    c(t, v, o){
      const s = A.createBufferSource(); s.buffer = NB; const f = filt('bandpass', 1200, 0.9), g = A.createGain(), p = g.gain;
      p.setValueAtTime(0, t); for(const d of [0, 0.011, 0.022]){ p.setValueAtTime(v, t + d); p.setTargetAtTime(v * 0.15, t + d + 0.001, 0.003); }
      p.setValueAtTime(v * 0.8, t + 0.03); p.setTargetAtTime(0, t + 0.031, 0.045);
      s.connect(f).connect(g).connect(o); s.start(t, Math.random()); s.stop(t + 0.35);
    },
    h(t, v, o, K, ch){ nz(t, ch === 'o' ? 0.22 : (K.hdec || 0.03), 'highpass', K.hf || 7500, v * (ch === 'o' ? 0.7 : 1), o); },
    t(t, v, o, K, ch){ const f = { 1: 230, 2: 170, 3: 120 }[ch] || 170; sweep(t, 'sine', f, f * 0.62, 0.32, v, o, 0.002); nz(t, 0.04, 'lowpass', 900, v * 0.3, o); },
    w(t, v, o){ sweep(t, 'sine', 1180, 1100, 0.05, v, o, 0.001); sweep(t, 'triangle', 2400, 2300, 0.02, v * 0.3, o, 0.001); },
    p(t, v, o){ const n = nz(t, 0.05, 'highpass', 5200, 0, o); n.g.gain.setValueAtTime(0, t); n.g.gain.linearRampToValueAtTime(v * 0.6, t + 0.012); n.g.gain.setTargetAtTime(0, t + 0.012, 0.015); },
    y(t, v, o){ nz(t, 1.3, 'highpass', 3800, v * 0.5, o); nz(t, 0.6, 'bandpass', 6500, v * 0.25, o, 1.5); },
  };
  const VEL = { X: 1, x: 0.8, o: 0.8, g: 0.35, 1: 0.85, 2: 0.85, 3: 0.85 };
  function duckKick(t, v){ if(SX && song && song.duck){ const p = SX.duck.gain; p.setTargetAtTime(1 - song.duck * Math.min(1, v), t, 0.004); p.setTargetAtTime(1, t + 0.05, 0.1); } }
  function hit(k, ch, t, o, K){
    if(!(ch in VEL)) return;
    const v = VEL[ch] * (K[k] ?? 0.7) * (1 + (Math.random() - 0.5) * 0.08), D = K.samples;
    if(D){                                      // sampled kit (falls back to the synth drum while loading or if missing)
      const key = k === 'h' && ch === 'o' ? 'o' : k === 't' ? 't' + ({ 1: 1, 2: 2, 3: 3 }[ch] || 2) : k, nm = D.map[key], u = nm && D.base + nm + '.' + (D.fmt || 'm4a');
      if(u && SFB[u]){ const s = A.createBufferSource(), g = G(v * (D.gain || 1)); s.buffer = SFB[u]; s.playbackRate.value = J(0.04);
        s.connect(g).connect(o); s.start(t); s.stop(t + Math.min(SFB[u].duration, 3)); if(k === 'k') duckKick(t, v); return; }
    }
    if(DR[k]) DR[k](t, v, o, K, ch);
  }

  // ---------------- song scheduler ----------------
  function newSess(S, t0){
    const s = { out: G(1), lv: G(1), duck: G(1), rev: G(1), dly: G(1), st: {}, nodes: [] };
    s.duck.connect(s.lv); s.lv.connect(s.out); s.out.connect(B.music); s.rev.connect(B.revIn); s.dly.connect(B.dlyIn);
    for(const k of ['pad', 'pad2', 'bass', 'arp', 'lead']){
      const P = S.inst[k]; if(!P) continue;
      const g = G(P.vol ?? 0.2); g.connect(k === 'bass' ? s.lv : s.duck);
      if(P.rev){ const r = G(P.rev); g.connect(r).connect(s.rev); }
      if(P.dly){ const d = G(P.dly); g.connect(d).connect(s.dly); }
      s.st[k] = g;
    }
    const K = S.kit, dg = G(K.vol ?? 0.9);
    if(K.lp){ const f = filt('lowpass', K.lp, 0.5); dg.connect(f).connect(s.lv); } else dg.connect(s.lv);
    if(K.rev){ const r = G(K.rev); dg.connect(r).connect(s.rev); }
    s.st.drums = dg;
    if(S.wobble){ const l = osc('sine', 0.45, t0), wg = G(S.wobble); l.connect(wg); l.start(t0); s.wob = wg; s.nodes.push(l); }
    if(S.crackle){ const c = A.createBufferSource(); c.buffer = CRK; c.loop = true; const cg = G(S.crackle), cf = filt('bandpass', 2500, 0.5); c.connect(cf).connect(cg).connect(s.out); c.start(t0); s.nodes.push(c); }
    B.dly.delayTime.setValueAtTime(60 / S.bpm * (S.dlyBeats || 0.75), t0);
    B.music.gain.setValueAtTime(0.55 * musicVol * (S.vol || 1), t0);
    return s;
  }
  function endSess(s, fade = 0.12, at){
    if(!s) return;
    const t = at !== undefined ? at : A.currentTime;
    for(const g of [s.out, s.rev, s.dly]) g.gain.setTargetAtTime(0, t, fade / 3);
    for(const n of s.nodes) try { n.stop(t + fade * 2 + 0.05); } catch {}
    if(!B.offline) setTimeout(() => { for(const g of [s.out, s.rev, s.dly]) try { g.disconnect(); } catch {} }, (t - A.currentTime + fade * 2) * 1000 + 800);
  }
  function scheduleBar(){
    const S = song, L = glevel(), LY = S.layers, P = pos, t0 = P.t, sx = SX = sess;
    const sec = S.secs[S.form[P.sec % S.form.length]], b = P.bar, base = b * 16;
    const bpm = S.bpm * Math.min(1 + (S.accel || 0) * (L - 1), 1.15), st = 60 / bpm / 4;
    const T = i => t0 + i * st + (i % 2 ? (S.swing || 0) * st : 0) + (i % 4 === 2 ? (S.swing8 || 0) * st : 0) + (S.human && i ? (Math.random() - 0.5) * S.human : 0);
    const chs = sec.chords[b], segOf = i => (chs.length > 1 && i >= 8 ? 1 : 0), segEnd = i => (chs.length > 1 && i < 8 ? 8 : 16);
    const nextSec = S.secs[S.form[(P.sec + 1) % S.form.length]];
    const nextCh = b + 1 < sec.nb ? sec.chords[b + 1][0] : nextSec.chords[0][0];
    const pr = (S.inst.pad && S.inst.pad.range) || [52, 74];
    const vo = chs.map(ch => (P.prev = voiceChord(ch, S.keyPc, P.prev, pr[0], pr[1])));
    const lad = vo.map(v => { const sh = (S.inst.arp && S.inst.arp.shift) ?? 12; return [...v, ...v.map(x => x + 12), ...v.map(x => x + 24)].map(x => x + sh); });
    BRIGHT = L >= LY.hype ? 1.35 : L <= 1 ? 0.75 : 1;
    sx.lv.gain.setTargetAtTime(L >= LY.hype ? 1.2 : L >= LY.lead ? 1.08 : 1, t0, 0.05);
    const I = S.inst;
    // pad (retriggers on a chord change inside the bar)
    if(sec.pad && I.pad && L >= LY.pad){
      for(let i = 0; i < 16; i++){
        const c = sec.pad[base + i], chg = chs.length > 1 && i === 8;
        if(c === 'x' || c === 'X' || (chg && c === '-')){ const n = hold(sec.pad, base + i, base + segEnd(i)); play(I.pad, T(i), vo[segOf(i)], n * st, c === 'X' ? 1 : 0.85, sx.st.pad);
          if(I.pad2 && L >= LY.pad2) play(I.pad2, T(i), vo[segOf(i)].map(x => x + (I.pad2.shift || 0)), n * st, 0.8, sx.st.pad2); }
      }
    }
    // bass
    if(sec.bass && I.bass && L >= LY.bass){
      const bo = 12 * ((I.bass.oct || 2) + 1);
      for(let i = 0; i < 16; i++){
        const c = sec.bass[base + i]; if(c === '.' || c === '-') continue;
        const ch = chs[segOf(i)], rootM = bo + mod12(S.keyPc + ch.root), bassM = bo + mod12(S.keyPc + ch.bass);
        const nx = chs.length > 1 && i < 8 ? chs[1] : nextCh;
        const m = { R: bassM, r: bassM, O: bassM + 12, 5: rootM + ch.iv[2], 3: rootM + ch.iv[1], 7: rootM + (ch.iv[3] || 10), a: bo + mod12(S.keyPc + nx.bass) - 1 }[c];
        if(m === undefined) continue;
        const n = hold(sec.bass, base + i, base + segEnd(i));
        play(I.bass, T(i), [m], n * st * (I.bass.gate || 0.85), c === 'r' ? 0.55 : 0.9, sx.st.bass);
      }
    }
    // arp
    if(sec.arp && I.arp && L >= LY.arp){
      for(let i = 0; i < 16; i++){
        const c = sec.arp[base + i]; if(!(c >= '0' && c <= '9')) continue;
        const ld = lad[segOf(i)], m = ld[Math.min(+c, ld.length - 1)];
        play(I.arp, T(i), [m], hold(sec.arp, base + i, base + 16) * st * 0.9, 0.7 + (i % 4 === 0 ? 0.2 : 0), sx.st.arp);
      }
    }
    // lead (melody notes may hold across bars)
    if(sec.lead && I.lead && L >= LY.lead){
      for(const nt of sec.lead){
        if(nt.i < base || nt.i >= base + 16) continue;
        const i = nt.i - base, d = nt.len * st * (I.lead.gate || 0.9);
        play(I.lead, T(i), [nt.m], d, 0.85, sx.st.lead);
        if(I.lead.hypeOct && L >= LY.hype) play(I.lead, T(i) + 0.006, [nt.m + I.lead.hypeOct], d, 0.45, sx.st.lead);
      }
    }
    // drums (+ fill on the last bar of a section, crash on a section's first bar)
    if(L >= LY.drums){
      const K = S.kit, dr = L >= LY.hype ? sec.hdrums : sec.drums, out = sx.st.drums;
      const fl = b === sec.nb - 1 && L >= 2 ? sec.fill : null;
      const tracks = new Set([...Object.keys(dr), ...Object.keys(fl || {})]);
      for(const k of tracks){
        if(L < LY.bass && (k === 's' || k === 'c' || k === 't')) continue;
        const main = dr[k], f = fl && fl[k] !== undefined ? fl[k] : null, fs = f !== null ? 16 - Math.max(f.length, 1) : 16;
        for(let i = 0; i < 16; i++){
          const c = i >= fs && f !== null ? (f[i - fs] || '.') : main ? main[base + i] : '.';
          if(c !== '.' && c !== '-') hit(k, c, T(i), out, K);
        }
      }
      if(b === 0 && P.n > 0 && L >= 3 && sec.crash) hit('y', 'x', t0, out, Object.assign({ y: 0.6 }, K));
    }
    P.t += 16 * st; P.n++; P.bar++;
    if(P.bar >= sec.nb){ P.bar = 0; P.sec++; }
  }
  function resetPos(t){ pos = { sec: 0, bar: 0, t, n: 0, prev: null }; }
  function tick(){
    if(!ensure() || B.offline) return;
    const now = A.currentTime, m = isMuted();
    if(m !== lastMuted){ B.master.gain.setTargetAtTime(m ? 0 : 1, now, 0.02); lastMuted = m; }
    if(!playing) return;
    const live = !m && !isPaused() && gstate() === 'play';
    if(!live){ if(sess){ endSess(sess, 0.15); sess = null; } if(fileSrc){ try { fileSrc.stop(); } catch {} fileSrc = null; } pos.t = 0; return; }
    if(fileLoop){ if(!fileSrc && BUF[fileLoop]) fileSrc = sample(fileLoop, { music: true, loop: true, vol: 1, jitter: 0 }); return; }
    if(pending){ song = songs[pending]; pending = null; if(sess){ endSess(sess, 0.3); sess = null; } resetPos(now + 0.05); }
    if(!sess){ sess = newSess(song, now); if(pos.t < now + 0.03) pos.t = now + 0.05; }
    let guard = 0;
    while(pos.t < now + LOOK && guard++ < 4) scheduleBar();
  }

  // ---------------- sfx ----------------
  const J = (a = 0.1) => 1 + (Math.random() - 0.5) * a;                 // ±5 % pitch variation by default
  const tnow = () => AT !== null ? AT : A.currentTime + 0.005;
  const S0 = () => song || (songs[cur] || songs.chip);
  const kn = (d, oct) => { const S = S0(); return 12 * (oct + 1) + S.keyPc + sdeg(S.sc, d); };   // scale degree in the current key
  const last = {}; let live = [];
  function gate(name, dur, gap = 0.035, prio = false){
    if(isMuted() || !ensure()) return false;
    const t = tnow();
    if(last[name] !== undefined && t >= last[name] && t - last[name] < gap) return false;
    live = live.filter(e => e > t);
    if(live.length >= 14 && !prio) return false;
    last[name] = t; live.push(t + dur); return true;
  }
  function duck(amount, holdT){ const p = B.mduck.gain, t = tnow(); p.setTargetAtTime(1 - amount, t, 0.01); p.setTargetAtTime(1, t + holdT, 0.15); }
  const BELL = { type: 'fm', ratio: 2, idx: 1.6, idec: 0.12, dec: 0.5 }, GLASS = { type: 'fm', ratio: 3.5, idx: 2.5, idec: 0.4, dec: 1.2 };
  const MARI = { type: 'fm', ratio: 4, idx: 2.2, idec: 0.05, dec: 0.4 };
  const PLK = { type: 'pluck', wave: 'p25', cut: 2600, env: 2, fdec: 0.04, dec: 0.12 };
  function cadence(win, delay = 0){
    const S = S0(), t = tnow() + delay, bt = 60 / S.bpm * (win ? 1.1 : 1.5), sc = SCALES.major, key = S.keyPc, o = B.sfxWet;
    const prog = win ? [['b6', 0, 1], ['b7', 1, 1], ['1', 2, 3]] : [['4m', 0, 2], ['1m', 2, 4]];
    const mel = win ? [[12, 0, 0.5], [12, 0.5, 0.5], [14, 1, 1], [16, 2, 3]] : [[12, 0, 1], [8, 1, 1], [7, 2, 4]];
    const padP = S.inst.pad || { type: 'pad', wave: 'sawtooth', cut: 2000, vol: 0.2 };
    const leadP = S.inst.lead || S.inst.arp || BELL, lb = 12 * ((leadP.oct || 5) + 1) + key;
    const pg = G((padP.vol ?? 0.2) * 1.1), lg = G((leadP.vol ?? 0.15) * 1.2), bg = G(((S.inst.bass || {}).vol ?? 0.3) * 0.9);
    pg.connect(o); lg.connect(o); bg.connect(o);
    let prev = null;
    for(const [tok, at, len] of prog){
      const ch = parseChord(tok, sc), v = prev = voiceChord(ch, key, prev, 52, 74), tt = t + at * bt;
      play(padP.type === 'fm' || padP.type === 'ep' ? padP : Object.assign({}, padP, { a: 0.01 }), tt, v, len * bt * 0.95, 0.9, pg);
      play(S.inst.bass || PLK, tt, [36 + mod12(key + ch.root)], len * bt * 0.9, 0.9, bg);
    }
    for(const [semi, at, len] of mel) play(leadP, t + at * bt, [lb + semi], len * bt * 0.92, 0.9, lg);
    const tf = t + prog[prog.length - 1][1] * bt;
    DR.k(tf, 0.7, B.sfxIn, S.kit || {}); if(win) DR.y(tf, 0.5, B.sfxWet);
    if(!win) for(const [semi, at] of [[24, 0], [20, 1]]) play(GLASS, t + at * bt, [lb + semi - 12], bt, 0.25, B.sfxWet);
  }
  const X = {
    press(i = 0){ if(!gate('press', 0.08, 0.04)) return; const t = tnow(), j = J() * (1 - i * 0.12);
      nz(t, 0.015, 'highpass', 3000, 0.5, B.sfxIn); sweep(t, 'triangle', 520 * j, 860 * j, 0.07, 0.6, B.sfxIn); },
    point(n = 1){ if(!gate('point', 0.4, 0.05)) return; const t = tnow(), d = n > 1 ? Math.min(n, 15) : [1, 3, 5][Math.random() * 3 | 0];
      play(BELL, t, [kn(d, 6)], 0.3, 0.55, B.sfxWet); play(BELL, t + 0.06, [kn(d + 2, 6)], 0.3, 0.5, B.sfxWet);
      sweep(t, 'square', hz(kn(d, 5)), 0, 0.05, 0.14, B.sfxIn); duck(0.2, 0.12); },
    coin(){ if(!gate('coin', 0.5)) return; const t = tnow();
      play(PLK, t, [kn(5, 6)], 0.07, 0.5, B.sfxIn); play(Object.assign({}, PLK, { dec: 0.35 }), t + 0.07, [kn(8, 6)], 0.3, 0.55, B.sfxWet);
      play(BELL, t + 0.07, [kn(8, 6)], 0.4, 0.3, B.sfxWet); duck(0.2, 0.15); },
    combo(n = 1){ if(!gate('combo', 0.4, 0.04)) return; const t = tnow(), d = 1 + Math.min(n - 1, 14), v = Math.min(0.5, 0.3 + n * 0.015);
      play(Object.assign({}, PLK, { cut: 2000 + n * 250 }), t, [kn(d, 5)], 0.12, v, B.sfxWet); play(BELL, t, [kn(d, 6)], 0.3, v * 0.6, B.sfxWet);
      duck(0.2, 0.12);
      if(n % 5 === 0) for(let k = 1; k <= 3; k++) play(GLASS, t + k * 0.05, [kn(d + 2 * k, 6)], 0.3, 0.18, B.sfxWet); },
    hurt(){ if(!gate('hurt', 0.4, 0.08, true)) return; const t = tnow(), j = J();
      const sh = A.createWaveShaper(), c = new Float32Array(256); for(let i = 0; i < 256; i++){ const x = i / 127.5 - 1; c[i] = Math.tanh(x * 4); } sh.curve = c;
      const f = filt('lowpass', 2200, 2); sh.connect(f).connect(B.sfxIn);
      sweep(t, 'sawtooth', 360 * j, 95 * j, 0.24, 0.35, sh); sweep(t, 'square', 180 * j, 60 * j, 0.2, 0.2, sh);
      nz(t, 0.07, 'bandpass', 1100, 0.6, B.sfxIn, 1.2); duck(0.5, 0.2); },
    boom(){ if(!gate('boom', 1.2, 0.1, true)) return; const t = tnow(), j = J(0.06);
      sweep(t, 'sine', 120 * j, 34, 0.55, 0.75, B.sfxIn, 0.002); sweep(t, 'triangle', 240 * j, 60, 0.25, 0.4, B.sfxIn, 0.002);
      const n = nz(t, 0.9, 'lowpass', 3500, 0.75, B.sfxWet, 0.8); n.fl.frequency.exponentialRampToValueAtTime(180, t + 0.7);
      nz(t, 0.03, 'highpass', 3000, 0.6, B.sfxIn); duck(0.75, 0.5); },
    start(){ if(!gate('start', 0.8)) return; const t = tnow();
      const n = nz(t, 0.4, 'bandpass', 400, 0.25, B.sfxWet, 2); n.fl.frequency.exponentialRampToValueAtTime(3500, t + 0.3);
      play(PLK, t + 0.12, [kn(5, 5)], 0.1, 0.4, B.sfxWet); play(BELL, t + 0.12, [kn(5, 6)], 0.2, 0.25, B.sfxWet);
      play(Object.assign({}, PLK, { dec: 0.4 }), t + 0.26, [kn(8, 5)], 0.3, 0.45, B.sfxWet); play(BELL, t + 0.26, [kn(8, 6)], 0.5, 0.3, B.sfxWet); },
    level(){ if(!gate('level', 1.2, 0.3, true)) return; const S = S0(), t = tnow(), st = Math.min(0.09, 60 / S.bpm / 4);   // stinger in key
      [1, 3, 5, 8, 10].forEach((d, k) => { play(PLK, t + k * st, [kn(d, 5)], st * 1.5, 0.35, B.sfxWet); play(BELL, t + k * st, [kn(d, 6)], 0.4, 0.22 + k * 0.03, B.sfxWet); });
      play(GLASS, t + 5 * st, [kn(8, 6), kn(12, 6)], 1, 0.3, B.sfxWet); DR.y(t + 5 * st, 0.45, B.sfxWet); duck(0.35, 0.5); },
    whoosh(){ if(!gate('whoosh', 0.5)) return; const t = tnow(), j = J(0.2);
      const n = nz(t, 0.45, 'bandpass', 300 * j, 0, B.sfxWet, 2.5), p = n.g.gain, f = n.fl.frequency;
      p.setValueAtTime(0, t); p.linearRampToValueAtTime(1.4, t + 0.15); p.setTargetAtTime(0, t + 0.16, 0.08);
      f.exponentialRampToValueAtTime(2600 * j, t + 0.15); f.exponentialRampToValueAtTime(500, t + 0.4); },
    land(){ if(!gate('land', 0.2, 0.05)) return; const t = tnow(), j = J();
      sweep(t, 'sine', 160 * j, 55, 0.1, 0.8, B.sfxIn, 0.001); sweep(t, 'triangle', 320 * j, 110, 0.06, 0.4, B.sfxIn, 0.001); nz(t, 0.05, 'lowpass', 900, 0.7, B.sfxIn); },
    pop(){ if(!gate('pop', 0.12, 0.03)) return; const t = tnow(), j = J(0.16);
      sweep(t, 'sine', 380 * j, 1400 * j, 0.06, 0.9, B.sfxIn, 0.001); sweep(t, 'triangle', 760 * j, 2400 * j, 0.04, 0.3, B.sfxIn, 0.001); nz(t, 0.008, 'highpass', 4000, 0.4, B.sfxIn); },
    jump(){ if(!gate('jump', 0.2, 0.05)) return; const t = tnow(), j = J();
      sweep(t, 'p25', 260 * j, 720 * j, 0.15, 0.35, B.sfxIn); sweep(t, 'sine', 260 * j, 720 * j, 0.15, 0.45, B.sfxIn); },
    shoot(){ if(!gate('shoot', 0.15, 0.04)) return; const t = tnow(), j = J();
      sweep(t, 'sawtooth', 1500 * j, 220, 0.13, 0.4, B.sfxIn); sweep(t, 'square', 750 * j, 110, 0.1, 0.2, B.sfxIn); nz(t, 0.04, 'highpass', 2500, 0.6, B.sfxIn); },
    power(){ if(!gate('power', 0.8)) return; const t = tnow();
      for(let k = 0; k < 8; k++){ play(PLK, t + k * 0.045, [kn(1 + k * 2, 4) + 12], 0.08, 0.45 + k * 0.03, B.sfxWet); play(BELL, t + k * 0.045, [kn(1 + k * 2, 5) + 12], 0.15, 0.2, B.sfxWet); }
      duck(0.3, 0.4);
      const n = nz(t, 0.5, 'bandpass', 500, 0.2, B.sfxWet, 3); n.fl.frequency.exponentialRampToValueAtTime(6000, t + 0.4); },
    click(){ if(!gate('click', 0.03, 0.03)) return; const t = tnow(); sweep(t, 'sine', 1900, 1700, 0.025, 0.6, B.sfxIn, 0.001); nz(t, 0.008, 'highpass', 4000, 0.4, B.sfxIn); },
    win(){ if(!gate('win', 2.5, 0.5, true)) return; cadence(true); },
    lose(){ if(!gate('lose', 2.5, 0.5, true)) return; cadence(false); },
  };
  for(const k in X){ const f = X[k]; X[k] = (...a) => { try { f(...a); } catch (e) { if(env(() => window.__AUD_DEBUG, false)) console.error(e); } }; }

  // ---------------- samples (CC0 files next to index.html) ----------------
  const BUF = {}, PEND = {};
  function flushLoads(){
    if(!A || B.offline) return;
    for(const k in PEND){ const u = PEND[k]; delete PEND[k];
      fetch(u).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => A.decodeAudioData(b, ok, no))).then(d => { BUF[k] = d; }).catch(() => {}); }
  }
  function sample(name, o = {}){
    if(isMuted() || !ensure() || !BUF[name]) return null;
    const s = A.createBufferSource(), g = G(o.vol ?? 0.8); s.buffer = BUF[name]; s.loop = !!o.loop;
    s.playbackRate.value = (o.rate || 1) * (o.jitter === 0 ? 1 : J(o.jitter || 0.08));
    s.connect(g).connect(o.music ? B.music : B.sfxIn); s.start(tnow()); return s;
  }

  // ---------------- install into the template ----------------
  function start(){
    if(!env(() => THEME.music, true) || !ensure()) return;
    const want = env(() => THEME.sound, null);
    if(want && songs[want]) cur = want;
    song = songs[cur]; pending = null; playing = true; if(sess){ endSess(sess, 0.05); sess = null; }
    decodeAll(song);
    resetPos(A.currentTime + 0.08);
  }
  function stop(){ playing = false; if(A && sess){ endSess(sess, 0.25); sess = null; } if(fileSrc){ try { fileSrc.stop(); } catch {} fileSrc = null; } }
  for(const k in STYLES) songs[k] = compile(k, STYLES[k]);
  { const w = env(() => THEME.sound, null); if(w && songs[w]) prefetch(songs[w]); }   // sampled style: download during the title screen
  try { Object.assign(sfx, X); } catch {}
  try { music.start = start; music.stop = stop; } catch {}
  try { tone = function(f, d = 0.08, type = 'sine', vol = 0.15, slide = 0, delay = 0){        // old tone() calls get the mix bus too
    if(isMuted() || !ensure()) return; const t = A.currentTime + delay; sweep(t, type, f, slide ? Math.max(30, f + slide) : 0, d, vol, B.sfxIn); }; } catch {}
  try { on('over', () => { const win = env(() => newBest, false) || env(() => players.length > 1 && players.some(p => p.score > 0), false); (win ? X.win : X.lose)(); }); } catch {}

  return {
    // style('lofi') picks a style (switches at the next bar if music is playing); style() returns the current name.
    style(n){ if(n === undefined) return cur; if(!songs[n]) throw new Error('AUD: no style ' + n + ' (have ' + Object.keys(songs) + ')'); cur = n; if(playing) pending = n; else song = songs[n]; if(A) decodeAll(songs[n]); else prefetch(songs[n]); return n; },
    ready: () => decodeAll(songs[cur]),                                          // promise: samples of the current style decoded (or failed)
    sampleStats: () => JSON.parse(JSON.stringify(SFSTAT)),                       // per instrument: files, bytes, fetchMs, readyMs, failed
    credit: () => (songs[cur] && songs[cur].credit) || '',                        // credit line to show (CC BY samples)
    styles: () => Object.keys(songs).map(k => ({ name: k, title: songs[k].title, bpm: songs[k].bpm, key: songs[k].key + ' ' + songs[k].scale })),
    add(name, data){ songs[name] = compile(name, data); return name; },          // throws a readable error on bad data
    data: name => STYLES[name || cur],                                           // copy one as a starting point
    intensity(n){ forcedL = n || null; },                                        // override level → layers (null = follow level)
    vol(m = 1, s = 1){ musicVol = m; sfxVol = s; if(B){ B.music.gain.value = 0.55 * m * (S0().vol || 1); B.sfxIn.gain.value = 0.9 * s; } },
    stinger: () => X.level(), cadence: win => (win ? X.win : X.lose)(),
    ping(d, oct = 6){ if(gate('ping', 0.3, 0.02)) play(BELL, tnow(), [kn(d, oct)], 0.3, 0.4, B.sfxWet); },   // one bell note on scale degree d, in key
    // primitives for a game's own sfx (all go through the sfx bus; rev = also send to reverb):
    blip(f0, f1 = 0, dur = 0.1, vol = 0.4, type = 'sine', rev = false){ if(gate('blip', dur, 0.01)) sweep(tnow(), type, f0 * J(), f1 ? f1 * J() : 0, dur, vol, rev ? B.sfxWet : B.sfxIn); },
    noise(dur = 0.1, type = 'bandpass', freq = 1000, vol = 0.4, toFreq = 0, rev = false){ if(!gate('noise', dur, 0.01)) return; const t = tnow(), n = nz(t, dur, type, freq, vol, rev ? B.sfxWet : B.sfxIn, 1); if(toFreq) n.fl.frequency.exponentialRampToValueAtTime(toFreq, t + dur); },
    duck: (amount = 0.4, holdT = 0.2) => { if(ensure()) duck(amount, holdT); },
    loud(){ try { navigator.audioSession.type = 'playback'; } catch {} },        // iOS 17+: play even with the silent switch on
    load(name, url){ PEND[name] = url; flushLoads(); },                          // fetch + decode after the first tap
    play: sample,                                                                // AUD.play('hit', {vol, rate, jitter, loop})
    useFile(name){ fileLoop = name || null; if(fileSrc){ try { fileSrc.stop(); } catch {} fileSrc = null; } },   // a decoded loop replaces the synth music
    // ---- for the render harness (OfflineAudioContext) ----
    at(t){ AT = t === undefined ? null : t; },
    render({ seconds, level: lv = () => 1, from = 0, style: st } = {}){
      if(!ensure()) throw new Error('AUD.render: set AC first');
      song = songs[st || cur]; resetPos(0.05); pos.sec = from; sess = newSess(song, 0); const bars = [];
      while(pos.t < seconds){ forcedL = lv(pos.t); bars.push({ t: pos.t, L: forcedL, sec: song.form[pos.sec % song.form.length], bar: pos.bar }); scheduleBar(); }
      endSess(sess, 0.3, seconds); sess = null; forcedL = null; return bars;
    },
  };
})();
