# Measures every pitched zone of the sample library and writes its tuning into ui/samples.json as `tune`: the cents
# the recording sits above its `root` (the engine plays it that much lower). Run after make_library.py (it calls this).
#   python -I tools/tune_library.py UI_DIR [--report]
# How: past the attack (40 ms on, to the zone's end), a Hann-windowed, zero-padded FFT; the peaks of the first eight
# partials within 70 cents of where the root puts them, each a parabola's top; the pitch their strength-weighted
# median (a piano's: f0 and its stretch B fitted together); everything else by its period (period_cents). Zones that have
# no single pitch (bells, gongs, timpani, drums, percussion, found sounds) are left alone, and a measure that is far
# out (over 60 cents) is reported, not written.
import json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audio import read_wav

UNPITCHED_CATS = {'DRUM', 'PERC', 'FOUND'}
UNPITCHED = {'TUBULAR BELLS', 'CHURCH BELL', 'CHIMES', 'TIMPANI', 'ORCH HIT', 'GONG', 'WIND CHIMES', 'HAND BELL', 'BELL TREE',
             'STEEL DRUMS', 'REVERSE CYMBAL', 'BOWED METAL', 'DIDGE BARK', 'FLEXATONE', 'SIREN', 'TOY WHISTLE', 'BRAKE DRUM'}
# struck and plucked strings whose partials are stretched (by whole words: SWEEP PAD and TELEPHONE are not an EP, and
# an FM piano's partials are exact)
STRETCHED = ('PIANO', 'HONKY', 'HARPSICHORD', 'CLAVINET')
stretched_group = lambda g: any(w in STRETCHED for w in g.split()) and not g.startswith('FM ')
# struck bars and tines: their overtones are not harmonics, so their period is no pitch (it read a xylophone's attack
# 9.5 cents flat and BALAFON's zones +20 to +55, which sound -4 to +18); the ear takes the bar's fundamental, the
# strongest partial at the root or (for BALAFON, MARIMBA, KALIMBA and GLOCKENSPIEL, sounding an octave up) twice it.
# tools/pitch_check.cpp's `zones` measures them the same way.
MALLETS = {'BALAFON', 'MARIMBA', 'XYLOPHONE', 'VIBES', 'VIBRAPHONE', 'GLOCKENSPIEL', 'KALIMBA', 'CELESTA', 'MUSIC BOX'}
WRITE_CENTS = 3 # a zone measured further out than this is given a tune


def peak(mag, freqs, f, cents=70):
    lo, hi = f * 2 ** (-cents / 1200), f * 2 ** (cents / 1200)
    i0, i1 = np.searchsorted(freqs, lo), np.searchsorted(freqs, hi)
    if i1 - i0 < 3:
        return None, 0
    i = i0 + int(np.argmax(mag[i0:i1]))
    if i <= 0 or i >= len(mag) - 1:
        return None, 0
    a, b, c = np.log(mag[i - 1] + 1e-12), np.log(mag[i] + 1e-12), np.log(mag[i + 1] + 1e-12)
    den = a - 2 * b + c
    off = 0.5 * (a - c) / den if den else 0
    return freqs[i] + off * (freqs[1] - freqs[0]), mag[i]


def partials(seg, rate, f_root, K=8, B=0.0):
    """The first K partials' (k, cents from k x f_root x sqrt(1 + B k^2), amplitude) of seg, each a parabola's top in
    a window of 70 cents around where it should be."""
    seg = (seg - seg.mean()) * np.hanning(len(seg))
    n = 1 << int(np.ceil(np.log2(len(seg) * 8)))
    mag = np.abs(np.fft.rfft(seg, n))
    freqs = np.fft.rfftfreq(n, 1 / rate)
    out = []
    for k in range(1, K + 1):
        fk = f_root * k * math.sqrt(1 + B * k * k)
        if fk > rate / 2 * 0.9:
            break
        f, m = peak(mag, freqs, fk)
        if f:
            out.append((k, f, m))
    return out


def wmedian(vals):
    """The weighted median of (value, weight)."""
    vals = sorted(vals)
    half, acc = sum(w for _, w in vals) / 2, 0
    for v, w in vals:
        acc += w
        if acc >= half:
            return v
    return vals[-1][0]


def spectrum_cents(seg, rate, f_root, stretched):
    """The pitch of seg in cents from f_root, as the ear takes it: from its first eight partials, weighted by their
    strength (the median, so one odd partial does not pull it; a strong fundamental counts as it should).
    A stretched instrument (a piano: its partials sit sharp by sqrt(1 + B k^2)) is fitted for B and f0 together:
    f_k^2 / k^2 = f0^2 + f0^2 B k^2, a line in k^2, the partials weighted by their strength. None when the partials
    scatter (an ensemble out of tune with itself, an inharmonic sound): their weighted spread over 30 cents.
    (It was the first three harmonics, refused when they disagreed by 10 cents; an organ's ranks, a choir's voices and
    a piano's stretch were left untuned: CHURCH ORGAN's zones at 54 and 66 played 7 and 3 cents sharp, CHOIR AAH's at
    42 played 40 flat.)"""
    if len(seg) < rate * 0.05:
        return None
    if stretched:
        B = 0.0
        for _ in range(3): # find the partials where the stretch puts them, fit, again
            ps = partials(seg, rate, f_root, 10, B)
            if len(ps) < 3:
                break
            top = max(m for _, _, m in ps)
            ps = [(k, f, m) for k, f, m in ps if m > 0.1 * top]
            if len(ps) < 2:
                break
            x = np.array([k * k for k, _, _ in ps], dtype=float)
            y = np.array([(f / k) ** 2 for k, f, _ in ps])
            w = np.array([m for _, _, m in ps])
            A = np.vstack([np.ones_like(x), x]).T * w[:, None]
            sol, *_ = np.linalg.lstsq(A, y * w, rcond=None)
            if sol[0] <= 0:
                break
            f0 = math.sqrt(sol[0])
            B = max(0.0, min(0.002, sol[1] / sol[0]))
        else:
            return 1200 * math.log2(f0 / f_root)
        ps = partials(seg, rate, f_root, 1)
        return 1200 * math.log2(ps[0][1] / f_root) if ps else None
    ps = partials(seg, rate, f_root, 8)
    if not ps:
        return None
    top = max(m for _, _, m in ps)
    est = [(1200 * math.log2(f / k / f_root), m) for k, f, m in ps if m > 0.15 * top]
    med = wmedian(est)
    spread = wmedian([(abs(c - med), m) for c, m in est])
    if spread > 30:
        return None
    return med


def period_cents(seg, rate, f_root, frame=0.046, hop=0.01):
    """The pitch of seg in cents from f_root by its period, as the ear hears a sustained tone's pitch (and as the
    engine's pitch tests measure it): per frame, the difference function d(t) = sum (x[i] - x[i + t])^2 searched within
    70 cents of the root's period, a parabola at its least; the median over the frames that are periodic (d at the
    period under a third of its mean). None if too few are.
    A short period (under 64 samples) is measured on the segment band-limited up to four times the rate first: the
    parabola's top is biased by a cent or two when a period is a few dozen samples (KOTO at 88, 24 samples a period, read
    -2.8 cents; its partials, and the period at four times the rate, -4.5)."""
    if rate / f_root < 64:
        n = len(seg)
        seg = np.fft.irfft(np.fft.rfft(seg), n * 4) * 4
        rate *= 4
    W = int(frame * rate)
    P = rate / f_root
    lo, hi = int(P * 2 ** (-70 / 1200)) - 1, int(P * 2 ** (70 / 1200)) + 2
    if len(seg) < W + hi + 2 or lo < 2:
        return None
    H = max(1, int(hop * rate))
    vals = []
    for s0 in range(0, len(seg) - W - hi - 1, H):
        x = seg[s0:s0 + W]
        e = float(np.dot(x, x))
        if e < 1e-9:
            continue
        taus = np.arange(lo - 1, hi + 2)
        d = np.array([float(np.sum((x - seg[s0 + t:s0 + t + W]) ** 2)) for t in taus])
        i = int(np.argmin(d[1:-1])) + 1
        if d[i] > 2 * e / 3: # (2e is the difference of two unrelated signals: a third of it is no period)
            continue
        den = d[i - 1] - 2 * d[i] + d[i + 1]
        off = 0.5 * (d[i - 1] - d[i + 1]) / den if den > 0 else 0
        vals.append(1200 * math.log2(rate / (taus[i] + off) / f_root))
    if len(vals) < 5:
        return None
    return float(np.median(vals))


def measure(d, z):
    """A zone's tuning as it plays: from 40 ms on, a second of it (its loop repeated if it is shorter): by its period;
    a stretched instrument (a piano) by its fundamental, its partials' stretch fitted (its period follows the stretched
    partials and reads sharp: the ear hears a piano by its fundamental and its low partials)."""
    rate, f_root = z['rate'], 440 * 2 ** ((z['root'] - 69) / 12)
    seg = d[int(0.04 * rate):]
    if z['loop'] and z['loop'][1] - z['loop'][0] > 8 and len(seg) < rate:
        lp = d[z['loop'][0]:z['loop'][1]]
        seg = np.concatenate([seg, np.tile(lp, int(np.ceil(rate / len(lp))))])
    seg = seg[:int(rate * 1.0)]
    if stretched_group(z['group']):
        return spectrum_cents(seg, rate, f_root, True)
    if z['group'] in MALLETS:
        return fundamental_cents(seg, rate, f_root)
    c = period_cents(seg, rate, f_root)
    # no periodic frames (an organ's ranks beating against each other: PERC ORGAN at 75): its partials' median
    return c if c is not None else spectrum_cents(seg, rate, f_root, False)


def fundamental_cents(seg, rate, f_root):
    """A struck bar's or tine's pitch: the stronger of the partials at the root and at twice it (the bar's fundamental),
    in cents from where the root puts it."""
    ps = partials(seg, rate, f_root, 2)
    if not ps:
        return None
    k, f, _ = max(ps, key=lambda p: p[2])
    return 1200 * math.log2(f / k / f_root)


def tune(ui, report=False):
    meta = json.load(open(os.path.join(ui, 'samples.json')))
    x, _ = read_wav(os.path.join(ui, 'samples.wav'))
    x = np.asarray(x, dtype=np.float64)
    done, odd, rows, moved = 0, [], [], []
    for z in meta:
        was = z.pop('tune', 0) or 0
        # (the kits' zones are all DRUM; a test of the group's first word for the kits' names, STD, JAZZ, ORCH ..., left
        # JAZZ GUITAR untuned: its zone at 52 played 7.7 cents sharp)
        if z['cat'] in UNPITCHED_CATS or z['group'] in UNPITCHED:
            continue
        c = measure(x[z['offset']:z['offset'] + z['len']], z)
        if c is None:
            continue
        rows.append((abs(c), z['group'], z['root'], round(c, 1)))
        if abs(c) > 60:
            odd.append((z['group'], z['root'], round(c, 1)))
        elif abs(c) >= WRITE_CENTS:
            z['tune'] = round(c, 1)
            done += 1
        now = z.get('tune', 0) or 0
        if abs(now - was) > 3:
            moved.append((z['group'], z['root'], was, now))
    with open(os.path.join(ui, 'samples.json'), 'w') as f:
        f.write('[\n' + ',\n'.join(json.dumps(m, separators=(',', ':')) for m in meta) + '\n]\n')
    rows.sort(reverse=True)
    print('tuning: %d zones measured, %d given a tune (%d..60 cents), %d left alone (measure over 60 cents)' % (len(rows), done, WRITE_CENTS, len(odd)))
    for r in rows[:12 if not report else len(rows)]:
        print('   %-16s root %3d  %+6.1f cents' % (r[1], r[2], r[3]))
    for o in odd:
        print('   left alone: %-16s root %3d  %+.1f' % o)
    print('%d zones whose tune moved by more than 3 cents:' % len(moved))
    for g, r, a, b in moved:
        print('   %-16s root %3d  %+6.1f -> %+6.1f cents' % (g, r, a, b))


if __name__ == '__main__':
    tune(sys.argv[1], '--report' in sys.argv)
