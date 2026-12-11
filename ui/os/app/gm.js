// STELLATE 88 core: THE GM CARD (docs/STELLATE88.md 58): a 1991 card of samples, the 128 General MIDI programs and
// the GM drum kit (a free General MIDI set: ui/CREDITS.txt), put in and taken out as the song asks (song.machine.gm: the
// engine package's syncCards fetches it, ui/bridge.js), and a track's sound made one of its programs by number and
// name. No drawing: HI-RES draws the slot on MEMORY and the menu on SOUND; LO-RES its rows on MEMORY and SOUND.
(function () {
'use strict';
const M = window.S88, A = window.S88App, C = window.S88C, O = window.S88Ops, Host = window.S88Host;
const rnd = (/** @type {() => number} */ r, /** @type {number} */ n) => Math.floor(r() * n);
const DRUMS = 128; // (the drum kit, after the 128 programs)

/** @returns {any} the card as the engine says it is (its programs, its drum kit), or null when it is out */
A.gmCard = () => (M.cardIn && M.cardIn('GM') ? M.cards.GM : null);
const wanted = (/** @type {CommandCtx} */ c) => !!(c.s.machine && c.s.machine.gm);
/** the program a sound plays (0..127, 128 the drum kit), from its operator A's samples; -1 when it is none of the card's
 * @param {Partial<Patch> | null | undefined} p */
A.gmProgramOf = p => {
  const o = p && p.ops && p.ops[0], g = o && o.type === 'SAMPLE' && typeof o.sample === 'string' ? o.sample : '';
  if (g === 'GM DRUMS') return DRUMS;
  const m = /^GM (\d{3}) /.exec(g);
  return m ? +m[1] - 1 : -1;
};
/** a program's name as the menu says it: '001 ACOUSTIC GRAND PIANO', 'DRUMS: STANDARD KIT' @param {number} p */
A.gmLabel = p => { const g = A.gmCard(); if (!g) return ''; if (p === DRUMS) return 'DRUMS: ' + ((g.drums || {}).name || 'STANDARD KIT'); const pr = (g.programs || [])[p]; return pr ? String(p + 1).padStart(3, '0') + ' ' + pr.name : ''; };
/** the families, eight programs each, as the card lists them: [{name, programs: [p ...]}] */
A.gmFamilies = () => { const g = A.gmCard(), out = /** @type {{ name: string, programs: number[] }[]} */ ([]); if (!g) return out;
  for (const pr of g.programs || []) { let f = out[out.length - 1]; if (!f || f.name !== pr.family) out.push(f = { name: pr.family, programs: [] }); f.programs.push(pr.p); }
  return out; };
/** the sound a track is given for program p (as Studio::gmPatch writes it for a MIDI program change): its operator A the
 * program's samples with the card's envelope, the others off, no filter, nothing routed; the rest of the sound kept
 * @param {number} p @param {Partial<Patch>} from @returns {Patch | null} */
A.gmPatch = (p, from) => {
  const g = A.gmCard(), pr = g && (p === DRUMS ? g.drums : (g.programs || [])[p]); if (!pr) return null;
  const was = M.patch(O.clone(from || {}));
  const op = M.op({ type: 'SAMPLE', sample: pr.group, rrMode: 0, slice: -1, start: 0, rev: 0, keytrack: 1, level: 100, vel: 70, unison: 1, pan: 0, ratio: 3, fine: 0, env: Object.assign({}, pr.env) });
  return M.patch(Object.assign(was, { name: (p === DRUMS ? 'GM DRUMS' : 'GM ' + pr.name).slice(0, 24), filter: 0, drive: 0, grit: 0, fenv: 0, bits: 16, rate: 0, crush: 0, age: 0,
    glide: 0, level: 90, gain: 0, panMode: 0, ops: [op, M.op({}), M.op({}), M.op({})], mod: [] }));
};
// the menu's choices: every program and the kit, after a line for a sound that is none of them
const choices = () => [{ label: 'NOT ONE OF THE CARD\'S', value: -1 }].concat(Array.from({ length: 129 }, (_, p) => ({ label: A.gmLabel(p), value: p })));

C.defs('global', [
  { id: 'machine.gm', args: {}, label: 'THE GM CARD', noIcon: 'a card: its label', on: wanted,
    tip: c => wanted(c) ? 'THE GM CARD is in: the 128 General MIDI programs and a drum kit' : 'Put THE GM CARD in: the 128 General MIDI programs and a drum kit',
    gen: () => ({}), run: c => {
      const on = !wanted(c);
      Host.say(on ? 'THE GM CARD: 128 PROGRAMS AND A DRUM KIT' : 'THE GM CARD IS OUT: ITS SOUNDS ARE SILENT');
      return [O.set(['machine'], Object.assign({}, c.s.machine || {}, { gm: on ? 1 : 0 }))];
    } },
]);
C.defs('sound', [
  { id: 'sound.gm', args: { value: 'int' }, label: 'GM PROGRAM', short: 'GM', noIcon: 'a choice', requires: ['track', '!drum'],
    when: (c, a) => !!A.gmCard() && c.tr.mode !== 4 && (a.value == null || (a.value >= 0 && a.value <= DRUMS)),
    whyNot: c => !A.gmCard() ? (wanted(c) ? 'THE GM CARD is going in' : 'Put THE GM CARD in first (MEMORY)') : 'One of the card\'s 128 programs, or its drum kit',
    needs: c => (A.gmCard() || wanted(c) ? null : ['machine.gm', {}]),
    tip: c => { const p = A.gmProgramOf(c.tr.patch); return p >= 0 ? 'Plays ' + A.gmLabel(p) + ' from THE GM CARD' : 'Play one of THE GM CARD\'s programs, by number'; },
    get: c => A.gmProgramOf(c.tr.patch), opts: choices, gen: (c, r) => ({ value: rnd(r, DRUMS + 1) }),
    run: (c, a) => { const pa = A.gmPatch(a.value, c.tr.patch); if (!pa) return []; Host.say(c.tr.name + ': ' + A.gmLabel(a.value)); return [O.set(['tracks', c.t, 'patch'], pa)]; } },
]);
})();
