// The tests, by name. Each gets the booted harness H.
'use strict';
module.exports = (H, assert) => {
  const { M, K, V, U, D, L, P } = H;
  const T = {};
  const json = () => M.songJSON ? M.songJSON() : JSON.stringify(M.song);
  const closeAll = () => { K.menu = null; K.dialog = null; K.edit = null; K.drag = null; };
  const keys = t => { V.selectTrack(t); };
  const trackOfMode = mode => M.song.tracks.findIndex(t => (t.mode === 2 ? 1 : t.mode) === mode);
  // states every page is drawn in for the lint: each kind of track, each operator kind
  const STATES = [
    () => keys(trackOfMode(3)),
    () => keys(trackOfMode(0)),
    () => { keys(trackOfMode(1)); U.roll.view = 1; },
    () => { keys(trackOfMode(1)); U.roll.view = 0; },
  ];

  T['boots with the demo song'] = async () => {
    assert(M.song && M.song.tracks.length >= 1, 'a song');
    assert.strictEqual(V.pages.length, 12, 'twelve pages, got ' + V.pages.map(p => p.key));
    assert.strictEqual(M.song.v, 2, 'normalised to version 2');
  };
  T['every page draws, in every kind of track'] = async () => {
    for (const st of STATES) { st(); for (const p of V.pages) { H.page(p.key); assert(K.hits.length > 20, p.key + ' has controls'); } }
    assert.strictEqual(V.errors.length, 0, V.errors.slice(0, 2).join('\n'));
  };

  // ------------------------------------------------------------------ the sweep: every control, clicked
  T['click every control on every page'] = async () => {
    const saved = json(); let clicked = 0;
    for (const st of STATES.slice(0, 2)) for (const p of V.pages) {
      st(); H.page(p.key);
      const ids = K.hits.filter(h => (h.click || h.down) && h.layer === 0 && !/^page\./.test(h.id) && !/^kb\.|^k\d/.test(h.id)).map(h => h.id);
      for (const id of ids) {
        H.page(p.key); const h = H.hit(id); if (!h) continue;
        const [x, y] = H.center(h); H.click(x, y); clicked++;
        closeAll(); if (U.page !== p.key) V.go(p.key);
        if (M.song.tracks.length < 2) V.setSong(saved);
      }
      await H.tick(1);
    }
    V.setSong(saved); H.frames(2);
    assert(clicked > 600, 'clicked ' + clicked);
    assert.strictEqual(V.errors.length, 0, V.errors.slice(0, 2).join('\n'));
  };

  // ------------------------------------------------------------------ menus: every pop-up selects
  T['every pop-up menu opens and selects an item'] = async () => {
    let tried = 0;
    for (const st of STATES) for (const p of V.pages) {
      st(); H.page(p.key);
      const picks = K.hits.filter(h => h.kind === 'pick' && h.layer === 0 && h.nopts > 1).map(h => h.id);
      for (const id of picks) {
        H.page(p.key); const h = H.hit(id); if (!h) continue;
        const before = h.get();
        H.click(...H.center(h));
        assert(K.menu && K.menu.id === id, 'menu opens: ' + p.key + ' ' + id);
        H.frames(1);
        const items = K.hits.filter(x => x.menuItem != null && x.menuItem !== before);
        const it = items.find(x => !(K.menu.opts[x.menuItem] || {}).disabled && !(K.menu.opts[x.menuItem] || {}).sep);
        if (!it) { closeAll(); continue; }
        H.click(...H.center(it));
        assert(!K.menu, 'menu closes after a choice: ' + id);
        H.frames(1);
        const now = (H.hit(id) || h).get();
        assert.notStrictEqual(now, before, `choosing an item changes the value: ${p.key} ${id} (${before} -> ${now})`);
        tried++;
      }
    }
    assert(tried > 60, 'menus tried ' + tried);
  };
  T['a menu selects on release too (press, drag, release)'] = async () => {
    H.page('pattern'); keys(trackOfMode(0));
    H.page('pattern');
    const h = H.hit('pat.div'), before = h.get();
    H.down(...H.center(h)); H.frames(1);
    const it = K.hits.find(x => x.menuItem != null && x.menuItem !== before);
    H.move(...H.center(it)); H.frames(1); H.up(...H.center(it)); H.frames(1);
    assert.notStrictEqual(H.hit('pat.div').get(), before, 'value changed on release');
    assert(!K.menu, 'menu closed');
  };

  // ------------------------------------------------------------------ renames
  T['rename a pattern, the song, a track, a scene, a sound'] = async () => {
    H.page('pattern');
    H.clickId('pat.name'); assert(K.edit, 'editing');
    H.key('Backspace'); H.key('Backspace'); H.type('zq'); H.key('Enter');
    assert(/ZQ$/.test(V.pattern().name), 'pattern renamed: ' + V.pattern().name);
    H.clickId('t.name'); for (let i = 0; i < 30; ++i) H.key('Backspace'); H.type('Night Bus'); H.key('Enter');
    assert.strictEqual(M.song.name, 'NIGHT BUS');
    // a track: double-click in the sidebar
    const h = H.hit('trk.1'); H.dbl(...H.center(h)); assert(K.dialog, 'rename dialog');
    for (let i = 0; i < 12; ++i) H.key('Backspace'); H.type('WOBBLE'); H.key('Enter');
    assert.strictEqual(M.song.tracks[1].name, 'WOBBLE');
    // a scene
    H.page('perform'); H.move(...H.center(H.hit('pf.scene0'))); H.frames(1);
    H.clickId('pf.scren0'); assert(K.dialog, 'scene rename dialog');
    for (let i = 0; i < 12; ++i) H.key('Backspace'); H.type('DROP'); H.key('Enter');
    assert.strictEqual(M.song.scenes[0].name, 'DROP');
    H.page('sound'); H.clickId('snd.name'); for (let i = 0; i < 20; ++i) H.key('Backspace'); H.type('GLASS'); H.key('Enter');
    assert.strictEqual(V.patch().name, 'GLASS');
    assert(!JSON.stringify(H.calls).includes('prompt'), 'no window.prompt');
  };

  // ------------------------------------------------------------------ the piano roll
  T['piano roll: click a note to remove it, drag to draw, drag a note to move it'] = async () => {
    keys(trackOfMode(0)); U.roll.fold = 3; H.page('pattern');
    const p = V.pattern(); const n0 = p.notes.length; assert(n0 > 0, 'notes to click');
    const grid = H.hit('roll.grid');
    const rows = [...new Set(p.notes.map(n => n.n))].sort((a, b) => b - a), rh = grid.h / rows.length, sw = grid.w / p.len;
    const nt = p.notes[0], r = rows.indexOf(nt.n);
    H.click(grid.x + (nt.s + 0.3) * sw, grid.y + (r + 0.5) * rh);
    assert.strictEqual(p.notes.length, n0 - 1, 'a click removed the note');
    assert(!p.notes.includes(nt));
    // draw: drag on empty space makes a note as long as the drag
    U.roll.fold = 0; U.roll.chord = 0; V.tr().patterns.push(V.INIT.pattern('T', 16)); V.tr().cur = V.tr().patterns.length - 1; H.page('pattern');
    const q = V.pattern(), g2 = H.hit('roll.grid'), sw2 = g2.w / q.len, free = 2;
    const before = q.notes.length;
    H.drag(g2.x + (free + 0.5) * sw2, g2.y + g2.h / 2, g2.x + (free + 3.5) * sw2, g2.y + g2.h / 2);
    assert.strictEqual(q.notes.length, before + 1, 'drew one note');
    const made = q.notes[q.notes.length - 1]; assert.strictEqual(made.l, 4, 'four steps long, got ' + made.l);
    // drag it along: it moves, it is not removed
    H.drag(g2.x + (free + 0.5) * sw2, g2.y + g2.h / 2, g2.x + (free + 2.5) * sw2, g2.y + g2.h / 2);
    assert(q.notes.includes(made), 'still there'); assert.strictEqual(made.s, free + 2, 'moved two steps');
  };
  T['piano roll folds: NONE, SCALE, CHORD, ACTIVE'] = async () => {
    keys(trackOfMode(0)); const p = V.pattern(); if (!p.notes.length) p.notes.push({ s: 0, n: 62, l: 2, v: 100, p: 100, c: 0, r: 1, o: 0 });
    const counts = [];
    for (let f = 0; f < 4; ++f) { U.roll.fold = f; H.page('pattern'); counts.push(K.hits.filter(h => /^roll\.key/.test(h.id)).length); }
    const distinct = new Set(p.notes.map(n => n.n)).size;
    assert.strictEqual(counts[3], distinct, 'ACTIVE shows the rows with notes: ' + counts);
    assert(counts[1] < 73 && counts[1] > 0, 'SCALE folds: ' + counts);
    assert(counts[2] > 0 && counts[2] <= counts[1] + 12, 'CHORD folds: ' + counts);
    // the fold menu itself
    U.roll.fold = 0; H.page('pattern'); H.clickId('pat.fold'); H.frames(1);
    H.click(...H.center(K.hits.find(h => h.menuItem === 3))); assert.strictEqual(U.roll.fold, 3);
  };
  T['drum grid: hits, accents; 303 steps: gate, slide, accent'] = async () => {
    keys(trackOfMode(3)); H.page('pattern'); const p = V.pattern();
    const g = H.hit('dg.grid'), sw = g.w / p.len, rh = g.h / 8;
    const step = Array.from({ length: p.len }, (_, s) => s).find(s => !p.notes.some(n => n.n === 7 && n.s === s));
    const n0 = p.notes.length;
    H.click(g.x + (step + 0.5) * sw, g.y + 7.5 * rh); assert.strictEqual(p.notes.length, n0 + 1, 'a hit');
    H.click(g.x + (step + 0.5) * sw, g.y + 7.5 * rh, { shiftKey: true }); assert.strictEqual(p.notes.find(n => n.n === 7 && n.s === step).a, 1, 'shift-click accents');
    H.click(g.x + (step + 0.5) * sw, g.y + 7.5 * rh); assert.strictEqual(p.notes.length, n0, 'a click removes the hit');
    keys(trackOfMode(1)); U.roll.view = 1; H.page('pattern');
    const q = V.pattern(), sl = H.hit('st.slide'), s2 = sl.w / q.len;
    const at = q.notes[0].s;
    H.click(sl.x + (at + 0.5) * s2, sl.y + sl.h / 2); assert.strictEqual(q.notes.find(n => n.s === at).g, 1, 'slide on');
    const ac = H.hit('st.accent'); H.click(ac.x + (at + 0.5) * s2, ac.y + ac.h / 2); assert.strictEqual(q.notes.find(n => n.s === at).a, 1, 'accent on');
    const gt = H.hit('st.gate'); const len0 = q.notes.length; H.click(gt.x + (at + 0.5) * s2, gt.y + gt.h / 2); assert.strictEqual(q.notes.length, len0 - 1, 'gate off rests the step');
    assert(H.hit('pat.glide') && H.hit('pat.gmode') && H.hit('pat.acc'), 'glide and accent up front');
    U.roll.view = 0;
  };

  // ------------------------------------------------------------------ the song as a PNG
  T['song PNG: export then import gives the same song, byte for byte'] = async () => {
    const before = json();
    const png = await L.songPNG();
    assert(png[0] === 137 && png[1] === 80, 'a PNG');
    const chunks = P.chunks(png).map(c => c.type);
    assert(chunks.includes('stLa'), 'carries stLa: ' + chunks);
    assert(chunks.includes('tEXt') || chunks.includes('iTXt'), 'readable metadata: ' + chunks);
    const r = await P.importSong(png); assert.strictEqual(r.json, before, 'the JSON inside');
    // through the screen: export, then import that file
    await V.exportSong(); assert(H.saved.exported && H.saved.exported.mime === 'image/png', 'exported a PNG');
    M.song.name = 'CHANGED'; M.song.bpm = 77;
    H.saved.importNext = { name: 'x.png', base64: H.saved.exported.base64 };
    await V.importSong(); await H.tick(2);
    assert.strictEqual(json(), before, 'imported song is byte-equal');
    assert(png.length < 60000, 'tight: ' + png.length + ' bytes');
  };
  T['save to the disk box and open it again'] = async () => {
    const before = json();
    await V.saveSong('BOXED'); assert(H.saved.songs.has('BOXED'), 'saved');
    M.song.bpm = 199;
    V.go('files'); U.files.tab = 1; H.frames(2); await H.tick(3); H.frames(2);
    const disk = K.hits.find(h => /^fl\.disk\d/.test(h.id) && h.tip.includes('BOXED')); assert(disk, 'the disk is in the box');
    H.click(...H.center(disk)); assert(K.dialog, 'asks first');
    H.clickId('dlg.b1'); await new Promise(r => setTimeout(r, 80)); H.frames(1);
    const o = JSON.parse(json()), b = JSON.parse(before); assert.strictEqual(o.bpm, b.bpm); assert.strictEqual(o.name, 'BOXED');
  };

  // ------------------------------------------------------------------ mangles
  T['mangles: add from a menu for the mode, edit, reorder, bypass, bake'] = async () => {
    const t = trackOfMode(3); keys(t); H.page('mangle');
    const tr = M.song.tracks[t]; tr.mangles = [];
    H.clickId('mg.add'); H.frames(1);
    const labels = K.menu.opts.map(o => o.label);
    assert(labels.includes('EUCLID') && !labels.includes('ARP') && !labels.includes('ACID'), 'drum mangles only: ' + labels);
    H.click(...H.center(K.hits.find(h => h.menuItem === labels.indexOf('EUCLID')))); assert.strictEqual(tr.mangles[0].type, 'EUCLID');
    H.frames(1); const hits0 = tr.mangles[0].p.hits; const f = H.hit('mg.p.hits'); K.wheel(...H.center(f), -1); H.frames(1);
    assert.strictEqual(tr.mangles[0].p.hits, hits0 + 1, 'edited');
    H.clickId('mg.add'); H.frames(1); H.click(...H.center(K.hits.find(h => h.menuItem === K.menu.opts.findIndex(o => o.label === 'VELOCITY'))));
    assert.strictEqual(tr.mangles.length, 2);
    H.clickId('mg.up1'); assert.strictEqual(tr.mangles[0].type, 'VELOCITY', 'reordered');
    H.clickId('mg.on0'); assert.strictEqual(tr.mangles[0].on, 0, 'bypassed'); H.clickId('mg.on0');
    // mono tracks get the 303 ones
    keys(trackOfMode(1)); H.page('mangle'); H.clickId('mg.add'); H.frames(1);
    assert(K.menu.opts.some(o => o.label === 'ACID') && K.menu.opts.some(o => o.label === 'SLIDE'), 'mono mangles'); closeAll();
    keys(t); H.page('mangle'); U.mangle.into = 0;
    H.clickId('mg.bake'); await new Promise(r => setTimeout(r, 80)); H.frames(1);
    assert(H.calls.some(c => c[0] === 'bake' && c[1] === t), 'asked the engine to bake');
    assert.strictEqual(V.pattern().notes.length, 3, 'the baked notes are the pattern');
    assert(tr.mangles.every(m => !m.on), 'bypassed after baking');
  };

  // ------------------------------------------------------------------ perform
  T['perform: gestures ramp in the engine with the chosen smoothing'] = async () => {
    H.page('perform'); H.clickId('pf.smooth.3'); assert.strictEqual(M.song.perform.smooth, '1 BAR');
    const n0 = H.calls.filter(c => c[0] === 'ramp').length;
    const c = H.hit('pf.CUTOFF.1'); H.drag(c.x + 2, c.y + c.h / 2, c.x + c.w - 4, c.y + c.h / 2); await H.tick(2);
    const ramps = H.calls.filter(c2 => c2[0] === 'ramp').slice(n0);
    assert(ramps.length >= 1, 'a ramp');
    const last = ramps[ramps.length - 1];
    assert.strictEqual(last[1], D.param(1, 'CUTOFF'), 'the cutoff of track 2'); assert.strictEqual(last[3], '1 BAR', 'smoothed over a bar'); assert(last[2] > 100, 'towards the top');
    // master, and the stutter
    const st = H.hit('pf.stutter'); H.down(...H.center(st)); await H.tick(1); H.up(...H.center(st)); await H.tick(1);
    assert(H.calls.filter(c2 => c2[0] === 'stutter').length >= 2, 'stutter on and off');
  };
  T['scenes: clicking a tile launches it once and the music keeps playing'] = async () => {
    const c0 = H.calls.length; H.page('perform'); M.play(); await H.tick(3); H.frames(2);
    assert(M.transport.playing, 'playing');
    const orig = M.launchScene, launched = []; M.launchScene = i => { launched.push(i); return orig(i); };
    for (let k = 0; k < M.song.scenes.length; ++k) {
      H.clickId('pf.scene' + k); await H.tick(2); H.frames(1);
      assert(M.transport.playing, 'still playing after scene ' + k);
      assert.deepStrictEqual(launched, Array.from({ length: k + 1 }, (_, i) => i), 'launched once each, in order');
    }
    assert(!H.calls.slice(c0).some(c => c[0] === 'stop'), 'never stopped');
    M.launchScene = orig;
    const n = M.song.scenes.length; H.clickId('pf.addscene'); assert.strictEqual(M.song.scenes.length, n + 1, 'the + tile adds a scene');
    const tip = H.hit('pf.scene0').tip; assert(/: /.test(tip) && /DRUMS|BASS|KEYS/.test(tip), 'the tile says what it does: ' + tip);
    M.stop(); await H.tick(2);
  };

  // ------------------------------------------------------------------ tracks: 1 to 16
  T['tracks: add, duplicate, reorder, remove, undo'] = async () => {
    const n = M.song.tracks.length;
    H.page('song'); H.clickId('trk.add'); H.frames(1);
    H.click(...H.center(K.hits.find(h => h.menuItem === 2))); // DRUMS
    assert.strictEqual(M.song.tracks.length, n + 1); assert.strictEqual(M.song.tracks[n].mode, 3);
    H.clickId('trk.dup'); assert.strictEqual(M.song.tracks.length, n + 2);
    for (const p of V.pages) H.page(p.key); // every page with ten tracks
    while (M.song.tracks.length < 16) V.addTrack({ name: 'T' + M.song.tracks.length, mode: 0 });
    for (const p of V.pages) H.page(p.key); // and sixteen
    assert.strictEqual(V.errors.length, 0, V.errors.slice(0, 2).join('\n'));
    assert(H.hit('trk.add') && H.hit('trk.add').tip.includes('Sixteen'), 'sixteen is the most');
    const name0 = M.song.tracks[0].name; const h0 = H.hit('trk.0'), h2 = H.hit('trk.2');
    H.drag(...H.center(h0), h2.x + 4, h2.y + h2.h / 2); assert.strictEqual(M.song.tracks[2].name, name0, 'dragged to third');
    const cnt = M.song.tracks.length; V.selectTrack(3); H.frames(1); H.clickId('trk.del'); assert.strictEqual(M.song.tracks.length, cnt - 1, 'removed');
    V.undo(); assert.strictEqual(M.song.tracks.length, cnt, 'undo brings it back');
    while (M.song.tracks.length > n) V.removeTrack(M.song.tracks.length - 1);
  };

  // ------------------------------------------------------------------ the sound page
  T['sound: nine operator kinds, twelve algorithms, glide up front'] = async () => {
    keys(trackOfMode(0)); H.page('sound');
    for (let i = 0; i < D.OPTYPES.length; ++i) { H.clickId('op1.kind'); assert(H.hit('op1.type' + i), 'the kinds pop over'); H.clickId('op1.type' + i); assert.strictEqual(V.patch().ops[1].type, D.OPTYPES[i]); assert(!V.pop, 'closed after a choice'); }
    assert(H.hit('v.glide') && H.hit('v.gmode') && H.hit('v.accent'), 'glide, glide mode, accent');
    H.clickId('snd.init'); assert.strictEqual(V.patch().name, 'INIT');
  };
  T['sound: the algorithm is one small picture; its pop-over picks from all twelve'] = async () => {
    keys(trackOfMode(0)); H.page('sound');
    assert(!H.hit('snd.alg3'), 'the twelve are not on the page until asked');
    for (let a = 0; a < 12; ++a) { H.clickId('snd.algo'); assert.strictEqual(V.pop, 'algos', 'opens'); H.clickId('snd.alg' + a); assert.strictEqual(V.patch().algo, a); assert(!V.pop, 'closes'); }
    H.clickId('snd.algo'); H.clickId('pop.away'); assert(!V.pop, 'a click outside closes it');
  };
  T['sound: an operator card is simple; MORE turns it over to the rest'] = async () => {
    keys(trackOfMode(0)); H.page('sound'); const op = V.patch().ops[0]; op.type = 'OSC'; U.opMore = [0, 0, 0, 0]; H.page('sound');
    assert(H.hit('op0.wave') && H.hit('op0.level') && H.hit('op0.env.a'), 'the front: wave, level, envelope');
    assert(!H.hit('op0.pan') && !H.hit('op0.uni'), 'the rest is under MORE');
    H.clickId('op0.more'); assert(H.hit('op0.pan') && H.hit('op0.uni') && H.hit('op0.fine'), 'MORE shows the rest');
    H.clickId('op0.more'); assert(!H.hit('op0.pan') && H.hit('op0.wave'), 'BACK to the simple card');
  };
  T['sound: on a drum track PRESET is kits only, and a kit loads all eight pads'] = async () => {
    const t = trackOfMode(3); keys(t); H.page('sound'); await H.tick(3);
    H.clickId('snd.preset'); H.frames(1);
    const labels = K.menu.opts.map(o => o.label), kits = (L.presets.kits || []).map(k => k.name), pats = (L.presets.patches || []).map(p => p.name);
    assert(labels.length > 2 && labels.every(l => kits.includes(l) || l === 'INIT KIT'), 'kits only: ' + labels.slice(0, 8));
    assert(!labels.some(l => pats.includes(l) && !kits.includes(l)), 'no patches');
    const i = labels.findIndex(l => l === '909') >= 0 ? labels.indexOf('909') : 1, kit = L.presets.kits.find(k => k.name === labels[i]);
    const before = json(); H.click(...H.center(K.hits.find(h => h.menuItem === i))); H.frames(1);
    assert.deepStrictEqual(M.song.tracks[t].kit.map(p => p.name), kit.kit.slice(0, 8).map(p => p.name), 'all eight pads');
    assert.notStrictEqual(json(), before, 'the song changed'); assert(V.canUndo(), 'and it committed (undo has it)');
    H.clickId('snd.padsnd'); H.frames(1);
    const padNames = new Set([].concat(...L.presets.kits.filter(k => k.kit).map(k => k.kit.map(p => p.name))));
    assert(K.menu.opts.filter(o => !o.sep).every(o => padNames.has(o.label)), 'a pad picks drum sounds only'); closeAll();
    keys(trackOfMode(0)); H.page('sound'); H.clickId('snd.preset'); H.frames(1);
    assert(!K.menu.opts.some(o => kits.includes(o.label) && o.label !== 'INIT'), 'POLY and MONO get patches, not kits'); closeAll();
    V.setSong(before); H.frames(1);
  };
  T['table: draw a frame (a copy of ROM)'] = async () => {
    keys(trackOfMode(0)); U.op = 0; V.patch().ops[0].type = 'TABLE'; V.patch().ops[0].table = 'SAW'; V.patch().ops[0].morph = D.newMorph();
    U.table.set = 0; U.table.view = 0; H.page('table');
    const n = M.song.tables.length, d = H.hit('tb.draw');
    H.drag(d.x + 10, d.y + 10, d.x + d.w - 10, d.y + d.h - 10);
    assert.strictEqual(M.song.tables.length, n + 1, 'a user set'); assert(V.patch().ops[0].table.startsWith('USER'), 'the operator plays the copy');
    for (const id of ['tb.tool.0', 'tb.shape', 'tb.opNORM', 'tb.opINV', 'tb.opREV', 'tb.harm', 'tb.hclr', 'tb.hsaw']) assert(H.hit(id), 'every tool is there: ' + id);
  };
  T['table: the automorph tool adds legs by clicking frames'] = async () => {
    keys(trackOfMode(0)); U.op = 0; const op = V.patch().ops[0]; op.type = 'TABLE'; op.table = 'SAW'; op.pos = 0; op.morph = D.newMorph();
    U.table.set = 0; U.table.view = 1; H.page('table');
    H.clickId('tb.aim'); assert(U.table.aim, 'aiming'); H.frames(1);
    assert.strictEqual(H.hit('tb.f3').cursor, 'bullseye', 'the pointer is a bullseye over a frame');
    H.clickId('tb.f3'); H.clickId('tb.wf5'); H.clickId('tb.f7');
    assert.deepStrictEqual(op.morph.stages.map(s => s.to), [3, 5, 7], 'three legs, from the strip and the waterfall'); assert.strictEqual(op.morph.on, 1); assert.strictEqual(op.morph.from, 0, 'from where it was');
    H.clickId('tb.f7'); assert.deepStrictEqual(op.morph.stages.map(s => s.to), [3, 5], 'a click on the last point takes it back');
    const leg = H.hit('tb.sp.leg0'); assert(leg, 'the time of a leg, on the path'); const t0 = op.morph.stages[0].time;
    H.drag(leg.x + 4, leg.y + 5, leg.x + 60, leg.y + 5); assert(op.morph.stages[0].time > t0, 'drag a leg longer: ' + t0 + ' -> ' + op.morph.stages[0].time);
    H.key('Escape'); assert(!U.table.aim, 'Escape ends the tool');
    H.clickId('tb.mloop'); H.frames(1); assert.deepStrictEqual(K.menu.opts, ['ONCE', 'LOOP', 'BACK AND FORTH']); closeAll();
    // a frame's own menu: MORPH TO HERE
    H.page('table'); const f2 = H.hit('tb.f2'); H.frames(1); H.down(...H.center(f2), { button: 2 }); H.up(...H.center(f2)); H.frames(1);
    assert(K.menu && K.menu.opts.some(o => o.label === 'MORPH TO HERE'), 'right-click a frame: its menu');
    H.click(...H.center(K.hits.find(h => h.menuItem === K.menu.opts.findIndex(o => o.label === 'MORPH TO HERE'))));
    assert.strictEqual(op.morph.stages[op.morph.stages.length - 1].to, 2, 'MORPH TO HERE adds the leg');
  };
  T['table: the cube turns by dragging, a NEW CUBE has dims, the eight corners are weighed'] = async () => {
    keys(trackOfMode(0)); U.op = 0; const op = V.patch().ops[0]; op.type = 'TABLE'; op.table = 'SAW'; U.table.set = 0; U.table.view = 2; H.page('table');
    const n = M.song.tables.length; H.clickId('tb.ncube');
    const cubeSet = M.song.tables[n]; assert(cubeSet && cubeSet.dims.join() === '2,2,2' && cubeSet.frames.length === 8, 'a 2x2x2 cube');
    assert.strictEqual(op.table, cubeSet.name, 'the operator plays it'); H.page('table');
    for (const id of ['tb.pos', 'tb.posY', 'tb.posZ']) assert(H.hit(id), 'X Y Z: ' + id);
    op.pos = 64; op.posY = 64; op.posZ = 64; op.morph = { on: 0, from: 0, stages: [], loop: 0 }; H.page('table');
    const cb = H.hit('tb.cube'), ws = H.texts.filter(t => /^\d+%$/.test(t.s) && t.x >= cb.x && t.x <= cb.x + cb.w && t.y >= cb.y && t.y <= cb.y + cb.h); assert.strictEqual(ws.length, 8, 'eight weights at the centre: ' + ws.map(t => t.s));
    const r0 = Object.assign({}, U.table.rot), c = H.hit('tb.cube');
    H.drag(c.x + c.w / 2, c.y + c.h / 2, c.x + c.w / 2 + 80, c.y + c.h / 2 + 30);
    assert(U.table.rot.yaw !== r0.yaw && U.table.rot.pitch !== r0.pitch, 'it turned');
    H.clickId('tb.reset'); assert.strictEqual(U.table.rot.yaw, r0.yaw, 'and back');
    H.clickId('tb.aim'); H.frames(1); const lat = K.hits.find(h => h.id === 'tb.cube'); assert.strictEqual(lat.cursor, 'bullseye');
    H.clickId('tb.aim');
  };
  T['band: the genres, a build, a member, a path'] = async () => {
    U.band.list = 0; H.page('band'); assert(K.hits.some(h => h.id === 'bd.map'), 'the map');
    H.clickId('bd.dice'); assert(U.band.genre, 'a genre');
    U.band.list = 1; H.page('band'); assert(K.hits.some(h => /^bd\.list\.\d/.test(h.id)), 'the list'); U.band.list = 0;
    H.page('band'); H.clickId('bd.build'); assert(K.dialog, 'asks first'); H.clickId('dlg.b1'); await H.tick(3); H.frames(1);
    assert(M.song.band && M.song.band.genre, 'built: ' + JSON.stringify(M.song.band));
    V.undo(); H.frames(1);
  };

  // ------------------------------------------------------------------ the lint: no text overflows, every control has a tooltip
  T['layout lint: no text overflows anywhere, every control has a tooltip'] = async () => {
    K.lint.clear(); K.tipless.clear();
    for (const st of STATES) for (const p of V.pages) {
      st(); H.page(p.key);
      if (p.key === 'files') for (let t = 0; t < 4; ++t) { U.files.tab = t; H.frames(1); }
      if (p.key === 'band') { U.band.list = 1; H.frames(1); U.band.list = 0; }
    }
    // the pop-overs and the backs of the cards too
    keys(trackOfMode(0)); H.page('sound'); for (const pop of ['algos', 'kind0', 'kind1']) { V.pop = pop; H.frames(1); } V.pop = null;
    for (const ty of D.OPTYPES) { V.patch().ops[2].type = ty; U.opMore = [0, 0, 0, 0]; H.frames(1); U.opMore = [0, 0, 1, 0]; H.frames(1); } U.opMore = [0, 0, 0, 0];
    const saved = json(), op0 = V.patch().ops[0]; U.op = 0; op0.type = 'TABLE'; op0.table = D.tableSets(M.song)[0].name; U.table.set = 0;
    op0.morph = { on: 1, from: 0, stages: [{ to: 2, time: 400, sync: 0 }, { to: 5, time: 800, sync: 5 }], loop: 2 };
    for (const v of [0, 1, 2]) { U.table.view = v; H.page('table'); U.table.aim = true; H.frames(1); U.table.aim = false; }
    V.setSong(saved); H.frames(1);
    // menus too
    H.page('sound'); H.clickId('snd.preset'); H.frames(1); closeAll();
    H.page('pattern'); H.clickId('pat.groove'); H.frames(1); closeAll();
    const over = [...K.lint.values()].slice(0, 80).map(l => `${l.id} "${l.text}" needs ${l.need} has ${l.have}`);
    assert.strictEqual(K.lint.size, 0, 'text overflows:\n' + over.join('\n'));
    assert.strictEqual(K.tipless.size, 0, 'controls without a tooltip: ' + [...K.tipless].slice(0, 12).join(', '));
  };
  // ------------------------------------------------------------------ the pixel rule: everything is drawn in logical pixels, through gfx
  T['pixel lint: no raw canvas strokes outside gfx.js, nothing thinner than a logical pixel'] = async () => {
    const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '../../ui/os');
    const files = fs.readdirSync(dir).map(f => path.join(dir, f)).concat(fs.readdirSync(path.join(dir, 'views')).map(f => path.join(dir, 'views', f))).filter(f => f.endsWith('.js') && !f.endsWith('gfx.js'));
    const RAW = /\.(stroke|strokeRect|strokeText|lineTo|moveTo|arc|arcTo|ellipse|bezierCurveTo|quadraticCurveTo|fillRect|drawImage|getContext|createPattern)\(|lineWidth\s*=/;
    const bad = [];
    for (const f of files) fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (RAW.test(l)) bad.push(path.basename(f) + ':' + (i + 1) + ' ' + l.trim().slice(0, 90)); });
    assert.deepStrictEqual(bad, [], 'raw canvas drawing outside gfx.js:\n' + bad.join('\n'));
    // and at run time: every page, every state, the context touched only by gfx; every line at least a logical pixel
    const G = H.G, real = G.g, used = [];
    G.g = new Proxy(real, { get(t, k) { if (typeof k === 'string' && /^(stroke|lineTo|moveTo|arc|fillRect|drawImage|fill|rect|beginPath)$/.test(k)) used.push(k); return t[k]; } });
    const thin = []; const line0 = G.line, poly0 = G.poly, ring0 = G.ring;
    G.line = (a, b, c2, d2, col, wd = 1) => { if (wd < 1) thin.push('line ' + wd); return line0(a, b, c2, d2, col, wd); };
    G.poly = (pts, col, wd = 1, ...r) => { if (col && wd < 1) thin.push('poly ' + wd); return poly0(pts, col, wd, ...r); };
    G.ring = (a, b, r2, col, wd = 1, ...r) => { if (wd < 1) thin.push('ring ' + wd); return ring0(a, b, r2, col, wd, ...r); };
    try { for (const st of STATES) for (const p of V.pages) { st(); H.page(p.key); } U.table.view = 2; H.page('table'); U.table.view = 1; H.page('table'); }
    finally { G.g = real; G.line = line0; G.poly = poly0; G.ring = ring0; }
    assert.deepStrictEqual(used.filter(k => k !== 'restore'), [], 'drawing on the context from outside gfx: ' + used.slice(0, 10));
    assert.deepStrictEqual(thin, [], 'lines thinner than a logical pixel: ' + thin.slice(0, 10));
  };
  // ------------------------------------------------------------------ no panel covers another's controls
  T['layout lint: no panel is drawn over a control'] = async () => {
    const panel0 = K.panel, panels = [];
    K.panel = (x, y, w, h, title, o) => { panels.push({ x, y, w, h, title, at: K.hits.length, page: U.page }); return panel0(x, y, w, h, title, o); };
    const over = [];
    const check = () => { for (const p of panels) for (let i = 0; i < p.at; ++i) { const c = K.hits[i]; if (!c || c.layer || /^(pop\.|menu\.|page\.|trk\.|t\.|tr\.|k\d|kb\.)/.test(c.id) || (!c.click && !c.down)) continue; const ix = Math.min(c.x + c.w, p.x + p.w) - Math.max(c.x, p.x), iy = Math.min(c.y + c.h, p.y + p.h) - Math.max(c.y, p.y); if (ix > 1 && iy > 1) over.push(p.page + ': ' + c.id + ' under the panel ' + p.title); } panels.length = 0; };
    try { for (const st of STATES) for (const p of V.pages) { st(); for (const v of p.key === 'table' ? [0, 1, 2] : [0]) { U.table.view = v; panels.length = 0; H.page(p.key); H.frames(1); check(); } } }
    finally { K.panel = panel0; }
    assert.deepStrictEqual([...new Set(over)], [], 'controls covered by a panel:\n' + [...new Set(over)].slice(0, 20).join('\n'));
  };
  // ------------------------------------------------------------------ the integration: names, the library, the tables, the lanes
  T['samples are named: SOUND, SAMPLE and assigning use the instrument name'] = async () => {
    const t = trackOfMode(3); keys(t); U.pad = 0; H.page('sound');
    const op = V.patch().ops.find(o => o.type === 'SAMPLE'), k = V.patch().ops.indexOf(op);
    assert(op, 'a sample operator on pad 1');
    const label = D.sampleLabel(op); assert(label && label !== 'NONE', 'resolves: ' + JSON.stringify(op.sample));
    assert(H.texts.some(x => x.s === label), 'SOUND shows ' + label);
    H.page('sample');
    assert(!H.texts.some(x => / · \?$/.test(x.s)), 'ON THIS TRACK names every sample');
    const g = D.sampleGroups().find(x => x.cat === 'PIANO') || D.sampleGroups()[0];
    V.useSample(g); assert.strictEqual(V.patch().ops[0].sample, g.group, 'assigning writes the name');
    assert.strictEqual(typeof V.patch().ops[0].sample, 'string');
    void k;
  };
  T['the library: categories from the data, one row an instrument, search'] = async () => {
    H.page('sample');
    const cats = D.sampleCats(), groups = D.sampleGroups();
    for (const c of ['DRUM', 'PIANO', 'GUITAR', 'BASS', 'STRINGS', 'BRASS', 'WIND', 'VOX', 'SYNTH']) assert(cats.includes(c), 'category ' + c + ' in ' + cats);
    assert(groups.length > 100 && groups.length < M.samples.length, groups.length + ' instruments of ' + M.samples.length + ' zones');
    U.sample.cat = 'PIANO'; U.sample.q = ''; H.frames(2);
    const rows = K.hits.filter(h => /^sm\.list\.\d+$/.test(h.id)).length;
    assert.strictEqual(rows, Math.min(groups.filter(g => g.cat === 'PIANO').length, rows), 'a row an instrument');
    assert(K.hits.find(h => h.id === 'sm.list.0').tip.includes('zone'), 'rows show zones');
    H.clickId('sm.q'); H.type('flute'); H.key('Enter'); H.frames(1);
    const hits = K.hits.filter(h => /^sm\.list\.\d+$/.test(h.id));
    assert(hits.length >= 1 && hits.every(h => /FLUTE/.test(h.tip)), 'search finds flutes: ' + hits.map(h => h.tip.split(':')[0]));
    U.sample.q = '';
  };
  T['no pop-up shows [object Object]: inserts, effects, every table from model.js'] = async () => {
    keys(0); H.page('mix');
    H.clickId('mx.itype'); H.frames(1);
    assert(K.menu.opts.every(o => typeof (o.label || o) === 'string' && !/\[object/.test(o.label || o)), 'insert types: ' + K.menu.opts.map(o => o.label));
    assert(K.menu.opts.some(o => o.label === 'TRANCE GATE'));
    H.click(...H.center(K.hits.find(h => h.menuItem === K.menu.opts.findIndex(o => o.label === 'TRANCE GATE')))); H.frames(1);
    assert.strictEqual(V.tr().insert.type, 'TRANCE GATE');
    assert(!H.texts.some(x => /\[object/.test(x.s)), 'nothing on screen says [object');
    for (const p of V.pages) { H.page(p.key); assert(!H.texts.some(x => /\[object/.test(x.s)), p.key + ' says [object'); }
  };
  T['band: drums are lanes, as text and as a grid'] = async () => {
    U.band.list = 0; H.page('band'); for (let i = 0; i < 40; ++i) { H.clickId('bd.dice'); H.frames(1); if (U.band.themes[0]) break; } // ANY is random: some genres have no drums
    const d = U.band.themes[0];
    assert(/^[KSCHOTRB][.xX]+/.test(d) && !/object/.test(d), 'lanes text: ' + d);
    const lanes = H.hit('bd.lanes'); assert(lanes, 'the lane grid');
    const before = d; H.click(lanes.x + 2, lanes.y + 2); assert.notStrictEqual(U.band.themes[0], before, 'a click edits the kick lane');
  };
  T['no window.prompt, alert or confirm anywhere'] = async () => {
    const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '../../ui/os');
    const files = fs.readdirSync(dir).map(f => path.join(dir, f)).concat(fs.readdirSync(path.join(dir, 'views')).map(f => path.join(dir, 'views', f))).filter(f => f.endsWith('.js'));
    for (const f of files) { const s = fs.readFileSync(f, 'utf8'); assert(!/window\.(prompt|alert|confirm)\(|[^.\w]prompt\(|[^.\w]alert\(|[^.\w]confirm\(/.test(s), 'blocking dialog in ' + f); }
  };
  return T;
};
