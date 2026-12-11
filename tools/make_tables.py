# Builds the STELLATE 88 wavetable ROM: ui/tables.json [{name, cat, frames, offset}] + ui/tables.wav
# (16-bit mono, frames of 256 points, a set of 1..64 frames; `offset` in frames: the set starts at sample offset * 256, as ui/model.js and src/stellate88/Tables.cpp read it).
# A cube carries `dims` [nx, ny, nz] (nx * ny * nz = frames; frame (x, y, z) is frames[x + nx * (y + ny * z)]): the
# TABLE operator reads it at a point by trilinear interpolation. A set without dims is a row: [frames, 1, 1].
#
#   python3 -I tools/make_tables.py UI_DIR
#
# Synthesised sets (additive, sync, PWM, FM, early-wavetable digital, phase-distortion resonance, folding, noise) and
# single cycles taken from the sample library (ui/samples.json + ui/samples.wav): each sampled frame is
# the average of four periods at a moment of a note, read pitch-synchronously, kept to its first 64
# harmonics (no aliasing when played up the keyboard) and turned so its fundamental starts at phase 0,
# so neighbouring frames crossfade without cancelling. Every frame: no DC, peak 0.95.
# Run it on the full library, before tools/trim_library.py: some sets read instruments the ROM trim drops (BANDONEON,
# PERC ORGAN, SOPRANO SAX, ...). The tables are in the 16 MB ROM as stored (all 58 sets: about 0.3 MB).
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audio import read_wav, write_wav, resample

UI = sys.argv[1]
N = 256
H = 64  # harmonics kept in band-limited frames
TWO_PI = 2 * np.pi
ph = np.arange(N) / N  # phase 0..1 across a frame
sets = []  # (name, cat, [frames])


def norm(f, peak=0.95):
    f = np.asarray(f, dtype=np.float64)
    f = f - f.mean()
    m = np.max(np.abs(f))
    return f * (peak / m) if m > 0 else f


def bandlimit(f, h=H):
    s = np.fft.rfft(f)
    s[h + 1:] = 0
    s[0] = 0
    return np.fft.irfft(s, N)


def additive(amps, phases=None):
    """amps[k-1] is harmonic k's amplitude (sine phase unless phases given)."""
    s = np.zeros(N // 2 + 1, dtype=complex)
    for k, a in enumerate(amps[:N // 2 - 1], start=1):
        p = phases[k - 1] if phases is not None else 0.0
        s[k] = a * N / 2 * np.exp(1j * (p - np.pi / 2))
    return np.fft.irfft(s, N)


def add(name, cat, frames, dims=None, axes=None):
    assert 1 <= len(frames) <= (64 if dims else 8), name
    if dims:
        assert dims[0] * dims[1] * dims[2] == len(frames), name
    sets.append((name, cat, [norm(f) for f in frames], dims, axes))


# AXES: what grows along each of a cube's axes (spec 38), named by hand; the screen names the rest from their spectra
AXES = {"VOWEL CUBE": ["VOWEL", "DARKER", "HEAD VOICE"],
        "ANALOG CUBE": ["SHAPE", "DARKER", "WIDTH"],
        "DIGITAL CUBE": ["HARMONICS", "GRIT", "SPREAD"],
        "FM CUBE": ["RATIO", "BRIGHTER", "GRIT"],
        "ORGAN CUBE": ["LOW BARS", "MID BARS", "HIGH BARS"],
        "FORMANT CUBE": ["OPEN", "FRONT", "RING"],
        "SYNC CUBE": ["RATIO", "SHAPE", "SOFT"],
        "SAMPLED CUBE": ["INSTRUMENT", "SUSTAIN", "HIGHER"]}


def cube(name, cat, dims, fn):
    """A cube: fn(x, y, z) for each lattice point, x fastest."""
    nx, ny, nz = dims
    add(name, cat, [fn(x, y, z) for z in range(nz) for y in range(ny) for x in range(nx)], list(dims), AXES.get(name))


# ------------------------------------------------------------------ BASIC
# SAW and SQUARE: exactly the MULTI86's ROM sets (frame k: 2^k harmonics; the square odd ones only)
def legacy(odd):
    out = []
    for k in range(8):
        n = 1 << k
        s = np.zeros(N)
        h, c = 1, 0
        i = np.arange(N)
        while c < n and h < 128:
            s += np.sin(2 * np.pi * h * i / 256) / h
            h += 2 if odd else 1
            c += 1
        out.append(s / np.max(np.abs(s)))
    return out
add('SAW', 'BASIC', legacy(False))
add('SQUARE', 'BASIC', legacy(True))
tri = additive([(1 / k ** 2) * (1 if (k // 2) % 2 == 0 else -1) if k % 2 else 0 for k in range(1, H + 1)])
saw = additive([1 / k for k in range(1, H + 1)])
sq = additive([1 / k if k % 2 else 0 for k in range(1, H + 1)])
def pulse(w, h=H):
    return additive([np.sin(np.pi * k * w) / k for k in range(1, h + 1)], [np.pi / 2 - np.pi * k * w for k in range(1, h + 1)])
add('BASIC SHAPES', 'BASIC', [np.sin(TWO_PI * ph), tri, bandlimit(tri + saw * 0.5), saw, sq, pulse(0.25), pulse(0.125), bandlimit(saw + np.roll(saw, N // 2) * 0.6)])
add('OCTAVES', 'BASIC', [additive([1 if k in (1,) else 0 for k in range(1, 9)])] + [additive([1 / (1 + j * 0.3) if (k & (k - 1)) == 0 and k <= 2 ** (i + 1) else 0 for j, k in enumerate(range(1, H + 1))]) for i in range(7)])

# ------------------------------------------------------------------ PWM
add('PWM', 'PWM', [pulse(w) for w in np.linspace(0.5, 0.04, 8)])
def buzz(n_h, tilt=0.0):
    return additive([(1 - tilt * k / n_h) for k in range(1, n_h + 1)], [np.pi / 2] * n_h)
add('PULSE TRAIN', 'PWM', [buzz(h) for h in (2, 4, 7, 11, 17, 26, 40, 64)])

# ------------------------------------------------------------------ SYNC (the slave's ratio sweeping)
def sync(shape, r):
    p = (ph * r) % 1.0
    x = {'saw': 1 - 2 * p, 'square': np.where(p < 0.5, 1.0, -1.0), 'sine': np.sin(TWO_PI * p)}[shape]
    return bandlimit(x)
add('SYNC SWEEP', 'SYNC', [sync('saw', r) for r in np.geomspace(1, 7, 8)])
add('SYNC SQUARE', 'SYNC', [sync('square', r) for r in np.geomspace(1, 6, 8)])
add('SYNC SINE', 'SYNC', [sync('sine', r) for r in np.geomspace(1, 8, 8)])

# ------------------------------------------------------------------ ADDITIVE
add('ODD HARMONICS', 'ADDITIVE', [additive([(1 / k) if k % 2 and k <= 2 * i + 1 + i * i else 0 for k in range(1, H + 1)]) for i in range(8)])
add('EVEN HARMONICS', 'ADDITIVE', [additive([1.0] + [(1 / k ** 0.8) if k % 2 == 0 and k <= 4 + i * i * 2 else 0 for k in range(2, H + 1)]) for i in range(8)])
add('HARMONIC SERIES', 'ADDITIVE', [additive([1 if k == h else (0.25 if k == 1 and h > 1 else 0) for k in range(1, 33)]) for h in (1, 2, 3, 4, 5, 6, 8, 12)])
# bells: strong high partials grouped near the bell's ratios (approximated by harmonics of a low fundamental)
def bell(spread):
    amps = np.zeros(H)
    for r, a in ((1, 1), (2, 0.6), (5, 0.8), (8, 0.5), (11, 0.4), (16, 0.3), (23, 0.25), (31, 0.2)):
        for d in range(-spread, spread + 1):
            k = r + d
            if 1 <= k <= H:
                amps[k - 1] += a / (1 + abs(d))
    return additive(list(amps), list(np.random.RandomState(spread).uniform(0, TWO_PI, H)))
add('BELL PARTIALS', 'ADDITIVE', [bell(s) for s in range(8)])
# drawbars: 16' 5 1/3' 8' 4' 2 2/3' 2' 1 3/5' 1 1/3' 1' as harmonics 1 3 2 4 6 8 10 12 16 of a 16' fundamental
DB_H = [1, 3, 2, 4, 6, 8, 10, 12, 16]
def drawbars(reg):
    amps = np.zeros(H)
    for d, k in zip(reg, DB_H):
        if d != '0':
            amps[k - 1] += 10 ** ((int(d) - 8) * 3 / 20)
    return additive(list(amps))
add('DRAWBARS', 'ADDITIVE', [drawbars(r) for r in ('008000000', '888000000', '868000000', '888800000', '006876540', '888000888', '838000004', '888888888')])
def peak_sweep(c, w=2.5):
    return additive([np.exp(-((k - c) / w) ** 2) + 0.4 / k for k in range(1, H + 1)])
add('ADDITIVE SWEEP', 'ADDITIVE', [peak_sweep(c) for c in np.geomspace(1, 40, 8)])

# ------------------------------------------------------------------ VOCAL
VOW = {'A': (730, 1090, 2440), 'E': (530, 1840, 2480), 'I': (270, 2290, 3010), 'O': (570, 840, 2410), 'U': (300, 870, 2240),
       'IY': (270, 2290, 3010), 'EH': (530, 1840, 2480), 'AE': (660, 1720, 2410), 'AA': (730, 1090, 2440), 'AO': (570, 840, 2410),
       'UH': (440, 1020, 2240), 'UW': (300, 870, 2240), 'ER': (490, 1350, 1690)}
def formant(fs, f0=130.0, bws=(80, 90, 120, 150), extra=(3300,), tilt=1.0):
    amps = []
    for k in range(1, H + 1):
        f = k * f0
        g = 1.0 / k ** tilt  # source and radiation, -6 dB an octave (tilt 1)
        for F, B in zip(list(fs) + list(extra), bws):
            g *= 1 / np.sqrt((1 - (f / F) ** 2) ** 2 + (f * B / F ** 2) ** 2)
        amps.append(g)
    # the cascade's phase: harmonics alternate the way a pulse-excited tract does
    return additive(amps, [0.3 * k for k in range(1, H + 1)])
add('VOWELS', 'VOCAL', [formant(VOW[v]) for v in 'AEIOU'])
arc = ['IY', 'EH', 'AE', 'AA', 'AO', 'UH', 'UW', 'ER']
add('FORMANT SWEEP', 'VOCAL', [formant(VOW[v], f0=110) for v in arc])

# ------------------------------------------------------------------ FM (two operators, integer ratios: periodic)
def fm(cr, mr, index, fb=0.0):
    t = ph
    m = np.zeros(N)
    if fb:  # a fed-back modulator, iterated to a fixed point
        for _ in range(30):
            m = np.sin(TWO_PI * mr * t + fb * m)
    else:
        m = np.sin(TWO_PI * mr * t)
    return bandlimit(np.sin(TWO_PI * cr * t + index * m))
add('FM BELL', 'FM', [fm(1, 7, i) for i in np.linspace(0.3, 6, 8)])
add('FM BRASS', 'FM', [fm(1, 1, i) for i in np.linspace(0.2, 4.5, 8)])
add('FM METAL', 'FM', [fm(1, 11, i, 0.6) for i in np.linspace(0.5, 7, 8)])
add('FM BASS', 'FM', [fm(1, 1, i, 0.9) for i in np.linspace(0.3, 3.5, 8)])
add('FM EP', 'FM', [bandlimit(fm(1, 1, 0.6 + i * 0.2) + 0.4 * fm(1, 14, 3.0 - i * 0.4)) for i in range(8)])

# ------------------------------------------------------------------ DIGITAL (late-80s wavetable-ish: stepped, bit-reduced, abrupt)
def quant(x, bits):
    q = 2 ** (bits - 1)
    return np.round(norm(x, 1.0) * q) / q
def bl(x, h=96):
    return bandlimit(x, h)
rng = np.random.RandomState(88)
add('DIGITAL 1', 'DIGITAL', [bl(quant(peak_sweep(c, 1.2) + 0.5 * saw, 6)) for c in (2, 3, 5, 8, 12, 17, 24, 32)])
add('DIGITAL 2', 'DIGITAL', [bl(quant(np.sin(TWO_PI * ph) * (1 - a) + saw * a, b)) for a, b in zip(np.linspace(0, 1, 8), (8, 7, 6, 5, 4, 4, 3, 3))])
add('DIGITAL 3', 'DIGITAL', [bl(quant(x, 6)) for x in (np.sin(TWO_PI * ph), tri, sq, saw, pulse(0.2), sync('saw', 2.5), sync('square', 3.3), fm(1, 3, 2.5))])
add('DIGITAL 4', 'DIGITAL', [bl(quant(np.where((ph * n) % 1 < 0.18, 1.0, -0.25), 5)) for n in (1, 2, 3, 4, 5, 6, 8, 11)])
add('DIGITAL 5', 'DIGITAL', [bl(additive([1 / k ** 0.7 if (k - 1) % step == 0 else 0 for k in range(1, H + 1)])) for step in (1, 2, 3, 4, 5, 7, 9, 12)])
def fold_saw(g):
    x = (1 - 2 * ph) * g
    return np.sin(np.pi / 2 * x)
add('DIGITAL 6', 'DIGITAL', [bl(quant(np.where(ph < 0.5, fold_saw(g), -fold_saw(g)[::-1]), 6)) for g in (1, 1.5, 2, 3, 4, 5.5, 7, 9)])
steps = [rng.uniform(-1, 1, 64) for _ in range(8)]
add('DIGITAL 7', 'DIGITAL', [bl(np.repeat(st[:n], N // n)) for st, n in zip(steps, (2, 4, 4, 8, 8, 16, 32, 64))])
add('DIGITAL 8', 'DIGITAL', [bl(quant(formant(VOW[v], f0=170), 4)) for v in ('AA', 'AE', 'EH', 'IY', 'ER', 'UH', 'AO', 'UW')])
# phase-distortion resonance: a sine at the resonance, windowed by a falling saw (RESO SWEEP) or a square (RESO SQUARE)
add('RESO SWEEP', 'DIGITAL', [bandlimit((1 - ph) * np.sin(TWO_PI * k * ph)) for k in np.geomspace(1.5, 14, 8)])
add('RESO SQUARE', 'DIGITAL', [bandlimit(np.where(ph < 0.5, 1, -1) * np.sin(TWO_PI * k * (ph % 0.5) * 2) * (1 - (ph % 0.5) * 2)) for k in np.geomspace(1.0, 10, 8)])
add('FOLD', 'DIGITAL', [bandlimit(np.sin(g * np.sin(TWO_PI * ph))) for g in np.geomspace(1, 12, 8)])

# ------------------------------------------------------------------ NOISE (periodic noise: random-phase harmonics in a band)
def band(lo, hi, seed, tilt=0.0):
    r = np.random.RandomState(seed)
    amps = [(r.uniform(0.5, 1.0) / k ** tilt) if lo <= k <= hi else 0 for k in range(1, H + 1)]
    return additive([0.6] + amps[1:], list(r.uniform(0, TWO_PI, H)))
add('NOISE BANDS', 'NOISE', [band(lo, hi, i) for i, (lo, hi) in enumerate(((1, 4), (2, 8), (4, 12), (6, 18), (10, 26), (16, 36), (24, 50), (2, 64)))])
add('GRIT', 'NOISE', [bandlimit(saw * (1 - a) + norm(band(2, 64, 40 + i, 0.3)) * a) for i, a in enumerate(np.linspace(0, 0.9, 8))])


# ------------------------------------------------------------------ CUBES (dims [nx, ny, nz]: X, Y and Z to morph along)
# VOWEL CUBE: X the vowel (A E I O), Y bright to dark, Z chest to head voice
VC = ['AA', 'EH', 'IY', 'AO']
cube('VOWEL CUBE', 'CUBE', (4, 2, 2), lambda x, y, z: formant([f * (1.12 if z else 1.0) for f in VOW[VC[x]]], f0=(240.0 if z else 120.0),
                                                              tilt=(0.75 if y == 0 else 1.45)))
# ANALOG CUBE: X saw, square, triangle; Y the filter open, half, closed (a resonant 24 dB slope); Z the pulse width
def lp(amps, cut, res=0.35):
    out = []
    for k, a in enumerate(amps, start=1):
        r = k / cut
        out.append(a / np.sqrt(1 + r ** 8) * (1 + res * np.exp(-((k - cut) / (0.3 * cut + 1)) ** 2) * 3))
    return out
def analog(x, y, z):
    w = (0.5, 0.3, 0.12)[z]
    if x == 0:   # saw, its PWM the saw plus a shifted saw (a supersaw's beat frozen)
        amps = [1 / k for k in range(1, H + 1)]
        shift = [(np.pi * k * 2 * w) * (z > 0) for k in range(1, H + 1)]
        base = additive(amps) + (z > 0) * 0.7 * additive(amps, shift)
        sp = np.fft.rfft(base)
        amps, phases = list(np.abs(sp[1:H + 1]) / (N / 2)), list(np.angle(sp[1:H + 1]) + np.pi / 2)
    elif x == 1:  # pulse of width w
        amps = [abs(np.sin(np.pi * k * w)) / k for k in range(1, H + 1)]
        phases = [np.pi / 2 - np.pi * k * w + (np.pi if np.sin(np.pi * k * w) < 0 else 0) for k in range(1, H + 1)]
    else:         # triangle, skewed toward a saw as the width narrows
        t = ph
        sk = (0.5, 0.3, 0.12)[z]
        tri_ = np.where(t < sk, t / sk, (1 - t) / (1 - sk)) * 2 - 1
        sp = np.fft.rfft(tri_)
        amps, phases = list(np.abs(sp[1:H + 1]) / (N / 2)), list(np.angle(sp[1:H + 1]) + np.pi / 2)
    cut = (64, 10, 3.5)[y]
    return additive(lp(amps, cut, 0.0 if y == 0 else 0.6), phases)
cube('ANALOG CUBE', 'CUBE', (3, 3, 3), analog)
# DIGITAL CUBE: X which harmonics (every one, odd, every third, octaves), Y the bits (8 6 4 3), Z the partials' spread (8 to 64)
def digital(x, y, z):
    keep = [lambda k: True, lambda k: k % 2 == 1, lambda k: k % 3 == 1, lambda k: (k & (k - 1)) == 0][x]
    top = (8, 16, 32, 64)[z]
    f = additive([1 / k ** 0.6 if keep(k) and k <= top else 0 for k in range(1, H + 1)])
    return bl(quant(f, (8, 6, 4, 3)[y]))
cube('DIGITAL CUBE', 'CUBE', (4, 4, 4), digital)
# FM CUBE: X the modulator's ratio (1 2 3 5), Y the index (0.5 to 5), Z the modulator's feedback (0 to 1.2)
cube('FM CUBE', 'CUBE', (4, 4, 4), lambda x, y, z: fm(1, (1, 2, 3, 5)[x], (0.5, 1.5, 3.0, 5.0)[y], (0.0, 0.4, 0.8, 1.2)[z]))
# ORGAN CUBE: drawbars. X the 16' and 5 1/3' (0 4 8), Y the 8' and 4' (0 4 8), Z the upper five (0 4 8); the 8' always in a little
def organ(x, y, z):
    a, b, c = (0, 4, 8)[x], (0, 4, 8)[y], (0, 4, 8)[z]
    return drawbars(f'{a}{a // 2}{max(b, 3)}{b}{c}{c}{c // 2}{c // 2}{c}')
cube('ORGAN CUBE', 'CUBE', (3, 3, 3), organ)
# FORMANT CUBE: X F1 (300 550 800 Hz), Y F2 (900 1500 2300 Hz), Z F3 (2200 2700 3200 Hz): the tract, one formant an axis
cube('FORMANT CUBE', 'CUBE', (3, 3, 3), lambda x, y, z: formant(((300, 550, 800)[x], (900, 1500, 2300)[y], (2200, 2700, 3200)[z]), f0=110))
# SYNC CUBE: X the slave's ratio (1 to 6), Y its shape saw > square > sine > triangle, Z hard sync or soft (windowed)
def sync_wave(x, y, z):
    r = (1.0, 1.9, 3.3, 5.7)[x]
    p = (ph * r) % 1.0
    sh = [1 - 2 * p, np.where(p < 0.5, 1.0, -1.0), np.sin(TWO_PI * p), 1 - 4 * np.abs(p - 0.5)][y]
    return bandlimit(sh * (np.sin(np.pi * ph) if z else 1.0))
cube('SYNC CUBE', 'CUBE', (4, 4, 2), sync_wave)

# ------------------------------------------------------------------ SAMPLED: single cycles from the library
meta = json.load(open(os.path.join(UI, 'samples.json')))
wav, _ = read_wav(os.path.join(UI, 'samples.wav'))


def zone(group, key):
    zs = [m for m in meta if m['group'] == group]
    assert zs, group
    return min(zs, key=lambda m: (not (m['lo'] <= key <= m['hi']), abs(m['root'] - key)))


def cycle(group, key, t):
    """The cycle of `group`'s zone nearest `key`, at t seconds (wrapping into its loop)."""
    z = zone(group, key)
    d = wav[z['offset']:z['offset'] + z['len']].astype(np.float64)
    if z['loop']:
        a, b = z['loop']
        d = np.concatenate([d[:b]] + [d[a:b]] * 40)
    f0 = 440 * 2 ** ((z['root'] - 69) / 12)
    P = z['rate'] / f0
    n_per = 4
    start = min(t * z['rate'], len(d) - n_per * P - 40)
    start = max(0.0, start)
    x = resample(d, P / N, n_per * N, t0=start)
    s = np.fft.rfft(x)
    harm = s[n_per:n_per * (H + 1):n_per][:H]
    ph1 = np.angle(harm[0]) if abs(harm[0]) > 0 else 0
    harm = harm * np.exp(-1j * ph1 * np.arange(1, len(harm) + 1))  # the fundamental at phase 0
    out = np.zeros(N // 2 + 1, dtype=complex)
    out[1:len(harm) + 1] = harm
    return np.fft.irfft(out, N)


def sampled(name, picks):
    add(name, 'SAMPLED' if name not in ('CHOIR',) else 'VOCAL', [cycle(g, k, t) for g, k, t in picks])


sampled('CHOIR', [('CHOIR AAH', 48, 0.3), ('CHOIR AAH', 60, 0.3), ('CHOIR AAH', 72, 0.3), ('VOICE OOH', 48, 0.3), ('VOICE OOH', 60, 0.4),
                  ('SOLO VOX', 60, 0.3), ('SYNTH VOX', 60, 0.3), ('SPACE VOICE', 60, 0.4)])
sampled('ORGAN', [('DRAWBAR ORGAN', 60, 0.2), ('PERC ORGAN', 60, 0.02), ('PERC ORGAN', 60, 0.3), ('ROCK ORGAN', 60, 0.2),
                  ('CHURCH ORGAN', 48, 0.3), ('CHURCH ORGAN', 72, 0.3), ('REED ORGAN', 60, 0.3), ('ORGAN', 45, 0.5)])
sampled('PIANO', [('GRAND PIANO', 60, t) for t in (0.01, 0.03, 0.07, 0.15, 0.3, 0.5, 0.8, 1.2)])
sampled('EP', [('TINE EP', 60, 0.01), ('TINE EP', 60, 0.05), ('TINE EP', 60, 0.2), ('TINE EP', 60, 0.6), ('FM EP', 60, 0.01),
               ('FM EP', 60, 0.08), ('FM EP', 60, 0.3), ('FM EP', 60, 0.8)])
sampled('STRINGS', [('STRINGS', 60, 0.3), ('SLOW STRINGS', 60, 0.5), ('VIOLIN', 72, 0.3), ('VIOLIN', 72, 0.05), ('CELLO', 48, 0.3),
                    ('FIDDLE', 67, 0.3), ('SYNTH STRINGS', 60, 0.3), ('TREMOLO STRINGS', 60, 0.3)])
sampled('BRASS', [('FRENCH HORN', 55, 0.3), ('TROMBONE', 55, 0.3), ('TUBA', 41, 0.3), ('TRUMPET', 67, 0.03), ('TRUMPET', 67, 0.3),
                  ('BRASS SECTION', 60, 0.3), ('MUTED TRUMPET', 67, 0.3), ('SYNTH BRASS', 60, 0.3)])
sampled('REED', [('CLARINET', 60, 0.3), ('OBOE', 67, 0.3), ('BASSOON', 48, 0.3), ('TENOR SAX', 56, 0.3), ('ALTO SAX', 62, 0.3),
                 ('SOPRANO SAX', 72, 0.3), ('BARITONE SAX', 48, 0.3), ('HARMONICA', 60, 0.5)])
sampled('FLUTE', [('FLUTE', 72, 0.3), ('PICCOLO', 84, 0.2), ('RECORDER', 72, 0.2), ('PAN FLUTE', 67, 0.3), ('OCARINA', 72, 0.2),
                  ('SHAKUHACHI', 67, 0.3), ('WHISTLE', 79, 0.2), ('BOWED GLASS', 67, 0.5)])
sampled('GUITAR', [('CLEAN GUITAR', 52, t) for t in (0.01, 0.1, 0.4)] + [('NYLON GUITAR', 52, 0.02), ('NYLON GUITAR', 52, 0.3),
                   ('JAZZ GUITAR', 52, 0.2), ('CRUNCH GUITAR', 52, 0.3), ('DIST GUITAR', 52, 0.3)])
sampled('BASS', [('FINGER BASS', 40, 0.02), ('FINGER BASS', 40, 0.3), ('PICK BASS', 40, 0.05), ('SLAP BASS', 40, 0.02),
                 ('FRETLESS BASS', 40, 0.3), ('UPRIGHT BASS', 40, 0.2), ('SYNTH BASS', 40, 0.1), ('SYNTH BASS 2', 40, 0.1)])
sampled('BELLS', [('TUBULAR BELLS', 72, 0.05), ('TUBULAR BELLS', 72, 0.5), ('VIBRAPHONE', 72, 0.05), ('VIBRAPHONE', 72, 0.5),
                  ('CELESTA', 72, 0.1), ('MUSIC BOX', 79, 0.1), ('CHURCH BELL', 72, 0.3), ('CRYSTAL', 72, 0.3)])
sampled('HARPSICHORD', [('HARPSICHORD', 60, t) for t in (0.005, 0.02, 0.05, 0.1, 0.2, 0.35, 0.5, 0.7)])
sampled('ACCORDION', [('ACCORDION', 60, 0.3), ('BANDONEON', 60, 0.3), ('REED ORGAN', 60, 0.3), ('HARMONICA', 60, 0.3),
                      ('BAGPIPE', 67, 0.3), ('SHENAI', 67, 0.3)])
sampled('SYNTH', [('SAW LEAD', 60, 0.2), ('SQUARE LEAD', 60, 0.2), ('POLYSYNTH', 60, 0.2), ('WARM PAD', 60, 0.5),
                  ('HALO PAD', 60, 0.5), ('SWEEP PAD', 60, 0.2), ('SWEEP PAD', 60, 0.8), ('FANTASIA', 60, 0.5)])
sampled('PLUCKED', [('SITAR', 55, 0.05), ('SITAR', 55, 0.4), ('KOTO', 60, 0.05), ('SHAMISEN', 60, 0.05), ('BANJO', 60, 0.05),
                    ('MANDOLIN', 67, 0.05), ('HARP', 69, 0.05), ('KALIMBA', 69, 0.05)])


# SAMPLED CUBE: X piano, strings, brass, choir; Y the attack or the sustain; Z low or high
SCI = [('GRAND PIANO', 0.02, 0.6), ('STRINGS', 0.08, 0.6), ('BRASS SECTION', 0.03, 0.5), ('CHOIR AAH', 0.1, 0.6)]
cube('SAMPLED CUBE', 'CUBE', (4, 2, 2), lambda x, y, z: cycle(SCI[x][0], (48, 72)[z], SCI[x][1 + y]))

# ------------------------------------------------------------------ write
offset, chunks, index = 0, [], []
for name, cat, frames, dims, axes in sets:
    data = np.concatenate(frames)
    chunks.append(np.clip(np.round(data * 32767), -32767, 32767).astype('<i2'))
    index.append(dict(name=name, cat=cat, frames=len(frames), offset=offset // N, **({'dims': dims} if dims else {}), **({'axes': axes} if axes else {})))
    offset += len(data)
write_wav(os.path.join(UI, 'tables.wav'), np.concatenate(chunks), 44100)
with open(os.path.join(UI, 'tables.json'), 'w') as f:
    f.write('[\n' + ',\n'.join(json.dumps(t, separators=(',', ':')) for t in index) + '\n]\n')
cats = {}
for t in index:
    cats.setdefault(t['cat'], []).append(t['name'])
for c, ns in cats.items():
    print(f'{c:9s} {len(ns):2d}  ' + ', '.join(ns), file=sys.stderr)
print(len(index), 'sets,', offset // N, 'frames', file=sys.stderr)
