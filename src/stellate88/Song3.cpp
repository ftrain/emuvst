// Song version 3 (docs/STELLATE88.md section 11): the song is a chain of scenes (sections), patterns carry their
// mangles and their lanes, and chord sequences sit under the scenes. The migration from versions 1 and 2 is here, as
// JSON to JSON, so the plugin, the browser and the tests all see the same version 3 document; ui/ (the kernel's
// schema) migrates the same way and tests/fixtures/v3 holds what both must make of every demo song.
#include "Mangles.h"
#include "Model.h"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <map>

namespace s88 {

// as the screen's schema names them (ui/os/doc/schema.js S.LANE.DSTS); a mangle's parameter is 'MANGLE <index> <param id>'
const char* const LANE_DST_NAMES[LD_COUNT] = { "", "LEVEL", "PAN", "CUTOFF", "RESONANCE", "DRIVE", "ENV", "DECAY", "AGE", "SEND A", "SEND B",
                                               "SEND C", "TABLE X", "TABLE Y", "TABLE Z", "FM AMOUNT", "BEND", "VOWEL", "EQ LOW", "EQ MID", "EQ MID FREQ", "EQ HIGH",
                                               "VELOCITY", "MANGLE" };

int laneValue(const LaneDef& l, int local, int pass, int len) {
    const int n = std::min(len, int(l.vals.size()));
    if (n <= 0 || local < 0) return -1;
    local %= n;
    if (l.play == LP_ONCE && pass > 0) { // the first pass, then its last value held
        for (int i = n - 1; i >= 0; --i) if (l.vals[size_t(i)] >= 0) return l.vals[size_t(i)];
        return -1;
    }
    if (l.play == LP_PINGPONG && (pass & 1)) local = n - 1 - local;
    return l.vals[size_t(local)];
}

int Song::sectionAt(long bar, long& into) const {
    into = 0;
    if (sections.empty() || sectionStart.size() != sections.size() + 1) return -1;
    const long total = std::max(1, sectionStart.back());
    bar = ((bar % total) + total) % total;
    for (size_t i = 0; i < sections.size(); ++i)
        if (bar < sectionStart[i + 1]) { into = bar - sectionStart[i]; return int(i); }
    return int(sections.size()) - 1;
}

int Song::sceneIndex(const std::string& id) const {
    for (size_t i = 0; i < scenes.size(); ++i) if (scenes[i].id == id) return int(i);
    return -1;
}

Chord homeChord(const Song& s, int scene) {
    const ChordSeq* q = nullptr;
    if (scene >= 0 && scene < int(s.scenes.size()) && s.scenes[size_t(scene)].prog >= 0 && s.scenes[size_t(scene)].prog < int(s.progs.size()))
        q = &s.progs[size_t(s.scenes[size_t(scene)].prog)];
    else if (!s.progs.empty()) q = &s.progs[0];
    if (q != nullptr && q->hasHome) return q->home;
    return chordAt(s, scene, 0);
}

Chord chordAt(const Song& s, int scene, double beat) {
    const ChordSeq* q = nullptr;
    if (scene >= 0 && scene < int(s.scenes.size()) && s.scenes[size_t(scene)].prog >= 0 && s.scenes[size_t(scene)].prog < int(s.progs.size()))
        q = &s.progs[size_t(s.scenes[size_t(scene)].prog)];
    else if (!s.progs.empty()) q = &s.progs[0];
    if (q != nullptr && !q->chords.empty() && q->total > 0) {
        double b = std::fmod(beat, q->total);
        if (!(b >= 0)) b = b < 0 ? b + q->total : 0;
        for (size_t i = 0; i < q->chords.size(); ++i) {
            if (b < q->beats[i] - 1e-9) return q->chords[i];
            b -= q->beats[i];
        }
        return q->chords.back();
    }
    Chord c; // the key's tonic chord, stacked in the scale
    const auto& sc = scaleSteps(s.scale);
    c.root = c.bass = s.key;
    c.n = 3;
    if (sc.size() == 7) { c.tones[1] = sc[2]; c.tones[2] = sc[4]; }
    else {
        const bool minor = std::find(sc.begin(), sc.end(), 3) != sc.end() && std::find(sc.begin(), sc.end(), 4) == sc.end();
        c.tones[1] = minor ? 3 : 4; c.tones[2] = 7;
    }
    return c;
}

// ====================================================================== migration
namespace {
Json arr() { return Json::array(); }
Json obj() { return Json::object(); }
void erase(Json& o, const char* key) {
    auto& m = o.members();
    m.erase(std::remove_if(m.begin(), m.end(), [&](const auto& kv) { return kv.first == key; }), m.end());
}
// version 2's lane destinations (M.LANE_DSTS), as version 3's
const int OLD_LANE[15] = { LD_NONE, LD_CUTOFF, LD_RES, LD_DRIVE, LD_TABLEX, LD_FM, LD_BEND, LD_VOWEL, LD_AGE, LD_PAN, LD_SENDA, LD_SENDB, LD_SENDC, LD_TABLEY, LD_TABLEZ };

// version 1: algorithms, bits, the choir (as patchFromJson read them with version 1)
void migratePatchV1(Json& p) {
    if (!p.isObject()) return;
    if (p["algo"].integer(-1) == 7) p.set("algo", 11);
    if (p["bits"].isNumber()) { const int b = p["bits"].integer(16); p.set("bits", b >= 12 ? 16 : std::clamp(b, 8, 16)); }
    if (Json* ops = p.find("ops"))
        for (auto& o : ops->items()) {
            if (!o.isObject()) continue;
            if (o["type"].str("") == "VOICE" && !o["choir"].isNumber()) { o.set("choir", std::clamp(o["unison"].integer(1), 1, 4)); o.set("unison", 1); }
        }
}
} // namespace

Json migrateSong(const Json& in) {
    if (!in.isObject()) return in;
    const int version = in["v"].integer(1);
    if (version >= 3) return in;
    Json j = in;
    const int key = ((j["key"].integer(0) % 12) + 12) % 12;
    const std::string scale = j["scale"].str("MAJOR");
    Json* tracks = j.find("tracks");
    if (tracks == nullptr || !tracks->isArray()) { j.set("tracks", arr()); tracks = j.find("tracks"); }
    const int nt = std::min(int(tracks->size()), 16); // (the old machine's sixteen: more than eight are folded after, foldTracks)
    // ---- version 1
    if (version < 2) {
        for (auto& t : tracks->items()) {
            if (!t.isObject()) continue;
            if (t["mode"].integer(0) == MODE_LEGATO) { t.set("mode", MODE_MONO); if (Json* p = t.find("patch")) if (p->isObject()) p->set("glideMode", GM_LEGATO); }
            if (Json* p = t.find("patch")) migratePatchV1(*p);
            if (Json* k = t.find("kit")) for (auto& p : k->items()) migratePatchV1(p);
        }
        if (Json* fx = j.find("fx"))
            for (auto& f : fx->items()) {
                if (!f.isObject()) continue;
                const int type = fxTypeIndex(f["type"].str("OFF"));
                if (type != FX_ECHO && type != FX_PINGPONG && type != FX_TAPE) continue;
                int sync = f["sync"].integer(1), div = f["div"].integer(2);
                migrateEcho(sync, div, float(f["p"][0].num(50)), j["bpm"].num(120));
                f.set("sync", sync); f.set("div", div);
            }
    }
    // ---- the tracks: inserts, mangles onto patterns, lanes
    for (auto& t : tracks->items()) {
        if (!t.isObject()) continue;
        if (!t["inserts"].isArray()) {
            Json ins = arr();
            const Json& one = t["insert"];
            if (one.isObject() && insertTypeIndex(one["type"].str("OFF")) != INS_OFF) { Json x = one; if (!x["on"].isNumber()) x.set("on", 1); ins.push(x); }
            t.set("inserts", ins);
        }
        erase(t, "insert");
        if (!t["follow"].isString()) t.set("follow", "OFF"); // written as they sound: an older song's notes do not move with the chords
        const Json mangles = t["mangles"].isArray() ? t["mangles"] : arr();
        if (!t["patterns"].isArray() || t["patterns"].size() == 0) { // (a track without patterns had its mangles play over an empty one)
            Json pats = arr(), p = obj();
            p.set("name", "A"); p.set("len", 16); p.set("notes", arr());
            pats.push(p);
            t.set("patterns", pats);
        }
        if (Json* pats = t.find("patterns"))
            for (auto& p : pats->items()) {
                if (!p.isObject()) continue;
                p.set("mangles", mangles); // (version 2's chain is the track's: every pattern gets it, as the screen's schema does)
                if (!p["lanes"].isArray()) {
                    Json lanes = arr();
                    const Json& l = p["lane"];
                    const int d = l["dst"].integer(0);
                    if (l.isObject() && d > 0 && d < 15) {
                        Json x = obj();
                        x.set("dst", LANE_DST_NAMES[OLD_LANE[d]]);
                        Json vals = arr();
                        const int len = std::clamp(p["len"].integer(16), 1, 1024);
                        for (int i = 0; i < len; ++i) vals.push(l["vals"][size_t(i)].isNumber() ? l["vals"][size_t(i)].integer(-1) : -1);
                        x.set("vals", vals);
                        x.set("play", "LOOP");
                        x.set("on", 1);
                        lanes.push(x);
                    }
                    p.set("lanes", lanes);
                }
                erase(p, "lane");
            }
        erase(t, "mangles");
    }
    // ---- the chord track: prog {text, bars, lift} to progs, rotated to where each section starts
    const Json prog = j["prog"];
    struct Tok { std::string t; };
    std::vector<std::string> toks;
    int progBars = std::clamp(prog["bars"].integer(2), 1, 16);
    if (prog.isObject()) {
        std::string tok;
        const std::string text = prog["text"].str("");
        auto flush = [&] { Chord c; if (!tok.empty() && parseChord(tok, key, scale, c)) toks.push_back(tok); tok.clear(); };
        for (char ch : text) { if (ch == ' ' || ch == '\t' || ch == '\n' || ch == ',' || ch == '|') flush(); else tok += ch; }
        flush();
    }
    std::vector<std::pair<int, int>> lift;
    for (const auto& l : prog["lift"].items()) if (l.isObject()) lift.emplace_back(std::max(0, l["bar"].integer(0)), std::clamp(l["semis"].integer(0), -12, 12));
    std::sort(lift.begin(), lift.end());
    const long seqBars = long(toks.size()) * progBars;
    Json progs = arr();
    std::map<std::pair<long, int>, std::string> progIds; // (rotation in bars, lift) -> id
    auto progFor = [&](long startBar) -> std::string {
        if (toks.empty()) return "";
        int semis = 0;
        for (const auto& l : lift) if (l.first <= startBar) semis = l.second;
        const long rot = ((startBar % seqBars) + seqBars) % seqBars;
        const auto k = std::make_pair(rot, semis);
        auto it = progIds.find(k);
        if (it != progIds.end()) return it->second;
        char id[16];
        std::snprintf(id, sizeof id, "p%d", int(progIds.size()) + 1);
        Json q = obj();
        q.set("id", id);
        std::string name = "CHORDS";
        if (rot) name += " @" + std::to_string(rot + 1);
        if (semis) name += (semis > 0 ? " +" : " ") + std::to_string(semis);
        q.set("name", name);
        Json cs = arr();
        // the sequence from bar rot: its chord there (perhaps partway through it), then round
        long b = rot;
        for (long done = 0; done < seqBars;) {
            const size_t i = size_t(b / progBars) % toks.size();
            const long left = progBars - b % progBars, len = std::min(left, seqBars - done);
            Json c = chordToJson(toks[i], int(len * 4));
            if (semis) c.set("tr", semis);
            cs.push(c);
            done += len;
            b = (b + len) % seqBars;
        }
        q.set("chords", cs);
        progs.push(q);
        progIds[k] = id;
        return id;
    };
    // ---- scenes: the old ones kept (a track left unchanged plays its current pattern; off is silent)
    Json scenes = arr();
    std::vector<std::vector<int>> scenePats;
    std::vector<std::string> sceneProg;
    auto trackCur = [&](int t) { return std::max(0, (*tracks)[size_t(t)]["cur"].integer(0)); };
    auto nPats = [&](int t) { return int((*tracks)[size_t(t)]["patterns"].size()); };
    for (const auto& sc : j["scenes"].items()) {
        if (!sc.isObject()) continue;
        std::vector<int> pats(size_t(nt), -1);
        for (int t = 0; t < nt; ++t) { // (as the screen's schema does: off rests; a pattern missing or out of range is the first)
            const Json& pj = sc["pats"].isArray() ? sc["pats"][size_t(t)] : (*tracks)[size_t(t)]["cur"];
            const bool off = sc["on"].isArray() && sc["on"][size_t(t)].isNumber() && sc["on"][size_t(t)].integer(1) == 0;
            const int p = pj.isNumber() ? pj.integer(-1) : -1;
            pats[size_t(t)] = off ? -1 : p < 0 || p >= nPats(t) ? 0 : p;
        }
        Json x = obj();
        char id[16];
        std::snprintf(id, sizeof id, "s%d", int(scenes.size()) + 1);
        x.set("id", id);
        x.set("name", sc["name"].str(std::string("SCENE ") + std::to_string(scenes.size() + 1)).substr(0, 16));
        x.set("color", sc["color"].str("t" + std::to_string(scenes.size() % 8)));
        Json pj = arr();
        for (int p : pats) pj.push(p);
        x.set("pats", pj);
        const std::string pid = progFor(0);
        if (!pid.empty()) x.set("prog", pid);
        scenes.push(x);
        scenePats.push_back(pats);
        sceneProg.push_back(pid);
    }
    // ---- sections: the clip grid cut at every bar where a clip starts or ends; each run a section, the same runs one scene
    struct C { int t, bar, p, len; };
    std::vector<C> clips;
    for (const auto& c : j["clips"].items()) {
        const C x { c["t"].integer(0), std::max(0, c["bar"].integer(0)), c["p"].integer(0), std::max(1, c["len"].integer(1)) };
        if (x.t >= 0 && x.t < nt && x.bar < 100000 && x.len < 100000) clips.push_back(x);
    }
    std::vector<int> cuts { 0 };
    for (const auto& c : clips) { cuts.push_back(c.bar); cuts.push_back(c.bar + c.len); }
    std::sort(cuts.begin(), cuts.end());
    cuts.erase(std::unique(cuts.begin(), cuts.end()), cuts.end());
    Json sections = arr();
    const size_t nOld = scenes.size();
    auto sceneFor = [&](const std::vector<int>& pats, const std::string& pid) { // the same run (among the new scenes) is one scene
        for (size_t i = nOld; i < scenePats.size(); ++i) if (scenePats[i] == pats && sceneProg[i] == pid) return scenes[i]["id"].str();
        Json x = obj();
        char id[16];
        std::snprintf(id, sizeof id, "s%d", int(scenes.size()) + 1);
        x.set("id", id);
        x.set("name", std::string("PART ") + char('A' + (scenes.size() - nOld) % 26));
        x.set("color", "t" + std::to_string(scenes.size() % 8));
        Json pj = arr();
        for (int p : pats) pj.push(p);
        x.set("pats", pj);
        if (!pid.empty()) x.set("prog", pid);
        scenes.push(x);
        scenePats.push_back(pats);
        sceneProg.push_back(pid);
        return std::string(id);
    };
    if (!clips.empty()) {
        for (size_t k = 0; k + 1 < cuts.size(); ++k) {
            const int b0 = cuts[k], b1 = cuts[k + 1];
            std::vector<int> pats(size_t(nt), -1);
            for (int t = 0; t < nt; ++t)
                for (const auto& c : clips) if (c.t == t && b0 >= c.bar && b0 < c.bar + c.len) { pats[size_t(t)] = std::max(0, c.p); break; }
            Json s = obj();
            s.set("scene", sceneFor(pats, progFor(b0)));
            s.set("bars", b1 - b0);
            sections.push(s);
        }
    } else { // no arrangement: the patterns playing, one section as long as the old loop
        std::vector<int> pats(size_t(nt), -1);
        for (int t = 0; t < nt; ++t) pats[size_t(t)] = trackCur(t);
        const Json& loop = j["loop"];
        const int bars = loop.isArray() ? loop[1].integer(8) - loop[0].integer(0) : 8;
        Json s = obj();
        s.set("scene", sceneFor(pats, progFor(0)));
        s.set("bars", std::clamp(bars, 1, 1024));
        sections.push(s);
    }
    { // the scene the screen shows: the old current one, else the first new one
        const int cs = j["curScene"].integer(-1);
        j.set("curScene", cs >= 0 && cs < int(nOld) ? cs : nOld < scenes.size() ? int(nOld) : 0);
    }
    j.set("scenes", scenes);
    j.set("sections", sections);
    j.set("progs", progs);
    erase(j, "clips");
    erase(j, "loop");
    j.set("v", 3);
    return j;
}

} // namespace s88
