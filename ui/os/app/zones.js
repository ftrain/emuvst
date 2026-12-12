// STELLATE 88 core: KEY ZONES (docs/STELLATE88.md 59): the keys of MIDI in and of the screen's keyboard sent to tracks
// by range, channel and velocity, so one keyboard plays several sounds: a split, a layer. song.zones, as the engine
// routes it (src/stellate88/Live.cpp); each track's MIDI channel; LEARN, a zone's end set by pressing the key; Web MIDI
// switched on in a browser. No drawing: HI-RES draws the page (hires/pages/v-zones.js), LO-RES its card (lo-zones.js).
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, A = window.S88App, C = window.S88C, O = window.S88Ops;
const U = window.S88State.U;
const MAX = 8;
const rnd = (/** @type {() => number} */ r, /** @type {number} */ n) => Math.floor(r() * n);

/** the song's zones (none: the input goes where it always went) @param {Song} [s] @returns {KeyZone[]} */
A.zones = s => ((s || M.song).zones || []);
const Z = (/** @type {CommandCtx} */ c, /** @type {CommandArgs} */ a) => A.zones(c.s)[a.z];
const gz = (/** @type {CommandCtx} */ c, /** @type {() => number} */ r) => (A.zones(c.s).length ? { z: rnd(r, A.zones(c.s).length) } : null);
A.ZONE_CH = ['ALL'].concat(Array.from({ length: 16 }, (_, i) => String(i + 1)));
A.TRACK_CH = ['OFF'].concat(Array.from({ length: 16 }, (_, i) => String(i + 1)));
/** a zone's keys as read: 'C-1 TO G9' @param {KeyZone} z */
A.zoneKeys = z => M.noteName(z.lo) + ' TO ' + M.noteName(z.hi);
/** the zones a key down at vel on channel ch (0: the screen's, as channel 1) plays, as the engine sends it @param {number} key @param {number} [vel] @param {number} [ch] */
A.zonesOf = (key, vel = 100, ch = 0) => A.zones().filter(z => z.t < M.song.tracks.length && key >= z.lo && key <= z.hi && (!z.ch || z.ch === (ch || 1)) && vel >= (z.vlo || 1) && vel <= (z.vhi || 127));

// a new zone for track t: the whole keyboard when there are none; else the keys above the top zone, or the top zone
// split in two (at middle C when it spans it): BASS then LEAD, ADD ZONE twice, is a split
/** @param {Song} s @param {number} t @returns {Op[]} */
A.zoneAddOps = (s, t) => {
  const zs = A.zones(s); if (zs.length >= MAX) return [];
  if (!zs.length) return [O.set(['zones'], [{ t, lo: 0, hi: 127 }])];
  const top = zs.reduce((b, z, i) => (z.hi > zs[b].hi || (z.hi === zs[b].hi && z.lo > zs[b].lo) ? i : b), 0), z = zs[top];
  if (z.hi < 127) return [O.insert(['zones'], zs.length, { t, lo: z.hi + 1, hi: 127 })];
  if (z.hi <= z.lo) return [O.insert(['zones'], zs.length, { t, lo: z.lo, hi: z.hi })]; // (a layer on a key of its own)
  const mid = z.lo < 60 && z.hi > 60 ? 60 : Math.floor((z.lo + z.hi + 1) / 2);
  return [O.set(['zones', top, 'hi'], mid - 1), O.insert(['zones'], zs.length, { t, lo: mid, hi: 127 })];
};
// LEARN: the next key down (the screen's, or MIDI in as the engine says: status keyIn) sets the zone's end
/** @param {number} key */
A.zoneLearn = key => {
  const l = U.zones.learn; if (!l) return false;
  U.zones.learn = null;
  if (!A.zones()[l.z]) return false;
  C.exec(l.end === 'lo' ? 'zone.lo' : 'zone.hi', { z: l.z, value: key & 127 });
  Host.say((l.end === 'lo' ? 'LOW' : 'HIGH') + ': ' + M.noteName(key & 127));
  return true;
};
// (each frame a surface shows the zones: a key the engine has seen since LEARN was pressed)
A.zonesPoll = () => {
  const l = U.zones.learn, k = M.status && typeof M.status.keyIn === 'number' ? M.status.keyIn : null;
  if (l && k != null && k !== l.seen) A.zoneLearn(k & 127);
};

C.defs('zones', [
  { id: 'zone.add', args: {}, label: 'ADD ZONE', short: 'ADD', icon: 'plus', when: c => A.zones(c.s).length < MAX, whyNot: 'Eight zones is the most',
    tip: c => (A.zones(c.s).length ? 'Give ' + c.tr.name + ' keys of its own: a split' : 'Play ' + c.tr.name + ' from every key'), gen: () => ({}),
    run: c => A.zoneAddOps(c.s, c.t) },
  { id: 'zone.remove', args: { z: 'int' }, label: 'REMOVE ZONE', icon: 'trash', when: (c, a) => !!Z(c, a), tip: 'Remove the zone',
    gen: gz, run: (c, a) => { const zs = A.zones(c.s).filter((_, i) => i !== a.z); if (U.zones.learn) U.zones.learn = null; return [O.set(['zones'], zs.length ? zs : undefined)]; } },
  { id: 'zone.clear', args: {}, label: 'NO ZONES', icon: 'trash', when: c => A.zones(c.s).length > 0, whyNot: 'There are no zones', tip: 'Remove every zone: keys play the selected track',
    gen: () => ({}), run: () => { U.zones.learn = null; return [O.set(['zones'], undefined)]; } },
  { id: 'zone.track', args: { z: 'int' }, label: 'TRACK', noIcon: 'a choice', when: (c, a) => !!Z(c, a), tip: 'The track the zone plays',
    value: { path: (c, a) => ['zones', a.z, 't'], choices: c => c.s.tracks.map((t, i) => (i + 1) + ' ' + t.name), max: c => c.s.tracks.length - 1 },
    gen: (c, r) => { const g = gz(c, r); return g && Object.assign(g, { value: rnd(r, c.s.tracks.length) }); } },
  { id: 'zone.lo', args: { z: 'int' }, label: 'LOW', noIcon: 'a number', when: (c, a) => !!Z(c, a), tip: 'The lowest key the zone takes',
    value: { path: (c, a) => ['zones', a.z, 'lo'], fmt: v => M.noteName(v), also: (c, a, v) => (Z(c, a).hi < v ? [O.set(['zones', a.z, 'hi'], v)] : []) },
    gen: (c, r) => { const g = gz(c, r); return g && Object.assign(g, { value: rnd(r, 128) }); } },
  { id: 'zone.hi', args: { z: 'int' }, label: 'HIGH', noIcon: 'a number', when: (c, a) => !!Z(c, a), tip: 'The highest key the zone takes',
    value: { path: (c, a) => ['zones', a.z, 'hi'], fmt: v => M.noteName(v), also: (c, a, v) => (Z(c, a).lo > v ? [O.set(['zones', a.z, 'lo'], v)] : []) },
    gen: (c, r) => { const g = gz(c, r); return g && Object.assign(g, { value: rnd(r, 128) }); } },
  { id: 'zone.learn', args: { z: 'int', end: 'str' }, label: (c, a) => (a.end === 'hi' ? 'LEARN HIGH' : 'LEARN LOW'), short: 'KEY', icon: 'piano', when: (c, a) => !!Z(c, a) && (a.end === 'lo' || a.end === 'hi'),
    on: (c, a) => !!U.zones.learn && U.zones.learn.z === a.z && U.zones.learn.end === a.end,
    tip: (c, a) => 'Press a key to set the ' + (a.end === 'hi' ? 'highest' : 'lowest'),
    gen: (c, r) => { const g = gz(c, r); return g && Object.assign(g, { end: r() < 0.5 ? 'lo' : 'hi' }); },
    run: (c, a) => { const l = U.zones.learn; U.zones.learn = l && l.z === a.z && l.end === a.end ? null : { z: a.z, end: a.end === 'hi' ? 'hi' : 'lo', seen: M.status && typeof M.status.keyIn === 'number' ? M.status.keyIn : -1 }; } },
  { id: 'zone.ch', args: { z: 'int' }, label: 'CHANNEL', short: 'CH', noIcon: 'a choice', when: (c, a) => !!Z(c, a), tip: 'The MIDI channel it listens on. ALL: any',
    value: { path: (c, a) => ['zones', a.z, 'ch'], choices: () => A.ZONE_CH }, gen: (c, r) => { const g = gz(c, r); return g && Object.assign(g, { value: rnd(r, 17) }); } },
  { id: 'zone.tr', args: { z: 'int' }, label: 'TRANSPOSE', short: 'TRANS', noIcon: 'a number', when: (c, a) => !!Z(c, a), tip: 'Semitones up or down. A drum zone starts at pad 1',
    value: { path: (c, a) => ['zones', a.z, 'tr'], fmt: v => (v > 0 ? '+' : '') + v }, gen: (c, r) => { const g = gz(c, r); return g && Object.assign(g, { value: rnd(r, 49) - 24 }); } },
  { id: 'zone.vlo', args: { z: 'int' }, label: 'VEL LOW', short: 'VEL', noIcon: 'a number', when: (c, a) => !!Z(c, a), tip: 'The softest note it takes',
    value: { path: (c, a) => ['zones', a.z, 'vlo'], also: (c, a, v) => ((Z(c, a).vhi || 127) < v ? [O.set(['zones', a.z, 'vhi'], v)] : []) },
    gen: (c, r) => { const g = gz(c, r); return g && Object.assign(g, { value: 1 + rnd(r, 127) }); } },
  { id: 'zone.vhi', args: { z: 'int' }, label: 'VEL HIGH', short: 'TO', noIcon: 'a number', when: (c, a) => !!Z(c, a), tip: 'The hardest note it takes',
    value: { path: (c, a) => ['zones', a.z, 'vhi'], also: (c, a, v) => ((Z(c, a).vlo || 1) > v ? [O.set(['zones', a.z, 'vlo'], v)] : []) },
    gen: (c, r) => { const g = gz(c, r); return g && Object.assign(g, { value: 1 + rnd(r, 127) }); } },
  { id: 'zone.pedal', args: { z: 'int' }, label: 'PEDAL', noIcon: 'a toggle: its word', when: (c, a) => !!Z(c, a), on: (c, a) => !!Z(c, a) && Z(c, a).pedal !== 0,
    tip: (c, a) => (Z(c, a) && Z(c, a).pedal === 0 ? 'The sustain pedal passes it by' : 'The sustain pedal holds its notes'),
    gen: gz, run: (c, a) => [O.set(['zones', a.z, 'pedal'], Z(c, a).pedal === 0 ? 1 : 0)] },
  // a track's MIDI channel: what it hears where no zone takes a key, and its program changes
  { id: 'track.midiCh', args: { t: 'int' }, label: 'MIDI CHANNEL', short: 'CH', noIcon: 'a choice', requires: ['track.at'], tip: (c, a) => (c.s.tracks[a.t] || c.tr).name + "'s MIDI channel",
    value: { path: (c, a) => ['tracks', a.t, 'midiCh'], choices: () => A.TRACK_CH }, gen: (c, r) => ({ t: rnd(r, c.s.tracks.length), value: rnd(r, 17) }) },
  // a browser's MIDI keyboards (the plugin's come from the host, the native machine's are always in)
  { id: 'midi.web', args: {}, label: 'WEB MIDI', icon: 'ex:midi', on: () => !!U.zones.midi, when: () => !M.plugin, whyNot: 'The host sends the MIDI',
    tip: () => (U.zones.midi ? 'MIDI keyboards play the machine' : 'Play from a MIDI keyboard on this computer'), gen: () => ({}),
    run: () => Promise.resolve(M.enableMidi ? M.enableMidi() : false).then(ok => { U.zones.midi = ok ? 1 : 0; Host.say(ok ? 'MIDI keyboards play now' : 'No MIDI here'); return []; }) },
]);
})();
