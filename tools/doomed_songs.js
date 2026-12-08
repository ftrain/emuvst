// The doomed workstation's demo songs (docs/STELLATE88.md: the story, 21.7's last seven singers, 37.1's effects), made
// by tools/make_songs.js with its helpers:
//   CHANNEL 88 SIGN-OFF         the cable station's bed at closing time, in the station's key (C): every bad effect but
//                               AUTO-TALENT, an announcer (the BREATHER) and the weather (COCAINE); the news first, then the bed
//   KARAOKE AT THE MALL         the VSE-88's karaoke gamble in D: LUTEFISK, the PRIMA SOW, the POND TENOR, GOBLINS and a
//                               GHOST CHOIR, AUTO-TALENT pulling the singers into the station's C
'use strict';
// the voice types after MONK (ui/model.js M.VOICE_TYPES)
const VT = { GHOST: 13, BREATHER: 14, GOBLINS: 15, COCAINE: 16, LUTEFISK: 17, PRIMASOW: 18, PONDTENOR: 19 };

module.exports = H => {
  const { N, pat, track, finish, clipper, patchOf, kitOf, insertsOf, fxOf } = H;
  const lanes = (len, spec) => { const out = []; Object.entries(spec).forEach(([k, s]) => s.split('').forEach((c, i) => { if (c !== '.' && i < len) out.push(N(i, 'KSCHOTRB'.indexOf(k), 1, c === 'X' ? 120 : k === 'H' ? 76 : 104)); })); return out; };
  const singer = (name, vt, env) => { const p = patchOf(name); p.ops[0].voiceType = vt; p.ops[0].choir = 1; p.ops[0].harmony = 0; if (env) p.ops[0].env = env; return p; };
  const ins = (...names) => names.flatMap(n => insertsOf(n));
  // a melody of [step, note, length] in a pattern of len steps
  const line = (name, len, notes, v) => pat(name, len, notes.map(([s, n, l]) => N(s, n, l, v || 96)));

  // ======================================================================= CHANNEL 88 SIGN-OFF
  function channel88() {
    // C major, 100 BPM: I vi IV V a bar each
    const roots = [36, 33, 29, 31], chords = [[60, 64, 67], [57, 60, 64], [57, 60, 65], [55, 59, 62]];
    const T = [
      track(0, { name: 'DRUMS', mode: 3, kit: kitOf('LINN'), level: 88, sends: [10, 0, 0], inserts: ins('STUDIO AUDIENCE') }),
      track(1, { name: 'BASS', color: 'ORANGE', mode: 1, patch: patchOf('FM BASS'), level: 80, inserts: ins('A WORD FROM OUR SPONSOR') }),
      track(2, { name: 'PAD', color: 'TEAL', mode: 0, patch: patchOf('JUNO PAD'), level: 64, sends: [30, 0, 20], inserts: ins('WIDER THAN THE ROOM', 'THIRD GENERATION', 'A WORD FROM OUR SPONSOR') }),
      track(3, { name: 'BELLS', color: 'YELLOW', mode: 0, patch: patchOf('FM BELL'), level: 62, sends: [20, 0, 0], inserts: ins('DROPPED BALL') }),
      track(4, { name: 'LEAD', color: 'GREEN', mode: 1, patch: patchOf('FM FLUTE'), level: 66, sends: [25, 0, 0], inserts: ins('LOST IN THE MAIL') }),
      track(5, { name: 'HITS', color: 'RED', mode: 0, patch: patchOf('ORCH HIT'), level: 58, inserts: ins('CATHEDRAL IN A SHOEBOX') }),
      track(6, { name: 'ANNOUNCER', color: 'PURPLE', mode: 1, patch: singer('VOX LEAD', VT.BREATHER), lyric: 'stay tuned for the weather after this message', level: 80, sends: [15, 0, 0], inserts: ins('RENTAL COPY') }),
      track(7, { name: 'WEATHER', color: 'PINK', mode: 1, patch: singer('VOX LEAD', VT.COCAINE), lyric: 'clear and cold and clear and cold at eleven tonight folks', level: 74, sends: [15, 0, 0], inserts: ins('CLICKY PONG') }),
    ];
    T[0].patterns = [pat('BEAT', 16, lanes(16, { K: 'x.......x.x.....', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' })), pat('SPARE', 16, lanes(16, { K: 'x.......x.......', H: '..x...x...x...x.' }))];
    T[1].patterns = [pat('ROOTS', 64, roots.flatMap((r, i) => [0, 6, 8, 12].map(k => N(i * 16 + k, r, k === 6 ? 1 : 3, k ? 90 : 110))))];
    T[2].patterns = [pat('CHORDS', 64, chords.flatMap((c, i) => c.map(n => N(i * 16, n, 15, 80))))];
    T[3].patterns = [line('DROPS', 64, [[0, 79, 2], [8, 76, 2], [16, 76, 2], [24, 72, 2], [32, 77, 2], [40, 72, 2], [48, 74, 2], [56, 71, 2]], 100)];
    T[4].patterns = [line('THEME', 64, [[0, 72, 6], [8, 76, 4], [16, 69, 6], [24, 72, 4], [32, 77, 6], [40, 76, 2], [42, 74, 2], [48, 74, 12]])];
    T[5].patterns = [line('HIT', 64, [[0, 60, 2], [16, 57, 2], [32, 57, 2], [48, 55, 2]], 110)];
    T[6].patterns = [line('STAY TUNED', 64, [[0, 43, 3], [4, 43, 3], [8, 45, 3], [12, 41, 3], [16, 43, 6], [32, 45, 3], [36, 43, 3], [40, 36, 12]], 100)];
    T[7].patterns = [line('FORECAST', 64, [[0, 67, 2], [2, 67, 2], [4, 64, 2], [6, 67, 2], [8, 64, 2], [10, 67, 4], [16, 69, 2], [18, 69, 2], [20, 65, 2], [22, 69, 2], [24, 65, 2], [26, 69, 4], [32, 71, 2], [34, 72, 2], [36, 74, 2], [38, 72, 2], [40, 71, 2], [42, 67, 4], [48, 67, 2], [50, 69, 2], [52, 71, 2], [54, 72, 8]], 100)];
    const clips = [], put = clipper(clips);
    // (the test card, the announcements, then the bed: the station's news first, so SMART MIX's excerpt hears it, spec 17.5)
    put(2, 0, 2, 0); put(3, 0, 2, 0); put(5, 0, 2, 0); put(0, 1, 1, 1);
    put(0, 2, 4, 1); put(2, 2, 4, 0); put(6, 2, 4, 0); put(7, 6, 4, 0); put(0, 6, 4, 0); put(1, 6, 4, 0); put(2, 6, 4, 0);
    put(0, 10, 18, 0); put(1, 10, 18, 0); put(2, 10, 18, 0); put(3, 10, 18, 0); put(4, 10, 18, 0); put(5, 10, 18, 0);
    const song = { name: 'CHANNEL 88 SIGN-OFF', bpm: 100, swing: 50, swingDiv: 16, key: 0, scale: 'MAJOR', tracks: T, clips, loop: [0, 28],
      fx: [fxOf('SMALL HALL'), fxOf('ECHO 1/8 DOT'), fxOf('ENSEMBLE')], prog: { text: 'I vi IV V', bars: 1 },
      scenes: [{ name: 'TEST CARD', pats: [1, 0, 0, 0, 0, 0, 0, 0], on: [1, 0, 1, 1, 0, 0, 0, 0], color: 'TEAL' }, { name: 'BED', pats: [0, 0, 0, 0, 0, 0, 0, 0], on: [1, 1, 1, 1, 1, 1, 0, 0], color: 'GREEN' },
        { name: 'ANNOUNCEMENTS', pats: [1, 0, 0, 0, 0, 0, 0, 0], on: [1, 1, 1, 0, 0, 0, 1, 1], color: 'PURPLE' }] };
    return finish(song);
  }

  // ======================================================================= KARAOKE AT THE MALL
  function karaoke() {
    // D major, 96 BPM: I V vi IV a bar each. The station's AUTO-TALENT is in C: every F# and C# sung flat
    const roots = [38, 33, 35, 31], chords = [[62, 66, 69], [61, 64, 69], [62, 66, 71], [62, 67, 71]];
    const T = [
      track(0, { name: 'DRUMS', mode: 3, kit: kitOf('CR-78'), level: 86, sends: [10, 0, 0], inserts: [Object.assign(ins('TABLE TENNIS')[0], { mix: 25 })] }),
      track(1, { name: 'BASS', color: 'ORANGE', mode: 1, patch: patchOf('PICK BASS'), level: 80 }),
      track(2, { name: 'ORGAN', color: 'YELLOW', mode: 0, patch: patchOf('COMBO ORGAN'), level: 58, sends: [20, 0, 20] }),
      track(3, { name: 'LUTEFISK', color: 'SKY', mode: 1, patch: singer('VOX LEAD', VT.LUTEFISK), lyric: 'the meatballs are warm and the herring is cold', level: 80, sends: [20, 0, 0], inserts: ins('AUTO-TALENT') }),
      track(4, { name: 'PRIMA SOW', color: 'PINK', mode: 1, patch: singer('VOX LEAD', VT.PRIMASOW), lyric: 'i am the star of the food court tonight', level: 76, sends: [25, 0, 0], inserts: ins('LAUGH AT THE DROP') }),
      track(5, { name: 'POND TENOR', color: 'GREEN', mode: 1, patch: singer('VOX LEAD', VT.PONDTENOR), lyric: 'the pond is wide the night is long', level: 80, sends: [20, 0, 0], inserts: ins('KARAOKE CORRECT') }),
      track(6, { name: 'GOBLINS', color: 'RED', mode: 1, patch: singer('VOX LEAD', VT.GOBLINS), lyric: 'ha ha ha ha karaoke ha ha ha ha ha ha', level: 70, sends: [15, 0, 0] }),
      track(7, { name: 'GHOSTS', color: 'PURPLE', mode: 1, patch: singer('VOX LEAD', VT.GHOST, { a: 300, d: 800, s: 90, r: 900 }), lyric: 'ooh ooh ooh ooh', level: 66, sends: [40, 0, 0], inserts: ins('SECOND CLASS') }),
    ];
    T[0].patterns = [pat('BEAT', 16, lanes(16, { K: 'x.....x.x.......', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' }))];
    T[1].patterns = [pat('ROOTS', 64, roots.flatMap((r, i) => [0, 8, 10].map(k => N(i * 16 + k, r, k ? 2 : 6, k ? 90 : 108))))];
    T[2].patterns = [pat('CHORDS', 64, chords.flatMap((c, i) => [0, 6, 8, 14].flatMap(k => c.map(n => N(i * 16 + k, n, 2, 76)))))];
    // the melodies: a word a note, eight words a phrase of four bars (each singer in its range)
    const verse = [[0, 66, 3], [4, 66, 3], [8, 69, 6], [16, 69, 3], [20, 68, 3], [24, 66, 6], [32, 71, 6], [48, 69, 12]];
    T[3].patterns = [line('VERSE', 64, [[0, 62, 3], [4, 64, 3], [8, 66, 6], [16, 64, 3], [20, 61, 3], [24, 64, 6], [32, 66, 6], [40, 62, 3], [48, 61, 12]])];
    T[4].patterns = [line('ARIA', 64, verse.map(([s, n, l]) => [s, n + 12, l]).concat([[56, 85, 6]]))];
    T[5].patterns = [line('BRIDGE', 64, [[0, 59, 3], [4, 61, 3], [8, 62, 6], [16, 66, 3], [20, 64, 3], [24, 61, 6], [32, 59, 6], [48, 57, 12]])];
    T[6].patterns = [line('HA HA', 64, [[0, 78, 1], [2, 78, 1], [4, 81, 1], [6, 78, 1], [8, 74, 6], [16, 76, 1], [18, 76, 1], [20, 73, 2], [32, 78, 1], [34, 81, 1], [36, 83, 4]], 100)];
    T[7].patterns = [line('OOH', 64, [[0, 69, 15], [16, 69, 15], [32, 71, 15], [48, 67, 15]], 80)];
    const clips = [], put = clipper(clips), band = (a, n) => { put(0, a, n, 0); put(1, a, n, 0); put(2, a, n, 0); };
    band(0, 36); put(0, 0, 2, 0);
    put(3, 4, 8, 0); put(6, 12, 4, 0); put(7, 12, 4, 0);
    put(4, 16, 8, 0); put(6, 24, 4, 0); put(7, 24, 4, 0);
    put(5, 28, 4, 0); put(3, 32, 4, 0); put(4, 32, 4, 0); put(5, 32, 4, 0); put(6, 32, 4, 0); put(7, 32, 4, 0);
    const song = { name: 'KARAOKE AT THE MALL', bpm: 96, swing: 52, swingDiv: 16, key: 2, scale: 'MAJOR', tracks: T, clips, loop: [0, 36],
      fx: [fxOf('BIG HALL'), fxOf('ECHO 1/4'), fxOf('ENSEMBLE')], prog: { text: 'I V vi IV', bars: 1 },
      scenes: [{ name: 'BAND', pats: [0, 0, 0, 0, 0, 0, 0, 0], on: [1, 1, 1, 0, 0, 0, 0, 0], color: 'YELLOW' }, { name: 'VERSE', pats: [0, 0, 0, 0, 0, 0, 0, 0], on: [1, 1, 1, 1, 0, 0, 0, 0], color: 'SKY' },
        { name: 'CHORUS', pats: [0, 0, 0, 0, 0, 0, 0, 0], on: [1, 1, 1, 0, 0, 0, 1, 1], color: 'RED' }, { name: 'EVERYONE', pats: [0, 0, 0, 0, 0, 0, 0, 0], on: [1, 1, 1, 1, 1, 1, 1, 1], color: 'PINK' }] };
    return finish(song);
  }
  return { channel88, karaoke };
};
