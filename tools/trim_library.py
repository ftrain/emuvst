# Trims the STELLATE 88 sample library to the machine's 16 MB sample + wavetable ROM (16,777,216 bytes: two bytes a
# sample frame of ui/samples.wav, plus ui/tables.wav as stored). Run it after tools/make_library.py (and its
# tools/tune_library.py pass) and after tools/make_tables.py, which reads single cycles out of the untrimmed library:
#
#   python3 -I tools/trim_library.py UI_DIR [--dry]
#
# It rewrites ui/samples.json + ui/samples.wav in place, in the same formats. It is idempotent: a second run changes
# nothing. What it does, all of it from the lists below (each with its reason):
#   DROP   whole instruments: near duplicates of a kept one (the preset that used it is re-pointed in tools/make_presets.js)
#          and the second hits and spare parts of the drum kits that no kit plays;
#   ZONES  fewer zones in a multisample: the kept roots chosen so the widest stretch between them is smallest, the key
#          ranges re-split at the midpoints (a 1988 ROM spreads a sample over five to eight keys each way);
#   RR     drop round robins (the velocity layers stay);
#   CAP    a shorter sample: a decaying sound (piano, pluck, mallet) is cut and its tail loop rebuilt the way
#          make_library.py made it (the same loop length, a whole number of periods, crossfaded); a sustained sound
#          keeps its exact loop and loses part of the body before it (spliced at the best matching phase); a one-shot
#          is cut and faded.
# Samples shared by several groups (the kits' common hats, rims, cymbals) stay shared. Needs numpy.
import json, math, os, sys, itertools
import numpy as np

UI = sys.argv[1]
DRY = '--dry' in sys.argv
ROM = 16 * 1024 * 1024

# ------------------------------------------------------------------ what goes, and why
DROP = {
    # near duplicates (the kept one named; the preset of the same name now plays it)
    'BRIGHT PIANO': 'a near duplicate of GRAND PIANO (the BRIGHT PIANO preset plays GRAND PIANO, filter open)',
    'PIANO': 'one-zone Steinway C4, a near duplicate of GRAND PIANO (no preset played it)',
    'FM PIANO': 'one-zone TX81Z piano, a near duplicate of FM EP (no preset played it)',
    'PERC ORGAN': 'a near duplicate of DRAWBAR ORGAN (the PERC ORGAN preset plays it)',
    'BANDONEON': 'a near duplicate of ACCORDION (the BANDONEON preset plays it)',
    'VIBES': 'one-zone vibraphone, a near duplicate of VIBRAPHONE (the VIBES preset already played VIBRAPHONE)',
    'CHIMES': 'one-zone tubular bell, a near duplicate of TUBULAR BELLS (no preset played it)',
    'HAND CHIMES': 'six zones of struck bells, close to TUBULAR BELLS and HAND BELL (no preset played it)',
    'TWELVE STRING': 'a near duplicate of STEEL GUITAR (the TWELVE STRING preset plays it)',
    'UKULELE': 'a near duplicate of NYLON GUITAR and MANDOLIN (the UKULELE preset plays NYLON GUITAR)',
    'FUNK GUITAR': 'a near duplicate of CLEAN GUITAR (the WAH GUITAR preset plays CLEAN GUITAR)',
    'CRUNCH GUITAR': 'between CLEAN GUITAR and DIST GUITAR (the CRUNCH GUITAR preset drives CLEAN GUITAR harder)',
    'CONTRABASS': 'a near duplicate of CELLO and UPRIGHT BASS (the CONTRABASS preset plays CELLO)',
    'SYNTH BASS 2': 'a sampled synth bass on a synth that makes its own (no preset played it)',
    'SYNTH BASS 3': 'a sampled synth bass on a synth that makes its own (no preset played it)',
    'POLYSYNTH': 'a sampled polysynth on a synth that makes its own (no preset played it)',
    'SYNTH VOX': 'close to SPACE VOICE and CHOIR AAH (no preset played it)',
    'SOLO VOX': 'close to SPACE VOICE, and the VOICE operator sings solo lines (no preset played it)',
    'SOPRANO SAX': 'close to ALTO SAX (no preset played it)',
    'PICCOLO': 'FLUTE up an octave (no preset played it)',
    'BASSOON': 'close to the low OBOE and CLARINET (no preset played it)',
    'OCARINA': 'close to RECORDER and PAN FLUTE (no preset played it)',
    'BAGPIPE': 'close to SHENAI (no preset played it)',
    'CLASH CYMBAL': 'a third crash beside CYMBAL and the kits\' crash (nothing played it)',
}
# the drum kits: every kit keeps the parts a kit plays (KICK SNARE RIM CLAP HAT OPEN HAT TOM MID RIDE COWBELL);
# their second kick and snare are near duplicates of the first; the ride bells, the unshared toms and pedal hats and
# ORCH's own crash were in no kit. The kits' shared crash, pedal hat, low and high toms and tambourine stay.
KITS = 'STD ROOM POWER ELEC 808 JAZZ BRUSH ORCH'.split()
for k in KITS:
    DROP[k + ' KICK 2'] = 'a second kick, a near duplicate of ' + k + ' KICK (in no kit)'
    DROP[k + ' SNARE 2'] = 'a second snare, a near duplicate of ' + k + ' SNARE (in no kit)'
    DROP[k + ' RIDE BELL'] = 'in no kit; the RIDE stays'
for k in ['POWER', 'ELEC', '808', 'ORCH']:  # their own toms (STD ROOM JAZZ BRUSH share one set, which stays)
    DROP[k + ' TOM LO'] = 'in no kit; ' + k + ' TOM MID stays'
    DROP[k + ' TOM HI'] = 'in no kit; ' + k + ' TOM MID stays'
for k in ['808', 'ORCH']:
    DROP[k + ' PEDAL HAT'] = 'in no kit; ' + k + ' HAT stays'
DROP['ORCH CRASH'] = 'in no kit; the kits\' shared crash and CYMBAL stay'

# fewer zones: group -> zones a layer keeps
ZONES = {
    'GRAND PIANO': 5, 'UPRIGHT PIANO': 4, 'FELT PIANO': 4, 'HONKY TONK': 3,
    'TINE EP': 4, 'FM EP': 3, 'HARPSICHORD': 3, 'CLAVINET': 3, 'CELESTA': 3,
    'DRAWBAR ORGAN': 4, 'ROCK ORGAN': 3, 'CHURCH ORGAN': 4, 'REED ORGAN': 3, 'ACCORDION': 3,
    'VIBRAPHONE': 3, 'XYLOPHONE': 3, 'TUBULAR BELLS': 3, 'MUSIC BOX': 3, 'DULCIMER': 3, 'STEEL DRUMS': 3,
    'CHURCH BELL': 3, 'BALAFON': 4,
    'NYLON GUITAR': 4, 'STEEL GUITAR': 4, 'CLEAN GUITAR': 4, 'JAZZ GUITAR': 3, 'DIST GUITAR': 4, 'MUTED GUITAR': 3,
    'SITAR': 3, 'BANJO': 3, 'SHAMISEN': 3, 'KOTO': 3, 'MANDOLIN': 3,
    'UPRIGHT BASS': 4, 'FINGER BASS': 4, 'PICK BASS': 3, 'FRETLESS BASS': 3, 'SLAP BASS': 3,
    'STRINGS': 4, 'SLOW STRINGS': 4, 'TREMOLO STRINGS': 3, 'PIZZICATO': 3, 'VIOLIN': 4, 'CELLO': 3, 'FIDDLE': 3,
    'ORCH HIT': 3, 'TIMPANI': 3,
    'TRUMPET': 4, 'MUTED TRUMPET': 3, 'TROMBONE': 3, 'TUBA': 3, 'FRENCH HORN': 3, 'BRASS SECTION': 4, 'SYNTH BRASS': 3,
    'ALTO SAX': 3, 'BARITONE SAX': 3, 'TENOR SAX': 4, 'FLUTE': 4, 'CLARINET': 3, 'OBOE': 3, 'RECORDER': 3,
    'PAN FLUTE': 3, 'SHAKUHACHI': 3, 'WHISTLE': 3, 'SHENAI': 3,
    'CHOIR AAH': 4, 'VOICE OOH': 4,
    'WARM PAD': 3, 'HALO PAD': 3, 'SWEEP PAD': 3, 'FANTASIA': 3, 'BOWED GLASS': 3, 'SPACE VOICE': 3, 'CRYSTAL': 3,
}
# round robins dropped (velocity layers kept): the hand drums; the kit's KICK, SNARE and HAT CLOSED keep theirs
RR = {'CONGA': 1, 'FRAME DRUM': 1}
# shorter samples, seconds (the loop or the fade rebuilt as the header says)
CAP = {
    'GRAND PIANO': 1.0, 'UPRIGHT PIANO': 1.0, 'FELT PIANO': 1.0, 'HONKY TONK': 0.8,
    'TINE EP': 0.8, 'FM EP': 0.7, 'HARPSICHORD': 0.6, 'CLAVINET': 0.6, 'CELESTA': 0.7,
    'VIBRAPHONE': 0.9, 'XYLOPHONE': 0.5, 'TUBULAR BELLS': 1.2, 'MUSIC BOX': 0.7, 'DULCIMER': 0.7, 'STEEL DRUMS': 0.6,
    'CHURCH BELL': 1.0, 'BALAFON': 0.7, 'CRYSTAL': 0.6,
    'NYLON GUITAR': 0.8, 'STEEL GUITAR': 0.8, 'CLEAN GUITAR': 0.8, 'JAZZ GUITAR': 0.8, 'DIST GUITAR': 0.7,
    'SITAR': 0.8, 'BANJO': 0.6, 'SHAMISEN': 0.6, 'KOTO': 1.0, 'MANDOLIN': 0.6,
    # (KOTO keeps its first second: its tail loop any sooner and the 54 zone's pitch drifts 4 cents, which s88tune hears)
    'UPRIGHT BASS': 0.6, 'FINGER BASS': 0.6, 'PICK BASS': 0.6, 'FRETLESS BASS': 0.6, 'SLAP BASS': 0.6,
    'TIMPANI': 0.8,
    # the long one-zone VCSL sounds: a sustain keeps its half-second loop, a shot fades sooner
    'HARMONICA': 1.0, 'ORGAN': 1.0, 'DIDGERIDOO': 1.2, 'WINE GLASS': 1.2, 'OCEAN DRUM': 1.2, 'BOWED METAL': 1.2,
    'BELL TREE': 1.5, 'WIND CHIMES': 1.2, 'HAND BELL': 1.0, 'STD CRASH': 1.5,  # (STD CRASH: the crash all the kits share)
}

# ------------------------------------------------------------------ audio
def read_pcm(path):
    b = open(path, 'rb').read()
    o, fmt, data = 12, None, None
    while o + 8 <= len(b):
        cid, sz = b[o:o + 4], int.from_bytes(b[o + 4:o + 8], 'little')
        if cid == b'fmt ':
            fmt = b[o + 8:o + 24]
        elif cid == b'data':
            data = b[o + 8:o + 8 + sz]
        o += 8 + sz + (sz & 1)
    rate = int.from_bytes(fmt[4:8], 'little')
    assert int.from_bytes(fmt[0:2], 'little') == 1 and int.from_bytes(fmt[2:4], 'little') == 1 and int.from_bytes(fmt[14:16], 'little') == 16
    return np.frombuffer(data, dtype='<i2').copy(), rate


def write_pcm(path, x, rate):
    x = np.asarray(x, dtype='<i2')
    n = len(x) * 2
    with open(path, 'wb') as f:
        f.write(b'RIFF' + (36 + n).to_bytes(4, 'little') + b'WAVE')
        f.write(b'fmt ' + (16).to_bytes(4, 'little') + (1).to_bytes(2, 'little') + (1).to_bytes(2, 'little') +
                rate.to_bytes(4, 'little') + (rate * 2).to_bytes(4, 'little') + (2).to_bytes(2, 'little') + (16).to_bytes(2, 'little'))
        f.write(b'data' + n.to_bytes(4, 'little'))
        f.write(x.tobytes())


def to16(y):
    return np.clip(np.round(np.asarray(y) * 32768), -32768, 32767).astype('<i2')


def hz(note):
    return 440.0 * 2 ** ((note - 69) / 12)


def xfade_loop(y, L):
    """make_library.py's loop: the end crossfaded (raised cosine, half the loop) into what precedes the loop start."""
    n = len(y)
    s = n - L
    xf = min(L // 2, s)
    y = y.copy()
    if xf > 0:
        a = 0.5 - 0.5 * np.cos(np.pi * np.arange(xf) / xf)
        y[n - xf:] = y[n - xf:] * (1 - a) + y[s - xf:s] * a
    return y, [s, n]


def fade_out(y, n):
    n = int(min(n, len(y)))
    y = y.copy()
    if n > 0:
        y[len(y) - n:] *= np.linspace(1, 0, n) ** 2
    return y


def cut(z, y, secs):
    """z's sample y (float) cut to `secs` -> (y, loop)."""
    n = int(round(secs * z['rate']))
    lp = z['loop']
    if n >= len(y):
        return y, lp
    if not lp:  # a one-shot: cut and faded
        return fade_out(y[:n], max(64, int(0.06 * z['rate']), n // 8)), None
    a, b = lp
    assert b == len(y), (z['name'], lp, len(y))
    L = b - a
    if z['mode'] == 'sus':
        # keep the loop exactly; splice the body before it at the phase that best matches the loop start
        per = max(2, int(round(z['rate'] / hz(z['root']))))
        p0 = n - L
        W = min(2 * per, 512)
        xf = min(int(0.01 * z['rate']), p0 // 2)
        ref = y[a - W:a]
        best, bp = -1e18, p0
        for p in range(max(W + xf, p0 - per), min(a, p0) + 1):  # (never longer than asked: a rerun leaves it)
            c = float(np.dot(y[p - W:p], ref))
            if c > best:
                best, bp = c, p
        w = 0.5 - 0.5 * np.cos(np.pi * np.arange(xf) / xf) if xf else np.zeros(0)
        head = y[:bp].copy()
        if xf:
            head[bp - xf:] = head[bp - xf:] * (1 - w) + y[a - xf:a] * w
        return np.concatenate([head, y[a:b]]), [bp, bp + L]
    # a decaying sound: the tail loop rebuilt over the new end, the same length (a whole number of periods)
    return xfade_loop(y[:n], L)


def pick_zones(layer, k):
    """The k zones of a layer (sorted by root) that leave the widest stretch between kept roots smallest."""
    roots = [z['root'] for z in layer]
    lo, hi = roots[0], roots[-1]
    best = None
    for idx in itertools.combinations(range(len(layer)), k):
        rs = [roots[i] for i in idx]
        gaps = [rs[0] - lo, hi - rs[-1]] + [(b - a) / 2 for a, b in zip(rs, rs[1:])]
        score = (max(gaps), sum(g * g for g in gaps))
        if best is None or score < best[0]:
            best = (score, idx)
    return [layer[i] for i in best[1]]


# ------------------------------------------------------------------ the trim
def main():
    meta = json.load(open(os.path.join(UI, 'samples.json')))
    pcm, wav_rate = read_pcm(os.path.join(UI, 'samples.wav'))
    tables_bytes = 0
    tw = os.path.join(UI, 'tables.wav')
    if os.path.exists(tw):
        tables_bytes = len(read_pcm(tw)[0]) * 2
    owners = {}
    for m in meta:
        owners.setdefault((m['offset'], m['len']), set()).add(m['group'])
    before = (len(meta), len({m['group'] for m in meta}), len(pcm))

    keep = [m for m in meta if m['group'] not in DROP]
    groups = {}
    for m in keep:
        groups.setdefault(m['group'], []).append(m)
    out_meta = []
    for g, zs in groups.items():
        if g in RR:
            zs = [z for z in zs if z['rr'] <= RR[g]]
        if g in ZONES:
            kept = []
            for vr in sorted({(z['vel'], z['rr']) for z in zs}):
                layer = sorted([z for z in zs if (z['vel'], z['rr']) == vr], key=lambda z: z['root'])
                if len(layer) > ZONES[g]:
                    layer = [dict(z) for z in pick_zones(layer, ZONES[g])]
                    for i, z in enumerate(layer):
                        z['lo'] = 0 if i == 0 else layer[i - 1]['hi'] + 1
                        z['hi'] = 127 if i == len(layer) - 1 else (z['root'] + layer[i + 1]['root']) // 2
                kept += layer
            zs = sorted(kept, key=lambda z: zs.index(next(x for x in zs if x['offset'] == z['offset'] and x['len'] == z['len'])))
        out_meta += zs

    # the data: each kept region once (shared regions stay shared), cut where CAP says
    new_data, new_at, pos = [], {}, 0
    out = []
    for z in out_meta:
        key = (z['offset'], z['len'])
        z = dict(z)
        if key not in new_at:
            raw = pcm[z['offset']:z['offset'] + z['len']]
            lp = z.get('loop')
            g = next((o for o in sorted(owners[key]) if o in CAP), z['group'])  # a shared region: any owner's CAP
            if g in CAP and z['len'] > CAP[g] * z['rate'] + 1:
                mode = 'tail' if (lp and g in TAIL) else ('sus' if lp else 'shot')
                y, lp2 = cut(dict(z, mode=mode), raw.astype(np.float64) / 32768, CAP[g])
                raw = to16(y)
                new_at[key] = (pos, len(raw), lp2)
            else:
                new_at[key] = (pos, len(raw), lp)
            new_data.append(raw)
            pos += len(raw)
        off, n, lp = new_at[key]
        z['offset'], z['len'] = off, n
        if 'loop' in z:
            z['loop'] = lp
        out.append(z)
    data = np.concatenate(new_data) if new_data else np.zeros(0, dtype='<i2')

    # checks: offsets, lengths and loops inside the data; every layer covers 0..127
    for z in out:
        assert 0 <= z['offset'] and z['offset'] + z['len'] <= len(data) and z['len'] >= 16, z
        if z.get('loop'):
            assert 0 <= z['loop'][0] < z['loop'][1] <= z['len'], z
    for g in {z['group'] for z in out}:
        zs = [z for z in out if z['group'] == g]
        for vr in {(z['vel'], z['rr']) for z in zs}:
            layer = sorted([z for z in zs if (z['vel'], z['rr']) == vr], key=lambda z: z['lo'])
            assert layer[0]['lo'] == 0 and layer[-1]['hi'] == 127 and all(a['hi'] + 1 == b['lo'] for a, b in zip(layer, layer[1:])), g

    after = (len(out), len({z['group'] for z in out}), len(data))
    for lab, (e, gr, fr) in (('before', before), ('after', after)):
        tot = fr * 2 + tables_bytes
        print(f'{lab:6s} {e:4d} entries {gr:3d} groups  samples {fr * 2:>10,d} B  tables {tables_bytes:>8,d} B  '
              f'ROM {tot:>10,d} B = {tot / 2 ** 20:6.2f} MB ({tot / ROM * 100:5.1f}% of 16 MB)')
    if after[2] * 2 + tables_bytes > ROM:
        sys.exit('over the 16 MB ROM')
    if not DRY:
        write_pcm(os.path.join(UI, 'samples.wav'), data, wav_rate)
        with open(os.path.join(UI, 'samples.json'), 'w') as f:
            f.write('[\n' + ',\n'.join(json.dumps(m, separators=(',', ':')) for m in out) + '\n]\n')


# decaying (tail-looped) instruments, as tools/make_library.py made them ('tail' mode); every other looped zone is a sustain
TAIL = {'GRAND PIANO', 'BRIGHT PIANO', 'HONKY TONK', 'TINE EP', 'FM EP', 'HARPSICHORD', 'CLAVINET', 'CELESTA', 'VIBRAPHONE',
        'TUBULAR BELLS', 'MUSIC BOX', 'DULCIMER', 'STEEL DRUMS', 'CHURCH BELL', 'NYLON GUITAR', 'STEEL GUITAR', 'FUNK GUITAR',
        'TWELVE STRING', 'SITAR', 'BANJO', 'SHAMISEN', 'KOTO', 'MANDOLIN', 'UKULELE', 'UPRIGHT BASS', 'FINGER BASS',
        'PICK BASS', 'FRETLESS BASS', 'SLAP BASS', 'CRYSTAL', 'UPRIGHT PIANO', 'CLEAN GUITAR', 'JAZZ GUITAR', 'DIST GUITAR',
        'FELT PIANO', 'HAND CHIMES'}

main()
