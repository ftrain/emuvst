// STELLATE 88: the MXA-88 desk (docs/STELLATE88.md section 35), for MIX (v-mix.js draws the page) and LO-RES's MIX.
// What a 1988 console and its rack had that the mixer lacked: a KEY on the COMPRESSOR and the NOISE GATE (another
// track, a kit's pad, a high-pass), sends taken before the fader, the polarity, two GROUP buses, a DRUMS track's
// pads each on a strip of its own (the drum track is the kit's bus), the master EQ, MONO, a phase meter, and an A/B of
// two mixes. The commands are here, and the pad and GROUP strips; the strips' own additions are drawn by v-mix.js.
// Every edit is a song edit (one undo step); MONO is a listen (the engine's, not the song's); A/B keeps two mixes in
// the screen's state and puts one back with one undo step.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
const clamp = Host.clamp;
const rnd = (r, n) => Math.floor(r() * n);
const clone = o => JSON.parse(JSON.stringify(o));
const SEND_COL = ['t3', 't5', 't6'];
const GROUP_COL = ['t2', 't7'];
V.GROUP_COL = GROUP_COL;
U.mix = U.mix || {};
U.mix.pads = U.mix.pads || {}; // the drum tracks whose pad strips are open (by track: the screen's, not the song's)
// ======================================================================= the model
const groups = s => (s && s.groups) || [];
V.groups = () => groups(M.song);
const EQ_DEF = () => (M.EQ_DEFAULTS ? M.EQ_DEFAULTS() : { on: 1, low: 64, lowF: 64, mid: 64, midF: 55, midQ: 51, high: 64, highF: 90 });
const isDrum = tr => !!tr && tr.mode === 3 && Array.isArray(tr.kit) && tr.kit.length > 0;
// a pad's strip, every value filled in (as it came: pass-through)
V.padStrip = (tr, p) => Object.assign(M.PAD_STRIP_DEFAULTS(), ((tr && tr.kit && tr.kit[p]) || {}).strip || {});
V.padSplit = (tr, p) => isDrum(tr) && !M.padStripPass(((tr.kit || [])[p] || {}).strip);
const padOps = (s, t, p, fn) => { const st = clone(V.padStrip(s.tracks[t], p)); fn(st); return O.equal(st, (s.tracks[t].kit[p] || {}).strip) ? [] : [O.set(['tracks', t, 'kit', p, 'strip'], st)]; };
const groupOf = (s, g) => groups(s)[g];
const groupOps = (s, g, fn) => { const x = clone(groupOf(s, g)); fn(x); return [O.set(['groups', g], x)]; };
const okPad = (c, a) => isDrum(c.s.tracks[a.t]) && a.pad >= 0 && a.pad < 8 && !!c.s.tracks[a.t].kit[a.pad];
const okGroup = (c, a) => a.g >= 0 && !!groupOf(c.s, a.g);
C.need('desk.pad', okPad, 'a pad (0..7) of a DRUMS track that has a sound (t, pad)');
C.need('desk.group', okGroup, 'a GROUP bus that exists (g)');
const padGen = (c, r) => { const ts = c.s.tracks.map((t, i) => i).filter(i => isDrum(c.s.tracks[i])); return ts.length ? { t: ts[rnd(r, ts.length)], pad: rnd(r, 8) } : null; };
const groupGen = (c, r) => groups(c.s).length ? { g: rnd(r, groups(c.s).length) } : null;
const groupNeeds = c => groups(c.s).length ? null : ['group.add', {}];
// what an insert command addresses: a track's slots ({t, slot}), a GROUP's ({g, slot}) or a pad's one ({t, pad, slot 0})
V.insList = (s, a) => a.g != null ? ((groupOf(s, a.g) || {}).inserts || []) : a.pad != null ? (() => { const x = V.padStrip(s.tracks[a.t], a.pad).insert; return x && x.type !== 'OFF' ? [x] : []; })() : V.inserts(s.tracks[a.t] || {});
V.insMax = a => a.pad != null ? 1 : M.MAX_INSERTS || 3;
V.insOwner = (c, a) => a.g != null ? okGroup(c, a) : a.pad != null ? okPad(c, a) : !!c.s.tracks[a.t];
V.insOps = (s, a, fn) => {
  if (a.g != null) return groupOps(s, a.g, x => { x.inserts = fn((x.inserts || []).map(q => Object.assign({}, q))).slice(0, 3); });
  if (a.pad != null) return padOps(s, a.t, a.pad, st => { st.insert = fn(V.insList(s, a).map(q => Object.assign({}, q)))[0] || null; });
  return V.insertOps(a.t, fn);
};
V.insName = (s, a) => a.g != null ? (groupOf(s, a.g) || {}).name || 'GROUP' : a.pad != null ? V.padName(s.tracks[a.t], a.pad) : (s.tracks[a.t] || {}).name || '';
// the strip MIX's insert panel edits: the track selected, or a GROUP or a pad picked on its strip
V.deskSel = () => { const x = U.mix.sel, s = M.song; if (x && x.g != null && groupOf(s, x.g)) return { g: x.g }; if (x && x.pad != null && x.t === U.track && isDrum(s.tracks[x.t])) return { t: x.t, pad: x.pad }; return { t: U.track }; };
// ---- the KEY (section 35): what a COMPRESSOR or NOISE GATE listens to: itself, another track, a kit's pad
// (a VOCODER's key, section 37, is the same field: the track whose voice it speaks with; NONE, no pads)
V.keyChoices = (s, a) => {
  const it = V.insList(s, a)[a.slot], dyn = !it || V.keyed(it);
  const out = [{ key: -1, keyPad: -1, label: dyn ? 'ITSELF' : 'NONE' }];
  (s.tracks || []).forEach((tr, i) => {
    if (a.g == null && a.pad == null && i === a.t) return; // (a track keyed by itself is ITSELF)
    out.push({ key: i, keyPad: -1, label: tr.name });
    if (dyn && isDrum(tr)) for (let p = 0; p < 8; ++p) out.push({ key: i, keyPad: p, label: tr.name + ': ' + V.padName(tr, p) });
  });
  return out;
};
V.keyIndex = (s, a, it) => { const k = it && it.key != null ? it.key : -1, kp = it && it.keyPad != null ? it.keyPad : -1; return Math.max(0, V.keyChoices(s, a).findIndex(q => q.key === k && q.keyPad === (k < 0 ? -1 : kp))); };
V.keyText = (s, it) => { if (!it || !(it.key >= 0)) return 'ITSELF'; const tr = s.tracks[it.key]; if (!tr) return '?'; return it.keyPad >= 0 && isDrum(tr) ? V.padShort(tr, it.keyPad) : tr.name; };
V.keyed = it => !!it && !!(D.insertDef(it.type) || {}).keyed;
V.hasKey = it => V.keyed(it) || (!!it && !!(D.insertDef(it.type) || {}).key); // (the dynamics, and a VOCODER)
const insAt = (c, a) => V.insList(c.s, a)[a.slot];
const insArgsGen = (c, r) => {
  const pool = [];
  c.s.tracks.forEach((tr, i) => V.inserts(tr).forEach((x, k) => { if (V.keyed(x)) pool.push({ t: i, slot: k }); }));
  groups(c.s).forEach((g, i) => (g.inserts || []).forEach((x, k) => { if (V.keyed(x)) pool.push({ g: i, slot: k }); }));
  return pool.length ? pool[rnd(r, pool.length)] : null;
};
// ---- the key's remap when tracks are removed, moved or copied (ui/os/doc/edits.js calls it): a key on a track gone is ITSELF
V.remapKeys = window.S88Edits.keyRemap = (s, map) => {
  const ops = [];
  const fix = x => { if (!x || !(x.key >= 0)) return null; const k = map(x.key); return k === x.key ? null : Object.assign({}, x, k < 0 ? { key: -1, keyPad: -1 } : { key: k }); };
  s.tracks.forEach((tr, t) => {
    const ins = V.inserts(tr); let ch = false; const l2 = ins.map(x => { const y = fix(x); if (y) ch = true; return y || x; });
    if (ch) ops.push(O.set(['tracks', t, 'inserts'], l2));
    (tr.kit || []).forEach((pd, p) => { const y = pd && pd.strip && fix(pd.strip.insert); if (y) ops.push(O.set(['tracks', t, 'kit', p, 'strip', 'insert'], y)); });
  });
  groups(s).forEach((g, i) => { let ch = false; const l2 = (g.inserts || []).map(x => { const y = fix(x); if (y) ch = true; return y || x; }); if (ch) ops.push(O.set(['groups', i, 'inserts'], l2)); });
  return ops;
};
// ---- A/B (section 35): two mixes, swapped with one undo step. What a mix is: every strip (level, pan, sends and
// their PRE, the output, the polarity, mute and solo, EQ, inserts; each pad's strip), the GROUPs, the effects, the
// master section, the master level. The notes, the sounds and the arrangement are not in it.
const mixOf = s => ({
  tracks: s.tracks.map(tr => ({ level: tr.level, pan: tr.pan, sends: clone(tr.sends || [0, 0, 0]), sendPre: clone(tr.sendPre || [0, 0, 0]), out: tr.out || 0, phase: tr.phase || 0, mute: tr.mute || 0, solo: tr.solo || 0,
    eq: tr.eq ? clone(tr.eq) : null, inserts: clone(V.inserts(tr)), strips: (tr.kit || []).map(p => p && p.strip ? clone(p.strip) : null) })),
  groups: clone(groups(s)), fx: clone(s.fx), mix: clone(s.mix || {}), master: s.master });
const mixOps = (s, m) => {
  const ops = [], set = (path, v, now) => { if (!O.equal(v, now)) ops.push(O.set(path, v)); };
  m.tracks.forEach((q, t) => {
    const tr = s.tracks[t]; if (!tr) return;
    for (const k of ['level', 'pan', 'sends', 'sendPre', 'out', 'phase', 'mute', 'solo']) set(['tracks', t, k], q[k], tr[k] == null ? (k === 'sendPre' ? [0, 0, 0] : k === 'out' || k === 'phase' || k === 'mute' || k === 'solo' ? 0 : tr[k]) : tr[k]);
    if (q.eq || tr.eq) set(['tracks', t, 'eq'], q.eq || EQ_DEF(), tr.eq || null);
    if (!O.equal(q.inserts, V.inserts(tr))) ops.push(...V.insertOps(t, () => clone(q.inserts)));
    q.strips.forEach((st, p) => { const pd = (tr.kit || [])[p]; if (pd && !O.equal(st, pd.strip || null)) ops.push(O.set(['tracks', t, 'kit', p, 'strip'], st || M.PAD_STRIP_DEFAULTS())); });
  });
  set(['groups'], m.groups, groups(s));
  set(['fx'], m.fx, s.fx);
  set(['mix'], m.mix, s.mix || {});
  set(['master'], m.master, s.master);
  return ops;
};
U.mix.ab = U.mix.ab || null; // {cur: 0 A | 1 B, mixes: [A, B]}
// ======================================================================= the commands
const SENDK = k => 'ABC'[k];
const sendsPre = (x, k) => !!((x && x.sendPre) || [])[k];
const flipPre = arr => k => { const v = (arr || [0, 0, 0]).slice(); while (v.length < 3) v.push(0); v[k] = v[k] ? 0 : 1; return v; };
const outName = (s, v) => v > 0 && groupOf(s, v - 1) ? groupOf(s, v - 1).name : 'MASTER';
const EQ_BANDS = [['low', 'LO', 'EQ LOW'], ['mid', 'MID', 'EQ MID'], ['midF', 'MF', 'MID FREQ'], ['high', 'HI', 'EQ HIGH'], ['cut', 'LC', 'LOW CUT']];
V.EQ_BANDS = EQ_BANDS;
const EQ_ORDER = [EQ_BANDS[4], EQ_BANDS[0], EQ_BANDS[1], EQ_BANDS[2], EQ_BANDS[3]]; // (as a track's strip has them: LC, LO, MID, MF, HI)
const eqFmt = b => b === 'cut' ? v => v > 0 ? String(Math.round(M.eqCutHz(v))) : 'OFF' : b === 'midF' ? v => { const hz = M.eqMidHz(v); return hz >= 1000 ? (Math.round(hz / 100) / 10) + 'K' : String(Math.round(hz)); } : v => { const d = M.eqDb(v); return (d > 0 ? '+' : '') + d.toFixed(1); };
const eqSet = (eq, band, v) => Object.assign({}, EQ_DEF(), eq || {}, { [band]: clamp(Math.round(+v * 10) / 10, 0, 127) });
C.defs('mix', [
  // ---- a track's strip
  { id: 'track.out', args: { t: 'int' }, label: 'OUTPUT', short: 'OUT', noIcon: 'a choice', requires: ['track.at'], tip: (c, a) => (c.s.tracks[a.t] || c.tr).name + ' goes to ' + outName(c.s, (c.s.tracks[a.t] || {}).out | 0),
    value: { path: (c, a) => ['tracks', a.t, 'out'], choices: c => ['MASTER'].concat(groups((c || C.ctx()).s).map(g => g.name)) }, gen: (c, r) => ({ t: rnd(r, c.s.tracks.length), value: rnd(r, groups(c.s).length + 1) }) },
  { id: 'track.phase', args: { t: 'int' }, label: 'POLARITY', short: 'Ø', noIcon: 'its sign', on: (c, a) => !!(c.s.tracks[a.t] || {}).phase, requires: ['track.at'], tip: (c, a) => ((c.s.tracks[a.t] || {}).phase ? 'Put back the polarity of ' : 'Invert the polarity of ') + (c.s.tracks[a.t] || c.tr).name,
    gen: (c, r) => ({ t: rnd(r, c.s.tracks.length) }), run: (c, a) => [O.set(['tracks', a.t, 'phase'], c.s.tracks[a.t].phase ? 0 : 1)] },
  { id: 'track.sendPre', args: { k: 'int', t: 'int' }, label: 'PRE-FADER SEND', short: 'P', noIcon: 'its letter', on: (c, a) => sendsPre(c.s.tracks[a.t], a.k), when: (c, a) => !!c.s.tracks[a.t] && a.k >= 0 && a.k < 3,
    tip: (c, a) => 'Send ' + SENDK(a.k) + ' of ' + (c.s.tracks[a.t] || c.tr).name + (sendsPre(c.s.tracks[a.t], a.k) ? ' is taken before the fader. Click for after it' : ' is taken after the fader. Click for before it'),
    gen: (c, r) => ({ t: rnd(r, c.s.tracks.length), k: rnd(r, 3) }), run: (c, a) => [O.set(['tracks', a.t, 'sendPre'], flipPre(c.s.tracks[a.t].sendPre)(a.k))] },
  { id: 'mix.pads', args: { pad: 'int?', t: 'int' }, label: 'THE PAD STRIPS', short: 'PADS', icon: (c, a) => U.mix.pads[a.t] ? 'left' : 'right', on: (c, a) => !!U.mix.pads[a.t], when: (c, a) => isDrum(c.s.tracks[a.t]),
    tip: (c, a) => (U.mix.pads[a.t] ? 'Fold away the pad strips of ' : 'Open a strip for each pad of ') + (c.s.tracks[a.t] || c.tr).name, gen: padGen,
    run: (c, a) => { U.mix.pads[a.t] = !U.mix.pads[a.t]; if (!U.mix.pads[a.t] && U.mix.sel && U.mix.sel.t === a.t) U.mix.sel = null; } },
  // ---- the GROUPs
  { id: 'group.add', args: {}, writes: ['groups'], label: 'ADD A GROUP', short: 'GROUP', icon: 'plus', when: c => groups(c.s).length < (M.MAX_GROUPS || 2), whyNot: () => 'Two groups at most',
    tip: 'Add a group bus: send tracks to it, give it inserts, EQ, a level and sends', gen: () => ({}),
    run: c => { const n = groups(c.s).length; return [O.set(['groups'], groups(c.s).concat([M.GROUP_DEFAULTS(n)]))]; } },
  { id: 'group.remove', args: { g: 'int' }, writes: ['tracks.*.out', 'groups'], label: 'REMOVE THE GROUP', icon: 'trash', requires: ['desk.group'], tip: (c, a) => 'Remove ' + ((groupOf(c.s, a.g) || {}).name || 'the group') + ' and send its tracks to the master', gen: groupGen, needs: groupNeeds,
    run: (c, a) => { if (U.mix.sel && U.mix.sel.g != null) U.mix.sel = null;
      return c.s.tracks.map((tr, t) => { const o = tr.out | 0; return o === a.g + 1 ? O.set(['tracks', t, 'out'], 0) : o > a.g + 1 ? O.set(['tracks', t, 'out'], o - 1) : null; }).filter(Boolean)
        .concat([O.set(['groups'], groups(c.s).filter((_, i) => i !== a.g))]); } },
  { id: 'group.rename', args: { g: 'int' }, writes: ['groups.*.name'], label: 'RENAME THE GROUP', icon: 'rename', requires: ['desk.group'], tip: 'Rename the group', gen: (c, r) => { const x = groupGen(c, r); return x ? Object.assign(x, { value: 'BUS ' + rnd(r, 9) }) : null; }, needs: groupNeeds,
    prompt: { title: 'RENAME GROUP', text: "The group's name:", value: (c, a) => (groupOf(c.s, a.g) || {}).name || '', max: 16 }, run: (c, a) => [O.set(['groups', a.g, 'name'], String(a.value).toUpperCase().slice(0, 16) || 'GROUP')] },
  { id: 'group.select', args: { g: 'int' }, label: 'EDIT THE GROUP', icon: 'hand', requires: ['desk.group'], on: (c, a) => !!U.mix.sel && U.mix.sel.g === a.g, tip: (c, a) => 'Edit the inserts of ' + ((groupOf(c.s, a.g) || {}).name || 'the group'), gen: groupGen, needs: groupNeeds,
    run: (c, a) => { U.mix.sel = { g: a.g }; U.mix.slot = 0; } },
  { id: 'group.level', args: { g: 'int' }, label: 'GROUP LEVEL', short: 'LEV', noIcon: 'a bar', requires: ['desk.group'], tip: (c, a) => ((groupOf(c.s, a.g) || {}).name || 'Group') + ' level (host parameter g' + (a.g + 1) + '_level)', value: { path: (c, a) => ['groups', a.g, 'level'] }, gen: (c, r) => { const x = groupGen(c, r); return x ? Object.assign(x, { value: rnd(r, 101) }) : null; }, needs: groupNeeds },
  { id: 'group.pan', args: { g: 'int' }, label: 'GROUP PAN', short: 'PAN', noIcon: 'a bar', requires: ['desk.group'], tip: (c, a) => ((groupOf(c.s, a.g) || {}).name || 'Group') + ' pan', value: { path: (c, a) => ['groups', a.g, 'pan'], fmt: K.pan }, gen: (c, r) => { const x = groupGen(c, r); return x ? Object.assign(x, { value: rnd(r, 201) - 100 }) : null; }, needs: groupNeeds },
  { id: 'group.send', args: { g: 'int', k: 'int' }, label: 'GROUP SEND', noIcon: 'a bar', when: (c, a) => okGroup(c, a) && a.k >= 0 && a.k < 3, tip: (c, a) => ((groupOf(c.s, a.g) || {}).name || 'Group') + ' send to effect ' + SENDK(a.k) + ' (' + (c.s.fx[a.k] || {}).type + ')',
    value: { path: (c, a) => ['groups', a.g, 'sends', a.k] }, gen: (c, r) => { const x = groupGen(c, r); return x ? Object.assign(x, { k: rnd(r, 3), value: rnd(r, 101) }) : null; }, needs: groupNeeds },
  { id: 'group.sendPre', args: { g: 'int', k: 'int' }, writes: ['groups.*.sendPre'], label: 'GROUP PRE-FADER SEND', short: 'P', noIcon: 'its letter', on: (c, a) => sendsPre(groupOf(c.s, a.g), a.k), when: (c, a) => okGroup(c, a) && a.k >= 0 && a.k < 3,
    tip: (c, a) => 'Send ' + SENDK(a.k) + ' of ' + ((groupOf(c.s, a.g) || {}).name || 'the group') + (sendsPre(groupOf(c.s, a.g), a.k) ? ' before its fader' : ' after its fader'), gen: (c, r) => { const x = groupGen(c, r); return x ? Object.assign(x, { k: rnd(r, 3) }) : null; }, needs: groupNeeds,
    run: (c, a) => [O.set(['groups', a.g, 'sendPre'], flipPre(groupOf(c.s, a.g).sendPre)(a.k))] },
  { id: 'group.mute', args: { g: 'int' }, writes: ['groups.*.mute'], label: 'MUTE THE GROUP', icon: 'mute', on: (c, a) => !!(groupOf(c.s, a.g) || {}).mute, requires: ['desk.group'], tip: (c, a) => 'Mute ' + ((groupOf(c.s, a.g) || {}).name || 'the group') + ' and every track in it', gen: groupGen, needs: groupNeeds,
    run: (c, a) => [O.set(['groups', a.g, 'mute'], groupOf(c.s, a.g).mute ? 0 : 1)] },
  { id: 'group.solo', args: { g: 'int' }, writes: ['groups.*.solo'], label: 'SOLO THE GROUP', icon: 'solo', on: (c, a) => !!(groupOf(c.s, a.g) || {}).solo, requires: ['desk.group'], tip: (c, a) => 'Solo ' + ((groupOf(c.s, a.g) || {}).name || 'the group') + ': its tracks and nothing else', gen: groupGen, needs: groupNeeds,
    run: (c, a) => [O.set(['groups', a.g, 'solo'], groupOf(c.s, a.g).solo ? 0 : 1)] },
  { id: 'group.eqOn', args: { g: 'int' }, writes: ['groups.*.eq'], label: 'GROUP EQ ON', short: 'EQ', icon: 'power', on: (c, a) => okGroup(c, a) && ((groupOf(c.s, a.g) || {}).eq || {}).on !== 0, requires: ['desk.group'], tip: 'The group\'s EQ on or off', gen: groupGen, needs: groupNeeds,
    run: (c, a) => [O.set(['groups', a.g, 'eq'], Object.assign({}, EQ_DEF(), groupOf(c.s, a.g).eq || {}, { on: ((groupOf(c.s, a.g).eq || {}).on === 0) ? 1 : 0 }))] },
  { id: 'group.eq', args: { band: 'str', g: 'int', value: 'int' }, writes: ['groups.*.eq'], label: 'GROUP EQ', noIcon: 'a bar', when: (c, a) => okGroup(c, a) && EQ_BANDS.some(b => b[0] === a.band), tip: (c, a) => ((groupOf(c.s, a.g) || {}).name || 'Group') + ' ' + ((EQ_BANDS.find(b => b[0] === a.band) || [])[2] || 'EQ'),
    get: (c, a) => Object.assign({ cut: 0 }, EQ_DEF(), (groupOf(c.s, a.g) || {}).eq || {})[a.band], gen: (c, r) => { const x = groupGen(c, r); return x ? Object.assign(x, { band: EQ_BANDS[rnd(r, 5)][0], value: rnd(r, 128) }) : null; }, needs: groupNeeds,
    run: (c, a) => { const e = eqSet(groupOf(c.s, a.g).eq, a.band, a.value); return O.equal(e, groupOf(c.s, a.g).eq) ? [] : [O.set(['groups', a.g, 'eq'], e)]; } },
  // ---- a pad's strip (kept in the kit: kit[pad].strip)
  { id: 'pad.level', args: { pad: 'int', t: 'int', value: 'int' }, writes: ['tracks.*.kit.*.strip'], label: 'PAD LEVEL', short: 'LEV', noIcon: 'a bar', requires: ['desk.pad'], tip: (c, a) => V.padName(c.s.tracks[a.t], a.pad) + ' level (100: as it plays)', get: (c, a) => V.padStrip(c.s.tracks[a.t], a.pad).level,
    gen: (c, r) => { const x = padGen(c, r); return x ? Object.assign(x, { value: rnd(r, 128) }) : null; }, run: (c, a) => padOps(c.s, a.t, a.pad, st => { st.level = clamp(Math.round(+a.value || 0), 0, 127); }) },
  { id: 'pad.pan', args: { pad: 'int', t: 'int', value: 'int' }, writes: ['tracks.*.kit.*.strip'], label: 'PAD PAN', short: 'PAN', noIcon: 'a bar', requires: ['desk.pad'], tip: (c, a) => V.padName(c.s.tracks[a.t], a.pad) + ' pan', get: (c, a) => V.padStrip(c.s.tracks[a.t], a.pad).pan,
    gen: (c, r) => { const x = padGen(c, r); return x ? Object.assign(x, { value: rnd(r, 201) - 100 }) : null; }, run: (c, a) => padOps(c.s, a.t, a.pad, st => { st.pan = clamp(Math.round(+a.value || 0), -100, 100); }) },
  { id: 'pad.send', args: { k: 'int', pad: 'int', t: 'int', value: 'int' }, writes: ['tracks.*.kit.*.strip'], label: 'PAD SEND', noIcon: 'a bar', when: (c, a) => okPad(c, a) && a.k >= 0 && a.k < 3, tip: (c, a) => V.padName(c.s.tracks[a.t], a.pad) + ' send to effect ' + SENDK(a.k) + ' (' + (c.s.fx[a.k] || {}).type + ')', get: (c, a) => V.padStrip(c.s.tracks[a.t], a.pad).sends[a.k] || 0,
    gen: (c, r) => { const x = padGen(c, r); return x ? Object.assign(x, { k: rnd(r, 3), value: rnd(r, 101) }) : null; }, run: (c, a) => padOps(c.s, a.t, a.pad, st => { st.sends = (st.sends || [0, 0, 0]).slice(); st.sends[a.k] = clamp(Math.round(+a.value || 0), 0, 100); }) },
  { id: 'pad.sendPre', args: { k: 'int', pad: 'int', t: 'int' }, writes: ['tracks.*.kit.*.strip'], label: 'PAD PRE-FADER SEND', short: 'P', noIcon: 'its letter', on: (c, a) => okPad(c, a) && sendsPre(V.padStrip(c.s.tracks[a.t], a.pad), a.k), when: (c, a) => okPad(c, a) && a.k >= 0 && a.k < 3,
    tip: (c, a) => 'Send ' + SENDK(a.k) + ' of ' + V.padName(c.s.tracks[a.t], a.pad) + (sendsPre(V.padStrip(c.s.tracks[a.t], a.pad), a.k) ? ' before its fader' : ' after its fader'),
    gen: (c, r) => { const x = padGen(c, r); return x ? Object.assign(x, { k: rnd(r, 3) }) : null; }, run: (c, a) => padOps(c.s, a.t, a.pad, st => { st.sendPre = flipPre(st.sendPre)(a.k); }) },
  { id: 'pad.eqOn', args: { pad: 'int', t: 'int' }, writes: ['tracks.*.kit.*.strip'], label: 'PAD EQ ON', short: 'EQ', icon: 'power', on: (c, a) => okPad(c, a) && (V.padStrip(c.s.tracks[a.t], a.pad).eq || EQ_DEF()).on !== 0, requires: ['desk.pad'], tip: 'The pad\'s EQ on or off', gen: padGen,
    run: (c, a) => padOps(c.s, a.t, a.pad, st => { st.eq = Object.assign({}, EQ_DEF(), st.eq || {}, { on: (st.eq || EQ_DEF()).on === 0 ? 1 : 0 }); }) },
  { id: 'pad.eq', args: { band: 'str', pad: 'int', t: 'int', value: 'int' }, writes: ['tracks.*.kit.*.strip'], label: 'PAD EQ', noIcon: 'a bar', when: (c, a) => okPad(c, a) && EQ_BANDS.some(b => b[0] === a.band), tip: (c, a) => V.padName(c.s.tracks[a.t], a.pad) + ' ' + ((EQ_BANDS.find(b => b[0] === a.band) || [])[2] || 'EQ'),
    get: (c, a) => Object.assign({ cut: 0 }, EQ_DEF(), V.padStrip(c.s.tracks[a.t], a.pad).eq || {})[a.band], gen: (c, r) => { const x = padGen(c, r); return x ? Object.assign(x, { band: EQ_BANDS[rnd(r, 5)][0], value: rnd(r, 128) }) : null; },
    run: (c, a) => padOps(c.s, a.t, a.pad, st => { st.eq = eqSet(st.eq, a.band, a.value); }) },
  { id: 'pad.select', args: { pad: 'int', t: 'int' }, label: 'EDIT THE PAD', icon: 'hand', requires: ['desk.pad'], on: (c, a) => !!U.mix.sel && U.mix.sel.t === a.t && U.mix.sel.pad === a.pad, tip: (c, a) => 'Edit the insert of ' + V.padName(c.s.tracks[a.t], a.pad), gen: padGen,
    run: (c, a) => { V.selectTrack(a.t); U.mix.sel = { t: a.t, pad: a.pad }; U.mix.slot = 0; } },
  { id: 'pad.reset', args: { pad: 'int', t: 'int' }, writes: ['tracks.*.kit.*.strip'], label: 'RESET THE PAD STRIP', icon: 'init', when: (c, a) => okPad(c, a) && !!(c.s.tracks[a.t].kit[a.pad] || {}).strip, tip: (c, a) => 'Put ' + V.padName(c.s.tracks[a.t], a.pad) + "'s strip back as it came (it plays into the kit as ever)",
    gen: (c, r) => { const x = padGen(c, r); return x && c.s.tracks[x.t].kit[x.pad].strip ? x : null; }, run: (c, a) => [O.set(['tracks', a.t, 'kit', a.pad, 'strip'], undefined)] },
  // ---- the KEY of a COMPRESSOR or NOISE GATE (section 35), and a VOCODER's (section 37: the track it speaks with)
  { id: 'insert.key', args: { slot: 'int?', t: 'int?', value: 'int', pad: 'int?', g: 'int?' }, label: 'KEY', short: 'KEY', noIcon: 'a choice', when: (c, a) => V.insOwner(c, a) && V.hasKey(insAt(c, a)),
    tip: (c, a) => { const x = insAt(c, a) || {}; return !V.keyed(x) ? (x.key >= 0 ? 'Speaks with the voice of ' + V.keyText(c.s, x) : 'No key yet: pick the track that speaks through it')
      : (x.type || 'It') + ' listens to ' + (x.key >= 0 ? V.keyText(c.s, x) + ', ducking or opening with it' : 'its own track'); },
    get: (c, a) => V.keyIndex(c.s, a, insAt(c, a)), gen: (c, r) => { const x = insArgsGen(c, r); return x ? Object.assign(x, { value: rnd(r, V.keyChoices(c.s, x).length) }) : null; },
    run: (c, a) => { const ch = V.keyChoices(c.s, a)[clamp(a.value | 0, 0, V.keyChoices(c.s, a).length - 1)];
      return V.insOps(c.s, a, l => { l[a.slot] = Object.assign({}, l[a.slot], { key: ch.key, keyPad: ch.keyPad }); return l; }); } },
  { id: 'insert.keyHp', args: { slot: 'int?', t: 'int?', value: 'int', pad: 'int?', g: 'int?' }, label: 'KEY HIGH-PASS', short: 'KEY HP', noIcon: 'a bar', when: (c, a) => V.insOwner(c, a) && V.keyed(insAt(c, a)),
    tip: 'High-pass the key, so its low end does not pump the detector (0 off)', get: (c, a) => (insAt(c, a) || {}).keyHp || 0,
    gen: (c, r) => { const x = insArgsGen(c, r); return x ? Object.assign(x, { value: rnd(r, 128) }) : null; },
    run: (c, a) => V.insOps(c.s, a, l => { l[a.slot] = Object.assign({}, l[a.slot], { keyHp: clamp(Math.round(+a.value || 0), 0, 127) }); return l; }) },
  // ---- the master
  { id: 'mix.eqOn', args: {}, label: 'MASTER EQ ON', short: 'EQ', icon: 'power', on: c => ((c.s.mix || {}).eq || {}).on !== 0 && !!(c.s.mix || {}).eq, tip: 'The master EQ on or off', gen: () => ({}),
    run: c => { const e = (c.s.mix || {}).eq; return [O.set(['mix', 'eq'], Object.assign({}, EQ_DEF(), e || {}, { on: e && e.on !== 0 ? 0 : 1 }))]; } },
  { id: 'mix.eq', args: { band: 'str', value: 'int' }, label: 'MASTER EQ', noIcon: 'a bar', when: (c, a) => EQ_BANDS.some(b => b[0] === a.band), tip: (c, a) => 'Master ' + ((EQ_BANDS.find(b => b[0] === a.band) || [])[2] || 'EQ') + (a.band !== 'cut' ? ' (host parameter)' : ''),
    get: (c, a) => Object.assign({ cut: 0 }, EQ_DEF(), (c.s.mix || {}).eq || {})[a.band], gen: (c, r) => ({ band: EQ_BANDS[rnd(r, 5)][0], value: rnd(r, 128) }),
    run: (c, a) => { const e = eqSet((c.s.mix || {}).eq, a.band, a.value); return O.equal(e, (c.s.mix || {}).eq) ? [] : [O.set(['mix', 'eq'], e)]; } },
  { id: 'mix.mono', args: {}, label: 'MONO', short: 'MONO', noIcon: 'its label', on: () => !!M.monoMonitor, tip: () => M.monoMonitor ? 'Back to stereo' : 'Listen in mono (the song is not changed)', gen: () => ({}),
    run: () => { M.monoMonitor = !M.monoMonitor; Host.say(M.monoMonitor ? 'Listening in mono' : 'Stereo'); } },
  { id: 'mix.ab', args: { v: 'int' }, label: (c, a) => 'MIX ' + 'AB'[a.v | 0], short: (c, a) => 'AB'[a.v | 0], noIcon: 'its letter', when: (c, a) => a.v === 0 || a.v === 1, on: (c, a) => !!U.mix.ab && U.mix.ab.cur === a.v,
    tip: (c, a) => !U.mix.ab ? 'Keep this mix as A and try another as B' : U.mix.ab.cur === a.v ? 'You are hearing mix ' + 'AB'[a.v] : 'Hear mix ' + 'AB'[a.v] + ' (this one is kept as ' + 'AB'[U.mix.ab.cur] + ')',
    gen: (c, r) => ({ v: rnd(r, 2) }),
    run: (c, a) => {
      const now = mixOf(c.s);
      if (!U.mix.ab) { U.mix.ab = { cur: a.v, mixes: [now, clone(now)] }; Host.say('Mix ' + 'AB'[a.v] + ': both the same for now'); return []; }
      if (U.mix.ab.cur === a.v) return [];
      U.mix.ab.mixes[U.mix.ab.cur] = now; U.mix.ab.cur = a.v;
      Host.say('Mix ' + 'AB'[a.v]);
      return mixOps(c.s, U.mix.ab.mixes[a.v]);
    } },
  { id: 'mix.abForget', args: {}, label: 'FORGET A AND B', icon: 'del', when: () => !!U.mix.ab, tip: 'Keep the mix you hear, forget the other', gen: () => ({}), run: () => { U.mix.ab = null; } },
]);
// (a value command's binding for a get/run command, as the bars take it)
const bindRun = (id, args, extra) => Object.assign({ cmd: id, args, tip: C.tipOf(id, args), get: () => { const c = C.get(id); return c.get(C.ctx(), args); }, set: v => C.exec(id, Object.assign({}, args, { value: v })),
  dest: V.destFor ? V.destFor(id, args) : null }, extra);
V.bindRun = bindRun;

// ======================================================================= drawing: the strips
const short = s => String(s || '');
// a send bar with its PRE switch (lit: before the fader)
V.sendRow = (id, x, y, w, h, bind, preCmd, preArgs, col) => {
  K.slider(id, x, y, w - 13, h, Object.assign(bind, { inside: true, col }));
  K.button(id + 'p', x + w - 12, y, 12, h, { cmd: preCmd, args: preArgs, label: 'P', icon: null, font: 'small', col: 'amber', ink: 'ink' });
};
// a pad's strip: the pad (a click picks it for the insert panel), its insert, EQ, sends, pan, level, meter, M and S
V.padStripDraw = (t, p, x, y, w, h) => {
  const tr = M.song.tracks[t], st = V.padStrip(tr, p), col = G.TRACK[t % 8], sel = U.mix.sel && U.mix.sel.t === t && U.mix.sel.pad === p && U.track === t, A = { t, pad: p }, split = V.padSplit(tr, p);
  const off = V.padOff(tr, p);
  G.bevel(x, y, w, h, true, sel ? 'g13' : 'g11'); G.frame(x - 1, y - 1, w + 2, h + 2, sel ? 'ink' : 'g6');
  G.fill(x + 1, y + 1, w - 2, 16, col + 'd'); G.fill(x + 1, y + 1, 3, 16, col);
  K.elide('mx.pn' + t + '.' + p, x + 6, y + 9, w - 9, V.padShort(tr, p), off ? 'g6' : 'ink', 'small');
  K.region(x, y, w, 18, { id: 'mx.psel' + t + '.' + p, cursor: 'finger', cmd: 'pad.select', tip: V.padName(tr, p) + ' of ' + tr.name + (split ? ', on a strip of its own' : ', as it plays into the kit') + '. Click to edit its insert', click: () => C.exec('pad.select', A) });
  // its one insert, where a track's inserts are; the EQ, the level and the sends row for row with a track's (v-mix.js)
  const L = V.MIX_STRIP, stage = V.mixStage, bx = x + 2, bw = w - 4, eqOn = (st.eq || EQ_DEF()).on !== 0;
  let yy = y + L.TOP;
  stage('mx.pst.ins' + t + '.' + p, x + 1, yy, w - 2, 'INSERT'); yy += (L.compact ? 1 : 2) * L.CAP;
  const it = st.insert && st.insert.type !== 'OFF' ? st.insert : null, iy = yy;
  if (it) {
    G.fill(x + 2, iy, w - 4, 15, it.on === 0 ? 'g10' : V.insCol(it.type)); G.frame(x + 2, iy, w - 4, 15, sel ? 'white' : 'black');
    K.elide('mx.pil' + t + '.' + p, x + 5, iy + 8, w - 10, V.insShort(it.type, w - 10), it.on === 0 ? 'g6' : 'ink', 'small');
    K.region(x + 2, iy, w - 4, 15, { id: 'mx.pins' + t + '.' + p, cursor: 'finger', cmd: 'pad.select', tip: (D.INSERT_TIP[it.type] || it.type) + (V.keyed(it) && it.key >= 0 ? ', keyed by ' + V.keyText(M.song, it) : ''), click: () => C.exec('pad.select', A) });
  } else {
    const id = 'mx.pins' + t + '.' + p, hv = K.isHover(id);
    G.fill(x + 2, iy, w - 4, 15, hv ? 'plus' : 'g11'); G.icon('plus', x + w / 2 - 6, iy + 1, hv ? 'white' : 'g6');
    K.region(x + 2, iy, w - 4, 15, { id, cursor: 'finger', cmd: 'insert.add', tip: 'Add an insert to ' + V.padName(tr, p), click: () => { C.exec('pad.select', A); C.exec('insert.add', Object.assign({ type: 'TRANSIENT' }, A)); } });
  }
  yy += 3 * 17;
  stage('mx.pst.eq' + t + '.' + p, x + 1, yy, w - 2, 'EQ'); yy += L.CAP;
  K.button('mx.peq' + t + '.' + p, bx, yy, bw, L.BAR, { cmd: 'pad.eqOn', args: A, font: 'small', col: 'select', icon: null, label: 'EQ' }); yy += L.ROW;
  EQ_ORDER.forEach(([b, l]) => { K.slider('mx.pe' + b + t + '.' + p, bx, b === 'cut' ? yy - 1 : yy, bw, b === 'cut' ? L.BAR + 2 : L.BAR, bindRun('pad.eq', Object.assign({ band: b }, A), { label: l, inside: true, min: 0, max: 127, def: b === 'cut' ? 0 : EQ_DEF()[b], fmt: eqFmt(b), col: eqOn ? col : 'g6' })); yy += L.ROW; });
  yy += L.CAP + (L.compact ? 12 : 20) + V.BAR_GAP; // (a pad has no trim of its own: the kit's, on the drum track's strip)
  stage('mx.pst.lev' + t + '.' + p, x + 1, yy, w - 2, 'LEVEL'); yy += L.CAP;
  K.slider('mx.ppan' + t + '.' + p, bx, yy, bw, L.BAR, bindRun('pad.pan', A, { label: 'PAN', inside: true, min: -100, max: 100, def: 0, fmt: K.pan, col: 'g3' })); yy += L.ROW;
  K.slider('mx.plev' + t + '.' + p, bx, yy, bw, L.BAR, bindRun('pad.level', A, { label: 'LEV', inside: true, min: 0, max: 127, def: 100, col })); yy += L.ROW;
  K.meter(bx, yy, bw, 5, ((M.status && M.status.mix && M.status.mix.pads && M.status.mix.pads[t]) || [])[p] || 0, { segs: 12 }); yy += 5 + V.BAR_GAP;
  stage('mx.pst.snd' + t + '.' + p, x + 1, yy, w - 2, 'SENDS'); yy += L.CAP;
  for (let k = 0; k < 3; ++k) { V.sendRow('mx.ps' + k + '.' + t + '.' + p, bx, yy, bw, L.BAR, bindRun('pad.send', Object.assign({ k }, A), { label: SENDK(k), min: 0, max: 100, def: 0 }), 'pad.sendPre', Object.assign({ k }, A), SEND_COL[k]); yy += L.ROW; }
  const hb = (w - 9) / 2, my = y + h - 22 - L.CAP;
  K.button('mx.pm' + t + '.' + p, x + 3, my, hb, 18, { cmd: 'pad.mute', args: A, label: '', col: 'g4', ink: 'white', acc: 'rec' });
  K.button('mx.ps' + t + '.' + p, x + 6 + hb, my, hb, 18, { cmd: 'pad.solo', args: A, label: '', col: 'amber', ink: 'ink' });
  stage('mx.pst.out' + t + '.' + p, x + 1, y + h - L.CAP - 2, w - 2, w >= 70 ? 'TO ' + tr.name : tr.name);
};
// a GROUP's strip: its name (double-click renames), remove, its three inserts, EQ, sends, pan, level, meter, M and S
V.groupStripDraw = (g, x, y, w, h) => {
  const s = M.song, gr = groupOf(s, g), col = GROUP_COL[g % 2], sel = !!U.mix.sel && U.mix.sel.g === g, A = { g };
  G.bevel(x, y, w, h, true, sel ? 'g13' : 'face'); G.frame(x - 1, y - 1, w + 2, h + 2, sel ? 'ink' : 'g5');
  G.fill(x + 1, y + 1, w - 2, 16, col);
  K.elide('mx.gn' + g, x + 4, y + 9, w - 22, gr.name, 'ink', w >= 70 ? 'ui' : 'small');
  K.region(x, y, w - 16, 18, { id: 'mx.gsel' + g, cursor: 'finger', cmds: ['group.select', 'group.rename'], tip: gr.name + ', a group bus. Click to edit it, double-click to rename it', click: () => C.exec('group.select', A), dbl: () => C.exec('group.rename', A) });
  K.button('mx.grm' + g, x + w - 15, y + 3, 12, 12, { cmd: 'group.remove', args: A, label: '', icon: 'del', flat: true, face: col, iconSize: 12 });
  const n = s.tracks.filter(t => (t.out | 0) === g + 1).length;
  G.fill(x + 2, y + 19, w - 4, 14, 'g11');
  K.elide('mx.gin' + g, x + 4, y + 26, w - 8, n ? n + ' TRACK' + (n > 1 ? 'S' : '') + ' IN' : 'NO TRACKS YET', n ? 'g3' : 'g6', 'small');
  K.region(x + 2, y + 19, w - 4, 14, { id: 'mx.gint' + g, tip: n ? s.tracks.filter(t => (t.out | 0) === g + 1).map(t => t.name).join(', ') + ' go to ' + gr.name : 'Send a track here with OUT on its strip' });
  // the inserts, the EQ, its dynamics where a track's trim is, the level and the sends: row for row with a track's
  const L = V.MIX_STRIP, stage = V.mixStage, bx = x + 2, bw = w - 4, eqOn = (gr.eq || {}).on !== 0;
  let yy = y + L.TOP;
  stage('mx.gst.ins' + g, x + 1, yy, w - 2, 'INSERTS'); yy += (L.compact ? 1 : 2) * L.CAP;
  const list = gr.inserts || [], iy = yy;
  for (let k = 0; k < 3; ++k) {
    const it = list[k], sy = iy + k * 17, id = 'mx.gins' + g + '.' + k, on = sel && U.mix.slot === k;
    if (it) {
      G.fill(x + 2, sy, w - 4, 15, it.on === 0 ? 'g10' : V.insCol(it.type)); G.frame(x + 2, sy, w - 4, 15, on ? 'white' : 'black');
      K.elide(id + 'l', x + 5, sy + 8, w - 10, V.insShort(it.type, w - 10), it.on === 0 ? 'g6' : 'ink', 'small');
      K.region(x + 2, sy, w - 4, 15, { id, cursor: 'finger', cmd: 'mix.slot', tip: (D.INSERT_TIP[it.type] || it.type) + (V.keyed(it) && it.key >= 0 ? ', keyed by ' + V.keyText(s, it) : ''), click: () => C.exec('mix.slot', { g, slot: k }) });
    } else if (k === list.length) {
      const hv = K.isHover(id);
      G.fill(x + 2, sy, w - 4, 15, hv ? 'plus' : 'g11'); G.icon('plus', x + w / 2 - 6, sy + 1, hv ? 'white' : 'g6');
      K.region(x + 2, sy, w - 4, 15, { id, cursor: 'finger', cmd: 'insert.add', tip: 'Add an insert to ' + gr.name, click: () => { C.exec('group.select', A); C.exec('insert.add', { g, type: 'COMPRESSOR' }); } });
    } else G.fill(x + 2, sy, w - 4, 15, 'g12');
  }
  yy += 3 * 17;
  stage('mx.gst.eq' + g, x + 1, yy, w - 2, 'EQ'); yy += L.CAP;
  K.button('mx.geq' + g, bx, yy, bw, L.BAR, { cmd: 'group.eqOn', args: A, font: 'small', col: 'select', icon: null, label: 'EQ' }); yy += L.ROW;
  EQ_ORDER.forEach(([b, l]) => { K.slider('mx.ge' + b + g, bx, b === 'cut' ? yy - 1 : yy, bw, b === 'cut' ? L.BAR + 2 : L.BAR, bindRun('group.eq', Object.assign({ band: b }, A), { label: l, inside: true, min: 0, max: 127, def: b === 'cut' ? 0 : EQ_DEF()[b], fmt: eqFmt(b), col: eqOn ? col : 'g6' })); yy += L.ROW; });
  // its dynamics now (a bus compressor's reduction)
  const gs = ((M.status && M.status.mix && M.status.mix.groups) || [])[g] || {};
  stage('mx.gst.dyn' + g, x + 1, yy, w - 2, 'DYNAMICS'); yy += L.CAP;
  const dh = L.compact ? 12 : 20;
  G.well(bx, yy, bw, dh, 'well');
  if (gs.dyn > 0.05) G.fill(bx + 1, yy + 1, (bw - 2) * clamp(gs.dyn / 12, 0, 1), 2, 'amber');
  K.label('mx.gdy' + g, bx + 2, yy + dh / 2 + 1, bw - 4, gs.dyn > 0.05 ? '-' + gs.dyn.toFixed(1) + ' DB' : 'BUS', 'wellText', 'small');
  K.region(bx, yy, bw, dh, { id: 'mx.gdyn' + g, tip: 'What its dynamics take off now' }); yy += dh + V.BAR_GAP;
  stage('mx.gst.lev' + g, x + 1, yy, w - 2, 'LEVEL'); yy += L.CAP;
  K.slider('mx.gpan' + g, bx, yy, bw, L.BAR, C.bind('group.pan', A, { label: 'PAN', inside: true, col: 'g3' })); yy += L.ROW;
  K.slider('mx.glev' + g, bx, yy, bw, L.BAR, C.bind('group.level', A, { label: 'LEV', inside: true, col })); yy += L.ROW;
  K.meter(bx, yy, bw, 5, gs.peak || 0, { segs: 12 }); yy += 5 + V.BAR_GAP;
  stage('mx.gst.snd' + g, x + 1, yy, w - 2, 'SENDS'); yy += L.CAP;
  for (let k = 0; k < 3; ++k) { V.sendRow('mx.gs' + k + '.' + g, bx, yy, bw, L.BAR, C.bind('group.send', Object.assign({ k }, A), { label: SENDK(k) }), 'group.sendPre', Object.assign({ k }, A), SEND_COL[k]); yy += L.ROW; }
  const hb = (w - 9) / 2, my = y + h - 22 - L.CAP;
  K.button('mx.gm' + g, x + 3, my, hb, 18, { cmd: 'group.mute', args: A, label: '', col: 'g4', ink: 'white', acc: 'rec' });
  K.button('mx.gso' + g, x + 6 + hb, my, hb, 18, { cmd: 'group.solo', args: A, label: '', col: 'amber', ink: 'ink' });
  stage('mx.gst.out' + g, x + 1, y + h - L.CAP - 2, w - 2, w >= 70 ? 'TO MASTER' : 'MASTER');
};
// the KEY row of a keyed insert's editor: what it listens to, and the key's high-pass
V.keyRow = (A, it, x, y, w) => {
  const ch = V.keyChoices(M.song, A);
  if (!V.keyed(it)) { K.pick('mx.ikey', x, y, w, 16, Object.assign(bindRun('insert.key', A, { label: 'KEY', lw: 76, opts: ch.map(q => q.label), def: 0, menuW: 210 }), { short: v => (ch[v] || ch[0]).label })); return; } // (a VOCODER's)
  const half = Math.floor((w - 4) / 2);
  K.pick('mx.ikey', x, y, half, 16, Object.assign(bindRun('insert.key', A, { label: 'KEY', lw: 34, opts: ch.map(q => q.label), def: 0, menuW: 210 }), { short: v => (ch[v] || ch[0]).label }));
  K.slider('mx.ikhp', x + half + 4, y, w - half - 4, 16, bindRun('insert.keyHp', A, { label: 'KEY HP', lw: 50, vw: 46, min: 0, max: 127, def: 0, fmt: v => v > 0 ? Math.round(M.eqCutHz(v)) + ' HZ' : 'OFF', col: 'g3' }));
};
// the master's rows: its EQ, MONO, A/B, and the phase meter (the correlation, the mid and the side)
V.masterDesk = (x, y, w) => {
  const m = (M.song.mix || {}), on = !!m.eq && m.eq.on !== 0, bw = Math.floor((w - 34 - 4 * 3) / 4);
  K.button('mx.meq', x, y, 30, 16, { cmd: 'mix.eqOn', font: 'small', col: 'select', icon: null, label: 'EQ' });
  [['low', 'LO'], ['mid', 'MID'], ['high', 'HI'], ['cut', 'LC']].forEach(([b, l], j) => K.slider('mx.me' + b, x + 34 + j * (bw + 3), y, bw, 16, bindRun('mix.eq', { band: b }, { label: l, inside: true, min: 0, max: 127, def: b === 'cut' ? 0 : EQ_DEF()[b], fmt: b === 'cut' ? eqFmt(b) : v => { const d = Math.round(M.eqDb(v)); return (d > 0 ? '+' : '') + d; }, col: on ? 'g3' : 'g6' }))); // (whole dB: four bars in a row)
  const y2 = y + 20, st = (M.status && M.status.mix) || {};
  K.button('mx.monoL', x, y2, 44, 16, { cmd: 'mix.mono', font: 'small', col: 'amber', ink: 'ink', icon: null, label: 'MONO' });
  K.button('mx.abA', x + 48, y2, 20, 16, { cmd: 'mix.ab', args: { v: 0 }, font: 'small', col: 'select', icon: null, label: 'A' });
  K.button('mx.abB', x + 70, y2, 20, 16, { cmd: 'mix.ab', args: { v: 1 }, font: 'small', col: 'select', icon: null, label: 'B' });
  // the phase meter: -1 .. +1, the needle where the correlation is (red under 0: what a mono radio would lose)
  const px = x + 96, pw = w - 96 - 70, c = st.corr == null ? 1 : clamp(st.corr, -1, 1);
  G.well(px, y2, pw, 16, 'lcd');
  G.fill(px + pw / 2, y2 + 2, 1, 12, 'lcdDim');
  const nx = px + 2 + (pw - 6) * (c + 1) / 2;
  G.fill(nx, y2 + 2, 2, 12, c < 0 ? 'rec' : c < 0.3 ? 'amber' : 'play');
  K.label('mx.corrL', px + 3, y2 + 8, 12, '-', 'lcdDim', 'small'); K.label('mx.corrR', px + pw - 10, y2 + 8, 8, '+', 'lcdDim', 'small');
  K.region(px, y2, pw, 16, { id: 'mx.corr', tip: 'Phase correlation ' + (c >= 0 ? '+' : '') + c.toFixed(2) + '. +1 is mono, 0 wide, under 0 cancels in mono' });
  const ms = (st.mid != null && st.side != null && st.mid > -99) ? 'S' + Math.round(st.side - st.mid) : 'S --';
  G.well(px + pw + 4, y2, 66, 16, 'lcd');
  K.label('mx.msv', px + pw + 8, y2 + 8, 58, ms + ' DB', 'lcdText', 'small');
  K.region(px + pw + 4, y2, 66, 16, { id: 'mx.ms', tip: 'The side against the mid, dB: how wide the mix is (-20 narrow, -6 very wide)' });
};
})();
