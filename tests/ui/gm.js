// THE GM CARD on the screen (docs/STELLATE88.md 58; ui/os/app/gm.js): the song asks for it and the screen puts it in
// (the engine's answers to card and cards stand in here: what the engine does with the pack is tests/s88gm.cpp and
// tests/gm_card.test.mjs); its slot on MEMORY on both screens; a program put on a track from SOUND's PRESET menu, from
// LO-RES's PRESETS sheet and by number; a DRUMS track refused; the card out, and sound.gm with it.
'use strict';
module.exports = (H, assert) => {
  const { M, K, V, U } = H, C = window.S88C, A = window.S88App, S = window.S88Schema, Doc = window.S88Doc, LO = V.lo;
  const fs = require('fs'), path = require('path');
  const GM = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'ui', 'cards', 'gm.json'), 'utf8'));
  const T = {};
  const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
    assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
  const settle = async () => { for (let i = 0; i < 4; ++i) { H.frames(1); await H.tick(2); } H.frames(1); };
  // the engine's side: card(name, on) puts it in or out; cards() says so
  const engine = () => { const st = { in: false, calls: [] };
    H.replyOverride = (cmd, args) => {
      const info = () => ({ GM: { in: st.in, name: GM.name, samples: st.in ? GM.samples.length : 0, bytes: st.in ? GM.data.bytes : 0, programs: GM.programs, drums: GM.drums } });
      if (cmd === 'card') { st.calls.push(args[1]); st.in = !!args[1]; return info().GM; }
      if (cmd === 'cards') return info();
      return undefined;
    };
    return st; };

  T['gm: THE GM CARD put in from MEMORY (the song asks, the screen fetches); a program on a POLY track from SOUND\'s menu, by number and name; out again'] = async () => {
    const start = V.clone(M.song), st = engine();
    try {
      if (M.song.machine && M.song.machine.gm) { C.exec('machine.gm'); await settle(); }
      H.page('memory'); H.frames(1);
      assert(H.hit('mem.gm') && H.texts.some(x => /GM · EMPTY SLOT/.test(x.s)), 'the GM slot on MEMORY, empty');
      lints('MEMORY with the GM slot empty');
      const n = Doc.history.length; H.clickId('mem.gm');
      assert.strictEqual(M.song.machine.gm, 1, 'the song asks for the card'); assert.strictEqual(Doc.history.length, n + 1, 'one undo step');
      assert.deepStrictEqual(S.validate(M.song), [], 'a valid song');
      await settle();
      assert(st.calls[0] === 1 && M.cardIn('GM') && A.gmCard(), 'the screen put it in: card(GM, 1), and cards() says it is in');
      assert(H.texts.some(x => /THE GM CARD · IN/.test(x.s)), 'the slot says so'); lints('MEMORY with THE GM CARD in');
      // a program from SOUND's PRESET menu: THE GM CARD's line opens its programs by family
      const t = M.song.tracks.findIndex(x => x.mode === 0); V.selectTrack(t); H.page('sound'); H.frames(1);
      H.clickId('snd.preset'); assert(K.menu && K.menu.id === 'snd.preset', 'the PRESET menu');
      const at = K.menu.opts.findIndex(o => o.label === 'THE GM CARD'); assert(at >= 0, 'THE GM CARD\'s line in it');
      K.menu.set(at); H.frames(1);
      const progs = K.menu && K.menu.opts.filter(o => o.cmd === 'sound.gm');
      assert(progs && progs.length === 129 && K.menu.opts.some(o => o.sep && o.label === 'PIANO'), 'its 128 programs and the kit, under their families');
      assert(progs.every(o => o.tip && o.tip.length <= 80), 'each with its tip'); lints('the GM programs open');
      const flute = K.menu.opts.findIndex(o => o.label === '074 FLUTE'); K.menu.set(flute); K.menu = null; H.frames(1);
      const pa = M.song.tracks[t].patch;
      assert(pa.ops[0].type === 'SAMPLE' && pa.ops[0].sample === 'GM 074 FLUTE' && pa.name === 'GM FLUTE' && pa.ops.slice(1).every(o => o.type === 'OFF') && pa.filter === 0, 'the track plays the flute: operator A its samples, no filter');
      assert.deepStrictEqual(pa.ops[0].env, GM.programs[73].env, 'with the card\'s envelope');
      assert.strictEqual(A.gmProgramOf(pa), 73, 'and the screen reads it back as program 74');
      assert.deepStrictEqual(S.validate(M.song), [], 'a valid song'); lints('SOUND on a GM program');
      // by number (a script's way), the kit on a POLY track; a DRUMS track keeps its kit
      C.exec('sound.gm', { value: 128 }); assert.strictEqual(M.song.tracks[t].patch.ops[0].sample, 'GM DRUMS', 'the kit, as program 128');
      const d = M.song.tracks.findIndex(x => x.mode === 3); V.selectTrack(d); H.frames(1);
      assert(d >= 0 && !C.when('sound.gm', { value: 0 }), 'not on a DRUMS track');
      V.selectTrack(t); assert(!C.when('sound.gm', { value: 129 }), 'no program 130');
      // LO-RES: the slot on MEMORY, the programs in the PRESETS sheet
      C.exec('view.lores', { on: 1 }); H.frames(1); C.exec('lo.tab', { tab: 'more' }); C.exec('lo.card', { card: 'memory' }); H.frames(2);
      assert(K.hits.some(h => h.cmd === 'machine.gm'), 'LO-RES MEMORY: THE GM CARD\'s button'); lints('LO-RES MEMORY');
      const sheet = LO.SHEETS.soundPresets();
      assert(sheet.items.filter(i => i.cmd === 'sound.gm').length === 129 && sheet.items.some(i => i.head === 'GM PIANO'), 'LO-RES PRESETS: the programs by family');
      C.exec('lo.sheet', { kind: 'soundPresets' }); H.frames(1); lints('LO-RES PRESETS with THE GM CARD'); C.exec('lo.sheetClose'); U.lo.card = '';
      C.exec('view.lores', { on: 0 }); H.frames(1);
      // out: the song no longer asks; the screen takes it out; the programs cannot be picked
      C.exec('machine.gm'); await settle();
      assert(st.calls[st.calls.length - 1] === 0 && !M.cardIn('GM') && !C.when('sound.gm', { value: 0 }), 'out: card(GM, 0), and sound.gm waits for it');
      assert(/GM CARD/.test(C.whyNot('sound.gm', { value: 0 })), 'saying why');
      assert.strictEqual(M.song.tracks[t].patch.ops[0].sample, 'GM DRUMS', 'the song keeps the sound\'s samples by name');
    } finally { K.menu = null; H.replyOverride = undefined; A.setSong(start); await settle(); }
  };

  T['gm: GENERAL MIDI, the demo, asks for the card and plays five of its programs'] = async () => {
    const song = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'ui', 'songs', 'general-midi.json'), 'utf8'));
    assert.strictEqual(song.machine.gm, 1, 'the song asks for THE GM CARD');
    assert.deepStrictEqual(song.tracks.map(t => t.patch.ops[0].sample), ['GM DRUMS', 'GM 034 ELECTRIC BASS (FINGER)', 'GM 001 ACOUSTIC GRAND PIANO', 'GM 049 STRING ENSEMBLE 1', 'GM 074 FLUTE']);
    assert(song.tracks[0].follow === 'OFF', 'the kit does not follow the chords');
    assert.deepStrictEqual(S.validate(song), [], 'a valid song');
  };
  return T;
};
