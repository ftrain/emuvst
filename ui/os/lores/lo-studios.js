// STELLATE 88: LO-RES THE STUDIOS (docs/ROADMAP.md 1b; HI-RES's menu on DESIGN, ui/os/app/studios.js): a card of MORE.
// Each studio a heading, what it is, its tools a button each (a tap puts the tool on the track in front as a USER insert:
// studio.put; its four knobs are then the insert's, on MIX), its keyboards (a tap makes the track play the recording
// chosen on SAMPLE from the keys: studio.keys) and its pieces (a tap opens the script at THE CONSOLE, said
// line by line, with RUN). DESIGN itself is HI-RES's; here a tool is heard, not drawn.
(function () {
'use strict';
const V = window.S88V, LO = /** @type {S88LoRes} */ (V.lo), A = window.S88App, C = window.S88C, M = window.S88, U = V.U;
const btn = (/** @type {string} */ cmd, /** @type {any} */ args, /** @type {string} */ label, /** @type {string | null} */ icon, /** @type {any} */ o = undefined) => ({ btn: Object.assign({ cmd, args, label, icon }, o || {}) });
/** a piece: its script opened at THE CONSOLE (open studios/NAME), the console shown */
const piece = (/** @type {string} */ file) => { C.exec('console.line', { value: 'open studios/' + file }); C.exec('lo.card', { card: 'console' }); };
LO.add({ key: 'studios', name: 'STUDIOS', icon: 'folder', tab: 'more', hi: null, tip: 'The research cards: each studio\'s tools on a track, its pieces as scripts',
  views: [{ key: 'cards', name: 'STUDIOS', covers: ['studio.put', 'studio.keys'] }],
  draw(r, p) {
    const b = LO.header(r, p, { title: 'THE STUDIOS' }), tr = M.song.tracks[U.track];
    /** @type {any[]} */ const rows = [{ text: 'A TOOL GOES ON ' + (tr ? tr.name : 'THE TRACK') + ' AS A USER INSERT: ITS KNOBS ON MIX. A KEYBOARD MAKES IT THE TRACK\'S SOUND. A PIECE OPENS AT THE CONSOLE.', col: 'g5' }];
    A.STUDIOS.forEach((cd, card) => {
      rows.push({ head: cd.name }, { text: cd.about, col: 'g5' });
      for (let i = 0; i < cd.tools.length; i += 2) rows.push({ row: /** @type {any[]} */ (cd.tools.slice(i, i + 2).map((f, j) => btn('studio.put', { card, tool: i + j }, f.name, 'link'))).concat(cd.tools.length - i === 1 ? [{ label: '' }] : []) });
      cd.keys.forEach((f, k) => rows.push(btn('studio.keys', { card, k }, f.name + ': ' + (U.sample.sel || 'A RECORDING') + ' FROM THE KEYS', 'oSAMPLE')));
      cd.pieces.forEach(pc => rows.push(btn('console.line', { value: 'open studios/' + pc.file }, pc.name, 'shText', { click: () => piece(pc.file), tip: pc.about })));
    });
    LO.form('lo.studios', b, rows);
  } });
})();
