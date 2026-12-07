# Builds the STELLATE 88's ROM cards (docs/STELLATE88.md section 41): instruments as wave cubes analysed from
# recordings, appended to the wavetable ROM (ui/tables.json + ui/tables.wav) as sets with a `card` and `pts`.
#
#   python3 -I tools/make_cube.py UI_DIR FluidR3_GM.sf2 [CARD ...]
#
# A cube is X the register (eight notes, low to high), Y the velocity (soft to hard), Z time (the attack's spectrum
# through the decay's): each frame one cycle of 1024 points (511 harmonics: a low note's partials go far past what
# 256 points hold). A frame is the average of four periods read pitch-synchronously at its moment, kept to the
# harmonics under 20 kHz at the note's own pitch, then given one set of phases for the whole cube (Schroeder's, so
# the waveform's peak is low): only the magnitudes differ between frames, so crossfading two never cancels.
#
# The source here is FluidR3 (MIT): one strike per key, with velocity a filter over the same recording. Y is that
# filter (the SoundFont's own initialFilterFc per velocity zone) where FluidR3 has one, and a hammer's tilt (a softer
# strike rolls the upper partials off) where it has none. Recordings with real dynamics (VCSL, Salamander) replace it
# when they are fetched.
#
# Re-running replaces the cards it builds and keeps the rest of the ROM as it is (tools/make_tables.py writes that).
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audio import read_wav, write_wav, resample
from sf2 import SF2, G_KEYRANGE, G_VELRANGE, G_ROOT, G_COARSE, G_FINE, G_SLOOP, G_ELOOP, G_SLOOP_C, G_ELOOP_C, G_START, G_START_C, G_END, G_END_C, G_MODES

UI, SF = sys.argv[1], sys.argv[2]
ONLY = set(sys.argv[3:])
PTS = 1024
HMAX = PTS // 2 - 1
UNIT = 256  # tables.json offsets count 256-point units, whatever a set's frame length
G_FC = 8    # initialFilterFc (absolute cents)

XS = 8                                              # registers
VELS = [35, 70, 100, 127]                           # Y: soft .. hard
TIMES = [0.004, 0.025, 0.07, 0.16, 0.35, 0.7, 1.4, 2.8]  # Z: seconds after the strike (a held note's: its swell and steady state)
HELD = [0.01, 0.04, 0.1, 0.2, 0.35, 0.5, 0.7, 0.9]       # Z for sustained sources, within their loop

# card -> [(set name, GM program, lowest note, highest note, plucked or struck (Z is time) or held)]
CARDS = {
    'PIANO': [('GRAND CUBE', 0, 21, 108, True), ('BRIGHT CUBE', 1, 21, 108, True), ('CP-70 CUBE', 2, 28, 103, True),
              ('TINE CUBE', 4, 28, 103, True), ('REED EP CUBE', 5, 28, 103, True), ('HARPSI CUBE', 6, 29, 89, True),
              ('CLAV CUBE', 7, 29, 89, True)],
    'GUITARS': [('NYLON CUBE', 24, 40, 84, True), ('STEEL CUBE', 25, 40, 84, True), ('CLEAN GTR CUBE', 27, 40, 86, True),
                ('MUTED GTR CUBE', 28, 40, 86, True), ('DRIVE GTR CUBE', 29, 40, 86, True),
                ('FINGER BASS CUBE', 33, 28, 67, True), ('PICK BASS CUBE', 34, 28, 67, True), ('FRETLESS CUBE', 35, 28, 67, True),
                ('SLAP BASS CUBE', 36, 28, 67, True)],
}

sf = SF2(SF)


def region_for(prog, key, vel):
    rs = [r for r in sf.regions(0, prog)
          if r.get(G_KEYRANGE, (0, 127))[0] <= key <= r.get(G_KEYRANGE, (0, 127))[1]
          and r.get(G_VELRANGE, (0, 127))[0] <= vel <= r.get(G_VELRANGE, (0, 127))[1]]
    if not rs:
        return None
    return min(rs, key=lambda r: r.sample.name.endswith('(R)'))  # the left of a stereo pair


def audio_of(r):
    s = r.sample
    a = s.start + r.get(G_START, 0) + 32768 * r.get(G_START_C, 0)
    b = s.end + r.get(G_END, 0) + 32768 * r.get(G_END_C, 0)
    d = sf.data[a:b].astype(np.float64) / 32768.0
    loops = r.get(G_MODES, 0) & 1
    if loops:
        la = s.sloop + r.get(G_SLOOP, 0) + 32768 * r.get(G_SLOOP_C, 0) - a
        lb = s.eloop + r.get(G_ELOOP, 0) + 32768 * r.get(G_ELOOP_C, 0) - a
        if 0 <= la < lb <= len(d) and lb - la > 32:
            d = np.concatenate([d[:lb]] + [d[la:lb]] * int(1 + 4 * s.rate / (lb - la)))
    return d, s.rate


def f0_of(r):
    s = r.sample
    root = r.get(G_ROOT, -1)
    root = s.pitch if root < 0 or root > 127 else root
    return 440 * 2 ** ((root - 69 + s.corr / 100.0) / 12)


def harmonics(d, rate, f0, t):
    """The magnitudes of harmonics 1..HMAX of the four periods at t seconds (0 past 20 kHz)."""
    P = rate / f0
    n_per = 4
    start = max(0.0, min(t * rate, len(d) - n_per * P - 40))
    x = resample(d, P / PTS, n_per * PTS, t0=start)
    x = x * np.hanning(len(x))  # (four periods under a window: the harmonics are the 4th, 8th, ... bins)
    s = np.fft.rfft(x)
    mags = np.abs(s[n_per:n_per * (HMAX + 1):n_per][:HMAX])
    top = int(min(HMAX, 20000 / f0, (rate / 2 * 0.95) / f0))
    mags[top:] = 0
    return mags


def lowpass(mags, f0, fc_cents):
    """The SoundFont's velocity filter (two poles at its cutoff) on harmonic magnitudes."""
    if fc_cents is None or fc_cents >= 13500:
        return mags
    fc = 8.176 * 2 ** (fc_cents / 1200)
    f = f0 * np.arange(1, len(mags) + 1)
    return mags / np.sqrt(1 + (f / fc) ** 4)


def tilt(mags, vel):
    """A softer strike rolls the upper partials off (a hammer's felt; a pick's angle)."""
    soft = 1 - vel / 127.0
    h = np.arange(1, len(mags) + 1)
    return mags * h ** (-1.1 * soft)


PHASE = -np.pi * np.arange(1, HMAX + 1) ** 2 / HMAX  # Schroeder's phases, one set for every frame of every cube


def frame_of(mags):
    out = np.zeros(PTS // 2 + 1, dtype=complex)
    out[1:HMAX + 1] = mags * np.exp(1j * PHASE)
    f = np.fft.irfft(out, PTS)
    m = np.max(np.abs(f))
    return f * (0.95 / m) if m > 0 else f


def cube(name, prog, lo, hi, struck):
    notes = np.round(np.linspace(lo + 3, hi - 3, XS)).astype(int)
    frames = [None] * (XS * len(VELS) * len(TIMES))
    for xi, key in enumerate(notes):
        filtered = len(set(region_for(prog, int(key), v).get(G_FC, None) for v in VELS)) > 1  # (FluidR3's velocity filter here?)
        for yi, vel in enumerate(VELS):
            r = region_for(prog, int(key), vel)
            d, rate = audio_of(r)
            f0 = f0_of(r)
            dur = len(d) / rate
            ts = TIMES if struck else [h * min(dur, 2.0) for h in HELD]
            for zi, t in enumerate(ts):
                m = harmonics(d, rate, f0, min(t, max(0.0, dur - 5 * 4 / f0)))
                m = lowpass(m, f0, r.get(G_FC, None)) if filtered else tilt(m, vel)  # (none: the hammer's tilt instead)
                frames[xi + XS * (yi + len(VELS) * zi)] = frame_of(m)
    print(f'  {name}: notes {list(notes)}, {len(frames)} frames', file=sys.stderr)
    return frames


# the ROM as it is, without the cards this run builds
meta = json.load(open(os.path.join(UI, 'tables.json')))
pcm, _ = read_wav(os.path.join(UI, 'tables.wav'))
pcm = np.round(np.asarray(pcm, dtype=np.float64) * 32768).astype(np.int16)  # (read_wav's x / 32768: the ROM's own bytes back)
build = [c for c in CARDS if not ONLY or c in ONLY]
keep, chunks, offset = [], [], 0
for m in meta:
    if m.get('card') in build:
        continue
    n = m['frames'] * m.get('pts', UNIT)
    a = m['offset'] * UNIT
    chunks.append(pcm[a:a + n])
    keep.append(dict(m, offset=offset // UNIT))
    offset += n
for card in build:
    for name, prog, lo, hi, struck in CARDS[card]:
        fr = cube(name, prog, lo, hi, struck)
        data = np.concatenate(fr)
        chunks.append(np.clip(np.round(data * 32767), -32767, 32767).astype(np.int16))
        keep.append(dict(name=name, cat=card, card=card, pts=PTS, frames=len(fr), offset=offset // UNIT,
                         dims=[XS, len(VELS), len(TIMES)], axes=['REGISTER', 'VELOCITY', 'TIME' if struck else 'BREATH']))
        offset += len(data)
x16 = np.concatenate(chunks)
write_wav(os.path.join(UI, 'tables.wav'), x16, 44100)
with open(os.path.join(UI, 'tables.json'), 'w') as f:
    f.write('[\n' + ',\n'.join(json.dumps(t, separators=(',', ':')) for t in keep) + '\n]\n')
print(len(keep), 'sets,', offset // UNIT, 'units of 256,', f'{len(x16) * 2 / 2 ** 20:.2f} MB', file=sys.stderr)
