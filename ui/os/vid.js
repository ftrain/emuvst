// STELLATE 88: the VSE-88, the video chip, on the screen (docs/STELLATE88.md 43). Its own WebAssembly module
// (ui/vse88.js + ui/vse88.wasm, wasm/build_vse88.sh), apart from the sound engine's: the screen runs it beside the
// audio, never inside it. This file is the chip's driver: the song's video (song.video, track.vid), the chip loaded on
// first use, ticked by the clock at its frame rate whenever the song plays (or VID is drawn), its parameters from the
// song each tick, and what the tracks sent to it do, followed from the engine's status a frame late (43.4, 43.8): the
// notes their patterns play (moved by the chord track when they follow it), the syllables they sing, their level; the
// cues (the video lane), the master, the karaoke lines and the clips. The VID page (views/v-vid.js) draws it.
// Defines V.vid.
(function () {
'use strict';
const M = window.S88, V = window.S88V, O = window.S88Ops, L = window.S88L, U = V.U, St = window.S88State, P64 = window.S88PNG;
const vid = V.vid = /** @type {any} */ ({});

// ======================================================================= the song's video (spec 43.5, 43.8)
vid.GENS = ['BARS', 'PLASMA', 'CYCLE', 'TUNNEL', 'STARS', 'NOISE', 'CUBE', 'WORDS', 'CLIP', 'GRID', 'SWOOP', 'GLOBE', 'FLARE', 'LASER'];
// WORDS's type (43.10): the font from the chip's type ROM (the first four) or TYPE CARTRIDGE 1 (43.13: the next
// eight), and its look. A song keeps the face by name, so it says which cartridge it needs.
vid.FONTS = ['SANS', 'WIDE', 'SERIF', 'PIXEL', 'NEWS', 'ROUND', 'SCRIPT', 'TECHNO', 'SLAB', 'TERMINAL', 'SPORT', 'STENCIL'];
vid.CART = { name: 'TYPE CARTRIDGE 1', first: 4 };
vid.isCartFace = f => vid.FONTS.indexOf(f) >= vid.CART.first;
// the cartridge in the card's slot: the machine's, not the song's (kept on this machine; in, at first)
let cartIn = (() => { try { return typeof localStorage === 'undefined' || localStorage.getItem('s88.vse.cart') !== '0'; } catch (e) { return true; } })();
vid.cartIn = () => cartIn;
vid.setCart = on => { cartIn = !!on; try { if (typeof localStorage !== 'undefined') localStorage.setItem('s88.vse.cart', cartIn ? '1' : '0'); } catch (e) { /* (kept for this run) */ } };
// the cartridge faces a song's WORDS use while the cartridge is out (drawn as SANS)
vid.cartMissing = s => { if (cartIn) return []; const out = []; for (let i = 0; i < 4; ++i) { const c = vid.chan(s, i); if (c.gen === 'WORDS' && vid.isCartFace(c.font) && out.indexOf(c.font) < 0) out.push(c.font); } return out; };
vid.LOOKS = ['CHROME', 'AIRBRUSH', 'NEON', 'SOLID'];
vid.BLENDS = ['ADD', 'MULTIPLY', 'SCREEN', 'DIFFERENCE', 'KEY'];
vid.FPS = [30, 25];
vid.TRIGS = ['NOTES', 'SYLLABLES'];
vid.CUE_DO = ['CUT IN', 'CUT OUT', 'WIPE IN', 'WIPE OUT'];
// the wipe ROM's 32 ramps (src/vse88/Vse88.cpp wipeAt), by name
vid.WIPES = ['LEFT', 'RIGHT', 'DOWN', 'UP', 'DIAG L', 'DIAG R', 'BOX OUT', 'BOX IN', 'IRIS OUT', 'IRIS IN', 'DIAMOND', 'CLOCK',
  'ANTICLOCK', 'BLINDS', 'BLINDS V', 'CHECKER', 'DOORS OUT', 'DOORS IN', 'SPLIT OUT', 'SPLIT IN', 'DISSOLVE', 'BLOCKS', 'SLANT',
  'CROSS', 'WAVE', 'SPIRAL', 'STAR', 'PINWHEEL', 'TEETH', 'RAIN', 'BANDS', 'BRICKS'];
// PULSE (43.15; it was STROBE, a white flash, which Paul found dangerous): a soft swell of light on the beat, a
// quarter toward white at most, never faster than 3 a second (the photosensitive-epilepsy guideline). An old song's
// STROBE is read as PULSE (its 1/2 BEAT as 1 BEAT).
vid.PULSES = ['OFF', '1 BAR', '2 BEATS', '1 BEAT'];
const PULSE_BEATS = [0, 4, 2, 1];
vid.PULSE_HZ = 3; vid.PULSE_MAX = 64;
// the picture on the screen (SETUP): SHARP (each pixel square), SOFT (smoothed) or TV (smoothed, its lines shown)
vid.SCREENS = ['SHARP', 'SOFT', 'TV'];
vid.W = 320; vid.H = 200; // the picture: 320 x 200, or WIDE 384 x 216 (43.16; set from the chip as it starts)
vid.CW = 320; vid.CH = 200; // a clip's frames: 320 x 200 whatever the picture's size (the chip fills WIDE with them)
vid.CLIP_SLOTS = 8; vid.CLIP_FRAMES = 64; vid.CLIP_RAM = 4096 * 1024; // the clip memory: a card's 4 MB, not video RAM
vid.MAX_CUES = 18;
// a channel as a new song has it: channel 1 a PLASMA at full, the others ready and faded down
vid.defChannel = i => ({ gen: ['PLASMA', 'BARS', 'CYCLE', 'BARS'][i], seed: i + 1, speed: 64, fader: i ? 0 : 255, blend: ['ADD', 'KEY', 'SCREEN', 'ADD'][i],
  mute: 0, solo: 0, env: { on: 0, a: 2, d: 6, s: 200, r: 12 }, x: 0, y: 0, zoom: 256, text: '', font: 'SANS', look: 'CHROME', clip: 0, loopA: 0, loopB: 0, ping: 0, trig: 'NOTES', level: 0, k: [0, 0, 0, 0, 0, 0, 0, 0] });
vid.defMaster = () => ({ trails: 0, echo: 0, echoMix: 128, pulse: 0, depth: 32, scan: 0, screen: 'SHARP' });
vid.defVideo = () => ({ fps: 30, channels: [0, 1, 2, 3].map(vid.defChannel), master: vid.defMaster(), cues: [], clips: [], kara: { on: 0, t: -1, bars: 1 } });
vid.of = s => (s && s.video) || DEF;
const DEF = vid.defVideo();
vid.chan = (s, i) => Object.assign({}, vid.defChannel(i), (vid.of(s).channels || [])[i] || {});
vid.get = (s, i, key) => { const c = vid.chan(s, i); return key.startsWith('env.') ? Object.assign({ on: 0, a: 2, d: 6, s: 200, r: 12 }, c.env)[key.slice(4)] : c[key]; };
vid.master = s => {
  const m = Object.assign(vid.defMaster(), vid.of(s).master || {});
  if (m.strobe != null) { if (!(vid.of(s).master || {}).pulse && m.strobe) m.pulse = Math.min(3, m.strobe | 0); delete m.strobe; } // (an old song's STROBE, as PULSE)
  return m;
};
vid.cues = s => vid.of(s).cues || [];
vid.clips = s => vid.of(s).clips || [];
vid.kara = s => Object.assign({ on: 0, t: -1, bars: 1 }, vid.of(s).kara || {});
// the video as a whole: every part there (an older song's, or none, filled from the defaults)
vid.whole = s => { const v = s.video || {}; return Object.assign(vid.defVideo(), v, { channels: [0, 1, 2, 3].map(k => vid.chan(s, k)), master: vid.master(s), cues: (v.cues || []).slice(), clips: (v.clips || []).slice(), kara: vid.kara(s) }); };
const isWhole = s => { const v = s.video; return !!(v && Array.isArray(v.channels) && v.channels.length === 4 && v.channels.every(c => c && c.env) && v.master && Array.isArray(v.cues) && Array.isArray(v.clips) && v.kara); };
// the ops that set a value of the video (a path under song.video): the video made whole first, if it is not
vid.setOps = (s, path, value) => {
  const ops = [], full = ['video'].concat(path);
  if (!isWhole(s)) ops.push(O.set(['video'], vid.whole(s)));
  if (!O.equal(O.get(s, full), value) || ops.length) ops.push(O.set(full, value));
  return ops;
};
vid.ops = (s, i, key, value) => vid.setOps(s, ['channels', i].concat(key.split('.')), value);
vid.fpsOps = (s, fps) => vid.setOps(s, ['fps'], fps);
vid.masterOps = (s, key, value) => vid.setOps(s, ['master', key], value);
vid.karaOps = (s, key, value) => vid.setOps(s, ['kara', key], value);
// cues: kept in time order (a bar's, then the channel's)
const byTime = (a, b) => a.bar - b.bar || a.ch - b.ch;
// more ops after some: f given the song as those leave it (so a second setOps does not make the video whole again)
vid.then = (s, ops, f) => ops.concat(f(O.applyAll(s, ops)));
// A cue that brings a channel in must be seen (Paul: "CUES don't seem to do anything": the first cue wiped in channel 2,
// whose fader a new song keeps down): a channel some cue brings in, faded down or muted, is brought up with it
vid.showOps = (s, ch) => {
  if (!vid.cues(s).some(c => c.ch === ch && /IN$/.test(c.do))) return [];
  const c = vid.chan(s, ch); let ops = [];
  if ((c.fader | 0) < 32) ops = vid.ops(s, ch, 'fader', 255);
  if (c.mute) ops = vid.then(s, ops, t => vid.ops(t, ch, 'mute', 0));
  if (ops.length && window.S88K && window.S88K.say) window.S88K.say('Channel ' + (ch + 1) + ' up, so its cue shows');
  return ops;
};
vid.cueAddOps = (s, cue) => { if (vid.cues(s).length >= vid.MAX_CUES) return []; const q = Object.assign({ bar: 0, ch: 0, do: 'CUT IN', wipe: 0, beats: 4 }, cue); return vid.then(s, vid.setOps(s, ['cues'], vid.cues(s).concat([q]).sort(byTime)), t => vid.showOps(t, q.ch)); };
vid.cueDelOps = (s, k) => k < 0 || k >= vid.cues(s).length ? [] : vid.setOps(s, ['cues'], vid.cues(s).filter((c, j) => j !== k));
vid.cueSetOps = (s, k, key, value) => {
  if (k < 0 || k >= vid.cues(s).length) return [];
  const q = Object.assign({}, vid.cues(s)[k], { [key]: value });
  return vid.then(s, vid.setOps(s, ['cues'], vid.cues(s).map((c, j) => j === k ? q : c).sort(byTime)), t => vid.showOps(t, q.ch));
};
// the cue each channel is on at step pos (its index in the list; -1 none): the CUES view marks them while playing
vid.cueNow = (s, pos) => { const l = vid.cues(s), out = [-1, -1, -1, -1]; l.forEach((c, k) => { if (c.bar * 16 <= pos) out[c.ch & 3] = k; }); return out; };
vid.clipOps = (s, slot, clip) => { const l = vid.clips(s).slice(); while (l.length <= slot) l.push(null); l[slot] = clip; while (l.length && !l[l.length - 1]) l.pop(); return vid.setOps(s, ['clips'], l); };
// which track's notes a channel follows (track.vid = channel + 1; the first such track); -1 none
vid.fromOf = (s, i) => s.tracks.findIndex(t => (t.vid | 0) === i + 1);
// a track sent to a channel: the channel's other senders let go (one track a channel, as the page shows it)
vid.fromOps = (s, i, t) => {
  const ops = [];
  s.tracks.forEach((tr, k) => { if ((tr.vid | 0) === i + 1 && k !== t) ops.push(O.set(['tracks', k, 'vid'], 0)); });
  if (t >= 0 && s.tracks[t] && (s.tracks[t].vid | 0) !== i + 1) ops.push(O.set(['tracks', t, 'vid'], i + 1));
  return ops;
};
// ======================================================================= each source's page (43.15)
// A generator's own settings: eight a channel (song: channel.k), each 0..255, 0 the generator's own (so a song made
// before draws as it did). A choice's 0 is its first; a number's 0 is OWN. `lo`, `hi`: where RANDOM picks, in taste.
const OWN = v => v ? String(v) : 'OWN', OFF = v => v ? String(v) : 'OFF';
// (the chip's wheel of twelve, in its order: Vse88.cpp wheel)
const HUES = ['OWN', 'RED', 'PINK', 'MAGENTA', 'VIOLET', 'BLUE', 'SKY', 'TEAL', 'JADE', 'GREEN', 'LIME', 'YELLOW', 'ORANGE'];
vid.PALETTES = ['OWN', 'FIRE', 'ICE', 'ACID', 'MONO', 'SUNSET', 'RAINBOW', 'MIAMI', 'EARTH'];
vid.KNOBS = {
  BARS: [
    { label: 'COUNT', max: 8, fmt: OWN, lo: 2, hi: 8, tip: 'How many bars. OWN is five' },
    { label: 'WIDTH', max: 255, lo: 20, hi: 140, tip: 'How thick each bar is. OWN is the note\'s', fmt: OWN },
    { label: 'BOUNCE', max: 255, lo: 60, hi: 255, tip: 'How far the bars swing. 1 holds them still', fmt: v => v ? Math.round((v - 1) * 100 / 254) + '%' : 'OWN' },
    { label: 'ANGLE', max: 255, lo: 90, hi: 166, tip: 'The bars tilted. 128 is flat', fmt: v => !v || v === 128 ? 'FLAT' : (v > 128 ? '+' : '') + (v - 128) },
    { label: 'MODE', opts: ['COPPER', 'TEST CARD', 'SIDEWAYS'], tip: 'Copper bars, the colour bars of a test card, or bars across' },
    { label: 'TONE', opts: ['OFF', 'ON'], tip: 'TEST CARD\'s tone, 1 kHz, while the song is stopped. Never over music' }],
  PLASMA: [
    { label: 'WAVES', max: 4, fmt: OWN, lo: 1, hi: 4, tip: 'How many waves are summed. Fewer is calmer. OWN is four' },
    { label: 'SCALE', max: 255, lo: 24, hi: 160, tip: 'How big the blobs are. 64 is its own, more is finer', fmt: OWN },
    { label: 'SWIRL', max: 255, lo: 0, hi: 200, tip: 'The field bent round by more waves, as smoke', fmt: OFF },
    { label: 'PALETTE', opts: vid.PALETTES, tip: 'Its colours: the seed\'s own, or one of the named' },
    { label: 'LAVA', opts: ['OFF', 'ON'], tip: 'Slow blobs with a bright rim, as a lava lamp' }],
  TUNNEL: [
    { label: 'TWIST', max: 9, lo: 1, hi: 6, tip: 'How the walls turn as they come at you', fmt: v => v ? String(v - 1) : 'OWN' },
    { label: 'TEXTURE', opts: ['CHECKS', 'RINGS', 'STRIPES', 'BRICKS', 'DOTS'], tip: 'What the tunnel\'s walls are made of' },
    { label: 'HOLE', max: 60, lo: 2, hi: 40, tip: 'The dark hole at the end, in pixels. OWN is six', fmt: OWN },
    { label: 'SHAPE', opts: ['ROUND', 'SQUARE', 'DIAMOND', 'FLOWER'], tip: 'The tunnel\'s cross-section' },
    { label: 'PALETTE', opts: vid.PALETTES, tip: 'Its colours: the seed\'s own, or one of the named' }],
  STARS: [
    { label: 'COUNT', max: 255, lo: 20, hi: 255, tip: 'How many stars, four to a step. OWN is 400', fmt: v => v ? String(v * 4) : 'OWN' },
    { label: 'DEPTH SPEED', max: 255, lo: 16, hi: 200, tip: 'How fast you fly through them. OWN follows the note', fmt: OWN },
    { label: 'WARP', max: 255, lo: 0, hi: 255, tip: 'Each star a streak, as a jump to hyperspace', fmt: OFF },
    { label: 'COLOURS', opts: ['WHITE', 'WARM', 'COOL', 'RAINBOW'], tip: 'What colour the stars are' },
    { label: 'SIZE', max: 4, lo: 1, hi: 4, tip: 'How big the nearest stars grow, in pixels. OWN is two', fmt: OWN },
    { label: 'JUMP', max: 255, lo: 0, hi: 255, tip: 'Each note a jump to hyperspace, this hard. OFF: none', fmt: OFF }],
  NOISE: [
    { label: 'GRAIN', max: 8, lo: 1, hi: 6, tip: 'The snow\'s grain, in pixels. OWN follows the note', fmt: OWN },
    { label: 'COLOUR', opts: ['GREY', 'COLOUR', 'GREEN', 'AMBER'], tip: 'The snow\'s colour' },
    { label: 'ROLL', max: 255, lo: 0, hi: 120, tip: 'A bright bar rolling down, as a set out of hold', fmt: OFF },
    { label: 'TRACKING', max: 255, lo: 0, hi: 160, tip: 'The lines near the bottom torn sideways, as a worn tape', fmt: OFF },
    { label: 'BLUE', max: 255, lo: 0, hi: 255, tip: 'The VCR\'s blue screen. All the way: no signal at all', fmt: OFF }],
  CUBE: [
    { label: 'SHAPE', opts: ['CUBE', 'PYRAMID', 'DIAMOND', 'PRISM'], tip: 'What turns' },
    { label: 'SPIN A', max: 255, lo: 60, hi: 220, tip: 'Its spin about the upright. 128 holds it', fmt: v => !v ? 'OWN' : v === 128 ? 'STILL' : (v > 128 ? '+' : '') + (v - 128) },
    { label: 'SPIN B', max: 255, lo: 60, hi: 220, tip: 'Its spin about the level. 128 holds it', fmt: v => !v ? 'OWN' : v === 128 ? 'STILL' : (v > 128 ? '+' : '') + (v - 128) },
    { label: 'SIZE', max: 255, lo: 40, hi: 255, tip: 'How big it is. OWN follows the note', fmt: OWN },
    { label: 'LINE', max: 4, lo: 1, hi: 4, tip: 'How thick its edges are, in pixels. OWN is two', fmt: OWN }],
  // (43.16) the rest of them
  CYCLE: [
    { label: 'RINGS', max: 16, lo: 1, hi: 10, tip: 'How many times the colours go round, centre to edge', fmt: OWN },
    { label: 'SHAPE', opts: ['RINGS', 'SPIRAL', 'DIAMOND', 'SQUARE', 'WAVES'], tip: 'The shape the colours run in' },
    { label: 'PALETTE', opts: vid.PALETTES, tip: 'Its colours: the seed\'s own, or one of the named' },
    { label: 'DRIFT', max: 255, lo: 0, hi: 255, tip: 'The centre wandering about the screen', fmt: OFF },
    { label: 'BANDS', max: 32, lo: 2, hi: 16, tip: 'The colours in hard steps, this many. OFF is smooth', fmt: OFF }],
  WORDS: [
    { label: 'MOTION', opts: ['BOB', 'STILL', 'ROLL UP', 'CRAWL LEFT', 'ZOOM', 'SHAKE'], tip: 'How the words move' },
    { label: 'SIZE', max: 240, lo: 40, hi: 200, tip: 'How big the letters are. OWN is as big as fits', fmt: v => v ? String(v >> 1) : 'OWN' },
    { label: 'TYPE', max: 255, lo: 20, hi: 160, tip: 'The letters typed in one at a time, this fast. OFF: all at once', fmt: OFF },
    { label: 'COLOUR', opts: HUES, tip: 'Their colour. OWN follows the note' },
    { label: 'PLACE', opts: ['MIDDLE', 'TOP', 'BOTTOM'], tip: 'Where on the screen the words sit' },
    { label: 'ENTRANCE', opts: ['CUT', 'POP', 'SLIDE', 'DROP', 'SPIN'], tip: 'How each new word comes in' }],
  CLIP: [
    { label: 'MIRROR', opts: ['OFF', 'SIDES', 'UPSIDE', 'FOUR'], tip: 'Half the frame reflected into the other half' },
    { label: 'TINT', opts: ['OWN', 'SEPIA', 'MONO', 'GREEN', 'BLUE', 'AMBER'], tip: 'The film in one colour' },
    { label: 'NEGATIVE', opts: ['OFF', 'ON'], tip: 'The colours turned over. Black stays black' },
    { label: 'DUST', max: 255, lo: 0, hi: 200, tip: 'Old film\'s dust and scratches', fmt: OFF },
    { label: 'WEAVE', max: 255, lo: 0, hi: 160, tip: 'The frame jumping in the projector\'s gate', fmt: OFF },
    { label: 'DIRECTION', opts: ['FORWARD', 'REVERSE'], tip: 'The film run forwards or backwards' },
    { label: 'SCRATCH', max: 255, lo: 0, hi: 255, tip: 'Each note rocks the film back and forth, as a turntable', fmt: OFF }],
  GRID: [
    { label: 'ROWS', max: 16, lo: 4, hi: 16, tip: 'The floor\'s lines across. OWN follows the note', fmt: OWN },
    { label: 'COLUMNS', max: 24, lo: 5, hi: 24, tip: 'The floor\'s lines to the horizon. OWN follows the note', fmt: OWN },
    { label: 'SUN', opts: ['OWN', 'ON', 'OFF'], tip: 'The striped sun on the horizon. OWN is the seed\'s' },
    { label: 'HORIZON', max: 190, lo: 40, hi: 150, tip: 'How high the horizon is', fmt: v => v ? Math.round(v * 100 / 256) + '%' : 'OWN' },
    { label: 'COLOUR', opts: HUES, tip: 'Its colour. OWN follows the note' }],
  SWOOP: [
    { label: 'RIBBONS', max: 3, lo: 1, hi: 3, tip: 'How many ribbons. OWN is three', fmt: OWN },
    { label: 'HEIGHT', max: 255, lo: 40, hi: 255, tip: 'How far they swing up and down', fmt: OWN },
    { label: 'WAVES', max: 6, lo: 1, hi: 5, tip: 'How many waves across the screen', fmt: OWN },
    { label: 'THICKNESS', max: 40, lo: 4, hi: 30, tip: 'How thick each ribbon is', fmt: OWN },
    { label: 'COLOUR', opts: HUES, tip: 'Its colour. OWN follows the note' }],
  GLOBE: [
    { label: 'SIZE', max: 255, lo: 80, hi: 255, tip: 'How big the globe is. OWN follows the note', fmt: OWN },
    { label: 'TILT', max: 255, lo: 80, hi: 200, tip: 'How far it leans toward you. 128 is upright', fmt: v => !v ? 'OWN' : (v > 128 ? '+' : '') + (v - 128) },
    { label: 'LINES', max: 255, lo: 0, hi: 255, tip: 'How close its lines are', fmt: OWN },
    { label: 'GLOW', max: 255, lo: 40, hi: 255, tip: 'How much its lines glow', fmt: OWN },
    { label: 'COLOUR', opts: HUES, tip: 'Its colour. OWN follows the note' }],
  FLARE: [
    { label: 'RAYS', max: 16, lo: 3, hi: 14, tip: 'How many rays. OWN follows the note', fmt: OWN },
    { label: 'STREAK', max: 255, lo: 1, hi: 200, tip: 'The long streak across. 1 is none', fmt: v => v ? String(v - 1) : 'OWN' },
    { label: 'GHOSTS', opts: ['OWN', 'ON', 'OFF'], tip: 'The rings strung back through the lens' },
    { label: 'PATH', max: 255, lo: 20, hi: 255, tip: 'How far the light wanders. 128 is its own', fmt: OWN },
    { label: 'COLOUR', opts: HUES, tip: 'Its colour. OWN follows the note' }],
  LASER: [
    { label: 'BEAMS', max: 16, lo: 3, hi: 16, tip: 'How many beams. OWN follows the note', fmt: OWN },
    { label: 'SWEEP', max: 255, lo: 20, hi: 255, tip: 'How far the beams sweep', fmt: OWN },
    { label: 'SECOND FAN', opts: ['OWN', 'ON', 'OFF'], tip: 'More beams from the left, across the first' },
    { label: 'GLOW', max: 255, lo: 60, hi: 255, tip: 'How much the beams glow', fmt: OWN },
    { label: 'COLOUR', opts: HUES, tip: 'Its colour. OWN follows the note' }],
};
// each source's presets: a name and its settings (k), and its speed
vid.PRESETS = {
  BARS: [['COPPER', [0, 0, 0, 0, 0], 64], ['TEST CARD', [0, 0, 0, 0, 1], 64], ['SLOW TILT', [3, 120, 200, 150, 0], 24], ['DISCO', [8, 30, 255, 0, 2], 120]],
  PLASMA: [['OWN', [0, 0, 0, 0, 0], 64], ['LAVA LAMP', [2, 40, 60, 1, 1], 40], ['ACID', [4, 120, 120, 3, 0], 110], ['MIAMI', [3, 64, 30, 7, 0], 64]],
  TUNNEL: [['OWN', [0, 0, 0, 0, 0], 64], ['BRICK PIPE', [3, 3, 10, 0, 8], 80], ['SQUARE WARP', [5, 2, 4, 1, 3], 140], ['FLOWER', [2, 1, 12, 3, 7], 60]],
  STARS: [['OWN', [0, 0, 0, 0, 0], 64], ['HYPERSPACE', [200, 200, 60, 2, 2, 255], 120], ['SNOWFALL', [255, 20, 0, 0, 1], 40], ['DISCO', [120, 80, 60, 3, 3], 90]],
  NOISE: [['OWN', [0, 0, 0, 0, 0], 64], ['NO SIGNAL', [0, 0, 0, 0, 255], 64], ['WORN TAPE', [2, 0, 40, 140, 0], 64], ['NIGHT SCOPE', [1, 2, 0, 0, 0], 90]],
  CUBE: [['OWN', [0, 0, 0, 0, 0], 64], ['PYRAMID', [1, 150, 128, 160, 3], 64], ['DIAMOND', [2, 100, 170, 120, 2], 50], ['SPINNER', [3, 250, 140, 200, 4], 100]],
  CYCLE: [['OWN', [0, 0, 0, 0, 0], 64], ['HYPNO SPIRAL', [6, 1, 3, 0, 0], 90], ['DISCO FLOOR', [3, 3, 6, 0, 6], 60], ['OIL', [2, 4, 7, 160, 0], 30]],
  WORDS: [['POP', [1, 0, 0, 0, 0, 1], 64], ['CREDITS', [2, 70, 0, 0, 0], 40], ['TELETYPE', [1, 80, 60, 9, 0], 64], ['LOWER THIRD', [1, 70, 0, 0, 2], 64]],
  CLIP: [['OWN', [0, 0, 0, 0, 0], 64], ['OLD REEL', [0, 1, 0, 140, 90], 64], ['KALEIDOSCOPE', [3, 0, 0, 0, 0], 64], ['SCRATCHER', [0, 0, 0, 40, 0, 0, 255], 64]],
  GRID: [['OWN', [0, 0, 0, 0, 0], 64], ['SUNSET DRIVE', [10, 14, 1, 110, 1], 80], ['NIGHT FLOOR', [16, 24, 2, 70, 4], 60], ['CYBER', [6, 8, 2, 140, 7], 120]],
  SWOOP: [['OWN', [0, 0, 0, 0, 0], 64], ['RIBBON', [1, 200, 2, 24, 12], 50], ['WAVES', [3, 60, 4, 8, 6], 90], ['CALM', [2, 40, 1, 14, 7], 24]],
  GLOBE: [['OWN', [0, 0, 0, 0, 0], 64], ['THE NEWS', [220, 150, 200, 180, 5], 30], ['TINY', [90, 128, 40, 255, 6], 90], ['DENSE', [200, 100, 255, 80, 8], 50]],
  FLARE: [['OWN', [0, 0, 0, 0, 0], 64], ['SUNRISE', [8, 120, 1, 60, 12], 30], ['STAR', [4, 1, 2, 30, 6], 40], ['SWEEP', [12, 200, 1, 255, 4], 100]],
  LASER: [['OWN', [0, 0, 0, 0, 0], 64], ['STADIUM', [16, 200, 1, 255, 6], 90], ['TRIO', [3, 60, 2, 200, 1], 50], ['NIGHTCLUB', [8, 255, 1, 180, 3], 130]],
};
vid.knobs = (s, i) => { const k = (vid.chan(s, i).k || []).slice(0, 8); while (k.length < 8) k.push(0); return k.map(v => v | 0); };
vid.knobOps = (s, i, j, v) => { const k = vid.knobs(s, i); k[j] = Math.max(0, Math.min(255, v | 0)); return vid.ops(s, i, 'k', k); };
// a preset: its settings and its speed, in one step
vid.presetOps = (s, i, n) => { const p = (vid.PRESETS[vid.chan(s, i).gen] || [])[n]; if (!p) return []; const k = p[1].concat([0, 0, 0, 0, 0, 0, 0, 0]).slice(0, 8); return vid.then(s, vid.ops(s, i, 'k', k), t => vid.ops(t, i, 'speed', p[2])); };
// RANDOM, in taste: each setting its own about a third of the time, else within its lo..hi; a new seed
vid.randomOps = (s, i, r) => {
  const g = vid.chan(s, i).gen, list = vid.KNOBS[g] || [];
  const k = list.map(d => r() < 0.3 ? 0 : d.opts ? Math.floor(r() * d.opts.length) : d.lo + Math.floor(r() * (d.hi - d.lo + 1))).concat([0, 0, 0, 0, 0, 0, 0, 0]).slice(0, 8);
  return vid.then(s, vid.ops(s, i, 'k', k), t => vid.ops(t, i, 'seed', 1 + Math.floor(r() * 9999)));
};

// the song uses the chip: it has video, or a track plays a channel
vid.inUse = s => !!(s && (s.video || s.tracks.some(t => (t.vid | 0) > 0)));

// ======================================================================= the screen's state: the channel whose card shows, the view
// (and WIPES: the wipe sheet, its family and page, the cue it picks for)
St.SHAPE.vid = { sel: 0, view: 0, fam: 0, page: 0, cue: 0, full: 0, box: 0, clip: 0, lib: 0, libN: 0 };
// (by number, as the songs and the tests keep them: SETUP was MASTER, BLOCKS was CABLE; SOURCE is the channel's page)
vid.VIEWS = ['CHANNELS', 'SETUP', 'CLIPS', 'CUES', 'WIPES', 'BLOCKS', 'SOURCE', 'LIBRARY'];
vid.ui = () => U.vid || (U.vid = { sel: 0, view: 0, fam: 0, page: 0, cue: 0, full: 0, box: 0, clip: 0, lib: 0 });

// ======================================================================= clips (43.8): quantised, run-length coded
// RGBA frames (320 x 200 x 4 bytes each) to a clip: the colours cut to 12 bits, the 255 most used a palette (index 0
// black, so a clip keys on black), every colour to the nearest; each frame (count, index) pairs, base64.
vid.clipFromRGBA = (name, frames) => {
  frames = frames.slice(0, vid.CLIP_FRAMES);
  const N = vid.CW * vid.CH, count = new Uint32Array(4096);
  const c12 = (px, i) => ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
  for (const f of frames) for (let i = 0; i < N; ++i) count[c12(f, i * 4)]++;
  const used = []; for (let c = 1; c < 4096; ++c) if (count[c]) used.push(c);
  used.sort((a, b) => count[b] - count[a] || a - b);
  const pal = [0].concat(used.slice(0, 255)); while (pal.length < 256) pal.push(0);
  const near = new Int16Array(4096).fill(-1), gun = (c, k) => (c >> (8 - 4 * k)) & 15;
  const nearest = c => {
    if (near[c] >= 0) return near[c];
    let best = 0, bd = 1e9;
    for (let k = 0; k < 256; ++k) { if (k && !pal[k] && k > used.length) break; const p = pal[k], d = (gun(c, 0) - gun(p, 0)) ** 2 + (gun(c, 1) - gun(p, 1)) ** 2 + (gun(c, 2) - gun(p, 2)) ** 2; if (d < bd) { bd = d; best = k; if (!d) break; } }
    return (near[c] = best);
  };
  const out = [];
  for (const f of frames) {
    let run = 0, last = -1;
    for (let i = 0; i < N; ++i) {
      const k = nearest(c12(f, i * 4));
      if (k === last && run < 255) { run++; continue; }
      if (run) out.push(run, last);
      last = k; run = 1;
    }
    out.push(run, last);
  }
  return { name: String(name || 'CLIP').toUpperCase().slice(0, 24), n: frames.length, pal, data: P64.toB64(Uint8Array.from(out)) };
};
// a clip's frames back as indexed pixels (null: not a clip)
vid.clipFrames = clip => {
  if (!clip || !clip.data) return null;
  const b = P64.fromB64(clip.data), N = vid.CW * vid.CH, frames = [];
  let at = 0;
  for (let f = 0; f < clip.n; ++f) {
    const px = new Uint8Array(N); let i = 0;
    while (i < N && at + 1 < b.length) { const run = b[at], k = b[at + 1]; at += 2; px.fill(k, i, Math.min(N, i + run)); i += run; }
    frames.push(px);
  }
  return frames;
};
// TEST CARD: colour bars over a grey ramp and a checker, eight frames with a white line sweeping across (made once)
let card = null;
vid.testCard = () => card || (card = vid.clipFromRGBA('TEST CARD', [0, 1, 2, 3, 4, 5, 6, 7].map(f => {
  const W = vid.CW, H = vid.CH, px = new Uint8ClampedArray(W * H * 4), BARS = [[255, 255, 255], [255, 255, 0], [0, 255, 255], [0, 255, 0], [255, 0, 255], [255, 0, 0], [0, 0, 255]];
  for (let y = 0; y < H; ++y) for (let x = 0; x < W; ++x) {
    const c = y < 130 ? BARS[Math.floor(x * 7 / W)] : y < 160 ? [x * 255 / (W - 1), x * 255 / (W - 1), x * 255 / (W - 1)] : ((x >> 4) + (y >> 4)) & 1 ? [255, 255, 255] : [16, 16, 16];
    const line = Math.abs(x - (f * W / 8 + 20)) < 3, i = (y * W + x) * 4;
    px[i] = line ? 255 : c[0]; px[i + 1] = line ? 255 : c[1]; px[i + 2] = line ? 255 : c[2]; px[i + 3] = 255;
  }
  return px;
})));
vid.clipBytes = s => vid.clips(s).reduce((n, c) => n + (c ? c.n * vid.CW * vid.CH : 0), 0);
// a file in a clip slot: a picture (a still) or a film (its first frames, 12 a second); the song's clips in one undo step
vid.importFile = async slot => {
  const K = window.S88K;
  if (typeof document === 'undefined' || !document.createElement || !L.local || !L.local.importFile) return K && K.say('Clips come in from a file, in the browser');
  const f = await (vid.picker || L.local.importFile)(['png', 'jpg', 'jpeg', 'gif', 'webp', 'mp4', 'webm', 'mov']);
  if (!f) return;
  const frames = await vid.decode(f).catch(() => null);
  if (!frames || !frames.length) return K && K.say("Couldn't read " + f.name);
  return vid.putClip(slot, f.name.replace(/\.[^.]*$/, ''), frames);
};
vid.putClip = (slot, name, frames) => {
  const K = window.S88K, clip = vid.clipFromRGBA(name, frames), s = M.song;
  if (vid.clipBytes(s) - ((vid.clips(s)[slot] || { n: 0 }).n * vid.CW * vid.CH) + clip.n * vid.CW * vid.CH > vid.CLIP_RAM) return K && K.say('The clip memory is full');
  window.S88Doc.dispatch(vid.clipOps(s, slot, clip), { label: 'IMPORT CLIP' });
  if (K) K.say('Clip ' + (slot + 1) + ': ' + clip.name + ', ' + clip.n + (clip.n === 1 ? ' frame' : ' frames'));
  return clip;
};
// ======================================================================= the clip library (43.16): films from archive.org
// ui/clips/index.json: loops cut from the Prelinger Archives (tools/make_clips.mjs), each a PNG of 64 frames of 160 x 100 in
// an 8 x 8 grid, with where it came from (its page, the second it starts at), its title, year and licence, and a note.
// Paul's own note on one is kept here (localStorage); a clip taken into a slot carries its note and where it came from
// (its catalogue line; its page kept, never shown) into the song, where the note can be changed again. A slot's clip is doubled to 320 x 200, and as
// many frames as fit the clip memory (8, 16, 32 or 64, taken evenly so the loop keeps its length).
vid.LIB_FRAMES = [8, 16, 32, 64];
let lib = null, libWait = null;
const LIBKEY = 's88.vse.clipnotes';
let libMem = null; // (no localStorage: kept for the session)
const libNotes = () => { if (libMem) return libMem; try { return JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(LIBKEY)) || '{}') || {}; } catch (e) { return {}; } };
vid.library = () => {
  if (!lib && !libWait) libWait = L.fetchJSON('clips/index.json').then(v => { lib = Array.isArray(v) ? v : []; });
  const own = libNotes();
  return (lib || []).map(c => { const o = Object.assign({}, c, own[c.id] || {}); o.item = String(o.item || '').toUpperCase(); return o; });
};
vid.setLibrary = list => { lib = list; libWait = null; }; // (the tests: a library without a fetch)
vid.libraryReady = () => libWait || Promise.resolve();
vid.libEdit = (id, key, value) => {
  const f = { item: 24 }[key] || ((vid.CLIP_FIELDS.find(q => q[0] === key) || [0, 0, 200])[2]); let v = String(value == null ? '' : value).slice(0, f);
  if (key === 'name' || key === 'item') v = v.toUpperCase();
  const own = libNotes(); own[id] = Object.assign({}, own[id], { [key]: v });
  try { if (typeof localStorage === 'undefined') throw 0; localStorage.setItem(LIBKEY, JSON.stringify(own)); } catch (e) { libMem = own; }
};
// where it came from, as a film library's catalogue card says it (its page is kept with it, never shown: 1988 had no URLs)
vid.clipInfo = c => [c.title, c.year, c.item || c.cat ? 'CAT. ' + (c.item || c.cat) : '', c.licence].filter(Boolean).join(' · ');
// the frames that fit: what's free in the clip memory (the slot's own clip given back), as one of LIB_FRAMES
vid.libFit = (s, slot) => {
  const free = vid.CLIP_RAM - vid.clipBytes(s) + ((vid.clips(s)[slot] || { n: 0 }).n * vid.CW * vid.CH), f = Math.floor(free / (vid.CW * vid.CH));
  let n = 0; for (const k of vid.LIB_FRAMES) if (k <= f) n = k; return n;
};
// the frames a film brings into a slot: as picked (FRAMES), cut to what fits
vid.libCount = (s, slot) => { const fit = vid.libFit(s, slot), want = vid.LIB_FRAMES[(vid.ui().libN | 0) - 1]; return want ? (want <= fit ? want : 0) : fit; };
// a library clip's grid (RGBA, 8 x 8 frames of fw x fh) to n frames of 320 x 200, each pixel doubled
vid.libFrames = (grid, n, fw = 160, fh = 100) => {
  const out = [], W = vid.CW, H = vid.CH, gw = fw * 8;
  for (let k = 0; k < n; ++k) {
    const f = Math.floor(k * 64 / n), ox = (f % 8) * fw, oy = Math.floor(f / 8) * fh, px = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; ++y) { const sy = oy + Math.floor(y * fh / H); for (let x = 0; x < W; ++x) { const si = (sy * gw + ox + Math.floor(x * fw / W)) * 4, di = (y * W + x) * 4; px[di] = grid[si]; px[di + 1] = grid[si + 1]; px[di + 2] = grid[si + 2]; px[di + 3] = 255; } }
    out.push(px);
  }
  return out;
};
vid.libImage = {}; // id -> its grid, an Image, once loaded (drawn as the library's thumbnails)
vid.libLoad = c => vid.libImage[c.id] || (typeof Image === 'undefined' ? null : (vid.libImage[c.id] = Object.assign(new Image(), { src: 'clips/' + c.file })));
// a library clip into a slot: its frames that fit, its note, URL and info with it
vid.libPut = async (slot, c, grid) => {
  const K = window.S88K, s = M.song, n = vid.libCount(s, slot);
  if (!n) return K && K.say('No room in the clip memory for that. Fewer frames, or empty a slot');
  if (!grid) {
    const G = window.S88G, img = vid.libLoad(c);
    if (!img) return K && K.say('The library is in the browser');
    if (!img.complete || !img.naturalWidth) await new Promise((res, rej) => { img.onload = res; img.onerror = rej; }).catch(() => null);
    grid = img.naturalWidth ? G.rgbaOf(img, img.naturalWidth, img.naturalHeight) : null;
    if (!grid) return K && K.say("Couldn't read " + c.name);
  }
  const clip = Object.assign(vid.clipFromRGBA(c.name, vid.libFrames(grid, n)), { note: c.note || '', url: c.url || '', title: String(c.title || '').slice(0, 60), year: String(c.year || '').slice(0, 12), cat: String(c.item || '').toUpperCase().slice(0, 24), licence: String(c.licence || '').slice(0, 40) });
  window.S88Doc.dispatch(vid.clipOps(M.song, slot, clip), { label: 'CLIP FROM THE LIBRARY' });
  if (K) K.say('Clip ' + (slot + 1) + ': ' + clip.name + ', ' + n + ' frames');
  return clip;
};
// a slot's clip's note, URL or name changed (in the song)
// a clip's card (43.16), every field Paul's to change: in the song (a slot's clip) and on the machine (a library film)
vid.CLIP_FIELDS = [['name', 'NAME', 24], ['note', 'NOTE', 200], ['title', 'TITLE', 60], ['year', 'YEAR', 12], ['cat', 'CAT. NO.', 24], ['licence', 'LICENCE', 40]];
vid.clipMetaOps = (s, slot, key, value) => {
  const c = vid.clips(s)[slot], f = vid.CLIP_FIELDS.find(q => q[0] === key); if (!c || !f) return [];
  let v = String(value == null ? '' : value).slice(0, f[2]); if (key === 'name') v = v.toUpperCase() || 'CLIP';
  return vid.clipOps(s, slot, Object.assign({}, c, { [key]: v }));
};
// a file's frames as RGBA: a picture once, a film every 1/12 s (at most 64 frames)
vid.decode = f => new Promise((resolve, reject) => {
  const G = window.S88G, bytes = P64.fromB64(f.base64), film = /\.(mp4|webm|mov)$/i.test(f.name);
  const url = URL.createObjectURL(new Blob([bytes], { type: film ? 'video/' + (/\.mov$/i.test(f.name) ? 'quicktime' : f.name.split('.').pop().toLowerCase()) : 'image/' + f.name.split('.').pop().toLowerCase().replace('jpg', 'jpeg') }));
  const done = (v, e) => { URL.revokeObjectURL(url); if (e) reject(e); else resolve(v); };
  if (!film) { const img = new Image(); img.onload = () => done([G.rgbaOf(img, vid.CW, vid.CH)].filter(Boolean)); img.onerror = () => done(null, new Error('not a picture')); img.src = url; return; }
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = url;
  v.onerror = () => done(null, new Error('not a film'));
  v.onloadeddata = async () => {
    const n = Math.max(1, Math.min(vid.CLIP_FRAMES, Math.floor((v.duration || 0) * 12))), out = [];
    for (let k = 0; k < n; ++k) {
      await new Promise(r => { v.onseeked = r; v.currentTime = k / 12; });
      const px = G.rgbaOf(v, vid.CW, vid.CH); if (px) out.push(new Uint8ClampedArray(px));
    }
    done(out);
  };
});

// ======================================================================= karaoke (43.8): the singer's lines
// The pattern the singer plays now: its notes' syllables (w: "hal-" goes on into the next, "-" carries the vowel on,
// "_" a breath) as words, in lines of at most 26 letters; each syllable where it sits in its line.
const LINE = 26;
vid.words = notes => {
  const syl = (notes || []).filter(n => n.w && n.w !== '-' && n.w !== '_').slice().sort((a, b) => a.s - b.s);
  const words = []; let word = null;
  for (const n of syl) {
    const t = n.w.replace(/-$/, '').toUpperCase();
    if (!word) word = { text: '', parts: [] };
    word.parts.push({ n, from: word.text.length, len: t.length }); word.text += t;
    if (!/-$/.test(n.w)) { words.push(word); word = null; }
  }
  if (word) words.push(word);
  return words;
};
// the word sung at step pos: the last begun (held until the next), '' before the first
vid.wordAt = (notes, pos) => { let out = ''; for (const w of vid.words(notes)) { if (w.parts[0].n.s <= pos) out = w.text; else break; } return out; };
vid.lines = notes => {
  const lines = []; let line = { text: '', syl: [] };
  for (const w of vid.words(notes)) {
    const sep = line.text ? 1 : 0;
    if (line.text && line.text.length + sep + w.text.length > LINE) { lines.push(line); line = { text: '', syl: [] }; }
    const at = line.text ? line.text.length + 1 : 0;
    line.text += (line.text ? ' ' : '') + w.text.slice(0, LINE);
    for (const p of w.parts) line.syl.push({ s: p.n.s, l: Math.max(0.01, +p.n.l || 1), from: at + p.from, len: p.len });
  }
  if (line.text) lines.push(line);
  return lines;
};
// what the title shows at step pos of the pattern: line 1 (sung as far as pos), line 2, the countdown's dots
vid.title = (lines, pos) => {
  if (!lines.length) return { l1: '', l2: '', sung: 0, frac: 0, dots: 0 };
  let li = lines.findIndex(l => l.syl.some(y => y.s + y.l > pos)); // the line with a syllable still to sing or singing
  if (li < 0) li = 0;
  const line = lines[li], first = line.syl[0];
  let sung = 0, frac = 0;
  for (const y of line.syl) {
    if (pos >= y.s + y.l) { sung = y.from + y.len; frac = 0; continue; }
    if (pos >= y.s) { const q = (pos - y.s) / y.l * y.len; sung = y.from + Math.floor(q); frac = Math.floor((q % 1) * 256); }
    break;
  }
  // the countdown: the line not begun, its first syllable a beat or more away (four steps a beat), at most four
  const gap = first.s - pos, dots = gap > 0 && gap <= 16 && sung === 0 ? Math.ceil(gap / 4) : 0;
  return { l1: line.text, l2: lines.length > 1 ? lines[(li + 1) % lines.length].text : '', sung, frac, dots };
};

// ======================================================================= the chip
// The parameters by number (src/vse88/VseApi.cpp's VseParam, VseMaster)
const P = { GEN: 0, SEED: 1, SPEED: 2, FADER: 3, BLEND: 4, MUTE: 5, SOLO: 6, ENV_ON: 7, A: 8, D: 9, S: 10, R: 11, X: 12, Y: 13, ZOOM: 14,
  LEVEL: 15, WIPE: 16, WIPE_POS: 17, CLIP: 18, LOOP_A: 19, LOOP_B: 20, PINGPONG: 21,
  WIPE_SOFT: 22, WIPE_BORDER: 23, WIPE_BCOL: 24, WIPE_REV: 25, FONT: 26, LOOK: 27, K0: 28 };
const MS = { TRAILS: 0, ECHO: 1, ECHO_MIX: 2, STROBE: 3, SCAN: 4, PULSE: 5 };
let mod = null, loading = null, fpsNow = 0, wideNow = -1, t0 = 0, ticks = 0, cvs = null, dirty = false;
vid.state = 'OFF'; // OFF, LOADING, ON, NONE (no module here)
vid.why = '';
// a test (or the native machine) hands the factory in; a browser loads ui/vse88.js as a script
vid.useFactory = f => { vid.factory = f; if (!mod) { loading = null; vid.state = 'OFF'; } }; // (a load waiting on a script that never came is dropped)
vid.SCRIPT_MS = 8000;
vid.load = () => {
  if (mod || loading) return loading;
  vid.state = 'LOADING';
  const got = () => vid.factory || (typeof window !== 'undefined' && window.VSE88) || null;
  // (the native machine's host loads no scripts by element: there the module is not in the build. A script that never
  // answers is given up after SCRIPT_MS, so the start-up line can never wait for ever)
  const native = !!(window.S88Web && window.S88Web.native);
  const script = () => new Promise((res, rej) => {
    if (got() || native || typeof document === 'undefined' || !document.createElement || !document.body) return res();
    const s = document.createElement('script'), t = setTimeout(() => rej(new Error('vse88.js did not answer')), vid.SCRIPT_MS);
    s.src = 'vse88.js'; s.onload = () => { clearTimeout(t); res(); }; s.onerror = () => { clearTimeout(t); rej(new Error('vse88.js did not load')); }; document.body.appendChild(s);
  });
  loading = script().then(() => {
    const f = got(); if (!f) throw new Error('the VSE-88 is not in this build');
    return f(vid.wasmBinary ? { wasmBinary: vid.wasmBinary, print() {}, printErr() {} } : { print() {}, printErr() {} });
  }).then(m => { mod = m; vid.mod = m; vid.state = 'ON'; fpsNow = 0; wideNow = -1; }, e => { vid.state = 'NONE'; vid.why = String(e && e.message || e); loading = null; });
  return loading;
};
vid.ready = () => !!mod;

// strings into the chip: written at its buffer, then named (a channel's WORDS, the title's two lines)
const putText = str => { const p = mod._vse_buf(), b = String(str).slice(0, 255); for (let i = 0; i < b.length; ++i) mod.HEAPU8[p + i] = b.charCodeAt(i) & 127; return b.length; };
let textNow = ['', '', '', ''], titleNow = '', crawlNow = null, cartNow = -1, cartWarned = null;
// the clips into the chip's clip memory, when they change (and after the chip starts again)
let clipsKey = null;
const clipKey = s => vid.clips(s).map(c => c ? c.name + ':' + c.n + ':' + c.data.length + ':' + c.data.slice(-16) : '').join('|');
const loadClips = s => {
  const k = clipKey(s); if (k === clipsKey) return; clipsKey = k;
  for (let slot = 0; slot < vid.CLIP_SLOTS; ++slot) {
    const c = vid.clips(s)[slot], fr = vid.clipFrames(c);
    if (!fr) { mod._vse_clip_alloc(slot, 0); continue; }
    const n = mod._vse_clip_alloc(slot, fr.length), pal = mod._vse_clip_pal(slot) >> 1;
    for (let k = 0; k < 256; ++k) mod.HEAPU16[pal + k] = c.pal[k] | 0;
    for (let f = 0; f < n; ++f) mod.HEAPU8.set(fr[f], mod._vse_clip_frame(slot, f));
  }
};

// ======================================================================= the cues (43.8, the video lane)
// Where each channel is at step pos (16 a bar) of the song: its last cue's, or, before its first, out if that brings
// it in. Without cues a channel is in. {wipe: -1 | 0..31, pos: 0..256}
const cueAt = (s, ch, pos) => { let cur = null; for (const c of vid.cues(s)) if (c.ch === ch && c.bar * 16 <= pos) cur = c; return cur; };
vid.cueState = (s, ch, pos) => {
  const mine = vid.cues(s).filter(c => c.ch === ch);
  if (!mine.length) return { wipe: -1, pos: 256 };
  const cur = cueAt(s, ch, pos);
  if (!cur) return /IN$/.test(mine[0].do) ? { wipe: 0, pos: 0 } : { wipe: -1, pos: 256 };
  const p = Math.max(0, Math.min(1, (pos - cur.bar * 16) / (cur.beats * 4)));
  if (cur.do === 'CUT IN') return { wipe: -1, pos: 256 };
  if (cur.do === 'CUT OUT') return { wipe: 0, pos: 0 };
  if (cur.do === 'WIPE IN') return { wipe: cur.wipe | 0, pos: Math.round(p * 256) };
  return { wipe: cur.wipe | 0, pos: Math.round((1 - p) * 256) };
};

// A wipe's edge (43.10 on the screen): the cue's SOFT, BORDER (in one of eight colours) and REVERSE, while it runs
vid.BCOLS = ['WHITE', 'BLACK', 'GOLD', 'RED', 'CYAN', 'MAGENTA', 'GREEN', 'BLUE'];
vid.BCOL12 = [0xFFF, 0x000, 0xFC0, 0xF22, 0x0EF, 0xF0E, 0x2F4, 0x24F];
vid.cueEdge = (s, ch, pos) => {
  const c = cueAt(s, ch, pos);
  return c && /^WIPE/.test(c.do) ? { soft: c.soft | 0, border: c.border | 0, bcol: vid.BCOL12[c.bcol | 0] || 0xFFF, rev: c.rev | 0 } : { soft: 0, border: 0, bcol: 0xFFF, rev: 0 };
};

// ======================================================================= each tick: the song's values into the chip
const playing = () => !!(M.status && M.status.transport && M.status.transport.playing) || !!(M.transport && M.transport.playing);
const posNow = () => (M.status && M.status.transport && M.status.transport.posSteps) || (M.transport && M.transport.posSteps) || 0;
vid.playing = playing; vid.pos = posNow;
// PULSE now (0..64): a swell on each pulse, up in a fifth of it and down over the rest, eased; the pulses spread to
// keep under PULSE_HZ (at 200 BPM a beat's pulse is every two beats). sec: the song's seconds a beat
vid.pulseAt = (m, pos, bpm) => {
  let beats = PULSE_BEATS[m.pulse | 0] || 0; if (!beats) return 0;
  const secBeat = 60 / Math.max(20, bpm || 120);
  while (beats * secBeat < 1 / vid.PULSE_HZ) beats *= 2;
  const ph = ((pos / 4) % beats) / beats, a = ph < 0.2 ? ph / 0.2 : 1 - (ph - 0.2) / 0.8, e = a * a * (3 - 2 * a);
  return Math.round(Math.min(vid.PULSE_MAX, Math.max(0, m.depth == null ? 32 : m.depth | 0)) * e);
};
// WIPES' TRY: a channel wiped in once over 1.2 s, no cue made (the picked channel; the others as they are)
let trying = null;
vid.TRY_MS = 1200;
vid.tryWipe = (w, ch, now) => { trying = { w, ch, t0: now }; };
vid.trying = () => trying;
const tryNow = ch => { if (!trying || trying.ch !== ch) return null; const p = (window.S88K.now() - trying.t0) / vid.TRY_MS; if (p >= 1.25 || p < 0) { trying = null; return null; } return { wipe: trying.w, pos: Math.round(Math.min(1, p) * 256) }; };
// BLOCKS (43.12): while it is on the air the chip shows its video, not the song's (the song's video is left as it is)
vid.override = null;
const push = s0 => {
  const s = vid.override ? Object.assign({}, s0, { video: vid.override }) : s0;
  const v = vid.of(s), play = playing() || !!vid.override, pos = posNow();
  for (let i = 0; i < 4; ++i) {
    const c = vid.chan(s, i), e = Object.assign({ on: 0, a: 2, d: 6, s: 200, r: 12 }, c.env), set = (p, x) => mod._vse_set(i, p, x | 0);
    set(P.GEN, Math.max(0, vid.GENS.indexOf(c.gen))); set(P.SEED, c.seed); set(P.SPEED, c.speed); set(P.FADER, c.fader);
    set(P.BLEND, Math.max(0, vid.BLENDS.indexOf(c.blend))); set(P.MUTE, c.mute); set(P.SOLO, c.solo);
    set(P.ENV_ON, e.on); set(P.A, e.a); set(P.D, e.d); set(P.S, e.s); set(P.R, e.r); set(P.X, c.x); set(P.Y, c.y); set(P.ZOOM, c.zoom);
    set(P.CLIP, c.clip); set(P.LOOP_A, c.loopA); set(P.LOOP_B, c.loopB); set(P.PINGPONG, c.ping);
    set(P.FONT, Math.max(0, vid.FONTS.indexOf(c.font))); set(P.LOOK, Math.max(0, vid.LOOKS.indexOf(c.look)));
    const kn = c.k || []; for (let j = 0; j < 8; ++j) set(P.K0 + j, kn[j] | 0);
    // the LEVEL follower: the track's meter (a peak, 0..1) on the opacity, lifted so a quiet track still shows
    const t = vid.fromOf(s, i), m = M.meters && t >= 0 ? M.meters[t] || 0 : 0;
    set(P.LEVEL, c.level && t >= 0 ? Math.round(Math.sqrt(Math.min(1, m * 1.4)) * 255) : 255);
    // the cues, while the song plays; stopped, every channel in
    const q = tryNow(i) || (c.cut ? c.cut : play && !vid.override ? vid.cueState(s, i, pos) : { wipe: -1, pos: 256 }); // (BLOCKS: its own wipe between boxes)
    set(P.WIPE, q.wipe); set(P.WIPE_POS, q.pos);
    const ed = play && !vid.override ? vid.cueEdge(s, i, pos) : { soft: 0, border: 0, bcol: 0xFFF, rev: 0 };
    set(P.WIPE_SOFT, ed.soft); set(P.WIPE_BORDER, ed.border); set(P.WIPE_BCOL, ed.bcol); set(P.WIPE_REV, ed.rev);
    const tx = vid.textOf(s, i, play);
    if (tx !== textNow[i]) { textNow[i] = tx; mod._vse_text(i, putText(tx)); }
  }
  const mm = vid.master(s);
  mod._vse_master(MS.TRAILS, mm.trails); mod._vse_master(MS.ECHO, mm.echo); mod._vse_master(MS.ECHO_MIX, mm.echoMix); mod._vse_master(MS.SCAN, mm.scan);
  // PULSE on the beat (never STROBE's flash: the chip is never asked for it)
  mod._vse_master(MS.STROBE, 0);
  if (mod._vse_master) mod._vse_master(MS.PULSE, playing() ? vid.pulseAt(mm, pos, s.bpm) : 0);
  title(s, play && !vid.override);
  // the crawl (43.12): CHANNEL's line along the bottom, when it runs
  const cr = V.channel && V.channel.on() && V.channel.crawl ? V.channel.crawl : null, ck = cr ? cr.text + '|' + cr.speed + '|' + cr.bg + '|' + cr.fg : '';
  if (ck !== crawlNow) { crawlNow = ck; mod._vse_crawl(cr ? putText(cr.text) : 0, cr ? cr.speed : 0, cr ? cr.bg : 0, cr ? cr.fg : 0); }
  // TYPE CARTRIDGE 1 (43.13): in or out of the slot; a song that wants it while it is out says so, once
  if ((cartIn ? 1 : 0) !== cartNow) { cartNow = cartIn ? 1 : 0; if (mod._vse_cart) mod._vse_cart(cartNow); }
  const miss = vid.cartMissing(s), mk = miss.length ? miss.join(',') : '';
  if (mk && cartWarned !== s) { cartWarned = s; window.S88K.say('This song\'s WORDS want ' + vid.CART.name + ' (' + miss.join(', ') + '). It is out: SANS instead'); }
  if (!mk && cartWarned === s) cartWarned = null;
  loadClips(s);
  return v.fps === 25 ? 25 : 30;
};
// the karaoke title: the singer's pattern, where it is in it
vid.titleNow = null;
// The singer's notes near now as pitch bars (43.11): from half a bar back to a bar and a half on, the pattern's loop
// wrapped round, each {start, len} in 1/16 steps from now, and its pitch
vid.pitchBars = (notes, pos, cyc) => {
  const out = [];
  for (const n of notes || []) for (const k of [-1, 0, 1]) {
    const st = Math.round(((n.s | 0) + k * cyc - pos) * 16), ln = Math.max(1, Math.round((+n.l || 1) * 16));
    if (st + ln > -8 * 16 && st < 24 * 16 && out.length < 64) out.push({ start: st, len: ln, note: n.n | 0 });
  }
  return out.sort((a, b) => a.start - b.start);
};
let barsSent = false;
// the pattern track t plays now and the step it is at in it (its notes past its length wrapped as the song plays them)
const patNow = (s, t) => {
  const tr = s.tracks[t], st = M.status || {}, pat = tr && tr.patterns[Math.max(0, (st.cur || [])[t] | 0)];
  if (!pat) return null;
  const len = Math.max(1, pat.len | 0), cyc = Math.max(len, ...(pat.notes || []).map(n => (n.s | 0) + 1));
  return { pat, cyc, pos: (((st.playPass || [])[t] | 0) * len + ((st.playStep || [])[t] | 0)) % cyc };
};
// what a WORDS channel says: its own text; with none, the word its track sings now (playing; the track's words, 43.4)
vid.textOf = (s, i, play) => {
  const c = vid.chan(s, i);
  if (c.text || c.gen !== 'WORDS' || !play) return c.text || '';
  const t = vid.fromOf(s, i), q = t >= 0 ? patNow(s, t) : null;
  return q ? vid.wordAt(q.pat.notes, q.pos + 0.5).slice(0, 24) : '';
};
const title = (s, play) => {
  const k = vid.kara(s), tr = s.tracks[k.t];
  let bars = [];
  let tt = { l1: '', l2: '', sung: 0, frac: 0, dots: 0 };
  if (k.on && tr && play) {
    const q = patNow(s, k.t), pat = q && q.pat;
    if (pat) {
      const pos = q.pos;
      tt = vid.title(vid.lines(pat.notes), pos + 0.5);
      if (k.bars) bars = vid.pitchBars(pat.notes, pos, q.cyc);
    }
  }
  // the pitch bars: sent each tick while there are any (the window moves with the song)
  if (bars.length || barsSent) { mod._vse_pitch_clear(); for (const b of bars) mod._vse_pitch_add(b.start, b.len, b.note); barsSent = bars.length > 0; }
  vid.titleNow = tt;
  const key = tt.l1 + '\n' + tt.l2 + '\n' + tt.sung + ':' + tt.frac + ':' + tt.dots;
  if (key === titleNow) return;
  titleNow = key;
  const n1 = putText(tt.l1.slice(0, 120) + tt.l2.slice(0, 120)), a = Math.min(tt.l1.length, 120);
  mod._vse_title(a, n1 - a, tt.sung, tt.frac, tt.dots);
};

// ======================================================================= the notes (43.4): a frame late
// For each track sent to a channel: the notes the engine plays for the pattern it is on (its render: the mangles'
// output; cached until the song changes), walked step by step from where the track was last tick to its step now.
// A track that follows the chords is moved by the chord playing (its root's move from the first chord's, the
// shorter way round), as the engine moves it; a SYLLABLES channel also starts again on each syllable sung.
let songVer = 0; if (window.S88Doc) window.S88Doc.listeners.push(() => { songVer++; });
const rendered = new Map(), pending = new Set();
const notesOf = (t, p) => {
  const key = t + ':' + p + ':' + songVer;
  if (rendered.has(key)) return rendered.get(key);
  if (!pending.has(key)) {
    pending.add(key);
    const done = n => { pending.delete(key); rendered.set(key, Array.isArray(n) ? n : []); if (rendered.size > 64) rendered.delete(rendered.keys().next().value); };
    // (baked here if the engine has none: by then the song may have lost the track, or its pattern)
    const bake = () => { try { return M.song.tracks[t] ? L.localBake(M.song, t, p) : []; } catch (e) { return []; } };
    try { Promise.resolve(M.call ? M.call('render', t, p) : bake()).then(r => done(Array.isArray(r) ? r : bake()), () => done(bake())); }
    catch (e) { done([]); }
  }
  return null;
};
// the chord track's move at step pos: semitones, -5..6 (0 with no chords)
vid.chordShift = (s, pos) => {
  const ch = V.chords ? V.chords() : [];
  if (!ch.length || !ch[0].notes.length) return 0;
  const bars = Math.max(1, ch[0].len | 0), c = ch[Math.floor(Math.floor(pos / 16) / bars) % ch.length];
  if (!c || !c.notes.length) return 0;
  const d = (((c.notes[0] - ch[0].notes[0]) % 12) + 12) % 12;
  return d > 6 ? d - 12 : d;
};
const follows = tr => tr.mode !== 3 && (tr.follow || 'DEGREE') !== 'OFF';
const follow = []; // per track: {key, ch, pos, cyc, on: [{n, end}]}
let wasPlaying = false, sylNow = '';
vid.notesSent = 0; // (the page's count, and the tests')
vid.syllables = 0;
const noteOn = (ch, n, v) => { mod._vse_note_on(ch, n, v); vid.notesSent++; };
const followNotes = s => {
  const st = M.status, play = !!(st && st.transport && st.transport.playing);
  if (!play || vid.override) { if (wasPlaying) { mod._vse_all_off(); follow.length = 0; } wasPlaying = false; return; } // (BLOCKS on the air: its boxes, not the tracks)
  wasPlaying = true;
  const shift = vid.chordShift(s, posNow()), sp = M.speechNow || {}, sk = (sp.t | 0) + ':' + (sp.word || '') + ':' + (sp.k || '');
  const sylTrack = sk !== sylNow && sp.word ? sp.t | 0 : -1; sylNow = sk;
  s.tracks.forEach((tr, t) => {
    const ch = (tr.vid | 0) - 1;
    if (ch < 0 || ch > 3) { if (follow[t]) { for (const a of follow[t].on) mod._vse_note_off(follow[t].ch, a.n); follow[t] = null; } return; }
    const p = Math.max(0, (st.cur || [])[t] | 0), pat = tr.patterns[p]; if (!pat) return;
    const notes = notesOf(t, p); if (!notes) return;
    const len = Math.max(1, pat.len | 0), top = notes.reduce((m, n) => Math.max(m, (n.s | 0) + 1), 1), cyc = len * Math.max(1, Math.ceil(top / len));
    const pos = (((st.playPass || [])[t] | 0) * len + ((st.playStep || [])[t] | 0)) % cyc;
    const key = p + ':' + songVer + ':' + ch;
    let f = follow[t];
    if (!f || f.key !== key) { if (f) for (const a of f.on) mod._vse_note_off(f.ch, a.n); f = follow[t] = { key, ch, pos: (pos + cyc - 1) % cyc, cyc, on: [] }; }
    let k = f.pos, guard = 0;
    const move = follows(tr) ? shift : 0;
    while (k !== pos && guard++ < cyc) {
      k = (k + 1) % cyc;
      for (const a of f.on.filter(a => a.end === k)) mod._vse_note_off(ch, a.n);
      f.on = f.on.filter(a => a.end !== k);
      for (const n of notes) if ((n.s | 0) === k && n.n >= 0) { const pn = Math.max(0, Math.min(127, (n.n | 0) + move)); noteOn(ch, pn, Math.max(1, Math.min(127, n.v | 0 || 100))); f.on.push({ n: pn, end: (k + Math.max(1, n.l | 0)) % cyc }); }
    }
    f.pos = pos;
    if (t === sylTrack && vid.chan(s, ch).trig === 'SYLLABLES' && f.on.length) { noteOn(ch, f.on[f.on.length - 1].n, 110); vid.syllables++; }
  });
};

// ======================================================================= the clock
// The chip's frame periods from the time: a tick each 1/fps s (at most four at once: after a pause it goes on from now)
vid.step = (n = 1) => {
  if (!mod) return 0;
  const s = M.song;
  let fps = vid.of(s).fps === 25 ? 25 : 30;
  const wide = vid.of(M.song).wide ? 1 : 0;
  if (fps !== fpsNow || wide !== wideNow) { if (mod._vse_size) { mod._vse_size(wide); vid.W = mod._vse_w(); vid.H = mod._vse_h(); } wideNow = wide; cvs = null; mod._vse_init(fps); fpsNow = fps; follow.length = 0; textNow = ['', '', '', '']; titleNow = ''; crawlNow = null; cartNow = -1; clipsKey = null; }
  let drew = 0;
  for (let i = 0; i < n; ++i) { push(s); followNotes(s); drew += mod._vse_tick(); }
  if (drew) dirty = true;
  return drew;
};
vid.pump = now => {
  if (!mod) return 0;
  const fps = vid.of(M.song).fps === 25 ? 25 : 30;
  if (!t0 || fps !== fpsNow) { t0 = now; ticks = 0; return vid.step(1); }
  const due = Math.floor((now - t0) * fps / 1000) - ticks;
  if (due <= 0) return 0;
  if (due > 4) { t0 = now; ticks = 0; return vid.step(1); }
  ticks += due;
  return vid.step(due);
};
// TEST CARD's tone (43.16): 1 kHz, soft, while a channel shows the test card with TONE on, the song stopped and VID
// (or BLOCKS on the air) up, as a station before it signs on. Never over music: PLAY stops it. In the browser only
// (its own oscillator, not the engine's thread).
let tone = null;
vid.toneWanted = s => !playing() && (U.page === 'vid' || !!(V.channel && V.channel.on())) &&
  [0, 1, 2, 3].some(i => { const c = vid.chan(s, i), k = vid.knobs(s, i); return c.gen === 'BARS' && k[4] === 1 && k[5] === 1 && (c.fader | 0) > 0 && !c.mute; });
vid.toneOn = () => !!tone;
const toneSet = on => {
  if (!!tone === on) return;
  if (!on) { try { tone.g.gain.setTargetAtTime(0, tone.ctx.currentTime, 0.02); tone.o.stop(tone.ctx.currentTime + 0.1); } catch (e) { /* gone */ } tone = null; return; }
  const W = window.S88Web, ctx = W && W.context && W.context(); if (!ctx || !ctx.createOscillator) { tone = { o: null, test: true }; return; }
  try { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 1000; g.gain.value = 0; g.gain.setTargetAtTime(0.06, ctx.currentTime, 0.02); o.connect(g); g.connect(ctx.destination); o.start(); tone = { o, g, ctx }; } catch (e) { tone = null; }
};
// every frame of the screen, whatever page: the chip runs while a song that uses it plays (VID itself pumps it too)
vid.background = now => {
  const s = M.song;
  if (s) toneSet(vid.toneWanted(s));
  if (vid.override && !(V.channel && V.channel.on()) && U.page !== 'vid') vid.override = null; // (BLOCKS' box picked: shown on VID only)
  if (!s || !((vid.inUse(s) && playing()) || vid.override)) return 0;
  if (!mod) { if (vid.state === 'OFF') vid.load(); return 0; }
  return vid.pump(now);
};
// what the meter shows: the last frame's cost against the budget, the frame rate it makes, the frames drawn
vid.meter = () => {
  if (!mod) return null;
  const cost = mod._vse_cost(), next = mod._vse_next_cost(), budget = mod._vse_budget(), fps = fpsNow || 30;
  return { cost, next, budget, fps, rate: fps / Math.max(1, Math.ceil(next / budget)), drawn: mod._vse_frames_drawn(), frame: mod._vse_frame_no(), vram: mod._vse_vram() };
};
vid.opacity = i => mod ? mod._vse_opacity(i) : 0;
vid.note = i => mod ? mod._vse_note(i) : -1;
vid.noteOn = (ch, n, v) => { if (mod) noteOn(ch, n, v); }; // (a note into the chip by hand: the tests, a key)
vid.checksum = () => mod ? mod._vse_checksum() >>> 0 : 0;
// the picture: a 320x200 canvas, refreshed when the chip drew a new frame
vid.canvas = () => {
  if (!mod) return null;
  if (!cvs) { cvs = window.S88G && window.S88G.rgbaCanvas ? window.S88G.rgbaCanvas(vid.W, vid.H) : null; if (!cvs) return null; dirty = true; }
  if (dirty) { const p = mod._vse_rgba(); cvs.put(mod.HEAPU8.subarray(p, p + vid.W * vid.H * 4)); dirty = false; }
  return cvs.canvas;
};
// the picture's RGBA bytes now (the tests')
vid.rgba = () => { if (!mod) return null; const p = mod._vse_rgba(); return mod.HEAPU8.slice(p, p + vid.W * vid.H * 4); };

// ======================================================================= the wipe sheet (43.9, 43.10): the chip's wipes
// The pattern generator's wipes, by number: its name, its family, its ramp as a 64 x 40 icon (read from the chip once
// and kept). Before the chip is here, the 32 classics by their names and the rest by number.
vid.WIPE_COUNT = 372; // (tests/ui/vid.js checks it against the chip's)
vid.ICON_W = 64; vid.ICON_H = 40;
const wipeNames = [], famNames = [], wipeFams = [], ramps = [];
const readStr = n => { const p = mod._vse_buf(); let r = ''; for (let i = 0; i < n; ++i) r += String.fromCharCode(mod.HEAPU8[p + i]); return r; };
vid.wipeName = i => { i |= 0; if (wipeNames[i] == null && mod) wipeNames[i] = readStr(mod._vse_wipe_name(i)); return wipeNames[i] || vid.WIPES[i] || 'WIPE ' + (i + 1); };
vid.wipeFamilies = () => mod ? mod._vse_wipe_families() : 1;
vid.wipeFamily = i => { i |= 0; if (wipeFams[i] == null && mod) wipeFams[i] = mod._vse_wipe_family(i); return wipeFams[i] | 0; };
vid.familyName = f => { f |= 0; if (famNames[f] == null && mod) famNames[f] = readStr(mod._vse_wipe_family_name(f)); return famNames[f] || 'CLASSIC'; };
vid.familyOf = f => { const l = []; for (let i = 0; i < vid.WIPE_COUNT; ++i) if (vid.wipeFamily(i) === f) l.push(i); return l; };
vid.ramp = i => { i |= 0; if (!ramps[i] && mod) { const p = mod._vse_wipe_icon(i, vid.ICON_W, vid.ICON_H); ramps[i] = mod.HEAPU8.slice(p, p + vid.ICON_W * vid.ICON_H); } return ramps[i] || null; };
// An icon's RGBA: where the wipe has come (the ramp under pos, 0..256) the new picture, amber, shaded by its ramp; the
// rest the old, blue; the edge a white line. pos 128: half way, so the geometry shows
vid.iconRGBA = (i, pos, e) => {
  const r = vid.ramp(i); if (!r) return null;
  const soft = e ? e.soft * 255 / 256 : 0, border = e ? e.border : 0, rev = e && e.rev, bc = e ? vid.BCOL12[e.bcol | 0] : 0xFFF;
  const out = new Uint8Array(r.length * 4);
  for (let k = 0; k < r.length; ++k) {
    const v = rev ? 255 - r[k] : r[k], d = v - pos, q = k * 4;
    const newRGB = () => { const b = 150 + (v * 105 >> 8); return [b, b * 0.62 | 0, 20]; }, oldRGB = () => { const b = 40 + ((255 - v) * 90 >> 8); return [10, b * 0.55 | 0, b]; };
    let px;
    if (border) px = d >= 0 && d < border * 2 ? [(bc >> 8) * 17, (bc >> 4 & 15) * 17, (bc & 15) * 17] : d < 0 ? newRGB() : oldRGB();
    else if (soft) { const a = Math.max(0, Math.min(1, -d / soft)), n = newRGB(), o = oldRGB(); px = n.map((x, j) => Math.round(x * a + o[j] * (1 - a))); }
    else px = d > -6 && d < 6 ? [255, 255, 240] : d < 0 ? newRGB() : oldRGB();
    out[q] = px[0]; out[q + 1] = px[1]; out[q + 2] = px[2];
    out[q + 3] = 255;
  }
  return out;
};
const icons = []; let animIcon = null, animKey = '';
vid.icon = i => {
  i |= 0; if (icons[i]) return icons[i].canvas;
  const px = vid.iconRGBA(i, 128), G = window.S88G; if (!px || !G || !G.rgbaCanvas) return null;
  const c = G.rgbaCanvas(vid.ICON_W, vid.ICON_H); if (!c) return null;
  c.put(px); icons[i] = c; return c.canvas;
};
// the picked wipe, running: its icon with the edge moving across, once a second and a half
vid.iconRunning = (i, now, e) => {
  const G = window.S88G; if (!mod || !G || !G.rgbaCanvas) return null;
  if (!animIcon) animIcon = G.rgbaCanvas(vid.ICON_W, vid.ICON_H); if (!animIcon) return null;
  const pos = Math.round(((now || 0) % 1500) / 1500 * 300) - 22, key = i + ':' + pos + ':' + JSON.stringify(e || 0);
  if (key !== animKey) { const px = vid.iconRGBA(i, pos, e); if (px) animIcon.put(px); animKey = key; }
  return animIcon.canvas;
};

// ======================================================================= the start-up log (13.8)
// The VSE-88 among the systems: its module loaded at start (so VID is ready when it opens), its channels and its
// video RAM (the memory map's, which the chip's own count must fit); a build without the module says so, and goes on
const Bt = window.S88Boot;
if (Bt && Bt.begin) {
  Bt.begin('vse', 'VSE-88', { icon: 'bt:vse' });
  Promise.resolve(vid.load()).then(() => {
    const kb = ((M.MEMORY && M.MEMORY.vse && M.MEMORY.vse.size) || 0) >> 10;
    Bt.done('vse', mod ? '4 CHANNELS, ' + kb + 'K VIDEO RAM' : 'NOT IN THIS BUILD', mod ? { vram: kb << 10 } : {});
  });
}

// ======================================================================= the page's icon (a monitor showing colour bars)
// Drawn, not typed: a bezel ('m' material), its screen outlined, three bars (FLAT red, green, blue), a neck and a foot.
const monitor = n => {
  const rows = Array.from({ length: n }, () => Array(n).fill('.')), b = n >= 24 ? 2 : 1, top = Math.round(n / 12), bot = Math.round(n * 0.7);
  for (let y = top; y <= bot; ++y) for (let x = 0; x < n; ++x) {
    const edge = y === top || y === bot || x === 0 || x === n - 1, sx0 = b + 1, sx1 = n - b - 2, sy0 = top + b + 1, sy1 = bot - b - 1;
    const inS = x >= sx0 && x <= sx1 && y >= sy0 && y <= sy1, sEdge = inS && (x === sx0 || x === sx1 || y === sy0 || y === sy1);
    rows[y][x] = edge || sEdge ? '#' : inS ? 'EDU'[Math.min(2, Math.floor((x - sx0 - 1) * 3 / Math.max(1, sx1 - sx0 - 1)))] : 'm';
  }
  const nw = 2 * Math.max(1, Math.round(n / 12)), nx = (n - nw) / 2, fw = n - 2 * Math.round(n * 0.2), fx = (n - fw) / 2;
  for (let y = bot + 1; y < n - 1 - Math.floor(n / 16); ++y) for (let x = nx; x < nx + nw; ++x) rows[y][x] = '#';
  for (let x = fx; x < fx + fw; ++x) rows[n - 1 - Math.floor(n / 16)][x] = '#';
  return rows.map(r => r.join(''));
};
// FULL SCREEN's icon: four corners, pointing out
const corners = n => { const rows = Array.from({ length: n }, () => Array(n).fill('.')), L = Math.round(n / 3), b = n >= 24 ? 2 : 1;
  for (let k = 0; k < L; ++k) for (let t = 0; t < b; ++t) for (const [x, y] of [[k, t], [t, k], [n - 1 - k, t], [n - 1 - t, k], [k, n - 1 - t], [t, n - 1 - k], [n - 1 - k, n - 1 - t], [n - 1 - t, n - 1 - k]]) rows[y][x] = '#';
  return rows.map(r => r.join('')); };
if (window.S88G && window.S88G.ICONS && !window.S88G.ICONS.full) window.S88G.ICONS.full = { 12: corners(12), 24: corners(24) };
if (window.S88G && window.S88G.ICONS && !window.S88G.ICONS.pVid) window.S88G.ICONS.pVid = { 12: monitor(12), 16: monitor(16), 24: monitor(24), 32: monitor(32) };
})();
