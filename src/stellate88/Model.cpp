#include "Model.h"
#include <algorithm>
#include <cctype>
#include <cstdio>
#include <cstring>
#include <map>

namespace s88 {

const float RATIOS[20] = { 0.25f, 0.5f, 0.75f, 1, 1.5f, 2, 2.5f, 3, 3.5f, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16 };

// mods[i]: the operators modulating operator i; out: the ones you hear; ring: multiplies instead of modulating
// (FEEDBACK LOOP's A reads D's previous sample, since D is computed after it)
const Algo ALGOS[numAlgos] = {
    { "STACK",             { {}, { 0 }, { 1 }, { 2 } },    { 0, 1, 1, 1 }, { false, false, false, true }, {} },
    { "TWO INTO TWO",      { {}, {}, { 0, 1 }, { 2 } },    { 0, 0, 2, 1 }, { false, false, false, true }, {} },
    { "TWO PAIRS",         { {}, { 0 }, {}, { 2 } },       { 0, 1, 0, 1 }, { false, true, false, true }, {} },
    { "THREE AND ONE",     { {}, { 0 }, { 1 }, {} },       { 0, 1, 1, 0 }, { false, false, true, true }, {} },
    { "ONE TO THREE",      { {}, { 0 }, { 0 }, { 0 } },    { 0, 1, 1, 1 }, { false, true, true, true }, {} },
    { "PAIR AND TWO",      { {}, { 0 }, {}, {} },          { 0, 1, 0, 0 }, { false, true, true, true }, {} },
    { "Y",                 { {}, { 0 }, {}, { 1, 2 } },    { 0, 1, 0, 2 }, { false, false, false, true }, {} },
    { "RING",              { {}, { 0 }, {}, { 2 } },       { 0, 1, 0, 1 }, { false, true, false, true }, { false, true, false, true } },
    { "FEEDBACK LOOP",     { { 3 }, { 0 }, { 1 }, { 2 } }, { 1, 1, 1, 1 }, { false, false, false, true }, {} },
    { "THREE TO ONE",      { {}, {}, {}, { 0, 1, 2 } },    { 0, 0, 0, 3 }, { false, false, false, true }, {} },
    { "CHAIN AND CARRIER", { {}, { 0 }, { 1 }, {} },       { 0, 1, 1, 0 }, { false, false, true, true }, {} },
    { "LAYER",             { {}, {}, {}, {} },             { 0, 0, 0, 0 }, { true, true, true, true }, {} },
};

const double SYNC_BEATS[13] = { 0, 16, 8, 4, 2, 1, 0.5, 0.25, 0.125, 2.0 / 3, 1.0 / 3, 1.0 / 6, 0.75 };
const double DIV_STEPS[5] = { 2, 1, 0.5, 4.0 / 3, 2.0 / 3 };
const double ECHO_BEATS[6] = { 0.25, 0.5, 0.75, 1, 1.5, 2 };
const char* const FX_NAMES[FX_COUNT] = { "OFF", "HALL", "PLATE", "ROOM", "GATED", "ECHO", "PING-PONG", "ENSEMBLE", "FLANGER", "PHASER", "CRUSHER", "DRIVE" };
const char* const OP_TYPE_NAMES[OP_TYPE_COUNT] = { "OFF", "OSC", "FM", "TABLE", "PD", "PLUCK", "SAMPLE", "VOICE", "DRUM" };


// ------------------------------------------------------------------ song from JSON
namespace {
float num(const Json& j, const char* k, float d) { return float(j[k].num(d)); }
int inum(const Json& j, const char* k, int d) { return j[k].integer(d); }

Env envFrom(const Json& j, Env d) {
    if (!j.isObject()) return d;
    return { num(j, "a", d.a), num(j, "d", d.d), num(j, "s", d.s), num(j, "r", d.r) };
}

int opType(const Json& j) {
    const std::string t = j.str("OFF");
    for (int i = 0; i < OP_TYPE_COUNT; ++i) if (t == OP_TYPE_NAMES[i]) return i;
    return OP_OFF;
}

Op::Morph morphFrom(const Json& j) {
    Op::Morph m;
    if (!j.isObject()) return m;
    m.on = inum(j, "on", 0);
    m.from = clampf(num(j, "from", 0), 0, 7);
    m.loop = std::clamp(inum(j, "loop", 0), 0, 3);
    for (const auto& st : j["stages"].items()) {
        if (m.n >= int(m.st.size()) || !st.isObject()) continue;
        Op::Stage& g = m.st[size_t(m.n++)];
        g.to = clampf(num(st, "to", 0), 0, 7);
        g.time = clampf(num(st, "time", 400), 0, 60000);
        g.sync = std::clamp(inum(st, "sync", 0), 0, 12);
    }
    return m;
}

// version 1: OSC waves 8..10 were the SAW, SQUARE and DRAWN tables; VOICE's unison was its singers
Op opFrom(const Json& j, int version) {
    Op o;
    if (!j.isObject()) return o;
    int type = opType(j["type"]);
    int wave = inum(j, "wave", 0);
    if (type == OP_OSC && wave >= 8 && wave <= 10) {
        static const char* const names[3] = { "SAW", "SQUARE", "DRAWN" };
        type = OP_TABLE;
        o.table = names[wave - 8];
        wave = 0;
    }
    applyTypeDefaults(o, type);
    const int waves = type == OP_OSC ? W_COUNT : type == OP_PD ? PD_COUNT : type == OP_PLUCK ? PL_COUNT : type == OP_DRUM ? DR_COUNT : 1;
    o.wave = std::clamp(wave, 0, waves - 1);
    o.pos = num(j, "pos", o.pos);
    o.ratio = std::clamp(inum(j, "ratio", 3), 0, 19);
    o.fine = num(j, "fine", 0);
    o.fixed = inum(j, "fixed", 0);
    o.hz = num(j, "hz", 440);
    o.level = num(j, "level", 100);
    o.fb = num(j, "fb", 0);
    o.unison = std::clamp(inum(j, "unison", 1), 1, 8);
    o.detune = num(j, "detune", 12);
    o.pan = num(j, "pan", 0);
    o.pw = num(j, "pw", 50);
    o.bend = num(j, "bend", 0);
    if (j["sample"].isString()) o.sampleName = j["sample"].str(); // a library group, by name
    else o.sample = std::max(0, inum(j, "sample", 0));           // version 1: an index
    o.rrMode = std::clamp(inum(j, "rrMode", 1), 0, 3);
    o.slice = inum(j, "slice", -1);
    o.start = num(j, "start", 0);
    o.rev = inum(j, "rev", 0);
    o.keytrack = inum(j, "keytrack", o.keytrack);
    o.vel = num(j, "vel", 50);
    o.vowel = num(j, "vowel", 0);
    o.cons = num(j, "cons", 100);
    o.breath = num(j, "breath", 0);
    o.env = envFrom(j["env"], Env {});
    if (j["table"].isString() && !j["table"].str().empty()) o.table = j["table"].str();
    o.morph = morphFrom(j["morph"]);
    o.damp = clampf(num(j, "damp", o.damp), 0, 100);
    o.snap = clampf(num(j, "snap", o.snap), 0, 100);
    o.choir = std::clamp(inum(j, "choir", version < 2 && type == OP_VOICE ? std::min(4, o.unison) : o.choir), 1, 4);
    o.harmony = std::clamp(inum(j, "harmony", o.harmony), 0, HM_COUNT - 1);
    o.voiceType = std::clamp(inum(j, "voiceType", o.voiceType), 0, VT_COUNT - 1);
    if (version < 2 && type == OP_VOICE) o.unison = 1;
    return o;
}

Lfo lfoFrom(const Json& j, int k) {
    Lfo l;
    if (k == 1) { l.shape = 7; l.rate = 30; }
    if (!j.isObject()) return l;
    l.shape = std::clamp(inum(j, "shape", l.shape), 0, 11);
    l.rate = num(j, "rate", l.rate);
    l.sync = std::clamp(inum(j, "sync", 0), 0, 12);
    l.delay = num(j, "delay", 0);
    l.retrig = inum(j, "retrig", 1);
    l.uni = inum(j, "uni", 0);
    return l;
}

NoteEv noteFrom(const Json& j) {
    NoteEv n;
    if (j.isArray()) { // the compact form engine.js's pattern() takes: [s, n, l, v, p, c, r, o]
        n.s = j[0].integer(0); n.n = j[1].integer(60);
        n.l = j[2].integer(0) ? j[2].integer(1) : 1; n.v = j[3].integer(0) ? j[3].integer(100) : 100;
        n.p = j[4].isNull() ? 100 : j[4].integer(100); n.c = j[5].integer(0); n.r = j[6].integer(0) ? j[6].integer(1) : 1; n.o = float(j[7].num(0));
    } else {
        n.s = inum(j, "s", 0); n.n = inum(j, "n", 60); n.l = std::max(1, inum(j, "l", 1)); n.v = inum(j, "v", 100);
        n.p = inum(j, "p", 100); n.c = inum(j, "c", 0); n.r = std::max(1, inum(j, "r", 1)); n.o = num(j, "o", 0);
    }
    if (j.isObject()) { n.g = inum(j, "g", 0) ? 1 : 0; n.a = inum(j, "a", 0) ? 1 : 0; }
    n.v = std::clamp(n.v, 1, 127);
    n.r = std::clamp(n.r, 1, 16);
    n.o = clampf(n.o, -50, 50);
    return n;
}

Pattern patternFrom(const Json& j) {
    Pattern p;
    p.name = j["name"].str("A");
    p.len = std::clamp(inum(j, "len", 16), 1, 256);
    for (const auto& n : j["notes"].items()) {
        NoteEv e = noteFrom(n);
        if (e.s >= 0 && e.s < p.len) p.notes.push_back(e);
    }
    const Json& lane = j["lane"];
    p.lane.dst = lane.isObject() ? inum(lane, "dst", 0) : 0;
    p.lane.vals.assign(size_t(p.len), -1);
    if (lane.isObject())
        for (size_t i = 0; i < lane["vals"].size() && i < size_t(p.len); ++i) p.lane.vals[i] = lane["vals"][i].integer(-1);
    return p;
}

void prepareWords(Track& t) {
    t.words.clear();
    t.allSegs.clear();
    auto words = lyricWords(t.lyric.empty() ? std::string("ah") : t.lyric);
    Seg pause;
    phoneme("_", pause);
    pause.dur = 60;
    for (const auto& w : words) {
        Word wd { w, wordSegments(w) };
        for (const auto& s : wd.segs) t.allSegs.push_back(s);
        t.allSegs.push_back(pause);
        t.words.push_back(std::move(wd));
    }
}
} // namespace

void applyTypeDefaults(Op& o, int type) {
    o.type = type;
    switch (type) {
    case OP_PD: o.pos = 64; break;    // the DCW halfway
    case OP_PLUCK: o.pos = 90; break; // brightness
    case OP_DRUM: o.pos = 64; break;  // the circuit's own tone
    default: break;
    }
}

Patch patchFromJson(const Json& j, int version) {
    Patch p;
    if (j.isObject()) {
        p.name = j["name"].str("INIT");
        int algo = inum(j, "algo", ALGO_LAYER);
        if (version < 2 && algo == 7) algo = ALGO_LAYER; // version 1 had 8 algorithms, LAYER last
        p.algo = std::clamp(algo, 0, numAlgos - 1);
        p.filter = std::clamp(inum(j, "filter", 1), 0, 5);
        p.cut = num(j, "cut", 110); p.res = num(j, "res", 10); p.drive = num(j, "drive", 0);
        p.grit = inum(j, "grit", 0);
        p.keytrack = num(j, "keytrack", 30); p.fenv = num(j, "fenv", 0);
        p.menv = envFrom(j["menv"], Env { 5, 300, 0, 300 });
        p.glide = std::max(0.f, num(j, "glide", 0));
        p.glideMode = std::clamp(inum(j, "glideMode", GM_ALWAYS), 0, 2);
        p.accent = clampf(num(j, "accent", 50), 0, 100);
        p.panMode = std::clamp(inum(j, "panMode", 0), 0, 3);
        p.width = num(j, "width", 30);
        const int bits = inum(j, "bits", 16);
        p.bits = std::clamp(version < 2 ? (bits >= 12 ? 16 : bits) : bits, 8, 16); // version 1: 12 bits was clean
        p.rate = std::clamp(inum(j, "rate", 0), 0, 3);
        p.crush = num(j, "crush", 0); p.age = num(j, "age", 0); p.level = num(j, "level", 90);
        p.note = inum(j, "note", 60); p.choke = inum(j, "choke", 0);
        const Json& sp = j["speech"];
        if (sp.isObject()) p.speech = { num(sp, "rate", 100), num(sp, "size", 100), num(sp, "vib", 30), num(sp, "glide", 35) };
        for (int k = 0; k < numOps; ++k) p.ops[size_t(k)] = opFrom(j["ops"][size_t(k)], version);
        for (int k = 0; k < 2; ++k) p.lfo[size_t(k)] = lfoFrom(j["lfo"][size_t(k)], k);
        for (int k = 0; k < 6; ++k) {
            const Json& r = j["mod"][size_t(k)];
            if (r.isObject()) p.mod[size_t(k)] = { std::clamp(inum(r, "src", 0), 0, 11), std::clamp(inum(r, "dst", 0), 0, 20), num(r, "amt", 0) };
        }
    } else {
        p.lfo[1] = lfoFrom(Json(), 1);
    }
    p.cost = 0;
    for (const auto& o : p.ops)
        if (o.type != OP_OFF) p.cost += o.type == OP_VOICE ? o.choir : o.type == OP_PLUCK || o.type == OP_DRUM ? 1 : o.unison;
    return p;
}

void resolveTables(Song& s, const TableRom* rom) {
    auto find = [&](const std::string& name) -> const WaveSet* {
        for (const auto& t : s.tables) if (t.name == name && t.frames > 0) return &t;
        if (rom != nullptr) {
            if (const WaveSet* w = rom->find(name)) return w;
            if (!rom->sets.empty()) return &rom->sets[0];
        }
        return nullptr;
    };
    for (auto& tr : s.tracks) {
        for (auto& o : tr.patch.ops) if (o.type == OP_TABLE) o.tab = find(o.table);
        for (auto& p : tr.kit) for (auto& o : p.ops) if (o.type == OP_TABLE) o.tab = find(o.table);
    }
}

const std::vector<int>& scaleSteps(const std::string& name) {
    static const std::map<std::string, std::vector<int>> scales = {
        { "MAJOR", { 0, 2, 4, 5, 7, 9, 11 } }, { "MINOR", { 0, 2, 3, 5, 7, 8, 10 } }, { "DORIAN", { 0, 2, 3, 5, 7, 9, 10 } },
        { "PHRYGIAN", { 0, 1, 3, 5, 7, 8, 10 } }, { "LYDIAN", { 0, 2, 4, 6, 7, 9, 11 } }, { "MIXOLYDIAN", { 0, 2, 4, 5, 7, 9, 10 } },
        { "HARMONIC MIN", { 0, 2, 3, 5, 7, 8, 11 } }, { "PENTA MAJOR", { 0, 2, 4, 7, 9 } }, { "PENTA MINOR", { 0, 3, 5, 7, 10 } },
        { "BLUES", { 0, 3, 5, 6, 7, 10 } }, { "HIJAZ", { 0, 1, 4, 5, 7, 8, 10 } }, { "PELOG", { 0, 1, 3, 7, 8 } },
        { "CHROMATIC", { 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 } },
    };
    auto it = scales.find(name);
    return it != scales.end() ? it->second : scales.at("MAJOR");
}

int fxTypeIndex(const std::string& name) {
    for (int i = 0; i < FX_COUNT; ++i) if (name == FX_NAMES[i]) return i;
    return FX_OFF;
}

Song songFromJson(const Json& j) {
    Song s;
    s.name = j["name"].str("SONG");
    const int version = j["v"].integer(1);
    s.bpm = std::clamp(j["bpm"].num(120), 20.0, 300.0);
    s.swing = std::clamp(j["swing"].num(50), 0.0, 100.0);
    s.swingDiv = j["swingDiv"].integer(16) == 8 ? 8 : 16;
    s.key = j["key"].integer(0);
    s.scale = j["scale"].str("MAJOR");
    for (int t = 0; t < numTracks; ++t) {
        Track& tr = s.tracks[size_t(t)];
        const Json& tj = j["tracks"][size_t(t)];
        char nm[16];
        std::snprintf(nm, sizeof nm, "TRACK %d", t + 1);
        tr.name = tj["name"].str(nm);
        tr.mode = std::clamp(inum(tj, "mode", 0), 0, 3);
        tr.patch = patchFromJson(tj["patch"], version);
        if (tr.mode == MODE_LEGATO) { tr.mode = MODE_MONO; tr.patch.glideMode = GM_LEGATO; } // version 1's LEGATO
        if (tj["kit"].isArray())
            for (const auto& pj : tj["kit"].items()) tr.kit.push_back(patchFromJson(pj, version));
        while (tr.kit.size() < 8) { // a drum track without a kit plays its patch on every pad
            Patch p = tr.patch;
            p.note = 36 + int(tr.kit.size());
            tr.kit.push_back(p);
        }
        tr.kit.resize(8);
        tr.lyric = tj["lyric"].str("");
        tr.word = std::max(0, inum(tj, "word", 0));
        tr.level = num(tj, "level", 80);
        tr.pan = num(tj, "pan", 0);
        for (int k = 0; k < 3; ++k) tr.sends[k] = float(tj["sends"][size_t(k)].num(0));
        tr.mute = inum(tj, "mute", 0);
        tr.solo = inum(tj, "solo", 0);
        for (const auto& pj : tj["patterns"].items()) tr.patterns.push_back(patternFrom(pj));
        if (tr.patterns.empty()) { Pattern p; p.name = "A"; p.lane.vals.assign(16, -1); tr.patterns.push_back(p); }
        tr.cur = std::clamp(inum(tj, "cur", 0), 0, int(tr.patterns.size()) - 1);
        tr.div = std::clamp(inum(tj, "div", 1), 0, 4);
        tr.groove = num(tj, "groove", 0);
        tr.human = num(tj, "human", 0);
        tr.midiCh = std::clamp(inum(tj, "midiCh", t + 1), 0, 16);
        prepareWords(tr);
    }
    for (const auto& c : j["clips"].items()) {
        Clip cl { inum(c, "t", 0), inum(c, "bar", 0), inum(c, "p", 0), std::max(1, inum(c, "len", 1)) };
        if (cl.t >= 0 && cl.t < numTracks) s.clips.push_back(cl);
    }
    s.loop[0] = std::max(0, j["loop"][0].integer(0));
    s.loop[1] = std::max(s.loop[0] + 1, j["loop"][1].integer(16));
    for (int k = 0; k < numFx; ++k) {
        const Json& f = j["fx"][size_t(k)];
        FxSlot& fx = s.fx[size_t(k)];
        if (!f.isObject()) continue;
        fx.type = fxTypeIndex(f["type"].str("OFF"));
        for (int q = 0; q < 4; ++q) fx.p[q] = float(f["p"][size_t(q)].num(50));
        fx.ret = num(f, "ret", 0);
        fx.sync = inum(f, "sync", 0);
        fx.div = std::clamp(inum(f, "div", 0), 0, 5);
    }
    s.master = float(j["master"].num(85));
    for (const auto& t : j["tables"].items()) {
        WaveSet w = waveSetFromJson(t);
        if (w.frames > 0) s.tables.push_back(std::move(w));
    }
    return s;
}

// ------------------------------------------------------------------ host parameters
namespace {
const char* const TP_IDS[TP_COUNT] = { "level", "pan", "cutoff", "res", "age", "sendA", "sendB", "sendC" };
const char* const TP_NAMES[TP_COUNT] = { "Level", "Pan", "Cutoff", "Resonance", "Age", "Send A", "Send B", "Send C" };
const float TP_MIN[TP_COUNT] = { 0, -100, 0, 0, 0, 0, 0, 0 };
const float TP_MAX[TP_COUNT] = { 100, 100, 127, 127, 127, 100, 100, 100 };
const float TP_DEF[TP_COUNT] = { 80, 0, 110, 10, 0, 0, 0, 0 };
} // namespace

ParamInfo paramInfo(int i, char* id, char* name) {
    if (i < numTracks * TP_COUNT) {
        const int t = i / TP_COUNT, k = i % TP_COUNT;
        std::snprintf(id, 32, "t%d_%s", t + 1, TP_IDS[k]);
        std::snprintf(name, 32, "Track %d %s", t + 1, TP_NAMES[k]);
        return { id, name, TP_MIN[k], TP_MAX[k], TP_DEF[k] };
    }
    const int k = i - numTracks * TP_COUNT;
    if (k == 0) {
        std::snprintf(id, 32, "master");
        std::snprintf(name, 32, "Master Level");
        return { id, name, 0, 100, 85 };
    }
    std::snprintf(id, 32, "return%c", 'A' + k - 1);
    std::snprintf(name, 32, "Return %c", 'A' + k - 1);
    return { id, name, 0, 100, 0 };
}

float paramFromSong(const Song& s, int i) {
    if (i < numTracks * TP_COUNT) {
        const Track& t = s.tracks[size_t(i / TP_COUNT)];
        switch (i % TP_COUNT) {
        case TP_LEVEL: return t.level;
        case TP_PAN: return t.pan;
        case TP_CUTOFF: return t.patch.cut;
        case TP_RES: return t.patch.res;
        case TP_AGE: return t.patch.age;
        default: return t.sends[i % TP_COUNT - TP_SENDA];
        }
    }
    const int k = i - numTracks * TP_COUNT;
    return k == 0 ? s.master : s.fx[size_t(k - 1)].ret;
}

void paramToSong(Song& s, int i, float v) {
    if (i < numTracks * TP_COUNT) {
        Track& t = s.tracks[size_t(i / TP_COUNT)];
        switch (i % TP_COUNT) {
        case TP_LEVEL: t.level = v; break;
        case TP_PAN: t.pan = v; break;
        case TP_CUTOFF: t.patch.cut = v; break;
        case TP_RES: t.patch.res = v; break;
        case TP_AGE: t.patch.age = v; break;
        default: t.sends[i % TP_COUNT - TP_SENDA] = v;
        }
        return;
    }
    const int k = i - numTracks * TP_COUNT;
    if (k == 0) s.master = v;
    else s.fx[size_t(k - 1)].ret = v;
}

float paramFromJson(const Json& song, int i) {
    char id[32], nm[32];
    const ParamInfo info = paramInfo(i, id, nm);
    if (i < numTracks * TP_COUNT) {
        const Json& t = song["tracks"][size_t(i / TP_COUNT)];
        const int k = i % TP_COUNT;
        switch (k) {
        case TP_LEVEL: return float(t["level"].num(info.def));
        case TP_PAN: return float(t["pan"].num(info.def));
        case TP_CUTOFF: return float(t["patch"]["cut"].num(info.def));
        case TP_RES: return float(t["patch"]["res"].num(info.def));
        case TP_AGE: return float(t["patch"]["age"].num(info.def));
        default: return float(t["sends"][size_t(k - TP_SENDA)].num(0));
        }
    }
    const int k = i - numTracks * TP_COUNT;
    return k == 0 ? float(song["master"].num(85)) : float(song["fx"][size_t(k - 1)]["ret"].num(0));
}

void paramToJson(Json& song, int i, float v) {
    const Json num(double(std::round(v * 100) / 100));
    if (i < numTracks * TP_COUNT) {
        Json* tracks = song.find("tracks");
        if (tracks == nullptr || !tracks->isArray() || size_t(i / TP_COUNT) >= tracks->size()) return;
        Json& t = tracks->at(size_t(i / TP_COUNT));
        const int k = i % TP_COUNT;
        switch (k) {
        case TP_LEVEL: t.set("level", num); break;
        case TP_PAN: t.set("pan", num); break;
        case TP_CUTOFF: case TP_RES: case TP_AGE: {
            Json* p = t.find("patch");
            if (p == nullptr || !p->isObject()) p = &t.set("patch", Json::object());
            p->set(k == TP_CUTOFF ? "cut" : k == TP_RES ? "res" : "age", num);
            break;
        }
        default: {
            Json* s = t.find("sends");
            if (s == nullptr || !s->isArray()) s = &t.set("sends", Json::array());
            while (s->size() < 3) s->push(Json(0));
            s->at(size_t(k - TP_SENDA)) = num;
        }
        }
        return;
    }
    const int k = i - numTracks * TP_COUNT;
    if (k == 0) { song.set("master", num); return; }
    Json* fx = song.find("fx");
    if (fx == nullptr || !fx->isArray() || size_t(k - 1) >= fx->size()) return;
    fx->at(size_t(k - 1)).set("ret", num);
}

} // namespace s88
