# Converts Stellate's genres (aboard-io/stellate-lilguys: stellate/genres.json + stellate/cycles.json) into
# ui/genres.json for the STELLATE 88 band composer (ui/stellate.js).
#
#   python3 -I tools/make_genres.py <lilguys>/stellate/genres.json <lilguys>/stellate/cycles.json ui/genres.json \
#       [genre-coords.js] [<stellate>/nukernel/genres]
#   (genre-coords.js: the old star map, app/starcruise/genre-coords.js at commit f0f9d89 of aboard-io/stellate)
#
# The source holds 87 templates written out in full and 429 variants that name their template in `base` and
# say only what differs. Here every variant is resolved over its base, so each record is complete; `family`
# is the template it came from (the template itself for a template). Named chord cycles are spelled out
# (their names kept in `cycleNames`), and the drum lanes are split into an object, a lane a letter.
import json, sys

src, cyc_path, out = sys.argv[1], sys.argv[2], sys.argv[3]
genres = json.load(open(src))
cycles = json.load(open(cyc_path))
by_name = {g['name']: g for g in genres}

DEFAULTS = {  # what the firmware assumes when a template leaves a field out
    'meter': '44', 'mode': 'AEO', 'subj': None, 'follow': 'DEG', 'chord': 'PLAIN', 'plan': 'SONG', 'secbars': 8,
    'hold': 0, 'anchor': 0, 'keys': 'STAB', 'walk': 0, 'sent': 'VARY', 'kit': 'STD', 'amp': 'NONE', 'flags': [],
    'glue': 4, 'swing': 0, 'key': 0,
}
ORDER = ['name', 'family', 'bpm', 'swing', 'key', 'meter', 'mode', 'subj', 'follow', 'chord', 'plan', 'secbars',
         'hold', 'anchor', 'keys', 'walk', 'sent', 'kit', 'cycles', 'cycleNames', 'sounds', 'who', 'look', 'amp',
         'flags', 'drums', 'themes', 'glue', 'trim', 'tone', 'colour']


def resolve(g, seen=()):
    if 'base' not in g:
        r = dict(DEFAULTS)
        r.update(g)
        r['family'] = g['name']
        return r
    if g['base'] in seen:
        raise SystemExit('base loop at ' + g['name'])
    r = resolve(by_name[g['base']], seen + (g['name'],))
    r.update({k: v for k, v in g.items() if k != 'base'})
    r['family'] = r.get('family') or g['base']
    return r


def lanes(s, steps):
    out, i = {}, 0
    while i < len(s):
        out[s[i]] = s[i + 1:i + 1 + steps]
        i += 1 + steps
    return out


recs = []
for g in genres:
    r = resolve(g)
    if r['subj'] is None:
        r['subj'] = r['mode']
    steps = 12 if r['meter'] in ('34', '128') else 16
    names, degs = [], []
    for c in r['cycles']:
        if isinstance(c, str):
            names.append(c)
            degs.append(cycles[c])
        else:
            names.append(None)
            degs.append(c)
    r['cycles'], r['cycleNames'] = degs, names
    r['drums'] = lanes(r.get('drums') or '', steps)
    r['themes'] = [t[:16] for t in r['themes']]
    recs.append({k: r[k] for k in ORDER if k in r})

# ---- the star map: every genre a point (x, y in 0..1), from Stellate's own genre space
# Stellate's star map (aboard-io/stellate f0f9d89:app/starcruise/genre-coords.js) placed 274 genres in 3D by PCA of
# their measured features. Its web genres (nukernel/genres/*.json) name weighted `parents`; a genre not on the map
# sits at its parents' weighted centre. A lilguys genre takes its own point, or the web genre it was imported from,
# else its template's point, nudged. x, y are the first two axes, scaled to 0..1.
import hashlib, os, re, glob

def nm(s):
    return re.sub(r'[^a-z0-9]', '', s.lower())

coords_js = sys.argv[4] if len(sys.argv) > 4 else None
web_dir = sys.argv[5] if len(sys.argv) > 5 else None
C = {}
if coords_js:
    for m in re.finditer(r'^\s+"?(\w+)"?: \[([^\]]+)\]', open(coords_js).read(), re.M):
        C[m.group(1)] = [float(x) for x in m.group(2).split(',')]
WEB = {}
if web_dir:
    for f in glob.glob(os.path.join(web_dir, '*.json')):
        try:
            WEB[os.path.basename(f)[:-5]] = json.load(open(f))
        except Exception:
            pass
memo = {}

def web_point(k, depth=0):
    if k in C:
        return C[k]
    if k in memo:
        return memo[k]
    if depth > 6 or k not in WEB:
        return None
    memo[k] = None
    w = WEB[k]
    ps = w.get('parents') or {}
    if isinstance(ps, list):
        ps = {p: 1 for p in ps}
    acc, tot = [0, 0, 0], 0
    for p, wt in ps.items():
        q = web_point(p, depth + 1)
        if q and isinstance(wt, (int, float)) and wt > 0:
            acc = [a + wt * b for a, b in zip(acc, q)]
            tot += wt
    if not tot and w.get('near'):
        q = web_point(w['near'], depth + 1)
        if q:
            acc, tot = q, 1
    memo[k] = [a / tot for a in acc] if tot else None
    return memo[k]

def jitter(name, r):
    h = hashlib.md5(name.encode()).digest()
    return [(h[i] / 255 - 0.5) * 2 * r for i in range(3)]

point, how = {}, {}
for r in recs:
    k = nm(r['name'])
    cand = [k] + sorted([w for w in list(C) + list(WEB) if len(k) >= 8 and w.startswith(k)], key=len)[:1]
    for c in cand:
        p = web_point(c)
        if p:
            point[r['name']], how[r['name']] = p, 'map' if c in C else 'parents'
            break
for r in recs:  # the rest: next to their template (or, for a template, the nearest genre by its sound)
    if r['name'] in point:
        continue
    f = point.get(r['family']) if r['family'] != r['name'] else None
    if not f:
        best, bd = None, 1e9
        for o in recs:
            if o['name'] in point:
                d = abs(o['bpm'] - r['bpm']) / 20 + (o['mode'] != r['mode']) + (o['plan'] != r['plan']) + \
                    len(set(o['sounds']) ^ set(r['sounds'])) / 2 + (o['meter'] != r['meter']) * 2
                if d < bd:
                    best, bd = o['name'], d
        f = point[best]
    point[r['name']] = [a + b for a, b in zip(f, jitter(r['name'], 6))]
    how[r['name']] = 'near ' + r['family']
xs = [p[0] for p in point.values()]
ys = [p[1] for p in point.values()]
for r in recs:
    p = point[r['name']]
    r['x'] = round((p[0] - min(xs)) / (max(xs) - min(xs) or 1), 4)
    r['y'] = round(1 - (p[1] - min(ys)) / (max(ys) - min(ys) or 1), 4)
    r['placed'] = how[r['name']]
# kin: Stellate's PRESETS order, each template followed by the genres made from it; parent and kin links
order, kids = [], {}
for g in genres:
    kids.setdefault(g.get('base') or g['name'], []).append(g['name'])
for g in genres:
    if 'base' not in g:
        order += kids[g['name']]
for i, n in enumerate(order):
    rec = next(r for r in recs if r['name'] == n)
    rec['order'] = i
for r in recs:
    r['parent'] = r['family'] if r['family'] != r['name'] else None
    fam = [n for n in kids.get(r['family'], []) if n != r['name']]
    if r['parent'] is None:
        r['kin'] = fam
    else:
        fam.sort(key=lambda n: (point[n][0] - point[r['name']][0]) ** 2 + (point[n][1] - point[r['name']][1]) ** 2)
        r['kin'] = [r['family']] + [n for n in fam if n != r['family']][:5]
recs.sort(key=lambda r: r['order'])
print('placed:', {k: sum(1 for v in how.values() if v.split()[0] == k) for k in ('map', 'parents', 'near')})

# ---- the years and places: when and where each genre began, from Stellate's own anchors
# Each Stellate genre is anchored to a place and a year in its label ("Kingston 1969", "Ur 2500 BC": nukernel/genres/*.json,
# and atlas.js's WHEN table baked from genres.js). A lilguys genre is found by the name the importer gave it (Wikipedia's
# title as nukernel/wiki.js names it, shortened as lilguys tools/import_web_genres.py shortens it), or by its key. One
# with no anchor takes a year not in dispute (COMMON), else its template's. Years are signed integers: -2500 is 2500 BC.
import unicodedata
ST = os.path.dirname(web_dir.rstrip('/')) if web_dir else None
WIKI, LAB = {}, {}
if ST:
    for line in open(os.path.join(ST, 'wiki.js'), encoding='utf8'):
        m = re.match(r'^\s+"(\w+)": (\{.*\}),?\s*$', line)
        if m:
            try:
                WIKI[m.group(1)] = json.loads(m.group(2))
            except Exception:
                pass
    for k, d in WEB.items():
        if isinstance(d, dict) and d.get('label'):
            LAB[k] = d['label']
    for m in re.finditer(r'^\s+(\w+):\s+\{ place: "([^"]*)", year: (-?\d+) \}', open(os.path.join(ST, 'atlas.js'), encoding='utf8').read(), re.M):
        y = int(m.group(3))
        LAB.setdefault(m.group(1), m.group(2) + ' ' + (str(y) if y >= 0 else str(-y) + ' BC'))
SAME = {"acid": "ACID HOUSE", "dnb": "DRUM+BASS", "chiptune": "CHIP", "krautrock": "KRAUT", "psychedelic": "PSYCH",
        "newjackswing": "NEW JACK", "gfunk": "G-FUNK", "ukgarage": "UK GARAGE", "surfrock": "SURF", "lofihiphop": "LO-FI"}
NAMES = {"politicalhiphop": "CONSCIOUS", "contemporaryrnb": "R&B", "rnb": "R&B", "blueeyedsoul": "BLUE-EYED",
         "breakingnews": "NEWS THEME", "tinpanalley": "TIN PAN", "newwaveprog": "NEWWAVE PROG", "conscious": "CONSCIOUS",
         "secondapratica": "SECONDA PRAT", "territoryband": "TERRITORY", "colognescool": "COLOGNE", "rockenespanol": "ROCK ESPANOL",
         "nhacvang": "NHAC VANG", "beatgroup": "BEAT GROUP", "worldfolk": "WORLD FOLK"}
ABBR = [("CONTEMPORARY", "CONTEMP"), ("PROGRESSIVE", "PROG"), ("PSYCHEDELIC", "PSYCH"), ("ALTERNATIVE", "ALT"),
        ("ELECTRONIC", "ELECTRO"), ("INDUSTRIAL", "INDUS"), ("SYMPHONIC", "SYMPH"), ("ORCHESTRAL", "ORCH"),
        ("TRADITIONAL", "TRAD"), ("CLASSICAL", "CLASSIC"), ("AMERICAN", "AM"), ("SOUTHERN", "STHN"), ("NORTHERN", "NTHN"),
        ("COUNTRY", "CTRY"), ("POLYPHONY", "POLY"), ("POLYCHORAL", "POLYCHOR"), ("ORIENTED", "ORIENT"), ("INSTRUMENTAL", "INSTR"),
        ("SINGER-SONGWRITER", "SONGWRITER"), ("TRADITION", "TRAD"), ("MOUNTAIN", "MTN"), ("NEOTRADITIONAL", "NEOTRAD"),
        ("CONTINENTAL", "CONT"), ("SOPHISTI-POP", "SOPHISTIPOP"), ("ENGLISH", "ENG"), ("JAPANESE", "J"), ("CHINESE", "CHN"),
        ("ANDALUSIAN", "ANDALUS"), ("CONCERTO", "CONC"), ("QUARTET", "QT"), ("WESTERN", "WEST"), ("SOUNDTRACK", "SCORE"),
        ("SEPTEMBER", "SEPT"), ("POPULAR", "POP"), ("PERFORMANCE", "PERF"), ("MOVEMENT", "MVT")]
DROP = (" MUSIC", " (MUSIC)", " (GENRE)", " STYLE", " SONG")


def wtitle(k):
    w = WIKI.get(k)
    return (w.get('as') or w.get('title') or k).replace('_', ' ') if w else k


def short_name(t, gid):  # the importer's naming, so a lilguys name finds the Stellate genre it came from
    n = unicodedata.normalize("NFKD", t or gid).encode("ascii", "ignore").decode().upper()
    n = re.sub(r"\s*#\d+$", "", re.sub(r"\s*\(.*?\)", "", n))
    for d in DROP:
        if n.endswith(d) and len(n) > len(d) + 2:
            n = n[:-len(d)]
    n = n.replace(" AND ", " & ")
    for a, b in ABBR:
        if len(n) <= 12:
            break
        n = re.sub(r"\b" + re.escape(a) + r"\b", b, n)
    lossy = len(n) > 12
    while len(n) > 12 and " " in n:
        n = re.sub(r"\s+(&|OF|THE|EN|DE)$", "", n.rsplit(" ", 1)[0])
    if lossy and len(gid) <= 12:
        n = gid.upper()
    return NAMES.get(gid, n)[:12].strip()


BYNAME = {}
for k in LAB:
    for cand in (short_name(wtitle(k), k), SAME.get(k, ''), k.upper()[:12]):
        if cand:
            BYNAME.setdefault(cand, k)
# the templates Stellate has no anchor for: years not in dispute
COMMON = {'SOUL': 1959, 'SURF': 1961, 'METAL': 1968, 'JAZZ WALTZ': 1957, 'JIG': 1600, 'MINUET': 1650, 'BREAKBEAT': 1990,
          'TAMBOURINE': 1959, 'SPY': 1962, 'ORCHESTRAL': 1750, 'NEO-SOUL': 1995, 'DEEP HOUSE': 1985, 'PSYCH': 1966, 'RAGA': 1200}
LABEL_RE = re.compile(r'^(.+?)\s+(?:(\d{1,5})\s+BC|(\d{3,4}))$')   # atlas.js's own reading of a label
for r in recs:
    k = BYNAME.get(r['name']) or (nm(r['name']) if nm(r['name']) in LAB else None) or BYNAME.get(re.sub(r'\s+\d+$', '', r['name']))
    m = LABEL_RE.match(LAB[k]) if k else None
    if m:
        r['year'] = -int(m.group(2)) if m.group(2) else int(m.group(3))
        r['place'] = m.group(1)
        r['yearSource'] = 'stellate'
    elif r['name'] in COMMON:
        r['year'], r['yearSource'] = COMMON[r['name']], 'common'
RELATED = {'SLOW BLUES': 'BLUES'}   # (a template with no anchor of its own, whose kin is clear)
for r in recs:
    if 'year' not in r:
        f = next((x for x in recs if x['name'] == RELATED.get(r['name'], r['family'])), None)
        if f and 'year' in f:
            r['year'], r['yearSource'] = f['year'], 'parent'
            if f.get('place'):
                r['place'] = f['place']
src_count = {}
for r in recs:
    src_count[r.get('yearSource', 'none')] = src_count.get(r.get('yearSource', 'none'), 0) + 1
print('years:', src_count)

doc = {
    'about': 'The 516 Stellate genres (aboard-io/stellate-lilguys stellate/genres.json and cycles.json), each '
             'resolved over its template. See docs/STELLATE88.md section 8 and ui/stellate.js.',
    'fields': {
        'meter': '44, 34 (3/4 on 12 sixteenths) or 128 (12/8 on 12 triplet eighths)',
        'mode': 'the chords\' mode: ION DOR PHR LYD MIX AEO HAR (subj: the scale the themes walk, also PENT PMAJ BLUES)',
        'follow': 'DEG: themes move with the chord by scale degrees; SEMI: by semitones; NONE: modal, they stay',
        'chord': 'PLAIN triads, SEVENS, NINE, DOM7 (every chord a dominant seventh), JAZZ (sevenths, V a dominant)',
        'plan': 'the form: SONG DANCE HEAD BLUES DUB ARC', 'secbars': 'bars in a full section',
        'hold': '1: a cycle that changes every bar holds each chord two bars',
        'keys': 'STAB: the third chair plays its theme as chords; LINE: as a line', 'walk': '1: the bass walks in solos',
        'sent': 'the lead\'s sentence: VARY LONG HOLD AABB', 'kit': 'the drum kit\'s character',
        'cycles': 'chord roots a bar, degrees of the mode from 0: verse, chorus, bridge',
        'sounds': 'ENGINE:PRESET for drums, bass, third chair, lead', 'who': 'who sits in chairs 1..3',
        'drums': 'lanes: K kick S snare C clap H hat O open hat T tom R rim B bell; x a hit, X accented',
        'themes': 'bass, third chair, lead: a step a character, . rest, - hold, 1..9 degrees, a..i degrees -1..-9',
        'trim': 'each member\'s balance, half dB', 'tone': 'each member\'s low-pass, 0 none .. 3 darker',
        'x': 'the star map, 0..1 (Stellate\'s genre space: its first two axes)', 'y': 'the star map, 0..1',
        'placed': 'map: on Stellate\'s star map; parents: at its web genre\'s parents\' weighted centre; near X: by its template',
        'order': 'Stellate\'s kin order: each template followed by the genres made from it', 'parent': 'the template it was made from',
        'kin': 'a template: the genres made from it; a variant: its template and its nearest siblings on the map',
        'year': 'when it began: a signed integer, negative for BC (-2500 is 2500 BC)', 'place': 'where it began (Stellate\'s anchor)',
        'yearSource': 'stellate: Stellate\'s own anchor; common: a year not in dispute; parent: its template\'s',
        'colour': 'per member: [insert, insert amount, insert mix, chorus, delay, reverb, lfo, lfo amount, lfo sync, pan]',
    },
    'genres': recs,
}
with open(out, 'w') as f:  # a genre a line: compact, and a diff shows which genre changed
    f.write('{\n')
    for k in ('about', 'fields'):
        f.write(json.dumps(k) + ': ' + json.dumps(doc[k], separators=(',', ':')) + ',\n')
    f.write('"genres": [\n')
    f.write(',\n'.join(json.dumps(r, separators=(',', ':')) for r in recs))
    f.write('\n]}\n')
print(len(recs), 'genres ->', out)
