# Builds the STELLATE 88 sample library: ui/samples.json + ui/samples.wav (16-bit mono PCM).
#
#   python3 -I tools/make_library.py FLUIDR3_GM.sf2 FREEPATS_DIR VCSL_DIR OUT_DIR [VCSL_CACHE ...]
#
# Sources, all permissive (see ui/CREDITS.txt): FluidR3 GM (MIT, Frank Wen), FreePats (CC0: the FSBS
# electric guitars, the tenor sax, the Upright Piano KW), VCSL (CC0, Versilian Studios). VCSL files are
# looked up in VCSL_DIR and any VCSL_CACHE (named by their repository path with '/' -> '__') and
# downloaded into VCSL_DIR when missing. Needs numpy.
#
# Each melodic instrument becomes a group of 4-6 zones: the zones' roots spread over its range, each
# zone's key range up to the midpoints between roots, the SoundFont's tuning (root key, coarse and fine
# tune, the sample's pitch correction) folded into the resampling so `root` is exact. Sustained sounds keep
# their SoundFont loops when they fit the budget, otherwise get a crossfaded loop a whole number of
# periods long; pianos and plucked strings keep their decay and loop a short stretch of the tail; one-shots
# are trimmed and faded. Levels are normalised per group (zones keep their relative level) to -1 dBFS.
#
# This builds the full library (about 28 MB). The machine's ROM is 16 MB: after this (and tools/make_tables.py, which
# reads single cycles out of the full library), run tools/trim_library.py, which drops the near duplicates and spare
# drum parts and cuts zones and lengths from its lists, so a rebuild keeps the cuts.
import glob, hashlib, json, math, os, sys, urllib.parse, urllib.request
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sf2 import SF2, G_ATTEN
from audio import read_wav, write_wav, resample, xfade_loop, fade_out, trim_tail, lead_silence, onepole_lp

FLUID, FREEPATS, VCSL, OUT = sys.argv[1:5]
VCSL_CACHES = [VCSL] + sys.argv[5:]
VCSL_URL = 'https://raw.githubusercontent.com/sgossner/VCSL/master/'
PEAK = 0.89  # -1 dBFS

# ------------------------------------------------------------------ the instruments
# FluidR3 GM melodic: name, cat, program (bank 0 unless (bank, prog)), zones, seconds, mode, velocity, rate
# mode: 'sus' (looped sustain), 'tail' (decays; a short loop in the tail), 'shot' (no loop)
F = []
def fl(name, cat, prog, zones=5, secs=0.7, mode='sus', vel=100, rate=32000):
    F.append(dict(name=name, cat=cat, src='fluid', prog=prog, zones=zones, secs=secs, mode=mode, vel=vel, rate=rate))

fl('GRAND PIANO', 'PIANO', 0, 6, 1.5, 'tail')
fl('BRIGHT PIANO', 'PIANO', 1, 5, 1.3, 'tail')
fl('HONKY TONK', 'PIANO', 3, 5, 1.1, 'tail')
fl('TINE EP', 'KEYS', 4, 5, 1.1, 'tail')
fl('FM EP', 'KEYS', 5, 5, 1.0, 'tail')
fl('HARPSICHORD', 'KEYS', 6, 5, 0.9, 'tail', rate=44100)
fl('CLAVINET', 'KEYS', 7, 5, 0.8, 'tail')
fl('CELESTA', 'KEYS', 8, 4, 1.0, 'tail', rate=44100)
fl('DRAWBAR ORGAN', 'KEYS', 16, 5, 0.45)
fl('PERC ORGAN', 'KEYS', 17, 5, 0.5)
fl('ROCK ORGAN', 'KEYS', 18, 5, 0.45)
fl('CHURCH ORGAN', 'KEYS', 19, 5, 0.7)
fl('REED ORGAN', 'KEYS', 20, 4, 0.5)
fl('ACCORDION', 'KEYS', 21, 4, 0.6)
fl('BANDONEON', 'KEYS', 23, 4, 0.6)
fl('VIBRAPHONE', 'KEYS', 11, 5, 1.2, 'tail')
fl('XYLOPHONE', 'KEYS', 13, 4, 0.6, 'shot', rate=44100)
fl('TUBULAR BELLS', 'KEYS', 14, 4, 1.4, 'tail')
fl('MUSIC BOX', 'KEYS', 10, 4, 1.0, 'tail', rate=44100)
fl('DULCIMER', 'KEYS', 15, 4, 1.0, 'tail')
fl('STEEL DRUMS', 'KEYS', 114, 4, 0.9, 'tail')
fl('CHURCH BELL', 'KEYS', (8, 14), 4, 1.2, 'tail')
fl('NYLON GUITAR', 'GUITAR', 24, 5, 1.1, 'tail')
fl('STEEL GUITAR', 'GUITAR', 25, 5, 1.1, 'tail')
fl('CRUNCH GUITAR', 'GUITAR', 29, 5, 0.9)
fl('MUTED GUITAR', 'GUITAR', 28, 4, 0.35, 'shot')
fl('FUNK GUITAR', 'GUITAR', (8, 28), 4, 0.6, 'tail')
fl('TWELVE STRING', 'GUITAR', (8, 25), 4, 1.0, 'tail')
fl('SITAR', 'GUITAR', 104, 4, 1.1, 'tail')
fl('BANJO', 'GUITAR', 105, 4, 0.9, 'tail')
fl('SHAMISEN', 'GUITAR', 106, 4, 0.9, 'tail')
fl('KOTO', 'GUITAR', 107, 4, 1.1, 'tail')
fl('MANDOLIN', 'GUITAR', (16, 25), 4, 0.9, 'tail')
fl('UKULELE', 'GUITAR', (8, 24), 4, 0.9, 'tail')
fl('UPRIGHT BASS', 'BASS', 32, 5, 0.8, 'tail')
fl('FINGER BASS', 'BASS', 33, 5, 0.8, 'tail')
fl('PICK BASS', 'BASS', 34, 5, 0.8, 'tail')
fl('FRETLESS BASS', 'BASS', 35, 5, 0.8, 'tail')
fl('SLAP BASS', 'BASS', 36, 5, 0.8, 'tail')
fl('SYNTH BASS', 'BASS', 38, 4, 0.6)
fl('SYNTH BASS 2', 'BASS', 39, 4, 0.6)
fl('SYNTH BASS 3', 'BASS', (8, 38), 4, 0.6)
fl('STRINGS', 'STRINGS', 48, 5, 0.8)
fl('SLOW STRINGS', 'STRINGS', 49, 5, 0.9)
fl('PIZZICATO', 'STRINGS', 45, 4, 0.5, 'shot')
fl('TREMOLO STRINGS', 'STRINGS', 44, 4, 0.8)
fl('VIOLIN', 'STRINGS', 40, 5, 0.6)
fl('CELLO', 'STRINGS', 42, 4, 0.6)
fl('CONTRABASS', 'STRINGS', 43, 4, 0.6)
fl('FIDDLE', 'STRINGS', 110, 4, 0.6)
fl('ORCH HIT', 'STRINGS', 55, 4, 0.7, 'shot')
fl('TIMPANI', 'STRINGS', 47, 4, 1.0, 'shot')
fl('TRUMPET', 'BRASS', 56, 5, 0.6)
fl('MUTED TRUMPET', 'BRASS', 59, 4, 0.6)
fl('TROMBONE', 'BRASS', 57, 4, 0.6)
fl('TUBA', 'BRASS', 58, 4, 0.6)
fl('FRENCH HORN', 'BRASS', 60, 4, 0.6)
fl('BRASS SECTION', 'BRASS', 61, 5, 0.6)
fl('SYNTH BRASS', 'BRASS', 62, 4, 0.6)
fl('ALTO SAX', 'WIND', 65, 4, 0.5)
fl('SOPRANO SAX', 'WIND', 64, 4, 0.5)
fl('BARITONE SAX', 'WIND', 67, 4, 0.5)
fl('FLUTE', 'WIND', 73, 5, 0.5)
fl('PICCOLO', 'WIND', 72, 4, 0.5)
fl('CLARINET', 'WIND', 71, 4, 0.5)
fl('OBOE', 'WIND', 68, 4, 0.5)
fl('BASSOON', 'WIND', 70, 4, 0.5)
fl('RECORDER', 'WIND', 74, 4, 0.5)
fl('PAN FLUTE', 'WIND', 75, 4, 0.5)
fl('SHAKUHACHI', 'WIND', 77, 4, 0.7)
fl('OCARINA', 'WIND', 79, 4, 0.5)
fl('WHISTLE', 'WIND', 78, 4, 0.5)
fl('BAGPIPE', 'WIND', 109, 4, 0.5)
fl('SHENAI', 'WIND', 111, 4, 0.5)
fl('CHOIR AAH', 'VOX', 52, 5, 0.8)
fl('VOICE OOH', 'VOX', 53, 5, 0.8)
fl('SYNTH VOX', 'VOX', 54, 4, 0.8)
fl('SOLO VOX', 'VOX', 85, 4, 0.7)
fl('SAW LEAD', 'SYNTH', 81, 4, 0.4)
fl('SQUARE LEAD', 'SYNTH', 80, 4, 0.4)
fl('WARM PAD', 'SYNTH', 89, 4, 0.5)
fl('POLYSYNTH', 'SYNTH', 90, 4, 0.5)
fl('HALO PAD', 'SYNTH', 94, 4, 0.5)
fl('SWEEP PAD', 'SYNTH', 95, 4, 0.7)
fl('FANTASIA', 'SYNTH', 88, 4, 0.6)
fl('BOWED GLASS', 'SYNTH', 92, 4, 0.6)
fl('SPACE VOICE', 'SYNTH', 91, 4, 0.6)
fl('CRYSTAL', 'SYNTH', 98, 4, 0.8, 'tail', rate=44100)
fl('SYNTH STRINGS', 'SYNTH', 50, 4, 0.7)
# sound effects: one zone, played at the key they were made for
fl('FRET NOISE', 'FOUND', 120, 1, 0.6, 'shot')
fl('BREATH', 'FOUND', 121, 1, 0.8, 'shot')
fl('SEASHORE', 'FOUND', 122, 1, 1.5, 'sus')
fl('BIRDS', 'FOUND', 123, 1, 1.2, 'sus')
fl('TELEPHONE', 'FOUND', 124, 1, 1.0, 'sus')
fl('HELICOPTER', 'FOUND', 125, 1, 1.0, 'sus')
fl('APPLAUSE', 'FOUND', 126, 1, 1.2, 'sus')
fl('REVERSE CYMBAL', 'FOUND', 119, 1, 1.8, 'shot', rate=44100)

# FreePats (CC0) SoundFonts: name, cat, file pattern, zones, seconds, mode
P = [
    dict(name='UPRIGHT PIANO', cat='PIANO', pat='x_UprightPianoKW-small/*/*.sf2', zones=6, secs=1.5, mode='tail'),
    dict(name='CLEAN GUITAR', cat='GUITAR', pat='x_EGuitarFSBS-clean-bridge-small/*/*.sf2', zones=5, secs=1.1, mode='tail'),
    dict(name='JAZZ GUITAR', cat='GUITAR', pat='x_EGuitarFSBS-jazz-bridge-small/*/*.sf2', zones=5, secs=1.1, mode='tail'),
    dict(name='DIST GUITAR', cat='GUITAR', pat='x_EGuitarFSBS-dist1/*/*.sf2', zones=5, secs=0.9, mode='tail'),
    dict(name='TENOR SAX', cat='WIND', pat='x_TenorSaxophone-small/*/*.sf2', zones=5, secs=0.7, mode='sus'),
]

# the drum kits (FluidR3 bank 128)
KITS = [('STD', 0), ('ROOM', 8), ('POWER', 16), ('ELEC', 24), ('808', 25), ('JAZZ', 32), ('BRUSH', 40), ('ORCH', 48)]
PARTS = [('KICK', 36), ('KICK 2', 35), ('SNARE', 38), ('SNARE 2', 40), ('RIM', 37), ('CLAP', 39), ('HAT', 42),
         ('PEDAL HAT', 44), ('OPEN HAT', 46), ('TOM LO', 41), ('TOM MID', 45), ('TOM HI', 48), ('CRASH', 49),
         ('RIDE', 51), ('RIDE BELL', 53), ('COWBELL', 56), ('TAMB', 54)]
BRIGHT_PARTS = {'HAT', 'PEDAL HAT', 'OPEN HAT', 'CRASH', 'RIDE', 'RIDE BELL', 'TAMB', 'COWBELL'}
PART_SECS = {'OPEN HAT': 1.0, 'CRASH': 2.0, 'RIDE': 1.6, 'RIDE BELL': 1.2, 'HAT': 0.35, 'PEDAL HAT': 0.35,
             'RIM': 0.4, 'CLAP': 0.5, 'COWBELL': 0.6, 'TAMB': 0.6, 'KICK': 0.7, 'KICK 2': 0.7, 'SNARE': 0.6,
             'SNARE 2': 0.6, 'TOM LO': 0.8, 'TOM MID': 0.8, 'TOM HI': 0.7}

# VCSL (CC0): the MULTI86's 45 sounds (same names, now 16-bit from the originals), and more
I = 'Idiophones/Struck Idiophones/'
M = 'Membranophones/Struck Membranophones/'
V = []  # name, cat, path, root, seconds, loop, vel, rr
def vl(name, cat, paths, root, secs):
    for p, v, r in paths:
        V.append(dict(name=name, cat=cat, path=p, root=root, secs=secs, loop=0, vel=v, rr=r))
def one(name, cat, path, root, secs, loop=0):
    V.append(dict(name=name, cat=cat, path=path, root=root, secs=secs, loop=loop, vel=1, rr=1))
vl('KICK', 'DRUM', [(M + 'Bass Drum 1/BDrumNew_hit_v3_rr1_Sum.wav', 1, 1), (M + 'Bass Drum 1/BDrumNew_hit_v3_rr2_Sum.wav', 1, 2), (M + 'Bass Drum 1/BDrumNew_hit_v7_rr1_Sum.wav', 2, 1), (M + 'Bass Drum 1/BDrumNew_hit_v7_rr2_Sum.wav', 2, 2)], 36, 0.7)
vl('SNARE', 'DRUM', [(M + 'Snare Drum, Modern 1/Snare2_HitSN_v3_rr1_Mid.wav', 1, 1), (M + 'Snare Drum, Modern 1/Snare2_HitSN_v3_rr2_Mid.wav', 1, 2), (M + 'Snare Drum, Modern 1/Snare2_HitSN_v6_rr1_Mid.wav', 2, 1), (M + 'Snare Drum, Modern 1/Snare2_HitSN_v6_rr2_Mid.wav', 2, 2)], 38, 0.55)
vl('HAT CLOSED', 'DRUM', [(I + 'Hi-Hat Cymbal/HiHat_HitC_v1_rr1_Mid.wav', 1, 1), (I + 'Hi-Hat Cymbal/HiHat_HitC_v1_rr2_Mid.wav', 1, 2), (I + 'Hi-Hat Cymbal/HiHat_HitC_v4_rr1_Mid.wav', 2, 1), (I + 'Hi-Hat Cymbal/HiHat_HitC_v4_rr2_Mid.wav', 2, 2)], 42, 0.35)
vl('CONGA', 'PERC', [(M + 'Conga/Conga_HitN_v1_rr1_Sum.wav', 1, 1), (M + 'Conga/Conga_HitN_v1_rr2_Sum.wav', 1, 2), (M + 'Conga/Conga_HitN_v3_rr1_Sum.wav', 2, 1), (M + 'Conga/Conga_HitN_v3_rr2_Sum.wav', 2, 2)], 63, 0.5)
vl('FRAME DRUM', 'DRUM', [(M + 'Frame Drum/HDrumL_Hit_v2_rr1_Sum.wav', 1, 1), (M + 'Frame Drum/HDrumL_Hit_v2_rr2_Sum.wav', 1, 2), (M + 'Frame Drum/HDrumL_Hit_v3_rr1_Sum.wav', 2, 1), (M + 'Frame Drum/HDrumL_Hit_v3_rr2_Sum.wav', 2, 2)], 41, 0.7)
one('HAT OPEN', 'DRUM', I + 'Hi-Hat Cymbal/HiHat_HitO_rr1_Mid.wav', 46, 1.0)
one('CLAP', 'DRUM', I + 'Claps/Clap_rr1.wav', 39, 0.5)
one('TOM', 'DRUM', M + 'Tom 1/Stick/TomH_HitS_v3_rr1_Mid.wav', 45, 0.7)
one('CYMBAL', 'DRUM', I + 'Suspended Cymbal 1/susCymb1_hit_mp1.wav', 49, 1.5)
one('COWBELL', 'PERC', I + 'Cowbells/Cowbell1_Hit_v3_rr1_Mid.wav', 56, 0.5)
one('CLAVES', 'PERC', I + 'Claves/Claves2_Hit_v2_rr1_Mid.wav', 75, 0.3)
one('TAMBOURINE', 'PERC', I + 'Tambourine 1/Tamb1_Hit_v2_rr1_Mid.wav', 54, 0.6)
one('SHAKER', 'PERC', I + 'Shaker, Small/Mid_ShakerDouble_Down_rr1.wav', 70, 0.3)
one('BONGO', 'PERC', M + 'Bongos/BongoH_Hit1_v2_rr1_Mid.wav', 60, 0.4)
one('WOODBLOCK', 'PERC', I + 'Woodblock/wood_click_mp.wav', 76, 0.3)
one('AGOGO', 'PERC', I + 'Agogo Bells/Agogo_High_v2_rr1_Mid.wav', 67, 0.6)
one('TRIANGLE', 'PERC', I + 'Triangles/Legacy/1/triangle1_hit_mp_muted1.wav', 81, 0.6)
one('CAJON', 'PERC', I + 'Cajon/Cajon_hit1_f_rr1.wav', 35, 0.5)
one('GUIRO', 'PERC', I + 'Guiro/Guiro_Hit_rr1_Mid.wav', 73, 0.5)
one('LOG DRUM', 'PERC', I + 'Slit Drum/LogDrumHi_MedM_v2_rr1_Sum.wav', 64, 0.6)
one('MARIMBA', 'KEYS', I + 'Marimba/Marimba_hit_Outrigger_C4_med_01.wav', 60, 1.2)
one('KALIMBA', 'KEYS', 'Idiophones/Plucked Idiophones/Kalimba, Kenya/Mbira6_Normal_MainSpirit_A4_k1_vl3_rr2.wav', 69, 1.5)
one('GLOCKENSPIEL', 'KEYS', I + 'Glockenspiel/glock_medium_C6_01.wav', 84, 1.2)
one('VIBES', 'KEYS', I + 'Vibraphone/Hard Mallets/Vibes_hard_C3_v2_rr1_Main.wav', 48, 2.0)
one('CHIMES', 'KEYS', I + 'Tubular Bells 1/chimes_C4_p_rr1.wav', 60, 2.0)
one('PIANO', 'KEYS', 'Chordophones/Zithers/Grand Piano, Steinway B/NoSus/JHPiano_NoSus_Close_C4_vl3_rr1.wav', 60, 2.0)
one('FM PIANO', 'KEYS', 'Electrophones/TX81Z/FM Piano/FMPiano_C4_vl2.wav', 60, 1.5)
one('HARP', 'KEYS', 'Chordophones/Composite Chordophones/Concert Harp/KSHarp_A4_mf1.wav', 69, 1.5)
one('HARMONICA', 'WIND', 'Aerophones/Free Aerophones/Harmonica-Hohner-Special20-C/Sustains/Normal/Hohner-Special20_Normal_C4.wav', 60, 1.5, 1)
one('ORGAN', 'WIND', 'Aerophones/Edge-blown Aerophones/Pipe Organ/Loud/Rode_Man3Open_A2.wav', 45, 1.5, 1)
one('DIDGERIDOO', 'WIND', 'Aerophones/Lip Aerophones/Didgeridoo/Didgeridoo1_Sus2_Main.wav', 37, 2.0, 1)  # measured: C#2
one('WINE GLASS', 'WIND', 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow/glass2_F#4_Slow_1_Main.wav', 66, 2.0, 1)
one('OCEAN DRUM', 'FOUND', 'Membranophones/Other Membranophones/Ocean Drum/OceanDrum_Sus_1_Mid.wav', 60, 2.0, 1)
one('RATCHET', 'FOUND', I + 'Ratchet/Ratchet1_Crank_rr1_Mid.wav', 60, 0.9)
one('FLEXATONE', 'FOUND', I + 'Flexatone/flexatone1.wav', 72, 1.5)
one('WIND CHIMES', 'FOUND', I + 'Mark Trees/Legacy/windchimes_random.wav', 84, 1.5)
one('SIREN', 'FOUND', 'Aerophones/Free Aerophones/Siren/Main_SirenWhistle-005.wav', 72, 1.5)
one('BOWED METAL', 'FOUND', I + 'Brake Drum/BrakeDrum1_Bowed_rr2_Mid.wav', 64, 2.0, 1)
one('DIDGE BARK', 'FOUND', 'Aerophones/Lip Aerophones/Didgeridoo/Didgeridoo1_Bark1_Main_rr3.wav', 38, 0.6)
one('SLEIGH BELLS', 'FOUND', I + 'Sleigh Bells/Sleighbells_Hit_rr1_Mid.wav', 72, 0.8)
one('SLAPSTICK', 'FOUND', I + 'Slapstick/slapstick_rr1.wav', 60, 0.4)
one('ANVIL', 'FOUND', I + 'Anvil/Anvil_Hit1_v2_rr1_Mid.wav', 72, 0.8)
one('GONG', 'FOUND', I + 'Gong 1/gong_mf.wav', 43, 2.0)
one('TOY WHISTLE', 'FOUND', 'Aerophones/Edge-blown Aerophones/Train Whistle, Toy/Main_TrainLow_Short-001.wav', 72, 0.8)
# new for the STELLATE 88
one('CABASA', 'PERC', I + 'Cabasa/Cabasa1_Hit_rr1_Mid.wav', 69, 0.4)
one('BELL TREE', 'PERC', I + 'Bell Tree/Stroke/BellTree_Stroke_1_Mid.wav', 84, 2.0)
one('VIBRASLAP', 'PERC', I + 'Vibraslap/Legacy/vibraslap_rr1.wav', 58, 1.2)
one('DARBUKA', 'PERC', M + 'Darbuka/Darbuka_1_hit_vl2_rr1.wav', 60, 0.6)
one('DARBUKA TEK', 'PERC', M + 'Darbuka/Darbuka_2_hit_vl2_rr1.wav', 62, 0.4)
one('QUINTO', 'PERC', M + 'Conga/Quinto_HitN_v2_rr1_Sum.wav', 67, 0.5)
one('TUMBA', 'PERC', M + 'Conga/Tumba_HitN_v3_rr1_Sum.wav', 57, 0.6)
one('CONGA SLAP', 'PERC', M + 'Conga/Conga_HitFM_v2_rr1_Sum.wav', 63, 0.4)
one('LOG DRUM LO', 'PERC', I + 'Slit Drum/LogDrumLo_MedM_v2_rr1_Sum.wav', 57, 0.7)
one('BIG SHAKER', 'PERC', I + 'Shaker, Large/LShaker_Shake1D_rr2_Mid.wav', 70, 0.5)
one('FINGER CYMBALS', 'PERC', I + 'Finger Cymbals/Fing_Cymb.wav', 88, 1.5)
one('CLASH CYMBAL', 'DRUM', I + 'Clash Cymbals 1/cymbal_crash1_mf1.wav', 49, 2.2)
one('BRAKE DRUM', 'FOUND', I + 'Brake Drum/BrakeDrum1_Hammer_v2_rr1_Mid.wav', 76, 0.8)
one('HAND BELL', 'FOUND', I + 'Hand Bells, Nepalese/HB_1.wav', 84, 1.4)
# pitched VCSL instruments, several zones
VZ = [
    dict(name='BALAFON', cat='KEYS', secs=1.0, mode='shot', zones=[
        (I + 'Balafon/Hard Mallet/EthnicXylo_hardM_C#3_vl2_rr1_Mid.wav', 49), (I + 'Balafon/Hard Mallet/EthnicXylo_hardM_F3_vl2_rr1_Mid.wav', 53),
        (I + 'Balafon/Hard Mallet/EthnicXylo_hardM_C4_vl2_rr1_Mid.wav', 60), (I + 'Balafon/Hard Mallet/EthnicXylo_hardM_F4_vl2_rr1_Mid.wav', 65),
        (I + 'Balafon/Hard Mallet/EthnicXylo_hardM_C5_vl2_rr1_Mid.wav', 72), (I + 'Balafon/Hard Mallet/EthnicXylo_hardM_F5_vl2_rr1_Mid.wav', 77)]),
    dict(name='HAND CHIMES', cat='KEYS', secs=0.8, mode='tail', zones=[
        (I + 'Hand Chimes/sus_C3_r01_main.wav', 48), (I + 'Hand Chimes/sus_F#3_r01_main.wav', 54), (I + 'Hand Chimes/sus_C4_r01_main.wav', 60),
        (I + 'Hand Chimes/sus_F#4_r01_main.wav', 66), (I + 'Hand Chimes/sus_C5_r01_main.wav', 72), (I + 'Hand Chimes/sus_C6_r01_main.wav', 84)]),
]
BRIGHT_VCSL = {'HAT CLOSED', 'HAT OPEN', 'CYMBAL', 'TAMBOURINE', 'SHAKER', 'TRIANGLE', 'GLOCKENSPIEL', 'WIND CHIMES',
               'SLEIGH BELLS', 'CABASA', 'BELL TREE', 'FINGER CYMBALS', 'CLASH CYMBAL', 'BIG SHAKER', 'HAND BELL'}


# ------------------------------------------------------------------ rendering
def hz(note):
    return 440.0 * 2 ** ((note - 69) / 12)


def make_loop(y, rate, root, secs_loop):
    """A crossfaded loop over the end of y, a whole number of periods of `root` long."""
    per = rate / hz(root)
    L = max(per, secs_loop * rate)
    L = int(round(round(L / per) * per)) if L > per else int(round(per))
    L = max(2, min(L, len(y) // 2))
    return xfade_loop(y, L)


def render(x, ls, le, looped, sr, cents, rate, secs, mode, root):
    """x at sr (native); the region played `cents` from native. -> (float y at `rate`, loop or None)."""
    step0 = sr / rate * 2 ** (cents / 1200)
    maxn = int(secs * rate)
    good_loop = looped and le - ls >= 8 and 0 <= ls < le <= len(x)
    if good_loop:
        L_in = le - ls
        if mode == 'sus':
            L_out = int(round(L_in / step0))
            if L_out >= 2:
                step = L_in / L_out
                out_ls = int(math.ceil(ls / step)) + 1
                if out_ls + L_out <= maxn * 1.3:
                    n = out_ls + L_out
                    reps = int((n * step - ls) / L_in) + 3
                    xe = np.concatenate([x[:le]] + [x[ls:le]] * reps)
                    return resample(xe, step, n), (out_ls, n)
        reps = int(max(0, (maxn * step0 - ls)) / L_in) + 3
        xe = np.concatenate([x[:le]] + [x[ls:le]] * reps)
    else:
        xe = x
    n = int(min(maxn, (len(xe) - 2) / step0))
    y = resample(xe, step0, n)
    if mode == 'shot':
        y = trim_tail(y)
        return fade_out(y, max(64, len(y) // 8)), None
    if mode == 'raw':
        return y, None
    if mode == 'tail':
        return make_loop(y, rate, root, min(0.12, len(y) / rate / 4))
    return make_loop(y, rate, root, min(0.35, len(y) / rate / 3))


def pick_regions(regs):
    """The regions to sound for one key: a linked stereo pair with matching loops summed, else the loudest one."""
    regs = sorted(regs, key=lambda r: r.get(G_ATTEN, 0))
    a = regs[0]
    for b in regs[1:]:
        if b.sample is not a.sample and b.keys == a.keys:
            sa, sb = a.addrs(), b.addrs()
            if sa[1] - sa[0] == sb[1] - sb[0] and sa[3] - sa[2] == sb[3] - sb[2] and sa[2] - sa[0] == sb[2] - sb[0] \
                    and a.root() == b.root() and a.sample.type in (2, 4) and b.sample.type in (2, 4):
                return [a, b]
    return [a]


def region_render(sf, reg_list, key, rate, secs, mode):
    out, lp = None, None
    for r in reg_list:
        st, en, ls, le = r.addrs()
        x = sf.data[st:en].astype(np.float64) / 32768
        g = 10 ** (-r.get(G_ATTEN, 0) / 200)
        y, l = render(x * g, ls - st, le - st, r.looped(), r.sample.rate, r.cents_at(key), rate, secs, mode, key)
        if out is None:
            out, lp = y, l
        else:
            n = min(len(out), len(y))
            out = out[:n] + y[:n]
            if lp and lp[1] > n:
                lp = None
    return out, lp


def zones_for(sf, bank, prog, nz, vel):
    """Pick nz zone roots spread over the preset's range at velocity vel -> [(key, regions)]."""
    regs = [r for r in sf.regions(bank, prog) if r.vels[0] <= vel <= r.vels[1]]
    if not regs:
        regs = sf.regions(bank, prog)
    cands = {}
    for r in regs:
        eff = r.root() - (r.cents_at(r.root())) / 100.0
        k = int(round(min(max(eff, r.keys[0]), r.keys[1])))
        cands.setdefault(k, r)
    keys = sorted(cands)
    if nz == 1:
        # sound effects: the key the sample was made for
        r = max(regs, key=lambda r: r.sample.end - r.sample.start)
        k = int(round(r.root() - r.cents_at(r.root()) / 100))
        k = min(max(k, r.keys[0]), r.keys[1])
        return [(k, pick_regions([q for q in regs if q.keys[0] <= k <= q.keys[1]]))]
    lo, hi = keys[0], keys[-1]
    sparse = len(keys) < nz
    if sparse:  # few recordings: spread over the playable range anyway, the zones transposed copies
        lo = max(min(r.keys[0] for r in regs), 28)  # (band-limited here, so high notes don't alias)
        hi = min(max(r.keys[1] for r in regs), 96)
    chosen = []
    for i in range(nz):
        t = lo + (hi - lo) * (i + 0.5) / nz if nz > 1 else (lo + hi) / 2
        k = min(keys, key=lambda c: abs(c - t))
        if sparse and abs(k - t) > 3:
            k = int(round(t))
        if k not in chosen:
            chosen.append(k)
    chosen.sort()
    out = []
    for k in chosen:
        at = [q for q in regs if q.keys[0] <= k <= q.keys[1]]
        out.append((k, pick_regions(at)))
    return out


# ------------------------------------------------------------------ the pool
pool = []       # int16 arrays
pool_len = 0
seen = {}       # hash -> offset
meta = []


def add_data(y16):
    global pool_len
    h = hashlib.sha1(y16.tobytes()).hexdigest()
    if h in seen:
        return seen[h]
    off = pool_len
    pool.append(y16)
    pool_len += len(y16)
    seen[h] = off
    return off


def to16(y, gain):
    return np.clip(np.round(y * gain * 32767), -32767, 32767).astype('<i2')


def emit_group(name, cat, zones, rate, vel=1, rr=1, group=None):
    """zones: [(root, y, loop)] -> entries with key ranges by midpoints, normalised together."""
    pk = max(np.max(np.abs(y)) for _, y, _ in zones) or 1
    g = PEAK / pk
    zones = sorted(zones, key=lambda z: z[0])
    for i, (root, y, lp) in enumerate(zones):
        lo = 0 if i == 0 else (zones[i - 1][0] + root) // 2 + 1
        hi = 127 if i == len(zones) - 1 else (root + zones[i + 1][0]) // 2
        lead = 0
        if lp is None or lead_silence(y) < lp[0]:
            lead = lead_silence(y)
        y = y[lead:]
        if lp:
            lp = [int(lp[0] - lead), int(lp[1] - lead)]
        d = to16(y, g)
        off = add_data(d)
        meta.append(dict(name=name, group=group or name, cat=cat, vel=vel, rr=rr, rate=rate, root=int(root),
                         loop=lp, offset=off, len=len(d), lo=lo, hi=hi))


def vcsl_file(path):
    fn = path.replace('/', '__')
    for d in VCSL_CACHES:
        p = os.path.join(d, fn)
        if os.path.exists(p):
            return p
    p = os.path.join(VCSL, fn)
    print('  fetching', path, file=sys.stderr)
    urllib.request.urlretrieve(VCSL_URL + urllib.parse.quote(path), p)
    return p


def vcsl_render(path, root, secs, loop, rate):
    x, sr = read_wav(vcsl_file(path))
    x = x.astype(np.float64)
    pk0 = np.max(np.abs(x)) or 1
    st = max(0, int(np.argmax(np.abs(x) > pk0 * 0.02)) - 20)  # trim the silence before the hit
    x = x[st:]
    step = sr / rate
    n = int(min(secs * rate, (len(x) - 2) / step))
    y = resample(x, step, n)
    if loop:  # loop the latter part, crossfaded, a whole number of periods
        return make_loop(y, rate, root, min(0.5, n / rate * 0.4))
    y = trim_tail(y, 0.001)
    return fade_out(y, int(min(0.03 * rate, len(y) // 4))), None


def main():
    sf = SF2(FLUID)
    # melodic FluidR3
    for spec in F:
        prog = spec['prog']
        bank, prog = prog if isinstance(prog, tuple) else (0, prog)
        zs = []
        zr = zones_for(sf, bank, prog, spec['zones'], spec['vel'])
        # 44.1 kHz only where it is asked for and the recording has it
        rate = 44100 if spec['rate'] == 44100 and min(r.sample.rate for _, rs in zr for r in rs) >= 44100 else 32000
        for key, regs in zr:
            y, lp = region_render(sf, regs, key, rate, spec['secs'], spec['mode'])
            zs.append((key, y, lp))
        emit_group(spec['name'], spec['cat'], zs, rate)
        print(f"{spec['name']:16s} {len(zs)} zones", file=sys.stderr)
    # FELT PIANO: the grand's soft layer, darker and with a softer attack
    zs = []
    for key, regs in zones_for(sf, 0, 0, 5, 30):
        y, _ = region_render(sf, regs, key, 32000, 1.4, 'raw')
        cut = 900 * 2 ** ((key - 60) / 24)
        y = onepole_lp(y, cut, 32000)
        y = y * np.minimum(1, np.arange(len(y)) / (0.012 * 32000))
        y, lp = make_loop(y, 32000, key, 0.12)
        zs.append((key, y, lp))
    emit_group('FELT PIANO', 'PIANO', zs, 32000)
    print('FELT PIANO', file=sys.stderr)
    # FreePats
    for spec in P:
        path = glob.glob(os.path.join(FREEPATS, spec['pat']))[0]
        fp = SF2(path)
        (bank, prog) = sorted(fp.presets)[0]
        zs = []
        for key, regs in zones_for(fp, bank, prog, spec['zones'], 100):
            y, lp = region_render(fp, regs, key, 32000, spec['secs'], spec['mode'])
            zs.append((key, y, lp))
        emit_group(spec['name'], spec['cat'], zs, 32000)
        print(f"{spec['name']:16s} {len(zs)} zones (FreePats)", file=sys.stderr)
    # drum kits
    for kit, prog in KITS:
        done = {}
        for part, note in PARTS:
            regs = sf.find(128, prog, note, 100)
            if not regs:
                continue
            sig = tuple(sorted((r.sample.start, r.cents_at(note)) for r in regs))
            if part in ('KICK 2', 'SNARE 2'):
                main_note = 36 if part == 'KICK 2' else 38
                if done.get(main_note) == sig:
                    continue
            done[note] = sig
            rate = 44100 if part in BRIGHT_PARTS and max(r.sample.rate for r in regs) >= 44100 else 32000
            secs = PART_SECS.get(part, 0.8)
            out = None
            for r in regs:  # drum layers all sound
                st, en, ls, le = r.addrs()
                x = sf.data[st:en].astype(np.float64) / 32768 * 10 ** (-r.get(G_ATTEN, 0) / 200)
                y, _ = render(x, ls - st, le - st, r.looped(), r.sample.rate, r.cents_at(note), rate, secs, 'shot', note)
                out = y if out is None else (np.pad(out, (0, max(0, len(y) - len(out)))) + np.pad(y, (0, max(0, len(out) - len(y)))))
            out = fade_out(trim_tail(out), max(64, len(out) // 10))
            emit_group(f'{kit} {part}', 'DRUM', [(note, out, None)], rate)
        print(f'kit {kit}', file=sys.stderr)
    # VCSL
    groups = {}
    for v in V:
        groups.setdefault(v['name'], []).append(v)
    for name, vs in groups.items():
        rate = 44100 if name in BRIGHT_VCSL else 32000
        rend = [(v, *vcsl_render(v['path'], v['root'], v['secs'], v['loop'], rate)) for v in vs]
        layered = any(v['vel'] == 2 for v in vs)
        for v, y, lp in rend:  # each hit normalised; a soft layer kept softer than the hard one
            d = to16(y, PEAK / (np.max(np.abs(y)) or 1) * (0.6 if layered and v['vel'] == 1 else 1))
            off = add_data(d)
            meta.append(dict(name=name, group=name, cat=v['cat'], vel=v['vel'], rr=v['rr'], rate=rate, root=v['root'],
                             loop=list(lp) if lp else None, offset=off, len=len(d), lo=0, hi=127))
        print(f'{name:16s} VCSL', file=sys.stderr)
    for spec in VZ:
        zs = []
        rate = 32000
        for path, root in spec['zones']:
            y, lp = vcsl_render(path, root, spec['secs'], spec['mode'] == 'tail', rate)
            zs.append((root, y, lp))
        emit_group(spec['name'], spec['cat'], zs, rate)
        print(f"{spec['name']:16s} VCSL zones", file=sys.stderr)

    data = np.concatenate(pool)
    write_wav(os.path.join(OUT, 'samples.wav'), data, 44100)
    with open(os.path.join(OUT, 'samples.json'), 'w') as f:
        f.write('[\n' + ',\n'.join(json.dumps(m, separators=(',', ':')) for m in meta) + '\n]\n')
    # each pitched zone's tuning, measured, as `tune` (cents above its root)
    from tune_library import tune
    tune(OUT)
    # the size table, by category (bytes counted once even when shared)
    by = {}
    counted = set()
    for m in meta:
        c = by.setdefault(m['cat'], [0, 0, set()])
        c[2].add(m['group'])
        if m['offset'] in counted:
            continue
        counted.add(m['offset'])
        c[0] += m['len']
        c[1] += m['len'] / m['rate']
    print(f"{'cat':8s} {'groups':>6s} {'MB':>7s} {'secs':>8s}", file=sys.stderr)
    for k, (n, s, g) in sorted(by.items()):
        print(f'{k:8s} {len(g):6d} {n * 2 / 1e6:7.2f} {s:8.1f}', file=sys.stderr)
    print(f"total {len(set(m['group'] for m in meta))} groups, {len(meta)} zones, {len(data)} samples, "
          f"{os.path.getsize(os.path.join(OUT, 'samples.wav')) / 1e6:.2f} MB", file=sys.stderr)


main()
