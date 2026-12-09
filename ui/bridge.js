// STELLATE 88 bridge: window.S88 (M below) backed by the engine. One engine, two backends: inside the plugin JUCE
// provides it (window.__JUCE__); in a browser ui/web-backend.js does (window.S88Web: the same C++ engine as
// WebAssembly in an AudioWorklet). The screen (ui.js) is written against M and never sees which.
//
// Load order (index.html): model.js, web-backend.js (browser only), bridge.js, stellate.js, then the screen (os/*.js).
// The plugin's window is 1024x640 logical pixels, resizable at that aspect (the screen draws crisp at any size).
//
// ============================================================================ the native protocol
// One native function, "s88": its first argument the command, the rest its arguments. Engine commands are
// answered by Studio::call (src/stellate88/Commands.cpp) in both backends; the platform's by Plugin.cpp in the
// plugin and by web-backend.js in a browser.
//
// The song and the transport
//   setSong(json) -> bool             the whole song (JSON text); version 1 songs are migrated
//   replaceSong(json) -> bool         the whole song, taken at the next bar while playing (the arrangement's place kept)
//   setValues([[path, value], ...]) -> bool  values already in the song changed (patches alone: read again cheaply)
//   getSong() -> json text            the song with the patterns playing now
//   status() -> json text             the status (below), on demand
//   play()   stop()   allOff()   allOffSoft()
//   transport({mode: 'PATTERN'|'SONG', rec, metro, quant}) -> true
//   fill(bool)   modWheel(0..1)   select(t)
//   monitor({mono}) -> {mono}         MONO (section 35): the master folded to mono where it leaves, a listen (not the song's)
//   settings({follow, syncToHost, selected}?) -> {follow, syncToHost, selected, mode, rec, metro, quant, maxTracks, plugin, wrapper}
//   cpu() -> {ready, seconds, blockMs, blocks, late, total, peak, voices[], inserts[], strips, groups, sends, master,   MEMORY's CPU (Prof.h):
//            slots, slotsPeak, pool, sampleRate, engine}                    the last second's work, ms, by part
//   budget() -> {expanded, pool, slots, costs: {OSC: 1 ...}, rom, romUsed, ram, ramUsed, disk, diskUsed, kinds,   the ISD-88's budget (section 22)
//     items: [{kind, name, bytes, store}], cards: [{name, bytes, sets, samples, used}], unloaded: [{id, name, bytes}],
//     period: {ram, ramUsed, pool, over, out: [{kind, name, bytes, why}]}}   the MEMORY page's (section 45)
// Notes (t: track 0..7; on a drum track note is the pad 0..7)
//   noteOn(t, note, vel)   noteOff(t, note)          a sound, as is (previews)
//   liveNoteOn(t, note, vel)   liveNoteOff(t, note)  played: through the track's mangles, recorded when recording
//   say(t)                                           the track's whole lyric
// Patterns, scenes, perform
//   queuePattern(t, p)                               from the next bar (now when stopped; over SONG: PATTERN from the bar)
//   launchScene(id or index) -> bool                 song v3: the scene's patterns (its rests silent) from the next bar, then it loops
//   locate(section index | {bar}) -> bool            the song from there (playing: from the next bar; stopped: from PLAY)
//   loopScene(on)                                    on: loop the scene playing (from the bar); off: back to the song, where it is
//   motion(param, points, 'ONCE'|'LOOP'|'PINGPONG')  a perform gesture played in musical time (until motionStop); a point
//                                                    is {t (steps), v} or [ms, v] (as captured: ms at the song's tempo)
//   motionStop(param)                                (param -1: every motion)
//   recordLane(t, p, dst, vals, play) -> op          the op that writes a lane into pattern p ({op:'set'|'splice', path, ...})
//   render(t, p, bars?) -> [notes]                   what pattern p plays from its launch, mangles, lanes and follow included: the same
//                                                    code and dice as playback (the piano roll's ghost notes); bars 0: its cycle
//   words(t, p, {from}?) -> [{w, kind, ph, src, unknown, word, wph, onset, stress, lead, ev, from?}]  what each note of
//                                                    pattern p sings (spec 21.x): its syllable (kind 0 sings, 1 carries the
//                                                    vowel on, 2 a breath), its sounds (ARPAbet), where they came from (D the
//                                                    dictionary, R the letter rules, L Latin, J Japanese, S the song's own, N the
//                                                    note's own), its word and the word's sounds, its consonants' ms before the
//                                                    beat, and its phoneme events [phone, stress, flags, start ms, dur ms]; a
//                                                    track that sings another's words: theirs by time (from: that track)
//   lyricSplit(text, lang) -> [{w, ph, src, unknown, word, wph}]   typed text as syllables, a note each (LYRIC)
//   pron(word, lang) -> {word, ph, src, alts, rules}  a word's sounds as sung here, the dictionary's every one, the rules'
//   spell(chord, prevNotes?, low?) -> [bass, ...]    a chord's notes, voice-led from the previous ones (M.spellChord is the same)
//   smartMix(opts?) -> {ops, report}                 SMART MIX: each track's loudness, activity and dynamics estimated from the
//                                                    song's model (its patches' parameters, its notes as the sections play them:
//                                                    nothing is rendered; a few ms; src/stellate88/SmartMix.h), the tracks set
//                                                    against their roles' places and song.mix.gain for the target within the
//                                                    limiter's cap. opts: {target: -14 (LUFS), limit: 3 (dB the limiter may take
//                                                    at the 99th percentile), headroom: -3 (dBFS: a track's estimated peak at its
//                                                    strip), profile: {roleTargets: {DRUMS..: dB} (the places), roleDb |
//                                                    roleTargetsDb: {drums, bass, keys, pad, lead, voice: dB} (offsets on
//                                                    them: the band's B.MIX_PROFILES), drums: dB, space: dB}, song: a song
//                                                    (JSON) to work on instead of the one playing (BUILD's, before the screen
//                                                    takes it)}. ops: [{op:'set', path:['tracks', t, 'level'], value}, ...,
//                                                    {op:'set', path:['mix','gain'] (or ['mix'] when the song has none), value}]:
//                                                    apply them as ONE undo step (the screen's Doc.dispatch, label 'SMART MIX'); none
//                                                    when the mix is already there (running it twice changes nothing). report:
//                                                    {tracks: [{t, name, role, levelBefore, levelAfter, moved (dB), loudness and
//                                                    loudnessAfter (LUFS while it plays), target, activity (0..1, the share of
//                                                    beats it plays), dr (dB: its beats' 95th less 10th percentile), velLo,
//                                                    velHi (its velocities' 10th, 90th percentiles), peak (dBFS at its strip),
//                                                    why: 'within'|'up'|'down'|'headroom'|'at the top'|'muted'|'silent'}],
//                                                    master: {before, after (LUFS), gainBefore, gainAfter (dB), peak (dB, the
//                                                    bus's 99th percentile before the limiter), limited (the cap held the
//                                                    gain), target}, seconds (of song it looked at), eq: {lowEnd: [names], under60,
//                                                    mud: {excess, band, dipped}}}. The EQ and the inserts (SmartEq.h, 17.3):
//                                                    ops on ['tracks', t, 'eq'] (the strip EQ whole, cut its LOW CUT) and
//                                                    ['tracks', t, 'inserts'] (the list whole); each track's report has eq:
//                                                    [{what: 'LOW CUT'|'LOW'|'MID'|'HIGH', from, to, why, kept?}] and inserts:
//                                                    [{slot, type, what: 'set'|'added', from, to, why}]. opts.profile.eq and
//                                                    .dyn: the genre's lean (B.smartProfile); opts.eq, .inserts, .levels: 0
//                                                    leaves that part alone
//   adoptFollow(song) -> song                        the song as version 3 with its pitched tracks following the chords wherever
//                                                    their notes can be written against the home chord and still play the same
//   ramp(param, value, smooth) -> bool               param: index or id ('t1_level', 't3_mute'); smooth: M.SMOOTH name or index (omitted: song.perform.smooth)
//   stutter(on, len, mix)                            the old master stutter, now a held REMIX STUTTER: len an M.STUTTER_LENS index, mix 0..100
//   remix(mode, {length, quant, mix, target, seed, slice, curve, hold, amount, edit}) -> true
//                                                    DSP-88 REMIX: mode an M.REMIX_MODES name (or index); every option
//                                                    an M.REMIX_* name (or index), mix 0..100, target -1 (master) or a
//                                                    track, hold 1: runs until remixStop; amount 0..100 (CHOPPER's),
//                                                    edit an M.REMIX_EDITS name (SPLICER's). Missing: song.remix's.
//   remixStop(now)                                   a held remix ends at the next grid point (now: at once, crossfaded)
//   bake(t, p) -> [notes]                            (the old name of render's notes; kept for the screen until it moves to render)
//   mangles() -> M.MANGLES   params() -> M.PARAMS   dests() -> M.DESTS (everything modulatable)    the engine's tables (model.js has the same)
// Capture and samples
//   startResample(track (-1 = master), bars)   finishResample()   grabTape(secsBack, secsLen) -> index
//   chop(sampleIndex, 'TRANSIENTS'|parts|'GRID', bpm, sixteenths) -> slices   slicesToKit(t, sampleIndex) -> bool
//   importSample(base64 of a file, name) -> index (-1 if it can't be read)    importPcm(base64 float32 mono, rate, name) -> index
//   getSamples() -> [{index, name, group, cat, vel, rr, rate, root, loop, len, user, slices, lo, hi, tune, loopEnd}]
//   sampleZone(i, {group, root, lo, hi, vel, rr, tune, loop, peak}) -> true: an imported sample made an instrument's zone
//   getSample(i) -> {...that, pcm: base64 of signed 16-bit little-endian mono}
// The AUDIO track (docs/STELLATE88.md section 44): takes and cubes kept by id in the engine's media store
//   audioImport(base64 of a file, name) -> id (-1: not a WAV or AIFF; the platform decodes it: the browser's decoder,
//                                     JUCE's readers)   audioImportPcm(base64 float32 interleaved, rate, channels, name) -> id
//   audioList() -> [{id, kind, name, frames, bytes, rate, bpm, used, loaded, pts, dims}]
//   audioPeaks(id, from, to, cols) -> [lo, hi, ...]    audioPcm(id, from, to) -> base64 (16-bit; a take stereo)
//   audioPut(id, {kind, name, bpm, pts, dims}, base64) -> id (0: a new id)    audioHash(id) -> FNV-1a of the bytes
//   audioEdit(id, op, from, to, {gain, effect, track, at}) -> the new take's id (-1 refused)    audioClipboard() -> frames
//   audioRecord(t, inBar, outBar (-1: STOP), countBars) -> bool   audioRecStop()   audioGc(ids kept) -> how many went
//   audioInput(on) -> bool             (the browser's microphone into the worklet; the plugin's input is the host's)
// RESAMPLE TO CUBE (section 46): a track's sound, or a take's region, as a cube (8 x 4 x 8 frames of 1024 points)
//   audioCube(t, name) -> bool (started)   audioCubeStatus() -> {state 0 idle, 1 rendering; done, of; id (0 none, -1 failed)}
//   audioCubeCancel()   audioCubeTake(id, from, to, name) -> the cube's id (-1)   audioCubePicture(id) -> [base64 int8 x 256]
// The library (plugin: ~/Music/STELLATE 88/; browser: IndexedDB)
//   listSongs() -> [{name, modified, png}]   saveSong(name, pngBase64) -> bool   loadSong(name) -> pngBase64   deleteSong(name)
//   listPresets(kind) -> [{name, modified, json}]   savePreset(kind, name, json) -> bool   deletePreset(kind, name)
//   exportFile(name, base64, mime) -> path|name ('' if cancelled)   (a save dialog / a download)
//   importFile(['png', 'wav', ...]) -> {name, base64} | null           (an open dialog / a file input)
//   importFiles(['wav', 'sfz', ...]) -> [{name, base64}] | null       (several at once: an instrument's files)
// The keyboard and the clipboard (plugin: JUCE; browser: navigator.clipboard)
//   clipboardSet(text) -> bool   clipboardGet() -> text | null   the system's clipboard (M.clipboard: the text fields' cut, copy, paste)
//   keyFocus(on) -> bool          a text field is open (on) or closed: the editor takes the keyboard's focus from the host
// ====END
//
// Event "s88status", about 30 times a second, JSON text:
//   { tracks: n, meters: [n + 1] (the tracks, then the master; peaks, decaying), activity: [n][8] (voice levels),
//     pool: [n] (each track's slots in use), slots, slotsMax (the machine's, and the pool), stolen: [n] (notes the budget took), prog: [n], transport: {playing, posSteps, bar, rec, mode, metro, bpm}, fill,
//     playStep: [n], playPass: [n] (the pass of the pattern playing, for its SUBs), cur: [n] (pattern playing), queued: [n] (-1 or the pattern waiting for the bar),
//     tablePos: [n] (each track's first TABLE operator on its most recent voice: [x, y, z], 0..127 along each axis (as pos) of
//       its set's lattice; before a note, where pos/posY/posZ put it; null on a track without a TABLE operator),
//     eq: [n] (each strip EQ as heard, a lane applied: [low, mid, midF, high] 0..127; null when flat or off),
//     playPos: [n] (where the sounding voices read, for a cursor over a waveform or a cube: up to four voices, the most
//       recent first, each SAMPLE or TABLE operator: {op, voice, kind: 'SAMPLE', sample (its name), pos 0..1 through the
//       zone or slice, loop [a, b] in the same or null, rev} or {op, voice, kind: 'TABLE', pos 0..1 along X, frame (a
//       row's fractional frame; a cube: tablePos)}; null when nothing sounds),
//     scenePending (-1 or the scene waiting for the bar), section (the song's section playing, -1 looping a scene), scene (the
//     scene playing: the section's, or the one looping), loopScene (true: looping a scene, false: playing the song),
//     stutter (the REMIX armed or running), reduction (limiter dB),
//     speechNow: {k, word, f1, f2, t}, resample: 0 idle | 1 waiting for the bar | 2 recording,
//     samplesVersion, songVersion, params: [249] (M.PARAMS order: per slot LEVEL PAN CUTOFF RES DRIVE ENV DECAY AGE
//     SEND A B C for 16 slots, then MASTER, RETURN A-C, STUTTER, STUTTER LEN, REMIX MODE, REMIX LEN, REMIX MIX, then EQ LOW MID MIDF HIGH for 16 slots),
//     tape: [256] (sometimes), tapeSecs,
//     mix: { MXA-88, for the MIX page (src/stellate88/Mix.h MixStatus)
//       bands: [n][5] dB (SUB <120, LOW 120-500, MID 500-2k, PRESENCE 2k-6k, AIR >6k; -100 silent), role: [n] M.ROLES name
//       (resolved, never AUTO), comp: [n] drive/resonance compensation dB, lufsM, lufsS, lufsI (momentary, short-term,
//       integrated since play), truePeak (dBTP, held 3 s), limiter (dB), glue: [3] (dB per band), tape (saturation,
//       dB under the signal), latency (samples),
//       the MXA-88 desk (section 35): corr (the output's phase correlation, -1..+1), mid, side (dB), masterEq (the
//       master EQ working), dyn: [n] (each strip's dynamics now, dB of reduction), groups: [{peak, dyn}] (the two
//       GROUPs' meters), pads: [n][8] (each split pad strip's meter, 0 when it is not split) },
//     remix: { state 'IDLE'|'ARMED'|'RUNNING'|'ENDING', mode (the one sounding; AUTO REMIX's pick) | null, target, progress 0..1 } }
//
// ============================================================================ M, for the screen
// Everything model.js defines (tables, constructors, M.MANGLES, M.INSERT_TYPES, M.MAX_INSERTS, M.PARAMS ...), plus:
//   track.inserts          0 to 3 inserts in series ({type, p, steps, mix, mode, on}); a song's old single `insert` loads as
//                          [insert] (none if OFF), by M.migrateSong here and by the engine
//   M.ready                Promise: the song, settings and samples are in. Await it before drawing.
//   M.backend              'juce' | 'web'        M.plugin  true inside the plugin
//   M.call(cmd, ...args)   the native function, a Promise
//   M.song                 the song; edit it in place, then M.commit() (sent at most 20 times a second)
//   M.commit()             send the song      M.updateFx(k), M.applyLevels(): the same
//   M.loadSong(json)       replace the song (migrated) and send it      M.newSong()  the demo song      M.songJSON()
//   M.onSongChanged(song)  set by the screen: the engine changed the song (recorded notes, slicesToKit, a bake)
//   M.onRecord()           set by the screen: notes were recorded       M.onStatus(st)  every status
//   M.onSamplesChanged()   set by the screen: the sample list changed
// Live state (updated from the status)
//   M.meters               Float32Array(17): [0..15] the tracks, [16] the master     M.masterMeter (the same as [16])
//   M.masterLR             [left, right]: the master's two sides, each its own peak
//   M.mts                  the DAW's tuning's name while MTS-ESP plays it (the plugin, where the song has none), or ''
//   M.activity[t]          Float32Array(8) voice levels      M.pool  Int32Array(8)  each track's slots in use (M.status.slots, slotsMax, stolen: section 22)
//   M.transport            {playing, posSteps, bar, bpm} read only; mode, rec, metro, quant settable (sent)
//   M.fill, M.modWheel     settable (sent)                   M.speechNow, M.singer, M.rec (resample), M.tape
//   M.trackState[t]        {queued, pass}                    M.scenePending   M.stutterOn   M.status (the last)
//   M.tablePos[t]          [x, y, z] 0..127 or null: where track t's TABLE operator reads in its set (the cube view's point)
//   M.eqNow[t]             [low, mid, midF, high] 0..127 or null (flat): track t's strip EQ as heard, a lane applied (14.1)
//   M.playPos[t]           null or [{op, voice, kind: 'SAMPLE' | 'TABLE', sample, pos, loop, rev, frame}]: where track t's sounding voices read
//   song.tracks[t].playStep, .cur                            written in place from the status
// Transport and notes
//   M.start() (the browser's audio, on a click; the plugin's is always on)   M.started()   M.sampleRate()   M.stepSamples()
//   M.play()  M.stop()  M.noteOn(t, n, v)  M.noteOff(t, n)  M.liveNoteOn(t, n, v)  M.liveNoteOff(t, n)  M.allOff()  M.allOffSoft()
//   M.say(t)  M.select(t)  M.settings(o)  M.queuePattern(t, p)  M.recordLane(t, value)
// Scenes, perform
//   M.launchScene(id|i)    the scene from the next bar, then it loops (song v3: its rests are silent)
//   M.locate(sectionOrBar) M.loopScene(on)   the song from a section ({bar: n} for a bar); loop the scene playing, or back to the song
//   M.motion(param, points, play) M.motionStop(param)   a perform gesture in musical time (points [{t: steps, v}])
//   M.recordLane(t, p, dst, vals, play) -> op   the op writing a lane (applied with M.applyOp when the screen has one, else here)
//   M.render(t, p, bars?) -> [notes]            the pattern's output (ghost notes)     M.spell(chord, prev, low) -> notes
//   M.smartMix(opts?) -> {ops, report}  SMART MIX (above): the screen applies ops as one undo step and shows the report
//   M.captureScene()       the patterns and mutes playing now as a new scene
//   M.ramp(param, value, smooth?)   param: index or id; smooth: M.SMOOTH name (default song.perform.smooth)
//   M.stutter(on, len?, mix?)       hold: on true, let go: on false
//   M.paramIndex(id) or (t, key)    a parameter's index: 't2_cutoff', or (1, 'CUTOFF'); (-1, 'MASTER') for the master's (model.js)
//   track.decay                     the DECAY macro (0..100, 50 as written): host parameter T<n> DECAY
// Tracks (1..16; clips, scenes and the selected track follow)
//   M.addTrack(o?) -> index         M.removeTrack(i)   M.duplicateTrack(i) -> index   M.moveTrack(from, to)
// Mangles
//   M.bake(t, p, replace?) -> {len, notes}   replace: write it into the pattern (and the track's mangles off)
//   GROOVE mangles: p.genre names a Stellate genre; the bridge writes its drum lanes into p.lanes when it sends the song
// Capture and samples
//   M.startResample(track, bars)  M.finishResample()  M.grabTape(back, len)  M.tapeEnvelope(cols)
//   M.chop(si, how)  M.slicesToKit(t, si)  M.importSample(arrayBuffer, name)  M.getSample(i)  M.samples
// The library and files
//   M.files.listSongs()  .saveSong(name, png)  .loadSong(name)  .deleteSong(name)
//   M.files.listPresets(kind)  .savePreset(kind, name, json)  .deletePreset(kind, name)
//   M.files.exportFile(name, base64, mime)  .importFile(exts)
//   M.enableMidi()         a browser only: Web MIDI keyboards play the selected track (the plugin gets MIDI from the host)
// =========================================================================================
(function () {
'use strict';
const juce = window.__JUCE__ && window.__JUCE__.backend;
const web = !juce && window.S88Web;
if (!juce && !web) return;
/** @type {S88Model} */
const M = window.S88;
M.plugin = !!juce;
M.backend = juce ? 'juce' : 'web';

// ------------------------------------------------------------------ calling native
/** @type {EngineCall} */
let call;
if (juce) {
  const calls = new Map();
  let nextId = 1e9; // clear of the ids JUCE's own frontend module uses
  juce.addEventListener('__juce__complete', (/** @type {{ promiseId: number, result: any }} */ { promiseId, result }) => {
    const done = calls.get(promiseId);
    if (done) { calls.delete(promiseId); done(result); }
  });
  call = (cmd, ...args) => new Promise(resolve => {
    const id = nextId++;
    calls.set(id, resolve);
    juce.emitEvent('__juce__invoke', { name: 's88', params: [cmd, ...args], resultId: id });
  });
} else call = web.call;
/** @type {(name: string, fn: (e: any) => void) => void} */
const onEvent = (name, fn) => (juce || web).addEventListener(name, fn);
M.call = call;
// the system's clipboard and the keyboard: in the plugin JUCE's (SystemClipboard; the editor grabs the keyboard's focus
// from the host while a field is open, as hosts keep keys for themselves), in the native machine SDL's (its host.js)
M.clipboard = juce ? { write: s => call('clipboardSet', String(s)), read: () => call('clipboardGet') } : web.clipboard || null;
M.keyFocus = juce ? on => call('keyFocus', !!on) : web.keyFocus || null;

// ------------------------------------------------------------------ the song
/** @type {ReturnType<typeof setTimeout> | null} */
let commitTimer = null;
let lastCommit = 0, songVersion = -1, samplesVersion = -1;
// GROOVE mangles name a genre; the engine plays its drum lanes, written into p.lanes from the Stellate genres as the
// song is sent (never into the song itself: the screen's song changes only by its ops)
/** @type {Map<string, string | null>} */
const lanesCache = new Map();
/** a GROOVE's genre's drum lanes, as text @param {string} name @returns {string | null | undefined} */
function lanesOf(name) {
  const B = M.band; if (!B || !B.genre || !name) return null;
  if (!lanesCache.has(name)) { const g = B.genre(name); lanesCache.set(name, g && g.drums ? (typeof g.drums === 'string' ? g.drums : Object.entries(g.drums).map(([L, steps]) => L + steps).join('')) : null); }
  return lanesCache.get(name);
}
/** @type {(k: string, v: any) => any} */
const withGrooves = (k, v) => {
  if (v && v.type === 'GROOVE' && v.p && typeof v.p === 'object' && !Array.isArray(v)) { const name = v.p.genre || v.p.text, lanes = lanesOf(name); if (lanes) return Object.assign({}, v, { p: Object.assign({}, v.p, { lanes, lanesOf: name }) }); }
  return v;
};
// the song as the engine reads it (version 3)
M.songForEngine = () => JSON.stringify(M.song, withGrooves);
// what the engine has: the song as last sent (a copy), so an edit to patches alone goes as setValues, its changed values
// ([path, value] pairs: a slider on SOUND, TABLE or MOD), not the whole song: the browser's engine reads a song in its
// audio thread, and a whole song every 50 ms of a drag was heard as glitches. The video's values (section 43) go so too:
// the engine keeps them in its copy and reads nothing else again (a VIDEO fader's drag chopped the music)
/** @type {any} */
let sent = null;
/** @type {(a: any, b: any) => [(string | number)[], any][] | null} */
const patchEdits = (a, b) => {
  if (!sent || !a || !b || a.v < 3 || !Array.isArray(a.tracks) || !Array.isArray(b.tracks) || a.tracks.length !== b.tracks.length) return null;
  /** @type {[(string | number)[], any][]} */
  const out = [];
  /** @type {(x: any, y: any, path: (string | number)[], inPatch: boolean) => boolean} */
  const walk = (x, y, path, inPatch) => {
    if (out.length > 64) return false;
    if (x === y) return true;
    // a track's pattern now (cur) as the screen copied it from the engine: the engine has it already (a whole song
    // sent back for it was 9 ms on the audio thread, on every page change while playing)
    if (path.length === 3 && path[0] === 'tracks' && path[2] === 'cur' && M.status && Array.isArray(M.status.cur) && M.status.cur[+path[1]] === y) return true;
    const tx = typeof x, ty = typeof y;
    if (x === null || y === null || tx !== 'object' || ty !== 'object') {
      if (tx === 'number' && ty === 'number' || tx === 'string' && ty === 'string' || tx === 'boolean' && ty === 'boolean') { if (!inPatch) return false; out.push([path.slice(), y]); return true; }
      return false;
    }
    if (Array.isArray(x) !== Array.isArray(y)) return false;
    if (Array.isArray(x)) { if (x.length !== y.length) return false; for (let i = 0; i < x.length; ++i) { path.push(i); const ok = walk(x[i], y[i], path, inPatch); path.pop(); if (!ok) return false; } return true; }
    const kx = Object.keys(x), ky = Object.keys(y);
    if (kx.length !== ky.length) return false;
    for (const k of ky) {
      if (!(k in x)) return false;
      path.push(k);
      const ok = walk(x[k], y[k], path, inPatch || (path.length === 1 && k === 'video') || (path.length === 3 && path[0] === 'tracks' && (k === 'patch' || k === 'kit')));
      path.pop();
      if (!ok) return false;
    }
    return true;
  };
  return walk(a, b, [], false) && out.length <= 64 ? out : null;
};
const sendSong = () => {
  commitTimer = null; lastCommit = performance.now();
  // a whole song in while it plays (COMPOSE's MIX IN, its UNDO): the engine takes it at the next bar, the place kept
  const atBar = M.replaceAtBar; M.replaceAtBar = false;
  const edits = atBar ? null : patchEdits(sent, M.song);
  if (edits && !edits.length) return;
  if (edits) { Promise.resolve(call('setValues', edits)).then(ok => { if (ok === false || ok === 'false') { sent = null; M.commit(); } }); for (const [path, v] of edits) { let o = sent; for (let i = 0; i < path.length - 1; ++i) o = o[path[i]]; o[path[path.length - 1]] = v; } return; }
  const text = M.songForEngine();
  call(atBar ? 'replaceSong' : 'setSong', text);
  sent = M.song && (M.song.v || 0) >= 3 ? JSON.parse(JSON.stringify(M.song)) : null;
};
// the next song sent goes in at the next bar while playing (replaceSong), not at once (setSong)
M.replaceAtBar = false;
M.replaceSoon = () => { M.replaceAtBar = true; };
M.flush = () => { if (commitTimer) { clearTimeout(commitTimer); sendSong(); } };
M.commit = () => {
  if (commitTimer) return;
  const wait = Math.max(0, 50 - (performance.now() - lastCommit));
  commitTimer = setTimeout(sendSong, wait);
};
const loadSong = M.loadSong, newSong = M.newSong;
M.loadSong = json => { loadSong(json); M.commit(); };
M.newSong = () => { newSong(); M.commit(); return M.song; };
M.songJSON = () => JSON.stringify(M.song);
// the engine's song (recorded notes, slices to a kit): to the screen's kernel as ops when it is there
/** @param {string} [why] */
async function fetchSong(why) {
  const json = await call('getSong');
  if (M.onEngineSong && M.song) { M.onEngineSong(typeof json === 'string' ? JSON.parse(json) : json, why); return; }
  loadSong(json);
  M.onSongChanged && M.onSongChanged(M.song);
}

// ------------------------------------------------------------------ live state
const MAXT = M.MAX_TRACKS || 16;
M.meters = new Float32Array(MAXT + 1);
M.masterMeter = 0;
M.masterLR = [0, 0]; // the master's left and right peaks (the master meter is the louder)
M.mts = '';
M.activity = Array.from({ length: MAXT }, () => new Float32Array(8));
M.pool = new Int32Array(MAXT);
M.playSteps = new Int32Array(MAXT).fill(-1);
M.POOL = 128;
M.speechNow = { f1: 500, f2: 1500, k: '', t: -1, word: '', area: [], velum: 0, voice: 0 }; // (area: the singer's tract now, 14.4)
M.singer = 0; M.glfo = 0;
M.trackState = Array.from({ length: MAXT }, () => ({ k: 0, pass: 0, queued: -1 }));
M.voices = []; // the voices live in the engine; see activity and pool
M.rec = null;
M.scenePending = -1;
M.stutterOn = false;
M.tablePos = Array.from({ length: MAXT }, () => null);
M.eqNow = Array.from({ length: MAXT }, () => null);
M.playPos = Array.from({ length: MAXT }, () => null);
M.drvRow = Array.from({ length: MAXT }, () => null); // the music driver (sections 24, 38): [arp, wave, pulse, filter row, pad, ticks, wave, width] its newest voice plays, or null
M.tape = { buf: null, pos: 0, len: 0, envelope: new Float32Array(256), secs: 0 };
M.status = null;
/** @type {{ playing: boolean, mode: string, rec: boolean, metro: boolean, quant: number, posSteps: number, bar: number, bpm: number, [k: string]: any }} */
const T = { playing: false, mode: 'PATTERN', rec: false, metro: false, quant: 100, posSteps: 0, bar: 0, bpm: 120 };
M.transport = /** @type {Transport} */ ({});
for (const k of ['playing', 'posSteps', 'bar', 'bpm']) Object.defineProperty(M.transport, k, { get: () => T[k], enumerable: true });
for (const k of ['mode', 'rec', 'metro', 'quant'])
  Object.defineProperty(M.transport, k, { get: () => T[k], set: v => { T[k] = v; call('transport', { [k]: v }); }, enumerable: true });
let fill = false, modWheel = 0;
Object.defineProperty(M, 'fill', { get: () => fill, set: v => { fill = !!v; call('fill', fill); } });
Object.defineProperty(M, 'modWheel', { get: () => modWheel, set: v => { modWheel = v; call('modWheel', v); } });
// MONO (section 35): a listen on the master, the engine's (never in the song: a mono check is not a mix)
let monoMon = false;
Object.defineProperty(M, 'monoMonitor', { get: () => monoMon, set: v => { monoMon = !!v; call('monitor', { mono: monoMon ? 1 : 0 }); } });

// where a host parameter lives in the song, as a path (a drum track's patch-level ones are its patch's, as paramSet has it)
/** @type {(s: Song, i: number) => (string | number)[]} */
const paramPath = (s, i) => { const q = M.PARAMS[i]; return (q.track != null ? ['tracks', q.track] : []).concat(q.at); };
/** @param {number[] | undefined} p */
function applyParams(p) { // host automation and perform ramps: ops for the screen's kernel (no undo step), or in place
  const s = M.song; if (!s || !p) return;
  /** @type {EngineOp[]} */
  const ops = [];
  for (let i = 0; i < p.length && i < M.NUM_PARAMS; ++i) {
    const q = M.PARAMS[i];
    if (q.track != null && !s.tracks[q.track]) continue;
    if (M.paramGet(s, i) === p[i]) continue;
    const path = paramPath(s, i); let o = /** @type {any} */ (s), ok = true;
    for (let k = 0; k < path.length - 1; ++k) { o = o == null ? null : o[path[k]]; if (o == null || typeof o !== 'object') { ok = false; break; } }
    if (ok) ops.push({ op: 'set', path, value: p[i] });
  }
  if (!ops.length) return;
  if (M.onEngineOps) M.onEngineOps(ops); else for (const op of ops) { let o = /** @type {any} */ (s); for (let k = 0; k < op.path.length - 1; ++k) o = o[op.path[k]]; o[op.path[op.path.length - 1]] = op.value; }
}

/** @param {string | EngineStatus} raw */
function onStatus(raw) {
  /** @type {EngineStatus} */
  const st = typeof raw === 'string' ? JSON.parse(raw) : raw;
  M.status = st;
  const n = st.tracks || 8;
  M.meters.fill(0);
  for (let t = 0; t < n; ++t) M.meters[t] = st.meters[t];
  M.meters[MAXT] = M.masterMeter = st.meters[n];
  M.mts = st.mts || '';
  M.masterLR[0] = st.masterLR ? st.masterLR[0] : M.masterMeter; M.masterLR[1] = st.masterLR ? st.masterLR[1] : M.masterMeter;
  st.activity.forEach((a, t) => M.activity[t].set(a));
  M.pool.fill(0);
  st.pool.forEach((v, t) => { M.pool[t] = v; });
  Object.assign(T, st.transport);
  fill = st.fill;
  Object.assign(M.speechNow, st.speechNow);
  M.singer = Math.max(0, Math.min(1, (st.speechNow.f1 - 250) / 500)) * 2 - 1;
  // where each track's pattern is (not the song's: M.playSteps), and the pattern the engine plays (the song's, as an op)
  for (let t = 0; t < MAXT; ++t) M.playSteps[t] = t < n && st.playStep[t] >= 0 ? st.playStep[t] : -1;
  if (M.song) {
    /** @type {EngineOp[]} */
    const ops = [];
    M.song.tracks.forEach((tr, t) => { if (t < n && st.cur[t] !== tr.cur && tr.patterns[st.cur[t]]) ops.push({ op: 'set', path: ['tracks', t, 'cur'], value: st.cur[t] }); });
    if (ops.length) { if (M.onEngineOps) M.onEngineOps(ops); else ops.forEach(op => { M.song.tracks[+op.path[1]].cur = op.value; }); }
  }
  st.queued.forEach((q, t) => { M.trackState[t].queued = q; });
  for (let t = 0; t < MAXT; ++t) M.trackState[t].pass = st.playPass && t < n ? st.playPass[t] || 0 : 0; // (the pass a SUB counts: section 19)
  for (let t = 0; t < MAXT; ++t) M.tablePos[t] = st.tablePos && t < n ? st.tablePos[t] : null;
  for (let t = 0; t < MAXT; ++t) M.eqNow[t] = st.eq && t < n ? st.eq[t] : null;
  for (let t = 0; t < MAXT; ++t) M.playPos[t] = st.playPos && t < n ? st.playPos[t] : null;
  for (let t = 0; t < MAXT; ++t) M.drvRow[t] = st.drvRow && t < n ? st.drvRow[t] : null;
  M.scenePending = st.scenePending;
  M.stutterOn = !!st.stutter;
  M.rec = st.resample ? { armed: st.resample === 1, on: st.resample === 2 } : null;
  if (st.tape) { M.tape.envelope = Float32Array.from(st.tape); M.tape.secs = st.tapeSecs || 0; M.tape.len = Math.round(M.tape.secs * M.sampleRate()); }
  applyParams(st.params);
  if (songVersion >= 0 && st.songVersion !== songVersion) fetchSong('RECORDED').then(() => { M.onRecord && M.onRecord(); });
  songVersion = st.songVersion;
  if (st.cube) Object.assign(M.cubeJob, st.cube);
  if (st.audioRec) { Object.assign(M.audioRec, st.audioRec); if (st.audioRec.media !== mediaVersion) { mediaVersion = st.audioRec.media; refreshTakes(); } }
  if (samplesVersion >= 0 && st.samplesVersion !== samplesVersion) refreshSamples();
  samplesVersion = st.samplesVersion;
  M.onStatus && M.onStatus(st);
}
onEvent('s88status', onStatus);

// ------------------------------------------------------------------ the AUDIO track (docs/STELLATE88.md section 44)
// The takes are the engine's, by id (its media store); the screen keeps their list (audioList) and asks for pictures.
//   M.audioRec   the recorder, as the status says it: {state 0 off, 1 counting in, 2 recording; track, in, frames,
//                input (the input's peak), armed, media (the store's version)}
//   M.takes      [{id, kind, name, frames, bytes, rate, bpm, used, loaded}], refreshed when the store changes
//   M.audioPeaks(id, from, to, cols) -> [lo, hi, ...]; M.audioEdit(id, op, from, to, opts) -> the new take's id (-1)
//   M.audioImport(b64, name) -> id (-1); M.audioRecord(t, inBar, outBar, countBars); M.audioRecStop()
//   M.audioInput(on): the browser's microphone (the plugin's input is the host's); M.audioGc(ids)
//   M.audioOut(ids) -> [{id, kind, name, bpm, pts, dims, pcm}] (a song file's); M.audioIn(list) -> {old id: new id}
M.audioRec = { state: 0, track: -1, in: 0, frames: 0, input: 0, armed: false, media: -1 };
M.takes = [];
let mediaVersion = -1;
async function refreshTakes() { const l = await call('audioList'); M.takes = Array.isArray(l) ? l : []; M.onTakes && M.onTakes(); }
M.refreshTakes = refreshTakes;
M.audioPeaks = (id, from, to, cols) => call('audioPeaks', id, from, to, cols);
M.audioImport = (b64, name) => call('audioImport', b64, name || 'TAKE');
M.audioEdit = (id, op, from, to, opts) => { M.flush(); return call('audioEdit', id, op, from, to, opts || {}); };
M.audioRecord = (t, inBar, outBar, count) => { M.flush(); return call('audioRecord', t, inBar, outBar == null ? -1 : outBar, count == null ? 1 : count); };
M.audioRecStop = () => call('audioRecStop');
M.audioInput = on => web && web.call ? call('audioInput', !!on) : Promise.resolve(true);
M.audioGc = ids => call('audioGc', ids || []);
// RESAMPLE TO CUBE (section 46): M.cubeJob as the status says it; M.audioCube(t, name) -> the cube's id when it is done
// (-1: refused or no room), asking until it is: each ask renders a slice too (paced by the engine's answer: the browser's
// worklet answers between its blocks), so it goes on where nothing calls idle()
M.cubeJob = { state: 0, done: 0, id: 0 };
M.audioCube = async (t, name) => {
  M.flush();
  if (!(await call('audioCube', t, name || ''))) return -1;
  for (let i = 0; i < 200000; ++i) {
    const st = await call('audioCubeStatus');
    if (st && typeof st === 'object') { Object.assign(M.cubeJob, st); if (st.state === 0) { await refreshTakes(); return st.id > 0 ? st.id : -1; } }
  }
  return -1;
};
M.audioCubeCancel = () => call('audioCubeCancel');
M.audioCubeTake = async (id, from, to, name) => { const c = await call('audioCubeTake', id, from, to, name || ''); await refreshTakes(); return c; };
M.audioCubePicture = id => call('audioCubePicture', id);
M.audioOut = async ids => {
  const out = [];
  for (const id of ids) {
    const t = M.takes.find(x => x.id === id), pcm = await call('audioPcm', id); if (!t || !pcm) continue;
    out.push(Object.assign({ id, kind: t.kind, name: t.name, pcm }, t.bpm ? { bpm: t.bpm } : {}, t.kind === 'CUBE' ? { pts: t.pts, dims: t.dims } : {}));
  }
  return out;
};
M.audioIn = async list => {
  /** @type {Record<number, number>} */
  const map = {};
  for (const m of list || []) { if (!m || !m.pcm) continue; const id = await call('audioPut', 0, { kind: m.kind, name: m.name, bpm: m.bpm, pts: m.pts, dims: m.dims }, m.pcm); if (id > 0) map[m.id] = id; }
  await refreshTakes();
  return map;
};

// ------------------------------------------------------------------ samples
/** @type {(b64: string) => ArrayBuffer} */
const fromBase64 = b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; ++i) u[i] = s.charCodeAt(i); return u.buffer; };
/** @type {(buf: ArrayBuffer | ArrayLike<number>) => string} */
const toBase64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, /** @type {any} */ (u.subarray(i, i + 0x8000))); return btoa(s); };
M.toBase64 = toBase64; M.fromBase64 = fromBase64;
M.getSample = async i => {
  const r = await call('getSample', i); if (!r) return null;
  const pcm = new Int16Array(fromBase64(r.pcm));
  return { ...r, data: Float32Array.from(pcm, v => v / 32767) };
};
let lastSampleCount = 0;
async function refreshSamples() { // the library comes from samples.json/wav; samples made on the machine from getSample
  const list = await call('getSamples');
  for (const m of list) {
    const have = M.samples[m.index];
    if (!have || (m.user && (!have.user || have.data.length !== m.len))) {
      const s = await M.getSample(m.index);
      M.samples[m.index] = { name: s.name, group: s.group, vel: s.vel, rr: s.rr, cat: s.cat, data: s.data, rate: s.rate, root: s.root, loop: s.loop, slices: s.slices, user: s.user,
        lo: s.lo, hi: s.hi, tune: s.tune, loopEnd: s.loopEnd };
    } else have.slices = m.slices;
  }
  M.samples.length = list.length;
  if (lastSampleCount && list.length > lastSampleCount && list[list.length - 1].user) M.lastBounce = list.length - 1;
  lastSampleCount = list.length;
  M.onSamplesChanged && M.onSamplesChanged();
}

// ------------------------------------------------------------------ transport and notes
M.started = () => M.plugin || !web.context() || web.context().state === 'running';
M.start = () => { if (web) web.start(); return true; };
let rate = 48000;
M.sampleRate = () => rate;
M.stepSamples = () => M.sampleRate() * 60 / (T.bpm || M.song.bpm || 120) / 4;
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
M.enableMidi = () => (web ? web.enableMidi() : Promise.resolve(false));
M.queuePattern = (t, p) => {
  if (!T.playing) { M.song.tracks[t].cur = p; M.commit(); }
  return call('queuePattern', t, p);
};

// ------------------------------------------------------------------ scenes and perform
M.launchScene = i => { // song v3: by id or index; the engine plays the scene from the bar and loops it
  const s = M.song, idx = typeof i === 'string' ? (s.scenes || []).findIndex(x => x.id === i) : i, sc = (s.scenes || [])[idx]; if (!sc) return;
  M.flush(); // edits first, so the engine has the scene
  const v2 = /** @type {Scene & { on?: number[] }} */ (sc);
  if (v2.on) v2.on.forEach((on, t) => { if (s.tracks[t] && on != null) s.tracks[t].mute = on ? 0 : 1; }); // (a version 2 scene)
  if (!T.playing) (sc.pats || []).forEach((p, t) => { if (s.tracks[t] && p != null && p >= 0 && s.tracks[t].patterns[p]) s.tracks[t].cur = p; });
  s.curScene = idx;
  T.mode = 'PATTERN';
  return call('launchScene', sc.id != null ? sc.id : i);
};
M.locate = x => { T.mode = 'SONG'; return call('locate', x); };
M.loopScene = on => { T.mode = on ? 'PATTERN' : 'SONG'; return call('loopScene', !!on); };
M.motion = (param, points, play = 'ONCE') => call('motion', param, points, play);
M.motionStop = param => call('motionStop', param == null ? -1 : param);
M.render = async (t, p, bars = 0) => { M.flush(); return call('render', t, p, bars); };
// (Paul, 2026-12-09: the model's mix, as it was, not each sound measured by playing it: measure 0 unless asked)
M.smartMix = async (opts = {}) => { M.flush(); return call('smartMix', Object.assign({ measure: 0 }, opts)); }; // (the edits first: it reads the song the engine has)
M.spell = (chord, prev, low) => call('spell', chord, prev || [], low == null ? 48 : low);
M.captureScene = () => {
  const s = /** @type {AnyVersionSong} */ (M.song);
  const name = window.S88Names ? window.S88Names.nameFor(s, /** @type {number[]} */ (s.tracks.map(t => t.mute ? -1 : t.cur))) : 'SCENE ' + (s.scenes.length + 1); // (named for what it does: os/doc/names.js)
  s.scenes.push(/** @type {V2Scene} */ ({ name, pats: s.tracks.map(t => t.cur), on: s.tracks.map(t => t.mute ? 0 : 1) }));
  M.commit();
};
M.ramp = (param, value, smooth) => call('ramp', param, value, smooth == null ? (M.song.perform && M.song.perform.smooth) || 'STEP' : smooth);
M.remix = (mode, opts) => call('remix', mode == null ? ((M.song.remix && M.song.remix.mode) || 'STUTTER') : mode, opts || {});
M.remixStop = now => call('remixStop', !!now);
M.stutter = (on, len, mix) => call('stutter', !!on, len == null ? ((M.song.perform && M.song.perform.stutterLen) | 0) || 2 : len, mix == null ? 100 : mix);
// a recorded perform gesture: the engine makes the op writing the lane; the screen's kernel applies it (M.applyOp), or, without
// one, it is applied here (set or splice at its path) and committed
M.recordLane = async (t, p, dst, vals, play = 'LOOP') => {
  const op = await call('recordLane', t, p, dst, vals, play);
  if (!op || !op.op) return null;
  if (M.applyOp) M.applyOp(op);
  else {
    /** @type {any} */
    let o = M.song; for (const k of op.path.slice(0, -1)) o = o[k];
    const last = op.path[op.path.length - 1];
    if (op.op === 'set') o[last] = op.value; else { if (!o[last]) o[last] = []; o[last].splice(op.at, op.n, ...op.items); }
    M.commit();
  }
  return op;
};
M.updateFx = () => M.commit();
M.applyLevels = () => M.commit();

// ------------------------------------------------------------------ tracks: 1..16, and what points at them
let selected = 0;
/** @param {(t: number) => number} map */
const fixRefs = map => { // map(old index) -> new index, or -1 when it's gone
  const s = /** @type {AnyVersionSong} */ (M.song);
  if (s.clips) s.clips = s.clips.filter(c => map(c.t) >= 0).map(c => ({ ...c, t: map(c.t) })); // (version 2)
  const v3 = (s.v || 0) >= 3;
  (s.scenes || []).forEach(sc => {
    for (const k of ['pats', 'on', 'padMute']) {
      if ((k === 'on' || k === 'padMute') && !sc[k]) continue; // (version 3: a rest is pats -1; padMute: the pads a scene drops)
      const old = /** @type {number[]} */ (sc[k] || []), out = /** @type {number[]} */ ([]);
      old.forEach((v, t) => { const n = map(t); if (n >= 0) out[n] = v; });
      for (let i = 0; i < out.length; ++i) if (out[i] === undefined) out[i] = k === 'pats' ? (v3 ? -1 : 0) : k === 'padMute' ? 0 : 1;
      sc[k] = out;
    }
  });
  const ns = map(selected);
  selected = ns >= 0 ? ns : Math.max(0, Math.min(selected, s.tracks.length - 1));
  M.select(selected);
};
M.select = t => { selected = t; return call('select', t); };
M.addTrack = o => {
  const s = /** @type {AnyVersionSong} */ (M.song); if (s.tracks.length >= MAXT) return -1;
  const i = s.tracks.length;
  s.tracks.push(M.newTrack(i, o));
  s.tracks[i].midiCh = Math.min(16, i + 1);
  M.commit();
  return i;
};
M.removeTrack = i => {
  const s = /** @type {AnyVersionSong} */ (M.song); if (s.tracks.length <= 1 || !s.tracks[i]) return false;
  s.tracks.splice(i, 1);
  fixRefs(t => (t === i ? -1 : t > i ? t - 1 : t));
  M.commit();
  return true;
};
M.duplicateTrack = i => {
  const s = /** @type {AnyVersionSong} */ (M.song); if (s.tracks.length >= MAXT || !s.tracks[i]) return -1;
  const copy = JSON.parse(JSON.stringify(s.tracks[i]));
  copy.name = (copy.name + ' 2').slice(0, 14);
  s.tracks.splice(i + 1, 0, copy);
  // the copy plays where the original does, in the arranger and in the scenes
  const clips = (s.clips || []).filter(c => c.t === i).map(c => ({ ...c }));
  fixRefs(t => (t > i ? t + 1 : t));
  const sclips = s.clips; if (sclips) clips.forEach(c => sclips.push({ ...c, t: i + 1 }));
  s.scenes.forEach(sc => { if (sc.pats) sc.pats[i + 1] = sc.pats[i]; if (sc.on) sc.on[i + 1] = sc.on[i]; });
  M.commit();
  return i + 1;
};
M.moveTrack = (from, to) => {
  const s = /** @type {AnyVersionSong} */ (M.song), n = s.tracks.length;
  if (from < 0 || from >= n || to < 0 || to >= n || from === to) return false;
  const [tr] = s.tracks.splice(from, 1);
  s.tracks.splice(to, 0, tr);
  fixRefs(t => {
    if (t === from) return to;
    if (from < to && t > from && t <= to) return t - 1;
    if (to < from && t >= to && t < from) return t + 1;
    return t;
  });
  M.commit();
  return true;
};

// ------------------------------------------------------------------ mangles: bake (the old name: song v3 has render, and no write-back)
M.bake = async (t, p, replace) => {
  M.flush();
  const notes = await call('bake', t, p);
  if (!Array.isArray(notes)) return null;
  const pl = M.song.tracks[t].patterns[p].len, last = notes.reduce((a, n) => Math.max(a, n.s + 1), 0);
  const r = { notes, len: Math.min(64, Math.max(pl, last > pl ? Math.ceil(last / 16) * 16 : pl)) };
  if (replace) {
    const pat = /** @type {any} */ (M.song.tracks[t].patterns[p]); // (version 2's lane)
    pat.notes = r.notes.map(M.note);
    if (r.len !== pat.len) { pat.len = r.len; const v = pat.lane.vals; pat.lane.vals = Array.from({ length: r.len }, (_, k) => v[k % v.length] == null ? -1 : v[k % v.length]); }
    /** @type {any} */ (M.song.tracks[t]).mangles.forEach((/** @type {{ on: number }} */ m) => { m.on = 0; });
    M.commit();
  }
  return r;
};

// ------------------------------------------------------------------ capture
M.startResample = (track = -1, bars = 2) => call('startResample', track, bars);
M.finishResample = () => call('finishResample');
M.grabTape = (secsBack, secsLen) => call('grabTape', secsBack, secsLen);
M.tapeEnvelope = cols => { // the 256 peaks the engine sends, resampled to cols
  const e = M.tape.envelope, out = new Float32Array(cols);
  for (let c = 0; c < cols; ++c) { const a = Math.floor(c * 256 / cols), b = Math.max(a + 1, Math.floor((c + 1) * 256 / cols)); for (let i = a; i < b; ++i) out[c] = Math.max(out[c], e[i]); }
  return out;
};
M.chop = async (si, how, bpm, n) => { const sl = await call('chop', si, how, bpm, n); if (M.samples[si]) M.samples[si].slices = sl; return sl; };
M.slicesToKit = async (t, si) => { M.flush(); const ok = await call('slicesToKit', t, si); if (ok) await fetchSong('SLICES TO KIT'); return ok; };
M.importSample = async (arrayBuffer, name, quiet) => { const i = await call('importSample', toBase64(arrayBuffer), name); if (i >= 0 && !quiet) await refreshSamples(); return i; };
// an imported sample made a zone of an instrument (ui/os/instrument.js): {group, root, lo, hi, vel, rr, tune, loop, peak}
M.sampleZone = async (i, o, quiet) => { const ok = await call('sampleZone', i, o); if (ok) { M.samples[i] = /** @type {any} */ (null); /* (fetched again below) */ if (!quiet) await refreshSamples(); } return ok; };
M.refreshSamples = () => refreshSamples();

// ------------------------------------------------------------------ the library and files
M.files = {
  listSongs: () => call('listSongs'),
  saveSong: (name, png) => call('saveSong', name, png),
  loadSong: name => call('loadSong', name),
  deleteSong: name => call('deleteSong', name),
  listPresets: kind => call('listPresets', kind),
  savePreset: (kind, name, json) => call('savePreset', kind, name, typeof json === 'string' ? json : JSON.stringify(json)),
  deletePreset: (kind, name) => call('deletePreset', kind, name),
  exportFile: (name, base64, mime) => call('exportFile', name, base64, mime),
  importFile: exts => call('importFile', exts || []),
};

// ------------------------------------------------------------------ start
// (each step written to the start-up log, ui/model.js's S88Boot: the start-up screen shows it as it happens)
M.ready = (async () => {
  const B = window.S88Boot, native = !!(web && web.native);
  // the plugin's engine and the native machine's are there already (the host built them): attached when they answer
  // (the native machine's audio output is its own line, the Snd88's: src/machine/Stellate88.cpp)
  if (juce || native) B.begin('engine', 'ENGINE', { icon: 'bt:engine' });
  if (juce) B.begin('audio', 'AUDIO OUT', { icon: 'bt:audio' });
  const [settings] = await Promise.all([call('settings'), M.loadLibrary()]);
  if (!settings || typeof settings !== 'object') throw new Error('the engine did not answer');
  if (juce || native) B.done('engine', (juce ? 'PLUGIN, ' + String(settings.wrapper || 'HOST').toUpperCase() : 'NATIVE') + ', ATTACHED');
  if (juce) B.done('audio', 'THE HOST' + (settings.sampleRate > 0 ? ', ' + (settings.sampleRate | 0) + ' HZ' : ''), { rate: settings.sampleRate | 0 });
  // the sound chips answered (the engine's settings): how many ISD-88s it holds, the DSP-88's effects, the MXA-88
  B.note('isd', 'ISD-88 x' + (settings.maxTracks || M.MAX_TRACKS), (M.OPTYPES.length - 1) + ' OPERATOR KINDS', { icon: 'bt:isd' });
  B.note('dsp', 'DSP-88', (M.FX_TYPES.length - 1) + ' EFFECTS, ' + (M.INSERT_TYPES.length - 1) + ' INSERTS', { icon: 'bt:dsp' });
  B.note('mxa', 'MXA-88', 'MIX AND MASTER', { icon: 'bt:mxa' });
  T.mode = settings.mode; T.rec = settings.rec; T.metro = settings.metro; T.quant = settings.quant;
  if (settings.sampleRate) rate = settings.sampleRate;
  selected = settings.selected | 0;
  M.pluginSettings = settings;
  if ((settings.songVersion | 0) < 4) B.fail('song', 'the engine reads songs of version ' + (settings.songVersion | 0) + ', the screen writes version 4', 'update the plugin');
  await fetchSong();
  await refreshSamples();
  M.libraryLoaded = true;
  return M;
})();
})();
