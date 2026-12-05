#include "Model.h"
#include <algorithm>
#include <cctype>
#include <cstdio>
#include <cstring>
#include <map>

namespace s88 {

const float RATIOS[20] = { 0.25f, 0.5f, 0.75f, 1, 1.5f, 2, 2.5f, 3, 3.5f, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16 };

// mods[i]: the operators modulating operator i; out: the ones you hear
const Algo ALGOS[8] = {
    { "STACK",         { {}, { 0 }, { 1 }, { 2 } },    { 0, 1, 1, 1 }, { false, false, false, true } },
    { "TWO INTO TWO",  { {}, {}, { 0, 1 }, { 2 } },    { 0, 0, 2, 1 }, { false, false, false, true } },
    { "TWO PAIRS",     { {}, { 0 }, {}, { 2 } },       { 0, 1, 0, 1 }, { false, true, false, true } },
    { "THREE AND ONE", { {}, { 0 }, { 1 }, {} },       { 0, 1, 1, 0 }, { false, false, true, true } },
    { "ONE TO THREE",  { {}, { 0 }, { 0 }, { 0 } },    { 0, 1, 1, 1 }, { false, true, true, true } },
    { "PAIR AND TWO",  { {}, { 0 }, {}, {} },          { 0, 1, 0, 0 }, { false, true, true, true } },
    { "Y",             { {}, { 0 }, {}, { 1, 2 } },    { 0, 1, 0, 2 }, { false, false, false, true } },
    { "LAYER",         { {}, {}, {}, {} },             { 0, 0, 0, 0 }, { true, true, true, true } },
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
const char* const OP_TYPE_NAMES[4] = { "OFF", "OSC", "SAMPLE", "VOICE" };

// ------------------------------------------------------------------ wavetables
namespace {
struct Tables {
    float t[24][256];
    Tables() {
        for (int k = 0; k < 16; ++k) { // ROM: 8 saws then 8 squares, 2^k harmonics each
            const int n = 1 << (k & 7);
            const bool odd = k >= 8;
            double peak = 0, v[256];
            for (int i = 0; i < 256; ++i) {
                double s = 0;
                for (int h = 1, c = 0; c < n && h < 128; h += odd ? 2 : 1, ++c) s += std::sin(2 * PI * h * i / 256) / h;
                v[i] = s;
                peak = std::max(peak, std::fabs(s));
            }
            for (int i = 0; i < 256; ++i) t[k][i] = float(v[i] / peak);
        }
        for (int k = 0; k < 8; ++k) { // RAM: drawn tables, a morphing set to start
            double v[256], pk = 0;
            for (int i = 0; i < 256; ++i) {
                const double w = 2 * PI * i / 256;
                const double sq = std::sin(w * k);
                v[i] = std::sin(w + std::sin(w * (1 + k * 0.5)) * k * 0.35) * (1 - k * 0.04) + (k > 4 ? 0.2 * (sq > 0 ? 1 : sq < 0 ? -1 : 0) : 0);
                pk = std::max(pk, std::fabs(v[i]));
            }
            for (int i = 0; i < 256; ++i) t[16 + k][i] = float(v[i] / pk);
        }
    }
};
const Tables& tables() { static const Tables t; return t; }
} // namespace

const float* table(int i) { return tables().t[std::clamp(i, 0, 23)]; }

float tableAt(int wave, float pos, int ix) {
    const int b = (wave - W_TABLE_SAW) * 8;
    const float p = clampf(pos, 0, 127) / 127 * 7;
    const int t0 = int(p);
    const float fr = p - float(t0);
    const auto& T = tables().t;
    const float a = T[b + t0][ix & 255], c = T[b + std::min(7, t0 + 1)][ix & 255];
    return a + (c - a) * fr;
}

// ------------------------------------------------------------------ speech
namespace {
Seg mk(const char* k, float f1, float f2, float f3, float av, float an, float fn, float dur, char kind) {
    Seg s;
    std::snprintf(s.k, sizeof s.k, "%s", k);
    s.f1 = f1; s.f2 = f2; s.f3 = f3; s.av = av; s.an = an; s.fn = fn; s.dur = dur; s.kind = kind;
    return s;
}
const std::map<std::string, Seg>& PH() {
    static const std::map<std::string, Seg> m = [] {
        std::map<std::string, Seg> p;
        auto ph = [&](const char* k, float f1, float f2, float f3, float av, float an, float fn, float dur, char kind) { p[k] = mk(k, f1, f2, f3, av, an, fn, dur, kind); };
        ph("IY", 270, 2290, 3010, 1, 0, 0, 150, 'V'); ph("IH", 390, 1990, 2550, 1, 0, 0, 110, 'V'); ph("EH", 530, 1840, 2480, 1, 0, 0, 120, 'V');
        ph("AE", 660, 1720, 2410, 1, 0, 0, 150, 'V'); ph("AA", 730, 1090, 2440, 1, 0, 0, 150, 'V'); ph("AO", 570, 840, 2410, 1, 0, 0, 150, 'V');
        ph("UH", 440, 1020, 2240, 1, 0, 0, 110, 'V'); ph("UW", 300, 870, 2240, 1, 0, 0, 150, 'V'); ph("AH", 640, 1190, 2390, 1, 0, 0, 110, 'V');
        ph("ER", 490, 1350, 1690, 1, 0, 0, 150, 'V'); ph("AX", 500, 1500, 2500, 1, 0, 0, 70, 'V'); ph("OW", 500, 900, 2300, 1, 0, 0, 130, 'V');
        ph("W", 300, 610, 2200, 0.7f, 0, 0, 70, 'S'); ph("Y", 280, 2250, 3000, 0.7f, 0, 0, 70, 'S'); ph("R", 310, 1060, 1380, 0.7f, 0, 0, 70, 'S'); ph("L", 360, 1050, 2800, 0.7f, 0, 0, 70, 'S');
        ph("M", 480, 1270, 2130, 0.45f, 0, 0, 80, 'N'); ph("N", 480, 1340, 2470, 0.45f, 0, 0, 80, 'N'); ph("NG", 480, 2000, 2900, 0.45f, 0, 0, 80, 'N');
        ph("F", 0, 0, 0, 0, 0.25f, 7000, 100, 'F'); ph("TH", 0, 0, 0, 0, 0.2f, 6000, 100, 'F'); ph("S", 0, 0, 0, 0, 0.6f, 6000, 110, 'F');
        ph("SH", 0, 0, 0, 0, 0.6f, 2800, 110, 'F'); ph("H", 0, 0, 0, 0, 0.35f, -1, 70, 'F');
        ph("V", 0, 0, 0, 0.4f, 0.2f, 7000, 80, 'F'); ph("DH", 0, 0, 0, 0.4f, 0.15f, 6000, 60, 'F'); ph("Z", 0, 0, 0, 0.4f, 0.45f, 6000, 90, 'F'); ph("ZH", 0, 0, 0, 0.4f, 0.45f, 2800, 90, 'F');
        ph("_", 0, 0, 0, 0, 0, 0, 90, 'P');
        return p;
    }();
    return m;
}

const std::map<std::string, std::string>& DICT() {
    static const std::map<std::string, std::string> d = {
        { "the", "DH AX" }, { "a", "AX" }, { "i", "AY" }, { "you", "Y UW" }, { "to", "T UW" }, { "do", "D UW" }, { "of", "AX V" }, { "is", "IH Z" }, { "was", "W AA Z" },
        { "one", "W AH N" }, { "two", "T UW" }, { "hello", "H EH L OH" }, { "world", "W ER L D" }, { "love", "L AH V" }, { "my", "M AY" },
        { "computer", "K AX M P Y UW T ER" }, { "sound", "S AW N D" }, { "music", "M Y UW Z IH K" }, { "multi", "M AH L T IY" }, { "eighty", "EY T IY" },
        { "six", "S IH K S" }, { "we", "W IY" }, { "are", "AA R" }, { "what", "W AH T" }, { "your", "Y AO R" }, { "heart", "H AA R T" }, { "machine", "M AX SH IY N" },
        { "says", "S EH Z" }, { "said", "S EH D" }, { "nineteen", "N AY N T IY N" }, { "water", "W AO T ER" }, { "there", "DH EH R" }, { "their", "DH EH R" },
        { "here", "H IY R" }, { "come", "K AH M" }, { "some", "S AH M" }, { "voice", "V OY S" }, { "night", "N AY T" }, { "light", "L AY T" }, { "eye", "AY" },
        { "eyes", "AY Z" }, { "fire", "F AY ER" }, { "rain", "R EY N" }, { "and", "AE N D" }, { "be", "B IY" }, { "me", "M IY" }, { "he", "H IY" }, { "she", "SH IY" },
        { "no", "N OH" }, { "go", "G OH" }, { "so", "S OH" }, { "oh", "OH" }, { "ah", "AA" }, { "ooh", "UW" }, { "la", "L AA" }, { "dream", "D R IY M" },
        { "home", "H OH M" }, { "shadow", "SH AE D OH" }, { "drum", "D R AH M" }, { "drums", "D R AH M Z" }, { "rhythm", "R IH DH AX M" }, { "from", "F R AH M" },
        { "river", "R IH V ER" }, { "listen", "L IH S AX N" },
    };
    return d;
}

void splitInto(std::vector<std::string>& out, const std::string& s) {
    size_t i = 0;
    while (i < s.size()) {
        while (i < s.size() && std::isspace((unsigned char)s[i])) ++i;
        size_t j = i;
        while (j < s.size() && !std::isspace((unsigned char)s[j])) ++j;
        if (j > i) out.push_back(s.substr(i, j - i));
        i = j;
    }
}

bool isVowel(char c) { return c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u'; }

const char* consonant(char c) {
    switch (c) {
    case 'a': return "AE"; case 'e': return "EH"; case 'i': return "IH"; case 'o': return "AA"; case 'u': return "AH";
    case 'b': return "B"; case 'd': return "D"; case 'f': return "F"; case 'g': return "G"; case 'h': return "H"; case 'j': return "J";
    case 'k': return "K"; case 'l': return "L"; case 'm': return "M"; case 'n': return "N"; case 'p': return "P"; case 'q': return "K";
    case 'r': return "R"; case 's': return "S"; case 't': return "T"; case 'v': return "V"; case 'w': return "W"; case 'z': return "Z";
    default: return nullptr;
    }
}

// letter-to-sound rules, as engine.js's letters()
std::vector<std::string> letters(const std::string& w, bool beforeE = false) {
    static const std::pair<const char*, const char*> rules[] = {
        { "tion", "SH AX N" }, { "igh", "AY" }, { "ch", "CH" }, { "sh", "SH" }, { "th", "TH" }, { "ph", "F" }, { "ng", "NG" }, { "ck", "K" }, { "qu", "K W" },
        { "wh", "W" }, { "ee", "IY" }, { "ea", "IY" }, { "oo", "UW" }, { "ou", "AW" }, { "ow", "OH" }, { "oi", "OY" }, { "oy", "OY" }, { "ai", "EY" }, { "ay", "EY" },
        { "er", "ER" }, { "ir", "ER" }, { "ur", "ER" }, { "ar", "AA R" }, { "or", "AO R" },
    };
    std::vector<std::string> out;
    size_t i = 0;
    const size_t L = w.size();
    while (i < L) {
        const char c = w[i], n = i + 1 < L ? w[i + 1] : 0;
        const bool magic = isVowel(c) && n != 0 && !isVowel(n) && i + 2 < L && w[i + 2] == 'e' && i + 3 == L;
        bool matched = false;
        for (const auto& r : rules) {
            const size_t rl = std::strlen(r.first);
            if (w.compare(i, rl, r.first) == 0) {
                splitInto(out, r.second);
                i += rl;
                matched = true;
                break;
            }
        }
        if (matched) continue;
        if (magic) {
            static const std::map<char, const char*> longV = { { 'a', "EY" }, { 'e', "IY" }, { 'i', "AY" }, { 'o', "OH" }, { 'u', "UW" } };
            out.push_back(longV.at(c));
            for (auto& p : letters(std::string(1, n), true)) out.push_back(p);
            i += 3;
            continue;
        }
        if (c == 'e' && i == L - 1 && i > 1) { ++i; continue; }
        if (c == 'y') { out.push_back(i == 0 ? "Y" : (L <= 3 ? "AY" : "IY")); ++i; continue; }
        if (c == 'c') {
            // engine.js reads a final c as S (''.includes quirk); a c before a magic e is soft, otherwise hard
            const bool soft = n == 'e' || n == 'i' || n == 'y' || (n == 0 && beforeE);
            out.push_back(soft ? "S" : "K");
            ++i;
            continue;
        }
        if (c == 'x') { out.push_back("K"); out.push_back("S"); ++i; continue; }
        const char* m = consonant(c);
        if (m != nullptr && !(!out.empty() && out.back() == m && !isVowel(c))) out.push_back(m);
        ++i;
    }
    return out;
}

void expand(const std::string& code, std::vector<Seg>& out) {
    const auto& ph = PH();
    struct Stop { const char* k; float fn; bool voiced; };
    static const Stop stops[] = { { "P", 900, false }, { "B", 900, true }, { "T", 4500, false }, { "D", 4500, true }, { "K", 2000, false }, { "G", 2000, true } };
    for (const auto& s : stops) {
        if (code != s.k) continue;
        Seg a = ph.at("_");
        std::snprintf(a.k, sizeof a.k, "%s", s.k);
        a.dur = 45;
        out.push_back(a);
        out.push_back(mk(s.k, 0, 0, 0, 0, 0.55f, s.fn, 14, 'B'));
        out.push_back(s.voiced ? mk(s.k, 0, 0, 0, 0.5f, 0, 0, 20, 'B') : mk(s.k, 0, 0, 0, 0, 0.3f, -1, 35, 'B'));
        return;
    }
    if (code == "CH" || code == "J") {
        std::vector<Seg> st;
        expand(code == "CH" ? "T" : "D", st);
        out.push_back(st[0]);
        out.push_back(st[1]);
        Seg f = ph.at(code == "CH" ? "SH" : "ZH");
        std::snprintf(f.k, sizeof f.k, "%s", code.c_str());
        f.dur = code == "CH" ? 70.f : 60.f;
        out.push_back(f);
        return;
    }
    static const std::map<std::string, std::pair<const char*, const char*>> di = {
        { "AY", { "AA", "IY" } }, { "EY", { "EH", "IY" } }, { "AW", { "AA", "UW" } }, { "OY", { "AO", "IY" } }, { "OH", { "OW", "UW" } },
    };
    auto d = di.find(code);
    if (d != di.end()) {
        Seg a = ph.at(d->second.first), b = ph.at(d->second.second);
        std::snprintf(a.k, sizeof a.k, "%s", code.c_str());
        std::snprintf(b.k, sizeof b.k, "%s", code.c_str());
        b.kind = 'G';
        b.dur = 85;
        out.push_back(a);
        out.push_back(b);
        return;
    }
    auto p = ph.find(code);
    if (p != ph.end()) out.push_back(p->second);
}
} // namespace

const char* const VOWEL_ARC[5] = { "IY", "EH", "AA", "AO", "UW" };

bool phoneme(const std::string& k, Seg& out) {
    auto p = PH().find(k);
    if (p == PH().end()) return false;
    out = p->second;
    return true;
}

std::vector<std::string> wordPhonemes(const std::string& word) {
    std::string w;
    for (char c : word) {
        const char l = char(std::tolower((unsigned char)c));
        if ((l >= 'a' && l <= 'z') || l == '\'') w += l;
    }
    if (w.empty()) return {};
    auto d = DICT().find(w);
    if (d != DICT().end()) { std::vector<std::string> out; splitInto(out, d->second); return out; }
    return letters(w);
}

std::vector<Seg> wordSegments(const std::string& word) {
    std::vector<Seg> out;
    for (const auto& p : wordPhonemes(word)) expand(p, out);
    return out;
}

std::vector<std::string> lyricWords(const std::string& s) {
    std::vector<std::string> out;
    splitInto(out, s);
    return out;
}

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
    for (int i = 0; i < 4; ++i) if (t == OP_TYPE_NAMES[i]) return i;
    return OP_OFF;
}

Op opFrom(const Json& j) {
    Op o;
    if (!j.isObject()) return o;
    o.type = opType(j["type"]);
    o.wave = std::clamp(inum(j, "wave", 0), 0, 10);
    o.pos = num(j, "pos", 0);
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
    o.sample = std::max(0, inum(j, "sample", 0));
    o.rrMode = std::clamp(inum(j, "rrMode", 1), 0, 3);
    o.slice = inum(j, "slice", -1);
    o.start = num(j, "start", 0);
    o.rev = inum(j, "rev", 0);
    o.keytrack = inum(j, "keytrack", 1);
    o.vel = num(j, "vel", 50);
    o.vowel = num(j, "vowel", 0);
    o.cons = num(j, "cons", 100);
    o.breath = num(j, "breath", 0);
    o.env = envFrom(j["env"], Env {});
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

Patch patchFromJson(const Json& j) {
    Patch p;
    if (j.isObject()) {
        p.name = j["name"].str("INIT");
        p.algo = std::clamp(inum(j, "algo", 7), 0, 7);
        p.filter = std::clamp(inum(j, "filter", 1), 0, 5);
        p.cut = num(j, "cut", 110); p.res = num(j, "res", 10); p.drive = num(j, "drive", 0);
        p.grit = inum(j, "grit", 0);
        p.keytrack = num(j, "keytrack", 30); p.fenv = num(j, "fenv", 0);
        p.menv = envFrom(j["menv"], Env { 5, 300, 0, 300 });
        p.glide = num(j, "glide", 0);
        p.glideMode = std::clamp(inum(j, "glideMode", 0), 0, 2);
        p.panMode = std::clamp(inum(j, "panMode", 0), 0, 3);
        p.width = num(j, "width", 30);
        p.bits = std::clamp(inum(j, "bits", 12), 1, 12);
        p.crush = num(j, "crush", 0); p.age = num(j, "age", 0); p.level = num(j, "level", 90);
        p.note = inum(j, "note", 60); p.choke = inum(j, "choke", 0);
        const Json& sp = j["speech"];
        if (sp.isObject()) p.speech = { num(sp, "rate", 100), num(sp, "size", 100), num(sp, "vib", 30), num(sp, "glide", 35) };
        for (int k = 0; k < numOps; ++k) p.ops[size_t(k)] = opFrom(j["ops"][size_t(k)]);
        for (int k = 0; k < 2; ++k) p.lfo[size_t(k)] = lfoFrom(j["lfo"][size_t(k)], k);
        for (int k = 0; k < 6; ++k) {
            const Json& r = j["mod"][size_t(k)];
            if (r.isObject()) p.mod[size_t(k)] = { std::clamp(inum(r, "src", 0), 0, 11), std::clamp(inum(r, "dst", 0), 0, 20), num(r, "amt", 0) };
        }
    } else {
        p.lfo[1] = lfoFrom(Json(), 1);
    }
    p.cost = 0;
    for (const auto& o : p.ops) if (o.type != OP_OFF) p.cost += o.unison;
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

void migrateSong(Json& song) {
    if (!song.isObject() || song["v"].integer(1) >= 2) return;
    if (Json* tracks = song.find("tracks"))
        for (auto& t : tracks->items()) {
            if (!t.isObject() || t["mode"].integer(0) != MODE_LEGATO) continue;
            t.set("mode", MODE_MONO);
            Json* p = t.find("patch");
            if (p == nullptr || !p->isObject()) p = &t.set("patch", Json::object());
            p->set("glideMode", 1);
        }
    if (Json* fx = song.find("fx"))
        for (auto& f : fx->items()) {
            if (!f.isObject()) continue;
            const int type = fxTypeIndex(f["type"].str("OFF"));
            if (type != FX_ECHO && type != FX_PINGPONG) continue;
            int sync = f["sync"].integer(0), div = f["div"].integer(0);
            migrateEcho(sync, div, float(f["p"][0].num(50)), song["bpm"].num(120));
            f.set("sync", sync);
            f.set("div", div);
        }
    song.set("v", 2);
}

int fxTypeIndex(const std::string& name) {
    for (int i = 0; i < FX_COUNT; ++i) if (name == FX_NAMES[i]) return i;
    return FX_OFF;
}

Song songFromJson(const Json& j) {
    Song s;
    s.name = j["name"].str("SONG");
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
        tr.patch = patchFromJson(tj["patch"]);
        if (tr.mode == MODE_LEGATO) { tr.mode = MODE_MONO; tr.patch.glideMode = 1; } // v1 LEGATO
        if (tj["kit"].isArray())
            for (const auto& pj : tj["kit"].items()) tr.kit.push_back(patchFromJson(pj));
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
    for (const auto& tm : j["tempo"].items())
        if (tm.isObject()) s.tempo.emplace_back(std::max(0, tm["bar"].integer(0)), std::clamp(tm["bpm"].num(s.bpm), 20.0, 300.0));
    std::sort(s.tempo.begin(), s.tempo.end());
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
    else if (i == P_STUTTER_LEN) s.stutterLen = v;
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
    if (i < numPerformTargets) {
        Json* tracks = song.find("tracks");
        if (tracks != nullptr && tracks->isArray() && size_t(i - P_MUTE) < tracks->size()) tracks->at(size_t(i - P_MUTE)).set("mute", v >= 0.5f ? 1 : 0);
    }
}

} // namespace s88
