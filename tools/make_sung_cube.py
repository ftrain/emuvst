# Builds the SUNG VOWEL CUBE (roadmap 14.10; docs/STELLATE88.md section 47): the singer's CUBE engine sings it. Analysed
# from VocalSet (Wilkins, Seetharaman, Wahl, Pardo 2018; CC BY 4.0; zenodo.org/records/1442513), appended to the ROM
# (ui/tables.json + ui/tables.wav) on the VOICES card, beside CHOIR AAH and VOICE OOH.
#
#   python3 tools/make_sung_cube.py UI_DIR VOCALSET_DIR [--report FILE]
#
# VOCALSET_DIR holds data_by_singer/<singer>/{long_tones/{pp,straight,forte},scales/{breathy,belt}}/*_<vowel>.wav (the
# held notes and the scales of VocalSet 1.2's zip; nothing else is read). The recordings are not kept: only this cube.
#
# X the register: eight notes, E2 to C6. Y the vowel, in the singer's arc's order (Phonemes.cpp VOWEL_ARC: IY EH AA AO
# UW): i, e, a, o, u. Z the effort: BREATHY (a breathy scale), SOFT (a held pp), STRAIGHT (held), FORTE (held), BELT
# (a belted scale). 8 x 5 x 5 = 200 frames of 1024 points (511 harmonics), as the other cards' cubes.
#
# Each recording is pitch-tracked; its steady notes (a held note's three, a scale's eight or more) are measured: at five
# moments of a note's middle, four periods read pitch-synchronously, their harmonics' power less the noise between them
# (a breathy voice's hiss is not a harmonic), averaged. That gives the voice's spectral envelope at the note's pitch.
# For each register one singer is chosen, the one whose notes come nearest it across all 25 vowels and efforts (one
# voice to a register: averaging singers would smear their formants), keeping the last register's unless another is
# clearly nearer (SWITCH); a cell that voice never sang is taken from the nearest singer who did. A frame is that
# envelope sampled at the register's own pitch (its formants where the singer had them, the harmonics moved under
# them: a note sung a tone off is not heard a tone off in its vowel), Schroeder's phases (as make_cube.py: one set
# for every frame, so crossfading two never cancels), peak 0.95.
#
# Re-running replaces this set and keeps the rest of the ROM.
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audio import read_wav, write_wav, resample

UI, VS = sys.argv[1], sys.argv[2]
REPORT = sys.argv[sys.argv.index('--report') + 1] if '--report' in sys.argv else None
NAME, CARD = 'SUNG VOWEL CUBE', 'VOICES'
PTS = 1024
HMAX = PTS // 2 - 1
UNIT = 256
NOTES = [40, 46, 53, 59, 65, 71, 78, 84]                     # X: E2 .. C6
VOWELS = ['i', 'e', 'a', 'o', 'u']                             # Y: the arc's order
EFFORTS = [('BREATHY', 'scales/breathy'), ('SOFT', 'long_tones/pp'), ('STRAIGHT', 'long_tones/straight'),
           ('FORTE', 'long_tones/forte'), ('BELT', 'scales/belt')]  # Z
SWITCH = 12.0  # semitones (over the 25 cells) another voice must be nearer by to take a register over
PHASE = -np.pi * np.arange(1, HMAX + 1) ** 2 / HMAX


def f0track(x, sr, hop=256, win=2048, lo=70.0, hi=1300.0):
    """(time, f0, clarity, rms) every hop: the normalised autocorrelation's peak, parabolic."""
    out = []
    a, b = int(sr / hi), int(sr / lo)
    w = np.hanning(win)
    for s in range(0, len(x) - win, hop):
        f = x[s:s + win] * w
        F = np.fft.rfft(f, 2 * win)
        ac = np.fft.irfft(np.abs(F) ** 2)[:win]
        ac = ac / (ac[0] + 1e-12)
        # (the first peak near the highest: an octave too low is the autocorrelation's usual mistake)
        seg = ac[a:b]
        top = np.max(seg)
        k = a + int(np.argmax(seg >= 0.9 * top))
        while k + 1 < b and ac[k + 1] > ac[k]:
            k += 1
        c = ac[k]
        d = (ac[k - 1] - ac[k + 1]) / (2 * (ac[k - 1] - 2 * ac[k] + ac[k + 1]) + 1e-12)
        out.append((s / sr + win / 2 / sr, sr / (k + d), c, np.sqrt(np.mean(x[s:s + win] ** 2))))
    return np.array(out)


def notes_of(t):
    """The steady notes: runs of voiced frames whose pitch stays within 40 cents of the run's median, at least 150 ms,
    trimmed by a fifth at each end (the onset's scoop, the release). Returns (t0, t1, midi)."""
    loud = t[:, 3] > 0.08 * np.max(t[:, 3])
    ok = (t[:, 2] > 0.75) & loud
    midi = 69 + 12 * np.log2(np.maximum(t[:, 1], 1) / 440)
    out, i = [], 0
    while i < len(t):
        if not ok[i]:
            i += 1
            continue
        j = i
        while j + 1 < len(t) and ok[j + 1] and abs(midi[j + 1] - np.median(midi[i:j + 1])) < 0.4:
            j += 1
        if t[j, 0] - t[i, 0] >= 0.15:
            m = midi[i:j + 1]
            if np.std(m) < 0.35:
                d = t[j, 0] - t[i, 0]
                out.append((t[i, 0] + d / 5, t[j, 0] - d / 5, float(np.median(m))))
        i = j + 1
    return out


def harmonics(x, sr, f0, at):
    """Four periods at `at` seconds read pitch-synchronously: each harmonic's power less the noise beside it."""
    P = sr / f0
    n_per = 4
    start = at * sr - 2 * P
    if start < 0 or start + n_per * P + 40 > len(x):
        return None
    y = resample(x, P / PTS, n_per * PTS, t0=start) * np.hanning(n_per * PTS)
    S = np.abs(np.fft.rfft(y)) ** 2
    h = np.arange(1, HMAX + 1)
    pw = S[n_per * h]
    noise = 0.5 * (S[n_per * h - 2] + S[n_per * h + 2])  # (between the harmonics: the hiss, at the window's null)
    m = np.sqrt(np.maximum(pw - noise, 0.02 * pw))
    top = int(min(HMAX, 20000 / f0, sr / 2 * 0.95 / f0))
    m[top:] = 0
    return m


def measure(path):
    x, sr = read_wav(path)
    x = np.asarray(x, dtype=np.float64)
    t = f0track(x, sr)
    res = []
    for t0, t1, midi in notes_of(t):
        mags = []
        for u in np.linspace(t0, t1, 5):
            sel = np.abs(t[:, 0] - u) < 0.03
            if not np.any(sel):
                continue
            f0 = float(np.median(t[sel, 1]))
            m = harmonics(x, sr, f0, u)
            if m is not None:
                mags.append((f0, m))
        if len(mags) >= 3:
            f0 = float(np.median([f for f, _ in mags]))
            # (the moments' envelopes averaged on one frequency grid: their own f0s differ by cents)
            grid = f0 * np.arange(1, HMAX + 1)
            pw = np.mean([np.interp(grid, f * np.arange(1, HMAX + 1), m ** 2, right=0) for f, m in mags], axis=0)
            res.append(dict(midi=69 + 12 * np.log2(f0 / 440), f0=f0, mags=np.sqrt(pw)))
    return res


def envelope_at(seg, f0):
    """The segment's spectral envelope (log magnitude over frequency, between its harmonics) at f0's harmonics."""
    src_f = seg['f0'] * np.arange(1, HMAX + 1)
    m = seg['mags']
    n = int(np.count_nonzero(m))
    if n < 2:
        return np.zeros(HMAX)
    lm = np.log(np.maximum(m[:n], 1e-7))
    f = f0 * np.arange(1, HMAX + 1)
    out = np.exp(np.interp(f, src_f[:n], lm, left=lm[0], right=-30))
    out[f > min(20000, src_f[n - 1] * 1.02)] = 0
    return out


def frame_of(mags):
    out = np.zeros(PTS // 2 + 1, dtype=complex)
    out[1:HMAX + 1] = mags * np.exp(1j * PHASE)
    f = np.fft.irfft(out, PTS)
    mx = np.max(np.abs(f))
    return f * (0.95 / mx) if mx > 0 else f


# every note of every recording: data[singer][(vowel, effort)] = [segments]
root = os.path.join(VS, 'data_by_singer')
data = {}
for singer in sorted(os.listdir(root)):
    for zi, (_, sub) in enumerate(EFFORTS):
        d = os.path.join(root, singer, sub)
        if not os.path.isdir(d):
            continue
        for fn in sorted(os.listdir(d)):
            if not fn.endswith('.wav'):
                continue
            v = fn[:-4].rsplit('_', 1)[-1]
            if v not in VOWELS:
                continue
            segs = measure(os.path.join(d, fn))
            data.setdefault(singer, {}).setdefault((VOWELS.index(v), zi), []).extend(segs)
    ms = [g['midi'] for segs in data.get(singer, {}).values() for g in segs]
    print(f'  {singer}: {len(ms)} notes, MIDI {min(ms):.1f} to {max(ms):.1f}' if ms else f'  {singer}: none', file=sys.stderr)


def nearest(singer, cell, note):
    segs = data.get(singer, {}).get(cell, [])
    return min(segs, key=lambda s: abs(s['midi'] - note)) if segs else None


frames = [None] * (len(NOTES) * len(VOWELS) * len(EFFORTS))
report = []
for xi, note in enumerate(NOTES):
    cells = [(y, z) for z in range(len(EFFORTS)) for y in range(len(VOWELS))]

    def cost(singer):
        c = 0.0
        for cell in cells:
            s = nearest(singer, cell, note)
            c += min(12.0, abs(s['midi'] - note)) if s else 12.0
        return c
    # (the last register's voice kept unless another is clearly nearer: a voice changing at every register would be
    # heard as the timbre jumping as the melody moves)
    prev = report[-1]['singer'] if report else None
    best = min(data, key=lambda sg: cost(sg) - (SWITCH if sg == prev else 0))
    row = dict(note=note, singer=best, cells={})
    for (y, z) in cells:
        s = nearest(best, (y, z), note)
        who = best
        if s is None:  # (the chosen voice never sang it: the nearest of anyone's; otherwise its own, however far, since
            #            the frame is its envelope at the register's pitch, and one voice to a register is the point)
            alt = [(sg, nearest(sg, (y, z), note)) for sg in data]
            who, s = min(((sg, a) for sg, a in alt if a is not None), key=lambda p: abs(p[1]['midi'] - note))
        frames[xi + len(NOTES) * (y + len(VOWELS) * z)] = frame_of(envelope_at(s, 440 * 2 ** ((note - 69) / 12)))
        row['cells'][f'{VOWELS[y]} {EFFORTS[z][0]}'] = [who, round(float(s['midi']), 1)]
    report.append(row)
    far = max(abs(v[1] - note) for v in row['cells'].values())
    print(f'  X{xi} note {note}: {best}, furthest cell {far:.1f} semitones off', file=sys.stderr)

# the ROM as it is, without this set; then this set on the VOICES card
meta = json.load(open(os.path.join(UI, 'tables.json')))
pcm, _ = read_wav(os.path.join(UI, 'tables.wav'))
pcm = np.round(np.asarray(pcm, dtype=np.float64) * 32768).astype(np.int16)
keep, chunks, offset = [], [], 0
for m in meta:
    if m['name'] == NAME:
        continue
    n = m['frames'] * m.get('pts', UNIT)
    a = m['offset'] * UNIT
    chunks.append(pcm[a:a + n])
    keep.append(dict(m, offset=offset // UNIT))
    offset += n
x = np.concatenate(frames)
chunks.append(np.clip(np.round(x * 32767), -32767, 32767).astype(np.int16))
keep.append(dict(name=NAME, cat=CARD, card=CARD, pts=PTS, frames=len(frames), offset=offset // UNIT,
                 dims=[len(NOTES), len(VOWELS), len(EFFORTS)], axes=['REGISTER', 'VOWEL', 'EFFORT']))
x16 = np.concatenate(chunks)
write_wav(os.path.join(UI, 'tables.wav'), x16, 44100)
with open(os.path.join(UI, 'tables.json'), 'w') as f:
    f.write('[\n' + ',\n'.join(json.dumps(t, separators=(',', ':')) for t in keep) + '\n]\n')
if REPORT:
    json.dump(report, open(REPORT, 'w'), indent=1)
print(f'{NAME}: {len(frames)} frames; the ROM {len(keep)} sets, {len(x16) * 2 / 2 ** 20:.2f} MB', file=sys.stderr)
