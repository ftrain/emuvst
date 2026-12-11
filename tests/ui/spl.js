// The machine written in SPL (docs/STELLATE88.md 54): each ported part run as a script through the app's host, from
// an empty machine, and held to what the JavaScript made. A demo song: ui/spl/songs/NAME.spl, against ui/songs/NAME.json,
// both opened as the FILES page opens a song (A.setSong: the schema's defaults filled in), then compared on what plays:
// the song's settings, each track's sound, feel and mix, each pattern's notes and mangles, the sections in order.
'use strict';
const fs = require('fs'), path = require('path');
module.exports = (H, assert) => {
  const T = {}, M = H.M, V = H.V, A = window.S88App, C = window.S88C, Doc = window.S88Doc;
  const root = path.join(__dirname, '..', '..', 'ui');
  // (a chord's numeral with its quality given: I and i are one chord to the engine, Chords.cpp)
  const deg = ch => ch && ch.q && typeof ch.deg === 'string' ? Object.assign({}, ch, { deg: ch.deg.toUpperCase() }) : ch;
  // (a note's slide and accent 0 where not given, schema.js; in any order)
  const notes = ns => ns.map(n => JSON.stringify(Object.assign({ g: 0, a: 0 }, n))).sort();
  /** what a song plays (drum tracks: their kit, not a patch; FOLLOW is for notes only) */
  const plays = s => ({
    song: { name: s.name, bpm: s.bpm, swing: s.swing, swingDiv: s.swingDiv, key: s.key, scale: s.scale, master: s.master, mix: s.mix, fx: s.fx.map(f => Object.assign({ div: 0, feed: 0 }, f)), progs: s.progs.map(p => ({ chords: p.chords.map(deg), home: deg(p.home || p.chords[0]) })) }, // (no home: the first chord, schema.js)
    tracks: s.tracks.map(t => ({ name: t.name, mode: t.mode, level: t.level, pan: t.pan, sends: t.sends, human: t.human, groove: t.groove, div: t.div, inserts: t.inserts, eq: t.eq,
      follow: t.mode === 3 ? null : t.follow, sound: t.mode === 3 ? t.kit : t.patch,
      pats: t.patterns.map(p => ({ name: p.name, len: p.len, notes: notes(p.notes), mangles: p.mangles, lanes: p.lanes, subs: (p.subs || []).map(u => Object.assign({}, u, { vars: u.vars.map(x => ({ rep: x.rep, notes: notes(x.notes) })) })) })) })),
    sections: s.sections.map(x => { const sc = s.scenes.find(c => c.id === x.scene) || {}; return { bars: x.bars, scene: sc.name, pats: sc.pats, prog: Math.max(0, s.progs.findIndex(p => p.id === sc.prog)) }; }), // (a scene without a sequence plays the first, A.progOfScene)
  });
  /** the first place two values part, as a path */
  const apart = (x, y, p = '') => {
    if (JSON.stringify(x) === JSON.stringify(y)) return null;
    if (x && y && typeof x === 'object' && typeof y === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { const d = apart(x[k], y[k], p + '.' + k); if (d) return d; } }
    return p + ': ' + String(JSON.stringify(x)).slice(0, 120) + ' (SPL) against ' + String(JSON.stringify(y)).slice(0, 120) + ' (JS)';
  };
  for (const name of fs.readdirSync(path.join(root, 'spl', 'songs')).filter(f => f.endsWith('.spl')).map(f => f.replace(/\.spl$/, '')))
    T['spl: the demo song ' + name.toUpperCase().replace(/-/g, ' ') + ', written in SPL, plays as the one the JavaScript made'] = async () => {
      const start = V.clone(M.song);
      try {
        await C.exec('song.init', {}, { confirmed: true }); H.frames(1);
        const r = await window.S88Spl.run(fs.readFileSync(path.join(root, 'spl', 'songs', name + '.spl'), 'utf8'), A.splHost);
        assert(r.ok, name + '.spl, line ' + r.line + ': ' + r.error);
        const made = V.clone(M.song);
        A.setSong(made); H.frames(1); const a = plays(V.clone(M.song));
        A.setSong(JSON.parse(fs.readFileSync(path.join(root, 'songs', name + '.json'), 'utf8'))); H.frames(1); const b = plays(V.clone(M.song));
        const d = apart(a, b); assert(!d, 'they part at ' + d);
      } finally { A.setSong(start); H.frames(1); }
    };
  return T;
};
