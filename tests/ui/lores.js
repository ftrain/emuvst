// LO-RES (spec 13.6): the 320 x 200 mode, its pages, its lints, a finger on it. Each test starts and ends in HI-RES.
'use strict';
module.exports = (H, assert) => {
  const { M, K, V, U, G } = H, C = window.S88C, LO = V.lo;
  const T = {};
  const json = () => JSON.stringify(M.song);
  const closeAll = () => { K.menu = null; K.dialog = null; K.edit = null; K.drag = null; U.lo.sheet = null; U.lo.tip = null; U.lo.explain = 0; };
  const lores = async f => { closeAll(); C.exec('view.lores', { on: 1 }); H.frames(2); try { await f(); } finally { closeAll(); C.exec('view.lores', { on: 0 }); H.frames(2); } };
  const trackOfMode = mode => M.song.tracks.findIndex(t => (t.mode === 2 ? 1 : t.mode) === mode);
  const touch = { pointerType: 'touch', pointerId: 2 };
  const tap = (x, y) => { H.frames(1); H.down(x, y, touch); H.up(x, y, touch); H.frames(1); };
  const tapId = id => { H.frames(1); const h = H.hit(id); if (!h) throw new Error('no control ' + id + ' on LO-RES ' + U.lo.tab); const [x, y] = H.center(h); tap(x, y); return h; };
  // every LO-RES view: the five tabs in each kind of track, the master, every card of MORE, every sheet
  const everyView = function* () {
    for (const mode of [3, 0, 1]) { V.selectTrack(trackOfMode(mode)); for (const tab of ['play', 'notes', 'mix', 'scenes', 'more']) { C.exec('lo.tab', { tab }); H.frames(1); yield tab + ' (' + mode + ')'; } }
    C.exec('lo.tab', { tab: 'mix' }); U.lo.master = 1; H.frames(1); yield 'mix (master)'; U.lo.master = 0;
    for (const k of LO.cards()) { C.exec('lo.card', { card: k.key }); H.frames(1); yield 'more ' + k.key; }
    for (const kind of Object.keys(LO.SHEETS)) for (const mode of /^slot/.test(kind) ? ['move', 'copy'] : [null]) { C.exec('lo.sheet', { kind, slot: 0, mode }); H.frames(1); yield 'sheet ' + kind + (mode ? ' ' + mode : ''); C.exec('lo.sheetClose'); }
    for (const z of [0, 1, 2]) { V.selectTrack(trackOfMode(0)); C.exec('lo.tab', { tab: 'notes' }); U.lo.zoom = z; H.frames(1); yield 'notes zoom ' + z; } U.lo.zoom = 1;
    U.lo.tip = { text: 'A card', id: 'x' }; H.frames(1); yield 'a tip'; U.lo.tip = null;
  };

  T['lo-res: view.lores switches the VDP-88 to 320 x 200 and back; ?lores=1 opens in it; HI-RES is as it was'] = async () => {
    assert.strictEqual(G.W, 1024); H.page('notes'); const hiHits = K.hits.length;
    await lores(async () => {
      assert.strictEqual(G.mode, 'lores'); assert.strictEqual(G.W, 320); assert.strictEqual(G.H, 200);
      assert.strictEqual(H.canvas.width, 320 * Math.round(G.S), 'the backing store a whole number of device pixels a logical pixel');
      assert(K.hits.every(h => h.x >= 0 && h.y >= 0 && h.x + h.w <= 320.5 && h.y + h.h <= 200.5), 'everything on the 320 x 200 screen');
      assert.strictEqual(U.lo.tab, 'notes', 'it opens on the page you were on');
    });
    assert.strictEqual(G.W, 1024); assert.strictEqual(G.H, 640); assert.strictEqual(U.page, 'notes');
    H.frames(1); assert.strictEqual(K.hits.length, hiHits, 'HI-RES draws as before');
    assert(LO.query('?lores=1') && LO.query('?tracks=4&lores=1') && !LO.query('?lores=10') && !LO.query(''), '?lores=1');
    assert.strictEqual(C.get('view.lores').scope, 'global', 'everywhere (and the native app\'s View menu sends it)');
  };

  T['lo-res: every page, card and sheet draws in every kind of track; no overflow, every target a command with a tooltip, nothing overlaps, nothing off its page, every target at least 26 px'] = async () => {
    await lores(async () => {
      K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); V.errors.length = 0;
      const over = [], icon0 = G.icon, missing = new Set(); let n = 0;
      G.icon = (name, ...rest) => { if (!G.hasIcon(name)) missing.add(name); return icon0(name, ...rest); };
      try {
        for (const view of everyView()) { n++; K.overlaps.clear(); K.overlapCheck().forEach(o => over.push(view + ': ' + o)); assert(K.hits.length > 10, view + ' has controls'); }
      } finally { G.icon = icon0; }
      assert(n > 30, n + ' views');
      assert.deepStrictEqual(V.errors, [], 'a page threw');
      assert.deepStrictEqual([...K.lint.values()].map(l => l.id + ' "' + l.text + '" ' + l.need + '/' + l.have), [], 'the lints (overflow, bounds, the 26 px target)');
      assert.deepStrictEqual([...K.cmdless], [], 'regions that name no command');
      assert.deepStrictEqual([...K.tipless], [], 'controls without a tooltip');
      assert.deepStrictEqual(over, [], 'controls that overlap');
      assert.deepStrictEqual([...missing], [], 'icons that do not exist');
    });
  };

  T['lo-res: the target lint sees a target smaller than a finger'] = async () => {
    await lores(async () => {
      K.lint.clear(); const h0 = K.hits.length;
      K.region(10, 40, 18, 40, { id: 'tiny', click() {}, tip: 't', cmd: 'transport.play' });
      LO.targetLint(h0);
      assert(K.lint.has('target:tiny'), 'an 18 px target is too small');
      K.lint.clear(); H.frames(1); assert.strictEqual(K.lint.size, 0);
    });
  };

  T['lo-res: touch: a tap runs a tab; a long press says what a thing does and does not run it; ? then a tap says, too'] = async () => {
    await lores(async () => {
      tapId('lo.tab.mix'); assert.strictEqual(U.lo.tab, 'mix'); assert.strictEqual(U.page, 'mix', 'MIX is HI-RES\'s MIX');
      assert(!K.mouse.inside, 'a finger lifted: no pointer drawn');
      // a long press on a drum step: the card, and no hit
      V.selectTrack(trackOfMode(3)); tapId('lo.tab.notes'); U.pad = 0; H.frames(1);
      const before = json(), h = H.hit('lo.n.st3'), [x, y] = H.center(h);
      H.frames(1); H.down(x, y, touch); H.wait(700); H.frames(1);
      assert(U.lo.tip && /step 4/i.test(U.lo.tip.text), 'the card says what the step does: ' + (U.lo.tip && U.lo.tip.text));
      H.up(x, y, touch); H.frames(1);
      assert.strictEqual(json(), before, 'the long press did not put a hit there');
      tap(x, y); assert.strictEqual(U.lo.tip, null, 'the next tap closes the card');
      assert.notStrictEqual(json(), before, '... and a tap puts a hit there'); V.undo(); assert.strictEqual(json(), before, 'one undo');
      // the info mode
      tapId('lo.info'); assert.strictEqual(U.lo.explain, 1);
      tap(x, y); assert.strictEqual(json(), before, 'in the info mode a tap only says'); assert(U.lo.tip && /step 4/i.test(U.lo.tip.text));
      tapId('lo.info'); assert.strictEqual(U.lo.explain, 0); tap(x, y); assert.notStrictEqual(json(), before, 'then taps play again'); V.undo();
      assert(!/[Dd]ouble-click/.test(LO.tipOf({ tip: 'Drag; double-click resets. Click to edit' })) && /double-tap/.test(LO.tipOf({ tip: 'Drag; double-click resets' })), 'a finger\'s words');
    });
  };

  T['lo-res: PLAY: a track at a time (arrows, the buttons, a swipe), its patterns, its bars played as PERFORM; the SET'] = async () => {
    await lores(async () => {
      tapId('lo.tab.play'); assert.strictEqual(U.page, 'arrange'); assert.strictEqual(U.arrange.view, 1, 'ARRANGE\'s PERFORM view');
      V.selectTrack(0); H.frames(1);
      H.key('ArrowRight'); assert.strictEqual(U.track, 1, 'right: the next track'); H.key('ArrowLeft'); assert.strictEqual(U.track, 0);
      tapId('lo.next'); assert.strictEqual(U.track, 1); tapId('lo.prev'); assert.strictEqual(U.track, 0);
      tapId('lo.prev'); assert.strictEqual(U.track, M.song.tracks.length - 1, 'round to the last');
      V.selectTrack(0); H.frames(1);
      const card = H.hit('lo.trk'); H.drag(card.x + card.w - 10, card.y + 10, card.x + 20, card.y + 10, 6, touch); assert.strictEqual(U.track, 1, 'a swipe left: the next track');
      tapId('lo.trk'); assert.strictEqual(U.lo.sheet.kind, 'tracks', 'a tap: the list'); H.frames(1); tapId('lo.sh.3'); assert.strictEqual(U.track, 3); assert.strictEqual(U.lo.sheet, null);
      // the bars: a drag moves the control (a gesture), a SET at a time
      const t = trackOfMode(0); V.selectTrack(t); U.lo.set = 0; H.frames(1);
      const k = LO.SETS[0][1][0], bar = H.hit('lo.' + k + '.' + t); assert(bar, 'the ' + k + ' bar'); assert(bar.h >= 26);
      const v0 = V.perfValue(t, k); H.drag(bar.x + 5, bar.y + 10, bar.x + bar.w - 5, bar.y + 10, 6, touch);
      assert(C.reached.get('perform.gesture') > 0, 'a gesture'); void v0;
      tapId('lo.set'); assert.strictEqual(U.lo.set, 1, 'the next SET'); assert(H.hit('lo.' + LO.SETS[1][1][0] + '.' + t), 'its bars');
      tapId('lo.mute'); assert.strictEqual(M.song.tracks[t].mute, 1); V.undo();
      tapId('lo.pat.0'); assert(C.reached.get('pattern.queue') > 0);
    });
  };

  T['lo-res: NOTES: a drum\'s pads and its sixteen steps; a piano roll a finger draws on (tap, drag, take away), zoomed by buttons'] = async () => {
    await lores(async () => {
      const d = trackOfMode(3); V.selectTrack(d); tapId('lo.tab.notes');
      tapId('lo.n.pad2'); assert.strictEqual(U.pad, 2, 'a pad chosen');
      const pat = () => M.song.tracks[d].patterns[M.song.tracks[d].cur], has = s => pat().notes.some(n => n.n === 2 && n.s === s);
      const was = has(5); tapId('lo.n.st5'); assert.strictEqual(has(5), !was, 'a tap on step 6 toggles the hit'); V.undo();
      // the piano roll
      const p = trackOfMode(0); V.selectTrack(p); U.lo.zoom = 2; U.lo.sy = 999; U.lo.sx = 0; H.frames(2); // (the top rows: high, empty)
      const g = H.hit('lo.n.grid'); assert(g && g.w > 200 && g.h > 80, 'the grid');
      const P = () => M.song.tracks[p].patterns[M.song.tracks[p].cur], n0 = P().notes.length;
      // an empty cell: find one in the top row, step 1
      let cx = g.x + 24 * 0 + 12, cy = g.y + 4;
      for (let s = 0; s < 10; ++s) { cx = g.x + s * 24 + 12; tap(cx, cy); if (P().notes.length === n0 + 1) break; V.undo(); }
      assert.strictEqual(P().notes.length, n0 + 1, 'a tap on an empty cell draws a note');
      tap(cx, cy); assert.strictEqual(P().notes.length, n0, 'a tap on it takes it away');
      H.drag(cx, cy, cx + 24 * 3, cy, 6, touch); assert.strictEqual(P().notes.length, n0 + 1, 'a drag draws a longer note'); assert(P().notes.some(n => n.l === 4), 'four steps long');
      V.undo(); V.undo(); V.undo();
      tapId('lo.n.zo'); assert.strictEqual(U.lo.zoom, 1); tapId('lo.n.zi'); assert.strictEqual(U.lo.zoom, 2);
      const sx = U.lo.sx; tapId('lo.n.r'); assert(U.lo.sx >= sx);
      tapId('lo.n.len'); assert.strictEqual(U.lo.len, 1, 'LEN 2');
    });
  };

  T['lo-res: NOTES: a pattern\'s SUBs (section 19): framed, their button says the variant; the sheet shows a variant and sets its repeats'] = async () => {
    const start = json(), E = window.S88Edits;
    const d = trackOfMode(3); V.selectTrack(d); C.exec('pattern.new');
    C.exec('sub.add', { s: 0, len: 4, lo: 0, hi: 2 }); C.exec('sub.addVar', { k: 0 }); C.exec('sub.rep', { k: 0, v: 1, value: 2 });
    const pat = () => M.song.tracks[d].patterns[M.song.tracks[d].cur];
    await lores(async () => {
      tapId('lo.tab.notes'); assert(H.hit('lo.n.sub'), 'the drum page has the SUB button');
      K.lint.clear(); K.overlaps.clear(); H.frames(1); assert.deepStrictEqual([[...K.lint.keys()], [...K.overlapCheck()]], [[], []], 'the lints hold on NOTES with a SUB');
      tapId('lo.n.sub'); assert.strictEqual(U.lo.sheet && U.lo.sheet.kind, 'subs', 'a tap lists the SUBs');
      K.lint.clear(); K.overlaps.clear(); H.frames(1); assert.deepStrictEqual([[...K.lint.keys()], [...K.overlapCheck()]], [[], []], 'and on its sheet');
      assert.deepStrictEqual(LO.SHEETS.subs().items.map(i => i.label), ['SUB 1 · A', 'SUB 1 · B', 'SUB 1 · B MORE', 'SUB 1 · B FEWER']);
      tapId('lo.sh.0'); assert.strictEqual(pat().subs[0].sel, 0, 'a tap shows variant A');
      tapId('lo.n.sub'); tapId('lo.sh.1'); tapId('lo.n.sub'); tapId('lo.sh.2'); assert.strictEqual(pat().subs[0].vars[1].rep, 3, 'MORE: B plays three times');
      // while it plays, the button and the sheet say which variant is on (the engine's pass)
      const p0 = M.trackState[d].pass; M.trackState[d].pass = 1; H.statusPatch = { playPass: Array(8).fill(1) };
      C.exec('transport.loop'); await H.tick(2); H.frames(1);
      assert.strictEqual(V.subPlaying(C.ctx(), 0), 1, 'the second loop plays B'); assert(/ON/.test(LO.SHEETS.subs().items[1].hint), 'the sheet marks it');
      C.exec('transport.stop'); await H.tick(2); H.statusPatch = null; M.trackState[d].pass = p0;
      // the piano roll draws its frames too
      V.selectTrack(trackOfMode(0)); C.exec('sub.add', { s: 2, len: 2, lo: 0, hi: 127 }); K.lint.clear(); K.overlaps.clear(); H.frames(1); assert(H.hit('lo.n.sub'), 'the roll has the SUB button');
      assert.deepStrictEqual([[...K.lint.keys()], [...K.overlapCheck()]], [[], []], 'the lints hold on the roll with a SUB');
    });
    while (window.S88Doc.canUndo() && json() !== start) V.undo();
    assert.strictEqual(json(), start);
  };

  T['lo-res: MIX: a strip at a time, its bars; past the last track the master and its level; SCENES: a tap launches one'] = async () => {
    await lores(async () => {
      V.selectTrack(M.song.tracks.length - 1); tapId('lo.tab.mix');
      ['LEVEL', 'PAN', 'EQLO', 'EQMID', 'EQHI', 'SENDA', 'SENDB', 'SENDC'].forEach(k => assert(H.hit('lo.mx.' + k + '.' + U.track), k));
      tapId('lo.next'); assert.strictEqual(U.lo.master, 1, 'the master');
      const bar = H.hit('lo.mx.master'); assert(bar); H.drag(bar.x + 4, bar.y + 10, bar.x + 10, bar.y + 10, 3, touch); assert(M.song.master < 20, 'the master level: ' + M.song.master); V.undo();
      tapId('lo.next'); assert.strictEqual(U.lo.master, 0); assert.strictEqual(U.track, 0, 'then the first track');
      // scenes
      tapId('lo.tab.scenes'); assert.strictEqual(U.page, 'arrange');
      const i = (M.song.curScene + 1) % Math.min(6, M.song.scenes.length); U.lo.scene = 0; H.frames(1);
      tapId('lo.sc.' + i); assert.strictEqual(M.song.curScene, i, 'stopped, it is the scene you are on');
      if (M.song.scenes.length > 6) { tapId('lo.sc.pgR'); assert.strictEqual(U.lo.scene, 1); assert(H.hit('lo.sc.6'), 'the next six'); }
    });
  };

  T['lo-res: MORE: the other pages as cards with their key commands (a preset from SOUND\'s list; HI-RES); KEYS plays; SONG; a dialog fits'] = async () => {
    await lores(async () => {
      const t = trackOfMode(0); V.selectTrack(t); tapId('lo.tab.more'); assert.strictEqual(U.lo.card, '');
      tapId('lo.more.sound'); assert.strictEqual(U.page, 'sound', 'SOUND is HI-RES\'s SOUND'); assert.strictEqual(U.lo.tab, 'more');
      tapId('lo.do.preset'); assert.strictEqual(U.lo.sheet.kind, 'presets');
      const before = json(); tapId('lo.sh.1'); assert.notStrictEqual(json(), before, 'a preset loaded'); V.undo(); assert.strictEqual(json(), before);
      tapId('lo.back'); assert.strictEqual(U.lo.card, '');
      tapId('lo.more.keys'); const pad = H.hit('lo.k.0'); assert(pad && pad.w >= 26 && pad.h >= 26);
      const n0 = H.calls.length; H.frames(1); H.down(...H.center(pad), touch); H.up(...H.center(pad), touch); H.frames(1); assert(C.reached.get('keys.play') > 0, 'a pad plays'); void n0;
      tapId('lo.back'); tapId('lo.more.song'); assert(H.hit('lo.s.bpm') && H.hit('lo.s.scale'));
      // NEW SONG from anywhere shows FILES here
      C.exec('file.new'); H.frames(2); assert.strictEqual(U.lo.tab, 'more'); assert.strictEqual(U.lo.card, 'files');
      // a dialog (RENAME) fits the screen, its buttons finger-sized
      C.exec('file.rename'); H.frames(1); assert(K.dialog);
      const dl = K.hits.filter(h => h.layer === 2 && /^dlg\.b\d/.test(h.id)); assert(dl.length === 2 && dl.every(h => h.x >= 0 && h.x + h.w <= 320 && h.h >= 26), 'the dialog\'s buttons');
      K.dialog = null; K.edit = null;
      tapId('lo.hires'); assert.strictEqual(U.lo.on, 0, 'HI-RES'); H.frames(1); assert.strictEqual(G.W, 1024);
    });
  };
  T['lo-res: one master (HI-RES VOL is LO-RES MASTER); SMART MIX on the master, its changes and UNDO'] = async () => {
    const q = M.PARAMS[M.paramIndex(-1, 'MASTER')]; assert.deepStrictEqual(q.at, ['master'], 'the master fader is the song\'s master');
    H.page('mix'); await C.exec('perform.master', { k: 'MASTER', value: 41, final: true, smooth: 'JUMP' }); assert.strictEqual(M.song.master, 41, 'HI-RES VOL sets song.master');
    const lv = M.song.tracks.map(t => t.level);
    await lores(async () => {
      tapId('lo.tab.mix'); U.lo.master = 1; H.frames(1);
      assert(H.texts.some(x => x.s === '41'), 'LO-RES MASTER shows the same value');
      H.replyOverride = (cmd) => cmd === 'smartMix' ? null : undefined; tapId('lo.mx.smart'); await H.until(() => !!U.mix.smart); H.frames(1);
      H.replyOverride = null; assert(U.mix.smart, 'SMART MIX ran'); const n = U.mix.smart.n;
      assert(H.texts.some(x => x.s === n + ' CHANGES · UNDO · A STAND-IN' || x.s.startsWith(n + ' CHANGE')), 'N CHANGES · UNDO');
      tapId('lo.mx.smart'); assert(!U.mix.smart, 'UNDO: the report goes'); assert.deepStrictEqual(M.song.tracks.map(t => t.level), lv, 'and every change with it');
      U.lo.master = 0;
    });
    C.exec('song.master', { value: 85 });
  };

  T['lo-res: a strip\'s inserts as sheets: remove, MOVE TO…, COPY TO… (a full strip says so); NEW NOTES in PATTERNS; SMOOTH and LATCH/HOLD on PLAY'] = async () => {
    const I = t => V.inserts(M.song.tracks[t]), a = 1, b = 0;
    while (I(a).length) C.exec('insert.remove', { t: a, slot: 0 }); while (I(b).length) C.exec('insert.remove', { t: b, slot: 0 });
    C.exec('insert.add', { t: a, type: 'FILTER' }); C.exec('insert.add', { t: a, type: 'TRANCE GATE' });
    const row = (label) => { const it = LO.SHEETS[U.lo.sheet.kind]().items, i = it.findIndex(x => x.label === label || x.label.startsWith(label)); assert(i >= 0 && i < 10, 'a row ' + label + ' in ' + it.map(x => x.label)); tapId('lo.sh.' + i); };
    await lores(async () => {
      V.selectTrack(a); tapId('lo.tab.mix'); U.lo.master = 0; H.frames(1);
      tapId('lo.mx.fx'); assert.strictEqual(U.lo.sheet.kind, 'inserts');
      row('2 TRANCE GATE'); assert.strictEqual(U.lo.sheet.kind, 'slot'); row('MOVE TO'); assert.strictEqual(U.lo.sheet.kind, 'slotTo');
      row('SLOT 1 HERE'); assert.deepStrictEqual(I(a).map(x => x.type), ['TRANCE GATE', 'FILTER'], 'moved within the strip'); V.undo();
      V.selectTrack(a); tapId('lo.mx.fx'); row('1 FILTER'); row('COPY TO'); row((b + 1) + ' '); assert.strictEqual(I(b)[0].type, 'FILTER', 'a copy on the other strip'); assert.strictEqual(I(a).length, 2);
      V.selectTrack(a); tapId('lo.mx.fx'); row('1 FILTER'); row('MOVE TO'); row((b + 1) + ' '); assert.strictEqual(I(a).length, 1, 'moved off'); assert.strictEqual(I(b).length, 2);
      C.exec('insert.add', { t: b, type: 'FILTER' }); V.selectTrack(a); tapId('lo.mx.fx'); row('1 TRANCE GATE'); row('COPY TO');
      assert(LO.SHEETS.slotTo().items.some(x => x.hint === 'FULL' && x.label.startsWith((b + 1) + ' ')), 'a full strip says so'); C.exec('lo.sheetClose');
      V.selectTrack(a); tapId('lo.mx.fx'); row('1 TRANCE GATE'); row('REMOVE'); assert.strictEqual(I(a).length, 0, 'removed');
      // NEW NOTES: in the track's PATTERNS, for the scene you are on
      tapId('lo.tab.play'); const np = M.song.tracks[a].patterns.length; C.exec('lo.sheet', { kind: 'patterns' }); H.frames(1);
      row('+ NEW NOTES'); assert.strictEqual(M.song.tracks[a].patterns.length, np + 1, 'a new pattern'); assert.strictEqual(U.lo.tab, 'notes', 'NOTES opens on it'); V.undo();
      // SMOOTH and LATCH/HOLD
      tapId('lo.tab.play'); tapId('lo.smooth'); assert.strictEqual(U.lo.sheet.kind, 'smooth'); row('8 BARS'); assert.strictEqual(M.song.perform.smooth, '8 BARS'); V.undo();
      H.frames(1); const h0 = U.perform.hold; tapId('lo.hold'); assert.strictEqual(!!U.perform.hold, !h0, 'HOLD flips'); tapId('lo.hold'); assert.strictEqual(!!U.perform.hold, !!h0);
    });
    while (I(b).length) C.exec('insert.remove', { t: b, slot: 0 });
  };
  return T;
};
