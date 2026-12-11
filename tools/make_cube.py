# Builds the STELLATE 88's ROM cards (docs/STELLATE88.md section 41): instruments as wave cubes analysed from
# recordings, appended to the wavetable ROM (ui/tables.json + ui/tables.wav) as sets with a `card` and `pts`.
#
#   python3 -I tools/make_cube.py UI_DIR FluidR3_GM.sf2 [--vcsl-grand DIR] [CARD ... | SAMPLES]   (SAMPLES: only the Kawai's sample groups)
#
# --vcsl-grand DIR: the GRAND CUBE from VCSL's grand (CC0) instead, its four recorded dynamics as Y: DIR holds
# NOTE_vL.wav (NOTE the MIDI note, L 1..4 soft to hard; VCSL's GPiano_sus_<name>_vL_rr1_Player.wav, whose names put
# middle C at C3), for the notes in KAWAI_NOTES.
#
# A cube is X the register (eight notes, low to high), Y the velocity (soft to hard), Z time (the attack's spectrum
# through the decay's): each frame one cycle of 1024 points (511 harmonics: a low note's partials go far past what
# 256 points hold). A frame is the average of four periods read pitch-synchronously at its moment, kept to the
# harmonics under 20 kHz at the note's own pitch, then given one set of phases for the whole cube (Schroeder's, so
# the waveform's peak is low): only the magnitudes differ between frames, so crossfading two never cancels.
#
# A held instrument (WINDS, BRASS, STRINGS, VOICES) has Z as BREATH, not time: its steady state's spectrum, from
# blown softly (dark) to pushed (the upper partials up and an edge around 3 kHz), meant for the wheel or aftertouch.
#
# FluidR3 (MIT) has one strike per key, with velocity a filter over the same recording: Y is that filter (the
# SoundFont's own initialFilterFc per velocity zone) where FluidR3 has one, and a hammer's tilt (a softer strike rolls
# the upper partials off) where it has none. With --vcsl-grand the GRAND CUBE's Y is four real strikes, soft to hard.
#
# Re-running replaces the cards it builds and keeps the rest of the ROM as it is (tools/make_tables.py writes that).
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audio import read_wav, write_wav, resample, lead_silence
from sf2 import SF2, G_KEYRANGE, G_VELRANGE, G_ROOT, G_COARSE, G_FINE, G_SLOOP, G_ELOOP, G_SLOOP_C, G_ELOOP_C, G_START, G_START_C, G_END, G_END_C, G_MODES

UI, SF = sys.argv[1], sys.argv[2]
rest = sys.argv[3:]
KAWAI = None
if '--vcsl-grand' in rest:
    KAWAI = rest[rest.index('--vcsl-grand') + 1]
    del rest[rest.index('--vcsl-grand'):rest.index('--vcsl-grand') + 2]
ONLY = set(rest)
KAWAI_NOTES = [24, 36, 48, 58, 70, 84, 93, 105]  # (VCSL's notes with all four dynamics nearest the cube's eight)
PTS = 1024
HMAX = PTS // 2 - 1
UNIT = 256  # tables.json offsets count 256-point units, whatever a set's frame length
G_FC = 8    # initialFilterFc (absolute cents)

XS = 8                                              # registers
VELS = [35, 70, 100, 127]                           # Y: soft .. hard
TIMES = [0.004, 0.025, 0.07, 0.16, 0.35, 0.7, 1.4, 2.8]  # Z: seconds after the strike
HELD = [0.3, 0.45, 0.6, 0.75, 0.9]                       # a held note's steady state: its moments, averaged
BREATH = np.linspace(-1.0, 0.6, 8)                       # Z for held sources: dark and soft .. the growl and the edge

# card -> [(set name, GM program, lowest note, highest note, plucked or struck (Z is time) or held)]
CARDS = {
    'PIANO': [('GRAND CUBE', 0, 21, 108, True), ('BRIGHT CUBE', 1, 21, 108, True), ('ELEC GRAND CUBE', 2, 28, 103, True),
              ('TINE CUBE', 4, 28, 103, True), ('REED EP CUBE', 5, 28, 103, True), ('HARPSI CUBE', 6, 29, 89, True),
              ('CLAV CUBE', 7, 29, 89, True)],
    'GUITARS': [('NYLON CUBE', 24, 40, 84, True), ('STEEL CUBE', 25, 40, 84, True), ('CLEAN GTR CUBE', 27, 40, 86, True),
                ('MUTED GTR CUBE', 28, 40, 86, True), ('DRIVE GTR CUBE', 29, 40, 86, True),
                ('FINGER BASS CUBE', 33, 28, 67, True), ('PICK BASS CUBE', 34, 28, 67, True), ('FRETLESS CUBE', 35, 28, 67, True),
                ('SLAP BASS CUBE', 36, 28, 67, True)],
    'WINDS': [('TENOR SAX CUBE', 66, 44, 75, False), ('ALTO SAX CUBE', 65, 49, 81, False), ('BARI SAX CUBE', 67, 36, 69, False),
              ('FLUTE CUBE', 73, 60, 96, False), ('CLARINET CUBE', 71, 50, 91, False), ('OBOE CUBE', 68, 58, 91, False)],
    'BRASS': [('TRUMPET CUBE', 56, 54, 82, False), ('TROMBONE CUBE', 57, 40, 72, False), ('HORN CUBE', 60, 34, 77, False),
              ('TUBA CUBE', 58, 28, 58, False), ('MUTED TPT CUBE', 59, 54, 82, False), ('BRASS SEC CUBE', 61, 36, 84, False)],
    'STRINGS': [('VIOLIN CUBE', 40, 55, 100, False), ('CELLO CUBE', 42, 36, 76, False), ('STRING SEC CUBE', 48, 28, 96, False),
                ('PIZZ CUBE', 45, 28, 96, True)],
    'VOICES': [('CHOIR AAH CUBE', 52, 40, 79, False), ('VOICE OOH CUBE', 53, 40, 79, False)],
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


def breath(mags, f0, b):
    """A held note's BREATH (b -1 .. 0.6): blown softly the upper partials fall away; pushed, they come up, and an edge
    rises around 2 to 4 kHz (the growl of a sax, a trumpet's brass)."""
    h = np.arange(1, len(mags) + 1)
    f = f0 * h
    edge = 1 + max(0.0, b) * 2.0 * np.exp(-((np.log2(np.maximum(f, 1) / 2800.0)) ** 2) / 0.5)
    return mags * h ** (0.9 * b) * edge


def frame_of(mags):
    out = np.zeros(PTS // 2 + 1, dtype=complex)
    out[1:HMAX + 1] = mags * np.exp(1j * PHASE)
    f = np.fft.irfft(out, PTS)
    m = np.max(np.abs(f))
    return f * (0.95 / m) if m > 0 else f


def kawai_cube():
    from audio import f0_autocorr
    frames = [None] * (XS * len(VELS) * len(TIMES))
    for xi, key in enumerate(KAWAI_NOTES):
        for yi in range(len(VELS)):
            d, rate = read_wav(os.path.join(KAWAI, f'{key}_v{yi + 1}.wav'))
            d = np.asarray(d, dtype=np.float64)
            d = d[lead_silence(d):]  # (the strike at 0)
            et = 440 * 2 ** ((key - 69) / 12)
            f0 = f0_autocorr(d[int(0.3 * rate):int(1.3 * rate)], rate, et)  # (its own tuning: a piano's is stretched)
            for zi, t in enumerate(TIMES):
                frames[xi + XS * (yi + len(VELS) * zi)] = frame_of(harmonics(d, rate, f0, t))
    print(f'  GRAND CUBE from the Kawai: notes {KAWAI_NOTES}, {len(frames)} frames', file=sys.stderr)
    return frames


def cube(name, prog, lo, hi, struck):
    if name == 'GRAND CUBE' and KAWAI:
        return kawai_cube()
    notes = np.round(np.linspace(lo + 3, hi - 3, XS)).astype(int)
    frames = [None] * (XS * len(VELS) * len(TIMES))
    for xi, key in enumerate(notes):
        filtered = len(set(region_for(prog, int(key), v).get(G_FC, None) for v in VELS)) > 1  # (FluidR3's velocity filter here?)
        for yi, vel in enumerate(VELS):
            r = region_for(prog, int(key), vel)
            d, rate = audio_of(r)
            f0 = f0_of(r)
            dur = len(d) / rate
            last = max(0.0, dur - 5 * 4 / f0)
            if struck:
                ms = [harmonics(d, rate, f0, min(t, last)) for t in TIMES]
            else:  # held: the steady state's spectrum, blown through BREATH
                steady = np.mean([harmonics(d, rate, f0, min(h * min(dur, 2.0), last)) for h in HELD], axis=0)
                ms = [breath(steady, f0, b) for b in BREATH]
            for zi, m in enumerate(ms):
                m = lowpass(m, f0, r.get(G_FC, None)) if filtered else tilt(m, vel)  # (none: the hammer's tilt instead)
                frames[xi + XS * (yi + len(VELS) * zi)] = frame_of(m)
    print(f'  {name}: notes {list(notes)}, {len(frames)} frames', file=sys.stderr)
    return frames


# --vcsl-grand also writes two sample groups into the sample library (ui/samples.json + .wav), from the same recordings:
# - GRAND STRIKE: the attack layer of the GRAND CUBE's presets (the hammer is the same piano as the cube), STRIKE_MS of
#   each, faded out;
# - WARM GRAND (on the PIANO card: its own memory, not the 16 MB ROM's): the piano itself with its four recorded
#   dynamics as velocity layers, LAYER_S of each, a short loop in the tail as the library's pianos.
# Eight zones (the cube's notes) by four velocity layers, their levels as played (one gain a group), each tuned to its
# note's measured pitch. Appended: the library's entries share and overlap their data, so the file is kept as it is; a
# re-run drops these groups only when they are the file's tail.
STRIKE, STRIKE_MS, LAYERS, LAYER_S, SRATE = 'GRAND STRIKE', 110, 'WARM GRAND', 2.0, 32000


def kawai_samples():
    from audio import f0_autocorr, fade_out, xfade_loop
    lib = json.load(open(os.path.join(UI, 'samples.json')))
    spcm, _ = read_wav(os.path.join(UI, 'samples.wav'))
    spcm = np.round(np.asarray(spcm, dtype=np.float64) * 32768).astype(np.int16)
    ours = {STRIKE, LAYERS}
    old = [m for m in lib if m.get('group') in ours]
    keep = [m for m in lib if m.get('group') not in ours]
    end = min(m['offset'] for m in old) if old else len(spcm)
    assert all(m['offset'] + m['len'] <= end for m in keep), 'the Kawai groups are not the library\'s tail'
    chunks, off = [spcm[:end]], end
    groups = {STRIKE: [], LAYERS: []}
    for xi, key in enumerate(KAWAI_NOTES):
        lo = 0 if xi == 0 else (KAWAI_NOTES[xi - 1] + key) // 2 + 1
        hi = 127 if xi == len(KAWAI_NOTES) - 1 else (key + KAWAI_NOTES[xi + 1]) // 2
        for yi in range(len(VELS)):
            d, rate = read_wav(os.path.join(KAWAI, f'{key}_v{yi + 1}.wav'))
            d = np.asarray(d, dtype=np.float64)
            d = d[lead_silence(d):]
            et = 440 * 2 ** ((key - 69) / 12)
            f0 = f0_autocorr(d[int(0.3 * rate):int(1.3 * rate)], rate, et)
            base = dict(cat='PIANO', vel=yi + 1, rr=1, rate=SRATE, root=key, lo=lo, hi=hi, tune=round(1200 * np.log2(f0 / et), 1))
            n = int(SRATE * STRIKE_MS / 1000)
            groups[STRIKE].append((dict(base, name=STRIKE, group=STRIKE, loop=None), fade_out(resample(d, rate / SRATE, n), int(n * 0.6))))
            n = int(SRATE * LAYER_S)
            y, (ls, le) = xfade_loop(resample(d, rate / SRATE, n), int(SRATE * 0.25))
            groups[LAYERS].append((dict(base, name=LAYERS, group=LAYERS, card='PIANO', loop=[ls, le]), y))
    for g, cuts in groups.items():
        pk = max(np.max(np.abs(y)) for _, y in cuts)  # (one gain for the group: the layers keep their dynamics)
        for m, y in cuts:
            chunks.append(np.clip(np.round(y * 0.89 / pk * 32767), -32767, 32767).astype(np.int16))
            keep.append(dict(m, offset=off, len=len(y)))
            off += len(y)
        print(f'  {g}: {len(cuts)} samples', file=sys.stderr)
    write_wav(os.path.join(UI, 'samples.wav'), np.concatenate(chunks), 44100)  # (the file's header rate; each entry has its own)
    with open(os.path.join(UI, 'samples.json'), 'w') as f:
        f.write('[\n' + ',\n'.join(json.dumps(m, separators=(',', ':')) for m in keep) + '\n]\n')


if KAWAI:
    kawai_samples()
if ONLY == {'SAMPLES'} or ONLY == {'STRIKES'}:
    sys.exit(0)

# the ROM as it is, without the cards this run builds
meta = json.load(open(os.path.join(UI, 'tables.json')))
pcm, _ = read_wav(os.path.join(UI, 'tables.wav'))
pcm = np.round(np.asarray(pcm, dtype=np.float64) * 32768).astype(np.int16)  # (read_wav's x / 32768: the ROM's own bytes back)
build = [c for c in CARDS if not ONLY or c in ONLY]
keep, chunks, offset = [], [], 0
OURS = {name for c in build for name, *_ in CARDS[c]}
for m in meta:
    if m.get('card') in build and m['name'] in OURS:  # (a card's other sets kept: the SUNG VOWEL CUBE, make_sung_cube.py's)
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
