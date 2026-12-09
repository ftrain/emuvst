// STELLATE 88 system software: the words (docs/STELLATE88.md 21.x "Words"). Words live on the notes: a note's w is the
// syllable it sings ("hal-" goes on into the next note's syllable, "-" carries the vowel on, "_" is a breath, nothing:
// the vowel carried on), its ph its own sounds (ARPAbet, typed in /slashes/), its cl how many ms before the beat its
// consonants start. Notes that start together sing one syllable. A track can sing another's words by time (wordsFrom).
// The song's own pronunciations are song.pron. Here: what the engine says each note sings (asked, kept), the LYRIC
// pop-up, the commands that write words, and what NOTES, VOICE and LO-RES draw them with. Defines S88V.W.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, E = window.S88Edits, S = window.S88Schema, Doc = window.S88Doc;
const W = V.W = /** @type {any} */ ({});
const clamp = Host.clamp, rnd = (r, n) => Math.floor(r() * n);

W.LANGS = ['EN', 'LA', 'JA'];
W.LANG_NAMES = ['ENGLISH', 'CHURCH LATIN', 'JAPANESE'];

// ======================================================================= what the engine says (asked once a version)
let ver = 0;
Doc.listeners.push(() => { ver++; });
const memo = new Map(), last = new Map();
const ask = (key, keep, call, ok, local) => {
  let e = memo.get(key);
  if (!e) {
    e = { v: null, done: false };
    memo.set(key, e); if (memo.size > 400) memo.delete(memo.keys().next().value);
    let p = null;
    try { p = M.call ? call() : null; } catch (x) { p = null; }
    if (p && typeof p.then === 'function') p.then(r => { e.v = r; e.done = true; if (keep && ok(r)) last.set(keep, r); }, () => { e.done = true; });
    else e.done = true;
  }
  if (e.done && ok(e.v)) return e.v;
  const k = keep ? last.get(keep) : null;
  return k && ok(k) ? k : local();
};
W.ver = () => ver;
W.lang = tr => W.LANGS.includes(tr && tr.lang) ? tr.lang : 'EN';
W.sings = tr => !!tr && tr.mode !== 3 && !!tr.patch && (tr.patch.ops || []).some(o => o && o.type === 'VOICE');
W.text = n => n && n.ph ? '/' + n.ph + '/' : (n && n.w) || '';
// the kind a note's text is: 0 sings, 1 carries the vowel on, 2 a breath
W.kindOf = n => n.ph ? 0 : n.w === '_' ? 2 : !n.w || n.w === '-' ? 1 : 0;
const localNote = n => ({ w: W.text(n) || '-', kind: W.kindOf(n), ph: '', src: '', unknown: false, word: '', wph: '', onset: 0, stress: 0, lead: n.cl == null ? -1 : n.cl, ev: [] });
// what each note of pattern p of track t sings: [{w, kind, ph, src (D the dictionary, R the rules, L Latin, J kana, S the
// song's own, N the note's own), unknown, word, wph, onset (ms), stress, lead, ev: [[phone, stress, flags, start, dur]], from}]
W.notes = (t, p) => {
  const tr = M.song.tracks[t], q = tr && tr.patterns[p]; if (!q) return [];
  const n = q.notes.length, ok = r => Array.isArray(r) && r.length === n;
  return ask('w:' + t + ':' + p + ':' + ver, 'w:' + t + ':' + p + ':' + n, () => { if (M.flush) M.flush(); return M.call('words', t, p); }, ok, () => q.notes.map(localNote));
};
// typed text as the syllables a note each (the engine's: words split by the dictionary's syllables, Japanese as moras)
const localSplit = text => {
  const out = [];
  for (const m of String(text).match(/\/[^/]*\/?|[^\s/]+/g) || []) {
    if (m[0] === '/') { const ph = m.replace(/\//g, '').trim().toUpperCase(); if (ph) out.push({ w: '/' + ph + '/', ph }); continue; }
    const t = m.replace(/^[,.;:!?"()]+|[,.;:!?"()]+$/g, ''); if (!t) continue;
    if (t === '-' || t === '_') { out.push({ w: t }); continue; }
    const parts = t.split('-').filter(Boolean), cont = t.endsWith('-');
    parts.forEach((x, k) => out.push({ w: x.toLowerCase() + (k < parts.length - 1 || cont ? '-' : ''), word: parts.join('').toLowerCase() }));
  }
  return out;
};
W.split = (text, lang) => ask('s:' + lang + ':' + text, null, () => M.call('lyricSplit', text, lang), Array.isArray, () => localSplit(text));
W.splitNow = (text, lang) => { // the answer itself (WRITE in the pop-up writes what the engine says)
  const e = memo.get('s:' + lang + ':' + text);
  if (e && e.done && Array.isArray(e.v)) return Promise.resolve(e.v);
  let p = null; try { p = M.call ? M.call('lyricSplit', text, lang) : null; } catch (x) { p = null; }
  return p && p.then ? p.then(r => Array.isArray(r) ? r : localSplit(text), () => localSplit(text)) : Promise.resolve(localSplit(text));
};
// a word's sounds: as sung here, where from, and the dictionary's own ({word, ph, src, alts, rules})
W.pron = (word, lang) => ask('p:' + lang + ':' + word + ':' + ver, null, () => M.call('pron', word, lang), r => !!r && typeof r === 'object' && typeof r.ph === 'string', () => ({ word, ph: '', src: '', alts: [], rules: '' }));
W.SRC = { D: 'FROM THE DICTIONARY', R: 'GUESSED FROM ITS LETTERS', L: 'CHURCH LATIN', J: 'JAPANESE', S: "THIS SONG'S OWN", N: 'ITS OWN SOUNDS', '-': 'THE VOWEL CARRIED ON', _: 'A BREATH' };

// ======================================================================= the notes as a line: onsets in time order
// groups of indexes into the pattern's notes (a chord's notes together, the highest first); only: the indexes to use
W.onsets = (pat, only) => {
  const idx = only ? only.filter(i => pat.notes[i]) : pat.notes.map((_, i) => i);
  return S.onsets(idx.map(i => pat.notes[i])).map(g => g.map(k => idx[k]));
};
// the words on a line of notes as text to retype ("hal-le-lu-jah love - me")
W.lineText = (pat, groups) => {
  const toks = groups.map(g => { const n = pat.notes[g.find(i => W.text(pat.notes[i])) != null ? g.find(i => W.text(pat.notes[i])) : g[0]]; return W.text(n) || '-'; });
  while (toks.length && toks[toks.length - 1] === '-') toks.pop();
  let s = '';
  toks.forEach((t, k) => { const prev = k ? toks[k - 1] : ''; s += !k ? t : (prev.length > 1 && prev.endsWith('-') && prev[0] !== '/' ? '' : ' ') + t; });
  return s;
};
// a syllable as note fields (empty ones go)
const fields = y => { const w = y && y.w ? String(y.w).slice(0, 24) : undefined, ph = y && y.ph ? String(y.ph).slice(0, 64) : undefined; return { w: ph ? undefined : w, ph }; };
// a track singing another's words: those words copied onto its own notes first (it then sings its own)
const ownWords = (c, groups) => {
  if (!(c.tr.wordsFrom >= 0)) return [];
  const info = W.notes(c.t, c.p), ops = E.setNotes(c.s, c.t, c.p, c.pat.notes.map((_, i) => i), (n, i) => { const x = info[i]; return x && x.from != null ? fields(x.kind === 1 ? { w: '-' } : x.kind === 2 ? { w: '_' } : { w: x.w }) : {}; });
  void groups;
  return ops.concat([O.set(['tracks', c.t, 'wordsFrom'], -1)]);
};
// the syllables written onto the notes, an onset each, on its top note: its chord-mates share it (a chord-mate whose
// own word was the old top's shares it from now on; one with a word of its own keeps it); notes past the last syllable
// lose theirs
W.write = (c, idxs, syl) => {
  const groups = W.onsets(c.pat, idxs), pre = ownWords(c, groups), d0 = pre.length ? O.applyAll(c.s, pre) : c.s, ns = d0.tracks[c.t].patterns[c.p].notes, set = new Map();
  groups.forEach((g, k) => { const top = W.text(ns[g[0]]); set.set(g[0], fields(syl[k])); g.slice(1).forEach(i => { if (W.text(ns[i]) && W.text(ns[i]) === top) set.set(i, fields(null)); }); });
  return pre.concat(E.setNotes(d0, c.t, c.p, [...set.keys()], (n, i) => set.get(i)));
};
// one note's syllable retyped: words, or its sounds in /slashes/ (that note alone: its chord-mates without a word share it)
W.retype = (c, i, value) => {
  const v = String(value == null ? '' : value).trim(), m = /^\/(.*)\/?$/.exec(v);
  const y = m ? { ph: m[1].replace(/\//g, '').trim().toUpperCase().replace(/\s+/g, ' ') } : { w: v.toLowerCase() };
  const pre = ownWords(c, []), d0 = pre.length ? O.applyAll(c.s, pre) : c.s;
  return pre.concat(E.setNotes(d0, c.t, c.p, [i], () => fields(y)));
};
const ARPA = /^\s*\/?\s*([A-Za-z]{1,2}[012]?\s*)+\/?\s*$/;

// ======================================================================= the commands
const hasNote = (c, a) => !!c.pat.notes[a.i];
const noteArgs = (c, r) => c.pat.notes.length ? { i: rnd(r, c.pat.notes.length) } : null;
C.need('words.note', hasNote, 'the note it names (i)');
C.defs('notes', [
  { id: 'words.open', args: {}, label: 'LYRIC', short: 'LYRIC', icon: 'pVoice', requires: ['!drum', 'notes'], tip: 'Type the words for the notes picked, or for the whole pattern',
    gen: () => ({}), run: c => { W.openLyric(c); } },
  { id: 'words.set', args: { idxs: 'list', syl: 'list' }, label: 'WRITE THE WORDS', icon: 'pencil', when: (c, a) => !c.drum && Array.isArray(a.idxs) && a.idxs.length > 0 && a.idxs.every(i => !!c.pat.notes[i]) && Array.isArray(a.syl),
    tip: 'Put the syllables typed onto the notes, one a note', gen: (c, r) => c.pat.notes.length ? { idxs: c.pat.notes.map((_, i) => i).filter(() => r() < 0.7).concat([0]), syl: ['la', 'lu-', 'ly', '-', '_', 'oh'].slice(rnd(r, 3)).map(w => ({ w })) } : null,
    run: (c, a) => W.write(c, a.idxs, a.syl) },
  { id: 'note.word', args: { i: 'int' }, label: 'RETYPE THE SYLLABLE', icon: 'rename', requires: ['!drum', 'words.note'], tip: 'Retype what this note sings, or its sounds in slashes',
    prompt: { title: 'THE SYLLABLE', text: 'What this note sings. A hyphen after it goes on into the next note. Sounds go in slashes like /HH AY1/', value: (c, a) => W.text(c.pat.notes[a.i]), max: 64, upper: false },
    gen: (c, r) => { const x = noteArgs(c, r); return x && Object.assign(x, { value: ['la', 'hal-', '-', '_', '/HH AY1/', 'oh'][rnd(r, 6)] }); }, run: (c, a) => W.retype(c, a.i, a.value) },
  { id: 'words.edit', args: { i: 'int' }, label: 'TYPE THE WORDS', icon: 'rename', requires: ['!drum', 'words.note'], tip: 'Type the word above this note. Space or a hyphen goes on to the next',
    gen: noteArgs, run: (c, a) => { W.startEdit(W.target(c, a.i)); } },
  { id: 'menu.words', args: { open: 'fn?' }, label: 'WORDS', icon: 'pVoice', requires: ['!drum'], tip: 'The words: LYRIC, SAY IT, the language, the words of another track', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'menu.pron', args: {}, label: 'SAY IT AS', icon: 'caret', requires: ['!drum'], tip: "How this word is said: the song's own way, or the dictionary's", gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'voice.say', args: {}, label: 'SAY IT', short: 'SAY IT', icon: 'speaker', tip: 'Speak the words of this pattern once', gen: () => ({}), run: c => { if (M.say) M.say(c.t); } },
  { id: 'note.lead', args: { i: 'int', value: 'int' }, label: 'CONSONANTS EARLY', noIcon: "a drag on the word's left edge", requires: ['!drum', 'words.note'], tip: 'How early its consonants start before the beat',
    gen: (c, r) => { const x = noteArgs(c, r); return x && Object.assign(x, { value: r() < 0.2 ? -1 : rnd(r, 250) }); },
    run: (c, a) => E.setNote(c.s, c.t, c.p, a.i, { cl: a.value == null || a.value < 0 ? undefined : clamp(Math.round(a.value), 0, 400) }) },
  { id: 'words.pick', args: { i: 'int' }, label: 'SHOW ITS WORD', noIcon: 'a click on a word', when: (c, a) => a.i === -1 || hasNote(c, a), tip: "Show how this note's word is sung, or put it away",
    gen: (c, r) => r() < 0.2 ? { i: -1 } : noteArgs(c, r), run: (c, a) => { U.words.pick = a.i; } },
  { id: 'words.pron', args: { word: 'str' }, label: 'SAY IT THIS WAY', icon: 'rename', when: (c, a) => typeof a.word === 'string' && /^[a-z'\u0080-￿]+$/.test(a.word) && (a.value === undefined || ARPA.test(a.value)),
    tip: 'How this word sounds everywhere in this song, in sounds like R IY1 D',
    prompt: { title: 'SAY IT THIS WAY', text: 'Its sounds, as the dictionary writes them. A vowel has 1 when it is stressed', value: (c, a) => ((c.s.pron || {})[a.word]) || W.pron(a.word, W.lang(c.tr)).ph, max: 64 },
    gen: (c, r) => ({ word: ['read', 'live', 'tomato', 'river'][rnd(r, 4)], value: ['R IY1 D', 'L AY1 V', 'T AH0 M AA1 T OW2', 'R IH1 V ER0'][rnd(r, 4)] }),
    run: (c, a) => { const v = String(a.value).replace(/\//g, ' ').trim().toUpperCase().replace(/\s+/g, ' '); return c.s.pron ? [O.set(['pron', a.word], v)] : [O.set(['pron'], { [a.word]: v })]; } },
  { id: 'words.unpron', args: { word: 'str' }, label: 'AS THE DICTIONARY HAS IT', icon: 'init', when: (c, a) => !!(c.s.pron && c.s.pron[a.word] != null), tip: 'This word goes back to how the dictionary says it',
    gen: c => { const k = Object.keys(c.s.pron || {}); return k.length ? { word: k[0] } : null; }, needs: () => ['words.pron', { word: 'read', value: 'R IY1 D' }],
    run: (c, a) => Object.keys(c.s.pron).length === 1 ? [O.set(['pron'], undefined)] : [O.set(['pron', a.word], undefined)] },
  { id: 'track.lang', args: {}, label: 'LANGUAGE', short: 'LANGUAGE', noIcon: 'a choice', requires: ['!drum'], tip: 'The language its words are in: English, church Latin or Japanese',
    value: { path: c => ['tracks', c.t, 'lang'], show: v => Math.max(0, W.LANGS.indexOf(v || 'EN')), unshow: i => W.LANGS[i] || 'EN', choices: () => W.LANG_NAMES }, gen: (c, r) => ({ value: W.LANGS[rnd(r, 3)] }) },
  { id: 'track.wordsFrom', args: {}, label: 'SAME WORDS AS', short: 'WORDS', noIcon: 'a choice', requires: ['!drum'], tip: "Sing another track's words, each note the syllable sounding as it starts",
    value: { path: c => ['tracks', c.t, 'wordsFrom'], show: v => v == null || v < 0 ? 0 : v + 1, unshow: i => i - 1, choices: c => ['ITS OWN'].concat(M.song.tracks.map((x, k) => k === (c || C.ctx()).t ? '(' + x.name + ')' : x.name)) },
    gen: (c, r) => ({ value: rnd(r, M.song.tracks.length + 1) - 1 }) },
]);
// a choice of itself is no choice: back to its own
const wf = C.get('track.wordsFrom'); wf.value.map = (v, c) => v === c.t ? -1 : v;

// ======================================================================= the LYRIC pop-up
// On the notes picked (or the whole pattern), in time order: as you type, how the syllables fall, one a note. WRITE
// (or cmd-Return: the words are a text area, Return a new line) writes them (one undo step). Opened on notes with words, it shows them to retype.
W.openLyric = c0 => {
  const c = c0 || C.ctx(), selIdx = V.notesSel ? V.notesSel(c) : [], idxs = selIdx.length ? selIdx : c.pat.notes.map((_, i) => i);
  if (!idxs.length) { Host.say('No notes to put words on'); return; }
  const groups = W.onsets(c.pat, idxs), lang = W.lang(c.tr), t = c.t, p = c.p, key = c.t + ':' + c.p;
  const lo = G.mode === 'lores';
  const d = { w: lo ? 320 : 620, icon: 'pVoice', input: { value: W.lineText(c.pat, groups), max: 2000, upper: false, lines: lo ? 1 : 4, tip: 'Type the words' }, // (LO-RES: a line, its keyboard's box one key high)
    text: (selIdx.length ? groups.length + ' NOTES PICKED' : 'THE WHOLE PATTERN, ' + groups.length + ' NOTES') + '. A hyphen holds the vowel on, an underline breathes. Hyphens inside a word split it',
    extraH: lo ? 0 : 86, buttons: [{ label: 'CANCEL', act: () => {} }, { label: 'WRITE', col: 'select', act: () => go() }] };
  Object.defineProperty(d, 'title', { get: () => { const typed = K.edit && K.edit.id === 'dlg.input' ? K.edit.value : d.value, syl = W.split(typed || '', lang); return 'LYRIC · ' + Math.min(syl.length, groups.length) + ' OF ' + groups.length + ' NOTES' + (syl.length > groups.length ? ' · ' + (syl.length - groups.length) + ' LEFT OVER' : ''); } });
  const go = () => {
    const text = d.value || '', c2 = C.ctx();
    if (c2.t + ':' + c2.p !== key) return;
    W.splitNow(text, lang).then(syl => { C.exec('words.set', { idxs, syl }); Host.say(Math.min(syl.length, groups.length) + ' syllables on the notes'); });
  };
  d.enter = () => { K.commitEdit(); K.dialog = null; go(); K.onEdit(); };
  d.extraDraw = (x, y, w, h, typed) => {
    const syl = W.split(typed || '', lang), q = M.song.tracks[t] && M.song.tracks[t].patterns[p]; if (!q) return;
    G.well(x, y, w, h, 'well');
    let cx = x + 4, row = 0;
    groups.forEach((g, k) => {
      const n = q.notes[g[0]]; if (!n) return;
      const y0 = syl[k], txt = y0 ? y0.w : '', lab = (txt || '·') + (y0 && y0.unknown ? '?' : ''), bw = Math.max(34, Math.ceil(Math.max(G.tw(lab, 'small'), G.tw(M.noteName(n.n), 'small'))) + 8);
      if (cx + bw > x + w - 4) { cx = x + 4; row++; }
      if (row > 2) return;
      const yy = y + 4 + row * 27, unk = y0 && y0.unknown, mel = txt === '-', br = txt === '_';
      G.fill(cx, yy, bw, 24, !y0 ? 'well2' : unk ? 'amber' : mel || br ? 'g9' : 'paper');
      K.label('lyr.s' + k, cx + 3, yy + 7, bw - 6, G.fit(lab, bw - 6, 'small'), 'ink', 'small');
      K.label('lyr.n' + k, cx + 3, yy + 18, bw - 6, M.noteName(n.n), 'g4', 'small');
      cx += bw + 3;
    });
    // syllables past the last note: left over, dimmed
    for (let k = groups.length; k < syl.length; ++k) {
      const lab = syl[k].w, bw = Math.max(48, Math.ceil(G.tw(lab, 'small')) + 8);
      if (cx + bw > x + w - 4) { cx = x + 4; row++; }
      if (row > 2) break;
      const yy = y + 4 + row * 27;
      G.frame(cx, yy, bw, 24, 'g6');
      K.label('lyr.s' + k, cx + 3, yy + 7, bw - 6, G.fit(lab, bw - 6, 'small'), 'g9', 'small');
      K.label('lyr.n' + k, cx + 3, yy + 18, bw - 6, 'NO NOTE', 'g6', 'small');
      cx += bw + 3;
    }
    const unk = syl.filter(y0 => y0.unknown).map(y0 => y0.word).filter((v, i, a) => v && a.indexOf(v) === i);
    if (unk.length) K.label('lyr.unk', x + 4, y + h - 6, w - 8, G.fit('GUESSED FROM THE LETTERS ' + unk.join(' ').toUpperCase(), w - 8, 'small'), 'amberDk', 'small');
  };
  K.ask(d);
};

// ======================================================================= the words above the notes (NOTES's roll, LO-RES's)
// Each onset's word sits on its top note's top edge (a chord shares it); a note with a word of its own shows it above
// itself, moved along when another word is in the way. A melisma is a line from the syllable before to the note's end,
// as in sheet music. Words come from the notes (or, singing another track's words, from what the engine says).
const own = (c, i) => { const n = c.pat.notes[i]; if (!n) return ''; if (c.tr.wordsFrom >= 0) { const x = W.notes(c.t, c.p)[i]; return x && x.from != null ? (x.kind === 1 ? '' : x.kind === 2 ? '_' : x.w) : ''; } return W.text(n); };
// the onset's shared word: the highest note's that has one
const sharedOf = (c, g) => { for (const i of g) if (own(c, i)) return i; return g[0]; };
// the note a click on note i edits: its own word, or (it has none) its chord's
W.target = (c, i) => { const g = W.onsets(c.pat).find(x => x.includes(i)) || [i]; return own(c, i) ? i : sharedOf(c, g); };
// what to draw: [{i (the note it sits on), e (the note it edits), txt, top}] an onset at a time
W.labels = c => {
  const q = c.pat, out = [];
  W.onsets(q).forEach(g => {
    const sh = sharedOf(c, g), st = own(c, sh);
    out.push({ i: g[0], e: sh, txt: st, top: true, g });
    if (c.tr.wordsFrom >= 0) { // (borrowed: a lower place's word when it is not the top's)
      g.slice(1).forEach(i => { const t = own(c, i); if (t && t !== st) out.push({ i, e: i, txt: t, top: false, g }); });
    } else g.slice(1).forEach(i => { if (i !== sh && W.text(q.notes[i])) out.push({ i, e: i, txt: W.text(q.notes[i]), top: false, g }); });
  });
  return out;
};
W.shows = tr => !!tr && tr.mode !== 3 && (W.sings(tr) || tr.patterns.some(q => q.notes.some(n => n.w || n.ph)));
const LH = 11;
// the roll's words. g: {gx, sw, y0, rh, rows, rowOf(n), len, x0, x1 (the grid's edges)}; ms2px for the consonants' edge
W.rollWords = (c, g) => {
  const q = c.pat, ed = W.editing() && U.words.edit.t === c.t && U.words.edit.p === c.p ? U.words.edit : null, bpm = M.song.bpm || 120;
  const per = [2, 1, 0.5, 4 / 3, 2 / 3][c.tr.div == null ? 1 : c.tr.div] || 1, ms2px = ms => ms / 1000 * bpm / 15 / per * g.sw;
  const xOf = n => g.gx + (n.s + (n.o || 0) / 100) * g.sw, endOf = n => g.gx + Math.min(n.s + n.l, q.len) * g.sw;
  const info = c.tr.wordsFrom >= 0 ? W.notes(c.t, c.p) : null;
  const labels = W.labels(c), drawn = [];
  let prev = null; // the last top-line word drawn: where a melisma's line starts
  labels.forEach((L, k) => {
    const n = q.notes[L.i], r = g.rowOf(n.n); if (r < 0 || r >= g.rows) { if (L.top) prev = null; return; }
    const x = xOf(n) + 1, xe = endOf(n), y = g.y0 + r * g.rh, nxt = labels.slice(k + 1).find(o => o.top), room = Math.max(12, (nxt ? xOf(q.notes[nxt.i]) : xe + 40) - x - 3);
    let lx = Math.max(x, g.x0 + 1), ly = y - LH + 2;
    if (ly < g.y0) ly = y + 1; // (the top row: inside the note)
    if (lx > g.x1 - 8 || xe < g.x0) { if (L.top) prev = null; return; } // (out of view)
    for (const d of drawn) if (lx - 5 < d.x + d.w && lx + 20 > d.x && ly < d.y + LH && ly + LH > d.y) lx = d.x + d.w + 6; // (stacked: moved along, past the box before and with room for its consonants' grip)
    if (lx > g.x1 - 16) { if (L.top) prev = null; return; } // (moved along past the grid's edge: out of view)
    const editing = ed && ed.i === L.e;
    if (editing) { const fw = Math.min(Math.max(70, room), g.x1 - lx); K.textField(W.EDIT, lx, ly - 1, fw, LH + 3, Object.assign({}, K.edit.o, { font: 'small' })); drawn.push({ x: lx, y: ly, w: fw }); if (L.top) prev = { x: lx + fw, y: ly }; return; }
    const mel = L.top && (!L.txt || L.txt === '-');
    if (mel) { // the vowel carried on: a line from the syllable before, to the note's end
      const from = prev ? prev.x : x, ly2 = prev ? prev.y : ly;
      const xr = Math.min(xe, g.x1); // (the note may run on past the grid's edge: the line stops there)
      if (xr > from) G.fill(from, ly2 + LH - 3, xr - from, 1, 'white');
      // its target: inside the grid, short of the next word's consonant edge, and kept clear of the words drawn (no two
      // targets overlap)
      const rx = Math.max(x, g.x0), re = Math.min(xe, g.x1, nxt ? xOf(q.notes[nxt.i]) - 6 : xe); let rw = re - rx;
      for (const d of drawn) if (rx < d.x + d.w && rx + rw > d.x && ly < d.y + LH && ly + LH > d.y) rw = Math.min(rw, d.x - rx);
      if (rw >= 4) { K.region(rx, ly, rw, LH, { id: 'wd.w' + L.i, cursor: 'beam', cmd: 'words.edit', tip: 'Carries the vowel on. Click to type a word here', down: () => C.exec('words.edit', { i: L.e }) }); drawn.push({ x: rx, y: ly, w: rw }); }
      return;
    }
    const s = G.fit(L.txt, Math.min(L.top ? room : Math.max(12, Math.min(room, 60)), g.x1 - lx - 5), 'small'), tw = Math.ceil(G.tw(s, 'small')) + 4, picked = U.words.pick === L.e;
    const x0 = info && info[L.e] && info[L.e].unknown || (!info && false);
    void x0;
    G.fill(lx - 1, ly, tw, LH, picked ? 'amber' : L.top ? 'paper' : 'g12'); G.frame(lx - 1, ly, tw, LH, 'black');
    G.text(lx + 1, ly + LH / 2, s, 'ink', 'small');
    drawn.push({ x: lx - 1, y: ly, w: tw });
    if (L.top) prev = { x: lx - 1 + tw, y: ly };
    K.region(lx - 1, ly, tw, LH, { id: 'wd.w' + L.i, cursor: 'beam', cmd: 'words.edit', tip: 'Click to type the word. Space or a hyphen goes on to the next note', down: () => C.exec('words.edit', { i: L.e }) });
    // its consonants' edge: drag it to start them earlier or later (a double click: as they come)
    if (W.sings(c.tr) && lx - 5 >= g.x0) { // (not at the grid's left edge: the keys are there)
      const n2 = q.notes[L.e], hv = K.isHover('wd.lead' + L.e) || K.isDrag('wd.lead' + L.e);
      if (hv || (n2 && n2.cl != null)) G.fill(lx - 4, ly + 1, 2, LH - 2, n2 && n2.cl != null ? 'white' : 'g9');
      K.region(lx - 5, ly, 4, LH, { id: 'wd.lead' + L.e, cursor: 'ew', cmd: 'note.lead', tip: 'Drag to start its consonants earlier or later. Double click for as they come',
        down: () => { const x2 = (W.notes(c.t, c.p)[L.e] || {}); K.drag.lead0 = n2 && n2.cl != null ? n2.cl : Math.min(x2.stress === 1 ? 200 : 150, x2.onset || 0); },
        move: mx => { const d = K.drag; C.exec('note.lead', { i: L.e, value: clamp(Math.round(d.lead0 + (d.x0 - mx) / Math.max(1e-6, ms2px(1))), 0, 400) }, { merge: 'drag:' + d.t0 }); },
        dbl: () => C.exec('note.lead', { i: L.e, value: -1 }) });
    }
  });
  // a lower note being typed into that has no word yet: its field
  if (ed && !labels.some(L => L.e === ed.i) && q.notes[ed.i]) { const n = q.notes[ed.i], r = g.rowOf(n.n); if (r >= 0 && r < g.rows) K.textField(W.EDIT, xOf(n) + 1, g.y0 + r * g.rh - LH + 1, 70, LH + 3, Object.assign({}, K.edit.o, { font: 'small' })); }
};

// ======================================================================= typing the words in place (spec 21.x)
// A click on a word (or a double click on its note) puts a field there, as in notation software. Space keeps it and
// goes to the next note; a hyphen keeps it as going on ("hal-") and goes on; Tab and shift-Tab go to the next or the
// one before with no change; Enter or Escape finishes; the arrows at the field's ends go along. In a chord the next
// note is the one in the same place (a line of its own), else the top. A typing session is one undo step; words live
// on the notes, so LYRIC shows the same text at once and a part singing these words follows.
W.EDIT = 'wd.edit';
let session = 0;
W.editing = () => !!(K.edit && K.edit.id === W.EDIT && U.words.edit);
const allChosen = ed => !!ed.value && Math.min(ed.anchor, ed.caret) === 0 && Math.max(ed.anchor, ed.caret) === ed.value.length;
const chooseAll = ed => window.S88Text.selectAll(ed);
// the field on note i's word (i: the note to write to)
W.startEdit = (i, sess) => {
  const c = C.ctx(), n = c.pat.notes[i]; if (!n || c.drum) return false;
  U.words.edit = { t: c.t, p: c.p, i, s: sess || ++session }; U.words.pick = i;
  K.startEdit(W.EDIT, { get: () => own(C.ctx(), i), set: v => W.put(i, v), upper: false, max: 64, font: 'small', allowEmpty: true, elide: true,
    tip: 'Type the syllable. Space or a hyphen goes on', title: 'WORDS · ' + M.noteName(n.n) + ' STEP ' + (n.s + 1), onKey: wordKey });
  if (K.edit.value) chooseAll(K.edit);
  return true;
};
// what is typed, onto the note (one undo step for the session)
W.put = (i, v) => { const e = U.words.edit, c = C.ctx(); if (!c.pat.notes[i]) return; const t = String(v).trim(); if (t === own(c, i)) return; C.exec('note.word', { i, value: t }, { merge: e ? 'words:' + e.s : null }); };
// the next note (d = 1) or the one before: in time, the same place in its chord, else the top; none: the session ends
const go = d => {
  const e = U.words.edit; if (!e) return;
  const c = C.ctx(), gs = W.onsets(c.pat), k = gs.findIndex(g => g.includes(e.i)), rank = k >= 0 ? gs[k].indexOf(e.i) : 0, ng = gs[k + d];
  if (!ng) { K.edit = null; U.words.edit = null; return; }
  const i = rank > 0 && ng[rank] != null ? ng[rank] : rank > 0 ? ng[0] : sharedOf(c, ng);
  W.startEdit(i, e.s);
  const n = c.pat.notes[i], vis = V.rollVis || 16;
  if (n.s < U.roll.xs || n.s >= U.roll.xs + vis) U.roll.xs = Math.max(0, n.s - 1); // (it stays in view)
};
// the keys the field takes before the toolkit's own (kit.js: the field's onKey). A space typed just after a hyphen moved
// on is the same boundary ("hal- le", "love - - me" and "love --me" all type the same)
function wordKey(e, ed) {
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  const k = e.key, all = allChosen(ed), v = ed.value.trim(), i = U.words.edit ? U.words.edit.i : -1, fresh = all || v === '', dashed = !!(U.words.edit && U.words.edit.dashed);
  const keep = t => { K.edit = null; if (i >= 0) W.put(i, t); };
  const plain = ed.anchor == null || ed.anchor === ed.caret;
  if (U.words.edit) U.words.edit.dashed = false;
  switch (k) {
    case ' ': if (dashed && fresh) { U.words.edit.dashed = false; return true; } keep(v); go(1); return true;
    case '-': keep(fresh || v === '-' || v === '_' ? '-' : v.replace(/-+$/, '') + '-'); go(1); if (U.words.edit) U.words.edit.dashed = true; return true; // (nothing typed yet: the vowel carried on)
    case 'Tab': K.edit = null; go(e.shiftKey ? -1 : 1); return true;
    case 'Enter': keep(v); U.words.edit = null; K.onEdit(); return true;
    case 'Escape': K.edit = null; U.words.edit = null; K.onEdit(); return true;
    case 'ArrowLeft': if (ed.caret === 0 && plain && !all) { keep(v); go(-1); return true; } return false;
    case 'ArrowRight': if (ed.caret === ed.value.length && plain && !all) { keep(v); go(1); return true; } return false;
    default: return false;
  }
}
// a typing session is one undo step: the store's seal (at each key's release) waits until it ends
{ const seal0 = Doc.seal; Doc.seal = () => { if (W.editing()) return; seal0(); }; }

// ======================================================================= the word picked: a strip in NOTES's tool row
// WORDS (a menu: LYRIC, SAY IT, the language, the words of another track); with a word picked: the word (a click types
// it), its sounds, where they came from, how early its consonants come, SAY IT AS (the song's own way, the dictionary's
// others, back to the dictionary's), and x to put it away. Returns the width it took.
const SRC_SHORT = { D: 'DICTIONARY', R: 'LETTERS', L: 'LATIN', J: 'KANA', S: 'THIS SONG', N: 'ITS OWN', '-': 'CARRIED ON', _: 'A BREATH' };
W.menuItems = c => {
  const lang = W.lang(c.tr), from = c.tr.wordsFrom;
  return [{ cmd: 'words.open', label: 'LYRIC…' }, { cmd: 'voice.say', label: 'SAY IT' }, { sep: true, label: 'LANGUAGE' }]
    .concat(W.LANGS.map((l, k) => ({ cmd: 'track.lang', args: { value: l }, label: W.LANG_NAMES[k], on: lang === l, icon: lang === l ? 'check' : null })))
    .concat([{ sep: true, label: 'SAME WORDS AS' }, { cmd: 'track.wordsFrom', args: { value: -1 }, label: 'ITS OWN', icon: !(from >= 0) ? 'check' : null }])
    .concat(M.song.tracks.map((x, k) => k === c.t || x.mode === 3 ? null : { cmd: 'track.wordsFrom', args: { value: k }, label: x.name, icon: from === k ? 'check' : null }).filter(Boolean));
};
W.pronItems = (c, word, x) => {
  const pr = W.pron(word, W.lang(c.tr));
  return [{ cmd: 'words.pron', args: { word }, label: 'SAY IT AS…' }, { cmd: 'words.unpron', args: { word }, label: 'AS THE DICTIONARY HAS IT' }]
    .concat((pr.alts || []).filter(a => a !== x.wph).map(a => ({ cmd: 'words.pron', args: { word, value: a }, label: a })));
};
W.bar = (x, y, w) => {
  const c = C.ctx(), f = K.flow(x, y, 4);
  K.menuButton('wd.menu', f.take(78), y, 78, 18, { cmd: 'menu.words', label: 'WORDS', icon: 'pVoice', font: 'small', menuW: 220, items: () => W.menuItems(C.ctx()) });
  const i = U.words.pick, n = c.pat.notes[i];
  if (!n || !W.shows(c.tr)) return 82;
  const x0 = W.notes(c.t, c.p)[i] || localNote(n), word = x0.word || '';
  K.button('wd.word', f.take(96), y, 96, 18, { cmd: 'words.edit', args: { i }, label: G.fit((x0.kind === 1 ? '-' : x0.kind === 2 ? '_' : x0.w).toUpperCase(), 84, 'small'), font: 'small', icon: null, tip: 'Click to type this word' });
  const pw = Math.max(60, Math.min(150, w - 470));
  K.elide('wd.ph', f.take(pw), y + 9, pw, x0.ph || '', 'ink', 'small');
  K.elide('wd.src', f.take(70), y + 9, 70, SRC_SHORT[x0.src] || '', x0.unknown ? 'recDk' : 'g4', 'small');
  K.field('wd.cl', f.take(104), y, 104, 18, { cmd: 'note.lead', args: { i }, label: 'EARLY', lw: 42, min: 0, max: 400, step: 5, fmt: K.ms, tip: C.tipOf('note.lead', { i }),
    get: () => { const m = C.ctx().pat.notes[i]; return m && m.cl != null ? m.cl : Math.round(Math.min(x0.stress === 1 ? 200 : 150, x0.onset || 0)); }, set: v => C.exec('note.lead', { i, value: v }) });
  if (word) K.menuButton('wd.say', f.take(84), y, 84, 18, { cmd: 'menu.pron', label: 'SAY IT AS', font: 'small', icon: null, menuW: 240, items: () => W.pronItems(C.ctx(), word, x0) });
  K.button('wd.x', f.take(20), y, 20, 18, { cmd: 'words.pick', args: { i: -1 }, label: '', icon: 'del' });
  return w;
};

// ======================================================================= the syllable a note shows (LO-RES's roll)
W.label = (c, i) => { const L = W.labels(c).find(x => x.i === i || (!x.top && x.e === i)); return L ? L.txt : ''; };
// the words a track sings, for a line of text (SOUND's button): its pattern's syllables joined
W.summary = tr => { const q = tr.patterns[tr.cur] || tr.patterns[0]; if (!q || !q.notes.length) return ''; return W.lineText(q, W.onsets(q)); };
})();
