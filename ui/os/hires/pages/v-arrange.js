// STELLATE 88 page: ARRANGE (song version 3: the song is a chain of scenes). The scene lane on top: the sections in
// order, each a scene for some bars; the first of a scene solid, its later ones ghosts (outlined: the same scene,
// linked). Drag a section to reorder, its right edge to stretch it; duplicate it as a ghost, unlink a ghost, delete.
// Beneath, each track's row is derived: the pattern it plays in each section. Click a cell to choose (the scene
// changes, so its ghosts follow); option-click makes a new scene for that section alone. The chord track, the
// playhead. Left and right on a wheel or a trackpad (or shift and the wheel) scroll the timeline, always; everything
// along it is drawn inside it, never over the names or past its edge. Two views (14.3): ARRANGE, and PERFORM, where each
// track's row is its header and its performance bars (the SET) beside the patterns going by, a row opens to all of its
// controls, and the scenes are tiles to launch. In both, the panel on the right: RECORD, how gestures play, SMOOTH,
// the master's bars and the REMIX.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, E = window.S88Edits, X = window.S88Transport;
const clamp = Host.clamp;
V.add({ key: 'arrange', name: 'ARRANGE', icon: 'pSong', tip: 'Arrange the song as a chain of scenes, or perform it live', draw });
const VIEWS = [['ARRANGE', 'pSong', 'The song: scenes, sections and the patterns each track plays'], ['PERFORM', 'pPerform', 'Play the song live: launch scenes, move each track\'s bars']];
const SIDE = 152; // the panel on the right (RECORD, SMOOTH, the master, the REMIX)
const BW = [8, 16, 32];
// the timeline has no scroll bar (the scroll lint, tests/ui/scroll.js, is told why): it is a canvas a person pans
// directly, by the wheel and a trackpad, and the playhead pans it when it follows; the ruler numbers the bars it shows
K.SCROLL_EXEMPT['^song\\.(ruler|scenes|grid|chords)$'] = "ARRANGE's timeline: panned directly by the wheel, a trackpad and the playhead; the ruler numbers the bars shown";
const view = { gw: 600, total: 64 }; // the timeline's width and length, from the last frame (the scroll commands keep to them)
const maxScroll = () => Math.max(0, view.total - view.gw / BW[U.arrange.zoom]);
const scrollTo = b => { U.arrange.scroll = clamp(b, 0, maxScroll()); };
const rnd = (r, n) => Math.floor(r() * n);
const secArgs = (c, r) => c.s.sections.length ? { k: rnd(r, c.s.sections.length) } : null;
const hasSec = (c, a) => !!c.s.sections[a.k];
const sceneName = (s, k) => (E.sceneOf(s, k) || {}).name || '?';
const progName = (s, t, v) => { const tr = s.tracks[t] || {}; return v > 0 ? ((tr.programs || [])[v - 1] || {}).name || 'SOUND ' + (v + 1) : (tr.patch && tr.patch.name) || tr.name || 'ITS OWN SOUND'; };

C.need('arrange.section', hasSec, 'a section of the song (k)');
C.defs('arrange', [
  { id: 'arrange.view', args: { v: 'int' }, label: 'VIEW', noIcon: 'its label', short: (c, a) => (VIEWS[a.v] || VIEWS[0])[0], icon: (c, a) => (VIEWS[a.v] || VIEWS[0])[1], on: (c, a) => (U.arrange.view | 0) === a.v, tip: (c, a) => (VIEWS[a.v] || VIEWS[0])[2], gen: (c, r) => ({ v: rnd(r, 2) }), run: (c, a) => { U.arrange.view = a.v ? 1 : 0; } },
  { id: 'arrange.zoom', args: { d: 'int' }, whyNot: (c, a) => a.d > 0 ? 'Zoomed in all the way' : 'Zoomed out all the way', label: 'ZOOM', noIcon: 'its label is the zoom', short: (c, a) => a.d < 0 ? '−' : '+', tip: (c, a) => a.d < 0 ? 'Zoom out: more of the song' : 'Zoom in: wider bars', when: (c, a) => U.arrange.zoom + a.d >= 0 && U.arrange.zoom + a.d < BW.length,
    gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }), run: (c, a) => { U.arrange.zoom = clamp(U.arrange.zoom + a.d, 0, BW.length - 1); scrollTo(U.arrange.scroll); } },
  { id: 'arrange.follow', args: {}, label: 'FOLLOW', icon: 'right', on: () => !!U.arrange.follow, tip: 'Follow the playhead', gen: () => ({}), run: () => { U.arrange.follow = U.arrange.follow ? 0 : 1; } },
  { id: 'arrange.scroll', args: { by: 'num' }, label: 'SCROLL THE SONG', icon: 'right', tip: 'Scroll along the song', gen: (c, r) => ({ by: (r() - 0.5) * 16 }), run: (c, a) => { scrollTo(a.to != null ? a.to : U.arrange.scroll + a.by); U.arrange.manualAt = K.now(); } },
  { id: 'section.select', args: { k: 'int' }, label: 'A SECTION', icon: 'scene', requires: ['arrange.section'], tip: (c, a) => { const g = E.isGhost(c.s, a.k); return sceneName(c.s, a.k) + (g ? ' (a ghost of an earlier section)' : ''); }, gen: secArgs, run: (c, a) => { U.arrange.at = a.k; } },
  { id: 'section.add', args: {}, label: 'ADD A SECTION', short: 'SECTION', icon: 'plus', tip: 'Add a scene of what the tracks play now, after the chosen section', when: c => E.sceneRoom(c.s) && c.s.sections.length < 512, whyNot: c => E.sceneRoom(c.s) ? '' : E.SCENES_FULL, gen: () => ({}),
    run: c => { const at = Math.min(c.s.sections.length, (U.arrange.at | 0) + 1), cap = E.captureScene(c.s, { color: 't' + (c.s.scenes.length % 8), at, bars: 4 }), id = cap[0].items[0].id; U.arrange.at = at; Host.say('Added ' + cap[0].items[0].name); return cap.concat(E.addSection(c.s, at, id, 4)); } },
  { id: 'section.ghost', args: { k: 'int' }, whyNot: 'The song holds 512 sections at most', label: 'DUPLICATE AS A GHOST', short: '', icon: 'dup', when: (c, a) => hasSec(c, a) && c.s.sections.length < 512, tip: 'Repeat this section as a ghost that changes with it', gen: secArgs, run: (c, a) => { U.arrange.at = a.k + 1; return E.ghostSection(c.s, a.k); } },
  { id: 'section.unlink', args: { k: 'int' }, label: 'UNLINK', short: 'UNLINK', icon: 'link', when: (c, a) => hasSec(c, a) && E.isGhost(c.s, a.k) && E.sceneRoom(c.s), whyNot: c => E.sceneRoom(c.s) ? '' : E.SCENES_FULL, tip: 'Make this ghost its own scene', gen: secArgs, run: (c, a) => E.unlinkSection(c.s, a.k) },
  { id: 'section.remove', args: { k: 'int' }, writes: ['sections'], label: 'REMOVE THE SECTION', icon: 'trash', requires: ['arrange.section'], tip: 'Remove the section from the song. Its scene stays', gen: secArgs, run: (c, a) => E.removeSection(c.s, a.k) },
  { id: 'section.move', args: { k: 'int', to: 'int' }, label: 'MOVE A SECTION', icon: 'hand', when: (c, a) => hasSec(c, a) && a.to >= 0 && a.to < c.s.sections.length && a.to !== a.k, tip: 'Move a section along the song', gen: (c, r) => c.s.sections.length > 1 ? { k: rnd(r, c.s.sections.length), to: rnd(r, c.s.sections.length) } : null, run: (c, a) => { U.arrange.at = a.to; return E.moveSection(c.s, a.k, a.to); } },
  { id: 'section.bars', args: { bars: 'int', k: 'int' }, label: 'STRETCH A SECTION', icon: 'right', when: (c, a) => hasSec(c, a) && a.bars >= 1, tip: 'Set how many bars a section plays', gen: (c, r) => { const x = secArgs(c, r); return x ? Object.assign(x, { bars: 1 + rnd(r, 16) }) : null; }, run: (c, a) => E.sectionBars(c.s, a.k, clamp(Math.round(a.bars), 1, 256)) },
  // a click on a section: the song from its start (stopped: now; playing: from the next bar); a scene looping: its
  // scene loops instead, from the next bar (the statechart's SECTION)
  { id: 'section.launch', args: { k: 'int' }, label: 'PLAY FROM HERE', icon: 'play', requires: ['arrange.section'],
    tip: () => X.looping(V.chart()) ? 'Loop this scene from the next bar' : V.playing() ? 'Play the song from here at the next bar' : 'Play the song from here',
    gen: secArgs, run: (c, a) => { V.transport({ type: 'SECTION', k: a.k, i: E.sceneIndex(c.s, c.s.sections[a.k].scene) }); } },
  // a click on the ruler: the song from that bar (from the next bar if it plays)
  { id: 'arrange.locate', args: { bar: 'int' }, label: 'PLAY FROM A BAR', icon: 'play', when: (c, a) => Number.isInteger(a.bar) && a.bar >= 0 && a.bar < Math.max(1, E.songBars(c.s)),
    tip: (c, a) => 'Play the song from bar ' + ((a.bar | 0) + 1), gen: (c, r) => ({ bar: rnd(r, Math.max(1, E.songBars(c.s))) }), run: (c, a) => { V.transport({ type: 'LOCATE', bar: a.bar }); } },
  { id: 'cell.set', args: { alone: 'bool?', k: 'int', p: 'int', t: 'int' }, label: 'A TRACK IN A SECTION', icon: 'pPattern', when: (c, a) => hasSec(c, a) && !!c.s.tracks[a.t] && (a.p === -1 || !!c.s.tracks[a.t].patterns[a.p]) && (!a.alone || E.sceneRoom(c.s)), whyNot: (c, a) => a.alone && !E.sceneRoom(c.s) ? E.SCENES_FULL : '',
    tip: (c, a) => (a.p === -1 ? 'Rest' : 'Play ' + ((c.s.tracks[a.t] || {}).patterns || [])[a.p].name) + (a.alone ? ' in this section only' : ' in ' + sceneName(c.s, a.k) + ' (its ghosts too)'),
    gen: (c, r) => { const x = secArgs(c, r); if (!x) return null; const t = rnd(r, c.s.tracks.length); return Object.assign(x, { t, p: rnd(r, c.s.tracks[t].patterns.length + 1) - 1, alone: r() < 0.3 }); },
    run: (c, a) => E.setCell(c.s, a.k, a.t, a.p, !!a.alone) },
  // the scenes, from the SCENES row: every scene (placed in the song or not) to launch or to add as a section; a
  // section's menu (right-click): launch, rename, colour, ghost, unlink, remove, delete its scene
  { id: 'menu.scenes', args: { open: 'fn?' }, label: 'SCENES', icon: 'scene', tip: 'Every scene in the song: launch one', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'menu.toSong', args: { open: 'fn?' }, label: 'TO THE SONG', short: 'ADD', icon: 'plus', tip: 'Add a scene to the end of the song', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'section.append', args: { i: 'int' }, whyNot: 'The song holds 512 sections at most', label: 'ADD TO THE SONG', icon: 'plus', when: (c, a) => !!c.s.scenes[a.i] && c.s.sections.length < 512, tip: (c, a) => 'Scene ' + ((c.s.scenes[a.i] || {}).name || '') + ' at the end of the song, for four bars',
    gen: (c, r) => c.s.scenes.length ? { i: rnd(r, c.s.scenes.length) } : null, run: (c, a) => { U.arrange.at = c.s.sections.length; return E.addSection(c.s, c.s.sections.length, c.s.scenes[a.i].id, 4); } },
  { id: 'scene.color', args: { i: 'int' }, label: 'ANOTHER COLOUR', icon: 'fill', when: (c, a) => !!c.s.scenes[a.i], tip: 'Give the scene the next colour', gen: (c, r) => c.s.scenes.length ? { i: rnd(r, c.s.scenes.length) } : null,
    run: (c, a) => { const cols = G.TRACK, now = cols.indexOf(c.s.scenes[a.i].color); return [O.set(['scenes', a.i, 'color'], cols[(now + 1 + cols.length) % cols.length])]; } },
  { id: 'menu.section', args: { open: 'fn?' }, label: 'THIS SECTION', icon: 'caret', tip: 'Section menu: launch, rename, colour, ghost, unlink, remove', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  // NEW NOTES: an empty pattern for this track, as long as the section, placed in it, and NOTES open on it to write
  { id: 'cell.newNotes', args: { alone: 'bool?', k: 'int', t: 'int' }, label: 'NEW NOTES', icon: 'newnotes', when: (c, a) => hasSec(c, a) && !!c.s.tracks[a.t] && c.s.tracks[a.t].patterns.length < 64 && (!a.alone || E.sceneRoom(c.s)), whyNot: (c, a) => a.alone && !E.sceneRoom(c.s) ? E.SCENES_FULL : '',
    tip: (c, a) => 'New empty notes for ' + (c.s.tracks[a.t] || c.tr).name + (a.alone ? ', this section only' : ''),
    gen: (c, r) => { const x = secArgs(c, r); return x ? Object.assign(x, { t: rnd(r, c.s.tracks.length), alone: r() < 0.3 }) : null; },
    run: (c, a) => {
      const tr = c.s.tracks[a.t], sec = c.s.sections[a.k], sc = E.sceneOf(c.s, a.k) || {}, names = new Set(tr.patterns.map(p => p.name));
      // its name: the scene's (a CHORUS gets a CHORUS) if free, else the next letter
      let name = String(sc.name || '').replace(/[^A-Z0-9 ]/gi, '').trim().toUpperCase().slice(0, 12);
      if (!name || names.has(name) || window.S88Names.generic(name)) { name = ''; for (let i = 0; i < 26 * 3 && !name; ++i) { const n = i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(65 + Math.floor(i / 26) - 1) + String.fromCharCode(65 + i % 26); if (!names.has(n)) name = n; } }
      const spb = [8, 16, 32, 12, 24][tr.div | 0] || 16, len = Math.max(1, Math.min(64, sec.bars * spb)), pi = tr.patterns.length;
      const ops = [O.insert(['tracks', a.t, 'patterns'], pi, M.newPattern(name, len))].concat(E.setCell(c.s, a.k, a.t, pi, !!a.alone), [O.set(['tracks', a.t, 'cur'], pi)]);
      V.selectTrack(a.t); U.roll.tool = 0; U.roll.sel = []; U.roll.lane = -1; U.arrange.at = a.k; V.go('notes');
      Host.say('New notes for ' + tr.name + ': ' + name + ', ' + len + ' steps' + (len < sec.bars * spb ? ' (it loops)' : ''));
      return ops;
    } },
  // a drum track's pads in a section: the scene drops one (no kick in the breakdown) without a new pattern
  { id: 'cell.pad', args: { alone: 'bool', k: 'int', pad: 'int', t: 'int' }, label: 'A PAD IN A SECTION', icon: 'mute', when: (c, a) => hasSec(c, a) && !!c.s.tracks[a.t] && c.s.tracks[a.t].mode === 3 && Number.isInteger(a.pad) && a.pad >= 0 && a.pad < 8 && (!a.alone || E.sceneRoom(c.s)),
    whyNot: (c, a) => a.alone && !E.sceneRoom(c.s) ? E.SCENES_FULL : '',
    on: (c, a) => !!((E.scenePads(E.sceneOf(c.s, a.k), a.t) >> a.pad) & 1),
    tip: (c, a) => ((E.scenePads(E.sceneOf(c.s, a.k), a.t) >> a.pad) & 1 ? 'Play ' : 'Drop ') + V.padName(c.s.tracks[a.t], a.pad) + (a.alone ? ' in this section only' : ' in ' + sceneName(c.s, a.k) + ' (its ghosts too)'),
    gen: (c, r) => { const x = secArgs(c, r), ds = c.s.tracks.map((t, i) => t.mode === 3 ? i : -1).filter(i => i >= 0); return x && ds.length ? Object.assign(x, { t: ds[rnd(r, ds.length)], pad: rnd(r, 8), alone: r() < 0.2 }) : null; },
    needs: c => c.s.tracks.some(t => t.mode === 3) ? null : ['track.add', { mode: 3 }],
    run: (c, a) => E.setCellPad(c.s, a.k, a.t, a.pad, !!a.alone) },
  // the sound for this section (section 22, a program change): at the section's start the track switches to another of its sounds, and stays
  { id: 'section.pc', args: { k: 'int', t: 'int', v: 'int' }, label: (c, a) => a.v < 0 ? 'NO CHANGE' : 'SOUND ' + (a.v + 1), icon: 'pSound', when: (c, a) => hasSec(c, a) && !!c.s.tracks[a.t] && a.v >= -1 && a.v <= (c.s.tracks[a.t].programs || []).length,
    on: (c, a) => hasSec(c, a) && ((c.s.sections[a.k].pc || [])[a.t] != null ? c.s.sections[a.k].pc[a.t] : -1) === a.v,
    tip: (c, a) => a.v < 0 ? 'No change here: the sound before plays on' : 'Switch to ' + progName(c.s, a.t, a.v) + ' where this section starts',
    gen: (c, r) => { const x = secArgs(c, r); if (!x) return null; const t = rnd(r, c.s.tracks.length); return Object.assign(x, { t, v: rnd(r, (c.s.tracks[t].programs || []).length + 2) - 1 }); },
    run: (c, a) => E.setPc(c.s, a.k, a.t, a.v) },
  { id: 'menu.cell', args: { open: 'fn?' }, label: 'CHOOSE THE PATTERN', icon: 'pPattern', tip: 'Choose the pattern this track plays in this section', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
]);

function draw(r) {
  const s = M.song;
  const perf = (U.arrange.view | 0) === 1;
  const c0 = V.header(r, perf ? 'PERFORM' : 'ARRANGE', perf ? 'pPerform' : 'pSong'), c = { x: c0.x, y: c0.y, w: c0.w - SIDE, h: c0.h };
  const hy = r.y + 4, at = U.arrange.at = clamp(U.arrange.at | 0, 0, Math.max(0, s.sections.length - 1)), A = { k: at };
  if (!perf) {
    K.button('song.add', r.x + 150, hy, 86, 18, { cmd: 'section.add', primary: true });
    K.button('song.ghost', r.x + 240, hy, 26, 18, { cmd: 'section.ghost', args: A, label: '' });
    K.button('song.unlink', r.x + 270, hy, 74, 18, { cmd: 'section.unlink', args: A });
    K.button('song.del', r.x + 348, hy, 26, 18, { cmd: 'section.remove', args: A, label: '' });
    // the chosen section's length, to type (or drag its grip in the SCENES row)
    if (s.sections[at]) K.field('song.bars', r.x + 378, hy, 70, 18, { cmd: 'section.bars', args: { k: at, bars: (s.sections[at] || {}).bars || 1 }, get: () => (s.sections[at] || {}).bars || 1, set: v => C.exec('section.bars', { k: at, bars: v }), min: 1, max: 256, step: 1, def: 4, fmt: v => v + (v === 1 ? ' BAR' : ' BARS'), tip: 'Length of the chosen section, in bars' });
    K.label('song.len', r.x + 714, hy + 9, r.w - 126 - 714 - 6, E.songBars(s) + ' BARS', 'g11', 'small');
  } else V.PERF_SETS.forEach((st, v) => K.button('pf.set.' + v, r.x + 150 + v * 56, hy, 54, 18, { cmd: 'perform.set', args: { v }, col: 'amber', ink: 'ink', font: 'small' }));
  const zx = perf ? 382 : 456;
  K.button('song.zoomout', r.x + zx, hy, 22, 18, { cmd: 'arrange.zoom', args: { d: -1 } });
  K.button('song.zoomin', r.x + zx + 24, hy, 22, 18, { cmd: 'arrange.zoom', args: { d: 1 } });
  K.button('song.follow', r.x + zx + 52, hy, 26, 18, { cmd: 'arrange.follow', label: '' });
  V.trackTools(r.x + zx + 90, hy, 18); // (the tracks are the rows: no list beside the page)
  K.tabs('song.view', r.x + r.w - 126, hy, VIEWS.length * 60 - 2, 18, VIEWS.map((vw, v) => ({ id: 'song.view.' + v, cmd: 'arrange.view', args: { v }, icon: null })), { col: 'select', font: 'small' });
  V.perfPanel(c0.x + c0.w - SIDE + 2, c.y, SIDE - 8, c.h - 6);
  // ---- the timeline: its viewport is gx..gx+gw; everything along it is clipped to that
  const labW = perf ? 6 + V.PERF_HEAD + V.PERF_W : 168, gx = c.x + labW, gw = c.w - labW - 6, bw = BW[U.arrange.zoom], visBars = gw / bw;
  const total = Math.max(E.songBars(s) + 8, Math.ceil(visBars));
  view.gw = gw; view.total = total;
  const T = M.transport || {}, songPlaying = V.playing(), starts0 = []; { let b = 0; s.sections.forEach(x => { starts0.push(b); b += x.bars * (x.repeat || 1); }); }
  // where the playhead is: the song's bar; looping a scene, inside the first section of that scene (the patterns go by)
  let pb = (T.posSteps || 0) / 16;
  if (songPlaying && T.mode !== 'SONG') { const sc = s.scenes[M.status && M.status.scene >= 0 ? M.status.scene : s.curScene] || {}, k = s.sections.findIndex(x => x.scene === sc.id);
    pb = k < 0 ? -1 : starts0[k] + pb % Math.max(1, s.sections[k].bars * (s.sections[k].repeat || 1)); }
  if (songPlaying && U.arrange.follow && K.now() - (U.arrange.manualAt || -1e9) > 2000 && (pb < U.arrange.scroll || pb > U.arrange.scroll + visBars - 1)) scrollTo(Math.floor(pb) - 1);
  U.arrange.scroll = clamp(U.arrange.scroll, 0, Math.max(0, total - visBars));
  const b0 = U.arrange.scroll, bx = b => gx + (b - b0) * bw, first = Math.floor(b0), last = Math.ceil(b0 + visBars);
  const hwheel = px => C.exec('arrange.scroll', { by: px / bw });
  const vwheel = (d, sh) => C.exec('arrange.scroll', { by: -d * 2 });
  const zwheel = e => K.mouse.meta;
  let y = c.y;
  // the ruler
  G.fill(c.x + 6, y, c.w - 12, 16, 'g12'); G.frame(c.x + 6, y, c.w - 12, 16, 'g6');
  if (perf) { K.label('song.rl', c.x + 12, y + 8, 60, 'TRACKS', 'g4', 'small'); V.perfColHeads(c.x + 6 + V.PERF_HEAD, y, V.PERF_W, 16); }
  else K.label('song.rl', c.x + 12, y + 8, labW - 10, 'BAR', 'g4', 'small');
  G.clip(gx, y, gw, 16);
  for (let b = first; b <= last; ++b) { const xx = bx(b); if (b % 4 === 0) { G.fill(xx, y + 1, 1, 14, 'g5'); if (bw * 4 >= 24) K.elide('song.bar' + b, xx + 3, y + 7, bw * 4 - 4, String(b + 1), 'ink', 'small'); } else G.fill(xx, y + 11, 1, 4, 'g8'); }
  G.unclip();
  // a click on a bar number: the song from that bar (the wheel still scrolls)
  K.region(gx, y, gw, 16, { id: 'song.ruler', cursor: 'finger', cmd: 'arrange.locate', cmds: ['arrange.locate', 'arrange.scroll'], tip: 'Bars. Click one to play the song from it', wheel: vwheel, hwheel,
    click: (mx, my, d) => { if (d && d.moved) return; const bar = Math.floor((mx - gx) / bw + b0); if (bar < E.songBars(s)) C.exec('arrange.locate', { bar }); } });
  y += 18;
  // ---- the scene lane: the sections
  const sy = y, sh = 30, starts = []; { let b = 0; s.sections.forEach((x, k) => { starts.push(b); b += x.bars * (x.repeat || 1); }); }
  G.fill(c.x + 6, sy, c.w - 12, sh, 'g3');
  // its header: every scene (placed or not) to launch, to add to the song, and + SCENE (what plays now, kept)
  const sceneItems = cmd => s.scenes.map((sc, i) => ({ cmd, args: { i }, label: sc.name, icon: 'scene', hint: s.sections.some(x => x.scene === sc.id) ? '' : 'NOT IN SONG' }));
  K.menuButton('song.scmenu', c.x + 10, sy + 6, 84, 18, { cmd: 'menu.scenes', font: 'small', label: 'SCENES', iconSize: 12, menuW: 200, items: () => sceneItems('scene.launch') });
  K.menuButton('song.sctosong', c.x + 98, sy + 6, 40, 18, { cmd: 'menu.toSong', font: 'small', icon: null, menuW: 200, items: () => sceneItems('section.append') });
  K.button('song.scadd', c.x + 142, sy + 6, 22, 18, { cmd: 'scene.capture', label: '', primary: true });
  G.clip(gx, sy, gw, sh);
  s.sections.forEach((x, k) => {
    const sc = E.sceneOf(s, k) || {}, xx = bx(starts[k]) + 1, ww = x.bars * (x.repeat || 1) * bw - 2, ghost = E.isGhost(s, k), sel = k === at, col = sc.color && G.C[sc.color] ? sc.color : 'select';
    if (xx + ww < gx || xx > gx + gw) return;
    if (ghost) { G.fill(xx, sy + 2, ww, sh - 4, 'g2'); G.frame(xx, sy + 2, ww, sh - 4, col); G.frame(xx + 1, sy + 3, ww - 2, sh - 6, col); }
    else { G.fill(xx, sy + 2, ww, sh - 4, col); G.fill(xx, sy + 2, ww, 1, 'white'); G.frame(xx, sy + 2, ww, sh - 4, 'black'); }
    if (sel) G.frame(xx - 1, sy + 1, ww + 2, sh - 2, 'white');
    // the grip on its right edge: drag it to make the section longer or shorter (raised, three dots, its own colour)
    const gx2 = xx + ww - 5, gc = ghost ? col : col + 'd';
    G.fill(gx2, sy + 5, 4, sh - 10, ghost ? 'g3' : col); G.fill(gx2, sy + 5, 4, 1, ghost ? col : col + 'l'); G.fill(gx2, sy + 5, 1, sh - 10, ghost ? col : col + 'l'); G.fill(gx2 + 3, sy + 5, 1, sh - 10, 'black'); G.fill(gx2, sy + sh - 6, 4, 1, 'black');
    for (let q = 0; q < 3; ++q) { G.fill(gx2 + 1, sy + 10 + q * 4, 2, 1, gc); G.fill(gx2 + 1, sy + 11 + q * 4, 2, 1, ghost ? 'white' : col + 'l'); }
    if (K.isDrag('song.scenes') && K.drag.mode === 'stretch' && K.drag.sec === k) { // the length, live, as you drag
      const lab = x.bars + (x.bars === 1 ? ' BAR' : ' BARS'), lw2 = Math.ceil(G.tw(lab, 'small')) + 8, lx = Math.min(xx + ww - lw2 - 7, gx + gw - lw2 - 2);
      G.fill(lx, sy + 8, lw2, 14, 'ink'); G.frame(lx, sy + 8, lw2, 14, 'white'); K.label('song.bars.live', lx + 4, sy + 15, lw2 - 6, lab, 'white', 'small');
    }
    const vx = Math.max(xx, gx), vw = Math.min(xx + ww, gx + gw) - vx;
    if (vw > 14) K.elide('song.sn' + k, vx + 4, sy + 15, vw - 10, (ghost ? '◦ ' : '') + sc.name, ghost ? 'white' : 'ink', 'small');
  });
  G.unclip();
  const secAt = mx => { const b = (mx - gx) / bw + b0; for (let k = 0; k < s.sections.length; ++k) if (b >= starts[k] && b < starts[k] + s.sections[k].bars * (s.sections[k].repeat || 1)) return k; return -1; };
  const secMenu = (k, mx, my) => { const i = E.sceneIndex(s, s.sections[k].scene), items = [{ cmd: 'section.launch', args: { k } }, { cmd: 'scene.rename', args: { i } }, { cmd: 'scene.color', args: { i } }, { cmd: 'section.ghost', args: { k } }, { cmd: 'section.unlink', args: { k } }, { cmd: 'section.remove', args: { k } }, { cmd: 'scene.delete', args: { i } }];
    C.exec('section.select', { k }); C.exec('menu.section', { open: () => K.openMenu('song.secmenu', mx, my + 4, 200, items.map(it => Object.assign(C.itemOpts(it.cmd, it.args), it)), -1, j => C.exec(items[j].cmd, items[j].args), null, 'menu.section') }); };
  const nearEdge = mx => { const b = (mx - gx) / bw + b0; return s.sections.some((x, k) => Math.abs(b - (starts[k] + x.bars * (x.repeat || 1))) * bw < 6); };
  const overEdge = K.mouse.y >= sy && K.mouse.y < sy + sh && K.mouse.x >= gx && K.mouse.x < gx + gw && nearEdge(K.mouse.x);
  K.region(gx, sy, gw, sh, { id: 'song.scenes', cursor: overEdge ? 'ew' : 'hand', cmds: ['section.select', 'section.move', 'section.bars', 'section.launch', 'scene.rename', 'menu.section', 'arrange.scroll'],
    tip: perf ? 'Sections. Click one to play from it'
      : 'Sections. Click to play from one, drag to move, drag the right edge to resize',
    // a click (not a drag, not on the grip): the song from there, or its scene looped while one loops. The click
    // chooses it too (the buttons above act on the chosen one); a double-click renames its scene (its second click
    // is the double-click's alone: it does not play again)
    up: (mx, my, d) => { if (d && !d.moved && d.sec != null && d.mode === 'move') C.exec('section.launch', { k: d.sec }); },
    down: (mx, my, e) => { const k = secAt(mx), d = K.drag; if (k < 0) return; if (e && e.button === 2) { K.drag = null; secMenu(k, mx, my); return; } C.exec('section.select', { k }); d.sec = k; const end = bx(starts[k] + s.sections[k].bars); d.mode = mx > end - 6 ? 'stretch' : 'move'; d.bars0 = s.sections[k].bars; d.h.cursorDrag = d.mode === 'stretch' ? 'ew' : 'hand'; },
    move: mx => { const d = K.drag; if (d.sec == null || !d.moved) return; const merge = { merge: 'drag:' + d.t0 };
      if (d.mode === 'stretch') C.exec('section.bars', { k: d.sec, bars: d.bars0 + Math.round((mx - d.x0) / bw) }, merge);
      else { const k = secAt(mx); if (k >= 0 && k !== d.sec) { C.exec('section.move', { k: d.sec, to: k }, merge); d.sec = k; } } },
    dbl: mx => { const k = secAt(mx); if (k >= 0) C.exec('scene.rename', { i: E.sceneIndex(s, s.sections[k].scene) }); },
    wheel: vwheel, hwheel });
  y += sh + 2;
  // the chord lane: each section's scene's chords; a chord picked opens its editor under the lane (ARRANGE view)
  if (!perf) {
    V.chordLane(c.x, y, 22, gx, gw, labW, bx, bw, b0, visBars, hwheel, vwheel);
    y += 24;
    if (U.chords.sel >= 0 && U.page === 'arrange') y += V.chordEditor(c.x + 8, y + 2, c.w - 16) + 2;
  }
  // ---- the tracks: names (or, in PERFORM, a header and the bars) on the left, never under a cell; the cells derived
  // from the sections' scenes. A PERFORM row opened to all its controls is taller
  const n = s.tracks.length, scH = perf && V.perfSlides() ? K.SB() + 2 : 0, avail = c.y + c.h - y - 4 - scH, extra = perf && U.perform.open >= 0 && U.perform.open < n ? V.perfRowH(U.perform.open, 0) : 0;
  // the rows share the height left (no gap under eight), up to ROW_MAX a row; the pixels a division leaves over go a
  // pixel each to the first rows, so the last row ends on the page's foot
  const ROW_MAX = 96, room = perf ? avail - extra : avail, rowH = Math.max(perf ? 18 : 16, Math.min(ROW_MAX, Math.floor(room / n)));
  const spare = rowH < ROW_MAX ? Math.max(0, room - rowH * n) : 0, bases = s.tracks.map((t, ti) => rowH + (ti < spare ? 1 : 0));
  const rowHs = s.tracks.map((t, ti) => perf ? V.perfRowH(ti, bases[ti]) : bases[ti]), rowYs = []; { let yy = y; rowHs.forEach(h => { rowYs.push(yy); yy += h; }); }
  const gridH = rowHs.reduce((a, b) => a + b, 0), rowAt = my => { for (let ti = 0; ti < n; ++ti) if (my < rowYs[ti] + rowHs[ti]) return ti; return n - 1; };
  G.well(gx, y, gw, gridH, 'well');
  G.clip(gx, y, gw, gridH);
  for (let b = first; b <= last; ++b) G.fill(bx(b), y, 1, gridH, b % 4 === 0 ? 'wellLine2' : 'wellLine');
  s.tracks.forEach((t, ti) => {
    const ty = rowYs[ti], rowH = rowHs[ti], col = G.TRACK[ti % 8];
    G.fill(gx, ty + rowH - 1, gw, 1, 'wellLine');
    if (t.mode === 4) { // an AUDIO track: its clips where they sit on the bars (section 44), its waveform in each
      (t.clips || []).forEach((q, k) => {
        const xx = bx((q.at || 0) / 16) + 1, ww = Math.max(3, V.clipSteps(q, s.bpm || 120) / 16 * bw - 2), tk = (M.takes || []).find(m => m.id === q.media);
        if (xx + ww < gx || xx > gx + gw) return;
        G.fill(xx, ty + 2, ww, rowH - 5, col); G.fill(xx, ty + 2, ww, 1, col + 'l'); G.frame(xx, ty + 2, ww, rowH - 5, 'black');
        if (tk && rowH >= 22 && V.audioWave) V.audioWave(xx + 1, ty + 12, ww - 2, rowH - 16, q.media, q.from || 0, q.len > 0 ? (q.from || 0) + q.len : tk.frames, 'ink');
        const vx = Math.max(xx, gx), vw = Math.min(xx + ww, gx + gw) - vx;
        if (vw > 16 && rowH >= 16) K.elide('song.au' + ti + '.' + k, vx + 3, ty + 8, vw - 6, tk ? tk.name : 'NO TAKE', 'ink', 'small');
      });
      return;
    }
    s.sections.forEach((x, k) => {
      const sc = E.sceneOf(s, k); if (!sc) return;
      const pi = sc.pats[ti], xx = bx(starts[k]) + 1, ww = x.bars * (x.repeat || 1) * bw - 2;
      if (xx + ww < gx || xx > gx + gw || pi == null || pi < 0) return;
      const p = t.patterns[pi]; if (!p) return;
      const ghost = E.isGhost(s, k), drop = t.mode === 3 ? E.scenePads(sc, ti) : 0, dim = drop | E.livePads(t); // (a drum track's pads the scene drops, or silent live: dimmed)
      G.fill(xx, ty + 2, ww, rowH - 5, ghost ? col + 'd' : col); G.fill(xx, ty + 2, ww, 1, col + 'l'); G.frame(xx, ty + 2, ww, rowH - 5, 'black');
      if (p.notes.length && rowH >= 22) {
        const lo = Math.min(...p.notes.map(q => q.n)), hi = Math.max(...p.notes.map(q => q.n)), span = Math.max(1, hi - lo), steps = x.bars * 16;
        for (let s0 = 0; s0 < steps; s0 += p.len) for (const q of p.notes) { if (s0 + q.s >= steps) continue; G.fill(xx + (s0 + q.s) / steps * ww, ty + rowH - 6 - (q.n - lo) / span * (rowH - 16), Math.max(1, Math.min(q.l, steps - s0 - q.s) / steps * ww), 2, (dim >> (q.n & 7)) & 1 ? 'g8' : col + (ghost ? '' : 'd')); }
      }
      const vx = Math.max(xx, gx), vw = Math.min(xx + ww, gx + gw) - vx;
      // a pattern with SUBs (section 19) carries their mark: three cards, at the cell's right; a scene that drops pads, the mute's
      const subs = p.subs && p.subs.length && vw > 30 && rowH >= 16, dropped = !!drop && vw > (subs ? 46 : 30) && rowH >= 16;
      if (subs) G.icon('sub', vx + vw - 15, ty + 3, 'ink');
      // the track sound this section changes to: S and its number on an amber tab at the cell's start
      const pc = (x.pc || [])[ti] != null ? x.pc[ti] : -1, pcw = pc >= 0 && vw > 30 ? (pc >= 9 ? 20 : 16) : 0;
      if (pcw) { G.fill(vx + 1, ty + 3, pcw - 2, 10, 'amber'); K.label('song.pc' + ti + '.' + k, vx + 1, ty + 8, pcw - 2, 'S' + (pc + 1), 'ink', 'small', 'center'); }
      if (dropped) G.icon('mute', vx + vw - 15 - (subs ? 16 : 0), ty + 3, ghost ? 'white' : 'ink');
      if (vw > 16 && rowH >= 16) K.elide('song.cl' + ti + '.' + k, vx + 3 + pcw, ty + 8, vw - 6 - pcw - (subs ? 16 : 0) - (dropped ? 16 : 0), p.name, ghost ? 'white' : 'ink', 'small');
    });
  });
  if (songPlaying) { const px = bx(pb); if (px >= gx && px <= gx + gw) G.fill(px, y, 2, gridH, 'play'); }
  G.unclip();
  if (songPlaying) { const px = bx(pb); if (px >= gx && px <= gx + gw) { G.fill(px, sy, 2, sh, 'play'); G.fill(px - 3, sy, 8, 4, 'play'); } }
  if (perf) { s.tracks.forEach((t, ti) => V.perfRow(ti, c.x + 6, rowYs[ti], labW - 8, rowHs[ti], bases[ti])); if (scH) V.perfSlideBar(c.x + 6 + V.PERF_HEAD, y + gridH + 2, V.PERF_W, { x: c.x + 6 + V.PERF_HEAD, y: c.y, w: V.PERF_W, h: y + gridH - c.y }); } // (the area: from the names in the ruler down)
  else s.tracks.forEach((t, ti) => {
    const ty = rowYs[ti], rowH = rowHs[ti], col = G.TRACK[ti % 8], sel = ti === U.track;
    G.fill(c.x + 6, ty, labW - 8, rowH - 1, sel ? 'g13' : 'g11'); G.fill(c.x + 6, ty, K.STRIPE, rowH - 1, col);
    // the row is the track: name, mute, solo, FOLLOW, each its one size at the row's foot (a taller row is grey above
    // them, as PERFORM's: V.rowFoot)
    const fw = 36, bh = Math.min(18, rowH - 3), by = V.rowFoot(ty, rowH, bh), silent = t.mute || (s.tracks.some(q => q.solo) && !t.solo);
    G.icon(D.MODE_ICON[t.mode] || 'mPOLY', c.x + 13, by + (bh - 12) / 2, silent ? 'g7' : 'ink');
    const cg = V.tableOpOf(ti) >= 0 && rowH >= 17 ? 20 : 0; // a TABLE operator: its little cube, the live point in it
    if (cg) V.cubeGlyph(ti, c.x + labW - 2 - fw - 40 - cg, by + Math.round((bh - 16) / 2), 'song.cube' + ti);
    K.elide('song.tn' + ti, c.x + 29, by + bh / 2, labW - 37 - fw - 40 - cg, t.name, silent ? 'g6' : 'ink');
    K.region(c.x + 6, ty, labW - 8 - fw - 40 - cg, rowH - 1, { id: 'song.trk' + ti, cursor: 'finger', cmds: ['track.select', 'track.rename'], tip: 'Select ' + t.name + ', ' + D.MODE_NAME(t.mode) + ' on MIDI channel ' + (t.midiCh || ti + 1), click: () => C.exec('track.select', { t: ti }), dbl: () => C.exec('track.rename', { t: ti }) });
    K.muteSolo(['song.m' + ti, 'song.s' + ti], ti, c.x + labW - 2 - fw - 40, by, K.MS_ROW, bh, { iconSize: 12 });
    if (t.mode === 3 || t.mode === 4) return;
    { const fo = t.follow || 'DEGREE', on = fo !== 'OFF';
      K.menuButton('song.f' + ti, c.x + labW - 2 - fw, by, fw, bh, { cmd: 'menu.follow', icon: null, label: V.FOLLOW_SHORT[Math.max(0, V.FOLLOWS.indexOf(fo))], on, col: 'amber', ink: 'ink', inkOff: 'recDk', font: 'small', menuW: 210,
        tip: t.name + (on ? ' follows the chords: ' + fo : ' does not follow the chords'), items: () => V.followItems(ti) }); }
  });
  // a click on a cell: the patterns of that track, to play in that section (option: for this section alone)
  K.region(gx, y, gw, gridH, { id: 'song.grid', cursor: 'finger', cmds: ['menu.cell', 'cell.set', 'section.pc', 'arrange.scroll', 'go.audio'],
    tip: 'Choose the pattern a track plays in a section. Option-click: this section only',
    click: (mx, my) => {
      const ti0 = rowAt(my); if (s.tracks[ti0] && s.tracks[ti0].mode === 4) { V.selectTrack(ti0); C.exec('go.audio'); return; } // (an AUDIO track's clips: on AUDIO)
      const k = secAt(mx), ti = ti0; if (k < 0) return;
      const tr = s.tracks[ti], alone = K.mouse.alt;
      // the patterns; a program change; on a drum track, then its pads: one dropped here is greyed (a click drops it or plays it again; the menu stays)
      const items = () => [{ cmd: 'cell.newNotes', args: { k, t: ti, alone } }, { cmd: 'cell.set', args: { k, t: ti, p: -1, alone }, label: 'REST', icon: 'del' }].concat(tr.patterns.map((q, p) => ({ cmd: 'cell.set', args: { k, t: ti, p, alone }, label: q.name, icon: 'pPattern' })))
        .concat((tr.programs || []).length ? [{ sep: true, label: 'SOUND FOR THIS SECTION' }].concat([-1].concat(Array.from({ length: tr.programs.length + 1 }, (_, v) => v)).map(v => ({ cmd: 'section.pc', args: { k, t: ti, v }, label: v < 0 ? 'NO CHANGE' : (v + 1) + ' ' + progName(s, ti, v) }))) : [])
        .concat(tr.mode !== 3 ? [] : [{ sep: true, label: 'PADS' }].concat([0, 1, 2, 3, 4, 5, 6, 7].map(pad => { const off = (E.scenePads(E.sceneOf(M.song, k), ti) >> pad) & 1;
          return { cmd: 'cell.pad', args: { k, t: ti, pad, alone }, label: V.padName(tr, pad), icon: off ? 'mute' : 'mDRUMS', col: off ? 'g7' : null, hint: off ? 'DROPPED' : '' }; })))
        .map(it => it.sep ? it : Object.assign(C.itemOpts(it.cmd, it.args), it));
      C.exec('section.select', { k }); V.selectTrack(ti);
      const open = () => { const list = items(); K.openMenu('song.cellmenu', mx, my + 4, 140, list, -1, i => { const it = list[i]; if (!it || !it.cmd) return; C.exec(it.cmd, it.args); if (it.cmd === 'cell.pad' && !it.args.alone) open(); }, 1, 'cell.set'); };
      C.exec('menu.cell', { open });
    },
    wheel: (d, sh) => { if (K.mouse.meta) return C.exec('arrange.zoom', { d }); vwheel(d, sh); }, hwheel });
  void zwheel;
}
})();
