// STELLATE 88 in a browser: the backend that stands in for the plugin's. It runs the engine (WebAssembly, the same
// C++ as the plugin) in an AudioWorklet (worklet.js) and provides what JUCE provides inside the plugin:
//   window.S88Web.call(cmd, ...args) -> Promise   (JUCE: the native function "s88")
//   window.S88Web.addEventListener('s88status', fn)  fn(json text), about 30 times a second (JUCE: the "s88status" event)
// plus start() (the audio, after a click), context(), midi(status, d1, d2) and enableMidi() (Web MIDI keyboards).
// Engine commands go to the worklet; the platform's (songs and presets in IndexedDB, downloads for export, a file
// input for import, decoding audio files) are answered here, by the names Plugin.cpp answers them.
// Loaded after model.js and before bridge.js, only when there is no window.__JUCE__.
(function () {
'use strict';
if (window.__JUCE__) return;
const M = window.S88 = window.S88 || /** @type {any} */ ({});
const listeners = { s88status: new Set() };
const pending = new Map();
let nextId = 1, ctx = null, node = null, booted = null, midiOn = false, mic = null;

const toBase64 = buf => { const u = new Uint8Array(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const fromBase64 = b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; ++i) u[i] = s.charCodeAt(i); return u; };

function post(msg, transfer) {
  return new Promise(resolve => { const id = nextId++; pending.set(id, resolve); node.port.postMessage({ ...msg, id }, transfer || []); });
}

const B = window.S88Boot; // the start-up log (ui/model.js): what loads here, when, and what it found
async function boot() {
  const AC = window.AudioContext || window.webkitAudioContext;
  B.begin('audio', 'AUDIO OUT', { icon: 'bt:audio' });
  ctx = new AC({ latencyHint: 'interactive' });
  // iPhone and iPad (Safari 17+): play through the ring/silent switch, as a music app does (the default 'auto' is
  // muted by it, as a web page's beeps are)
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
  // A browser starts audio only after a click, a tap or a key (and some run the worklet only then): until then, a sign
  // that says so, and the first one anywhere starts it. iOS counts a finger's lifting (pointerup, touchend) as the
  // gesture, not its press, so both are listened for, and the listeners stay until the sound is running.
  if (ctx.state !== 'running' && document.body) {
    const sign = document.createElement('button');
    sign.textContent = '\u25B6 CLICK TO START THE STELLATE 88';
    sign.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9;padding:14px 22px;font:700 16px/1 system-ui,sans-serif;letter-spacing:.05em;color:#111;background:#ffd23c;border:0;border-radius:6px;box-shadow:0 4px 18px #0008;cursor:pointer';
    sign.id = 's88-start'; document.body.appendChild(sign); // (hidden while the boot screen is up: its START press wakes the sound)
    ctx.addEventListener('statechange', () => { if (ctx.state === 'running') sign.remove(); });
    sign.addEventListener('click', () => sign.remove());
  }
  armWake();
  // the page hidden (another app, the home screen, the phone locked) and back: on a phone or a tablet the sound is
  // suspended while hidden (iOS would cut it off mid-buffer anyway) and resumed on return; a call or an alarm
  // (iOS's 'interrupted' state) likewise. If iOS wants a fresh tap before it plays again, the next tap does it.
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const away = () => { if (!touch || !ctx || ctx.state !== 'running') return; wanted = true; ctx.suspend().catch(() => {}); };
  const back = () => { if (!ctx || !wanted || ctx.state === 'running' || document.visibilityState === 'hidden') return;
    ctx.resume().then(() => { if (ctx.state === 'running') wanted = false; else armWake(); }, armWake); };
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' ? away() : back());
  // The page going away (a reload, another address, the tab closed), on every machine: silent at once. (Paul: "when
  // I reload the page it loads and then plays a second of audio ... from the song that was playing before": Safari
  // ran the old page's worklet on while the new one loaded.) The engine is taken off the speakers there and then and
  // its clock stopped; a page Safari keeps to come back to (the back button) is put back as it was.
  let unplugged = false;
  window.addEventListener('pagehide', e => {
    if (!ctx) return;
    if (node && !unplugged) { try { node.disconnect(ctx.destination); unplugged = true; } catch (err) { /* not connected */ } }
    if (ctx.state === 'running') { wanted = true; ctx.suspend().catch(() => {}); }
    if (!e.persisted) ctx.close().catch(() => {});
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted && unplugged && node && ctx.state !== 'closed') { node.connect(ctx.destination); unplugged = false; }
    back();
  });
  window.addEventListener('focus', back);
  ctx.addEventListener('statechange', () => { if (ctx.state === 'interrupted') { wanted = true; armWake(); } else if (ctx.state === 'running') wanted = false; });
  B.begin('engine', 'ENGINE', { icon: 'bt:engine' });
  const [wasm] = await Promise.all([fetch('s88engine.wasm').then(r => { if (!r.ok) throw new Error('s88engine.wasm: ' + r.status); return r.arrayBuffer(); }),
    ctx.audioWorklet.addModule('s88engine.js')]);
  B.set('engine', { detail: 'WASM ' + M.bytesText(wasm.byteLength), bytes: wasm.byteLength });
  await ctx.audioWorklet.addModule('worklet.js?5'); // (?5: its types; ?4 MEMORY's CPU timing; ?3 the clock fix and the microphone, past a cached copy)
  node = new AudioWorkletNode(ctx, 's88', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { wasm } }); // (the input: the microphone, section 44)
  node.connect(ctx.destination);
  const said = () => B.done('audio', ctx.sampleRate + ' HZ' + (ctx.state === 'running' ? '' : ', WAITING FOR A TAP'), { rate: ctx.sampleRate, waiting: ctx.state !== 'running' });
  said(); if (ctx.state !== 'running') ctx.addEventListener('statechange', () => { if (ctx.state === 'running') B.set('audio', { detail: ctx.sampleRate + ' HZ', waiting: false }); });
  const ready = new Promise((resolve, reject) => {
    node.port.onmessage = e => {
      const d = e.data;
      if (d.type === 'status') { for (const fn of listeners.s88status) fn(d.json); return; }
      if (d.type === 'result') { const done = pending.get(d.id); if (done) { pending.delete(d.id); done(JSON.parse(d.json)); } return; }
      if (d.type === 'ready') resolve();
      if (d.type === 'error') reject(new Error(d.message));
    };
  });
  await ready; // (the worklet compiled and instantiated the WebAssembly)
  B.done('engine', 'WASM ' + M.bytesText(wasm.byteLength) + ', RUNNING');
  // the library: the same bytes model.js shows the samples from (the line is done when both have them)
  B.begin('samples', 'SAMPLE ROM', { icon: 'bt:srom' });
  const [json, lib] = await Promise.all([fetch('samples.json').then(r => r.text()).catch(() => '[]'), M.libraryBytes().catch(() => ({ buf: new ArrayBuffer(0) }))]);
  const why = r => { try { const j = JSON.parse(r); return j && j.error; } catch (e) { return null; } };
  const lr = await post({ type: 'library', json, bytes: lib.buf.slice(0) });
  if (why(lr)) throw new Error(why(lr));
  B.done('samples');
  // the wavetable ROM
  B.begin('tables', 'WAVETABLE ROM', { icon: 'bt:trom' });
  const [tj, tw] = await Promise.all([fetch('tables.json').then(r => r.text()).catch(() => '{}'), fetch('tables.wav').then(r => r.arrayBuffer()).catch(() => new ArrayBuffer(0))]);
  const tr = await post({ type: 'tables', json: tj, bytes: tw }, [tw]);
  if (why(tr)) throw new Error(why(tr));
  B.done('tables');
  // the song: RIVER, as the plugin starts with it
  const demo = await fetch('songs/river.json').then(r => r.text()).catch(() => null);
  if (demo) await post({ type: 'call', cmd: 'setSong', args: [demo] });
}

function start() {
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  return true;
}
// the gesture that starts (or restarts) the sound: every kind of press and release, until the context runs
let armed = false, wanted = false;
const WAKE = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
function wake() {
  start();
  if (ctx && ctx.state === 'running') disarm();
  else if (ctx) ctx.resume().then(() => { if (ctx.state === 'running') disarm(); }, () => {});
}
function disarm() { if (!armed) return; armed = false; for (const t of WAKE) window.removeEventListener(t, wake, true); }
function armWake() { if (armed || typeof window === 'undefined') return; armed = true; for (const t of WAKE) window.addEventListener(t, wake, true); }

// ------------------------------------------------------------------ storage: IndexedDB
let dbp = null;
const db = () => dbp || (dbp = new Promise((resolve, reject) => {
  const r = indexedDB.open('stellate88', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('songs', { keyPath: 'name' }); r.result.createObjectStore('presets', { keyPath: 'key' }); };
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
}));
const tx = async (store, mode, fn) => { const d = await db(); return new Promise((resolve, reject) => {
  const t = d.transaction(store, mode), s = t.objectStore(store), r = fn(s);
  t.oncomplete = () => resolve(r && 'result' in r ? r.result : true);
  t.onerror = () => reject(t.error);
}); };
const safe = s => String(s || 'UNTITLED').replace(/[\/\\:*?"<>|]/g, '').trim().slice(0, 64) || 'UNTITLED';

// ------------------------------------------------------------------ files: downloads and a file input
function download(name, bytes, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime || 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function pickFiles(exts) { // several at once: [{name, base64}] or null
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.multiple = true;
    if (exts && exts.length) input.accept = exts.map(e => '.' + e).join(',');
    input.style.display = 'none';
    input.onchange = async () => {
      const fs = [...(input.files || [])]; input.remove();
      if (!fs.length) return resolve(null);
      resolve(await Promise.all(fs.map(async f => ({ name: f.name, base64: toBase64(new Uint8Array(await f.arrayBuffer())) }))));
    };
    input.oncancel = () => { input.remove(); resolve(null); };
    document.body.appendChild(input);
    input.click();
  });
}
function pickFile(exts) {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    if (exts && exts.length) input.accept = exts.map(e => '.' + e).join(',');
    input.style.display = 'none';
    input.onchange = async () => {
      const f = input.files && input.files[0]; input.remove();
      if (!f) return resolve(null);
      resolve({ name: f.name, base64: toBase64(new Uint8Array(await f.arrayBuffer())) });
    };
    input.oncancel = () => { input.remove(); resolve(null); };
    document.body.appendChild(input);
    input.click();
  });
}

// ------------------------------------------------------------------ the platform's commands (Plugin.cpp's, here)
// <platform>
const platform = {
    async settings(o) {
      const r = await post({ type: 'call', cmd: 'settings', args: [o || null] });
      return Object.assign(r || {}, { plugin: false, wrapper: 'Web', sampleRate: ctx ? ctx.sampleRate : 48000 });
    },
    async importSample(b64, name) { // any audio file the browser can decode, mono, to the engine
      const buf = await ctx.decodeAudioData(fromBase64(b64).buffer).catch(() => null);
      if (!buf) return -1;
      const n = Math.min(buf.length, Math.floor(buf.sampleRate * 12) + 16), mono = new Float32Array(n);
      for (let c = 0; c < buf.numberOfChannels; ++c) { const d = buf.getChannelData(c); for (let i = 0; i < n; ++i) mono[i] += d[i] / buf.numberOfChannels; }
      return post({ type: 'call', cmd: 'importPcm', args: [toBase64(mono), buf.sampleRate, name || 'SAMPLE'] });
    },
    // the AUDIO track (section 44): a file the engine does not read itself (WAV and AIFF it does) decoded here, as the
    // plugin decodes it with JUCE's readers; then the engine's resampler, stereo
    async audioImport(b64, name) {
      const id = await post({ type: 'call', cmd: 'audioImport', args: [b64, name || 'TAKE'] });
      if (id !== -1) return id;
      const buf = await ctx.decodeAudioData(fromBase64(b64).buffer).catch(() => null);
      if (!buf) return -1;
      const ch = Math.min(2, buf.numberOfChannels), n = Math.min(buf.length, Math.floor(buf.sampleRate * 600)), x = new Float32Array(n * ch);
      for (let c = 0; c < ch; ++c) { const d = buf.getChannelData(c); for (let i = 0; i < n; ++i) x[i * ch + c] = d[i]; }
      return post({ type: 'call', cmd: 'audioImportPcm', args: [toBase64(x), buf.sampleRate, ch, name || 'TAKE'] });
    },
    // the microphone into the worklet's input (the recorder's), asked for the first time it is wanted; off: let go
    async audioInput(on) {
      if (!on) { if (mic) { mic.src.disconnect(); mic.stream.getTracks().forEach(t => t.stop()); mic = null; } return false; }
      if (mic) return true;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 } });
        const src = ctx.createMediaStreamSource(stream); src.connect(node); mic = { stream, src }; return true;
      } catch (e) { return false; }
    },
    async listSongs() {
      // (Safari's IndexedDB can fail to open and never say so: the start-up line waited for ever. After 4 s, none)
      const all = await Promise.race([tx('songs', 'readonly', s => s.getAll()), new Promise(res => setTimeout(() => res([]), 4000))]);
      return all.sort((a, b) => a.name < b.name ? -1 : 1).map(x => ({ name: x.name, modified: x.modified, png: x.png }));
    },
    saveSong: (name, png) => tx('songs', 'readwrite', s => s.put({ name: safe(name), modified: Date.now(), png })).then(() => true),
    loadSong: async name => { const r = await tx('songs', 'readonly', s => s.get(safe(name))); return r ? r.png : null; },
    deleteSong: name => tx('songs', 'readwrite', s => s.delete(safe(name))).then(() => true),
    async listPresets(kind) {
      const all = await tx('presets', 'readonly', s => s.getAll());
      return all.filter(x => x.kind === safe(kind)).sort((a, b) => a.name < b.name ? -1 : 1).map(x => ({ name: x.name, modified: x.modified, json: x.json }));
    },
    savePreset: (kind, name, json) => tx('presets', 'readwrite', s => s.put({ key: safe(kind) + '/' + safe(name), kind: safe(kind), name: safe(name), modified: Date.now(),
      json: typeof json === 'string' ? JSON.parse(json) : json })).then(() => true),
    deletePreset: (kind, name) => tx('presets', 'readwrite', s => s.delete(safe(kind) + '/' + safe(name))).then(() => true),
    exportFile(name, b64, mime) { const n = safe(name); download(n, fromBase64(b64), mime); return n; },
    importFile: exts => pickFile(exts),
    importFiles: exts => pickFiles(exts),
    // the clipboard and the keyboard (the screen uses navigator.clipboard and its own textarea in a browser: these
    // answer the same calls the plugin's do)
    clipboardSet: s => navigator.clipboard ? navigator.clipboard.writeText(String(s)).then(() => true, () => false) : false,
    clipboardGet: () => navigator.clipboard && navigator.clipboard.readText ? navigator.clipboard.readText().catch(() => null) : null,
    keyFocus: () => true,
};
// </platform>

// ------------------------------------------------------------------ the second engine (compute.js), for long sums
// SMART MIX plays every sound to measure it (1.3 s the first time, 0.15 s after), and in the worklet that silenced the
// sound and held Play and Stop behind it. A Worker's engine does it instead, given the song: one with only the ROMs'
// sounds (the band's, or a song with no recorded samples or audio clips) mixes there exactly as in the worklet. It
// starts at the first such call; if it cannot start, the worklet answers as before.
let compute = null, computeId = 1;
const computePending = new Map();
const computeEngine = () => compute || (compute = new Promise((resolve, reject) => {
  if (typeof Worker === 'undefined') return reject(new Error('no Worker'));
  const w = new Worker('compute.js');
  w.onmessage = e => {
    const d = e.data || {};
    if (d.type === 'ready') resolve(w);
    else if (d.type === 'error') reject(new Error(d.message));
    else if (d.type === 'result') { const done = computePending.get(d.id); if (done) { computePending.delete(d.id); done(JSON.parse(d.json)); } }
  };
  w.onerror = e => reject(new Error(e && e.message || 'compute.js did not load'));
  w.postMessage({ type: 'init', rate: ctx ? ctx.sampleRate : 48000 });
}).catch(e => { console.info('STELLATE 88: SMART MIX stays in the audio engine (' + (e && e.message || e) + ')'); compute = Promise.resolve(null); return null; }));
// (the song playing, from MIX's button: there too when the engine's tally shows nothing of the song's own in memory,
// that is no recorded samples, audio clips or cubes, which only the worklet's engine has)
const ownOnly = () => { const f = window.S88Web && window.S88Web.budgetRaw, r = f ? f() : null; return !!(r && Array.isArray(r.items)) && !r.items.some(it => /^(userSamples|longSamples|audio|cubes)$/.test(it.kind)); };
const offThread = (cmd, args) => {
  if (cmd !== 'smartMix') return false;
  const o = args[0] && typeof args[0] === 'object' ? args[0] : {};
  if (o.song != null) return true;
  if (!M.songForEngine || !ownOnly()) return false;
  args[0] = Object.assign({}, o, { song: M.songForEngine() });
  return true;
};
async function call(cmd, ...args) {
  await (booted || (booted = boot()));
  if (platform[cmd]) return platform[cmd](...args);
  if (offThread(cmd, args)) {
    const w = await computeEngine();
    if (w) {
      const r = await new Promise(resolve => { const id = computeId++; computePending.set(id, resolve); w.postMessage({ type: 'call', id, cmd, args }); });
      if (!(r && r.error)) return r;
    }
  }
  return post({ type: 'call', cmd, args });
}

window.S88Web = {
  budgetRaw: null, // (the memory budget as the screen last read it: os/hires/budget.js puts it in; the engine calls up to no screen)
  call,
  addEventListener: (name, fn) => { (listeners[name] || (listeners[name] = new Set())).add(fn); },
  removeEventListener: (name, fn) => { listeners[name] && listeners[name].delete(fn); },
  start,
  context: () => ctx,
  ready: () => booted || (booted = boot()),
  midi: (status, d1, d2) => node && node.port.postMessage({ type: 'midi', status, d1, d2 }),
  async enableMidi() { // a MIDI keyboard on the computer, as the plugin gets MIDI from the host
    if (midiOn || !navigator.requestMIDIAccess) return midiOn;
    const access = await navigator.requestMIDIAccess();
    const hook = input => { input.onmidimessage = e => { const [s, a, b] = e.data; if (s >= 0x80 && s < 0xF0) window.S88Web.midi(s, a, b || 0); }; };
    access.inputs.forEach(hook);
    access.onstatechange = e => { if (e.port.type === 'input' && e.port.state === 'connected') hook(e.port); };
    return (midiOn = true);
  },
};
booted = boot();
booted.catch(e => {
  console.error('STELLATE 88: the engine could not start:', e);
  const busy = k => B.line(k) && B.line(k).state === 'busy';
  const why = String(e && e.message || e), id = busy('engine') ? 'engine' : busy('audio') ? 'audio' : busy('tables') ? 'tables' : busy('samples') ? 'samples' : 'engine';
  if (id === 'engine' && ctx && B.line('audio') && B.line('audio').state === 'busy') B.done('audio', ctx.sampleRate + ' HZ', { rate: ctx.sampleRate }); // (the output is there; the engine is not)
  B.fail(id, (id === 'audio' ? 'The browser gave no audio output: ' : 'The sound engine did not start: ') + why,
    id === 'audio' ? 'Check that this browser can play sound, then try again.' : 'Reload to try again. A recent Chrome, Safari or Firefox is needed.');
});
})();
