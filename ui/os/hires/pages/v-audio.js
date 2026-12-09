// STELLATE 88 page: AUDIO (docs/STELLATE88.md section 44). An AUDIO track's clips on the song's bars (a click chooses
// one, a drag moves it by the beat), the chosen clip's take as a waveform (a drag selects frames), the destructive
// editor's tools on the selection (each makes a new take: UNDO is the song's), an effect of the track rendered in, the
// clip's own settings, the recorder (counted in, punched in and out on the bars) and the takes the machine holds.
// A track of another kind shows how to make it an AUDIO track. Defines the audio.* commands.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, E = window.S88Edits;
const clamp = Host.clamp;
V.add({ key: 'audio', name: 'AUDIO', icon: 'mAUDIO', parent: 'sample', tip: 'Clips of recorded audio on the bars: record, import, edit', draw }); // (no tab: SAMPLE's, SOUND's and ARRANGE's way in)
const RATE = 44100; // a take's frames a second (the engine's audioRate)
const rnd = (r, n) => Math.floor(r() * n);
// the editor's tools, in the engine's names (Audio.h AUDIO_EDIT_NAMES); sel: needs a selection
const TOOLS = [{ op: 'CUT', icon: 'del', sel: true, tip: 'Cut the selection out, onto the clipboard' }, { op: 'COPY', icon: 'dup', sel: true, tip: 'Copy the selection onto the clipboard' },
  { op: 'PASTE', icon: 'import', tip: 'Paste the clipboard at the selection (over it, if any)' }, { op: 'SILENCE', icon: 'mute', sel: true, tip: 'Silence the selection' },
  { op: 'REVERSE', icon: 'flip', tip: 'Reverse the selection (or the take)' }, { op: 'NORMALISE', icon: 'stairs', tip: 'Raise the selection (or the take) to full scale' },
  { op: 'FADE IN', icon: 'smooth', sel: true, tip: 'Fade the selection in' }, { op: 'FADE OUT', icon: 'slide', sel: true, tip: 'Fade the selection out' },
  { op: 'GAIN', icon: 'speaker', tip: 'Change the level of the selection (or the take) by GAIN' }, { op: 'CROP', icon: 'ruler', sel: true, tip: 'Keep the selection, nothing else' }];
V.AUDIO_TOOLS = TOOLS;
const FX_SRC = ['INSERT 1', 'INSERT 2', 'INSERT 3', 'EQ'];
V.AUDIO_FX = FX_SRC;
const st = () => { if (!U.audio) U.audio = { clip: 0, sel: null, fx: 0, gain: -6, in: 2, out: 0, count: 1 }; return U.audio; };
const isAudio = c => c.tr.mode === 4;
const clips = c => (c.tr.clips || []);
const clipOf = c => clips(c)[st().clip];
const takeOf = id => (M.takes || []).find(x => x.id === id);
const takeFrames = cl => { const t = cl && takeOf(cl.media); return t ? t.frames : 0; };
const selOk = () => { const s = st().sel; return !!(s && s[1] > s[0]); };
// a clip's length on the song in sixteenths (locked: its bars at its bpm; free: its seconds at the song's tempo)
V.clipSteps = (cl, bpm) => {
  const fr = Math.max(0, (cl.len > 0 ? cl.len : Math.max(0, takeFrames(cl) - (cl.from || 0)))) * Math.max(1, cl.loops || 1), secs = fr / RATE;
  return secs / (60 / (cl.lock === 0 ? bpm : (cl.bpm || 120)) / 4);
};
const fmtStep = v => { const b = Math.floor(v / 16), q = Math.floor((v % 16) / 4); return (b + 1) + '.' + (q + 1) + (v % 4 ? '.' + (v % 4 + 1) : ''); };
const fmtSecs = f => (f / RATE).toFixed(f < RATE * 10 ? 2 : 1) + ' S';
V.fmtTakeLen = fmtSecs;
// where a new clip goes: after the track's last clip, on the next bar
const nextAt = c => { let e = 0; for (const cl of clips(c)) e = Math.max(e, (cl.at || 0) + V.clipSteps(cl, c.s.bpm || 120)); return Math.ceil(e / 16) * 16; };
const place = (c, id, at) => {
  const t = takeOf(id), T = ['tracks', c.t, 'clips'];
  if (!t || clips(c).length >= 256) return [];
  const cl = { media: id, at: at != null ? at : nextAt(c), from: 0, len: 0, loops: 1, fadeIn: 0, fadeOut: 0, gain: 0, lock: 1, bpm: t.bpm || c.s.bpm || 120 };
  st().clip = clips(c).length; st().sel = null;
  Host.say(t.name + ' on bar ' + (Math.floor(cl.at / 16) + 1));
  return [O.set(T, clips(c).concat([cl]))];
};
// the takes the history points at (the song's, and every song an undo or a redo can bring back), the rest let go
V.audioGc = () => { if (!M.audioGc) return; const Doc = window.S88Doc, ids = new Set(L.mediaOf(M.song)), re = /"media":(\d+)/g;
  for (const e of (Doc.history || []).concat(Doc.future || [])) { const s = JSON.stringify(e); let m; while ((m = re.exec(s))) ids.add(+m[1]); }
  M.audioGc([...ids]); };
if (window.S88Doc) window.S88Doc.listeners.push(why => { if (why === 'load') setTimeout(V.audioGc, 0); });
// an edit of the chosen clip's take: a new take, the clip pointed at it (its trim kept inside the new length)
async function edit(c, op, opts) {
  const cl = clipOf(c), s = st().sel, k = st().clip; if (!cl) return [];
  const n = takeFrames(cl), from = s ? clamp(s[0], 0, n) : 0, to = s ? clamp(s[1], 0, n) : (op === 'PASTE' ? 0 : n);
  const id = await M.audioEdit(cl.media, op, from, to, Object.assign({ gain: st().gain, track: c.t, at: cl.at || 0 }, opts || {}));
  if (!(id > 0)) { Host.say(op === 'PASTE' ? 'Nothing to paste, or no room for it' : 'That edit was refused'); return []; }
  await M.refreshTakes();
  if (op === 'COPY') { Host.say('Copied ' + fmtSecs(to - from)); return []; }
  const n2 = takeFrames({ media: id }), T = ['tracks', c.t, 'clips', k], ops = [O.set(T.concat('media'), id)];
  if (op === 'CROP') { ops.push(O.set(T.concat('from'), 0), O.set(T.concat('len'), 0)); st().sel = null; }
  else if (cl.len > 0 || cl.from > 0) { const f2 = Math.min(cl.from || 0, Math.max(0, n2 - 1)); if (f2 !== cl.from) ops.push(O.set(T.concat('from'), f2)); if (cl.len > 0 && f2 + cl.len > n2) ops.push(O.set(T.concat('len'), Math.max(0, n2 - f2))); }
  if (op === 'CUT') st().sel = null;
  if (op === 'PASTE') { const got = n2 - n + (to - from); st().sel = [from, from + Math.max(0, got)]; }
  Host.say(op + (s ? ' ' + fmtSecs(to - from) : '') + ': a new take. UNDO brings the old one back');
  return ops;
}
async function importTake(c) {
  const f = await L.api('importFile', ['wav', 'aif', 'aiff', 'flac', 'mp3', 'ogg', 'm4a']);
  if (!f || !f.base64) return [];
  const name = String(f.name || 'TAKE').replace(/\.[^.]*$/, '').toUpperCase().slice(0, 16);
  const id = await M.audioImport(f.base64, name);
  if (!(id > 0)) { Host.say("Couldn't read " + (f.name || 'that file') + ', or there is no room for it'); return []; }
  await M.refreshTakes();
  return place(C.ctx(), id);
}
const hasTake = c => !!(clipOf(c) && takeOf(clipOf(c).media));
const CLIPF = { at: ['AT', 0, 1 << 20, 0, 4, 'Where the clip starts, by the beat'], loops: ['LOOPS', 1, 64, 1, 1, 'How many times the clip plays, end to end'],
  gain: ['GAIN', -60, 24, 0, 0.5, 'The clip\'s level, in dB'], fadeIn: ['FADE IN', 0, RATE * 30, 0, 441, 'A fade in from the clip\'s start'],
  fadeOut: ['FADE OUT', 0, RATE * 30, 0, 441, 'A fade out to the clip\'s end'], lock: ['LOCK', 0, 1, 1, 1, 'Locked, the clip keeps its bars at any tempo. Free, it plays at its own speed'] };
V.AUDIO_CLIPF = CLIPF;
// needs (the walk's way in, tests/ui/walk.js): an AUDIO track first, then a clip on it (a take recorded)
const audNeeds = c => { if (!isAudio(c)) return ['track.mode', { v: 3 }]; if (clipOf(c) && takeOf(clipOf(c).media)) return null;
  const k = clips(c).findIndex(cl => takeOf(cl.media)); if (k >= 0) return ['audio.clip', { k }]; // (a clip whose take is here)
  const tk = (M.takes || []).find(t => t.kind === 'AUDIO'); return tk ? ['audio.place', { id: tk.id }] : ['audio.import', {}]; };
C.need('audio.track', isAudio, 'an AUDIO track in front');
C.defs('audio', [
  { id: 'audio.import', needs: c => isAudio(c) ? null : ['track.mode', { v: 3 }], args: {}, label: 'IMPORT AUDIO', short: 'IMPORT', icon: 'import', requires: ['audio.track'], whyNot: 'Make this an AUDIO track first', tip: 'Import a WAV, AIFF or FLAC as a take, a clip on the next bar', gen: () => ({}), run: c => importTake(c) },
  { id: 'audio.place', needs: audNeeds, args: { id: 'int', at: 'num?' }, label: 'PUT THE TAKE ON THE TRACK', icon: 'plus', when: (c, a) => isAudio(c) && !!takeOf(a.id) && takeOf(a.id).kind === 'AUDIO' && clips(c).length < 256,
    tip: (c, a) => { const t = takeOf(a.id); return t ? 'Put ' + t.name + ' (' + fmtSecs(t.frames) + ') on the track, after its last clip' : ''; },
    gen: (c, r) => { const ts = (M.takes || []).filter(t => t.kind === 'AUDIO'); return ts.length ? { id: ts[rnd(r, ts.length)].id } : null; }, run: (c, a) => place(c, a.id, a.at) },
  { id: 'audio.clip', needs: audNeeds, args: { k: 'int' }, label: 'A CLIP', icon: 'mAUDIO', when: (c, a) => !!clips(c)[a.k], tip: (c, a) => { const cl = clips(c)[a.k], t = cl && takeOf(cl.media); return cl ? 'Choose the clip on ' + fmtStep(cl.at || 0) + (t ? ', ' + t.name : '') : ''; },
    gen: (c, r) => clips(c).length ? { k: rnd(r, clips(c).length) } : null, run: (c, a) => { if (st().clip !== a.k) st().sel = null; st().clip = a.k; } },
  { id: 'audio.move', needs: audNeeds, args: { k: 'int', at: 'num' }, label: 'MOVE THE CLIP', icon: 'hand', when: (c, a) => !!clips(c)[a.k] && a.at >= 0, tip: 'Drag a clip along the bars (by the beat)',
    gen: (c, r) => clips(c).length ? { k: rnd(r, clips(c).length), at: 4 * rnd(r, 64) } : null,
    run: (c, a) => { const at = Math.max(0, Math.round(a.at)); st().clip = a.k; return clips(c)[a.k].at === at ? [] : [O.set(['tracks', c.t, 'clips', a.k, 'at'], at)]; } },
  { id: 'audio.remove', needs: audNeeds, args: {}, label: 'REMOVE THE CLIP', short: 'REMOVE', icon: 'trash', when: c => !!clipOf(c), tip: 'Take the chosen clip off the track (its take stays, for UNDO)', gen: () => ({}),
    run: c => { const k = st().clip, l = clips(c).filter((_, i) => i !== k); st().clip = Math.max(0, k - 1); st().sel = null; return [O.set(['tracks', c.t, 'clips'], l)]; } },
  { id: 'audio.value', needs: audNeeds, args: { key: 'str' }, label: 'A CLIP SETTING', noIcon: 'a field', when: (c, a) => !!clipOf(c) && !!CLIPF[a.key], tip: (c, a) => (CLIPF[a.key] || [])[5] || '',
    value: { path: (c, a) => ['tracks', c.t, 'clips', st().clip, a.key], step: 1 },
    gen: (c, r) => { const keys = Object.keys(CLIPF), key = keys[rnd(r, keys.length)], f = CLIPF[key]; return clipOf(c) ? { key, value: key === 'gain' ? -6 + rnd(r, 12) : f[1] + rnd(r, Math.min(64, f[2] - f[1] + 1)) * f[4] } : null; } },
  { id: 'audio.select', needs: audNeeds, args: { from: 'int', to: 'int' }, label: 'SELECT', icon: 'ruler', when: c => hasTake(c), tip: 'Drag across the waveform to select', gen: (c, r) => { const n = takeFrames(clipOf(c)); if (!n) return null; const a = rnd(r, n); return { from: a, to: Math.min(n, a + 1 + rnd(r, RATE)) }; },
    run: (c, a) => { const n = takeFrames(clipOf(c)), x = clamp(Math.min(a.from, a.to), 0, n), y = clamp(Math.max(a.from, a.to), 0, n); st().sel = y > x ? [x, y] : null; } },
  { id: 'audio.selectAll', needs: audNeeds, args: {}, label: 'SELECT ALL', short: 'ALL', icon: 'check', when: c => hasTake(c), tip: 'Select the whole take', gen: () => ({}), run: c => { st().sel = [0, takeFrames(clipOf(c))]; } },
  { id: 'audio.selectNone', needs: audNeeds, args: {}, label: 'SELECT NOTHING', short: 'NONE', icon: 'del', when: () => !!st().sel, tip: 'Clear the selection', gen: () => ({}), run: () => { st().sel = null; } },
  { id: 'audio.edit', args: { op: 'str' }, label: (c, a) => a.op || 'EDIT', short: (c, a) => a.op, icon: (c, a) => (TOOLS.find(x => x.op === a.op) || { icon: 'pencil' }).icon,
    when: (c, a) => { const t = TOOLS.find(x => x.op === a.op); return !!t && hasTake(c) && (!t.sel || selOk()); }, whyNot: 'Select part of the waveform first',
    tip: (c, a) => (TOOLS.find(x => x.op === a.op) || {}).tip || '', needs: () => ['audio.selectAll', {}], gen: (c, r) => ({ op: TOOLS[rnd(r, TOOLS.length)].op }), run: (c, a) => edit(c, a.op) },
  { id: 'audio.gain', needs: audNeeds, args: { value: 'num' }, label: 'GAIN BY', noIcon: 'a field', tip: 'What GAIN changes the selection by, in dB', get: () => st().gain, gen: (c, r) => ({ value: -12 + rnd(r, 24) }), run: (c, a) => { st().gain = clamp(+a.value || 0, -48, 24); } },
  { id: 'audio.fx', needs: audNeeds, args: { value: 'int' }, label: 'THE EFFECT', noIcon: 'a choice', tip: 'What APPLY renders in: one of the track\'s inserts as it is set, or its EQ', get: () => st().fx | 0,
    gen: (c, r) => ({ value: rnd(r, FX_SRC.length) }), run: (c, a) => { st().fx = clamp(a.value | 0, 0, FX_SRC.length - 1); } },
  { id: 'audio.effect', needs: c => audNeeds(c) || ['audio.fx', { value: 3 }], args: {}, label: 'APPLY THE EFFECT', short: 'APPLY', icon: 'bake', when: c => hasTake(c) && (st().fx === 3 || !!((c.tr.inserts || [])[st().fx] && c.tr.inserts[st().fx].type !== 'OFF')),
    whyNot: 'Set that insert on the track first (MIX), then apply it', tip: () => 'Render ' + FX_SRC[st().fx | 0] + ' into the selection (or the take), as it sounds', gen: () => ({}),
    run: c => { const k = st().fx | 0, effect = k === 3 ? { eq: c.tr.eq || {} } : c.tr.inserts[k]; return edit(c, 'EFFECT', { effect }); } },
  { id: 'audio.trim', needs: c => audNeeds(c) || (selOk() ? null : ['audio.selectAll', {}]), args: {}, label: 'TRIM TO THE SELECTION', short: 'TRIM', icon: 'ruler', when: c => hasTake(c) && selOk(), whyNot: 'Select part of the waveform first', tip: 'The clip plays the selection only (the take is kept whole)', gen: () => ({}),
    run: c => { const [a, b] = st().sel, T = ['tracks', c.t, 'clips', st().clip]; return [O.set(T.concat('from'), a), O.set(T.concat('len'), b - a)]; } },
  { id: 'audio.untrim', needs: c => audNeeds(c) || ['audio.trim', {}], args: {}, label: 'PLAY THE WHOLE TAKE', short: 'WHOLE', icon: 'jump', when: c => !!clipOf(c) && (clipOf(c).from > 0 || clipOf(c).len > 0), tip: 'The clip plays its whole take again', gen: () => ({}),
    run: c => { const T = ['tracks', c.t, 'clips', st().clip]; return [O.set(T.concat('from'), 0), O.set(T.concat('len'), 0)]; } },
  { id: 'audio.recIn', needs: audNeeds, args: { value: 'int' }, label: 'PUNCH IN', noIcon: 'a field', tip: 'The bar the recording starts on', get: () => st().in, gen: (c, r) => ({ value: 1 + rnd(r, 16) }), run: (c, a) => { st().in = clamp(a.value | 0, 1, 999); if (st().out && st().out <= st().in) st().out = st().in + 1; } },
  { id: 'audio.recOut', needs: audNeeds, args: { value: 'int' }, label: 'PUNCH OUT', noIcon: 'a field', tip: 'The bar it stops on (OFF: when you press STOP)', get: () => st().out, gen: (c, r) => ({ value: rnd(r, 16) }), run: (c, a) => { st().out = a.value > 0 ? clamp(a.value | 0, st().in + 1, 999) : 0; } },
  { id: 'audio.recCount', needs: audNeeds, args: { value: 'int' }, label: 'COUNT IN', noIcon: 'a field', tip: 'Bars of click before the punch in', get: () => st().count, gen: (c, r) => ({ value: rnd(r, 5) }), run: (c, a) => { st().count = clamp(a.value | 0, 0, 4); } },
  { id: 'audio.record', needs: c => isAudio(c) ? null : ['track.mode', { v: 3 }], args: {}, label: 'RECORD', short: 'RECORD', icon: 'rec', when: c => isAudio(c) && !(M.audioRec && M.audioRec.state > 0), whyNot: 'Make this an AUDIO track first',
    tip: () => 'Count in ' + st().count + ' bar' + (st().count === 1 ? '' : 's') + ', then record from bar ' + st().in + (st().out ? ' to bar ' + st().out : ' until STOP'), gen: () => ({}),
    run: c => Promise.resolve(M.audioInput ? M.audioInput(true) : true).then(ok => {
      if (!ok) { Host.say('No audio input here'); return null; }
      return Promise.resolve(M.audioRecord(c.t, st().in - 1, st().out ? st().out - 1 : -1, st().count)).then(r => { Host.say(r ? (st().count ? 'Counting in' : 'Recording') : 'No room to record'); return null; });
    }) },
  { id: 'audio.recStop', needs: () => ['audio.record', {}], args: {}, label: 'STOP RECORDING', short: 'STOP', icon: 'stop', when: () => !!(M.audioRec && M.audioRec.state > 0), tip: 'Stop: the take goes on the track from the punch in', gen: () => ({}), run: () => { M.audioRecStop(); M.stop(); } },
]);

// ---------------------------------------------------------------- the waveforms, from the engine, kept by take and width
const peaks = new Map();
function peaksOf(id, from, to, cols) {
  const k = id + ':' + from + ':' + to + ':' + cols, p = peaks.get(k);
  if (p) return p.data;
  peaks.set(k, { data: null });
  if (peaks.size > 64) peaks.delete(peaks.keys().next().value);
  Promise.resolve(M.audioPeaks(id, from, to, cols)).then(d => { if (Array.isArray(d)) peaks.set(k, { data: d }); });
  return null;
}
V.audioPeaksOf = peaksOf;
function wave(x, y, w, h, id, from, to, col) {
  const cols = Math.max(1, Math.floor(w)), d = peaksOf(id, from, to, cols); G.fill(x, y + h / 2, w, 1, 'wellLine2');
  if (!d) return;
  for (let i = 0; i < cols && i * 2 + 1 < d.length; ++i) { const lo = d[i * 2], hi = d[i * 2 + 1]; G.fill(x + i, Math.round(y + h / 2 - hi * (h / 2 - 2)), 1, Math.max(1, Math.round((hi - lo) * (h / 2 - 2))), col); }
}
V.audioWave = wave;

function draw(r) {
  const s = M.song, c = C.ctx(), tr = c.tr, a = st();
  const b = V.header(r, 'AUDIO', 'mAUDIO', G.tc(U.track, 'd'));
  const hx = r.x + 140, hy = r.y + 4;
  K.button('au.import', r.x + r.w - 196, hy, 92, 18, { cmd: 'audio.import' });
  K.button('au.mode', r.x + r.w - 98, hy, 92, 18, { cmd: 'track.mode', args: { v: 3 }, col: 'amber', ink: 'ink' });
  K.elide('au.trk', hx, hy + 9, r.w - 140 - 210, tr.name + ' · ' + D.MODE_NAME(tr.mode), 'white');
  if (tr.mode !== 4) { K.label('au.not', b.x + 10, b.y + 20, b.w - 20, 'This is a ' + D.MODE_NAME(tr.mode) + ' track. AUDIO (top right) makes it an AUDIO track: it then plays clips of recorded audio on the bars.', 'g4'); return; }
  const cls = tr.clips || []; if (a.clip >= cls.length) a.clip = Math.max(0, cls.length - 1);
  const cl = cls[a.clip], take = cl && takeOf(cl.media), x0 = b.x + 6, w0 = b.w - 12;
  // ---- the bars and the clips
  const bars = Math.max(E.songBars(s), 8, Math.ceil(Math.max(0, ...cls.map(q => (q.at || 0) + V.clipSteps(q, s.bpm || 120))) / 16) + 1), ty = b.y, th = 58, bw = w0 / bars, sx = st => x0 + st / 16 * bw;
  G.well(x0, ty, w0, th, 'well');
  for (let k = 0; k <= bars; ++k) { G.fill(x0 + k * bw, ty, 1, k % 4 ? 4 : 8, 'wellLine2'); if (k % 4 === 0 && k < bars && bw * 4 > 24) K.label('au.bar' + k, x0 + k * bw + 3, ty + 8, 30, String(k + 1), 'wellDim', 'small'); }
  K.region(x0, ty, w0, th, { id: 'au.lane', under: true, cmd: 'audio.selectNone', tip: 'The track\'s clips on the song\'s bars', click: () => { if (a.sel) C.exec('audio.selectNone'); } });
  cls.forEach((q, k) => {
    const qx = sx(q.at || 0), qw = Math.max(4, V.clipSteps(q, s.bpm || 120) / 16 * bw), on = k === a.clip, t = takeOf(q.media), cy = ty + 14, ch = th - 18;
    G.fill(qx, cy, Math.min(qw, x0 + w0 - qx), ch, on ? G.TRACK[U.track % 8] : 'g8'); G.frame(qx, cy, Math.min(qw, x0 + w0 - qx), ch, on ? 'white' : 'g4');
    if (t && t.loaded !== false) wave(qx + 1, cy + 10, Math.min(qw, x0 + w0 - qx) - 2, ch - 12, q.media, q.from || 0, q.len > 0 ? (q.from || 0) + q.len : t.frames, on ? 'ink' : 'g4');
    K.elide('au.cn' + k, qx + 3, cy + 6, Math.min(qw, x0 + w0 - qx) - 6, t ? t.name + (t.loaded === false ? ' · NOT LOADED' : '') : 'NO TAKE', on ? 'ink' : 'g3', 'small');
    let dx = 0;
    K.region(qx, cy, Math.max(4, Math.min(qw, x0 + w0 - qx)), ch, { id: 'au.c' + k, cursor: 'grab', cmds: ['audio.clip', 'audio.move'], float: true, tip: C.tipOf('audio.clip', { k }),
      down: mx => { dx = mx - qx; C.exec('audio.clip', { k }); }, move: mx => { q.dragAt = Math.max(0, Math.round((mx - dx - x0) / bw * 4) * 4); },
      up: () => { if (q.dragAt != null) { const at = q.dragAt; delete q.dragAt; if (at !== q.at) C.exec('audio.move', { k, at }); } } });
    if (q.dragAt != null) { G.alpha(0.5); G.fill(sx(q.dragAt), cy, Math.min(qw, 200), ch, 'amber'); G.alpha(1); }
  });
  const T = M.transport || {}; if (V.playing() && T.mode === 'SONG') G.fill(sx(T.posSteps || 0), ty, 1, th, 'white');
  // ---- the chosen clip's take
  const wy = ty + th + 8, wh = 150, n = take ? take.frames : 0;
  G.well(x0, wy, w0, wh, 'well');
  if (cl && take) {
    wave(x0, wy + 16, w0, wh - 20, cl.media, 0, n, 't3');
    const fx = f => x0 + f / Math.max(1, n) * w0, f0 = cl.from || 0, f1 = cl.len > 0 ? f0 + cl.len : n;
    G.alpha(0.25); if (f0 > 0) G.fill(x0, wy, fx(f0) - x0, wh, 'black'); if (f1 < n) G.fill(fx(f1), wy, x0 + w0 - fx(f1), wh, 'black'); G.alpha(1);
    if (a.sel) { G.alpha(0.35); G.fill(fx(a.sel[0]), wy, Math.max(1, fx(a.sel[1]) - fx(a.sel[0])), wh, 'amber'); G.alpha(1); }
    K.elide('au.tn', x0 + 6, wy + 8, w0 - 12, take.name + ' · ' + fmtSecs(n) + ' · ' + M.bytesText(take.bytes) + (take.bpm ? ' · ' + Math.round(take.bpm) + ' BPM' : '') + (a.sel ? ' · SELECTED ' + fmtSecs(a.sel[1] - a.sel[0]) : ''), 'wellText', 'small');
    K.region(x0, wy, w0, wh, { id: 'au.wave', cursor: 'beam', cmd: 'audio.select', tip: 'Drag across to select. The tools work on the selection',
      down: mx => { a.drag = [mx, mx]; }, move: mx => { if (a.drag) a.drag[1] = clamp(mx, x0, x0 + w0); },
      up: () => { if (!a.drag) return; const p = a.drag.map(v => Math.round((v - x0) / w0 * n)); a.drag = null; if (Math.abs(p[1] - p[0]) < 2) C.exec('audio.selectNone'); else C.exec('audio.select', { from: Math.min(...p), to: Math.max(...p) }); } });
    if (a.drag) { G.alpha(0.35); G.fill(Math.min(...a.drag), wy, Math.abs(a.drag[1] - a.drag[0]), wh, 'amber'); G.alpha(1); }
  } else K.label('au.nt', x0 + 10, wy + wh / 2, w0 - 20, cl ? 'Its take is not on this machine' : 'No clips yet: RECORD, or IMPORT a file, or put a take on the track', 'wellDim');
  // ---- the tools
  const ry = wy + wh + 6, cs = K.cols(x0, w0, Array(TOOLS.length + 2).fill('1fr'), 3);
  TOOLS.forEach((t, i) => K.button('au.t' + i, cs[i][0], ry, cs[i][1], 22, { cmd: 'audio.edit', args: { op: t.op }, font: 'small', icon: null }));
  K.button('au.all', cs[TOOLS.length][0], ry, cs[TOOLS.length][1], 22, { cmd: 'audio.selectAll', font: 'small' });
  K.button('au.none', cs[TOOLS.length + 1][0], ry, cs[TOOLS.length + 1][1], 22, { cmd: 'audio.selectNone', font: 'small' });
  const ey = ry + 28, ec = K.cols(x0, w0, ['1.3fr', '1.6fr', '1fr', 8, '1fr', '1fr', '1fr', 8, '1fr'], 4);
  K.field('au.gain', ec[0][0], ey, ec[0][1], 20, Object.assign(C.bind('audio.gain'), { label: 'GAIN', min: -48, max: 24, step: 0.5, fmt: v => (v > 0 ? '+' : '') + v + ' DB', set: v => C.exec('audio.gain', { value: v }) }));
  K.pick('au.fx', ec[1][0], ey, ec[1][1], 20, Object.assign(C.bind('audio.fx'), { label: 'EFFECT', opts: FX_SRC.map((n2, k) => k < 3 && (tr.inserts || [])[k] ? (k + 1) + ' ' + tr.inserts[k].type : n2), set: v => C.exec('audio.fx', { value: v }) }));
  K.button('au.apply', ec[2][0], ey, ec[2][1], 20, { cmd: 'audio.effect' });
  K.button('au.trim', ec[4][0], ey, ec[4][1], 20, { cmd: 'audio.trim' });
  K.button('au.whole', ec[5][0], ey, ec[5][1], 20, { cmd: 'audio.untrim' });
  K.button('au.rm', ec[6][0], ey, ec[6][1], 20, { cmd: 'audio.remove' });
  K.button('au.cube', ec[8][0], ey, ec[8][1], 20, { cmd: 'audio.cube' }); // (the selection as a cube: section 46)
  // ---- the clip's settings
  const fy = ey + 28, fc = K.cols(x0, w0, ['1fr', '1fr', '1fr', '1fr', '1fr', 80], 6);
  if (cl) {
    const FM = { at: fmtStep, loops: v => v + 'X', gain: v => (v > 0 ? '+' : '') + v + ' DB', fadeIn: v => Math.round(v / RATE * 1000) + ' MS', fadeOut: v => Math.round(v / RATE * 1000) + ' MS' };
    ['at', 'loops', 'gain', 'fadeIn', 'fadeOut'].forEach((key, i) => { const f = CLIPF[key]; K.field('au.f' + key, fc[i][0], fy, fc[i][1], 20, Object.assign(C.bind('audio.value', { key }), { label: f[0], min: f[1], max: f[2], def: f[3], step: f[4], fmt: FM[key] })); });
    K.toggle('au.lock', fc[5][0], fy, fc[5][1], 20, Object.assign(C.bind('audio.value', { key: 'lock' }), { label: cl.lock === 0 ? 'FREE' : 'LOCKED', set: v => C.exec('audio.value', { key: 'lock', value: v ? 1 : 0 }) }));
  }
  // ---- the recorder
  const ky = fy + 30, rec = M.audioRec || {}, kc = K.cols(x0, w0, ['1fr', '1fr', '1fr', '1fr', '1fr', '2fr'], 6);
  K.field('au.in', kc[0][0], ky, kc[0][1], 22, Object.assign(C.bind('audio.recIn'), { label: 'IN', min: 1, max: 999, set: v => C.exec('audio.recIn', { value: v }) }));
  K.field('au.out', kc[1][0], ky, kc[1][1], 22, Object.assign(C.bind('audio.recOut'), { label: 'OUT', min: 0, max: 999, fmt: v => v ? String(v) : 'STOP', set: v => C.exec('audio.recOut', { value: v }) }));
  K.field('au.cnt', kc[2][0], ky, kc[2][1], 22, Object.assign(C.bind('audio.recCount'), { label: 'COUNT', min: 0, max: 4, set: v => C.exec('audio.recCount', { value: v }) }));
  K.button('au.rec', kc[3][0], ky, kc[3][1], 22, { cmd: 'audio.record', acc: 'rec', on: rec.state > 0 && rec.track === c.t, col: 'rec' });
  K.button('au.stop', kc[4][0], ky, kc[4][1], 22, { cmd: 'audio.recStop' });
  K.meter(kc[5][0], ky + 4, kc[5][1], 6, rec.input || 0, {});
  K.elide('au.rs', kc[5][0], ky + 17, kc[5][1], ['INPUT', 'COUNTING IN', 'RECORDING ' + fmtSecs((rec.frames || 0) * RATE / Math.max(1, M.sampleRate()))][clamp(rec.state | 0, 0, 2)], rec.state === 2 ? 'rec' : 'g4', 'small');
  // ---- the takes the machine holds
  const ly = ky + 32, lh = b.y + b.h - ly - 4, takes = (M.takes || []).filter(t => t.kind === 'AUDIO');
  if (lh > 24) K.list('au.takes', x0, ly, w0, lh, { n: takes.length, rowH: 18, sel: takes.findIndex(t => cl && t.id === cl.media), cmd: 'audio.place',
    draw: (k, x, y, w, h, hv, sel) => { const t = takes[k]; K.elide('au.tk' + k, x + 6, y + h / 2, w - 12, t.name + ' · ' + fmtSecs(t.frames) + ' · ' + M.bytesText(t.bytes) + (t.used ? '' : ' · NOT IN THE SONG') + (t.loaded === false && t.used ? ' · NOT LOADED: NO ROOM' : ''), sel ? 'white' : 'ink', 'small'); },
    click: k => C.exec('audio.place', { id: takes[k].id }), tip: k => C.tipOf('audio.place', { id: takes[k].id }) });
}
})();
