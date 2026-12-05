// STELLATE 88 prototype: the sound engine and sequencer in the browser (revision 4), on top of ui/model.js.
// The same model and behaviour are the spec for the plugin's native engine (src/stellate88).
// Load ui/model.js first; this adds the audio parts to window.S88.
(function () {
'use strict';
const M = window.S88;
const clamp = M.clamp, env = M.env;
const { W_NOISE, W_METAL, W_TABLE, DIV_STEPS, ECHO_BEATS, PH, lfoValue, vowelArc } = M._internal;

// ======================================================================= samples (the parts that need the engine)
function pickSample(o, vel) { // velocity layer, then round robin within the group
  const base = M.samples[o.sample]; if (!base) return o.sample;
  if (o.rrMode === 0) return o.sample;
  const g = M.samples.map((s, i) => [s, i]).filter(([s]) => s.group === base.group && !s.user === !base.user);
  if (g.length <= 1) return o.sample;
  const layers = [...new Set(g.map(([s]) => s.vel))].sort();
  const layer = layers[Math.min(layers.length - 1, Math.floor(vel / 128 * layers.length))];
  const cands = g.filter(([s]) => s.vel === layer).map(([, i]) => i);
  if (o.rrMode === 2) return cands[Math.floor(Math.random() * cands.length)];
  o._rr = ((o._rr || 0) + 1) % cands.length; return cands[o._rr];
}
M.importSample = async (arrayBuffer, name) => { // any audio file, made mono, 32 kHz, 12-bit
  if (!ac) M.start();
  const buf = await ac.decodeAudioData(arrayBuffer.slice(0));
  const ch = [...Array(buf.numberOfChannels)].map((_, c) => buf.getChannelData(c));
  const ratio = buf.sampleRate / 32000, len = Math.min(Math.floor(buf.length / ratio), 32000 * 12), out = new Float32Array(len);
  let pk = 0; for (let i = 0; i < len; ++i) { let v = 0; for (const c of ch) v += c[Math.floor(i * ratio)]; out[i] = v / ch.length; pk = Math.max(pk, Math.abs(out[i])); }
  for (let i = 0; i < len; ++i) out[i] = Math.round(out[i] / (pk || 1) * 0.95 * 2047) / 2047;
  M.samples.push({ name: name.toUpperCase().replace(/\.[A-Z0-9]+$/, '').slice(0, 14), group: 'U' + M.samples.length, vel: 1, rr: 1, cat: 'USER', data: out, rate: 32000, root: 60, loop: null, slices: null, user: true });
  return M.samples.length - 1;
};

// ======================================================================= voices
const NV = 8, POOL = 128;
M.POOL = POOL;
class OpState { constructor() { this.ph = new Float64Array(8); this.sp = new Float64Array(8); this.env = 0; this.st = 0; this.o1 = 0; this.o2 = 0;
  this.lfsr = 0x7FFFF; this.noise = 0; this.nph = 0; this.smp = 0; this.vary = 1; this.gain = 1; this.done = true; this.end = 0; this.drift = 0; this.fast = false; } }
class Voice {
  constructor() { this.on = false; this.ops = [0, 1, 2, 3].map(() => new OpState()); this.note = 60; this.vel = 1; this.age = 0; this.patch = null;
    this.menv = 0; this.mst = 0; this.lfoPh = [0, 0]; this.lfoHold = [0, 0, 0, 0]; this.lfoT = 0; this.rnd = 0; this.panOff = 0;
    this.hz = 261; this.hzTarget = 261; this.held = true; this.rs = 12345; this.crushN = 0; this.crushL = 0; this.crushR = 0;
    this.sp = null; this.cf = [500, 1500, 2500]; this.res = new Float64Array(24); this.gph = new Float64Array(8); this.gprev = new Float64Array(8); this.rc = null; this.rcn = null; this.resN = 0; this.stack = []; this.t = 0; }
}
let SR = 48000;
const tracksV = Array.from({ length: 8 }, () => Array.from({ length: NV }, () => new Voice()));
M.voices = tracksV;
M.activity = Array.from({ length: 8 }, () => new Float32Array(NV));
M.meters = new Float32Array(9);
M.pool = new Int32Array(8);
M.modWheel = 0; M.glfo = 0; M.fill = false; M.singer = 0;
M.speechNow = { f1: 500, f2: 1500, k: '', t: -1, word: '' };
let ageCount = 0;
const altPan = [1, 1, 1, 1, 1, 1, 1, 1];
const noteHz = n => 440 * 2 ** ((n - 69) / 12);
const opCost = P => P.ops.reduce((a, o) => a + (o.type === 'OFF' ? 0 : o.unison), 0);

M.noteOn = (t, note, vel = 100) => {
  const tr = M.song.tracks[t]; if (!tr) return -1;
  const vs = tracksV[t];
  if (tr.mode === 3) {
    const vi = ((note % 8) + 8) % 8, P = tr.kit[vi];
    if (P.choke) vs.forEach((v, i) => { if (i !== vi && v.on && tr.kit[i].choke === P.choke) release(v, true); });
    makeRoom(t, opCost(P), vi);
    start(t, vi, P.note, vel, P, true); return vi;
  }
  const P = tr.patch;
  if (tr.mode === 2 && vs[0].on && vs[0].held) { const v = vs[0]; v.note = note; v.hzTarget = noteHz(note); v.stack.push(note); return 0; }
  let vi = 0;
  if (tr.mode === 0) {
    let best = 0, bestScore = Infinity;
    for (let i = 0; i < NV; ++i) { const v = vs[i]; if (!v.on) { best = i; break; } const s = (v.held ? 1e9 : 0) + v.age; if (s < bestScore) { bestScore = s; best = i; } }
    vi = best;
  }
  makeRoom(t, opCost(P), vi);
  start(t, vi, note, vel, P, false);
  return vi;
};
function makeRoom(t, need, keep) { // steal the quietest voices when the chip's oscillator pool is full
  const vs = tracksV[t];
  for (let guard = 0; guard < NV; ++guard) {
    const used = vs.reduce((a, v, i) => a + (v.on && i !== keep ? opCost(v.patch) : 0), 0);
    if (used + need <= POOL) return;
    let q = -1, ql = Infinity; vs.forEach((v, i) => { if (v.on && i !== keep) { const l = Math.max(...v.ops.map(s => s.env)); if (l < ql) { ql = l; q = i; } } });
    if (q < 0) return; vs[q].on = false;
  }
}
function start(t, vi, note, vel, P, drum) {
  const v = tracksV[t][vi], tr = M.song.tracks[t];
  const from = v.on ? v.hz : null;
  v.on = true; v.held = !drum; v.note = note; v.vel = vel / 127; v.age = ++ageCount; v.patch = P; v.t = t; v.stack = [note];
  v.hzTarget = noteHz(note); v.hz = (P.glide && from && tr.mode !== 0) ? from : v.hzTarget;
  v.menv = 0; v.mst = 1; v.rnd = Math.random() * 2 - 1; v.lfoT = 0;
  for (let k = 0; k < 2; ++k) if (P.lfo[k].retrig) { v.lfoPh[k] = 0; v.lfoHold[k] = Math.random() * 2 - 1; }
  const w = P.width / 100;
  v.panOff = P.panMode === 1 ? (altPan[t] = -altPan[t]) * w * 0.8 : P.panMode === 2 ? (Math.random() * 2 - 1) * w : P.panMode === 3 ? clamp((note - 60) / 24, -1, 1) * w : 0;
  const ageAmt = clamp(P.age + (tr.laneNow && tr.laneDst === 8 ? tr.laneNow : 0), 0, 127) / 127;
  P.ops.forEach((o, i) => {
    const s = v.ops[i]; s.st = o.type === 'OFF' ? 0 : 1; s.env = 0; s.done = o.type === 'OFF'; s.o1 = s.o2 = 0; s.fast = false;
    s.drift = (Math.random() * 2 - 1) * ageAmt * 35;
    for (let u = 0; u < 8; ++u) { s.ph[u] = o.type === 'OSC' && o.unison === 1 ? 0 : Math.random(); s.sp[u] = 0; }
    s.vary = 1; s.gain = 1;
    if (o.type === 'SAMPLE') {
      s.smp = pickSample(o, vel);
      if (o.rrMode === 3) { s.vary = 2 ** ((Math.random() * 2 - 1) * 30 / 1200); s.gain = 0.82 + Math.random() * 0.18; }
      const smp = M.samples[s.smp]; const len = smp ? smp.data.length : 0;
      let st = Math.floor(o.start / 100 * len * 0.95), end = len;
      if (smp && smp.slices && o.slice >= 0) { const k = o.slice % smp.slices.length; st = smp.slices[k]; end = smp.slices[k + 1] || len; }
      s.end = end;
      for (let u = 0; u < 8; ++u) s.sp[u] = o.rev ? end - 1 : st;
      s.st0 = st;
    }
    if (o.type === 'VOICE') {
      const words = M.lyricWords(tr.lyric || 'ah'); const word = words[tr.word % Math.max(1, words.length)] || 'ah';
      const all = v.sayAll; if (!all) tr.word = (tr.word + 1) % Math.max(1, words.length);
      const segs = all ? words.flatMap(w2 => [...M.wordSegments(w2), { ...PH._, dur: 60 }]) : M.wordSegments(word);
      let hold = -1; segs.forEach((g, j) => { if (g.kind === 'V') hold = j; });
      v.sp = { segs: segs.length ? segs : [{ ...PH.AH }], idx: 0, t: 0, hold: all ? -1 : hold, released: !!all, tf: [500, 1500, 2500], av: 0, an: 0, fn: 0, asp: 0, word, done: false };
      v.sayAll = false;
      M.speechNow.word = word; M.speechNow.t = t;
    }
  });
  if (!P.ops.some(o => o.type === 'VOICE')) v.sp = null;
}
function release(v, fast) {
  v.held = false;
  if (v.sp) v.sp.released = true;
  v.ops.forEach(s => { if (s.st && s.st < 4) s.st = 4; if (fast) s.fast = true; });
  v.mst = 3;
}
M.noteOff = (t, note) => {
  const tr = M.song.tracks[t]; if (!tr || tr.mode === 3) return;
  tracksV[t].forEach(v => {
    if (!v.on || !v.held) return;
    if (tr.mode === 2 && v.stack.length > 1) { v.stack = v.stack.filter(n => n !== note); const top = v.stack[v.stack.length - 1]; if (note === v.note) { v.note = top; v.hzTarget = noteHz(top); } return; }
    if (v.note === note || tr.mode === 1) release(v);
  });
};
M.allOff = () => tracksV.forEach(vs => vs.forEach(v => { v.on = false; }));
M.allOffSoft = () => tracksV.forEach(vs => vs.forEach(v => { if (v.on) release(v); }));
M.say = t => { const tr = M.song.tracks[t]; if (!tr.patch) return; const v = tracksV[t][0]; v.sayAll = true; start(t, 0, 57, 100, tr.patch, false); release(v); };

// ======================================================================= render
let glfoPh = 0;
function envStep(s, e, n, leak) {
  if (s.st === 1) { s.env += n / Math.max(1, e.a * SR / 1000); if (s.env >= 1) { s.env = 1; s.st = 2; } }
  else if (s.st === 2) { const sus = e.s / 100; s.env += (sus - s.env) * (1 - Math.exp(-4.6 * n / Math.max(1, e.d * SR / 1000))); }
  else if (s.st === 4) { s.env -= s.env * (1 - Math.exp(-4.6 * n / Math.max(1, (s.fast ? 12 : e.r) * SR / 1000))); if (s.env < 2e-4 + leak) { s.env = 0; s.st = 0; s.done = true; } }
}
const CTL = 16;
function renderVoice(v, t, outs, i0, i1, bpm, trBuf) {
  const P = v.patch, tr = M.song.tracks[t], A = M.ALGOS[P.algo];
  const lane = tr.laneNow, laneDst = tr.laneDst;
  const sends = tr.sends.map((s, k) => clamp(s + (lane != null && laneDst === 10 + k ? lane - 64 : 0), 0, 100) / 100);
  const silent = tr.mute || (M.anySolo && !tr.solo);
  let peak = 0;
  const ol = [1, 1, 1, 1], opHz = [0, 0, 0, 0], opLv = [0, 0, 0, 0], opPan = [0, 0, 0, 0], outv = [0, 0, 0, 0];
  for (let i = i0; i < i1; i += CTL) {
    const n = Math.min(CTL, i1 - i), dt = n / SR;
    v.lfoT += dt;
    if (v.mst === 1) { v.menv += n / Math.max(1, P.menv.a * SR / 1000); if (v.menv >= 1) { v.menv = 1; v.mst = 2; } }
    else if (v.mst === 2) v.menv += (P.menv.s / 100 - v.menv) * (1 - Math.exp(-4.6 * n / Math.max(1, P.menv.d * SR / 1000)));
    else v.menv -= v.menv * (1 - Math.exp(-4.6 * n / Math.max(1, P.menv.r * SR / 1000)));
    let pitch = 0, cut = 0, res = 0, drv = 0, tpos = 0, fm = 1, pan = 0, vol = 1, bend = 0, det = 0, pw = 0, vowel = 0, ageMod = 0, sstart = 0;
    ol.fill(1);
    const lfoRate = [0, 0];
    let amp = 0; A.out.forEach(k => { amp = Math.max(amp, v.ops[k].env); });
    for (const r of P.mod) if (r.src && r.dst === 16) lfoRate[0] += 0; // rates resolved below
    const lv = [lfoValue(P.lfo[0], 0, v, 0, dt, bpm), lfoValue(P.lfo[1], 0, v, 1, dt, bpm)];
    const src = [0, v.menv, lv[0], lv[1], M.glfo, v.vel, (v.note - 60) / 24, M.modWheel, v.rnd, amp, lane == null ? 0 : (lane - 64) / 64, M.singer];
    for (const r of P.mod) {
      if (!r.src || !r.dst || !r.amt) continue;
      const x = src[r.src] * r.amt / 100;
      switch (r.dst) {
        case 1: pitch += x * 24; break; case 2: cut += x * 127; break; case 3: res += x * 127; break; case 4: drv += x * 127; break;
        case 5: tpos += x * 127; break; case 6: fm *= Math.max(0, 1 + x * 2); break; case 7: case 8: case 9: case 10: ol[r.dst - 7] *= Math.max(0, 1 + x * 2); break;
        case 11: pan += x; break; case 12: vol *= Math.max(0, 1 + x); break; case 13: bend += x * 127; break; case 14: det += x * 50; break; case 15: sstart += x; break;
        case 16: lfoRate[0] += x * 64; break; case 17: lfoRate[1] += x * 64; break; case 18: pw += x * 50; break; case 19: vowel += x; break; case 20: ageMod += x * 127; break;
      }
    }
    if (lfoRate[0] || lfoRate[1]) { /* applied next block through the rate offset */ P._lfoAdd = lfoRate; }
    // the pattern's lane sets its parameter outright
    let cutBase = P.cut, resBase = P.res, drvBase = P.drive;
    if (lane != null) switch (laneDst) {
      case 1: cutBase = lane; break; case 2: resBase = lane; break; case 3: drvBase = lane; break; case 4: tpos += lane - 64; break;
      case 5: fm *= lane / 64; break; case 6: bend += lane; break; case 7: vowel += (lane - 64) / 64; break; case 8: ageMod += lane; break; case 9: pan += (lane - 64) / 64; break;
    }
    const age = clamp(P.age + ageMod, 0, 127) / 127;
    if (v.hz !== v.hzTarget) { const g = P.glide ? 1 - Math.exp(-n / (P.glide * SR / 1000)) : 1; v.hz += (v.hzTarget - v.hz) * g; if (Math.abs(v.hz - v.hzTarget) < 0.01) v.hz = v.hzTarget; }
    const baseHz = v.hz * 2 ** (pitch / 12);
    let a1 = 0, a2 = 0, a3 = 0, kq = 2;
    const grit = P.grit || age > 0.35;
    if (P.filter) {
      const c = clamp(cutBase + cut + P.fenv * v.menv + P.keytrack / 100 * (v.note - 60), 0, 127);
      let fc = Math.min(20 * 2 ** (c / 127 * 9.8), SR * 0.45); if (grit) fc = 20 * 2 ** (Math.round(Math.log2(fc / 20) * 8) / 8);
      const g = Math.tan(Math.PI * fc / SR); kq = 2 - clamp(resBase + res, 0, 127) / 127 * 1.92;
      a1 = 1 / (1 + g * (g + kq)); a2 = g * a1; a3 = g * a2;
    }
    const drive = 1 + clamp(drvBase + drv, 0, 127) / 127 * 6;
    let alive = false;
    const leak = age * 0.004;
    for (let k = 0; k < 4; ++k) {
      const o = P.ops[k], s = v.ops[k];
      if (o.type === 'OFF') { opLv[k] = 0; continue; }
      envStep(s, o.env, n, leak);
      if (!s.done && A.out.includes(k)) alive = true;
      const ratio = M.RATIOS[o.ratio] * 2 ** ((o.fine + s.drift) / 1200);
      opHz[k] = o.fixed ? o.hz * 2 ** (pitch / 12) * 2 ** (s.drift / 1200) : (o.keytrack ? baseHz : 261.63 * 2 ** (pitch / 12)) * ratio;
      opLv[k] = o.level / 100 * Math.max(s.env, s.done ? 0 : leak * 4) * (1 - o.vel / 100 * (1 - v.vel)) * ol[k] * s.gain;
      opPan[k] = clamp(o.pan / 64 + pan + v.panOff, -1, 1);
    }
    if (!alive) { v.on = false; break; }
    const vlev = P.level / 100 * vol * (silent ? 0 : 1) * (tr.level / 100);
    const bitsN = Math.min(P.bits, Math.round(12 - age * 8)), bits = bitsN < 12 ? 2 ** (bitsN - 1) : 0;
    const crush = Math.max(P.crush ? Math.floor(P.crush / 127 * 40) : 0, Math.floor(age * age * 24));
    const tp = clamp(tr.pan / 100, -1, 1), tl = Math.min(1, 1 - tp), trr = Math.min(1, 1 + tp);
    for (let j = 0; j < n; ++j) {
      let L = 0, R = 0;
      for (let k = 0; k < 4; ++k) {
        const o = P.ops[k], s = v.ops[k];
        if (o.type === 'OFF' || (!opLv[k] && s.done)) { outv[k] = 0; continue; }
        let pm = 0; for (const m of A.mods[k]) pm += outv[m];
        pm *= fm;
        const fbk = o.fb ? (s.o1 + s.o2) * 0.5 * o.fb / 100 * 1.5 : 0;
        const nu = o.type === 'VOICE' ? 1 : o.unison, hz = opHz[k];
        let sumL = 0, sumR = 0, mono = 0;
        if (o.type === 'VOICE') { mono = voiceSample(v, s, P, o, hz, vowel); }
        else for (let u = 0; u < nu; ++u) {
          const dc = nu > 1 ? (o.detune + det) * (2 * u / (nu - 1) - 1) : 0;
          let w = 0;
          if (o.type === 'SAMPLE') {
            const smp = M.samples[s.smp]; if (!smp) break;
            const d = smp.data, end = s.end; let p = s.sp[u];
            const rate = smp.rate / SR * (o.keytrack ? hz / noteHz(smp.root) / M.RATIOS[o.ratio] * M.RATIOS[o.ratio] : M.RATIOS[o.ratio] * 2 ** (o.fine / 1200)) * 2 ** (dc / 1200) * s.vary;
            if (o.rev) { if (p <= s.st0) { w = 0; if (u === 0 && smp.loop == null) { s.done = true; s.st = 0; } } else { w = d[p | 0]; s.sp[u] = p - rate; } }
            else {
              if (p >= end - 1) { if (smp.loop == null || o.slice >= 0) { if (u === 0) { s.done = true; s.st = 0; } continue; } p = smp.loop + (p - (end - 1)); }
              const ix = p | 0, fr = p - ix; w = d[ix] + (d[Math.min(ix + 1, end - 1)] - d[ix]) * fr;
              s.sp[u] = p + rate * (1 + pm * 0.04);
            }
          } else if (o.wave === W_NOISE || o.wave === W_METAL) {
            const bn = o.wave === W_NOISE ? 23 : 5;
            s.nph += hz * 2 ** (dc / 1200) * 8 / SR;
            while (s.nph >= 1) { s.nph -= 1; const tp2 = bn === 23 ? [22, 17] : [4, 2]; const b = ((s.lfsr >> tp2[0]) ^ (s.lfsr >> tp2[1])) & 1; s.lfsr = ((s.lfsr << 1) | b) & ((1 << bn) - 1); if (!s.lfsr) s.lfsr = 1; s.noise = ((s.lfsr >> (bn - 5)) & 31) / 15.5 - 1; }
            w = s.noise;
          } else {
            let ph = s.ph[u] += hz * 2 ** (dc / 1200) / SR; if (ph >= 1) { ph -= Math.floor(ph); s.ph[u] = ph; }
            let p = ph + pm + fbk; p -= Math.floor(p);
            const wp = clamp(o.bend + bend, 0, 127);
            if (wp) { const b = (128 - wp) / 256; p = p < b ? p * 0.5 / b : 0.5 + (p - b) * 0.5 / (1 - b); }
            if (o.wave >= W_TABLE) w = M.tableAt(o.wave, o.pos + tpos, (p * 256) | 0);
            else switch (o.wave) {
              case 0: w = Math.sin(2 * Math.PI * p); break;
              case 1: w = p < 0.5 ? 4 * p - 1 : 3 - 4 * p; break;
              case 2: w = 2 * p - 1; break;
              case 3: w = p < clamp(o.pw + pw, 2, 98) / 100 ? 1 : -1; break;
              case 4: { const a = ((p < 0.5 ? p * 2 : 2 - p * 2) * 4095) | 0, b = (p * 4095) | 0; w = (a & b) / 2047.5 - 1; break; }
              case 5: { const a = p < clamp(o.pw + pw, 2, 98) / 100 ? 4095 : 0, b = (p * 4095) | 0; w = (a & b) / 2047.5 - 1; break; }
            }
          }
          mono += w;
          if (nu > 1) { const pp = clamp(opPan[k] + (2 * u / (nu - 1) - 1) * P.width / 100, -1, 1); sumL += w * (1 - pp); sumR += w * (1 + pp); }
        }
        const lv2 = opLv[k], outm = mono / nu * lv2;
        s.o2 = s.o1; s.o1 = mono / nu;
        outv[k] = outm * 2.2;
        if (A.out.includes(k)) {
          if (nu > 1) { L += sumL / nu * lv2; R += sumR / nu * lv2; }
          else { const pp = opPan[k]; L += outm * (1 - pp); R += outm * (1 + pp); }
        }
      }
      if (bits) { L = Math.round(L * bits) / bits; R = Math.round(R * bits) / bits; }
      if (crush) { if (v.crushN-- <= 0) { v.crushN = crush; v.crushL = L; v.crushR = R; } L = v.crushL; R = v.crushR; }
      if (P.filter) {
        L = Math.tanh(L * drive) / Math.sqrt(drive) * 1.4; R = Math.tanh(R * drive) / Math.sqrt(drive) * 1.4;
        const r = v.res;
        for (let c = 0; c < 2; ++c) {
          let x = c ? R : L;
          for (let st = 0; st < (P.filter === 2 ? 2 : 1); ++st) {
            const q = c * 8 + st * 4, ic1 = r[q], ic2 = r[q + 1];
            const v3 = x - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
            r[q] = 2 * v1 - ic1; r[q + 1] = 2 * v2 - ic2;
            if (grit) { r[q] = Math.round(r[q] * 2048) / 2048; r[q + 1] = Math.round(r[q + 1] * 2048) / 2048; }
            x = P.filter <= 2 ? v2 : P.filter === 3 ? v1 : P.filter === 4 ? x - kq * v1 - v2 : x - kq * v1;
          }
          if (c) R = x; else L = x;
        }
      } else if (P.drive) { L = Math.tanh(L * drive) / Math.sqrt(drive); R = Math.tanh(R * drive) / Math.sqrt(drive); }
      L *= vlev * 0.3 * tl; R *= vlev * 0.3 * trr;
      const ix = i + j;
      outs[0][ix] += L; outs[1][ix] += R;
      outs[2][ix] += L * sends[0]; outs[3][ix] += R * sends[0]; outs[4][ix] += L * sends[1]; outs[5][ix] += R * sends[1]; outs[6][ix] += L * sends[2]; outs[7][ix] += R * sends[2];
      if (trBuf) { trBuf[ix] += L + R; }
      const a = Math.abs(L) + Math.abs(R); if (a > peak) peak = a;
    }
  }
  return peak;
}
function voiceSample(v, s, P, o, hz, vowelMod) {
  const sp = v.sp; if (!sp) return 0;
  const S = P.speech;
  sp.t += 1000 / SR * S.rate / 100;
  let seg = sp.segs[sp.idx];
  if (sp.t >= seg.dur) {
    if (sp.idx === sp.hold && !sp.released) sp.t = seg.dur;
    else {
      sp.idx++; sp.t = 0;
      if (sp.idx >= sp.segs.length) { sp.idx = sp.segs.length - 1; if (!sp.done) { sp.done = true; v.ops.forEach(x => { if (x.st && x.st < 4) x.st = 4; }); } }
      seg = sp.segs[sp.idx];
      if (seg.f1) sp.tf = [seg.f1, seg.f2, seg.f3];
      M.speechNow.k = seg.k; M.speechNow.t = v.t;
    }
  }
  const morph = clamp(o.vowel / 64 + vowelMod, -1, 1);
  const target = morph ? vowelArc(morph) : null;
  const kf = 1 - Math.exp(-1000 / (S.glide * SR)), ka = 1 - Math.exp(-1000 / (8 * SR));
  const scale = S.size / 100;
  for (let k = 0; k < 3; ++k) { const tf = target ? sp.tf[k] + (target[k] - sp.tf[k]) * Math.abs(morph) : sp.tf[k]; v.cf[k] += (tf * scale - v.cf[k]) * kf; }
  const cons = seg.kind === 'V' || seg.kind === 'G' || seg.kind === 'S' || seg.kind === 'N' ? 1 : o.cons / 100;
  sp.av += ((sp.done ? 0 : seg.av) - sp.av) * ka; sp.an += ((sp.done ? 0 : seg.an * cons) - sp.an) * ka; sp.fn = seg.fn; sp.asp = seg.fn === -1 ? 1 : 0;
  M.speechNow.f1 = v.cf[0]; M.speechNow.f2 = v.cf[1]; M.singer = clamp((v.cf[0] - 250) / 500, 0, 1) * 2 - 1;
  if (v.resN++ % 32 === 0) {
    const T = 1 / SR;
    v.rc = [0, 1, 2].map(k => { const bw = [60, 90, 150][k]; const C = -Math.exp(-2 * Math.PI * bw * T), B = 2 * Math.exp(-Math.PI * bw * T) * Math.cos(2 * Math.PI * Math.min(v.cf[k], SR * 0.45) * T); return [1 - B - C, B, C]; });
    const fn = sp.fn > 0 ? sp.fn * scale : 3000, C = -Math.exp(-2 * Math.PI * 1200 * T), B = 2 * Math.exp(-Math.PI * 1200 * T) * Math.cos(2 * Math.PI * Math.min(fn, SR * 0.4) * T);
    v.rcn = [1 - B - C, B, C];
  }
  const vib = 1 + Math.sin(v.lfoT * 2 * Math.PI * 5.5) * S.vib / 100 * 0.012;
  let x = 0;
  const nu = Math.max(1, o.unison);
  for (let k = 0; k < nu; ++k) {
    const d = nu > 1 ? 2 ** ((o.detune * (2 * k / (nu - 1) - 1)) / 1200) : 1;
    let q = v.gph[k] += hz * d * vib / SR; if (q >= 1) { q -= 1; v.gph[k] = q; }
    const fl = q < 0.4 ? 0.5 * (1 - Math.cos(Math.PI * q / 0.4)) : q < 0.56 ? Math.cos(Math.PI * (q - 0.4) / 0.32) : 0;
    x += fl - v.gprev[k]; v.gprev[k] = fl;
  }
  x /= Math.sqrt(nu);
  v.rs = (v.rs * 1664525 + 1013904223) >>> 0; const noise = v.rs / 2147483648 - 1;
  const br = o.breath / 100;
  x = x * sp.av * 6 * (1 - br) + noise * (sp.asp * sp.an + (0.04 + br * 0.5) * sp.av);
  const r = v.res;
  for (let k = 0; k < 3; ++k) { const c = v.rc[k]; const y = c[0] * x + c[1] * r[16 + k * 2] + c[2] * r[17 + k * 2]; r[17 + k * 2] = r[16 + k * 2]; r[16 + k * 2] = y; x = y; }
  let fr = 0;
  if (sp.fn > 0 && sp.an > 0.01) { const c = v.rcn; fr = c[0] * noise * sp.an + c[1] * r[22] + c[2] * r[23]; r[23] = r[22]; r[22] = fr; }
  return Math.tanh((x * 0.5 + fr * 1.5) * 1.2);
}

// ======================================================================= sequencer
// Each track steps at its own division; patterns loop at their own length.
M.transport = { playing: false, mode: 'PATTERN', rec: false, metro: false, quant: 100, posSteps: 0, bar: 0 };
let samplePos = 0, startAt = 0, pendingOffs = [];
const trk = Array.from({ length: 8 }, () => ({ k: 0, pass: 0, queued: -1 }));
M.trackState = trk;
M.stepSamples = () => SR * 60 / M.song.bpm / 4;
function trackStepLen(t) { return M.stepSamples() * DIV_STEPS[M.song.tracks[t].div]; }
function stepTimeOf(t, k) { // swing, groove and humanise, in samples from the start
  const tr = M.song.tracks[t], L = trackStepLen(t), s16 = M.stepSamples();
  let at = k * L;
  const pos16 = k * DIV_STEPS[tr.div];
  const sw = (M.song.swing - 50) / 50; // 50% = straight
  if (M.song.swingDiv === 16 && Math.round(pos16) % 2 === 1 && Math.abs(pos16 - Math.round(pos16)) < 1e-6) at += sw * s16 * 0.5;
  if (M.song.swingDiv === 8 && Math.round(pos16) % 4 === 2 && Math.abs(pos16 - Math.round(pos16)) < 1e-6) at += sw * s16;
  at += tr.groove / 100 * s16 * 0.5;
  return at;
}
function patternFor(t, k) {
  const tr = M.song.tracks[t];
  if (M.transport.mode === 'PATTERN') { const p = tr.patterns[tr.cur]; return p ? { p, local: k % p.len } : null; }
  const pos16 = k * DIV_STEPS[tr.div] + M.song.loop[0] * 16, bar = Math.floor(pos16 / 16 + 1e-9);
  for (const c of M.song.clips) if (c.t === t && bar >= c.bar && bar < c.bar + c.len) { const p = tr.patterns[c.p]; if (!p) return null; const into = Math.round((pos16 - c.bar * 16) / DIV_STEPS[tr.div]); return { p, local: into % p.len }; }
  return null;
}
M.play = () => {
  const T = M.transport; if (T.playing) return;
  T.playing = true; startAt = samplePos + 64; T.posSteps = 0;
  trk.forEach((s, t) => { s.k = 0; s.pass = 0; s.next = startAt + stepTimeOf(t, 0); });
  M.metroNext = 0;
};
M.stop = () => { const T = M.transport; T.playing = false; M.allOffSoft(); pendingOffs = []; M.song.tracks.forEach(t => { t.laneNow = null; }); };
M.queuePattern = (t, p) => { const tr = M.song.tracks[t]; if (!M.transport.playing) { tr.cur = p; return; } trk[t].queued = p; };
M.launchScene = i => { const sc = M.song.scenes[i]; if (!sc) return; sc.pats.forEach((p, t) => { M.queuePattern(t, p); M.song.tracks[t].mute = sc.on[t] ? 0 : 1; }); M.song.curScene = i; };
M.captureScene = () => { const s = M.song; s.scenes.push({ name: 'SCENE ' + (s.scenes.length + 1), pats: s.tracks.map(t => t.cur), on: s.tracks.map(t => t.mute ? 0 : 1) }); };
const recHeld = new Map();
M.liveNoteOn = (t, n, vel = 100) => {
  const vi = M.noteOn(t, n, vel);
  const T = M.transport, tr = M.song.tracks[t];
  if (T.playing && T.rec && T.mode === 'PATTERN') {
    const p = tr.patterns[tr.cur]; if (!p) return vi;
    const raw = (samplePos - startAt) / trackStepLen(t), q = T.quant / 100;
    const near = Math.round(raw), at = raw + (near - raw) * q;
    const s = ((Math.round(at) % p.len) + p.len) % p.len, off = Math.round((at - Math.round(at)) * 100);
    const nn = tr.mode === 3 ? ((n % 8) + 8) % 8 : n;
    const rec = { s, n: nn, l: 1, v: vel, p: 100, c: 0, r: 1, o: clamp(off, -50, 50) };
    p.notes = p.notes.filter(x => !(x.s === s && x.n === nn)); p.notes.push(rec); recHeld.set(t + ':' + n, { rec, at: raw, len: p.len });
    M.onRecord && M.onRecord();
  }
  return vi;
};
M.liveNoteOff = (t, n) => {
  M.noteOff(t, n);
  const h = recHeld.get(t + ':' + n);
  if (h) { const now = (samplePos - startAt) / trackStepLen(t); h.rec.l = clamp(Math.round(now - h.at), 1, h.len); recHeld.delete(t + ':' + n); }
};
M.recordLane = (t, value) => { // a control moved while recording writes the track's lane
  const T = M.transport, tr = M.song.tracks[t]; if (!T.playing || !T.rec || T.mode !== 'PATTERN') return;
  const p = tr.patterns[tr.cur]; if (!p || !p.lane.dst) return;
  const s = Math.floor((samplePos - startAt) / trackStepLen(t)) % p.len; p.lane.vals[s] = clamp(Math.round(value), 0, 127);
};
function sequence(n) {
  const T = M.transport, evts = [];
  for (let i = pendingOffs.length - 1; i >= 0; --i) { const e = pendingOffs[i]; if (e.at < samplePos + n) { evts.push([Math.max(0, Math.floor(e.at - samplePos)), e.fn]); pendingOffs.splice(i, 1); } }
  if (!T.playing) return evts;
  const s16 = M.stepSamples();
  // song loop
  if (T.mode === 'SONG') { const len = (M.song.loop[1] - M.song.loop[0]) * 16 * s16; if (samplePos + n - startAt >= len) { const off = Math.floor(startAt + len - samplePos); evts.push([Math.max(0, off), () => { startAt += len; trk.forEach((s, t) => { s.k = 0; s.next = startAt + stepTimeOf(t, 0); }); }]); } }
  // bar boundaries: queued patterns, metronome, armed recording
  for (;;) {
    const b = M.metroNext, at = startAt + b * 4 * s16; if (at >= samplePos + n) break;
    const off = Math.max(0, Math.floor(at - samplePos));
    evts.push([off, () => {
      if (b % 4 === 0) { trk.forEach((s, t) => { if (s.queued >= 0) { M.song.tracks[t].cur = s.queued; s.queued = -1; s.k = 0; s.next = startAt + b * 4 * s16 + stepTimeOf(t, 0); } }); if (M.rec && M.rec.armed) { M.rec.armed = false; M.rec.on = true; } }
      if (T.metro) M.click = b % 4 === 0 ? 2 : 1;
    }]);
    M.metroNext++;
  }
  for (let t = 0; t < 8; ++t) {
    const st = trk[t], tr = M.song.tracks[t], L = trackStepLen(t);
    for (;;) {
      const at = st.next; if (at >= samplePos + n + L) break;
      const r = patternFor(t, st.k);
      if (r) {
        if (r.local === 0 && st.k > 0) st.pass++;
        const laneV = r.p.lane.dst ? r.p.lane.vals[r.local] : -1;
        evts.push([Math.max(0, Math.floor(at - samplePos)), () => { tr.laneDst = r.p.lane.dst; tr.laneNow = laneV >= 0 ? laneV : (tr.laneDst ? tr.laneNow : null); tr.playStep = r.local; }]);
        for (const nt of r.p.notes) {
          if (nt.s !== r.local) continue;
          if (nt.p < 100 && Math.random() * 100 >= nt.p) continue;
          if (nt.c >= 1 && nt.c <= 3 && st.pass % (nt.c + 1) !== 0) continue;
          if (nt.c === 4 && !M.fill) continue;
          if (nt.c === 5 && M.fill) continue;
          const hum = tr.human / 100;
          const nAt = at + nt.o / 100 * L + (hum ? (Math.random() * 2 - 1) * hum * L * 0.15 : 0);
          const vel = clamp(Math.round(nt.v + (hum ? (Math.random() * 2 - 1) * hum * 22 : 0)), 1, 127);
          const reps = nt.r || 1;
          for (let q = 0; q < reps; ++q) {
            const qa = nAt + q * L / reps, qv = clamp(Math.round(vel * (1 - q * 0.12)), 1, 127);
            if (qa >= samplePos + n) { pendingOffs.push({ at: qa, fn: () => M.noteOn(t, nt.n, qv) }); continue; }
            evts.push([Math.max(0, Math.floor(qa - samplePos)), () => M.noteOn(t, nt.n, qv)]);
          }
          if (tr.mode !== 3) pendingOffs.push({ at: nAt + nt.l * L - 2, fn: () => M.noteOff(t, nt.n) });
        }
      }
      st.k++; st.next = startAt + stepTimeOf(t, st.k);
      if (at >= samplePos + n) break;
    }
  }
  return evts.sort((a, b) => a[0] - b[0]);
}

// ======================================================================= audio graph
let ac = null, sp = null, fxIn = [], fxOut = [], fxNodes = [[], [], []], retG = [], masterG, capNode;
M.started = () => !!ac;
M.sampleRate = () => SR;
const TAPE_SECS = 30;
M.tape = { buf: null, pos: 0, len: 0 };
const trackBufs = Array.from({ length: 8 }, () => null);
function render(e) {
  const n = e.outputBuffer.length, outs = [];
  for (let c = 0; c < 8; ++c) { const d = e.outputBuffer.getChannelData(c); d.fill(0); outs.push(d); }
  const song = M.song; M.anySolo = song.tracks.some(t => t.solo);
  M.glfo = Math.sin(2 * Math.PI * (glfoPh = (glfoPh + n / SR * song.bpm / 60 / 4) % 1));
  const recT = M.rec && (M.rec.on || M.rec.armed) && M.rec.track >= 0 ? M.rec.track : -1;
  if (recT >= 0) { if (!trackBufs[recT] || trackBufs[recT].length !== n) trackBufs[recT] = new Float32Array(n); trackBufs[recT].fill(0); }
  const evts = sequence(n);
  let pos = 0;
  const peaks = new Float32Array(8);
  const runTo = end => {
    if (end <= pos) return;
    for (let t = 0; t < 8; ++t) for (let vi = 0; vi < NV; ++vi) { const v = tracksV[t][vi]; if (!v.on) continue; const pk = renderVoice(v, t, outs, pos, end, song.bpm, t === recT ? trackBufs[t] : null); if (pk > peaks[t]) peaks[t] = pk; }
    pos = end;
  };
  for (const [off, fn] of evts) { runTo(Math.min(off, n)); fn(); }
  runTo(n);
  if (M.click) { const amp = M.click === 2 ? 0.25 : 0.15; for (let i = 0; i < Math.min(n, 400); ++i) { const s = Math.sin(i * (M.click === 2 ? 0.25 : 0.18)) * amp * (1 - i / 400); outs[0][i] += s; outs[1][i] += s; } M.click = 0; }
  if (recT >= 0 && M.rec.on) pushRec(trackBufs[recT]);
  samplePos += n;
  const T = M.transport;
  if (T.playing) { T.posSteps = (samplePos - startAt) / M.stepSamples(); T.bar = Math.floor(T.posSteps / 16); }
  let mp = 0; for (let i = 0; i < n; ++i) mp = Math.max(mp, Math.abs(outs[0][i]), Math.abs(outs[1][i]));
  M.meters[8] = Math.max(M.meters[8] * 0.85, mp);
  for (let t = 0; t < 8; ++t) {
    M.meters[t] = Math.max(M.meters[t] * 0.85, peaks[t]);
    let used = 0; for (let vi = 0; vi < NV; ++vi) { const v = tracksV[t][vi]; if (v.on) used += opCost(v.patch); M.activity[t][vi] = v.on ? Math.max(0.15, ...v.ops.map(o => o.env)) : M.activity[t][vi] * 0.8; }
    M.pool[t] = used;
  }
}
function pushRec(mono) { const r = M.rec; r.chunks.push(Float32Array.from(mono)); r.len += mono.length; if (r.len >= r.max) M.finishResample(); }
function impulse(secs, damp, width, gated, density = 1) {
  const len = Math.max(1, Math.floor(SR * secs)), b = ac.createBuffer(2, len, SR);
  for (let c = 0; c < 2; ++c) {
    const d = b.getChannelData(c); let lp = 0;
    for (let i = 0; i < len; ++i) { const t = i / len, nz = Math.random() < density ? Math.random() * 2 - 1 : 0; lp += (nz - lp) * (1 - damp * 0.92 * (gated ? 0.5 : t)); d[i] = lp * (gated ? (t < 0.9 ? 1 : (1 - t) / 0.1) : (1 - t) ** 2.4) * (c ? width : 1); }
  }
  return b;
}
function buildFx(k) {
  if (!ac) return;
  const slot = M.song.fx[k], P = slot.p.map(x => x / 100), N = x => { fxNodes[k].push(x); return x; };
  fxIn[k].disconnect(); fxNodes[k].forEach(x => { try { x.disconnect(); if (x.stop) x.stop(); } catch (e) {} }); fxNodes[k] = [];
  const out = fxOut[k], inn = fxIn[k];
  const osc = (hz, amt, target, phase = 0) => { const o = N(ac.createOscillator()), g = N(ac.createGain()); o.frequency.value = hz; g.gain.value = amt; o.connect(g); g.connect(target); o.start(ac.currentTime + phase); return o; };
  const lp = hz => { const f = N(ac.createBiquadFilter()); f.frequency.value = hz; return f; };
  const beat = 60 / M.song.bpm;
  switch (slot.type) {
    case 'HALL': case 'PLATE': case 'ROOM': case 'GATED': {
      const pre = N(ac.createDelay(1)); pre.delayTime.value = slot.type === 'HALL' ? P[1] * 0.2 : slot.type === 'PLATE' ? P[2] * 0.1 : 0.004;
      const cv = N(ac.createConvolver());
      const secs = { HALL: 1 + P[0] * 5, PLATE: 0.6 + P[0] * 3.4, ROOM: 0.2 + P[0] * 1.2, GATED: 0.12 + P[0] * 0.5 }[slot.type];
      cv.buffer = impulse(secs, slot.type === 'PLATE' ? P[1] : P[2], 0.5 + P[3] * 0.5, slot.type === 'GATED', slot.type === 'GATED' ? 0.3 + P[1] * 0.7 : 1);
      inn.connect(pre); pre.connect(cv); cv.connect(out); break;
    }
    case 'ECHO': case 'PING-PONG': {
      const time = slot.sync ? beat * ECHO_BEATS[slot.div || 0] : 0.06 + P[0] * 0.9, fb = P[1] * 0.85, tone = 1500 + P[2] * 14000;
      if (slot.type === 'ECHO') {
        const d = N(ac.createDelay(3)), g = N(ac.createGain()), f = lp(tone); d.delayTime.value = time; g.gain.value = fb;
        osc(0.4, P[3] * 0.004, d.delayTime); inn.connect(d); d.connect(f); f.connect(g); g.connect(d); f.connect(out);
      } else {
        const l = N(ac.createDelay(3)), r = N(ac.createDelay(3)), gl = N(ac.createGain()), gr = N(ac.createGain()), f = lp(tone), m = N(ac.createChannelMerger(2)), sum = N(ac.createGain());
        l.delayTime.value = time; r.delayTime.value = time; gl.gain.value = gr.gain.value = fb;
        sum.channelCount = 1; sum.channelCountMode = 'explicit';
        inn.connect(sum); sum.connect(f); f.connect(l); l.connect(gl); gl.connect(r); r.connect(gr); gr.connect(l);
        const pl = N(ac.createStereoPanner()), pr = N(ac.createStereoPanner()); pl.pan.value = -P[3]; pr.pan.value = P[3];
        l.connect(pl); r.connect(pr); pl.connect(out); pr.connect(out);
      }
      break;
    }
    case 'ENSEMBLE': [0, 1, 2].forEach(i => { const d = N(ac.createDelay(0.1)); d.delayTime.value = 0.01 + i * 0.005; osc(0.2 + P[0] * 5 + i * 0.13, 0.001 + P[1] * 0.006, d.delayTime, i * 0.3); const pn = N(ac.createStereoPanner()); pn.pan.value = [-1, 0, 1][i] * P[2]; const f = lp(2000 + P[3] * 16000); inn.connect(d); d.connect(f); f.connect(pn); pn.connect(out); }); break;
    case 'FLANGER': { const d = N(ac.createDelay(0.05)), g = N(ac.createGain()); d.delayTime.value = 0.001 + P[3] * 0.006; osc(0.05 + P[0] * 3, 0.0005 + P[1] * 0.003, d.delayTime); g.gain.value = P[2] * 0.9; inn.connect(d); d.connect(g); g.connect(d); d.connect(out); inn.connect(out); break; }
    case 'PHASER': { let nd = inn; for (let i = 0; i < 2 + Math.round(P[3] * 4) * 2; ++i) { const ap = N(ac.createBiquadFilter()); ap.type = 'allpass'; ap.frequency.value = 700; osc(0.05 + P[0] * 4, 100 + P[1] * 1500, ap.frequency); nd.connect(ap); nd = ap; } nd.connect(out); inn.connect(out); break; }
    case 'CRUSHER': case 'DRIVE': {
      const ws = N(ac.createWaveShaper()), c = new Float32Array(4096);
      const steps = slot.type === 'CRUSHER' ? 2 ** (2 + Math.round((1 - P[0]) * 10)) : 0, drive = 1 + (slot.type === 'CRUSHER' ? P[2] : P[0]) * 10;
      for (let i = 0; i < 4096; ++i) { const x = Math.tanh((i / 2048 - 1) * drive) * (slot.type === 'DRIVE' ? 1 - P[2] * 0.3 : 1); c[i] = steps ? Math.round(x * steps) / steps : x; }
      ws.curve = c; const f = lp(slot.type === 'CRUSHER' ? 1200 + (1 - P[1]) * 16000 : 1500 + P[1] * 15000); const g = N(ac.createGain()); g.gain.value = slot.type === 'DRIVE' ? P[3] * 1.4 : 1;
      inn.connect(ws); ws.connect(f); f.connect(g); g.connect(out); break;
    }
  }
}
const fxTimers = [0, 0, 0];
M.updateFx = k => { clearTimeout(fxTimers[k]); fxTimers[k] = setTimeout(() => buildFx(k), 120); };
M.applyLevels = () => { if (!ac) return; masterG.gain.value = M.song.master / 100 * 1.3; M.song.fx.forEach((f, k) => { retG[k].gain.value = f.type === 'OFF' ? 0 : f.ret / 100 * 1.4; }); };
M.start = () => {
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return true; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)(); SR = ac.sampleRate;
    M.tape.buf = new Float32Array(SR * TAPE_SECS);
    sp = ac.createScriptProcessor(2048, 1, 8); sp.channelCountMode = 'explicit'; sp.channelInterpretation = 'discrete'; sp.onaudioprocess = render;
    const split = ac.createChannelSplitter(8); sp.connect(split);
    masterG = ac.createGain();
    capNode = ac.createScriptProcessor(2048, 2, 2);
    capNode.onaudioprocess = e => {
      const a = e.inputBuffer.getChannelData(0), b = e.inputBuffer.getChannelData(1);
      e.outputBuffer.getChannelData(0).set(a); e.outputBuffer.getChannelData(1).set(b);
      const tp = M.tape; for (let i = 0; i < a.length; ++i) { tp.buf[tp.pos] = (a[i] + b[i]) * 0.5; tp.pos = (tp.pos + 1) % tp.buf.length; } tp.len = Math.min(tp.buf.length, tp.len + a.length);
      if (M.rec && M.rec.on && M.rec.track < 0) pushRec(Float32Array.from(a, (x, i) => (x + b[i]) * 0.5));
    };
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 16; lim.attack.value = 0.002; lim.release.value = 0.12;
    masterG.connect(lim); lim.connect(capNode); capNode.connect(ac.destination);
    const dry = ac.createChannelMerger(2); split.connect(dry, 0, 0); split.connect(dry, 1, 1); dry.connect(masterG);
    for (let k = 0; k < 3; ++k) {
      const m = ac.createChannelMerger(2); split.connect(m, 2 + k * 2, 0); split.connect(m, 3 + k * 2, 1);
      fxIn[k] = ac.createGain(); m.connect(fxIn[k]);
      fxOut[k] = ac.createGain(); retG[k] = ac.createGain(); fxOut[k].connect(retG[k]); retG[k].connect(masterG); buildFx(k);
    }
    const src = ac.createConstantSource ? ac.createConstantSource() : null; if (src) { src.offset.value = 0; src.connect(sp); src.start(); }
    M.applyLevels(); ac.resume().catch(() => {});
    return true;
  } catch (err) { console.warn(err); return false; }
};

// ======================================================================= capture
M.rec = null;
M.startResample = (track = -1, bars = 2) => { // the master (-1) or one track, from the next bar
  if (!ac) M.start();
  M.rec = { on: false, armed: true, track, chunks: [], len: 0, max: Math.floor(M.stepSamples() * 16 * bars) };
  if (!M.transport.playing) { M.play(); }
};
M.finishResample = () => {
  const r = M.rec; if (!r || !r.on) return; r.on = false; r.armed = false;
  const all = new Float32Array(Math.min(r.len, r.max)); let o = 0; for (const c of r.chunks) { const k = Math.min(c.length, all.length - o); if (k <= 0) break; all.set(c.subarray(0, k), o); o += k; }
  M.lastBounce = addSample(all, r.track >= 0 ? M.song.tracks[r.track].name : 'MIX');
  M.rec = null;
};
function addSample(all, label) {
  const step = SR / 32000, out = new Float32Array(Math.floor(all.length / step)); let pk = 0;
  for (let i = 0; i < out.length; ++i) { out[i] = all[Math.floor(i * step)]; pk = Math.max(pk, Math.abs(out[i])); }
  for (let i = 0; i < out.length; ++i) out[i] = Math.round(out[i] / (pk || 1) * 0.95 * 2047) / 2047;
  const n = M.samples.filter(s => s.user).length + 1;
  M.samples.push({ name: (label + ' ' + n).slice(0, 14), group: 'U' + M.samples.length, vel: 1, rr: 1, cat: 'USER', data: out, rate: 32000, root: 60, loop: null, slices: null, user: true });
  return M.samples.length - 1;
}
M.grabTape = (secsBack, secsLen) => { // take part of the last 30 seconds as a sample
  const tp = M.tape; if (!tp.buf) return -1;
  const total = tp.buf.length, n = Math.min(Math.floor(secsLen * SR), tp.len), back = Math.min(Math.floor(secsBack * SR), tp.len);
  const out = new Float32Array(n);
  for (let i = 0; i < n; ++i) out[i] = tp.buf[((tp.pos - back + i) % total + total) % total];
  return addSample(out, 'TAPE');
};
M.tapeEnvelope = cols => { // peaks of the tape, oldest first, for drawing
  const tp = M.tape, out = new Float32Array(cols); if (!tp.buf) return out;
  const total = tp.buf.length, per = Math.floor(total / cols);
  for (let c = 0; c < cols; ++c) { let pk = 0; const s0 = tp.pos + c * per; for (let i = 0; i < per; i += 64) { const v = Math.abs(tp.buf[(s0 + i) % total]); if (v > pk) pk = v; } out[c] = pk; }
  return out;
};
M.slicesToKit = (t, si) => { // a chopped sample becomes a drum track, and a pattern that plays it in order
  const s = M.samples[si]; if (!s || !s.slices) return;
  const tr = M.song.tracks[t];
  tr.mode = 3;
  tr.kit = Array.from({ length: 8 }, (_, k) => M.patch({ name: s.name.slice(0, 6) + ' ' + (k + 1), ops: [M.op({ type: 'SAMPLE', sample: si, slice: k % s.slices.length, keytrack: 0, rrMode: 0, env: env(0, 4000, 100, 60) })], filter: 0 }));
  const per = Math.max(1, Math.round(16 / Math.min(8, s.slices.length)));
  const p = M.newPattern('CHOP', 16); for (let k = 0; k < Math.min(8, s.slices.length); ++k) p.notes.push({ s: k * per, n: k, l: 1, v: 100, p: 100, c: 0, r: 1, o: 0 });
  tr.patterns.push(p); tr.cur = tr.patterns.length - 1;
};
M.renderForTest = n => { const outs = Array.from({ length: 8 }, () => new Float32Array(n)); render({ outputBuffer: { length: n, getChannelData: c => outs[c] } }); return outs; };
M.setSampleRateForTest = r => { SR = r; };
})();
