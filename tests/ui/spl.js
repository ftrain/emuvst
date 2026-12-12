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
  const canon = (/** @type {any} */ v) => JSON.stringify(v, (k, o) => o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.keys(o).sort().map(q => [q, o[q]])) : o);
  const apart = (x, y, p = '') => {
    if (canon(x) === canon(y)) return null; // (the same values: a field's place in its object plays no part)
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
  // what the demo songs' scripts lean on: a sung line in one note.add, SAME WORDS AS counted as vid.from counts, and
  // FOLLOW on a drum track (OFF from the start, OFF taken, the rest refused)
  T['spl: note.add writes the words, track.wordsFrom counts tracks from 1, a drum track follows nothing'] = async () => {
    const start = V.clone(M.song);
    try {
      await C.exec('song.init', {}, { confirmed: true }); H.frames(1);
      const drums = M.song.tracks.map((t, i) => t.mode === 3 ? i : -1).filter(i => i >= 0);
      assert(drums.length && drums.every(i => M.song.tracks[i].follow === 'OFF'), 'the empty machine\'s drum tracks follow nothing: ' + drums.map(i => M.song.tracks[i].follow));
      const r = await window.S88Spl.run([
        'track.follow t=' + drums[0] + ' value=0',
        'track.select t=2', 'pattern.len value=16',
        'note.add notes=[{s: 0, n: 60, l: 2}, {s: 4, n: 62, l: 2}, {s: 4, n: 55, l: 2}, {s: 8, n: 64, l: 4, w: "home"}] words="wea- ther"',
        'track.select t=3', 'note.add notes=[{s: 0, n: 48, l: 2}]', 'track.wordsFrom value=3',
      ].join('\n'), A.splHost);
      assert(r.ok, 'line ' + r.line + ': ' + r.error);
      const ns = M.song.tracks[2].patterns[M.song.tracks[2].cur].notes, w = ns.map(n => n.w || '');
      assert.deepStrictEqual(w, ['wea-', 'ther', '', 'home'], 'a syllable an onset (the chord\'s top note), a note\'s own word kept: ' + JSON.stringify(w));
      assert.strictEqual(M.song.tracks[3].wordsFrom, 2, 'value=3 is the third track (index 2), as vid.from counts');
      assert.strictEqual(C.describe('track.wordsFrom', {}).value, 3, 'and the control shows the same number');
      assert(C.exec('track.wordsFrom', { value: 0 }) !== false && M.song.tracks[3].wordsFrom === -1, 'value=0: its own words');
      assert(C.exec('track.wordsFrom', { value: 4 }) !== false && M.song.tracks[3].wordsFrom === -1, 'itself: no choice, its own');
      const byName = await window.S88Spl.run('track.wordsFrom value="' + M.song.tracks[2].name + '"', A.splHost);
      assert(byName.ok && M.song.tracks[3].wordsFrom === 2, 'a track by its name: ' + byName.error);
      assert(!C.can('track.follow', { t: drums[0], value: 1 }) && /drum track follows nothing/.test(C.whyNot('track.follow', { t: drums[0], value: 1 })), 'DEGREE on a drum track: refused, and why');
      const bad = await window.S88Spl.run('track.select t=' + drums[0] + '\nnote.add notes=[{s: 0, n: 0}] words="la"', A.splHost);
      assert(!bad.ok, 'words on a drum track: refused');
    } finally { A.setSong(start); H.frames(1); }
  };
  // SCRIPT's editor: line numbers, colours by kind, the caret's line, brackets, an error marked on its line, the keys
  // (Enter keeps the indent, Tab and shift-Tab indent and outdent the lines selected), FIND, undo
  const editor = () => { const U = H.U; H.page('design'); window.S88C.exec('design.tool', { value: 6 }); H.frames(2); return U; };
  T['spl-editor: the colours by kind: keywords, numbers, strings, comments, commands, functions'] = () => {
    const src = 'spl 1  # hi\nsong.bpm value=124\nlet b = max(1, 2)\nsay "X " + b\nmangle M\nend\n', k = window.S88Spl.paint(src), at = w => k[src.indexOf(w)];
    assert.deepStrictEqual([at('spl'), at('1  #'), at('# hi'), at('song.bpm'), at('124'), at('let'), at('max'), at('"X '), at('mangle'), at('b\nmangle'), at('value')], [1, 2, 4, 5, 2, 1, 6, 3, 7, 0, 0]);
    assert.strictEqual(k.length, src.length, 'a kind a character');
    assert.strictEqual(window.S88Spl.paint('say "open').length, 9, 'a broken line coloured as far as it reads');
  };
  T['spl-editor: line numbers in the gutter, the words in their colours, the failing line marked'] = () => {
    const U = editor(), G = H.G, C = window.S88C, src0 = U.spl.src, seen = [];
    const t0 = G.text; G.text = (x, cy, s, c, f) => { seen.push({ x, s, c }); return t0(x, cy, s, c, f); };
    try {
      C.exec('spl.text', { value: 'song.bpm value=120\nrepeat 2\n  say "HI"  # a greeting\nend\nlet x = (1 + 2\n' }); H.frames(1);
      const box = H.hit('sp.src'); assert(box, 'the editor');
      const nums = seen.filter(t => /^\d+$/.test(t.s) && t.x > box.x && t.x < box.x + 30).map(t => t.s);
      assert.deepStrictEqual(nums.slice(0, 6), ['1', '2', '3', '4', '5', '6'], 'a number a line: ' + nums);
      const col = w => (seen.find(t => t.s.includes(w) && t.x > box.x + 10) || {}).c;
      assert.deepStrictEqual([col('song.bpm'), col('repeat'), col('"HI"'), col('# a greeting'), col('120')], ['mB', 'mQl', 'mGl', 'g7', 'amberDk'], 'commands, keywords, strings, comments, numbers in their colours');
      assert(seen.some(t => t.s === '5' && t.c === 'white'), 'line 5 (the bracket not closed) marked in the gutter');
    } finally { G.text = t0; U.spl.src = src0; H.frames(1); }
  };
  T['spl-editor: Enter keeps the indent, Tab and shift-Tab indent the lines, brackets matched, FIND selects, undo'] = () => {
    const U = editor(), K = H.K, C = window.S88C, TX = window.S88Text, src0 = U.spl.src;
    try {
      C.exec('spl.text', { value: 'repeat 2' }); H.frames(1);
      H.clickId('sp.src'); const ed = K.edit; assert(ed && ed.id === 'sp.src', 'open');
      TX.goTo(ed, ed.value.length); H.key('Enter'); assert.strictEqual(ed.value, 'repeat 2\n  ', 'a block opened: two spaces in');
      H.type('say 1'); H.key('Enter'); assert.strictEqual(ed.value, 'repeat 2\n  say 1\n  ', 'the indent kept');
      TX.selectAll(ed); H.key('Tab'); assert.strictEqual(ed.value, '  repeat 2\n    say 1\n    ', 'Tab: every line in');
      H.key('Tab', { shiftKey: true }); H.key('Tab', { shiftKey: true }); assert.strictEqual(ed.value, 'repeat 2\nsay 1\n', 'shift-Tab: out');
      H.key('z', { metaKey: true }); assert.strictEqual(ed.value, 'repeat 2\n  say 1\n  ', 'undo');
      H.key('z', { metaKey: true, shiftKey: true }); assert.strictEqual(ed.value, 'repeat 2\nsay 1\n', 'redo');
      ed.value = 'say max(1, 2)\nsay 3\nsay 1'; TX.goTo(ed, 7);
      const fr = [], f0 = H.G.frame; H.G.frame = (x, y, w, h, c, t) => { fr.push(c); return f0(x, y, w, h, c, t); }; try { H.frames(1); } finally { H.G.frame = f0; }
      assert(fr.filter(c => c === 'select').length >= 2, 'the bracket at the caret and its partner framed');
      K.commitEdit(); H.frames(1);
      C.exec('spl.find', { value: 'say' }); H.frames(1); assert(K.edit && K.edit.id === 'sp.src' && TX.selected(K.edit) === 'say', 'FIND: the editor open, the match selected');
      const first = TX.range(K.edit)[0]; C.exec('spl.find', { value: 'say' }); H.frames(1); assert(TX.range(K.edit)[0] > first, 'again: the next');
      K.commitEdit(); H.frames(1); assert(H.hit('sp.find') && H.hit('sp.next'), 'FIND and NEXT on the page');
    } finally { K.edit = null; U.spl.src = src0; H.frames(1); }
  };
  return T;
};
