// Song version 3 in the engine (docs/STELLATE88.md section 11): the migration (against tests/fixtures/v3, which the
// kernel's JS migration must also make), sections and scenes on the transport (launch, locate, loop), mangles on
// patterns with render == playback note for note for every mangle, lanes (perform parameters, velocity, a mangle's
// parameter; LOOP, ONCE, PINGPONG), JOIN and SPLIT, perform motions, recordLane's op, and chord sequences (beat by
// beat, spelled with voice leading).
//
//   S88_WRITE_FIXTURES=1 s88v3    writes tests/fixtures/v3/*.json from tests/fixtures/v2/*.json (review the diff)
#include "../src/stellate88/Studio.h"
#include "../src/stellate88/Mangles.h"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <map>
#include <set>
#include <sstream>
#include <string>
#include <tuple>
#include <vector>

using namespace s88;

namespace {
int failures = 0;
void check(bool ok, const std::string& what) {
    std::printf("%s %s\n", ok ? "ok  " : "FAIL", what.c_str());
    if (!ok) ++failures;
}
std::string readFile(const std::string& path) {
    std::ifstream f(path, std::ios::binary);
    std::stringstream s;
    s << f.rdbuf();
    return s.str();
}
Json parsed(const std::string& s) { bool ok = false; Json j = Json::parse(s, &ok); if (!ok) std::printf("bad json: %.200s\n", s.c_str()); return j; }
constexpr double SR = 48000;
constexpr int BLOCK = 256;

struct Rig {
    Studio studio;
    std::vector<float> L = std::vector<float>(BLOCK), R = std::vector<float>(BLOCK);
    Rig() { studio.prepare(SR, BLOCK); }
    Engine& e() { return studio.engine(); }
    void run(int blocks) { for (int b = 0; b < blocks; ++b) { e().process(L.data(), R.data(), nullptr, BLOCK); studio.idle(); } }
    Json status() { return parsed(studio.statusJson(false)); }
};

// a version 3 song: tracks given as JSON, scenes, sections, progs
std::string song3(const std::string& tracks, const std::string& scenes, const std::string& sections, const std::string& progs = "[]", int bpm = 120) {
    return "{\"v\":3,\"name\":\"T\",\"bpm\":" + std::to_string(bpm) + ",\"swing\":50,\"key\":0,\"scale\":\"MINOR\",\"master\":80,\"tracks\":[" + tracks +
           "],\"scenes\":" + scenes + ",\"sections\":" + sections + ",\"progs\":" + progs + ",\"fx\":[{\"type\":\"OFF\"},{\"type\":\"OFF\"},{\"type\":\"OFF\"}]}";
}
std::string saw = "{\"name\":\"P\",\"algo\":11,\"filter\":1,\"cut\":90,\"level\":90,\"ops\":[{\"type\":\"OSC\",\"wave\":2,\"level\":100,\"env\":{\"a\":1,\"d\":200,\"s\":80,\"r\":40}}]}";
std::string track(int mode, const std::string& patterns, const std::string& more = "") {
    return "{\"name\":\"A\",\"mode\":" + std::to_string(mode) + ",\"level\":100,\"pan\":0,\"human\":0,\"patch\":" + saw + ",\"patterns\":" + patterns + more + "}";
}
std::string notesUp(int len, int every, int n0) {
    std::string s = "[";
    for (int i = 0; i < len; i += every) s += std::string(i ? "," : "") + "{\"s\":" + std::to_string(i) + ",\"n\":" + std::to_string(n0 + (i * 5) % 12) + ",\"l\":" + std::to_string(std::max(1, every - 1)) + ",\"v\":" + std::to_string(70 + i) + "}";
    return s + "]";
}
// the notes a song plays on track t over `bars` bars (looping scene 0 from the start), as (pos in 1/100 steps, note, vel)
std::vector<std::tuple<long, int, int>> playback(Rig& rig, const std::string& song, int t, int bars, int mode = 0, double D = 1) {
    rig.studio.setSong(song);
    rig.studio.setTransport(mode, 0, 0, 100);
    rig.studio.command({ Command::Stop });
    rig.studio.command({ Command::AllOff });
    rig.run(2);
    std::vector<NoteLogEntry> log;
    log.reserve(8192);
    rig.e().noteLog = &log;
    rig.studio.command({ Command::Play });
    rig.run(int(bars * 2 * SR / BLOCK) + 4);
    rig.e().noteLog = nullptr;
    rig.studio.command({ Command::Stop });
    rig.run(2);
    std::vector<std::tuple<long, int, int>> out;
    for (const auto& x : log) if (x.t == t && x.pos16 >= 0 && x.pos16 < bars * 16 - 0.005) out.emplace_back(std::lround(x.pos16 / D * 100), x.n, x.v);
    std::sort(out.begin(), out.end());
    return out;
}
std::vector<std::tuple<long, int, int>> rendered(const Json& notes, int bars, double D = 1) {
    std::vector<std::tuple<long, int, int>> out;
    for (const auto& n : notes.items()) {
        const long at = long(n["s"].integer()) * 100 + n["o"].integer();
        if (at < long(bars * 16 / D * 100)) out.emplace_back(at, n["n"].integer(), n["v"].integer());
    }
    std::sort(out.begin(), out.end());
    return out;
}
} // namespace

int main() {
    const std::string ui = S88_UI_DIR, tests = S88_TESTS_DIR;
    namespace fs = std::filesystem;

    // ---------------------------------------------------------------- the migration against the fixtures
    {
        int n = 0, same = 0;
        const bool write = std::getenv("S88_WRITE_FIXTURES") != nullptr;
        std::vector<fs::path> files;
        for (const auto& f : fs::directory_iterator(tests + "/fixtures/v2")) if (f.path().extension() == ".json") files.push_back(f.path());
        std::sort(files.begin(), files.end());
        bool idem = true, plays = true;
        for (const auto& f : files) {
            const Json v3 = migrateSong(parsed(readFile(f.string())));
            const std::string out = v3.dump();
            const std::string fx = tests + "/fixtures/v3/" + f.filename().string();
            if (write) std::ofstream(fx) << out << "\n";
            ++n;
            std::string want = readFile(fx);
            while (!want.empty() && (want.back() == '\n' || want.back() == '\r')) want.pop_back();
            if (want == out) ++same;
            else std::printf("     %s: the migration differs from its fixture\n", f.filename().string().c_str());
            idem = idem && migrateSong(v3).dump() == out;
            const Song s = songFromJson(v3);
            plays = plays && !s.sections.empty() && !s.scenes.empty() && s.loop[1] >= 1;
        }
        std::printf("     %d demo songs (v1/v2) migrated, %d as their fixtures\n", n, same);
        check(n > 0 && same == n, "the v3 migration of every demo song is its fixture (tests/fixtures/v3: the JS kernel must agree)");
        check(idem && plays, "the migration is idempotent, and every migrated song has sections and scenes");
        // the clip grid: cut at every clip boundary; identical runs share a scene
        const Json g = migrateSong(parsed("{\"v\":2,\"tracks\":[{\"patterns\":[{\"len\":16},{\"len\":16}]},{\"patterns\":[{\"len\":16}]}],"
                                          "\"clips\":[{\"t\":0,\"bar\":0,\"p\":0,\"len\":4},{\"t\":1,\"bar\":2,\"p\":0,\"len\":2},{\"t\":0,\"bar\":4,\"p\":0,\"len\":2},{\"t\":0,\"bar\":6,\"p\":1,\"len\":2}],"
                                          "\"scenes\":[{\"name\":\"OLD\",\"pats\":[1,0],\"on\":[1,0]}]}"));
        std::string secs;
        for (const auto& s : g["sections"].items()) secs += s["scene"].str() + ":" + std::to_string(s["bars"].integer()) + " ";
        std::printf("     clips 0:[0,4) 1:[2,4) 0:[4,6) 0p1:[6,8) -> sections %s; scenes %zu\n", secs.c_str(), g["scenes"].size());
        check(secs == "S2:2 S3:2 S2:2 S1:2 " && g["scenes"][0]["name"].str() == "OLD" && g["scenes"][0]["pats"][1].integer() == -1 && g["v"].integer() == 3,
              "the clip grid becomes sections (one per run of bars), the same run one scene (an old one too); old scenes kept (off: a rest)");
    }

    Rig rig;

    // ---------------------------------------------------------------- sections, scenes, launch, locate, loop
    {
        const std::string pats = "[{\"name\":\"A\",\"len\":16,\"notes\":[{\"s\":0,\"n\":60,\"l\":1}]},{\"name\":\"B\",\"len\":16,\"notes\":[{\"s\":0,\"n\":72,\"l\":1}]}]";
        const std::string s = song3(track(0, pats), "[{\"id\":\"V\",\"name\":\"VERSE\",\"pats\":[0]},{\"id\":\"C\",\"name\":\"CHORUS\",\"pats\":[1]},{\"id\":\"R\",\"name\":\"REST\",\"pats\":[-1]}]",
                                    "[{\"scene\":\"V\",\"bars\":2},{\"scene\":\"C\",\"bars\":1,\"repeat\":2},{\"scene\":\"R\",\"bars\":1},{\"scene\":\"V\",\"bars\":1}]");
        const auto p = playback(rig, s, 0, 7, 1);
        std::string seq;
        for (const auto& x : p) seq += std::to_string(std::get<1>(x)) + "@" + std::to_string(std::get<0>(x) / 1600) + " ";
        std::printf("     the song: %s\n", seq.c_str());
        check(seq == "60@0 60@1 72@2 72@3 60@5 60@6 " && songFromJson(parsed(s)).loop[1] == 6, "the song plays its sections in order (a repeat, a rest, a ghost of the verse), then round");
        // launching a scene: from the bar, then it loops; locate; loopScene back to the song
        rig.studio.setSong(s);
        rig.studio.setTransport(1, 0, 0, 100);
        rig.run(1);
        std::vector<NoteLogEntry> log;
        log.reserve(4096);
        rig.e().noteLog = &log;
        rig.studio.command({ Command::Play });
        rig.run(int(0.5 * SR / BLOCK)); // a quarter into bar 1
        bool h = false;
        rig.studio.call("launchScene", parsed("[\"C\"]"), h);
        rig.run(int(4 * 2 * SR / BLOCK));
        const Json st = rig.status();
        std::string after;
        for (const auto& x : log) if (x.pos16 >= 15.9) after += std::to_string(x.n) + (std::getenv("S88_DEBUG") ? "@" + std::to_string(x.pos16) : std::string()) + " ";
        std::printf("     launch CHORUS a beat in: %s(scene %d, loopScene %d)\n", after.c_str(), st["scene"].integer(-9), int(st["loopScene"].num()));
        check(after.rfind("72 72 72 72", 0) == 0 && st["scene"].integer() == 1 && st["loopScene"].num() == 1, "launchScene(id): the scene from the next bar, looped");
        log.clear();
        rig.studio.call("loopScene", parsed("[false]"), h);
        rig.studio.call("locate", parsed("[3]"), h); // the REST section (bar 4)
        rig.run(int(2 * 2 * SR / BLOCK));
        std::string loc;
        for (const auto& x : log) loc += std::to_string(x.n) + "@" + std::to_string(long(x.pos16 / 16 + 0.01)) + " ";
        std::printf("     loopScene off, locate section 3: %s\n", loc.c_str());
        check(loc.rfind("60@5 60@6", 0) == 0, "locate(section): the song from there (a rest, then the verse)");
        rig.e().noteLog = nullptr;
        rig.studio.command({ Command::Stop });
        rig.run(2);
    }

    // ---------------------------------------------------------------- render == playback, every mangle, across loops
    {
        int total = 0, agree = 0;
        std::string bad;
        const int nm = MG_COUNT;
        for (int m = 0; m < nm; ++m) {
            const MangleInfo& info = MANGLES[m];
            for (int mode : { 0, 1, 3 }) {
                if (!(info.modes & (1 << mode))) continue;
                // the mangle with its parameters off the default (dice in its chances), on a pattern of 12 steps (it
                // goes round in a 16-step bar), with a velocity lane and a lane on the mangle's first parameter
                std::string p = "{";
                for (int k = 0; k < info.np; ++k) {
                    const MangleParam& q = info.p[k];
                    double v = q.def;
                    if (std::string(q.id) == "chance" || std::string(q.id) == "density" || std::string(q.id) == "random") v = 60;
                    if (m == MG_ARP && k == 0) v = 3; // RANDOM
                    p += std::string(k ? "," : "") + "\"" + q.id + "\":" + std::to_string(v);
                }
                if (info.text) p += std::string(info.np ? "," : "") + "\"text\":\"" + (mode == 3 ? info.textDrums : info.textDef) + "\"";
                p += "}";
                std::string lanes = "[{\"dst\":\"velocity\",\"vals\":[100,-1,60,-1,127,-1,90,-1,110,-1,70,-1],\"play\":\"PINGPONG\"}";
                if (info.np > 0 && m != MG_GROOVE) lanes += ",{\"dst\":{\"mangle\":0,\"param\":\"" + std::string(info.p[0].id) + "\"},\"vals\":[0,-1,-1,127,-1,-1,64,-1,-1,30,-1,-1],\"play\":\"LOOP\"}";
                lanes += "]";
                const std::string notes = mode == 3 ? "[{\"s\":0,\"n\":0,\"v\":100},{\"s\":4,\"n\":1,\"v\":90},{\"s\":7,\"n\":2,\"v\":80},{\"s\":10,\"n\":3,\"v\":100}]" : notesUp(12, 3, 55);
                const std::string pats = "[{\"name\":\"A\",\"len\":12,\"notes\":" + notes + ",\"mangles\":[{\"type\":\"" + info.name + "\",\"on\":1,\"p\":" + p + "}],\"lanes\":" + lanes + "}]";
                const std::string s = song3(track(mode, pats, mode == 3 ? ",\"kit\":[" + saw + "," + saw + "," + saw + "," + saw + "," + saw + "," + saw + "," + saw + "," + saw + "]" : ""),
                                            "[{\"id\":\"A\",\"pats\":[0],\"prog\":\"P\"}]", "[{\"scene\":\"A\",\"bars\":4}]",
                                            "[{\"id\":\"P\",\"chords\":[{\"deg\":\"i\",\"beats\":6},{\"deg\":\"VI\",\"q\":\"MAJ7\",\"beats\":2},{\"deg\":\"iv\",\"inv\":1,\"beats\":4},{\"deg\":\"V\",\"q\":\"7\",\"beats\":4,\"tr\":2}]}]");
                int len = 0;
                const Json r = renderPattern(songFromJson(parsed(s)), 0, 0, 4, -1, len);
                const auto want = rendered(r, 4);
                const auto got = playback(rig, s, 0, 4, 0);
                ++total;
                // the same notes; a humanized time may round a hundredth of a step apart, and the last half step is the next bar's
                auto near = [&](std::vector<std::tuple<long, int, int>> a, std::vector<std::tuple<long, int, int>> b) {
                    auto cut = [](std::vector<std::tuple<long, int, int>>& v) { v.erase(std::remove_if(v.begin(), v.end(), [](const auto& x) { return std::get<0>(x) >= 6350; }), v.end()); };
                    cut(a); cut(b);
                    if (a.size() != b.size()) return false;
                    for (size_t i = 0; i < a.size(); ++i)
                        if (std::abs(std::get<0>(a[i]) - std::get<0>(b[i])) > 2 || std::get<1>(a[i]) != std::get<1>(b[i]) || std::get<2>(a[i]) != std::get<2>(b[i])) return false;
                    return true;
                };
                if (near(want, got) && (!got.empty() || m == MG_THIN)) ++agree;
                else {
                    bad += std::string(info.name) + "/" + std::to_string(mode) + " (" + std::to_string(want.size()) + " vs " + std::to_string(got.size()) + ") ";
                    if (std::getenv("S88_DEBUG")) {
                        for (auto& x : want) std::printf("%ld/%d/%d ", std::get<0>(x), std::get<1>(x), std::get<2>(x));
                        std::printf("\n");
                        for (auto& x : got) std::printf("%ld/%d/%d ", std::get<0>(x), std::get<1>(x), std::get<2>(x));
                        std::printf("\n");
                    }
                }
            }
        }
        std::printf("     render == playback: %d of %d (mangle x track mode)%s%s\n", agree, total, bad.empty() ? "" : "; off: ", bad.c_str());
        check(agree == total && total >= 40, "render(t, p) is playback, note for note, for every mangle on every mode it takes, over 4 bars of a 12-step pattern (lanes, RANDOM, a chord sequence)");
    }

    // ---------------------------------------------------------------- JOIN and SPLIT
    {
        auto one = [&](const std::string& mangle, const std::string& notes) {
            const std::string s = song3(track(1, "[{\"name\":\"A\",\"len\":16,\"notes\":" + notes + ",\"mangles\":[" + mangle + "]}]"), "[{\"id\":\"A\",\"pats\":[0]}]", "[{\"scene\":\"A\",\"bars\":1}]");
            int len = 0;
            return renderPattern(songFromJson(parsed(s)), 0, 0, 1, -1, len);
        };
        const Json j = one("{\"type\":\"JOIN\",\"p\":{\"gap\":1,\"pitch\":0}}", "[{\"s\":0,\"n\":60,\"l\":1},{\"s\":1,\"n\":60,\"l\":1},{\"s\":3,\"n\":60,\"l\":2},{\"s\":8,\"n\":60,\"l\":1},{\"s\":9,\"n\":62,\"l\":1}]");
        std::string js;
        for (const auto& n : j.items()) js += std::to_string(n["s"].integer()) + ":" + std::to_string(n["n"].integer()) + "x" + std::to_string(n["l"].integer()) + " ";
        std::printf("     JOIN gap 1, same pitch: %s\n", js.c_str());
        check(js == "0:60x5 8:60x1 9:62x1 ", "JOIN ties repeated notes within the gap into one (a different pitch stays)");
        const Json sp = one("{\"type\":\"SPLIT\",\"p\":{\"how\":0,\"count\":4,\"shape\":1,\"gate\":50}}", "[{\"s\":0,\"n\":60,\"l\":8,\"v\":100}]");
        std::string ss;
        for (const auto& n : sp.items()) ss += std::to_string(n["s"].integer()) + ":" + std::to_string(n["v"].integer()) + " ";
        std::printf("     SPLIT 4, falling: %s\n", ss.c_str());
        check(sp.size() == 4 && sp[0]["v"].integer() == 100 && sp[3]["v"].integer() == 50 && sp[1]["s"].integer() == 2, "SPLIT divides a note into repeats, their velocities shaped");
    }

    // ---------------------------------------------------------------- lanes on perform parameters: LOOP, ONCE, PINGPONG
    {
        LaneDef l;
        l.vals = { 0, 10, 20, 30 };
        l.play = LP_ONCE;
        const bool once = laneValue(l, 2, 0, 4) == 20 && laneValue(l, 0, 1, 4) == 30 && laneValue(l, 3, 5, 4) == 30;
        l.play = LP_PINGPONG;
        const bool pp = laneValue(l, 0, 0, 4) == 0 && laneValue(l, 0, 1, 4) == 30 && laneValue(l, 3, 1, 4) == 0 && laneValue(l, 1, 2, 4) == 10;
        check(once && pp, "lane play modes: ONCE holds its last value after the first pass; PINGPONG goes back on odd passes");
        // a cutoff lane: dark on the first half of the bar, bright on the second; the level lane on another track
        auto centroidOf = [&](const std::string& lanes) {
            const std::string s = song3(track(1, "[{\"name\":\"A\",\"len\":16,\"notes\":[{\"s\":0,\"n\":48,\"l\":16}],\"lanes\":" + lanes + "}]"), "[{\"id\":\"A\",\"pats\":[0]}]", "[{\"scene\":\"A\",\"bars\":1}]");
            rig.studio.setSong(s);
            rig.studio.setTransport(0, 0, 0, 100);
            rig.run(2);
            rig.studio.command({ Command::Play });
            std::vector<float> x;
            for (int b = 0; b < int(2 * SR / BLOCK); ++b) { rig.run(1); x.insert(x.end(), rig.L.begin(), rig.L.end()); }
            rig.studio.command({ Command::Stop });
            rig.run(4);
            auto c = [&](size_t a, size_t b) { // a zero-crossing rate, as a brightness
                double z = 0, e = 0;
                for (size_t i = a + 1; i < b; ++i) { const double d = x[i] - x[i - 1]; z += d * d; e += double(x[i]) * x[i]; }
                return std::sqrt(z / std::max(1e-12, e));
            };
            const size_t h = x.size() / 2;
            return std::make_pair(c(h / 4, h), c(h + h / 4, x.size()));
        };
        const auto cl = centroidOf("[{\"dst\":\"cutoff\",\"vals\":[30,-1,-1,-1,-1,-1,-1,-1,120,-1,-1,-1,-1,-1,-1,-1]}]");
        std::printf("     cutoff lane 30 then 120: brightness %.3f then %.3f\n", cl.first, cl.second);
        check(cl.second > cl.first * 2, "a lane on CUTOFF moves the filter step by step");
    }

    // ---------------------------------------------------------------- perform motions, and recordLane's op
    {
        const std::string s = song3(track(1, "[{\"name\":\"A\",\"len\":16,\"notes\":[{\"s\":0,\"n\":48,\"l\":16}]}]"), "[{\"id\":\"A\",\"pats\":[0]}]", "[{\"scene\":\"A\",\"bars\":1}]");
        rig.studio.setSong(s);
        rig.studio.setTransport(0, 0, 0, 100);
        rig.run(2);
        rig.studio.command({ Command::Play });
        bool h = false;
        rig.studio.call("motion", parsed("[\"t1_level\",[{\"t\":0,\"v\":10},{\"t\":4,\"v\":90}],\"PINGPONG\"]"), h);
        std::vector<float> lv;
        for (int b = 0; b < int(4 * SR / BLOCK); ++b) { rig.run(1); lv.push_back(rig.e().current()->song.tracks[0].level); } // 2 bars: 32 steps
        // at 120 bpm a step is 6000 samples: the motion goes 10 -> 90 over 4 steps, back over 4 ...
        auto at = [&](double step) { return lv[size_t(std::min(double(lv.size() - 1), step * 6000 / BLOCK))]; };
        std::printf("     motion PINGPONG 10..90 over 4 steps: %.0f %.0f %.0f %.0f %.0f\n", at(0.1), at(2), at(4), at(6), at(8));
        const bool moved = at(0.1) < 20 && std::fabs(at(2) - 50) < 8 && at(4) > 82 && std::fabs(at(6) - 50) < 8 && at(8) < 20;
        rig.studio.call("motionStop", parsed("[\"t1_level\"]"), h);
        rig.run(20);
        const float a0 = rig.e().current()->song.tracks[0].level;
        rig.run(100);
        check(moved && rig.e().current()->song.tracks[0].level == a0, "motion(param, points, PINGPONG) plays a gesture in musical time until motionStop");
        rig.studio.command({ Command::Stop });
        rig.run(2);
        const Json op = rig.studio.call("recordLane", parsed("[0,0,\"cutoff\",[10,20,30],\"ONCE\"]"), h);
        check(op["op"].str() == "splice" && op["path"].size() == 5 && op["items"][0]["vals"].size() == 16 && op["items"][0]["vals"][2].integer() == 30 &&
              op["items"][0]["play"].str() == "ONCE", "recordLane: an op (splice) adding the lane to the pattern, its values a step each");
    }

    // ---------------------------------------------------------------- chord sequences: beat by beat, spelled
    {
        const std::string pr = "[{\"id\":\"P\",\"name\":\"ANDALUSIAN\",\"chords\":[{\"deg\":\"i\",\"beats\":2},{\"deg\":\"VII\",\"beats\":2},{\"deg\":\"VI\",\"beats\":2},{\"deg\":\"V\",\"q\":\"7\",\"beats\":2}]}]";
        const Song s = songFromJson(parsed(song3(track(1, "[{\"name\":\"A\",\"len\":16}]"), "[{\"id\":\"A\",\"pats\":[0],\"prog\":\"P\"}]", "[{\"scene\":\"A\",\"bars\":2}]", pr)));
        const bool beats = chordAt(s, 0, 0).root == 0 && chordAt(s, 0, 1.5).root == 0 && chordAt(s, 0, 2).root == 10 && chordAt(s, 0, 5).root == 8 &&
                           chordAt(s, 0, 7).root == 7 && chordAt(s, 0, 7).n == 4 && chordAt(s, 0, 8).root == 0;
        check(beats, "the chord track at beat resolution, from the scene's sequence (looped)");
        // a FOLLOW line moves with the chords inside the bar
        const std::string pats = "[{\"name\":\"A\",\"len\":16,\"notes\":[{\"s\":0,\"n\":60},{\"s\":8,\"n\":60},{\"s\":12,\"n\":60}],\"mangles\":[{\"type\":\"FOLLOW\",\"p\":{\"how\":1}}]}]";
        int len = 0;
        const Json r = renderPattern(songFromJson(parsed(song3(track(1, pats), "[{\"id\":\"A\",\"pats\":[0],\"prog\":\"P\"}]", "[{\"scene\":\"A\",\"bars\":1}]", pr))), 0, 0, 1, -1, len);
        std::string f;
        for (const auto& n : r.items()) f += std::to_string(n["n"].integer()) + " ";
        std::printf("     FOLLOW (semitones) over i VII VI V7, a chord a half bar: %s\n", f.c_str());
        check(f == "60 58 58 ", "FOLLOW moves with the chord under each note, beat by beat (C, then Bb at beat 3)");
        // spelling with voice leading: Am -> F -> C -> G, close and smooth
        int prev[8], np = 0, out[8];
        int moved = 0;
        std::string sp;
        const char* chords[4] = { "{\"root\":\"A\",\"q\":\"MIN\"}", "{\"root\":\"F\",\"q\":\"MAJ\"}", "{\"root\":\"C\",\"q\":\"MAJ\"}", "{\"root\":\"G\",\"q\":\"MAJ\",\"inv\":1}" };
        for (const char* cj : chords) {
            Chord c;
            double b = 4;
            chordFromJson(parsed(cj), 0, "MAJOR", c, b);
            const int n = spellChord(c, prev, np, 48, out);
            for (int i = 1; i < n && np; ++i) { int best = 99; for (int k = 0; k < np; ++k) best = std::min(best, std::abs(out[i] - prev[k])); moved = std::max(moved, best); }
            for (int i = 0; i < n; ++i) sp += std::to_string(out[i]) + (i + 1 < n ? "," : " ");
            np = 0;
            for (int i = 1; i < n; ++i) prev[np++] = out[i];
        }
        std::printf("     Am F C G/B spelled: %s(largest upper-voice move %d)\n", sp.c_str(), moved);
        check(sp.rfind("57,60,64,69 ", 0) == 0 && moved <= 4 && sp.find("59,") != std::string::npos, "spellChord: the bass, close position, then each voice to its nearest");
    }

    std::printf("%s\n", failures ? "STELLATE 88 V3 TEST FAILED" : "STELLATE 88 V3 TEST PASSED");
    return failures ? 1 : 0;
}
