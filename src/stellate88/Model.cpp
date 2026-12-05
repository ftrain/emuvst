#include "Model.h"
#include "Mix.h"
#include "Remix.h"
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
const char* const FX_NAMES[FX_COUNT] = { "OFF", "HALL", "PLATE", "ROOM", "GATED", "ECHO", "PING-PONG", "ENSEMBLE", "FLANGER", "PHASER", "CRUSHER", "DRIVE",
                                         "TAPE ECHO", "SHIMMER" };
const char* const INSERT_NAMES[INS_COUNT] = { "OFF", "TRANCE GATE", "CHOPPER", "FILTER", "DRIVE", "CRUSHER", "AUTOPAN" };
const double ECHO_SYNC_BEATS[numEchoSync] = { 0.25, 1.0 / 3, 0.5, 0.75, 2.0 / 3, 1, 1.5, 2, 4 };
const double RATE_SYNC_BEATS[numRateSync] = { 16, 8, 4, 2, 1, 0.5, 0.25, 0.125 };
const char* const SMOOTH_NAMES[numSmooth] = { "JUMP", "STEP", "1/4", "1 BAR", "2 BARS", "4 BARS" };
const double SMOOTH_STEPS[numSmooth] = { 0, -1, 4, 16, 32, 64 };
const double STUTTER_STEPS[numStutterLen] = { 4, 2, 1, 0.5, 4 };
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
        n.g = inum(j, "g", 0) ? 1 : 0; n.a = inum(j, "a", 0) ? 1 : 0;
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
        p.filter = std::clamp(inum(j, "filter", 1), 0, 6);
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
        p.gain = clampf(num(j, "gain", 0), -24, 24); // ---- MXA-88 hook
        p.note = inum(j, "note", 60); p.choke = inum(j, "choke", 0);
        p.slop = clampf(num(j, "slop", 15), 0, 100);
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

int insertTypeIndex(const std::string& name) {
    for (int i = 0; i < INS_COUNT; ++i) if (name == INSERT_NAMES[i]) return i;
    return INS_OFF;
}

void migrateEcho(int& sync, int& div, float time, double bpm) {
    if (sync) { // v1's divisions: 1/16, 1/8, 1/8 DOT, 1/4, 1/4 DOT, 1/2
        static const int map[6] = { 0, 2, 3, 5, 6, 7 };
        div = map[std::clamp(div, 0, 5)];
        return;
    }
    // a free time becomes the nearest division at the song's tempo: the delay plays with the tempo
    const double secs = 0.06 + clampf(time, 0, 100) / 100 * 0.9, beats = secs * bpm / 60;
    int best = 0;
    for (int k = 1; k < numEchoSync; ++k) if (std::fabs(std::log(ECHO_SYNC_BEATS[k] / beats)) < std::fabs(std::log(ECHO_SYNC_BEATS[best] / beats))) best = k;
    sync = 1;
    div = best;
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
    s.key = ((j["key"].integer(0) % 12) + 12) % 12;
    s.scale = j["scale"].str("MAJOR");
    const bool v1 = j["v"].integer(1) < 2;
    s.nTracks = std::clamp(int(j["tracks"].size()), 1, numTracks);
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
        tr.midiCh = t < s.nTracks ? std::clamp(inum(tj, "midiCh", t + 1), 0, 16) : 0; // an empty slot claims no channel
        const Json& ins = tj["insert"];
        if (ins.isObject()) {
            tr.insert.type = insertTypeIndex(ins["type"].str("OFF"));
            for (int q = 0; q < 4; ++q) tr.insert.p[q] = float(ins["p"][size_t(q)].num(50));
            tr.insert.steps = ins["steps"].integer(0xFFFF) & 0xFFFF;
            tr.insert.mix = num(ins, "mix", 100);
            tr.insert.mode = inum(ins, "mode", 0);
        }
        for (const auto& mj : tj["mangles"].items()) {
            if (tr.mangles.size() >= size_t(maxMangles)) break;
            MangleDef m;
            if (mangleFromJson(mj, s.key, s.scale, m)) tr.mangles.push_back(std::move(m));
        }
        tr.decay = num(tj, "decay", 50);
        tr.baseGlide = tr.patch.glide;
        for (int k = 0; k < 9; ++k) {
            const Patch& P = k == 0 ? tr.patch : tr.kit[size_t(k - 1)];
            Track::Base& b = tr.base[k];
            for (int o = 0; o < numOps; ++o) { b.d[o] = P.ops[size_t(o)].env.d; b.r[o] = P.ops[size_t(o)].env.r; }
            b.md = P.menv.d; b.mr = P.menv.r; b.drive = P.drive; b.fenv = P.fenv;
        }
        applyDecay(tr);
        prepareWords(tr);
        // ---- MXA-88 hook: the track's role and arbiter (Mix.cpp)
        tr.role = roleIndex(tj["role"].str("AUTO"));
        tr.arbiter = inum(tj, "arbiter", 1) ? 1 : 0;
        tr.roleNow = inferRole(tr);
    }
    for (const auto& c : j["clips"].items()) {
        Clip cl { inum(c, "t", 0), inum(c, "bar", 0), inum(c, "p", 0), std::max(1, inum(c, "len", 1)) };
        if (cl.t >= 0 && cl.t < s.nTracks) s.clips.push_back(cl);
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
        const bool delay = fx.type == FX_ECHO || fx.type == FX_PINGPONG || fx.type == FX_TAPE;
        fx.sync = inum(f, "sync", delay ? 1 : 0);
        fx.div = inum(f, "div", delay ? 2 : 4);
        if (v1 && delay) migrateEcho(fx.sync, fx.div, fx.p[0], s.bpm);
        fx.div = std::clamp(fx.div, 0, delay ? numEchoSync - 1 : numRateSync - 1);
    }
    s.master = float(j["master"].num(85));
    for (const auto& sc : j["scenes"].items()) {
        Scene c;
        for (int t = 0; t < s.nTracks; ++t) {
            if (sc["pats"][size_t(t)].isNumber()) c.pats[t] = std::max(0, sc["pats"][size_t(t)].integer(0));
            if (sc["on"][size_t(t)].isNumber()) c.on[t] = sc["on"][size_t(t)].integer(1) ? 1 : 0;
        }
        s.scenes.push_back(c);
    }
    const Json& pr = j["prog"];
    if (pr.isObject()) {
        s.prog = parseProgression(pr["text"].str(""), s.key, s.scale);
        s.progBars = std::clamp(pr["bars"].integer(2), 1, 16);
    }
    const Json& pf = j["perform"];
    if (pf.isObject()) {
        const std::string sm = pf["smooth"].str("STEP");
        for (int k = 0; k < numSmooth; ++k) if (sm == SMOOTH_NAMES[k]) s.smooth = k;
        s.stutterLen = float(std::clamp(pf["stutterLen"].integer(2), 0, numStutterLen - 1));
    }
    s.seed = uint32_t(j["seed"].integer(1));
    // ---- DSP-88 REMIX hook: song.remix (the old perform.stutterLen is its slice when it names none)
    {
        static const int LEGACY_SLICE[numStutterLen] = { 1, 2, 3, 4, 0 }; // 1/4 1/8 1/16 1/32 SHRINK
        RemixSettings& r = s.remix;
        r.slice = LEGACY_SLICE[std::clamp(int(std::lround(s.stutterLen)), 0, numStutterLen - 1)];
        const Json& rj = j["remix"];
        if (rj.isObject()) {
            r.mode = rj["mode"].isNumber() ? std::clamp(rj["mode"].integer(0), 0, RM_COUNT - 1) : remixIndex(REMIX_MODES, RM_COUNT, rj["mode"].str(""), 0);
            r.length = rj["length"].isNumber() ? std::clamp(rj["length"].integer(2), 0, numRemixLen - 1) : remixIndex(REMIX_LENGTHS, numRemixLen, rj["length"].str(""), 2);
            r.quant = remixIndex(REMIX_QUANTS, numRemixQuant, rj["quant"].str(""), 2);
            r.slice = rj.has("slice") ? remixIndex(REMIX_SLICES, numRemixSlice, rj["slice"].str(""), r.slice) : r.slice;
            r.curve = remixIndex(REMIX_CURVES, numRemixCurve, rj["curve"].str(""), 1);
            r.mix = clampf(num(rj, "mix", 100), 0, 100);
            r.target = std::clamp(inum(rj, "target", -1), -1, numTracks - 1);
            r.seed = uint32_t(rj["seed"].integer(1));
        }
    }
    // ---- MXA-88 hook: song.mix (every field optional; missing: the gentle default)
    const Json& mx = j["mix"];
    if (mx.isObject()) {
        MixSettings& m = s.mix;
        m.arbiter = clampf(num(mx, "arbiter", m.arbiter), 0, 100);
        m.gain = clampf(num(mx, "gain", m.gain), -24, 24);
        m.monoBass = inum(mx, "monoBass", m.monoBass) ? 1 : 0;
        m.monoHz = clampf(num(mx, "monoHz", m.monoHz), 40, 300);
        m.comp = inum(mx, "comp", m.comp) ? 1 : 0;
        m.glue = clampf(num(mx, "glue", m.glue), 0, 100);
        m.tape = clampf(num(mx, "tape", m.tape), 0, 100);
        m.limiter = inum(mx, "limiter", m.limiter) ? 1 : 0;
        m.ceiling = clampf(num(mx, "ceiling", m.ceiling), -12, 0);
        m.bits = std::clamp(inum(mx, "bits", m.bits), 4, 16);
        m.dither = inum(mx, "dither", m.dither) ? 1 : 0;
    }
    for (const auto& tm : j["tempo"].items())
        if (tm.isObject()) s.tempo.emplace_back(std::max(0, tm["bar"].integer(0)), std::clamp(tm["bpm"].num(s.bpm), 20.0, 300.0));
    std::sort(s.tempo.begin(), s.tempo.end());
    for (const auto& t : j["tables"].items()) {
        WaveSet w = waveSetFromJson(t);
        if (w.frames > 0) s.tables.push_back(std::move(w));
    }
    return s;
}

// ------------------------------------------------------------------ macros
void applyDecay(Track& t) {
    const float mul = std::pow(2.f, (clampf(t.decay, 0, 100) - 50) / 25);
    for (int k = 0; k < 9; ++k) {
        Patch& P = k == 0 ? t.patch : t.kit[size_t(k - 1)];
        const Track::Base& b = t.base[k];
        for (int o = 0; o < numOps; ++o) { P.ops[size_t(o)].env.d = b.d[o] * mul; P.ops[size_t(o)].env.r = b.r[o] * mul; }
        P.menv.d = b.md * mul;
        P.menv.r = b.mr * mul;
    }
}

void applyDrumMacros(Track& t) { // the track's DRIVE and ENV move every pad from where it is
    if (t.mode != MODE_DRUMS) return;
    const float dd = t.patch.drive - t.base[0].drive, de = t.patch.fenv - t.base[0].fenv;
    for (int k = 0; k < 8; ++k) {
        Patch& P = t.kit[size_t(k)];
        P.drive = clampf(t.base[k + 1].drive + dd, 0, 127);
        P.fenv = clampf(t.base[k + 1].fenv + de, -127, 127);
    }
}

// ------------------------------------------------------------------ host parameters
namespace {
const char* const TP_IDS[TP_COUNT] = { "level", "pan", "cutoff", "res", "drive", "env", "decay", "age", "sendA", "sendB", "sendC" };
const char* const TP_NAMES[TP_COUNT] = { "LEVEL", "PAN", "CUTOFF", "RESONANCE", "DRIVE", "ENV", "DECAY", "AGE", "SEND A", "SEND B", "SEND C" };
const float TP_MIN[TP_COUNT] = { 0, -100, 0, 0, 0, -127, 0, 0, 0, 0, 0 };
const float TP_MAX[TP_COUNT] = { 100, 100, 127, 127, 127, 127, 100, 127, 100, 100, 100 };
const float TP_DEF[TP_COUNT] = { 80, 0, 110, 10, 0, 0, 50, 0, 0, 0, 0 };
} // namespace

ParamInfo paramInfo(int i, char* id, char* name) {
    if (i < P_MASTER) {
        const int t = i / TP_COUNT, k = i % TP_COUNT;
        std::snprintf(id, 32, "t%d_%s", t + 1, TP_IDS[k]);
        std::snprintf(name, 32, "T%d %s", t + 1, TP_NAMES[k]);
        return { id, name, TP_MIN[k], TP_MAX[k], TP_DEF[k] };
    }
    if (i == P_MASTER) {
        std::snprintf(id, 32, "master");
        std::snprintf(name, 32, "MASTER");
        return { id, name, 0, 100, 85 };
    }
    if (i < P_STUTTER) {
        std::snprintf(id, 32, "return%c", 'A' + i - P_RETURN);
        std::snprintf(name, 32, "RETURN %c", 'A' + i - P_RETURN);
        return { id, name, 0, 100, 0 };
    }
    if (i == P_STUTTER) {
        std::snprintf(id, 32, "stutter");
        std::snprintf(name, 32, "STUTTER");
        return { id, name, 0, 1, 0 };
    }
    if (i == P_STUTTER_LEN) {
        std::snprintf(id, 32, "stutterLen");
        std::snprintf(name, 32, "STUTTER LEN");
        return { id, name, 0, float(numStutterLen - 1), 2 };
    }
    if (i == P_REMIX_MODE) { std::snprintf(id, 32, "remixMode"); std::snprintf(name, 32, "REMIX MODE"); return { id, name, 0, float(RM_COUNT - 1), 0 }; }
    if (i == P_REMIX_LEN) { std::snprintf(id, 32, "remixLen"); std::snprintf(name, 32, "REMIX LEN"); return { id, name, 0, float(numRemixLen - 1), 2 }; }
    if (i == P_REMIX_MIX) { std::snprintf(id, 32, "remixMix"); std::snprintf(name, 32, "REMIX MIX"); return { id, name, 0, 100, 100 }; }
    const int t = std::clamp(i - P_MUTE, 0, numTracks - 1);
    std::snprintf(id, 32, "t%d_mute", t + 1);
    std::snprintf(name, 32, "T%d MUTE", t + 1);
    return { id, name, 0, 1, 0 };
}

int paramIndex(const std::string& id) {
    char a[32], b[32];
    for (int i = 0; i < numPerformTargets; ++i) if (id == paramInfo(i, a, b).id) return i;
    return -1;
}

float paramFromSong(const Song& s, int i) {
    if (i < P_MASTER) {
        const Track& t = s.tracks[size_t(i / TP_COUNT)];
        switch (i % TP_COUNT) {
        case TP_LEVEL: return t.level;
        case TP_PAN: return t.pan;
        case TP_CUTOFF: return t.patch.cut;
        case TP_RES: return t.patch.res;
        case TP_DRIVE: return t.patch.drive;
        case TP_ENV: return t.patch.fenv;
        case TP_DECAY: return t.decay;
        case TP_AGE: return t.patch.age;
        default: return t.sends[i % TP_COUNT - TP_SENDA];
        }
    }
    if (i == P_MASTER) return s.master;
    if (i < P_STUTTER) return s.fx[size_t(i - P_RETURN)].ret;
    if (i == P_STUTTER) return s.stutterOn;
    if (i == P_STUTTER_LEN) return s.stutterLen;
    if (i == P_REMIX_MODE) return float(s.remix.mode);
    if (i == P_REMIX_LEN) return float(s.remix.length);
    if (i == P_REMIX_MIX) return s.remix.mix;
    return float(s.tracks[size_t(std::clamp(i - P_MUTE, 0, numTracks - 1))].mute);
}

void paramToSong(Song& s, int i, float v) {
    if (i < 0) return;
    if (i < P_MASTER) {
        Track& t = s.tracks[size_t(i / TP_COUNT)];
        switch (i % TP_COUNT) {
        case TP_LEVEL: t.level = v; break;
        case TP_PAN: t.pan = v; break;
        case TP_CUTOFF: t.patch.cut = v; break;
        case TP_RES: t.patch.res = v; break;
        case TP_DRIVE: t.patch.drive = v; applyDrumMacros(t); break;
        case TP_ENV: t.patch.fenv = v; applyDrumMacros(t); break;
        case TP_DECAY: t.decay = v; applyDecay(t); break;
        case TP_AGE: t.patch.age = v; break;
        default: t.sends[i % TP_COUNT - TP_SENDA] = v;
        }
        return;
    }
    if (i == P_MASTER) s.master = v;
    else if (i < P_STUTTER) s.fx[size_t(i - P_RETURN)].ret = v;
    else if (i == P_STUTTER) s.stutterOn = v;
    else if (i == P_STUTTER_LEN) { s.stutterLen = v; static const int LS[numStutterLen] = { 1, 2, 3, 4, 0 }; s.remix.slice = LS[std::clamp(int(std::lround(v)), 0, numStutterLen - 1)]; }
    else if (i == P_REMIX_MODE) s.remix.mode = std::clamp(int(std::lround(v)), 0, RM_COUNT - 1);
    else if (i == P_REMIX_LEN) s.remix.length = std::clamp(int(std::lround(v)), 0, numRemixLen - 1);
    else if (i == P_REMIX_MIX) s.remix.mix = clampf(v, 0, 100);
    else if (i < numPerformTargets) s.tracks[size_t(i - P_MUTE)].mute = v >= 0.5f ? 1 : 0;
}

float paramFromJson(const Json& song, int i) {
    char id[32], nm[32];
    const ParamInfo info = paramInfo(i, id, nm);
    if (i < P_MASTER) {
        const Json& t = song["tracks"][size_t(i / TP_COUNT)];
        const int k = i % TP_COUNT;
        switch (k) {
        case TP_LEVEL: return float(t["level"].num(info.def));
        case TP_PAN: return float(t["pan"].num(info.def));
        case TP_CUTOFF: return float(t["patch"]["cut"].num(info.def));
        case TP_RES: return float(t["patch"]["res"].num(info.def));
        case TP_DRIVE: return float(t["patch"]["drive"].num(info.def));
        case TP_ENV: return float(t["patch"]["fenv"].num(info.def));
        case TP_DECAY: return float(t["decay"].num(info.def));
        case TP_AGE: return float(t["patch"]["age"].num(info.def));
        default: return float(t["sends"][size_t(k - TP_SENDA)].num(0));
        }
    }
    if (i == P_MASTER) return float(song["master"].num(85));
    if (i < P_STUTTER) return float(song["fx"][size_t(i - P_RETURN)]["ret"].num(0));
    if (i == P_STUTTER) return float(song["perform"]["stutter"].num(0));
    if (i == P_STUTTER_LEN) return float(song["perform"]["stutterLen"].num(2));
    if (i == P_REMIX_MODE) { const Json& m = song["remix"]["mode"]; return float(m.isNumber() ? m.integer(0) : remixIndex(REMIX_MODES, RM_COUNT, m.str(""), 0)); }
    if (i == P_REMIX_LEN) { const Json& m = song["remix"]["length"]; return float(m.isNumber() ? m.integer(2) : remixIndex(REMIX_LENGTHS, numRemixLen, m.str(""), 2)); }
    if (i == P_REMIX_MIX) return float(song["remix"]["mix"].num(100));
    return float(song["tracks"][size_t(std::clamp(i - P_MUTE, 0, numTracks - 1))]["mute"].num(0));
}

void paramToJson(Json& song, int i, float v) {
    const Json num(double(std::round(v * 100) / 100));
    if (i < 0) return;
    if (i < P_MASTER) {
        Json* tracks = song.find("tracks");
        if (tracks == nullptr || !tracks->isArray() || size_t(i / TP_COUNT) >= tracks->size()) return;
        Json& t = tracks->at(size_t(i / TP_COUNT));
        const int k = i % TP_COUNT;
        switch (k) {
        case TP_LEVEL: t.set("level", num); break;
        case TP_PAN: t.set("pan", num); break;
        case TP_DECAY: t.set("decay", num); break;
        case TP_CUTOFF: case TP_RES: case TP_AGE: case TP_DRIVE: case TP_ENV: {
            Json* p = t.find("patch");
            if (p == nullptr || !p->isObject()) p = &t.set("patch", Json::object());
            p->set(k == TP_CUTOFF ? "cut" : k == TP_RES ? "res" : k == TP_AGE ? "age" : k == TP_DRIVE ? "drive" : "fenv", num);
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
    if (i == P_MASTER) { song.set("master", num); return; }
    if (i < P_STUTTER) {
        Json* fx = song.find("fx");
        if (fx == nullptr || !fx->isArray() || size_t(i - P_RETURN) >= fx->size()) return;
        fx->at(size_t(i - P_RETURN)).set("ret", num);
        return;
    }
    if (i == P_STUTTER || i == P_STUTTER_LEN) {
        Json* pf = song.find("perform");
        if (pf == nullptr || !pf->isObject()) pf = &song.set("perform", Json::object());
        pf->set(i == P_STUTTER ? "stutter" : "stutterLen", num);
        return;
    }
    if (i == P_REMIX_MODE || i == P_REMIX_LEN || i == P_REMIX_MIX) {
        Json* r = song.find("remix");
        if (r == nullptr || !r->isObject()) r = &song.set("remix", Json::object());
        if (i == P_REMIX_MODE) r->set("mode", Json(REMIX_MODES[std::clamp(int(std::lround(v)), 0, RM_COUNT - 1)]));
        else if (i == P_REMIX_LEN) r->set("length", Json(REMIX_LENGTHS[std::clamp(int(std::lround(v)), 0, numRemixLen - 1)]));
        else r->set("mix", num);
        return;
    }
    if (i < numPerformTargets) {
        Json* tracks = song.find("tracks");
        if (tracks != nullptr && tracks->isArray() && size_t(i - P_MUTE) < tracks->size()) tracks->at(size_t(i - P_MUTE)).set("mute", v >= 0.5f ? 1 : 0);
    }
}

} // namespace s88
