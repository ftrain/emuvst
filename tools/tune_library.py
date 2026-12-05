# Measures every pitched zone of the sample library and writes its tuning into ui/samples.json as `tune`: the cents
# the recording sits above its `root` (the engine plays it that much lower). Run after make_library.py (it calls this).
#   python -I tools/tune_library.py UI_DIR [--report]
# How: past the attack (40 ms on; for a looped zone, the loop tiled), a Hann-windowed, zero-padded FFT; the peaks of
# the first harmonics within 70 cents of where the root puts them, each a parabola's top; the fundamental from them,
# weighted by their strength, where they agree (a piano's partials are stretched: its fundamental alone); the attack's
# and the loop's averaged. Zones that have
# no single pitch (bells, gongs, timpani, drums, percussion, found sounds) are left alone, and a measure that is far
# out (over 60 cents) is reported, not written.
import json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audio import read_wav

UNPITCHED_CATS = {'DRUM', 'PERC', 'FOUND'}
UNPITCHED = {'TUBULAR BELLS', 'CHURCH BELL', 'CHIMES', 'TIMPANI', 'ORCH HIT', 'GONG', 'WIND CHIMES', 'HAND BELL', 'BELL TREE',
             'STEEL DRUMS', 'REVERSE CYMBAL', 'BOWED METAL', 'DIDGE BARK', 'FLEXATONE', 'SIREN', 'TOY WHISTLE', 'BRAKE DRUM'}
STRETCHED = ('PIANO', 'HONKY', 'HARPSICHORD', 'CLAVINET', 'EP')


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


def spectrum_cents(seg, rate, f_root, ks):
    """The pitch of seg in cents from f_root, from its first harmonics; None where the harmonics disagree (an ensemble,
    an inharmonic partial) by more than 10 cents."""
    if len(seg) < rate * 0.05:
        return None
    seg = (seg - seg.mean()) * np.hanning(len(seg))
    n = 1 << int(np.ceil(np.log2(len(seg) * 8)))
    mag = np.abs(np.fft.rfft(seg, n))
    freqs = np.fft.rfftfreq(n, 1 / rate)
    est = []
    for k in ks:
        if f_root * k > rate / 2 * 0.9:
            break
        f, m = peak(mag, freqs, f_root * k)
        if f:
            est.append((1200 * math.log2(f / k / f_root), m))
    if not est:
        return None
    top = max(m for _, m in est)
    est = [(c, m) for c, m in est if m > 0.15 * top]
    if max(c for c, _ in est) - min(c for c, _ in est) > 10:
        return None
    return sum(c * m for c, m in est) / sum(m for _, m in est)


def measure(d, z):
    """A zone's tuning: the attack's (40 to 300 ms) and, for a looped zone, the loop's, averaged."""
    rate, f_root = z['rate'], 440 * 2 ** ((z['root'] - 69) / 12)
    ks = (1,) if any(s in z['group'] for s in STRETCHED) else (1, 2, 3)
    parts = [spectrum_cents(d[int(0.04 * rate):int(0.3 * rate)], rate, f_root, ks)]
    if z['loop'] and z['loop'][1] - z['loop'][0] > rate / 40:
        seg = d[z['loop'][0]:z['loop'][1]]
        parts.append(spectrum_cents(np.tile(seg, max(1, int(np.ceil(rate * 0.5 / len(seg))))), rate, f_root, ks))
    parts = [p for p in parts if p is not None]
    return sum(parts) / len(parts) if parts else None


def tune(ui, report=False):
    meta = json.load(open(os.path.join(ui, 'samples.json')))
    x, _ = read_wav(os.path.join(ui, 'samples.wav'))
    x = np.asarray(x, dtype=np.float64)
    done, odd, rows = 0, [], []
    for z in meta:
        z.pop('tune', None)
        if z['cat'] in UNPITCHED_CATS or z['group'] in UNPITCHED or z['group'].split(' ')[0] in ('STD', 'ROOM', 'POWER', 'ELEC', '808', 'JAZZ', 'BRUSH', 'ORCH'):
            continue
        c = measure(x[z['offset']:z['offset'] + z['len']], z)
        if c is None:
            continue
        rows.append((abs(c), z['group'], z['root'], round(c, 1)))
        if abs(c) > 60:
            odd.append((z['group'], z['root'], round(c, 1)))
        elif abs(c) >= 3:
            z['tune'] = round(c, 1)
            done += 1
    with open(os.path.join(ui, 'samples.json'), 'w') as f:
        f.write('[\n' + ',\n'.join(json.dumps(m, separators=(',', ':')) for m in meta) + '\n]\n')
    rows.sort(reverse=True)
    print('tuning: %d zones measured, %d given a tune (3..60 cents), %d left alone (measure over 60 cents)' % (len(rows), done, len(odd)))
    for r in rows[:12 if not report else len(rows)]:
        print('   %-16s root %3d  %+6.1f cents' % (r[1], r[2], r[3]))
    for o in odd:
        print('   left alone: %-16s root %3d  %+.1f' % o)


if __name__ == '__main__':
    tune(sys.argv[1], '--report' in sys.argv)
