// STELLATE 88 bridge: inside the plugin, window.S88 is backed by the native engine.
//
// ============================================================================ the protocol
// Load order: model.js, then bridge.js (in the plugin) or engine.js (in a browser). Both define
// window.S88 with the same names, so a screen written against engine.js runs in the plugin.
// bridge.js does nothing when window.__JUCE__ is missing.
//
// Differences a screen has to know about:
//   * Await S88.ready before drawing: it resolves once the song, settings and samples are in.
//   * The screen edits S88.song in place, as with engine.js, then calls S88.commit(). The whole
//     song goes to the engine at most 20 times a second (the last edit always arrives).
//     updateFx(k) and applyLevels() are commits too.
//   * The engine sometimes changes the song itself: notes recorded while playing, slicesToKit,
//     host automation of the 68 parameters. Recorded notes and slicesToKit replace S88.song with
//     a fresh copy (S88.onSongChanged(song) is called, then S88.onRecord() as with engine.js);
//     automated parameters are written into the current S88.song in place.
//   * Calls that return something in engine.js return a Promise here: noteOn (voice index),
//     grabTape (sample index), chop (slices), importSample (sample index), getSample.
//   * S88.transport.mode / rec / metro / quant can be set as in engine.js (setters send them);
//     playing, posSteps and bar are read-only and come from the engine.
//   * S88.fill and S88.modWheel are setters too.
//
// Native function (one, named "s88"; first argument the command, the rest its arguments):
//   setSong(json) -> bool          getSong() -> json (with the patterns playing now)
//   status() -> status json        play()  stop()  allOff()  allOffSoft()
//   noteOn(t, note, vel)  noteOff(t, note)  liveNoteOn(t, note, vel)  liveNoteOff(t, note)
//   queuePattern(t, p)  say(t)  fill(bool)  modWheel(0..1)  select(t)
//   transport({mode: 'PATTERN'|'SONG', rec, metro, quant})
//   settings({follow, syncToHost, selected}?) -> {follow, syncToHost, selected, mode, rec, metro, quant, plugin, wrapper}
//   startResample(track (-1 = master), bars)  finishResample()  grabTape(secsBack, secsLen) -> index
//   chop(sampleIndex, 'AUTO'|8|16) -> slices  slicesToKit(t, sampleIndex) -> bool
//   importSample(base64 file bytes, name) -> index (-1 if it can't be read)
//   getSamples() -> [{index, name, group, cat, vel, rr, rate, root, loop, len, user, slices}]
//   getSample(i) -> {...that, pcm: base64 of signed 16-bit little-endian mono}
//
// Event from native, about 30 times a second: "s88status", a JSON string:
//   { meters: [9] (tracks, then master; peak, decaying), activity: [8][8] (voice levels),
//     pool: [8] (oscillators in use, of 128), transport: {playing, posSteps, bar, rec, mode, metro, bpm},
//     fill, playStep: [8], cur: [8] (pattern playing), queued: [8] (-1 or the pattern waiting for the bar),
//     speechNow: {k, word, f1, f2, t}, resample: 0 idle | 1 waiting for the bar | 2 recording,
//     samplesVersion, songVersion, params: [68] (per track LEVEL PAN CUTOFF RES AGE SENDA SENDB SENDC,
//     then master and returns A-C), tape: [256] (peaks of the last 30 s, oldest first), tapeSecs }
// The bridge applies all of it to S88 (meters, activity, pool, transport, speechNow, singer,
// song.tracks[t].playStep and .cur, trackState[t].queued, rec, tape) and then calls
// S88.onStatus(status) if the screen set it.
//
// Plugin settings: S88.settings({follow: true}) etc. FOLLOW (on by default) sends notes on MIDI
// channels no track claims to the selected track; call S88.select(t) when the screen's track
// changes. syncToHost (on) follows the host's tempo and transport while the host plays.
//
// The editor window is 680x400 logical pixels times a scale (1, 1.5, 2 ...); scale the page with
// window.innerWidth / 680.
// =========================================================================================
(function () {
'use strict';
if (!window.__JUCE__ || !window.__JUCE__.backend) return;
const M = window.S88;
const backend = window.__JUCE__.backend;
M.plugin = true;

// ------------------------------------------------------------------ calling native
const calls = new Map();
let nextId = 1e9; // clear of the ids JUCE's own frontend module uses
backend.addEventListener('__juce__complete', ({ promiseId, result }) => {
  const done = calls.get(promiseId);
  if (done) { calls.delete(promiseId); done(result); }
});
const call = (cmd, ...args) => new Promise(resolve => {
  const id = nextId++;
  calls.set(id, resolve);
  backend.emitEvent('__juce__invoke', { name: 's88', params: [cmd, ...args], resultId: id });
});
M.call = call;

// ------------------------------------------------------------------ the song
let commitTimer = null, lastCommit = 0, songVersion = -1, samplesVersion = -1;
const sendSong = () => { commitTimer = null; lastCommit = performance.now(); call('setSong', JSON.stringify(M.song)); };
M.commit = () => {
  if (commitTimer) return;
  const wait = Math.max(0, 50 - (performance.now() - lastCommit));
  commitTimer = setTimeout(sendSong, wait);
};
const loadSong = M.loadSong, newSong = M.newSong;
M.loadSong = json => { loadSong(json); M.commit(); };
M.newSong = () => { newSong(); M.commit(); return M.song; };
M.songJSON = () => JSON.stringify(M.song);
async function fetchSong() {
  loadSong(await call('getSong'));
  M.onSongChanged && M.onSongChanged(M.song);
}

// ------------------------------------------------------------------ live state, as engine.js keeps it
M.meters = new Float32Array(9);
M.activity = Array.from({ length: 8 }, () => new Float32Array(8));
M.pool = new Int32Array(8);
M.speechNow = { f1: 500, f2: 1500, k: '', t: -1, word: '' };
M.singer = 0; M.glfo = 0;
M.trackState = Array.from({ length: 8 }, () => ({ k: 0, pass: 0, queued: -1 }));
M.voices = []; // the voices live in the engine; see activity and pool
M.rec = null;
M.tape = { buf: null, pos: 0, len: 0, envelope: new Float32Array(256), secs: 0 };
M.status = null;
const T = { playing: false, mode: 'PATTERN', rec: false, metro: false, quant: 100, posSteps: 0, bar: 0, bpm: 120 };
M.transport = {};
for (const k of ['playing', 'posSteps', 'bar', 'bpm']) Object.defineProperty(M.transport, k, { get: () => T[k], enumerable: true });
for (const k of ['mode', 'rec', 'metro', 'quant'])
  Object.defineProperty(M.transport, k, { get: () => T[k], set: v => { T[k] = v; call('transport', { [k]: v }); }, enumerable: true });
let fill = false, modWheel = 0;
Object.defineProperty(M, 'fill', { get: () => fill, set: v => { fill = !!v; call('fill', fill); } });
Object.defineProperty(M, 'modWheel', { get: () => modWheel, set: v => { modWheel = v; call('modWheel', v); } });

const PARAM_KEYS = ['level', 'pan', 'cut', 'res', 'age', 0, 1, 2];
function applyParams(p) { // host automation, written into the song in place
  const s = M.song; if (!s || !p) return;
  for (let t = 0; t < 8; ++t) {
    const tr = s.tracks[t]; if (!tr) continue;
    for (let k = 0; k < 8; ++k) {
      const v = p[t * 8 + k];
      if (k < 2) { if (tr[PARAM_KEYS[k]] !== v) tr[PARAM_KEYS[k]] = v; }
      else if (k < 5) { if (tr.patch && tr.patch[PARAM_KEYS[k]] !== v) tr.patch[PARAM_KEYS[k]] = v; }
      else if (tr.sends && tr.sends[k - 5] !== v) tr.sends[k - 5] = v;
    }
  }
  if (s.master !== p[64]) s.master = p[64];
  for (let k = 0; k < 3; ++k) if (s.fx && s.fx[k] && s.fx[k].ret !== p[65 + k]) s.fx[k].ret = p[65 + k];
}

backend.addEventListener('s88status', raw => {
  const st = typeof raw === 'string' ? JSON.parse(raw) : raw;
  M.status = st;
  M.meters.set(st.meters);
  st.activity.forEach((a, t) => M.activity[t].set(a));
  M.pool.set(st.pool);
  Object.assign(T, st.transport);
  fill = st.fill;
  Object.assign(M.speechNow, st.speechNow);
  M.singer = Math.max(0, Math.min(1, (st.speechNow.f1 - 250) / 500)) * 2 - 1;
  if (M.song) M.song.tracks.forEach((tr, t) => { tr.playStep = st.playStep[t] >= 0 ? st.playStep[t] : undefined; if (st.cur[t] !== tr.cur && tr.patterns[st.cur[t]]) tr.cur = st.cur[t]; });
  st.queued.forEach((q, t) => { M.trackState[t].queued = q; });
  M.rec = st.resample ? { armed: st.resample === 1, on: st.resample === 2 } : null;
  if (st.tape) { M.tape.envelope = Float32Array.from(st.tape); M.tape.secs = st.tapeSecs; M.tape.len = Math.round(st.tapeSecs * 48000); }
  applyParams(st.params);
  if (songVersion >= 0 && st.songVersion !== songVersion) fetchSong().then(() => { M.onRecord && M.onRecord(); });
  songVersion = st.songVersion;
  if (samplesVersion >= 0 && st.samplesVersion !== samplesVersion) refreshSamples();
  samplesVersion = st.samplesVersion;
  M.onStatus && M.onStatus(st);
});

// ------------------------------------------------------------------ samples
const fromBase64 = b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; ++i) u[i] = s.charCodeAt(i); return u.buffer; };
const toBase64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
M.getSample = async i => {
  const r = await call('getSample', i); if (!r) return null;
  const pcm = new Int16Array(fromBase64(r.pcm));
  return { ...r, data: Float32Array.from(pcm, v => v / 32767) };
};
async function refreshSamples() { // the library comes from samples.json/bin; samples made in the plugin from getSample
  const list = await call('getSamples');
  for (const m of list) {
    const have = M.samples[m.index];
    if (!have || (m.user && (!have.user || have.data.length !== m.len))) {
      const s = await M.getSample(m.index);
      M.samples[m.index] = { name: s.name, group: s.group, vel: s.vel, rr: s.rr, cat: s.cat, data: s.data, rate: s.rate, root: s.root, loop: s.loop, slices: s.slices, user: s.user };
    } else have.slices = m.slices;
  }
  M.samples.length = list.length;
  M.onSamplesChanged && M.onSamplesChanged();
}

// ------------------------------------------------------------------ engine.js's calls
M.started = () => true;
M.start = () => true; // the plugin's audio is always on
M.sampleRate = () => 48000;
M.stepSamples = () => M.sampleRate() * 60 / (T.bpm || M.song.bpm) / 4;
M.play = () => call('play');
M.stop = () => call('stop');
M.noteOn = (t, note, vel = 100) => call('noteOn', t, note, vel);
M.noteOff = (t, note) => call('noteOff', t, note);
M.liveNoteOn = (t, note, vel = 100) => call('liveNoteOn', t, note, vel);
M.liveNoteOff = (t, note) => call('liveNoteOff', t, note);
M.allOff = () => call('allOff');
M.allOffSoft = () => call('allOffSoft');
M.say = t => call('say', t);
M.select = t => call('select', t);
M.settings = o => call('settings', o || null);
M.queuePattern = (t, p) => {
  if (!T.playing) { M.song.tracks[t].cur = p; M.commit(); }
  return call('queuePattern', t, p);
};
M.launchScene = i => {
  const sc = M.song.scenes[i]; if (!sc) return;
  sc.on.forEach((on, t) => { M.song.tracks[t].mute = on ? 0 : 1; });
  M.song.curScene = i;
  M.commit();
  sc.pats.forEach((p, t) => M.queuePattern(t, p));
};
M.captureScene = () => {
  const s = M.song;
  s.scenes.push({ name: 'SCENE ' + (s.scenes.length + 1), pats: s.tracks.map(t => t.cur), on: s.tracks.map(t => t.mute ? 0 : 1) });
  M.commit();
};
M.recordLane = (t, value) => { // a control moved while recording writes the track's lane
  const tr = M.song.tracks[t]; if (!T.playing || !T.rec || T.mode !== 'PATTERN') return;
  const p = tr.patterns[tr.cur]; if (!p || !p.lane.dst) return;
  const s = Math.floor(T.posSteps / M._internal.DIV_STEPS[tr.div]) % p.len;
  p.lane.vals[s] = M.clamp(Math.round(value), 0, 127);
  M.commit();
};
M.updateFx = () => M.commit();
M.applyLevels = () => M.commit();
M.startResample = (track = -1, bars = 2) => call('startResample', track, bars);
M.finishResample = () => call('finishResample');
M.grabTape = (secsBack, secsLen) => call('grabTape', secsBack, secsLen);
M.tapeEnvelope = cols => { // the 256 peaks the engine sends, resampled to cols
  const e = M.tape.envelope, out = new Float32Array(cols);
  for (let c = 0; c < cols; ++c) { const a = Math.floor(c * 256 / cols), b = Math.max(a + 1, Math.floor((c + 1) * 256 / cols)); for (let i = a; i < b; ++i) out[c] = Math.max(out[c], e[i]); }
  return out;
};
M.chop = async (si, how) => { const sl = await call('chop', si, how); if (M.samples[si]) M.samples[si].slices = sl; return sl; };
M.slicesToKit = async (t, si) => { const ok = await call('slicesToKit', t, si); if (ok) await fetchSong(); return ok; };
M.importSample = async (arrayBuffer, name) => { const i = await call('importSample', toBase64(arrayBuffer), name); if (i >= 0) await refreshSamples(); return i; };

// ------------------------------------------------------------------ start
M.ready = (async () => {
  const [settings] = await Promise.all([call('settings'), M.loadLibrary()]);
  T.mode = settings.mode; T.rec = settings.rec; T.metro = settings.metro; T.quant = settings.quant;
  M.pluginSettings = settings;
  await fetchSong();
  await refreshSamples();
  M.libraryLoaded = true;
  return M;
})();
})();
