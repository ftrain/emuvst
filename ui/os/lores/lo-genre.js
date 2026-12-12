// STELLATE 88: LO-RES GENRES (HI-RES's GENRE DESIGN, docs/STELLATE88.md 49; the logic os/app/design-genre.js): a card of
// MORE. Yours to open (and any genre, found by name), the one open as it stands: what it is, its themes and their
// variations, its form; the seed, NEW SEED and HEAR IT. Editing is HI-RES's.
(function () {
'use strict';
const V = window.S88V, LO = /** @type {S88LoRes} */ (V.lo), A = window.S88App, C = window.S88C, U = V.U, K = window.S88K;
/** @type {LoBtnCell} */
const B = (cmd, args, label, icon, o) => ({ btn: Object.assign({ cmd, args, label, icon: icon || null }, o || {}) });
LO.add({ key: 'genre', name: 'GENRES', icon: 'pBand', tab: 'more', hi: null, tip: 'Your genres: open, hear, a new seed',
  views: [{ key: 'genres', name: 'GENRES', covers: [] }],
  draw(r, p) {
    const b = LO.header(r, p, { title: 'GENRES' }), g = /** @type {BandGenre | null} */ (U.design.g || null), S = A.designGenreSeq, D = A.DESIGN_GENRE;
    const q = String(U.design.gq || ''), found = A.designGenreList().filter(x => x.own || (q && x.name.includes(q))).slice(0, 12);
    /** @type {any[]} */ const rows = [
      { row: [{ draw: (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => K.textField('lo.gn.q', x, y, w, h, { cmd: 'design.genre.search', get: () => U.design.gq || '', set: v => C.exec('design.genre.search', { value: v }), allowEmpty: true, max: 24, font: 'small', elide: true, placeholder: 'FIND', title: 'FIND A GENRE', tip: C.tipOf('design.genre.search') }) },
        B('design.genre.blank', {}, 'NEW', 'plus', { w: 70 })] }];
    for (let i = 0; i < found.length; i += 2) rows.push({ row: /** @type {any[]} */ (found.slice(i, i + 2).map(x => B('design.genre.open', { name: x.name }, x.name, x.own ? 'star' : null, { col: 'select', on: !!g && (U.design.gsel === x.name || g.name === x.name) }))).concat(found.length - i === 1 ? [{ label: '' }] : []) });
    if (!g) { rows.push({ text: 'NONE OPEN', col: 'g5' }); LO.form('lo.gn', b, rows); return; }
    const f = A.designGenreForm();
    rows.push({ head: g.name + (U.design.gdirty ? ' · CHANGED' : '') },
      { text: [g.year ? String(g.year) : '', g.place || '', (g.bpmLo && g.bpmHi ? g.bpmLo + '-' + g.bpmHi : String(g.bpm)) + ' BPM', g.meter === '44' ? '4/4' : g.meter === '34' ? '3/4' : '12/8'].filter(Boolean).join(' · ') },
      (g.tags || []).length ? { text: (g.tags || []).join(', '), col: 'g5' } : null,
      g.notes ? { text: g.notes, col: 'g5' } : null,
      { h: 30, row: [{ draw: (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => LO.num('lo.gn.seed', x, y, w, h, Object.assign(C.bind('design.genre.seed', {}), { label: 'SEED', min: 1, max: 9999, step: 1, def: 1 })) },
        B('design.genre.reseed', {}, 'NEW SEED', 'dice')] },
      { h: 30, row: [B('design.genre.hear', {}, 'HEAR IT', 'play', { primary: true })] },
      { head: 'THEMES' });
    for (let t = 0; t < 3; ++t) { const n = S.varsOf(g, t).length; rows.push({ text: D.THEMES[t] + ': ' + (n ? S.varsOf(g, t).map((_, k) => S.seqName(g, t, k + 1)).join(', ') : 'NO VARIATIONS') }); }
    rows.push({ head: 'FORM' + (f ? ' · ' + f.total + ' BARS' : '') });
    if (f) for (const s of f.secs) { const said = s.vars.map((k, t) => k ? D.THEMES[t][0] + ' ' + S.seqName(g, t, k) : '').filter(Boolean).join(', '); rows.push({ text: s.role + ' ' + s.bars + (said ? ' · ' + said : ''), col: said ? 't3d' : 'ink' }); }
    LO.form('lo.gn', b, rows);
  } });
})();
