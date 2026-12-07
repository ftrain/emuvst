// STELLATE 88 system software: the words (docs/STELLATE88.md 21.x "Words"). Words live on the notes: a note's w is the
// syllable it sings ("hal-" goes on into the next note's syllable, "-" carries the vowel on, "_" is a breath, nothing:
// the vowel carried on), its ph its own sounds (ARPAbet, typed in /slashes/), its cl how many ms before the beat its
// consonants start. Notes that start together sing one syllable. A track can sing another's words by time (wordsFrom).
// The song's own pronunciations are song.pron. Here: what the engine says each note sings (asked, kept), the LYRIC
// pop-up, the commands that write words, and what NOTES, VOICE and LO-RES draw them with. Defines S88V.W.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, E = window.S88Edits, S = window.S88Schema, Doc = window.S88Doc;
const W = V.W = {};
const clamp = K.clamp, rnd = (r, n) => Math.floor(r() * n);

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
// the syllables written onto the notes, an onset each (a chord's notes alike); notes past the last syllable lose theirs
W.write = (c, idxs, syl) => {
  const groups = W.onsets(c.pat, idxs), pre = ownWords(c, groups), d0 = pre.length ? O.applyAll(c.s, pre) : c.s;
  const at = new Map(); groups.forEach((g, k) => g.forEach(i => at.set(i, k)));
  return pre.concat(E.setNotes(d0, c.t, c.p, [...at.keys()], (n, i) => fields(syl[at.get(i)])));
};
// one note's syllable retyped: words, or its sounds in /slashes/ (the notes starting with it too)
W.retype = (c, i, value) => {
  const v = String(value == null ? '' : value).trim(), m = /^\/(.*)\/?$/.exec(v);
  const y = m ? { ph: m[1].replace(/\//g, '').trim().toUpperCase().replace(/\s+/g, ' ') } : { w: v.toLowerCase() };
  const g = W.onsets(c.pat).find(x => x.includes(i)) || [i], pre = ownWords(c, []), d0 = pre.length ? O.applyAll(c.s, pre) : c.s;
  return pre.concat(E.setNotes(d0, c.t, c.p, g, () => fields(y)));
};
const ARPA = /^\s*\/?\s*([A-Za-z]{1,2}[012]?\s*)+\/?\s*$/;

// ======================================================================= the commands
const hasNote = (c, a) => !!c.pat.notes[a.i];
const noteArgs = (c, r) => c.pat.notes.length ? { i: rnd(r, c.pat.notes.length) } : null;
C.defs('notes', [
  { id: 'words.open', label: 'LYRIC', short: 'LYRIC', icon: 'pVoice', when: c => !c.drum && c.pat.notes.length > 0, tip: 'Type the words for the notes picked, or for the whole pattern',
    gen: () => ({}), run: c => { W.openLyric(c); } },
  { id: 'words.set', label: 'WRITE THE WORDS', icon: 'pencil', when: (c, a) => !c.drum && Array.isArray(a.idxs) && a.idxs.length > 0 && a.idxs.every(i => !!c.pat.notes[i]) && Array.isArray(a.syl),
    tip: 'Put the syllables typed onto the notes, one a note', gen: (c, r) => c.pat.notes.length ? { idxs: c.pat.notes.map((_, i) => i).filter(() => r() < 0.7).concat([0]), syl: ['la', 'lu-', 'ly', '-', '_', 'oh'].slice(rnd(r, 3)).map(w => ({ w })) } : null,
    run: (c, a) => W.write(c, a.idxs, a.syl) },
  { id: 'note.word', label: 'RETYPE THE SYLLABLE', icon: 'rename', when: (c, a) => !c.drum && hasNote(c, a), tip: 'Retype what this note sings, or its sounds in slashes',
    prompt: { title: 'THE SYLLABLE', text: 'What this note sings. A hyphen after it goes on into the next note. Sounds go in slashes like /HH AY1/', value: (c, a) => W.text(c.pat.notes[a.i]), max: 64, upper: false },
    gen: (c, r) => { const x = noteArgs(c, r); return x && Object.assign(x, { value: ['la', 'hal-', '-', '_', '/HH AY1/', 'oh'][rnd(r, 6)] }); }, run: (c, a) => W.retype(c, a.i, a.value) },
  { id: 'note.lead', label: 'CONSONANTS EARLY', noIcon: 'a drag on the lane', when: (c, a) => !c.drum && hasNote(c, a), tip: 'How early its consonants start before the beat',
    gen: (c, r) => { const x = noteArgs(c, r); return x && Object.assign(x, { value: r() < 0.2 ? -1 : rnd(r, 250) }); },
    run: (c, a) => E.setNote(c.s, c.t, c.p, a.i, { cl: a.value == null || a.value < 0 ? undefined : clamp(Math.round(a.value), 0, 400) }) },
  { id: 'words.pick', label: 'SHOW ITS WORD', noIcon: 'a click on a syllable', when: (c, a) => hasNote(c, a), tip: "Show how this note's word is sung, and where that comes from",
    gen: noteArgs, run: (c, a) => { U.words.pick = a.i; } },
  { id: 'words.pron', label: 'SAY IT THIS WAY', icon: 'rename', when: (c, a) => typeof a.word === 'string' && /^[a-z'\u0080-￿]+$/.test(a.word) && (a.value === undefined || ARPA.test(a.value)),
    tip: 'How this word sounds everywhere in this song, in sounds like R IY1 D',
    prompt: { title: 'SAY IT THIS WAY', text: 'Its sounds, as the dictionary writes them. A vowel has 1 when it is stressed', value: (c, a) => ((c.s.pron || {})[a.word]) || W.pron(a.word, W.lang(c.tr)).ph, max: 64 },
    gen: (c, r) => ({ word: ['read', 'live', 'tomato', 'river'][rnd(r, 4)], value: ['R IY1 D', 'L AY1 V', 'T AH0 M AA1 T OW2', 'R IH1 V ER0'][rnd(r, 4)] }),
    run: (c, a) => { const v = String(a.value).replace(/\//g, ' ').trim().toUpperCase().replace(/\s+/g, ' '); return c.s.pron ? [O.set(['pron', a.word], v)] : [O.set(['pron'], { [a.word]: v })]; } },
  { id: 'words.unpron', label: 'AS THE DICTIONARY HAS IT', icon: 'init', when: (c, a) => !!(c.s.pron && c.s.pron[a.word] != null), tip: 'This word goes back to how the dictionary says it',
    gen: c => { const k = Object.keys(c.s.pron || {}); return k.length ? { word: k[0] } : null; }, needs: () => ['words.pron', { word: 'read', value: 'R IY1 D' }],
    run: (c, a) => Object.keys(c.s.pron).length === 1 ? [O.set(['pron'], undefined)] : [O.set(['pron', a.word], undefined)] },
  { id: 'track.lang', label: 'LANGUAGE', short: 'LANGUAGE', noIcon: 'a choice', when: c => !c.drum, tip: 'The language its words are in: English, church Latin or Japanese',
    value: { path: c => ['tracks', c.t, 'lang'], show: v => Math.max(0, W.LANGS.indexOf(v || 'EN')), unshow: i => W.LANGS[i] || 'EN', choices: () => W.LANG_NAMES }, gen: (c, r) => ({ value: W.LANGS[rnd(r, 3)] }) },
  { id: 'track.wordsFrom', label: 'SAME WORDS AS', short: 'WORDS', noIcon: 'a choice', when: c => !c.drum, tip: "Sing another track's words, each note the syllable sounding as it starts",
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
  if (!idxs.length) { K.say('No notes to put words on'); return; }
  const groups = W.onsets(c.pat, idxs), lang = W.lang(c.tr), t = c.t, p = c.p, key = c.t + ':' + c.p;
  const lo = G.mode === 'lores';
  const d = { w: lo ? 320 : 620, icon: 'pVoice', input: { value: W.lineText(c.pat, groups), max: 2000, upper: false, lines: 4, tip: 'Type the words' },
    text: (selIdx.length ? groups.length + ' NOTES PICKED' : 'THE WHOLE PATTERN, ' + groups.length + ' NOTES') + '. A hyphen holds the vowel on, an underline breathes. Hyphens inside a word split it',
    extraH: lo ? 0 : 86, buttons: [{ label: 'CANCEL', act: () => {} }, { label: 'WRITE', col: 'select', act: () => go() }] };
  Object.defineProperty(d, 'title', { get: () => { const typed = K.edit && K.edit.id === 'dlg.input' ? K.edit.value : d.value, syl = W.split(typed || '', lang); return 'LYRIC · ' + Math.min(syl.length, groups.length) + ' OF ' + groups.length + ' NOTES' + (syl.length > groups.length ? ' · ' + (syl.length - groups.length) + ' LEFT OVER' : ''); } });
  const go = () => {
    const text = d.value || '', c2 = C.ctx();
    if (c2.t + ':' + c2.p !== key) return;
    W.splitNow(text, lang).then(syl => { C.exec('words.set', { idxs, syl }); K.say(Math.min(syl.length, groups.length) + ' syllables on the notes'); });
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

// ======================================================================= the WORDS lane under the grid (NOTES)
// each onset: its syllable on top, then its sounds as blocks in time (the consonants before the beat, the vowel held to
// the note's end, the closing ones after); the first consonant's left edge drags to change how early they come; a tap
// on a syllable picks it (its word, its sounds, where they came from, beside); a double tap retypes it
W.lane = (x0, y0, w, h, gx, sw, xs, vis) => {
  const c = C.ctx(), q = c.pat, info = W.notes(c.t, c.p), bpm = M.song.bpm || 120, per = [2, 1, 0.5, 4 / 3, 2 / 3][c.tr.div == null ? 1 : c.tr.div] || 1, ms2px = ms => ms / 1000 * bpm / 15 / per * sw, gw = w; // (a step: per sixteenths)
  G.well(x0, y0, w, h, 'well');
  G.clip(x0, y0, w, h);
  for (let st = 0; st <= q.len; ++st) G.fill(gx + st * sw, y0, 1, h, st % 4 === 0 ? 'wellLine2' : 'wellLine');
  const groups = W.onsets(q), col = G.TRACK[U.track % 8], ty = y0 + 9, by = y0 + 20, bh = Math.max(10, h - 26);
  groups.forEach(g => {
    const i = g[0], n = q.notes[i], x = info[i] || localNote(n), nx = gx + (n.s + (n.o || 0) / 100) * sw, nend = gx + (n.s + n.l) * sw, picked = g.includes(U.words.pick);
    const lab = x.kind === 1 ? '-' : x.kind === 2 ? '_' : x.w;
    if (picked) G.fill(nx, y0 + 1, Math.max(4, nend - nx), h - 2, 'well2');
    K.label('wl.s' + i, nx + 2, ty, Math.max(8, nend - nx - 2), G.fit(lab, Math.max(8, nend - nx - 4), 'small'), x.unknown ? 'amber' : 'wellText', 'small');
    // the blocks: the consonants before the beat (each at least 16 px, to see and to drag: they are short beside a note),
    // the vowel held to the note's end, the closing consonants at the end; the true times are on the stream
    const ev = x.ev || [], lead = x.lead >= 0 ? x.lead : Math.min(x.stress === 1 ? 200 : 150, x.onset || 0);
    let onset = 0, na = 0; for (const e of ev) { if (!(e[2] & 4)) break; onset += e[4]; na++; }
    const k = onset > 0 ? lead / onset : 1, MINW = 16;
    let sus = -1; ev.forEach((e, j) => { if (e[2] & 32) sus = j; });
    const wOf = (e, j) => Math.max(MINW, ms2px(j < na ? e[4] * k : e[4]));
    let preW = 0; for (let j = 0; j < na; ++j) preW += wOf(ev[j], j);
    let codaW = 0; ev.forEach((e, j) => { if (sus >= 0 && j > sus) codaW += wOf(e, j); });
    const hx = nx - Math.max(preW, ms2px(lead));
    let px = hx;
    ev.forEach((e, j) => {
      const cons = !(e[2] & 8) && e[0] !== '';
      let bw = wOf(e, j);
      if (j === na && px < nx) px = nx; // (the vowel on the beat)
      if (j === sus) bw = Math.max(6, nend - codaW - px);
      const face = e[0] === '' ? 'g6' : cons ? (e[1] === 1 ? 'amber' : 'amberDk') : (e[1] === 1 ? col + 'l' : col);
      G.fill(px, by, Math.max(2, bw - 1), bh, face); G.frame(px, by, Math.max(2, bw - 1), bh, 'black');
      if (bw > G.tw(e[0], 'small') + 3) K.label('wl.p' + i + '.' + j, px + 2, by + bh / 2, bw - 3, e[0] + (cons || e[0] === '' ? '' : e[1]), 'ink', 'small');
      px += bw;
    });
    if (onset > 0) { // the handle: how early the consonants come
      G.fill(hx - 1, by - 2, 3, bh + 4, x.lead >= 0 ? 'white' : 'g9');
      K.region(hx - 4, by - 2, 8, bh + 4, { id: 'wl.lead' + i, cursor: 'ew', cmd: 'note.lead', tip: 'Drag to start its consonants earlier or later. Double click for as they come',
        down: () => { K.drag.lead0 = lead; },
        move: mx => { const v = clamp(Math.round(K.drag.lead0 + (hx - mx) / Math.max(1e-6, ms2px(1))), 0, 400); C.exec('note.lead', { i, value: v }, { merge: 'drag:' + K.drag.t0 }); },
        dbl: () => C.exec('note.lead', { i, value: -1 }) });
    }
    K.region(nx, y0, Math.max(6, nend - nx), 18, { id: 'wl.syl' + i, cursor: 'finger', cmd: 'words.pick', tip: 'Click for its word and its sounds. Double click to retype it',
      click: () => C.exec('words.pick', { i }), dbl: () => C.exec('note.word', { i }) });
  });
  if (!groups.length) K.label('wl.none', x0 + 8, y0 + h / 2, w - 16, 'No notes yet: draw some, then type their words with LYRIC', 'wellText', 'ui');
  G.unclip();
  void gw; void xs; void vis;
};
// beside the lane: the picked note's word, its sounds, where they came from, and how to change them
W.side = (x, y, w, h) => {
  const c = C.ctx(), q = c.pat, i = U.words.pick, n = q.notes[i];
  G.fill(x, y, w, h, 'g12'); G.frame(x, y, w, h, 'g6');
  if (!n) { K.label('ws.none', x + 6, y + 12, w - 12, 'Click a syllable to see its word', 'g4', 'small'); return; }
  const x0 = W.notes(c.t, c.p)[i] || localNote(n), word = x0.word, lang = W.lang(c.tr);
  K.label('ws.t', x + 6, y + 9, w - 12, G.fit((word || x0.w).toUpperCase() + ' · ' + M.noteName(n.n) + ' STEP ' + (n.s + 1), w - 12, 'small'), 'ink', 'small');
  K.label('ws.ph', x + 6, y + 21, w - 12, G.fit(x0.ph || '', w - 12, 'small'), 'ink', 'small');
  K.label('ws.src', x + 6, y + 33, w - 12, G.fit(W.SRC[x0.src] || '', w - 12, 'small'), x0.unknown ? 'amberDk' : 'g4', 'small');
  const f = K.flow(x + 6, y + 42, 4), bh = 18;
  K.button('ws.retype', f.take(70), y + 42, 70, bh, { cmd: 'note.word', args: { i }, label: 'RETYPE', font: 'small' });
  if (word) {
    K.button('ws.pron', f.take(80), y + 42, 80, bh, { cmd: 'words.pron', args: { word }, label: 'SAY IT AS', font: 'small' });
    if (c.s.pron && c.s.pron[word] != null) K.button('ws.unpron', f.take(70), y + 42, 70, bh, { cmd: 'words.unpron', args: { word }, label: 'AS IT WAS', font: 'small' });
    const pr = W.pron(word, lang), alts = (pr.alts || []).filter(a => a !== x0.wph);
    alts.slice(0, 3).forEach((a, k) => { if (y + 64 + k * 20 + bh <= y + h) K.button('ws.alt' + k, x + 6, y + 64 + k * 20, w - 12, bh, { cmd: 'words.pron', args: { word, value: a }, label: G.fit(a, w - 24, 'small'), font: 'small', icon: null, tip: 'Sing it this way, as the dictionary also has it' }); });
  }
};

// ======================================================================= the syllable a note shows in the roll
W.label = (c, i) => {
  const n = c.pat.notes[i]; if (!n) return '';
  if (c.tr.wordsFrom >= 0) { const x = W.notes(c.t, c.p)[i]; return x ? (x.kind === 1 ? '' : x.kind === 2 ? '_' : x.w) : ''; }
  return W.text(n);
};
// the words a track sings, for a line of text (SOUND's button): its pattern's syllables joined
W.summary = tr => { const q = tr.patterns[tr.cur] || tr.patterns[0]; if (!q || !q.notes.length) return ''; return W.lineText(q, W.onsets(q)); };
})();
