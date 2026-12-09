// STELLATE 88 system software: the frame. Row one is the machine's front panel: the logo and the transport. Row two
// is the song (its name, save, the song menu) and the page tabs, the selected one joined to its page. The tracks down
// the left, the keyboard and the status line; the frame loop, the mouse and keys, and starting up. Every action here
// is a command (registered below; the pages register their own). Loaded last.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, P = window.S88PNG, C = window.S88C, Doc = window.S88Doc, O = window.S88Ops, E = window.S88Edits, X = window.S88Transport;
const U = V.U, W = G.W, H = G.H, CR = V.CR;
const BS = V.boot = window.S88BootScreen; // the start-up screen (ui/os/boot.js)
const cv = document.getElementById('scr');
G.setup(cv);
const ROW1 = 31, ROW2 = 58; // the two bars' bottoms (the page starts at 62, as it always has)
const chart = () => V.chart();
const playingNow = () => chart().state !== 'STOPPED';
const sceneName = i => (M.song.scenes[i] || {}).name || 'the scene';

// ======================================================================= the frame's commands
const QW = 'awsedftgyhujkolp';
const FOLLOWS = ['OFF', 'DEGREE', 'SEMITONE', 'CHORD TONES'];
const FOLLOW_TIP = /** @type {any[]} */ (['Play the notes as written', 'Move the notes with the chord, within the scale', 'Transpose the notes by the chord root', 'Move each note to the nearest chord tone']);
V.FOLLOWS = FOLLOWS; V.FOLLOW_TIP = FOLLOW_TIP;
V.followItems = t => FOLLOWS.map((f, v) => ({ cmd: 'track.follow', args: { t, value: v }, label: f, icon: v ? 'follow' : 'del', tip: FOLLOW_TIP[v] })).concat([{ cmd: 'follow.adopt', args: { t } }]);
V.FOLLOW_SHORT = ['OFF', 'DEG', 'SEMI', 'TONES'];
// a DRUMS track's pads, muted and soloed live (track.padMute, track.padSolo: bit n is pad n), as a TR-909 drops one
// instrument: pad.mute and pad.solo here; a scene's own mask is ARRANGE's (cell.pad)
V.padName = (tr, k) => ((tr && tr.kit) || [])[k] && tr.kit[k].name ? tr.kit[k].name : 'PAD ' + (k + 1);
V.padShort = (tr, k) => V.padName(tr, k).replace(/^(\d{3}|PAD) (?=\S)/, '') || V.padName(tr, k); // (on a narrow pad: '808 KICK' as KICK)
V.padBit = (tr, key, k) => !!tr && tr.mode === 3 && !!(((tr[key] | 0) >> k) & 1);
V.padOff = (tr, k) => !!((E.livePads(tr) >> k) & 1); // silent live: muted, or left out by a solo
const drumTracks = s => s.tracks.map((t, i) => t.mode === 3 ? i : -1).filter(i => i >= 0);
C.need('tracks.room', c => c.s.tracks.length < V.maxTracks(), 'room for another track');
C.need('tracks.more', c => c.s.tracks.length > 1, 'more than one track');
const padOk = (c, a) => !!c.s.tracks[a.t] && c.s.tracks[a.t].mode === 3 && Number.isInteger(a.pad) && a.pad >= 0 && a.pad < 8;
C.need('pad', padOk, 'a pad (0..7) of a DRUMS track (t, pad)');
const padGen = (c, r) => { const ds = drumTracks(c.s); return ds.length ? { t: ds[Math.floor(r() * ds.length)], pad: Math.floor(r() * 8) } : null; };
const padNeeds = c => { const ds = drumTracks(c.s); return !ds.length ? ['track.add', { mode: 3 }] : !c.drum ? ['track.select', { t: ds[0] }] : null; };
const padFlip = (c, a, key) => [O.set(['tracks', a.t, key], ((c.s.tracks[a.t][key] | 0) ^ (1 << a.pad)) & 255)];
// the pads of a track as a menu: mute (a column) and solo (the next); it stays open to set several
V.padMenu = (id, x, y, t) => {
  const items = () => { const tr = M.song.tracks[t]; if (!tr || tr.mode !== 3) return []; const pads = [0, 1, 2, 3, 4, 5, 6, 7];
    return pads.map(k => Object.assign(C.itemOpts('pad.mute', { t, pad: k }), { cmd: 'pad.mute', args: { t, pad: k }, label: V.padName(tr, k), icon: V.padBit(tr, 'padMute', k) ? 'padmute' : 'mDRUMS', col: V.padOff(tr, k) ? 'g7' : null }))
      .concat(pads.map(k => Object.assign(C.itemOpts('pad.solo', { t, pad: k }), { cmd: 'pad.solo', args: { t, pad: k }, label: 'SOLO', icon: 'solo', col: V.padBit(tr, 'padSolo', k) ? 'ink' : 'g7', hint: V.padBit(tr, 'padSolo', k) ? 'ON' : '' }))); };
  const open = () => { const list = items(); K.openMenu(id, x, y, 150, list, -1, i => { const it = list[i]; if (!it) return; C.exec(it.cmd, it.args); open(); }, 2, 'menu.pads'); };
  C.exec('menu.pads', { t, open });
};
// follow.adopt: the engine's adoptFollow writes a track's notes against the scene's home chord so that, following
// (DEGREE), it plays what it played before, and the chords then move it. Its answer, as ops: follow and the notes moved.
const adoptOps = (s, out, only) => {
  const ops = [];
  (out && out.tracks || []).forEach((t, i) => {
    const old = s.tracks[i]; // (only a track that does not follow yet, and only if the engine could make it follow)
    if (!old || old.mode === 3 || (only != null && i !== only) || !t || (old.follow || 'DEGREE') !== 'OFF' || !t.follow || t.follow === 'OFF') return;
    ops.push(O.set(['tracks', i, 'follow'], t.follow));
    (t.patterns || []).forEach((p, pi) => (p.notes || []).forEach((n, ni) => { const was = old.patterns[pi] && old.patterns[pi].notes[ni], nn = Array.isArray(n) ? n[1] : n && n.n; if (was && typeof nn === 'number' && nn !== was.n) ops.push(O.set(['tracks', i, 'patterns', pi, 'notes', ni, 'n'], nn)); }));
  });
  (out && out.progs || []).forEach((q, k) => { if (s.progs[k] && q && q.home && !s.progs[k].home) ops.push(O.set(['progs', k, 'home'], q.home)); });
  return ops;
};
V.unfollowing = s => s.tracks.map((t, i) => t.mode !== 3 && (t.follow || 'DEGREE') === 'OFF' ? i : -1).filter(i => i >= 0);
C.defs('global', [
  // the transport (ui/os/transport.js is the statechart)
  { id: 'transport.toggle', args: {}, label: 'PLAY OR STOP', noIcon: 'the space bar', keys: ['space'], tip: 'Play or stop', gen: () => ({}), run: () => { V.transport('TOGGLE'); } },
  { id: 'transport.play', args: {}, label: 'PLAY', icon: 'play', on: () => chart().state === 'PLAYING', gen: () => ({}),
    tip: () => chart().state === 'PLAYING' ? 'Stop the song' : X.looping(chart()) ? 'Back to the song at the next bar, from this scene' : 'Play the song from here',
    run: () => { V.transport(chart().state === 'PLAYING' ? 'STOP' : 'PLAY'); } },
  // SCENE: loops the scene you are on, and never stops (STOP does). While it loops, the button names the scene, and a
  // scene launched anywhere (ARRANGE's SCENES, a section, PERFORM, LO-RES's SCENES) loops from the next bar
  { id: 'transport.loop', args: {}, label: 'LOOP SCENE', icon: 'loop', on: () => X.looping(chart()), gen: () => ({}),
    tip: () => { const st = chart().state, n = sceneName(V.playingScene());
      return st === 'STOPPED' ? 'Loop ' + n + ' from its start' : st === 'PLAYING' ? 'Loop ' + n + ', the scene playing, from the next bar'
        : st === 'RECORDING' ? 'Recording into ' + n + ' as it loops' : 'Looping ' + n + '. Launch another scene to loop it from the next bar'; },
    run: () => { V.transport('LOOP'); } },
  { id: 'transport.stop', args: {}, label: 'STOP', icon: 'stop', tip: 'Stop, and release every note', gen: () => ({}), run: () => { V.transport('STOP'); } },
  { id: 'transport.rec', args: {}, label: 'RECORD', icon: 'rec', on: () => chart().armed || chart().state === 'RECORDING', gen: () => ({}),
    tip: () => chart().state === 'RECORDING' ? 'Stop recording' : 'Record into the looping scene', run: () => { V.transport('REC'); } },
  { id: 'transport.metro', args: {}, label: 'METRONOME', icon: 'metro', on: () => !!(M.transport && M.transport.metro), tip: 'Metronome on or off', gen: () => ({}), run: () => { M.transport.metro = !M.transport.metro; } },
  { id: 'transport.fill', args: { on: 'bool' }, label: 'FILL', icon: 'fill', on: () => !!M.fill, tip: 'Hold to play the fill steps', gen: (c, r) => ({ on: r() < 0.5 }), run: (c, a) => { M.fill = !!a.on; } },
  // the song's own values, up top
  { id: 'song.bpm', args: {}, label: 'TEMPO', short: 'BPM', noIcon: 'a number', tip: 'Tempo in beats per minute', value: { path: () => ['bpm'], min: 40, max: 240, def: 120 }, gen: (c, r) => ({ value: 40 + Math.floor(r() * 200) }) },
  { id: 'song.swing', args: {}, label: 'SWING', short: 'SWING', noIcon: 'a number', tip: 'Swing. 50% is straight, 66% a triplet shuffle', value: { path: () => ['swing'], fmt: K.pct }, gen: (c, r) => ({ value: 50 + Math.floor(r() * 26) }) },
  { id: 'song.key', args: {}, label: 'KEY', short: 'KEY', noIcon: 'a choice', tip: 'The song key', value: { path: () => ['key'], choices: () => M.NOTE_NAMES }, gen: (c, r) => ({ value: Math.floor(r() * 12) }) },
  { id: 'song.scale', args: {}, label: 'SCALE', noIcon: 'a choice', tip: 'The song scale', value: { path: () => ['scale'], choices: () => M.SCALE_NAMES, show: v => M.SCALE_NAMES.indexOf(v), unshow: i => M.SCALE_NAMES[i] }, gen: (c, r) => ({ value: M.SCALE_NAMES[Math.floor(r() * M.SCALE_NAMES.length)] }) },
  { id: 'song.name', args: {}, label: 'SONG NAME', noIcon: 'text', tip: 'Song name', value: { path: () => ['name'] }, gen: (c, r) => ({ value: 'SONG ' + Math.floor(r() * 99) }) },
  // undo
  { id: 'edit.undo', args: {}, whyNot: 'Nothing to undo', label: 'UNDO', icon: 'undo', keys: ['cmd+z'], requires: ['undo'], tip: () => 'Undo' + (Doc.canUndo() ? ' ' + Doc.history[Doc.history.length - 1].label : ''), gen: () => ({}), run: () => { V.undo(); } },
  { id: 'edit.redo', args: {}, whyNot: 'Nothing to redo', label: 'REDO', icon: 'redo', keys: ['cmd+shift+z'], requires: ['redo'], tip: () => 'Redo' + (Doc.canRedo() ? ' ' + Doc.future[Doc.future.length - 1].label : ''), gen: () => ({}), run: () => { V.redo(); } },
  // files
  { id: 'menu.song', args: { open: 'fn?' }, label: 'SONGS', icon: 'pFiles', tip: 'New, open, save as, export, import', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'file.save', args: {}, label: 'SAVE', icon: 'save', tip: 'Save the song to the disk box', gen: () => ({}), run: () => V.saveSong() },
  { id: 'file.saveAs', args: {}, label: 'SAVE AS…', icon: 'save', tip: 'Save the song under a new name', prompt: { title: 'SAVE AS', text: 'A name for the song:', value: c => c.s.name, max: 20 }, gen: (c, r) => ({ value: 'COPY ' + Math.floor(r() * 9) }),
    run: (c, a) => { Doc.dispatch([O.set(['name'], a.value)], { label: 'RENAME' }); return V.saveSong(a.value); } },
  { id: 'file.rename', args: {}, label: 'RENAME…', icon: 'rename', tip: 'Rename the song', prompt: { title: 'RENAME SONG', text: "The song's name:", value: c => c.s.name, max: 20 }, gen: (c, r) => ({ value: 'NAME ' + Math.floor(r() * 9) }), run: (c, a) => [O.set(['name'], a.value)] },
  { id: 'file.new', args: {}, label: 'NEW SONG…', icon: 'newdoc', tip: 'Start a song: the EMPTY SONG disk, first in the disk box', gen: () => ({}), run: () => { V.go('files'); U.files.tab = 1; } },
  { id: 'file.open', args: {}, label: 'OPEN…', icon: 'open', tip: 'Open a song you saved, or a demo', gen: () => ({}), run: () => { V.go('files'); U.files.tab = 1; } },
  { id: 'file.export', args: {}, label: 'EXPORT PNG', icon: 'export', tip: 'Export the song as a floppy PNG', gen: () => ({}), run: () => V.exportSong() },
  { id: 'file.import', args: {}, label: 'IMPORT…', icon: 'import', tip: 'Open a floppy PNG or a song file', gen: () => ({}), run: () => V.importSong() },
  { id: 'app.about', args: {}, label: 'ABOUT', icon: 'star', tip: 'Keys and credits', gen: () => ({}), run: () => { V.about(); } },
  // the start-up screen (ui/os/boot.js): FULL, SHORT (no memory test) or OFF, from the next start; each press the next
  { id: 'setup.boot', args: { value: 'str?' }, label: () => 'START-UP SCREEN: ' + BS.NAMES[BS.mode()], short: () => 'START-UP: ' + BS.NAMES[BS.mode()], icon: 'bt:boot',
    tip: () => 'Start-up screen: ' + { full: 'memory test and every part', short: 'every part, no memory test', off: 'off' }[BS.mode()] + '. Click for the next',
    gen: (c, r) => (r() < 0.5 ? {} : { value: BS.MODES[Math.floor(r() * 3)] }),
    run: (c, a) => { const m = BS.MODES.includes(a.value) ? a.value : BS.MODES[(BS.MODES.indexOf(BS.mode()) + 1) % 3]; BS.setMode(m); K.say('Start-up screen: ' + BS.NAMES[m] + ', from the next start'); } },
  // tracks
  { id: 'track.select', args: { t: 'int' }, label: 'SELECT TRACK', icon: 'hand', tip: (c, a) => 'Edit ' + (c.s.tracks[a.t] || c.tr).name, gen: (c, r) => ({ t: Math.floor(r() * c.s.tracks.length) }), requires: ['track.at'], run: (c, a) => { V.selectTrack(a.t); } },
  { id: 'track.mute', args: { t: 'int' }, label: 'MUTE', icon: 'mute', on: (c, a) => !!(c.s.tracks[a.t] || {}).mute, tip: (c, a) => 'Mute ' + (c.s.tracks[a.t] || c.tr).name, requires: ['track.at'], gen: (c, r) => ({ t: Math.floor(r() * c.s.tracks.length) }), run: (c, a) => [O.set(['tracks', a.t, 'mute'], c.s.tracks[a.t].mute ? 0 : 1)] },
  { id: 'track.solo', args: { t: 'int' }, label: 'SOLO', icon: 'solo', on: (c, a) => !!(c.s.tracks[a.t] || {}).solo, tip: (c, a) => 'Solo ' + (c.s.tracks[a.t] || c.tr).name, requires: ['track.at'], gen: (c, r) => ({ t: Math.floor(r() * c.s.tracks.length) }), run: (c, a) => [O.set(['tracks', a.t, 'solo'], c.s.tracks[a.t].solo ? 0 : 1)] },
  { id: 'pad.mute', args: { pad: 'int', t: 'int' }, label: 'MUTE A PAD', icon: 'padmute', on: (c, a) => V.padBit(c.s.tracks[a.t], 'padMute', a.pad), requires: ['pad'], writes: ['tracks.*.padMute'], needs: padNeeds, gen: padGen, run: (c, a) => padFlip(c, a, 'padMute'),
    tip: (c, a) => (V.padBit(c.s.tracks[a.t], 'padMute', a.pad) ? 'Play ' : 'Mute ') + V.padName(c.s.tracks[a.t], a.pad) + ' of ' + (c.s.tracks[a.t] || c.tr).name + ' now' },
  { id: 'pad.solo', args: { pad: 'int', t: 'int' }, label: 'SOLO A PAD', icon: 'solo', on: (c, a) => V.padBit(c.s.tracks[a.t], 'padSolo', a.pad), requires: ['pad'], writes: ['tracks.*.padSolo'], needs: padNeeds, gen: padGen, run: (c, a) => padFlip(c, a, 'padSolo'),
    tip: (c, a) => V.padBit(c.s.tracks[a.t], 'padSolo', a.pad) ? 'Stop soloing ' + V.padName(c.s.tracks[a.t], a.pad) : 'Play only the soloed pads, ' + V.padName(c.s.tracks[a.t], a.pad) + ' with them' },
  { id: 'menu.pads', args: { open: 'fn?', t: 'int?' }, label: 'PADS', icon: 'mDRUMS', tip: 'Mute or solo the pads of this drum track', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'track.follow', args: { t: 'int', value: 'int' }, label: 'FOLLOW THE CHORDS', icon: 'follow', when: (c, a) => !!c.s.tracks[a.t] && c.s.tracks[a.t].mode !== 3 && a.value >= 0 && a.value < 4, on: (c, a) => !!c.s.tracks[a.t] && (c.s.tracks[a.t].follow || 'DEGREE') !== 'OFF',
    tip: (c, a) => a.value != null ? FOLLOW_TIP[a.value] : 'Follow the chords: ' + ((c.s.tracks[a.t] || c.tr).follow || 'DEGREE'),
    gen: (c, r) => { const ts = c.s.tracks.map((t, i) => t.mode !== 3 ? i : -1).filter(i => i >= 0); return ts.length ? { t: ts[Math.floor(r() * ts.length)], value: Math.floor(r() * 4) } : null; },
    run: (c, a) => { const v = FOLLOWS[a.value]; return (c.s.tracks[a.t].follow || 'DEGREE') === v ? [] : [O.set(['tracks', a.t, 'follow'], v)]; } },
  { id: 'menu.follow', args: { open: 'fn?' }, label: 'FOLLOW', icon: 'follow', tip: 'How this track follows the chords', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'follow.adopt', args: { t: 'int?' }, label: (c, a) => a.t == null ? 'MAKE THE TRACKS FOLLOW' : 'FOLLOW, KEEPING THE SOUND', icon: 'follow',
    when: (c, a) => !!M.call && (a.t == null ? V.unfollowing(c.s).length > 0 : !!c.s.tracks[a.t] && c.s.tracks[a.t].mode !== 3 && (c.s.tracks[a.t].follow || 'DEGREE') === 'OFF'),
    tip: (c, a) => a.t == null ? 'Make every pitched track follow the chords, sounding as now' : 'Make ' + (c.s.tracks[a.t] || c.tr).name + ' follow the chords, sounding as now',
    gen: (c, r) => { const u = V.unfollowing(c.s); return !u.length ? null : r() < 0.5 ? {} : { t: u[Math.floor(r() * u.length)] }; },
    run: (c, a) => Promise.resolve(M.call('adoptFollow', JSON.stringify(c.s))).then(out => {
      if (typeof out === 'string') { try { out = JSON.parse(out); } catch (e) { out = null; } }
      const ops = out && out.tracks ? adoptOps(M.song, out, a.t) : [];
      const now = new Set(ops.filter(o => o.path.length === 3 && o.path[2] === 'follow').map(o => o.path[1])), want = a.t == null ? V.unfollowing(M.song) : [a.t];
      const left = want.filter(i => !now.has(i)).map(i => M.song.tracks[i].name);
      const who = names => names.length > 2 ? names.length + ' tracks' : names.join(', '); // (a status line stays short)
      K.say(now.size ? who([...now].map(i => M.song.tracks[i].name)) + ' now follow' + (now.size === 1 ? 's' : '') + ' the chords' + (left.length ? '. ' + who(left) + ' cannot' : '') : left.length ? who(left) + ' cannot follow without changing. Set FOLLOW by hand' : 'Nothing to change');
      return ops;
    }) },
  { id: 'track.rename', args: { t: 'int' }, label: 'RENAME TRACK', icon: 'rename', tip: 'Rename the track', requires: ['track.at'], prompt: { title: 'RENAME TRACK', text: "The track's name:", value: (c, a) => c.s.tracks[a.t].name, max: 10 },
    gen: (c, r) => ({ t: Math.floor(r() * c.s.tracks.length), value: 'T' + Math.floor(r() * 99) }), run: (c, a) => [O.set(['tracks', a.t, 'name'], String(a.value).slice(0, 10))] },
  { id: 'menu.addTrack', args: { open: 'fn?' }, whyNot: () => 'The song has all ' + V.maxTracks() + ' tracks. Remove one first', label: 'ADD TRACK', short: 'TRACK', icon: 'plus', requires: ['tracks.room'], tip: c => c.s.tracks.length < V.maxTracks() ? 'Add a POLY, MONO or DRUM track, or one from a preset' : 'Eight tracks is the most', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'track.add', args: { mode: 'int' }, whyNot: () => 'The song has all ' + V.maxTracks() + ' tracks. Remove one first', label: (c, a) => ['POLY', 'MONO', '', 'DRUM'][a.mode || 0] + ' TRACK', icon: (c, a) => ['mPOLY', 'mMONO', 'mMONO', 'mDRUMS'][a.mode || 0], requires: ['tracks.room'],
    tip: (c, a) => ['Chords and pads, up to eight voices', 'One note at a time, with glide', '', 'Eight drum pads'][a.mode || 0], gen: (c, r) => ({ mode: [0, 1, 3][Math.floor(r() * 3)] }),
    run: (c, a) => { const n = c.s.tracks.length + 1; V.addTrack({ name: ['POLY ', 'MONO ', '', 'DRUMS '][a.mode || 0] + n, mode: a.mode || 0 }); } },
  { id: 'track.addPreset', args: { kind: 'str', name: 'str' }, whyNot: () => 'The song has all ' + V.maxTracks() + ' tracks. Remove one first', label: (c, a) => a.name || 'FROM A PRESET', icon: (c, a) => a.kind === 'kit' ? 'mDRUMS' : 'mPOLY', requires: ['tracks.room'], tip: (c, a) => 'A track playing ' + (a.name || 'a preset'),
    gen: (c, r) => { const k = (L.presets.kits || []).filter(p => p.kit); return k.length ? { kind: 'kit', name: k[Math.floor(r() * k.length)].name } : null; },
    run: (c, a) => {
      const all = a.kind === 'kit' ? (L.presets.kits || []) : (L.presets.patches || []), p = all.find(q => q.name === a.name); if (!p) return;
      if (a.kind === 'kit') V.addTrack({ name: p.name.slice(0, 10), mode: 3, kit: p.kit.map((q, k) => M.patch(Object.assign({ note: 36 + k }, V.clone(q)))) });
      else { const mono = /BASS|LEAD/.test(p.cat); V.addTrack({ name: p.name.slice(0, 10), mode: mono ? 1 : 0, patch: L.patchFrom(p) }); }
    } },
  { id: 'track.dup', args: {}, whyNot: () => 'The song has all ' + V.maxTracks() + ' tracks. Remove one first', label: 'DUPLICATE TRACK', icon: 'dup', requires: ['tracks.room'], tip: 'Duplicate the selected track', gen: () => ({}), run: c => { V.dupTrack(c.t); } },
  { id: 'track.remove', args: {}, whyNot: 'A song keeps at least one track', label: 'REMOVE TRACK', icon: 'trash', requires: ['tracks.more'], tip: 'Remove the selected track', gen: () => ({}), run: c => { V.removeTrack(c.t); } },
  { id: 'track.move', args: { from: 'int', to: 'int' }, label: 'MOVE TRACK', icon: 'hand', tip: 'Reorder the tracks', when: (c, a) => a.from !== a.to && !!c.s.tracks[a.from] && !!c.s.tracks[a.to],
    gen: (c, r) => c.s.tracks.length > 1 ? { from: Math.floor(r() * c.s.tracks.length), to: Math.floor(r() * c.s.tracks.length) } : null, run: (c, a) => { V.moveTrack(a.from, a.to); } },
  // the keys
  { id: 'keys.octDown', args: {}, label: 'OCTAVE DOWN', icon: 'left', keys: ['z'], tip: 'Keyboard down an octave', gen: () => ({}), run: () => { U.oct = Math.max(-3, U.oct - 1); } },
  { id: 'keys.octUp', args: {}, label: 'OCTAVE UP', icon: 'right', keys: ['x'], tip: 'Keyboard up an octave', gen: () => ({}), run: () => { U.oct = Math.min(3, U.oct + 1); } },
  { id: 'keys.note', args: { key: 'str?', n: 'int', on: 'bool?', tap: 'bool?' }, label: 'PLAY A NOTE', icon: 'piano', keys: QW.split(''), keyArgs: (c, key) => ({ n: 60 + U.oct * 12 + QW.indexOf(key), on: true, key }), tip: 'Play notes on the selected track', gen: (c, r) => ({ n: 48 + Math.floor(r() * 24), tap: true }),
    run: (c, a) => { if (M.start) M.start(); if (a.on || a.tap) { M.liveNoteOn(c.t, a.n, 100); U.sample.last = a.n; } if (a.tap || a.on === false) M.liveNoteOff(c.t, a.n); if (a.key && a.on) U.keys.typed[a.key] = a.n; } },
  { id: 'keys.play', args: { n: 'int', on: 'bool?', tap: 'bool?', vel: 'int?' }, label: 'PLAY A KEY', icon: 'piano', tip: 'Play the note. Lower on the key is louder', gen: (c, r) => ({ n: 36 + Math.floor(r() * 48), vel: 100, tap: true }),
    run: (c, a) => { if (M.start) M.start(); if (a.on || a.tap) { M.liveNoteOn(c.t, a.n, a.vel || 100); U.sample.last = a.n; } if (a.tap || a.on === false) M.liveNoteOff(c.t, a.n); } },
  // presets, by where you are (V.presetPicker): only what fits
  { id: 'preset.load', args: { for: 'str', name: 'str', pad: 'int?', slot: 'int?', t: 'int?' }, label: (c, a) => a.name || 'A PRESET', icon: 'star', when: (c, a) => !!V.presetPicker(a).items.find(i => i.name === a.name) && (a.for !== 'pad' || (M.song.tracks[a.t != null ? a.t : U.track] || {}).mode === 3), // (a drum sound goes on a pad: a drum track's)
    tip: (c, a) => { const pk = V.presetPicker(a), it = pk.items.find(i => i.name === a.name); return it && it.rec && it.rec.about ? it.rec.about : it ? 'Load ' + it.name + (it.cat ? ' (' + it.cat + ')' : '') + ' into ' + ({ kit: 'the kit', pad: 'pad ' + ((a.pad != null ? a.pad : U.pad) + 1), patch: 'the sound', insert: 'insert slot ' + ((a.slot || 0) + 1), fx: 'effect slot ' + 'ABC'[a.slot || 0], mangles: 'the mangles', grooves: 'the pattern' })[pk.for] : 'Load a preset'; }, // a preset with a note (its about: spec 37.1) says that instead
    gen: (c, r) => { const fors = (c.drum ? ['kit', 'pad'] : ['patch']).concat(['insert', 'fx', 'mangles', 'grooves']), f = fors[Math.floor(r() * fors.length)], cx = { for: f, slot: f === 'fx' ? Math.floor(r() * 3) : 0, pad: f === 'pad' ? Math.floor(r() * 8) : undefined }, it = V.presetPicker(cx).items; return it.length ? Object.assign(cx, { name: it[Math.floor(r() * it.length)].name }) : null; },
    run: (c, a) => { const it = V.presetPicker(a).items.find(i => i.name === a.name); if (!it) return []; K.say('Loaded ' + it.name); return V.presetOps(a, it.rec); } },
  { id: 'keys.modwheel', args: { value: 'num' }, label: 'MOD WHEEL', noIcon: 'a wheel', tip: 'Mod wheel, a source in the mod matrix', gen: (c, r) => ({ value: r() }), run: (c, a) => { M.modWheel = K.clamp(a.value, 0, 1); } },
]);
// a command a page: the tabs
const pageCmds = () => V.pages.forEach(p => { if (!C.get('go.' + p.key)) C.def({ id: 'go.' + p.key, args: {}, scope: 'global', label: p.name, icon: p.icon, tip: () => V.pageWhy(p.key) || p.tip, gen: () => ({}),
  when: () => !V.pageWhy(p.key), whyNot: () => V.pageWhy(p.key), needs: p.key === 'table' ? () => ['op.kind', { k: U.op, type: 'TABLE' }] : undefined,
  run: () => { if (p.key === 'table') { const ops = V.patch().ops; if (!ops[U.op] || ops[U.op].type !== 'TABLE') U.op = Math.max(0, ops.findIndex(o => o && o.type === 'TABLE')); } V.go(p.key); } }); });

// ======================================================================= row one: the logo and the front panel
function frontPanel() {
  G.fill(0, 0, W, ROW1, 'face'); G.fill(0, 0, W, 1, 'faceHi'); G.fill(0, ROW1 - 1, W, 1, 'black');
  // the logo: a badge on the panel
  G.fill(4, 4, 126, 23, 'g2'); G.frame(3, 3, 128, 25, 'black');
  for (let i = 0; i < 8; ++i) G.fill(8 + i * 2, 8, 1, 15, G.TRACK[i]);
  K.label('logo', 26, 15, 102, 'STELLATE 88', 'white', 'logo');
  K.region(3, 3, 128, 25, { id: 'logo.about', cursor: 'finger', tip: C.tipOf('app.about'), cmd: 'app.about', click: () => C.exec('app.about') });
  const T = M.transport || {}, y = 4, h = 22, f = K.flow(140, y, 4);
  K.button('t.play', f.take(58), y, 58, h, { cmd: 'transport.play', short: 'PLAY', label: 'PLAY', col: 'play', ink: 'ink' });
  // SCENE, or (looping) the scene that loops; a scene launched, waiting for the bar, blinks
  const lp = X.looping(chart()), wait = lp && M.scenePending >= 0 && (K.now() / 250 | 0) % 2;
  K.button('t.loop', f.take(66), y, 66, h, { cmd: 'transport.loop', label: lp ? G.fit(sceneName(V.playingScene()), 66 - 12 - 14, 'small') : 'SCENE', font: lp ? 'small' : undefined, col: wait ? 'g8' : 'select' });
  K.button('t.stop', f.take(30), y, 30, h, { cmd: 'transport.stop', label: '' });
  K.button('t.rec', f.take(30), y, 30, h, { cmd: 'transport.rec', label: '', col: 'rec', acc: 'rec', ink: 'white', inkOff: 'recDk' });
  // the position and the state, on a little LCD
  const lx = f.take(84); G.well(lx, y, 84, h, 'lcd');
  const pos = T.playing ? Math.max(0, Math.floor(T.posSteps || 0)) : 0, bar = Math.floor(pos / 16) + 1, beat = Math.floor(pos % 16 / 4) + 1, six = pos % 4 + 1;
  K.elide('t.pos', lx + 3, y + h / 2, 54, `${String(bar).padStart(3, ' ')}.${beat}.${six}`, T.playing ? 'lcdText' : 'lcdDim', 'ui');
  const st = chart(); K.label('t.state', lx + 56, y + h / 2, 26, X.LABEL[st.state], st.state === 'RECORDING' ? 'rec' : T.playing ? 'lcdText' : 'lcdDim', 'small', 'right');
  K.region(lx, y, 84, h, { id: 't.posr', tip: 'Bar, beat, sixteenth. ' + st.state + (M.pluginSettings && M.pluginSettings.syncToHost && M.plugin ? ', synced to the host' : '') });
  f.take(2);
  K.field('t.bpm', f.take(76), y, 76, h, C.bind('song.bpm', {}, { label: 'BPM' }));
  K.field('t.swing', f.take(78), y, 78, h, C.bind('song.swing', {}, { label: 'SWING' }));
  K.pick('t.key', f.take(66), y, 66, h, Object.assign(C.bind('song.key', {}, { label: 'KEY' }), { cols: 2 }));
  K.pick('t.scale', f.take(110), y, 110, h, Object.assign(C.bind('song.scale'), { menuW: 140 }));
  f.take(2);
  K.button('t.metro', f.take(26), y, 26, h, { cmd: 'transport.metro', label: '' });
  K.button('t.fill', f.take(26), y, 26, h, { cmd: 'transport.fill', label: '', col: 'amber', ink: 'ink', hold: on => C.exec('transport.fill', { on }) });
  f.take(2);
  K.button('t.undo', f.take(26), y, 26, h, { cmd: 'edit.undo', label: '' });
  K.button('t.redo', f.take(26), y, 26, h, { cmd: 'edit.redo', label: '' });
  // the budget: the slots in use, the ROM and the RAM (section 22); then the master volume, always in reach, and the output
  if (V.budgetGauge) V.budgetGauge('t.budget', f.take(18), y, 18, h);
  f.take(4); const mw = W - 6 - 14 - f.x;
  if (V.masterBar && mw >= 50) { V.masterBar(f.x, y + 2, mw, h - 4);
    const mx = W - 6 - 10; K.meterLR(mx, y, 10, h, M.masterLR, { up: true, segs: 8 });
    K.region(mx, y, 10, h, { id: 't.meter', tip: 'Output level, left and right' }); }
}
V.songMenu = () => [{ cmd: 'file.new' }, { cmd: 'file.open' }, { cmd: 'file.save' }, { cmd: 'file.saveAs' }, { cmd: 'file.rename' }, { sep: true }, { cmd: 'file.export' }, { cmd: 'file.import' }, { sep: true }, { cmd: 'view.lores', args: { on: 1 } }, { cmd: 'machine.expanded' }, { cmd: 'setup.boot' }];

// ======================================================================= row two: the song, and the page tabs
function tabRow() {
  const y0 = ROW1, h = ROW2 - ROW1;
  G.fill(0, y0, W, h, 'g3'); G.fill(0, ROW2 - 1, W, 1, 'black');
  // the song: its name, save, the song menu (over the tracks)
  const y = y0 + 4, bh = 19;
  K.textField('t.name', 4, y, 106, bh, Object.assign(C.bind('song.name'), { max: 20, font: 'ui', elide: true }));
  K.button('t.save', 114, y, 24, bh, { cmd: 'file.save', label: '' });
  K.menuButton('t.files', 142, y, 24, bh, { cmd: 'menu.song', label: '', menuW: 190, items: () => V.songMenu() });
  // the tabs: the selected one is the page's own colour and runs down into it
  let x = CR.x - 4;
  // (a page without a tab, TABLE, is reached from what opens it; its parent's tab is lit while it shows)
  const tabs = V.pages.filter(p => !p.parent), here = V.tabOn = (V.page(U.page) || {}).parent || U.page;
  const room = CR.x + CR.w + 4 - x, need = tabs.map(p => Math.ceil(G.tw(p.name, 'ui')) + 26), pad = Math.max(0, Math.floor((room - need.reduce((a, b) => a + b, 0)) / tabs.length));
  // (a tab that cannot open, TABLE without a wavetable operator: a ghost, and it says why: go.table's when)
  K.tabs('page', x, y0 + 3, 0, h, tabs.map((p, i) => ({ id: 'page.' + p.key, cmd: 'go.' + p.key, label: p.name, icon: p.icon, w: need[i] + pad, on: here === p.key, tip: V.pageWhy(p.key) || C.tipOf('go.' + p.key) })), { style: 'page', onCol: V.headerCol || 'g2', run: 1 });
}

V.about = () => K.ask({ title: 'ABOUT THE STELLATE 88', icon: 'star', w: 560, text: [
  'Groovebox. Eight tracks on the ISD-88, the DSP-88 and the Stellate band.',
  '',
  'Space: play or stop. A to K: notes. Z, X: octave. Cmd-Z, Shift-Cmd-Z: undo, redo.',
  'NOTES: D draw, S select, arrows nudge, Delete removes. Cmd-A, C, X, V, D: select all, copy, cut, paste, duplicate.',
  'Hover a control for its tooltip. Double-click a value to reset it. Right-click a value to modulate or automate it.',
  '',
  'Fonts: Departure Mono by Helena Zhang, Silkscreen by Jason Kottke, Pixelify Sans by Stefie Justprince (SIL Open Font License).',
  'Samples: FluidR3 GM by Frank Wen (MIT), FreePats (CC0), Versilian Community Sample Library (CC0). See CREDITS.txt.',
  'COMPOSE: the Stellate composer (aboard-io/stellate), used with permission.',
  'Words: the CMU Pronouncing Dictionary, (C) 1993 to 2015 Carnegie Mellon University (BSD). See CREDITS.txt.',
].join('\n'), buttons: [{ label: 'OK', act: () => {}, col: 'select' }], enter: () => { K.dialog = null; } });

// IMPORT…: a floppy PNG (or a song's .json) from a file, opened as a dropped one is (ui/os/drop.js)
V.importSong = async () => {
  const f = await L.api('importFile', ['png', 'json']); if (!f || !f.base64) return;
  return V.openFiles([{ name: f.name || 'song.png', bytes: P.fromB64(f.base64) }]);
};

// ======================================================================= the tracks
function sidebar() {
  const x = 0, y0 = 60, w = 168, s = M.song, n = s.tracks.length, maxT = M.MAX_TRACKS || 16;
  G.fill(0, 58, 170, H - 58 - 62, 'g3'); G.fill(169, 58, 1, H - 120, 'black');
  const room = 574 - y0 - 26, ch = Math.min(63, Math.floor(room / n) - 1), compact = ch < 50;
  const anySolo = s.tracks.some(t => t.solo);
  s.tracks.forEach((t, i) => {
    const y = y0 + i * (ch + 1), sel = U.track === i, hv = K.isHover('trk.' + i), c = V.stealFlash && V.stealFlash(i) ? 'rec' : G.TRACK[i % 8]; // (red a moment: the budget took a note)
    G.bevel(x + 2, y, w - 4, ch, !sel, sel ? 'g13' : hv ? 'g11' : 'face');
    G.fill(x + 2, y, K.STRIPE, ch, c); G.fill(x + 2 + K.STRIPE, y, 1, ch, 'ink');
    if (sel) K.selFrame(x + 2, y, w - 4, ch);
    const silent = t.mute || (anySolo && !t.solo);
    K.region(x + 2, y, w - 4, ch, { id: 'trk.' + i, cursor: 'hand', cmds: ['track.select', 'track.move', 'track.rename'], tip: `${t.name}, ${D.MODE_NAME(t.mode)} track on MIDI channel ${t.midiCh || i + 1}`,
      down: () => { C.exec('track.select', { t: i }); }, dbl: () => C.exec('track.rename', { t: i }), move: (mx, my) => { const to = K.clamp(Math.floor((my - y0) / (ch + 1)), 0, n - 1); K.drag.to = to; },
      up: (mx, my, d) => { const to = d && d.to; if (to != null && to !== i && d.moved) C.exec('track.move', { from: i, to }); } });
    const act = M.activity && M.activity[i], lvl = M.meters && M.meters[i];
    const mh = compact ? Math.min(18, ch - 4) : 18, my = compact ? y + (ch - mh) / 2 : y + 4;
    if (t.mode !== 3) K.menuButton('trk.f' + i, x + 100, my, 19, mh, { cmd: 'menu.follow', label: '', icon: 'follow', on: (t.follow || 'DEGREE') !== 'OFF', col: 'amber', ink: 'ink', tip: 'Follow the chords: ' + (t.follow || 'DEGREE'), menuW: 170, items: () => V.followItems(i) });
    K.muteSolo(['trk.m' + i, 'trk.s' + i], i, x + 122, my, K.MS_ROW, mh, { gap: 22 - K.MS_ROW });
    if (compact) {
      G.icon(D.MODE_ICON[t.mode] || 'mPOLY', x + 12, y + (ch - 12) / 2, silent ? 'g7' : 'ink');
      K.elide('trk.n' + i, x + 28, y + ch / 2 - (ch >= 26 ? 3 : 0), 68, t.name, silent ? 'g6' : 'ink', 'ui');
      if (ch >= 26) K.meter(x + 28, y + ch - 6, 88, 3, lvl, { bg: 'g8', pad: 0, dim: silent });
      return;
    }
    G.icon(D.MODE_ICON[t.mode] || 'mPOLY', x + 14, y + 6, silent ? 'g7' : 'ink');
    K.elide('trk.n' + i, x + 30, y + 12, 66, t.name, silent ? 'g6' : 'ink', 'ui');
    const p = t.patterns[t.cur];
    K.elide('trk.p' + i, x + 14, y + 28, 102, (p ? p.name : '—') + ' · ' + D.MODE_NAME(t.mode), 'g4', 'small');
    for (let v = 0; v < 8; ++v) { const a = act ? act[v] : 0; G.fill(x + 14 + v * 9, y + 40, 7, 6, a > 0.4 ? c : a > 0.05 ? c + 'd' : 'g8'); }
    K.meter(x + 14, y + ch - 10, 148, 5, lvl, { bg: 'g8', pad: 0, dim: silent });
    const mg = (t.mangles || []).filter(q => q.on).length;
    if (mg) { G.icon('pMangle', x + 120, y + 37, 'ink', 'amber'); K.label('trk.mg' + i, x + 134, y + 43, 28, String(mg), 'ink', 'small'); }
  });
  if (K.drag && /^trk\.\d+$/.test(K.drag.h.id) && K.drag.to != null && K.drag.moved) G.fill(2, y0 + K.drag.to * (ch + 1) - 1, w - 4, 3, 'amber');
  V.trackTools(4, 574 - 24, 20);
}
// + TRACK (a menu), duplicate, delete and the count: under the track list, or in ARRANGE's header (it has no list)
V.trackTools = (x, y, h, ink = 'g11') => {
  const n = M.song.tracks.length, maxT = M.MAX_TRACKS || 16;
  K.menuButton('trk.add', x, y, 64, h, { cmd: 'menu.addTrack', primary: true, disabled: !C.when('menu.addTrack'), items: () => V.addTrackItems() });
  K.button('trk.dup', x + 68, y, 26, h, { cmd: 'track.dup', label: '' });
  K.button('trk.del', x + 98, y, 26, h, { cmd: 'track.remove', label: '' });
  K.label('trk.count', x + 128, y + h / 2, 34, n + '/' + maxT, ink, 'small', 'right');
};
V.addTrackItems = () => {
  const items = /** @type {any[]} */ ([{ cmd: 'track.add', args: { mode: 0 } }, { cmd: 'track.add', args: { mode: 1 } }, { cmd: 'track.add', args: { mode: 3 } }]);
  const kits = (L.presets.kits || []).filter(k => k.kit), pats = (L.presets.patches || []).filter(p => p.patch);
  if (kits.length || pats.length) items.push({ sep: true, label: 'FROM A PRESET' });
  for (const k of kits.slice(0, 8)) items.push({ cmd: 'track.addPreset', args: { kind: 'kit', name: k.name }, hint: 'KIT' });
  const cats = {}; for (const p of pats) (cats[p.cat] = cats[p.cat] || []).push(p);
  for (const c of Object.keys(cats).filter(c => !/DRUM|PERC/.test(c)).slice(0, 12)) items.push({ cmd: 'track.addPreset', args: { kind: 'patch', name: cats[c][0].name }, hint: c });
  return items;
};

// ======================================================================= the keyboard
function keyboard() {
  const y = 580, h = 40, held = U.keys.held;
  G.fill(0, 576, W, 46, 'g2'); G.fill(0, 576, W, 1, 'black');
  K.button('kb.dn', 6, y, 22, 18, { cmd: 'keys.octDown', label: '' });
  K.button('kb.up', 30, y, 22, 18, { cmd: 'keys.octUp', label: '' });
  K.label('kb.oct', 6, y + 30, 50, 'OCT ' + K.signed(U.oct), 'g11', 'small');
  const mx = 58; G.well(mx, y, 14, h, 'well'); const mh = (M.modWheel || 0) * (h - 4); G.fill(mx + 2, y + h - 2 - mh, 10, mh, 't3');
  const wheel = b => C.exec('keys.modwheel', { value: K.clamp((y + h - b) / h, 0, 1) });
  K.region(mx, y, 14, h, { id: 'kb.mod', cursor: 'ns', cmd: 'keys.modwheel', tip: C.tipOf('keys.modwheel'), down: (a, b) => wheel(b), move: (a, b) => wheel(b), dbl: () => C.exec('keys.modwheel', { value: 0 }) });
  const x0 = 78, base = 36 + 12 + U.oct * 12, nWhite = 42, kw = (W - x0 - 6) / nWhite, drum = V.drum();
  // a SAMPLE operator's ROOT (section 31): an amber mark on its key; a chop BY KEY marks the keys its slices are on
  const sop = drum ? null : sampleOpShown(), root = sop && V.sampleRoot ? V.sampleRoot(sop) : -1;
  const nsl = sop && sop.slice === -2 ? (sop.slices || []).length : 0;
  const mark = (n, x, w) => { if (n === root) { G.fill(x + 1, y, w - 2, 4, 'amber'); } else if (nsl && n > root && n < root + nsl) G.fill(x + 1, y, w - 2, 2, 'amber'); };
  // the tuning (2b.4): the track's, the song's; each key's pitch against the nearest equal-tempered one, as a dot
  // above (sharp) or below (flat) the key's middle, 50 cents at most to its edge
  const trk = M.song.tracks[U.track] || {}, tun = drum ? null : D.tuningTable(trk.tuning || M.song.tuning, M.song.key);
  const dev = n => { if (!tun) return 0; const p = tun[n]; return (p - Math.round(p)) * 100; };
  const dot = (n, x, w, top, ink) => { if (!tun) return; const c = dev(n); if (Math.abs(c) < 1) return; G.fill(Math.round(x + w / 2 - 2), Math.round(top - K.clamp(c, -50, 50) / 50 * 6), 4, 2, c > 0 ? 'amber' : ink); };
  let wi = 0; const blacks = [];
  for (let n = base; wi < nWhite; ++n) {
    const pc = n % 12, white = [0, 2, 4, 5, 7, 9, 11].includes(pc);
    if (!white) { blacks.push([x0 + wi * kw - kw * 0.32, n]); continue; }
    const x = x0 + wi * kw, on = held['k' + n] != null;
    G.fill(x, y, kw - 1, h, on ? G.TRACK[U.track % 8] : 'paper');
    G.fill(x, y + h - 3, kw - 1, 3, on ? G.TRACK[U.track % 8] + 'd' : 'g10');
    if (!drum && !M.inScale(n, M.song)) G.fill(x + 2, y + h - 10, kw - 5, 4, 'g11');
    if (pc === 0) K.label('kb.c' + n, x + 2, y + h - 12, kw - 3, 'C' + (Math.floor(n / 12) - 1), 'g6', 'small');
    if (root >= 0) mark(n, x, kw - 1);
    dot(n, x, kw - 1, y + 30, 't2');
    // a white key's hit: under the black keys, full width; between them, as wide as the gap (no two keys overlap)
    const bl = [2, 4, 7, 9, 11].includes(pc) ? kw * 0.32 : 0, br = [0, 2, 5, 7, 9].includes(pc) && wi < nWhite - 1 ? kw * 0.32 : 0;
    keyHit('k' + n + '.u', x + bl, y, kw - bl - br - (br ? 0 : 1), h * 0.6, n, y, h, 'k' + n);
    keyHit('k' + n, x, y + h * 0.6, kw - 1, h * 0.4, n, y, h);
    wi++;
  }
  for (const [x, n] of blacks) { const on = held['k' + n] != null; G.fill(x, y, kw * 0.64, h * 0.6, on ? G.TRACK[U.track % 8] : 'ink'); G.fill(x + 1, y + h * 0.6 - 3, kw * 0.64 - 2, 2, on ? 'white' : 'g4'); if (root >= 0) mark(n, x, kw * 0.64); dot(n, x, kw * 0.64, y + 12, 'white'); if (x >= x0) keyHit('k' + n, x, y, kw * 0.64, h * 0.6, n); }
}
// the selected sound's SAMPLE operator: the one selected, else the first
function sampleOpShown() {
  const ops = (V.patch() || {}).ops || [], o = ops[U.op];
  return o && o.type === 'SAMPLE' ? o : ops.find(q => q && q.type === 'SAMPLE') || null;
}
const keyTip = n => { const o = sampleOpShown(), tr = M.song.tracks[U.track] || {}, tun = V.drum() ? null : D.tuningTable(tr.tuning || M.song.tuning, M.song.key);
  if (tun) { const p = tun[n], near = Math.round(p), c = Math.round((p - near) * 1000) / 10; /* (cents, to a tenth) */ return M.noteName(n) + ' sounds ' + (near === n && Math.abs(c) < 0.05 ? 'as written' : M.noteName(near) + (Math.abs(c) >= 0.05 ? ' ' + (c > 0 ? '+' : '') + c + ' cents' : '')); }
  if (!o || !V.sampleRoot) return M.noteName(n); const r = V.sampleRoot(o), ns = o.slice === -2 ? (o.slices || []).length : 0;
  return M.noteName(n) + (n === r ? ', the sample\'s root' : '') + (ns && n >= r && n < r + ns ? ', slice ' + (n - r + 1) : ''); };
function keyHit(id, x, y, w, h, n, vy = y, vh = h, key = id) {
  K.region(x, y, w, h, { id, cursor: 'finger', cmd: 'keys.play', tip: V.drum() ? 'Plays pad ' + ((((n - 36) % 8) + 8) % 8 + 1) : keyTip(n),
    down: (mx, my) => { const vel = K.clamp(Math.round(40 + (my - vy) / vh * 87), 1, 127); U.keys.held[key] = n; C.exec('keys.play', { n, vel, on: true }); },
    up: () => { if (U.keys.held[key] != null) { C.exec('keys.play', { n, on: false }); delete U.keys.held[key]; } } });
}

// ======================================================================= the status line
function statusBar() {
  G.fill(0, 622, W, 18, 'g13'); G.fill(0, 622, W, 1, 'black');
  const fresh = K.now() - K.toast.t < 3500;
  const s = fresh ? K.toast.text : (K.hover && K.hover.tip) || (M.libraryLoaded === false ? 'Loading the library…' : 'STELLATE 88');
  K.elide('status', 8, 631, W - 200, s, fresh ? 'recDk' : 'ink', 'ui');
  K.label('status.out', W - 168, 631, 30, 'OUT', 'g4', 'small');
  K.meterLR(W - 137, 625, 134, 12, M.masterLR, { segs: 24, bg: 'g13', unlit: 'g11' });
}

// ======================================================================= files the transport reaches
V.saveSong = async (name) => {
  name = name || M.song.name || 'UNTITLED';
  if (name !== M.song.name) Doc.dispatch([O.set(['name'], name)], { label: 'RENAME' });
  try { const png = await L.songPNG(); const ok = await L.api('saveSong', name, P.toB64(png)); K.say(ok === false ? "Couldn't save " + name : 'Saved ' + name); V.filesDirty = true; return png; }
  catch (e) { K.say("Couldn't save: " + e.message); return null; }
};
// The floppy, out: through the claude.ai downloads capability when the page is an artifact (its sandbox refuses a
// download a page starts), else the backend's exportFile (the plugin's save dialog; a browser's download). The
// capability is asked for at once, inside the click, before anything is awaited.
V.exportSong = () => {
  const cap = L.downloadsCapability();
  return (async () => {
    try {
      const png = await L.songPNG(), name = (M.song.name || 'SONG').replace(/[^\w -]/g, '').trim() + '.png';
      const r = await L.exportFile(name, png, 'image/png', cap);
      if (r.ok) K.say('Exported ' + (r.where || name));
      else K.say(r.cancelled ? 'Export cancelled' : "Couldn't export: " + (r.error || 'the file was not written'));
      return png;
    } catch (e) { K.say("Couldn't export: " + e.message); return null; }
  })();
};

// ======================================================================= the frame
let lastFrame = 0;
V.errors = [];
const LEGACY = {}; // pages not yet converted to commands: none (the lint fails on a legacy region)
function draw() {
  K.hits = []; K.panels = []; K.bars = []; K.transient = null;
  if (BS && BS.draw()) return; // the start-up screen, while the machine starts (ui/os/boot.js)
  if (V.channel && V.channel.on()) V.channel.step(K.now()); // CHANNEL: the next slot when this one has run (43.12)
  if (V.vid && M.song) { const v0 = performance.now(); V.vid.background(K.now()); V.perf.vid += performance.now() - v0; } // the VSE-88 runs while a song that uses it plays, whatever the page (43.8)
  if (V.vid && V.vid.drawFull && M.song && V.vid.drawFull()) { K.drawCursor(); return; } // VID's FULL SCREEN: the picture alone (43.15)
  if (V.lo && V.lo.frame()) { if (V.drawDrop) V.drawDrop(); return; } // LO-RES (320 x 200, ui/os/lores/): its own frame, the same commands
  G.begin();
  G.dither(0, 0, W, H, 'desk', 'desk2');
  if (!M.song) { G.text(40, 60, 'STARTING…', 'white', 'title'); return; }
  pageCmds();
  V.followEngine();
  if (U.track >= M.song.tracks.length) U.track = M.song.tracks.length - 1;
  if (V.pageWhy(U.page)) V.go('sound'); // (on TABLE, and the track picked has no wavetable: its sound instead)
  const page = V.page(U.page) || V.pages[0];
  V.headerCol = null;
  // ARRANGE, MIX, CHORDS and COMPOSE have no track list beside it (V.WIDE): the page takes that width too
  const PR = V.pageRect();
  try {
    if (PR === CR) sidebar(); else G.fill(0, 58, PR.x, H - 120, 'g3');
    G.fill(PR.x - 4, PR.y - 4, PR.w + 8, PR.h + 8, 'g2');
    G.fill(PR.x, PR.y, PR.w, PR.h, 'face');
    G.clip(PR.x, PR.y, PR.w, PR.h);
    const h0 = K.hits.length;
    K.legacyPage = LEGACY[page.key] ? page.key : null;
    try { page.draw(PR); } finally { K.legacyPage = null; K.panels.push({ stop: true, at: K.hits.length }); } // (the page's panels end here)
    for (let i = h0; i < K.hits.length; ++i) { const h = K.hits[i]; if (h.layer || h.id === 'menu.bg') continue; if (h.x < PR.x - 1 || h.y < PR.y - 1 || h.x + h.w > PR.x + PR.w + 1 || h.y + h.h > PR.y + PR.h + 1) K.lint.set('bounds:' + h.id, { id: h.id, text: '(outside the page: ' + Math.round(h.x) + ',' + Math.round(h.y) + ' ' + Math.round(h.w) + 'x' + Math.round(h.h) + ')', need: Math.round(h.x + h.w), have: PR.x + PR.w }); }
    G.unclip();
  } catch (err) { G.unclip && G.g.restore && G.g.restore(); G.text(CR.x + 10, CR.y + 40, 'ERROR: ' + err.message, 'rec'); V.errors.push(String(err && err.stack || err)); if (typeof console !== 'undefined') console.error(err); }
  try { keyboard(); frontPanel(); tabRow(); statusBar(); } catch (err) { V.errors.push(String(err && err.stack || err)); if (typeof console !== 'undefined') console.error(err); }
  K.drawMenu();
  K.drawDialog();
  K.hover = K.drag ? K.drag.h : K.find(K.mouse.x, K.mouse.y);
  K.drawTip();
  if (V.drawDrop) V.drawDrop(); // files held over the window: DROP TO LOAD (ui/os/drop.js)
  K.drawCursor();
}
V.draw = () => { draw(); textFocus(); };
// MEMORY's CPU, the screen's side (the page's main thread): its frames, how long each took to draw (the VSE-88's part
// apart), summed and published once a second as V.perf.last
V.perf = { t0: 0, frames: 0, draw: 0, vid: 0, peak: 0, last: null };
function frame(t) {
  requestAnimationFrame(frame);
  if (BS) BS.ownLoop = false; // (the start-up screen drew its own frames until now)
  if (t - lastFrame < 15) return; lastFrame = t;
  const P = V.perf, d0 = performance.now();
  G.resize();
  draw();
  textFocus();
  const ms = performance.now() - d0;
  P.frames++; P.draw += ms; if (ms > P.peak) P.peak = ms;
  if (!P.t0) P.t0 = d0;
  else if (d0 - P.t0 >= 1000) { const s = (d0 - P.t0) / 1000; P.last = { fps: P.frames / s, draw: P.draw / P.frames, vid: P.vid / P.frames, peak: P.peak, busy: P.draw / (d0 - P.t0) }; Object.assign(P, { t0: d0, frames: 0, draw: 0, vid: 0, peak: 0 }); }
}

// ======================================================================= typing: the platform's text and clipboard
// While a field is open (K.edit), a hidden textarea in a browser has the keyboard: the browser's input methods (an
// accent from option-E then E, a dead key, kana) type into it, and what they make goes into the field (K.typeText).
// The canvas draws the field; the textarea is never seen (it sits at the field, so an input method's window opens
// there). The keys that edit (the arrows, delete, cmd-A, cmd-Z) go to the field (K.key). Cmd-V lets the browser paste
// (its paste event: no permission asked); cmd-C and cmd-X write the system's clipboard (navigator.clipboard, within
// the key's gesture). The plugin uses JUCE's clipboard (M.clipboard), and its editor takes the keyboard's focus from
// the host while a field is open (M.keyFocus); the native machine: SDL's clipboard and text input (src/machine/js/host.js).
const TI = (() => {
  try {
    if (typeof document === 'undefined' || !document.body || typeof document.createElement !== 'function') return null;
    const t = document.createElement('textarea');
    if (!t || typeof t.focus !== 'function' || !t.style || typeof t.addEventListener !== 'function' || typeof document.body.appendChild !== 'function') return null;
    for (const [k, v] of [['autocomplete', 'off'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['spellcheck', 'false'], ['aria-hidden', 'true'], ['tabindex', '-1']]) t.setAttribute(k, v);
    Object.assign(t.style, { position: 'fixed', left: '0px', top: '0px', width: '2px', height: '16px', padding: '0', border: '0', margin: '0', opacity: '0', resize: 'none', overflow: 'hidden', pointerEvents: 'none', zIndex: '-1', fontSize: '16px', background: 'transparent', color: 'transparent', caretColor: 'transparent' });
    document.body.appendChild(t);
    let composing = false;
    t.addEventListener('compositionstart', () => { composing = true; });
    t.addEventListener('compositionend', e => { composing = false; const s = e.data || t.value; t.value = ''; if (s) K.typeText(s); });
    t.addEventListener('input', e => { if (composing || e.isComposing) return; const s = t.value; t.value = ''; if (s) K.typeText(s); });
    t.addEventListener('paste', e => { e.preventDefault(); const s = e.clipboardData ? e.clipboardData.getData('text/plain') : ''; if (s) { K.clip.text = s; K.pasteText(s); } });
    t.addEventListener('copy', e => { const s = K.selectedText(); if (!s || !e.clipboardData) return; e.preventDefault(); e.clipboardData.setData('text/plain', s); K.clip.text = s; });
    t.addEventListener('cut', e => { const s = K.selectedText(); if (!s || !e.clipboardData) return; e.preventDefault(); e.clipboardData.setData('text/plain', s); K.editCmd('cut'); });
    return { t, active: () => document.activeElement === t };
  } catch (e) { return null; }
})();
// the system's clipboard: the plugin's (JUCE), the native machine's (SDL), a browser's (a secure page's
// navigator.clipboard; else a copy written through the textarea)
K.clip.sys = M.clipboard || (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText ? { write: s => navigator.clipboard.writeText(s), read: () => navigator.clipboard.readText ? navigator.clipboard.readText() : null }
  : TI ? { write: s => { try { const a = document.activeElement; TI.t.value = s; TI.t.select(); document.execCommand('copy'); TI.t.value = ''; if (a && a.focus) a.focus(); } catch (e) { /* the machine's copy */ } } } : null);
// the textarea has the keyboard while a field is open (and sits on the field), the canvas when not; the plugin's
// editor and the native window are told (M.keyFocus)
let typing = false;
function textFocus() {
  const on = !!K.edit;
  if (TI) {
    if (on) {
      const h = K.byId(K.edit.id), r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : null;
      if (h && r) { TI.t.style.left = Math.round(r.left + (h.x + 4) * r.width / G.W) + 'px'; TI.t.style.top = Math.round(r.top + (h.y + h.h) * r.height / G.H) + 'px'; }
      if (!TI.active()) { try { TI.t.focus({ preventScroll: true }); } catch (e) { TI.t.focus(); } }
    } else if (TI.active()) { TI.t.value = ''; TI.t.blur(); if (cv.focus) cv.focus(); }
  }
  if (on !== typing) { typing = on; if (M.keyFocus) try { const p = M.keyFocus(on); if (p && p.catch) p.catch(() => {}); } catch (e) { /* the host keeps its keys */ } }
}
V.textFocus = textFocus;

// ======================================================================= the mouse and the keys
const pos = e => { const r = cv.getBoundingClientRect(), w = G.W, h = G.H; return { x: (e.clientX - r.left) * w / (r.width || w), y: (e.clientY - r.top) * h / (r.height || h) }; }; // (in the mode's logical pixels)
// ======================================================================= pinching
// The browser's own zoom is off: iOS ignores user-scalable=no, and once it had zoomed in the screen took every touch,
// so nothing could zoom back out. Two fingers on the screen zoom it here instead: from fitting the window (never
// smaller) to four times, about the fingers, and move it; brought back near fitting it snaps to fit. HI-RES only
// (LO-RES fills the phone). While two fingers are down, and until both are up, the fingers press nothing.
const Z = { s: 1, x: 0, y: 0, t: new Map(), g: null, lock: false };
V.zoom = Z;
const zApply = () => {
  if (Z.s <= 1.0001) { Z.s = 1; Z.x = 0; Z.y = 0; }
  cv.style.transformOrigin = '0 0';
  cv.style.transform = Z.s === 1 ? '' : 'translate(' + Z.x + 'px, ' + Z.y + 'px) scale(' + Z.s + ')';
};
Z.reset = () => { Z.s = 1; Z.g = null; zApply(); G.resize(); };
const zTwo = () => { const [a, b] = [...Z.t.values()]; return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; };
cv.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch') return;
  const Doc = window.S88Doc;
  if (!Z.t.size && Doc) Z.h0 = Doc.history.length; // (what the song's history was before the first finger)
  Z.t.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } // (its lift seen off the screen too)
  if (Z.t.size !== 2 || G.mode === 'lores') return;
  // the first finger's press was not a press: let go of it, and take back what it did to the song (a note drawn)
  K.pointerCancel();
  if (Doc && Z.h0 != null) { let n = 0; while (Doc.history.length > Z.h0 && Doc.undo() != null) ++n; if (n) Doc.future.splice(-n, n); }
  const r = cv.getBoundingClientRect(), p = zTwo(), L0 = r.left - Z.x, T0 = r.top - Z.y;
  Z.g = { s0: Z.s, d0: p.d, L0, T0, w: r.width / Z.s, h: r.height / Z.s, ux: (p.mx - r.left) / Z.s, uy: (p.my - r.top) / Z.s };
  Z.lock = true;
});
cv.addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch' || !Z.t.has(e.pointerId)) return;
  Z.t.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const g = Z.g;
  if (!g || Z.t.size < 2) return;
  const p = zTwo();
  Z.s = Math.min(4, Math.max(1, g.s0 * p.d / g.d0));
  // the point first under the fingers stays under them; the screen still covers where it sits when it fits
  Z.x = Math.min(0, Math.max(g.w - Z.s * g.w, p.mx - g.L0 - Z.s * g.ux));
  Z.y = Math.min(0, Math.max(g.h - Z.s * g.h, p.my - g.T0 - Z.s * g.uy));
  zApply();
});
const zUp = e => {
  if (e.pointerType !== 'touch') return;
  Z.t.delete(e.pointerId);
  if (Z.g && Z.t.size < 2) { Z.g = null; if (Z.s < 1.08) Z.s = 1; zApply(); G.resize(); }
  if (!Z.t.size) Z.lock = false;
};
cv.addEventListener('pointerup', zUp);
cv.addEventListener('pointercancel', zUp);
const zBusy = e => Z.lock && e.pointerType === 'touch';
// (Safari's own pinch, wherever it starts: off)
if (typeof document !== 'undefined' && document.addEventListener) for (const k of ['gesturestart', 'gesturechange']) document.addEventListener(k, e => e.preventDefault(), { passive: false });
{ const set0 = G.setMode; G.setMode = m => { if (m === 'lores' && Z.s !== 1) { Z.s = 1; zApply(); } return set0(m); }; }
// one finger at a time: a second one on the glass (a thumb resting, a two-finger touch) is not a second pointer here
const second = e => e.isPrimary === false && e.pointerType !== 'mouse';
cv.addEventListener('pointerdown', e => {
  if (second(e) || zBusy(e)) { if (e.preventDefault) e.preventDefault(); return; }
  if (M.started && !M.started() && M.start) M.start();
  if (BS && BS.input(e)) { if (e.preventDefault) e.preventDefault(); return; } // (a press on the start-up screen skips it)
  const p = pos(e); try { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
  cv.focus && cv.focus();
  K.pointerDown(p.x, p.y, e); if (e.preventDefault) e.preventDefault();
  textFocus(); // (a press that opened a field: the keyboard to it within the press, as a phone's keyboard needs)
});
cv.addEventListener('pointermove', e => { if (second(e) || zBusy(e)) return; const p = pos(e); K.pointerMove(p.x, p.y, e); });
const up = e => { if (second(e) || zBusy(e)) return; const p = pos(e); K.pointerUp(p.x, p.y); };
cv.addEventListener('pointerup', up);
cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { K.mouse.inside = false; });
// a wheel or a trackpad: up and down, and left and right (deltaX; or shift with a plain wheel), in logical pixels
cv.addEventListener('wheel', e => { const p = pos(e), k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1; if (K.wheel(p.x, p.y, (e.deltaX || 0) * k, (e.deltaY || 0) * k, e)) e.preventDefault(); }, { passive: false });
cv.addEventListener('contextmenu', e => e.preventDefault());
// (files dropped on the screen: ui/os/drop.js, on the window)
window.addEventListener('keydown', e => {
  if (BS && BS.input(e)) { if (e.preventDefault) e.preventDefault(); return; } // (a key on the start-up screen skips it)
  // a field open, with the browser's textarea: what types a character, and an input method's keys, are the textarea's
  // (its input event types them: accents, dead keys, kana); cmd-V is the browser's paste (outside the plugin)
  if (K.edit && TI && TI.active()) {
    if (e.isComposing || e.keyCode === 229 || e.key === 'Dead' || e.key === 'Process') return;
    if (K.printable(e.key) && !(e.metaKey || e.ctrlKey)) return;
    if (!M.plugin && (e.metaKey || e.ctrlKey) && !e.altKey && String(e.key).toLowerCase() === 'v') return;
  }
  if (K.key(e)) { e.preventDefault(); textFocus(); return; }
  if (e.repeat) { if (C.keyOf(e) !== 'left' && C.keyOf(e) !== 'right' && !/^(shift\+)?(up|down|left|right)$/.test(C.keyOf(e))) return; }
  const k = String(e.key || '').toLowerCase();
  if (QW.includes(k) && U.keys.typed[k] != null && !(e.metaKey || e.ctrlKey)) return; // held already
  if (C.key(e)) e.preventDefault();
});
// text pasted into the field being typed in (a lyric pasted into LYRIC; the typing textarea's own paste comes first)
window.addEventListener('paste', e => { if (e.defaultPrevented) return; const t = e.clipboardData && e.clipboardData.getData('text'); if (t && K.paste(t)) e.preventDefault(); });
window.addEventListener('keyup', e => { const k = String(e.key || '').toLowerCase(); if (U.keys.typed[k] != null) { M.liveNoteOff(U.track, U.keys.typed[k]); delete U.keys.typed[k]; } K.onEdit(); });
window.addEventListener('resize', () => G.resize());

// ======================================================================= starting up
const fromHash = () => { const m = /^#([a-z]+)(\d+)?$/i.exec((typeof location !== 'undefined' && location.hash) || ''); if (!m) return; const key = m[1].toLowerCase(); if (V.page(key)) V.go(key); if (m[2] && M.song) U.track = K.clamp(+m[2] - 1, 0, M.song.tracks.length - 1); };
// the engine's edits come in as ops: host automation, the pattern playing, recorded notes, slices to a kit
M.onEngineOps = (ops, label) => Doc.fromEngine(ops, label);
M.onEngineSong = (song, label) => Doc.engineSong(song, label);
M.onSongChanged = () => {};
// Each step is written to the start-up log (ui/model.js, S88Boot) as it happens: the start-up screen shows it
const Bt = window.S88Boot;
const GUARD_MS = 20000; // the engine and the library: if they take longer, the screen starts without them and says so
V.ready = (async () => {
  // the engine and the library: if they fail, or take more than 20 s, the screen still starts and says why
  const why = e => {
    const m = String((e && (e.message || e)) || 'unknown'); V.bootError = m; console.error('STELLATE 88: the engine did not start:', e);
    if (Bt.failed().length) return; // (the backend said which part, and why)
    const l = Bt.lines.find(x => x.state === 'busy');
    Bt.fail(l ? l.id : 'engine', /20 s/.test(m) ? 'It took more than ' + GUARD_MS / 1000 + ' s to answer' : m, 'Reload to try again. If it keeps happening, quit other programs using sound.');
  };
  // the song library (the demos, and the songs saved here), read while the engine starts
  Bt.begin('songs', 'SONG LIBRARY', { icon: 'pFiles' });
  const songs = Promise.all([L.songIndexReady(), M.files ? Promise.resolve(M.files.listSongs()).catch(() => []) : []])
    .then(([demos, mine]) => Bt.done('songs', (demos || []).length + ' DEMOS, ' + (Array.isArray(mine) ? mine.length : 0) + ' SAVED'));
  try { await Promise.race([(M.ready || (M.loadLibrary && M.loadLibrary())), new Promise((_, no) => setTimeout(() => no(new Error('the engine took more than 20 s to start')), GUARD_MS))]); } catch (e) { why(e); }
  await songs;
  if (!M.song) M.newSong();
  U.transport = X.initial({ armed: !!(M.transport && M.transport.rec), sync: !!(M.pluginSettings && M.pluginSettings.syncToHost && M.plugin) });
  // then the song, opened
  Bt.begin('song', 'SONG', { icon: 'bt:song' });
  Doc.load(M.song);
  Bt.done('song', M.song.name + ', ' + M.song.tracks.length + ' TRACKS, ' + (M.song.bpm | 0) + ' BPM');
  // the presets, counted as they come: the machine's and the ones saved here
  const count = (id, label, icon, kinds, words) => { Bt.begin(id, label, { icon });
    return Promise.all(kinds.map(k => L.presetsReady(k))).then(() => Bt.done(id, kinds.map((k, i) => (L.presets[k] || []).length + (L.user[k] || []).length + ' ' + words[i]).join(', '))); };
  await Promise.all([count('sounds', 'SOUNDS', 'bt:sounds', ['patches', 'kits'], ['SOUNDS', 'KITS']), count('effects', 'EFFECTS', 'bt:effects', ['inserts', 'fx'], ['INSERTS', 'EFFECTS']),
    count('grooves', 'GROOVES', 'bt:grooves', ['grooves', 'mangles'], ['GROOVES', 'MANGLE SETS'])]);
  // the Stellate band's genres (stellate.js fetches them as it loads)
  if (M.band) { Bt.begin('band', 'STELLATE BAND', { icon: 'pBand' }); try { if (M.band.ready) await M.band.ready; } catch (e) { /* counted below */ } const n = M.band.genres ? M.band.genres().length : 0; if (n) Bt.done('band', n + ' GENRES'); else Bt.done('band', 'NO GENRES', { warn: true }); }
  try { if (document.fonts && document.fonts.load) await Promise.all(['ui', 'small', 'title', 'logo'].map(f => document.fonts.load(G.FONTS[f].css))); } catch (e) { /* fallback fonts */ }
  G.resetMeasure();
  pageCmds();
  BS.extensions(true); // what this machine has (any not yet found as its part came in): each extension a line, found by a check (ui/os/boot.js)
  if (typeof location !== 'undefined') { fromHash(); window.addEventListener('hashchange', fromHash); }
  return true;
})();
V.ready.then(() => BS.settled(), e => { // the screen could not start: the start-up screen says so, in words
  console.error('STELLATE 88: the screen could not start:', e);
  BS.settled(e);
});
V.ready.then(() => {
  // ?tracks=N: try the screen with N tracks (for looking at the layouts)
  const want = typeof location !== 'undefined' && /[?&]tracks=(\d+)/.exec(location.search || '');
  if (want) { const n = K.clamp(+want[1], 1, 16); while (M.song.tracks.length < n) V.addTrack({ name: 'TRACK ' + (M.song.tracks.length + 1), mode: M.song.tracks.length % 3 === 2 ? 3 : M.song.tracks.length % 3 }); while (M.song.tracks.length > n) V.removeTrack(M.song.tracks.length - 1); V.selectTrack(0); V.resetHistory(); }
  requestAnimationFrame(frame);
});
window.STELLATE88_UI = { U, V, K, G, D, L, P, C, Doc, draw };
})();
