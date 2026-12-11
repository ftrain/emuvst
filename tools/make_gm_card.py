# Builds THE GM CARD (docs/STELLATE88.md section 58): the 128 General MIDI programs and the GM drum kit, from the
# FluidR3 GM SoundFont (MIT, Frank Wen; ui/CREDITS.txt), as a card the machine takes: ui/cards/gm.json (what is on
# it) + ui/cards/gm.bin (its sample data, 8-bit mu-law: half of 16-bit PCM's size, companded as the period's
# 8-bit samplers stored theirs, about 38 dB of signal over its noise at any level). Not part of the ROM: it is fetched, and decoded to the machine's 16 bits, only when the card is
# put in (Bank::loadCard; the screen's copy in ui/bridge.js).
#
# gm.bin: the zones' data one after another, a byte a frame (G.711 mu-law); a zone's `offset` and `len` count frames.
#
#   python3 -I tools/make_gm_card.py FluidR3_GM.sf2 [OUT_DIR]       (OUT_DIR: ui/cards)
#
# Each program is a group of zones (its roots spread over its range, each zone's keys up to the midpoints between
# roots, the SoundFont's tuning folded into the resampling so `root` is exact), rendered by sf2.py as the library's
# instruments are (tools/make_library.py): sustained sounds keep their SoundFont loop, decaying ones keep their decay
# and loop a short stretch of the tail, one-shots are trimmed and faded. 32 kHz, one velocity layer (FluidR3's velocity
# zones are one recording through a filter). Each group is normalised to -1 dBFS, its zones keeping their levels.
# The drum kit (FluidR3's Standard, bank 128) is one group, GM DRUMS, a zone a key (27..87, each at its own key, so
# note 36 is the kick and 38 the snare, as GM has them), normalised together so the drums keep their balance.
#
# The build is deterministic: the same SoundFont gives the same bytes (tests/gm_card.test.mjs holds the hashes).
import hashlib, json, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sf2 import SF2, G_ATTEN, render, region_render, zones_for
from audio import fade_out, trim_tail, lead_silence
from tune_library import measure

SF = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ui', 'cards')
RATE = 32000
PEAK = 0.89  # -1 dBFS

# The General MIDI Level 1 programs, by number (0-based), as the card's menu says them
NAMES = [
    'ACOUSTIC GRAND PIANO', 'BRIGHT ACOUSTIC PIANO', 'ELECTRIC GRAND PIANO', 'HONKY-TONK PIANO', 'ELECTRIC PIANO 1',
    'ELECTRIC PIANO 2', 'HARPSICHORD', 'CLAVI', 'CELESTA', 'GLOCKENSPIEL', 'MUSIC BOX', 'VIBRAPHONE', 'MARIMBA',
    'XYLOPHONE', 'TUBULAR BELLS', 'DULCIMER', 'DRAWBAR ORGAN', 'PERCUSSIVE ORGAN', 'ROCK ORGAN', 'CHURCH ORGAN',
    'REED ORGAN', 'ACCORDION', 'HARMONICA', 'TANGO ACCORDION', 'ACOUSTIC GUITAR (NYLON)', 'ACOUSTIC GUITAR (STEEL)',
    'ELECTRIC GUITAR (JAZZ)', 'ELECTRIC GUITAR (CLEAN)', 'ELECTRIC GUITAR (MUTED)', 'OVERDRIVEN GUITAR',
    'DISTORTION GUITAR', 'GUITAR HARMONICS', 'ACOUSTIC BASS', 'ELECTRIC BASS (FINGER)', 'ELECTRIC BASS (PICK)',
    'FRETLESS BASS', 'SLAP BASS 1', 'SLAP BASS 2', 'SYNTH BASS 1', 'SYNTH BASS 2', 'VIOLIN', 'VIOLA', 'CELLO',
    'CONTRABASS', 'TREMOLO STRINGS', 'PIZZICATO STRINGS', 'ORCHESTRAL HARP', 'TIMPANI', 'STRING ENSEMBLE 1',
    'STRING ENSEMBLE 2', 'SYNTH STRINGS 1', 'SYNTH STRINGS 2', 'CHOIR AAHS', 'VOICE OOHS', 'SYNTH VOICE',
    'ORCHESTRA HIT', 'TRUMPET', 'TROMBONE', 'TUBA', 'MUTED TRUMPET', 'FRENCH HORN', 'BRASS SECTION', 'SYNTH BRASS 1',
    'SYNTH BRASS 2', 'SOPRANO SAX', 'ALTO SAX', 'TENOR SAX', 'BARITONE SAX', 'OBOE', 'ENGLISH HORN', 'BASSOON',
    'CLARINET', 'PICCOLO', 'FLUTE', 'RECORDER', 'PAN FLUTE', 'BLOWN BOTTLE', 'SHAKUHACHI', 'WHISTLE', 'OCARINA',
    'LEAD 1 (SQUARE)', 'LEAD 2 (SAWTOOTH)', 'LEAD 3 (CALLIOPE)', 'LEAD 4 (CHIFF)', 'LEAD 5 (CHARANG)', 'LEAD 6 (VOICE)',
    'LEAD 7 (FIFTHS)', 'LEAD 8 (BASS + LEAD)', 'PAD 1 (NEW AGE)', 'PAD 2 (WARM)', 'PAD 3 (POLYSYNTH)', 'PAD 4 (CHOIR)',
    'PAD 5 (BOWED)', 'PAD 6 (METALLIC)', 'PAD 7 (HALO)', 'PAD 8 (SWEEP)', 'FX 1 (RAIN)', 'FX 2 (SOUNDTRACK)',
    'FX 3 (CRYSTAL)', 'FX 4 (ATMOSPHERE)', 'FX 5 (BRIGHTNESS)', 'FX 6 (GOBLINS)', 'FX 7 (ECHOES)', 'FX 8 (SCI-FI)',
    'SITAR', 'BANJO', 'SHAMISEN', 'KOTO', 'KALIMBA', 'BAG PIPE', 'FIDDLE', 'SHANAI', 'TINKLE BELL', 'AGOGO',
    'STEEL DRUMS', 'WOODBLOCK', 'TAIKO DRUM', 'MELODIC TOM', 'SYNTH DRUM', 'REVERSE CYMBAL', 'GUITAR FRET NOISE',
    'BREATH NOISE', 'SEASHORE', 'BIRD TWEET', 'TELEPHONE RING', 'HELICOPTER', 'APPLAUSE', 'GUNSHOT']
# the sixteen families, eight programs each
FAMILIES = ['PIANO', 'CHROMATIC PERCUSSION', 'ORGAN', 'GUITAR', 'BASS', 'STRINGS', 'ENSEMBLE', 'BRASS', 'REED', 'PIPE',
            'SYNTH LEAD', 'SYNTH PAD', 'SYNTH EFFECTS', 'ETHNIC', 'PERCUSSIVE', 'SOUND EFFECTS']
# the machine's categories (the preset menus') by family
CATS = ['PIANO', 'KEYS', 'KEYS', 'GUITAR', 'BASS', 'STRINGS', 'STRINGS', 'BRASS', 'WIND', 'WIND', 'SYNTH', 'SYNTH',
        'SYNTH', 'GUITAR', 'PERC', 'FOUND']


def spec(p):
    """How program p is rendered: (mode, seconds, zones). mode: 'sus' looped sustain, 'tail' a decay with a short loop
    in its tail, 'shot' no loop. The seconds bound a zone's length (a sustained zone ends at its loop)."""
    f = p // 8
    if f == 15:  # the sound effects: one zone, at the key they were made for
        return ('shot' if p in (120, 121, 127) else 'sus'), (1.0 if p != 122 else 1.5), 1
    if p in (45, 55):                 # pizzicato, orchestra hit
        return 'shot', 0.6, 3
    if p == 47:                       # timpani
        return 'shot', 1.0, 3
    if p == 119:                      # reverse cymbal: the swell whole
        return 'shot', 1.8, 1
    if p in (112, 113, 114, 115, 116, 117, 118):
        return 'tail', 0.8, 3
    if f in (0, 1):                   # pianos, chromatic percussion
        return 'tail', 1.1, 4
    if f == 3:                        # guitars: plucked, but overdriven and distorted held
        return ('sus', 0.6, 4) if p in (29, 30) else ('tail', 1.0, 4)
    if f == 4:                        # basses: plucked, synth basses held
        return ('sus', 0.5, 3) if p in (38, 39) else ('tail', 0.8, 3)
    if p == 46:                       # harp
        return 'tail', 1.0, 4
    if f == 12:                       # synth effects: rain, crystal and echoes decay, the rest are held
        return ('tail', 1.0, 3) if p in (96, 98, 102) else ('sus', 0.8, 3)
    if f == 13:                       # ethnic: plucked and struck, then the bag pipe, fiddle and shanai held
        return ('sus', 0.5, 3) if p in (109, 110, 111) else ('tail', 1.0, 3)
    if f == 11:                       # pads
        return 'sus', 0.8, 3
    return 'sus', 0.5, 3              # organs, strings, ensembles, brass, reeds, pipes, leads


# the drum kit's notes (GM's 35..81, and FluidR3's extras on either side) and how long each rings
DRUM_LO, DRUM_HI = 27, 87
def drum_secs(n):
    if n in (49, 52, 55, 57, 51, 59, 53):  # crashes, china, splash, rides, ride bell
        return 1.6
    if n in (46, 58, 71, 72):              # open hat, vibraslap, whistles
        return 0.9
    if n in (42, 44):                      # closed and pedal hats
        return 0.35
    return 0.7


# ------------------------------------------------------------------ mu-law (G.711), the card's 8 bits a frame
def mulaw(y16):
    """One zone's frames (int16) as the card stores them: (a byte a frame, the frames as they decode)."""
    x = y16.astype(np.int32)
    sign = np.where(x < 0, 0x80, 0)
    m = np.minimum(np.abs(x), 32635) + 0x84
    exp = np.floor(np.log2(m)).astype(np.int32) - 7          # (m >= 132: exponent 0..7)
    man = (m >> (exp + 3)) & 0x0F
    code = (~(sign | (exp << 4) | man)) & 0xFF
    return code.astype(np.uint8).tobytes(), MULAW[code]


def _mulaw_table():
    t = np.zeros(256, dtype=np.int32)
    for c in range(256):
        u = ~c & 0xFF
        e, mm = (u >> 4) & 7, u & 0x0F
        v = ((mm << 3) + 0x84) << e
        t[c] = -(v - 0x84) if u & 0x80 else v - 0x84
    return t


MULAW = _mulaw_table()  # (the decoder: Bank::loadCard and ui/bridge.js have the same table)


pool, meta, seen = [], [], {}
pool_len = 0
err = [0.0, 0.0]  # the companding's error and the signal, summed squares (said at the end)


def add_data(y16):
    global pool_len
    h = hashlib.sha1(y16.tobytes()).hexdigest()
    if h in seen:
        return seen[h]
    b, dec = mulaw(y16)
    err[0] += float(np.sum((dec.astype(np.float64) - y16) ** 2))
    err[1] += float(np.sum(y16.astype(np.float64) ** 2))
    off = pool_len
    pool.append(b)
    pool_len += len(b)
    seen[h] = off
    return off


def to16(y, gain):
    return np.clip(np.round(y * gain * 32767), -32767, 32767).astype('<i2')


def emit(group, cat, zones, one_key=False, tuned=None):
    """zones: [(root, y, loop)] -> entries, normalised together; keys to the midpoints between roots (one_key: each
    zone its own key alone). tuned: how tools/tune_library.py measures the program's pitch (the library's name of an
    instrument like it: a piano's stretched partials, a mallet's bar), None for an unpitched one; a zone measured 3 to
    60 cents off its root is given that `tune`, as the library's are."""
    pk = max(np.max(np.abs(y)) for _, y, _ in zones) or 1
    g = PEAK / pk
    zones = sorted(zones, key=lambda z: z[0])
    for i, (root, y, lp) in enumerate(zones):
        if one_key:
            lo = hi = root
        else:
            lo = 0 if i == 0 else (zones[i - 1][0] + root) // 2 + 1
            hi = 127 if i == len(zones) - 1 else (root + zones[i + 1][0]) // 2
        lead = 0
        if lp is None or lead_silence(y) < lp[0]:
            lead = lead_silence(y)
        y = y[lead:]
        if lp:
            lp = [int(lp[0] - lead), int(lp[1] - lead)]
        d = to16(y, g)
        m = dict(name=group, group=group, cat=cat, card='GM', vel=1, rr=1, rate=RATE, root=int(root),
                 loop=lp, offset=add_data(d), len=len(d), lo=int(lo), hi=int(hi))
        if tuned is not None:
            c = measure(d.astype(np.float64) / 32768, dict(m, group=tuned))
            if c is not None and 3 <= abs(c) <= 60:
                m['tune'] = round(c, 1)
        meta.append(m)


def tuning_of(p):
    """How program p's pitch is measured (tools/tune_library.py, by the library's name of an instrument like it), or
    None: unpitched (bells, timpani, the orchestra hit, the percussive and the sound effects)."""
    if p in (14, 47, 55, 119) or p >= 112:
        return None
    if p in (0, 1, 2, 3, 6, 7):
        return 'PIANO'          # (stretched partials: measured by its fundamental)
    if p in (8, 9, 10, 11, 12, 13, 108, 114):
        return 'MARIMBA'        # (a struck bar: its strongest low partial)
    return NAMES[p]


def env_of(p, mode):
    """The envelope a track playing program p is given (the sound the card's menu writes, ui/os/app/gm.js and
    Studio::gmPatch both read it from here): held sounds hold, decaying ones decay, one-shots play out."""
    if mode == 'sus':
        return dict(a=2, d=400, s=100, r=600 if p // 8 in (5, 6, 11) else 250)
    if mode == 'tail':
        return dict(a=0, d=5000, s=0, r=350)
    return dict(a=0, d=8000, s=100, r=600)


def group_of(p):
    return 'GM %03d %s' % (p + 1, NAMES[p])


def main():
    sf = SF2(SF)
    sha = hashlib.sha256(open(SF, 'rb').read()).hexdigest()
    programs = []
    for p in range(128):
        mode, secs, nz = spec(p)
        zs = []
        for key, regs in zones_for(sf, 0, p, nz, 100):
            y, lp = region_render(sf, regs, key, RATE, secs, mode)
            zs.append((key, y, lp))
        emit(group_of(p), CATS[p // 8], zs, tuned=tuning_of(p))
        programs.append(dict(p=p, name=NAMES[p], group=group_of(p), family=FAMILIES[p // 8], mode=mode, env=env_of(p, mode)))
        print(f'{p + 1:3d} {NAMES[p]:26s} {mode:4s} {len(zs)} zones', file=sys.stderr)
    # the drum kit: FluidR3's Standard, a zone a key
    zs, notes = [], []
    for n in range(DRUM_LO, DRUM_HI + 1):
        regs = sf.find(128, 0, n, 100)
        if not regs:
            continue
        out = None
        for r in regs:  # (a drum's layers all sound)
            st, en, ls, le = r.addrs()
            x = sf.data[st:en].astype(np.float64) / 32768 * 10 ** (-r.get(G_ATTEN, 0) / 200)
            y, _ = render(x, ls - st, le - st, r.looped(), r.sample.rate, r.cents_at(n), RATE, drum_secs(n), 'shot', n)
            out = y if out is None else (np.pad(out, (0, max(0, len(y) - len(out)))) + np.pad(y, (0, max(0, len(out) - len(y)))))
        zs.append((n, fade_out(trim_tail(out), max(64, len(out) // 10)), None))
        notes.append(n)
    emit('GM DRUMS', 'DRUM', zs, one_key=True)
    print(f'drums: {len(notes)} notes, {notes[0]}..{notes[-1]}', file=sys.stderr)

    os.makedirs(OUT, exist_ok=True)
    data = b''.join(pool)
    wav = os.path.join(OUT, 'gm.bin')
    with open(wav, 'wb') as f:
        f.write(data)
    wav_sha = hashlib.sha256(data).hexdigest()
    card = dict(card='GM', name='THE GM CARD', year=1991, rate=RATE,
                source=dict(file='FluidR3_GM.sf2', sha256=sha, licence='MIT', by='Frank Wen'),
                data=dict(file='gm.bin', format='MULAW', bytes=len(data), sha256=wav_sha),
                programs=programs, drums=dict(group='GM DRUMS', name='STANDARD KIT', notes=notes, env=dict(a=0, d=8000, s=100, r=3000)),
                samples=meta)
    with open(os.path.join(OUT, 'gm.json'), 'w') as f:
        head = {k: v for k, v in card.items() if k not in ('programs', 'samples')}
        f.write('{' + ',\n'.join(json.dumps(k) + ':' + json.dumps(v, separators=(',', ':')) for k, v in head.items()))
        f.write(',\n"programs":[\n' + ',\n'.join(json.dumps(x, separators=(',', ':')) for x in programs) + '\n]')
        f.write(',\n"samples":[\n' + ',\n'.join(json.dumps(m, separators=(',', ':')) for m in meta) + '\n]}\n')
    frames = sum(m['len'] for m in meta)
    snr = 10 * np.log10(err[1] / max(err[0], 1e-9))
    print(f'THE GM CARD: {len(programs)} programs and {len(notes)} drums, {len(meta)} zones, {frames} frames '
          f'({frames / RATE:.1f} s), {len(data) / 1e6:.2f} MB (16-bit: {len(data) * 2 / 1e6:.2f} MB), the companding {snr:.1f} dB under '
          f'the signal; gm.bin sha256 {wav_sha}', file=sys.stderr)


main()
