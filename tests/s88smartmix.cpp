// SMART MIX (src/stellate88/SmartMix.h): an estimate of every track from the song's model, each sound's notes measured
// alone (SmartMeter.h), never the song rendered; then the
// tracks against their roles and the master at -14 LUFS. Paul: "a one click smartmix function that evaluates the dynamic
// range of each track based on its notes and adjusts the mix accordingly" ... "It should never render!"
//   1. it is quick (the biggest demo song: its sounds measured the first time, under 1.5 s; again, under 50 ms) and
//      deterministic (twice, the same answer, byte for byte)
//   2. the estimate against the engine: each demo song's tracks (40 s of it rendered here, for the test only), their
//      loudness at the strip: the error reported, most within 2.5 LU; the masters within 2
//   3. SMART MIX's moves against the leveller's (build/s88level's rule: the anchor, the roles' places, the dead band) on
//      the engine's measured loudness over the same 40 s: most within 1.5 dB. (Not against levels.json: s88level hears a
//      song's first song.loop bars, a version-2 field: RIVER's 8, its intro; it never heard RIVER's singer or keys.)
//      Most: within 1.5 dB for 70% of the tracks, 2.5 for 80% (the estimate is within about 2 LU; the dead band's edge
//      turns some of that into a move or none)
//   4. idempotent: its ops applied, a second run moves nothing more than 0.2 dB
//   5. a track 20 dB too loud is brought back (the others 20 dB down: it ends within 2.5 dB of where the song had it)
//   6. its ops are what the screen applies: levels and the song's trim, in range
//   9. (s88smartmix outcome) its ops applied, the song rendered: each track where it said it would be
// (Undo: tests/ui applies the ops as one step and undoes them.)
#include "../src/stellate88/SmartMix.h"
#include "../src/stellate88/SmartMeter.h"
#include "../src/stellate88/Reverb.h"
#include "../src/stellate88/Studio.h"
#include "Loudness.h"
#include <chrono>
#include <cstdio>
#include <dirent.h>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

using namespace s88;

namespace {
int failures = 0;
void check(bool ok, const std::string& what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what.c_str()); if (!ok) ++failures; }
std::string readFile(const std::string& p) { std::ifstream f(p, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); }
constexpr double SR = 48000;
constexpr int BLOCK = 512;
const std::string UI = S88_UI_DIR;
std::string lib, wav, tj, tw;
std::unique_ptr<Studio> fresh() {
    auto st = std::make_unique<Studio>();
    st->loadLibrary(lib, reinterpret_cast<const uint8_t*>(wav.data()), wav.size());
    st->loadTables(tj, reinterpret_cast<const uint8_t*>(tw.data()), tw.size());
    st->prepare(SR, BLOCK);
    return st;
}
// the ops applied to a song's JSON (set only: what smartMix returns)
void apply(Json& doc, const Json& ops) {
    for (const auto& op : ops.items()) {
        const Json& path = op["path"];
        Json* at = &doc;
        for (size_t i = 0; i + 1 < path.size(); ++i) at = path[i].isString() ? at->find(path[i].str()) : &at->at(size_t(path[i].integer()));
        const Json& last = path[path.size() - 1];
        if (last.isString()) at->set(last.str(), op["value"]); else at->at(size_t(last.integer())) = op["value"];
    }
}
Json run(Studio& st, const Json& opts = Json::object()) { bool h = false; Json a = Json::array(); a.push(opts); return st.call("smartMix", a, h); }
double maxMove(const Json& r) {
    double m = 0;
    for (const auto& t : r["report"]["tracks"].items()) m = std::max(m, std::fabs(t["moved"].num(0)));
    return m;
}
// every track's loudness at its strip over the first secs of the song as set (one render: trackOuts)
std::vector<double> measureTracks(Studio& st, double secs) {
    Engine& e = st.engine();
    const int nt = int(st.song()["tracks"].size());
    std::vector<float> L(BLOCK), R(BLOCK);
    std::vector<std::vector<float>> to(32, std::vector<float>(BLOCK)), tl(static_cast<size_t>(nt)), tr(static_cast<size_t>(nt));
    float* outs[32];
    for (int k = 0; k < 32; ++k) outs[k] = to[size_t(k)].data();
    e.process(L.data(), R.data(), outs, BLOCK);
    st.setTransport(1, 0, 0, -1);
    st.command({ Command::Play });
    for (int b = 0; b < int(secs * SR / BLOCK); ++b) {
        e.process(L.data(), R.data(), outs, BLOCK);
        for (int t = 0; t < nt && t < 16; ++t) { tl[size_t(t)].insert(tl[size_t(t)].end(), to[size_t(2 * t)].begin(), to[size_t(2 * t)].end()); tr[size_t(t)].insert(tr[size_t(t)].end(), to[size_t(2 * t + 1)].begin(), to[size_t(2 * t + 1)].end()); }
    }
    std::vector<double> m(static_cast<size_t>(nt), -99);
    for (int t = 0; t < nt && t < 16; ++t) m[size_t(t)] = meas::loudness(tl[size_t(t)], tr[size_t(t)], SR).integrated;
    return m;
}
} // namespace

// s88smartmix: parts 1 to 8; s88smartmix outcome [song.json]: part 9 alone (ctest runs it beside the others)
int main(int argc, char** argv) {
    const std::string mode = argc > 1 ? argv[1] : "";
    lib = readFile(UI + "/samples.json"); wav = readFile(UI + "/samples.wav"); tj = readFile(UI + "/tables.json"); tw = readFile(UI + "/tables.wav");
    std::vector<std::string> files;
    DIR* dir = opendir((UI + "/songs").c_str());
    for (dirent* en; dir && (en = readdir(dir));) { std::string f = en->d_name; if (f.size() > 5 && f.substr(f.size() - 5) == ".json" && f != "index.json" && f != "init.json") files.push_back(f); }
    if (dir) closedir(dir);
    std::sort(files.begin(), files.end());
    bool ok = false;

    // ---- 9. the outcome (roadmap 7, the engine review's first finding): SMART MIX as the screen calls it (EQ and
    // inserts on), its ops applied, the first 60 s rendered: each track where SMART MIX said it would be
    if (mode == "outcome" || mode == "model") {
        const bool model = mode == "model";
        int n = 0, in15 = 0;
        double worst = 0;
        std::string worstName;
        for (const auto& f : files) {
            if (argc > 2 && f != argv[2]) continue;
            if (model && argc <= 2 && f.rfind("band-", 0) != 0) continue; // (the model alone: the band's songs, what BUILD makes)
            Json doc = Json::parse(readFile(UI + "/songs/" + f), &ok);
            auto st = fresh();
            st->setSong(doc);
            Json o60 = Json::object();
            o60.set("seconds", 60);
            if (model) o60.set("measure", 0); // (the model alone: as the screen asks, 2026-12-09)
            const Json r = run(*st, o60);
            Json after = st->song();
            apply(after, r["ops"]);
            auto st2 = fresh();
            st2->setSong(after);
            const std::vector<double> m = measureTracks(*st2, 60);
            std::vector<double> m0;
            if (std::getenv("S88_SMBEFORE")) { auto st0 = fresh(); st0->setSong(doc); m0 = measureTracks(*st0, 60); }
            std::printf("     %s\n", f.c_str());
            for (size_t t = 0; t < m.size(); ++t) {
                const Json& rt = r["report"]["tracks"][t];
                const std::string why = rt["why"].str("");
                if (m[t] < -60 || why == "silent" || why == "muted") continue;
                const double want = rt["loudnessAfter"].num(0), d = m[t] - want;
                ++n; in15 += std::fabs(d) <= 1.5;
                if (std::fabs(d) > worst) { worst = std::fabs(d); worstName = f + " " + rt["name"].str("?"); }
                std::printf("          %-14s said %6.1f, measured %6.1f (%+.1f); its target %6.1f, moved %+.1f%s\n", rt["name"].str("?").c_str(), want, m[t], d, rt["target"].num(0), rt["moved"].num(0), std::fabs(d) > 3 ? "  <<" : "");
                if (rt["excerpt"].isNumber()) std::printf("            its inserts heard in the excerpt: %+.1f against the model\n", rt["excerpt"].num());
                if (!m0.empty()) std::printf("            before its ops: measured %.1f, it estimated %.1f\n", m0[t], rt["loudness"].num(0));
                if (std::fabs(d) > 3) for (const auto& op : r["ops"].items()) // (what it did to that track, to see why)
                    if (op["path"][size_t(0)].str("") == "tracks" && op["path"][size_t(1)].integer() == long(t)) std::printf("            %s = %s (was %s)\n", op["path"][size_t(2)].str("?").c_str(), op["value"].dump().c_str(), doc["tracks"][t][op["path"][size_t(2)].str("?")].dump().c_str());
            }
        }
        std::printf("     %d tracks: %d within 1.5 LU of where SMART MIX said; the worst %.1f (%s)\n", n, in15, worst, worstName.c_str());
        // (2026-12-08, the excerpt for the inserts: 51 of 61, the worst 3.4, euclid's SHAKE, a drum track without one)
        // (2026-12-08, the meter: 50 of 61 within 1.5, the worst 3.5, AFROBEAT's GUITAR through a WAH whose level is still
        // reckoned, not measured; before it, the fitted trims: 49 of 61, the worst 6.6, FIFTY HERTZ's BASS)
        if (model) {
            // (2026-12-09, the model alone, as the screen asks since Paul preferred it: on the band's four songs 12 of 16
            // within 1.5 LU, 14 within 2; ACID HOUSE's SINGER 2.4 over, its COMPRESSOR reckoned harder than it is on that voice (the same
            // settings on CHANT BEAT's CANTOR: 0.3); the GRAND PIANO's chords 1.5 to 2 over and BOSSA's FLUTE 2.1 (the
            // model under on them). The WAH from the part's spectrum: AFROBEAT's GUITAR 3.1 to 0.6)
            check(n > 0 && in15 >= int(0.75 * n), "the model alone, its ops applied and rendered: " + std::to_string(in15) + " of " + std::to_string(n) + " of the band's tracks within 1.5 LU of where it said (75% at least)");
            check(worst <= 2.5, "none of the band's more than 2.5 LU from where the model said (the worst " + std::to_string(worst) + ", " + worstName + ")");
            std::printf("%s: %d failure(s)\n", failures ? "FAIL" : "ok", failures);
            return failures ? 1 : 0;
        }
        check(n > 0 && in15 >= int(0.8 * n), "SMART MIX's ops applied and rendered: " + std::to_string(in15) + " of " + std::to_string(n) + " tracks within 1.5 LU of where it said (80% at least)");
        check(worst <= 3.5, "none more than 3.5 LU from where SMART MIX said (the worst " + std::to_string(worst) + ", " + worstName + ")");
        std::printf("%s: %d failure(s)\n", failures ? "FAIL" : "ok", failures);
        return failures ? 1 : 0;
    }

    // ---- 1. quick and deterministic
    {
        std::string big;
        size_t most = 0;
        for (const auto& f : files) { const Json s = Json::parse(readFile(UI + "/songs/" + f), &ok); if (s["tracks"].size() > most) { most = s["tracks"].size(); big = f; } }
        auto st = fresh();
        st->setSong(readFile(UI + "/songs/" + big));
        // the first call measures the song's sounds (SmartMeter.h); a second, on the same sounds, only reckons
        auto t0 = std::chrono::steady_clock::now();
        const Json a = run(*st);
        const double first = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
        t0 = std::chrono::steady_clock::now();
        const Json b = run(*st);
        const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
        check(first < 1500, "SMART MIX on " + big + " (" + std::to_string(most) + " tracks), the first time, its sounds measured: " + std::to_string(first) + " ms (under 1500)");
        check(ms < 50, "and again, nothing to measure: " + std::to_string(ms) + " ms (under 50)");
        check(a.dump() == b.dump(), "deterministic: twice, the same answer");
        check(a["ops"].isArray() && a["report"]["tracks"].size() == most, "it answers {ops, report} with a track each");
    }

    // ---- 2. the estimate against the engine (40 s of each song)
    {
        int n = 0, in2 = 0, in25 = 0, agree = 0, agree25 = 0, agreeN = 0, levelled = 0, levelledOk = 0, levelledAll = 0;
        double worst = 0, sq = 0, worstM = 0, worstLevelled = 0;
        std::string worstName, worstLevelledName;
        // the demo songs
        std::vector<std::pair<std::string, Json>> cases;
        for (const auto& f : files) cases.push_back({ f, Json::parse(readFile(UI + "/songs/" + f), &ok) });
        for (const auto& [f, docIn] : cases) {
            auto st = fresh();
            st->setSong(docIn);
            Song song = songFromJson(st->song());
            resolveSamples(song, st->bank());
            double len = 0;
            for (const Section& x : song.sections) len += double(std::max(1, x.bars)) * std::max(1, x.repeat) * 4 * 60 / song.bpm;
            const double secs = std::min(40.0, len > 0 ? len : 40.0);
            // (as the screen's SMART MIX hears it: each sound's notes measured, SmartMeter.h)
            smart::Meter meter(st->bank());
            meter.bind(st->song());
            smart::useMeter(&meter);
            const smart::SongEst est = smart::estimate(song, st->bank(), smart::fitted(), secs);
            smart::useMeter(nullptr);
            Engine& e = st->engine();
            const int nt = song.nTracks;
            std::vector<float> L(BLOCK), R(BLOCK), ml, mr;
            std::vector<std::vector<float>> to(32, std::vector<float>(BLOCK)), tl(static_cast<size_t>(nt)), tr(static_cast<size_t>(nt));
            float* outs[32];
            for (int k = 0; k < 32; ++k) outs[k] = to[size_t(k)].data();
            e.process(L.data(), R.data(), outs, BLOCK);
            st->setTransport(1, 0, 0, -1);
            st->command({ Command::Play });
            for (int b = 0; b < int(secs * SR / BLOCK); ++b) {
                e.process(L.data(), R.data(), outs, BLOCK);
                ml.insert(ml.end(), L.begin(), L.end()); mr.insert(mr.end(), R.begin(), R.end());
                for (int t = 0; t < nt; ++t) { tl[size_t(t)].insert(tl[size_t(t)].end(), to[size_t(2 * t)].begin(), to[size_t(2 * t)].end()); tr[size_t(t)].insert(tr[size_t(t)].end(), to[size_t(2 * t + 1)].begin(), to[size_t(2 * t + 1)].end()); }
            }
            const double master = meas::loudness(ml, mr, SR).integrated;
            {
                // the leveller's rule on the measured loudness, against SMART MIX's on its estimate (both over these 40 s)
                std::vector<double> meas(static_cast<size_t>(nt));
                for (int t = 0; t < nt; ++t) meas[size_t(t)] = meas::loudness(tl[size_t(t)], tr[size_t(t)], SR).integrated;
                auto off = [](int role) { return role >= 0 && role < ROLE_COUNT ? ROLE_TARGET_DB[role] : -7.0; }; // (Mix.h)
                std::vector<double> anchors;
                for (int t = 0; t < nt; ++t) if (meas[size_t(t)] > -60) anchors.push_back(meas[size_t(t)] - off(est.tracks[size_t(t)].role));
                std::sort(anchors.begin(), anchors.end());
                const double A = anchors.empty() ? 0 : anchors[anchors.size() / 2];
                Json o = Json::object();
                o.set("seconds", secs);
                o.set("headroom", 100); // (the leveller has no headroom rule)
                o.set("eq", 0); o.set("inserts", 0); // (the levels alone, as the leveller's: SMART MIX's EQ and inserts are s88smarteq's)
                Json args = Json::array(); args.push(o);
                bool h = false;
                const Json r = st->call("smartMix", args, h);
                for (int t = 0; t < nt; ++t) {
                    if (meas[size_t(t)] < -60 || !est.tracks[size_t(t)].sounds) continue;
                    const double d = meas[size_t(t)] - (A + off(est.tracks[size_t(t)].role));
                    const double mv = std::fabs(d) > 1.5 ? -(d - (d > 0 ? 1.0 : -1.0)) : 0.0;
                    const double sm = r["report"]["tracks"][size_t(t)]["moved"].num(0);
                    ++agreeN; agree += std::fabs(sm - mv) <= 1.5; agree25 += std::fabs(sm - mv) <= 2.5;
                }
                // the song levelled by the leveller's rule on what was measured (each track to its role's place; one the
                // fader cannot lift brings the others down), then SMART MIX on it: it should hardly move a fader
                // (the screen's RIVER: SMART MIX moved LEAD 70 > 12 and SINGER 100 > 14; s88level had heard its intro)
                Json lv = st->song();
                double shortfall = 0;
                for (int t = 0; t < nt; ++t) {
                    if (meas[size_t(t)] < -60) continue;
                    const double up = (A + off(est.tracks[size_t(t)].role)) - meas[size_t(t)], room = 20 * std::log10(100 / std::max(1.0, double(song.tracks[size_t(t)].level)));
                    shortfall = std::max(shortfall, up - room);
                }
                for (int t = 0; t < nt; ++t) {
                    if (meas[size_t(t)] < -60 || !est.tracks[size_t(t)].sounds) continue;
                    const double d = meas[size_t(t)] - (A - std::max(0.0, shortfall) + off(est.tracks[size_t(t)].role));
                    lv.find("tracks")->at(size_t(t)).set("level", std::clamp(double(song.tracks[size_t(t)].level) * std::pow(10.0, -d / 20), 0.0, 100.0));
                }
                auto s2 = fresh();
                s2->setSong(lv);
                const Json r2 = run(*s2, o);
                double mv = 0;
                std::string who;
                for (const auto& t : r2["report"]["tracks"].items()) if (std::fabs(t["moved"].num(0)) > mv) { mv = std::fabs(t["moved"].num(0)); who = t["name"].str(""); }
                ++levelled; levelledOk += mv <= 2.0; levelledAll += mv <= 3.5; // (3.5: euclid's sampled LOG DRUM, 3.5 LU under the engine in the model: 17.2)
                if (mv > worstLevelled) { worstLevelled = mv; worstLevelledName = f + " " + who; }
                std::printf("     %-22s levelled by the leveller's rule: SMART MIX's largest move %.1f dB (%s)\n", f.c_str(), mv, who.c_str());
            }
            worstM = std::max(worstM, std::fabs(est.masterDb - master));
            std::printf("     %-22s master: measured %6.1f, estimated %6.1f (%+.1f)\n", f.c_str(), master, est.masterDb, est.masterDb - master);
            for (int t = 0; t < nt; ++t) {
                const double m = meas::loudness(tl[size_t(t)], tr[size_t(t)], SR).integrated;
                if (m < -60 || !est.tracks[size_t(t)].sounds) continue;
                const double d = est.tracks[size_t(t)].activeDb - m;
                ++n; in2 += std::fabs(d) <= 2; in25 += std::fabs(d) <= 2.5; sq += d * d;
                if (std::fabs(d) > worst) { worst = std::fabs(d); worstName = f + " " + song.tracks[size_t(t)].name; }
                std::printf("          %-14s %-6s measured %6.1f, estimated %6.1f (%+.1f)\n", song.tracks[size_t(t)].name.c_str(), ROLE_NAMES[est.tracks[size_t(t)].role], m, est.tracks[size_t(t)].activeDb, d);
            }
        }
        std::printf("     the tracks: %d; %.2f LU rms; %d within 2 LU, %d within 2.5; the worst %.1f (%s)\n", n, std::sqrt(sq / std::max(1, n)), in2, in25, worst, worstName.c_str());
        check(n > 50 && in2 >= int(0.85 * n), "the tracks' loudness estimated: " + std::to_string(in2) + " of " + std::to_string(n) + " within 2 LU of the engine's (85% at least; the corpus, build/s88smartcal: 93%)");
        // (the worst: euclid's LOG DRUM, a sampled log drum the model has 3.5 LU under the engine there)
        check(levelledAll == levelled && levelledOk >= int(0.9 * levelled), "a song levelled by the leveller's rule: SMART MIX moves no fader more than 2 dB in " + std::to_string(levelledOk) + " of " + std::to_string(levelled) + " (90% at least), none more than 3.5 (the worst " + std::to_string(worstLevelled) + " dB, " + worstLevelledName + ")");
        check(worstM <= 2.5, "the masters' loudness estimated within 2.5 LU (the worst " + std::to_string(worstM) + "; a chant's section: the master's glue, tape and echo on a lone voice)");
        check(agree >= int(0.7 * agreeN) && agree25 >= int(0.8 * agreeN), "SMART MIX's moves against the leveller's rule on the measured loudness: " + std::to_string(agree) + " of " + std::to_string(agreeN) + " within 1.5 dB (70% at least), " + std::to_string(agree25) + " within 2.5 (80%)");
    }

    // ---- 3-6. on the demo songs; idempotent; a track 20 dB too loud
    {
        int n = 0, small = 0;
        double worstTrim = 0;
        for (const auto& f : files) {
            auto st = fresh();
            Json doc = Json::parse(readFile(UI + "/songs/" + f), &ok);
            st->setSong(doc);
            Json o60 = Json::object();
            o60.set("seconds", 60); // as s88level hears a song: its first minute
            const Json r = run(*st, o60);
            if (const char* d = std::getenv("S88_SMDUMP")) if (f == d) std::printf("%s\n", r["report"].dump().c_str());
            for (const auto& t : r["report"]["tracks"].items()) { if (t["why"].str("") == "silent" || t["why"].str("") == "muted") continue; ++n; small += std::fabs(t["moved"].num(0)) < 1.5; }
            worstTrim = std::max(worstTrim, std::fabs(r["report"]["master"]["gainAfter"].num(0) - r["report"]["master"]["gainBefore"].num(0)));
            std::printf("     %-22s moves:", f.c_str());
            for (const auto& t : r["report"]["tracks"].items()) std::printf(" %s %+.1f", t["name"].str("?").c_str(), t["moved"].num(0));
            std::printf("; trim %+.1f -> %+.1f (the master estimated %.1f at it, %.1f after; peaks %.1f; %s)\n", r["report"]["master"]["gainBefore"].num(0), r["report"]["master"]["gainAfter"].num(0),
                        r["report"]["master"]["before"].num(0), r["report"]["master"]["after"].num(0), r["report"]["master"]["peak"].num(0), r["report"]["master"]["limited"].num(0) != 0 ? "limited" : "not limited");
            // idempotent
            Json after = st->song();
            apply(after, r["ops"]);
            for (const auto& op : r["ops"].items()) {
                const Json& v = op["value"];
                if (op["path"][size_t(0)].str("") != "tracks") continue;
                const std::string what = op["path"][size_t(2)].str("");
                if (what == "level") check(v.isNumber() && v.num() >= 0 && v.num() <= 200, f + ": a level in range");
                else if (what == "eq") { bool in = v.isObject(); for (const auto& kv : v.members()) in &= kv.second.isNumber() && kv.second.num() >= 0 && kv.second.num() <= 127; check(in, f + ": an EQ in range"); }
                else if (what == "inserts") { bool in = v.isArray() && v.size() <= 3; for (const auto& x : v.items()) for (const auto& p : x["p"].items()) in &= p.num(-1) >= 0 && p.num(-1) <= 100; check(in, f + ": inserts in range"); }
                else if (what == "patterns" && v.isArray()) { // a track with LEVEL lanes: its lane's values, scaled (0..127; -1 holds the last)
                    bool in = v.size() > 0;
                    for (const auto& x : v.items()) in = in && x.isNumber() && x.num() >= -1 && x.num() <= 127;
                    check(in, f + ": a LEVEL lane's values in range");
                } else check(what == "patterns", f + ": an op SMART MIX may make (" + what + ")");
            }
            auto st2 = fresh();
            st2->setSong(after);
            const Json r2 = run(*st2, o60);
            const double trim2 = std::fabs(r2["report"]["master"]["gainAfter"].num(0) - r2["report"]["master"]["gainBefore"].num(0));
            check(maxMove(r2) < 0.2 && trim2 < 0.2, f + ": a second run moves nothing (" + std::to_string(maxMove(r2)) + " dB, the trim " + std::to_string(trim2) + ")");
        }
        std::printf("     on the demo songs (their whole length): %d of %d tracks moved less than 1.5 dB; the trims at most %.1f dB\n", small, n, worstTrim);
        // a track 20 dB too loud: choir.json's soprano with everything else 20 dB down
        Json doc = Json::parse(readFile(UI + "/songs/choir.json"), &ok);
        auto st = fresh();
        st->setSong(doc);
        const Json base = run(*st);
        Json loud = doc;
        for (size_t t = 1; t < loud["tracks"].size(); ++t) loud.find("tracks")->at(t).set("level", Json(doc["tracks"][t]["level"].num(80) / 10));
        auto st3 = fresh();
        st3->setSong(loud);
        const Json r = run(*st3);
        Json fixed = loud;
        apply(fixed, r["ops"]);
        // the soprano against the alto, before and after (dB), against the song's own balance
        auto rel = [](const Json& d) { return 20 * std::log10(d["tracks"][size_t(0)]["level"].num(1) / std::max(0.01, d["tracks"][size_t(1)]["level"].num(1))); };
        Json want = doc;
        apply(want, base["ops"]);
        const double err = rel(fixed) - rel(want);
        check(std::fabs(err) <= 2.5, "a track 20 dB too loud brought back: within " + std::to_string(err) + " dB of the song's balance (2.5)");
    }
    // ---- 7. a genre's profile: band-jazz with the drums 6 dB up (post-rock's huge drums) and the space at -10 dB
    {
        auto st = fresh();
        st->setSong(readFile(UI + "/songs/band-jazz.json"));
        const Json plain = run(*st);
        Json o = Json::object(), prof = Json::object(), rt = Json::object();
        rt.set("DRUMS", 0); rt.set("BASS", -2); rt.set("KEYS", -4.5); rt.set("LEAD", -2.5);
        prof.set("roleTargets", rt); prof.set("drums", 6); prof.set("space", -10);
        o.set("profile", prof);
        const Json r = run(*st, o);
        auto rel = [](const Json& x) { const auto& t = x["report"]["tracks"]; return t[size_t(0)]["loudnessAfter"].num(0) - t[size_t(3)]["loudnessAfter"].num(0); };
        const double d = rel(r) - rel(plain);
        if (std::getenv("S88_SMDUMP")) std::printf("%s\n%s\n", plain["report"].dump().c_str(), r["report"].dump().c_str());
        check(d > 2.5 && d < 8, "a profile's drums +6: the drums against the sax come up " + std::to_string(d) + " dB (the dead band takes up to 1.5 of it either side)");
        check(r["report"]["space"].isObject(), "a profile's space is reported (" + r["report"]["space"].dump() + ")");
        Json after = st->song();
        apply(after, r["ops"]);
        auto st2 = fresh();
        st2->setSong(after);
        const Json r2 = run(*st2, o);
        check(maxMove(r2) < 0.2 && r2["ops"].size() <= 1, "with a profile, a second run moves nothing (" + r2["ops"].dump() + ")");
    }
    // ---- 8. the band's findings: (1) drums wanting more with their fader at 100: the others come down and the trim up;
    // (2) a song 6 dB too quiet (its trim at 0, as BUILD left post-rock and ambient: about -20 LUFS) comes to -14; and the
    // band's own profile shape (roleDb offsets, lower case) and a song given in opts.song
    {
        Json doc = Json::parse(readFile(UI + "/songs/band-jazz.json"), &ok);
        doc.find("tracks")->at(0).set("level", Json(100));
        Json m = doc["mix"].isObject() ? doc["mix"] : Json::object();
        m.set("gain", Json(-6));
        doc.set("mix", m);
        auto st = fresh();
        st->setSong(readFile(UI + "/songs/river.json")); // (another song playing: opts.song is the one worked on)
        Json o = Json::object(), prof = Json::object(), rdb = Json::object();
        rdb.set("drums", 6); rdb.set("bass", 1);
        prof.set("roleDb", rdb);
        o.set("profile", prof);
        o.set("song", doc.dump());
        const Json r = run(*st, o);
        const Json& t0 = r["report"]["tracks"][size_t(0)];
        bool over = false;
        for (const auto& op : r["ops"].items()) if (op["path"][size_t(0)].str("") == "tracks" && op["value"].num(0) > 100) over = true;
        check(r["report"]["tracks"].size() == doc["tracks"].size(), "opts.song: the report is that song's (" + std::to_string(r["report"]["tracks"].size()) + " tracks)");
        check(!over && t0["levelAfter"].num(0) <= 100, "drums wanting more at a fader of 100: no fader past 100");
        double others = 0; int n = 0;
        for (size_t t = 1; t < r["report"]["tracks"].size(); ++t) { others += r["report"]["tracks"][t]["moved"].num(0); ++n; }
        check(n > 0 && others / n < -2, "the others come down instead (" + std::to_string(others / std::max(1, n)) + " dB on average)");
        check(r["report"]["master"]["after"].num(0) > -15 && r["report"]["master"]["gainAfter"].num(0) > r["report"]["master"]["gainBefore"].num(0) + 3,
              "a song 6 dB too quiet with its trim at 0: the trim comes up (" + std::to_string(r["report"]["master"]["gainBefore"].num(0)) + " -> " + std::to_string(r["report"]["master"]["gainAfter"].num(0)) + ", the master " + std::to_string(r["report"]["master"]["after"].num(0)) + " LUFS)");
    }
    // ---- 8. the DSP-88's chain and its new inserts, reckoned (17.4): band-jazz's tracks, one thing changed at a time
    {
        const Json doc = Json::parse(readFile(UI + "/songs/band-jazz.json"), &ok);
        auto est = [&](const Json& d) { auto st = fresh(); st->setSong(d); Song sg = songFromJson(st->song()); resolveTables(sg, st->bank().tables.get()); resolveSamples(sg, st->bank()); return std::make_pair(sg, smart::estimate(sg, st->bank(), smart::fitted(), 30)); };
        auto set = [](Json& d, size_t t, const char* k, Json v) { d.find("tracks")->at(t).set(k, std::move(v)); };
        const auto base = est(doc);
        size_t lead = 0;
        for (size_t t = 0; t < doc["tracks"].size(); ++t) if (base.second.tracks[t].role == ROLE_LEAD || base.second.tracks[t].role == ROLE_VOICE) lead = t;
        // an echo's feedback: 1/(1 - fb^2) of what goes in comes out; what it feeds the reverb is the reverb's ("space"),
        // its own repeats are not
        {
            Song sg = base.first;
            sg.fx[0].type = FX_ECHO; sg.fx[0].p[1] = 60; sg.fx[0].feed = 50; sg.fx[1].type = FX_HALL; sg.fx[1].p[0] = 60; sg.fx[2].type = FX_OFF;
            sg.fxOrder[0] = 0; sg.fxOrder[1] = 1; sg.fxOrder[2] = 2;
            const float sends[3] = { 100, 0, 0 };
            double out[numFx];
            smart::chainOut(sg, sends, out);
            const double fb = 0.6 * 0.85, want = 1 / (1 - fb * fb);
            check(std::fabs(out[0] - want) < 1e-9, "an ECHO at FEEDBACK 60: its output " + std::to_string(out[0]) + " of what goes in (1/(1-fb^2) = " + std::to_string(want) + ")");
            check(std::fabs(out[1] - want * 0.25 * std::pow(10.0, smart::reverbEnergyDb(sg.fx[1]) / 10)) < 1e-9, "its FEED 50 into the HALL after it: a quarter of its output, through the hall's energy");
            check(smart::chainReturnPower(sg, sends, true) > 0 && smart::chainReturnPower(sg, sends, true) < smart::chainReturnPower(sg, sends, false), "space: what the echo feeds the reverb counts, its own repeats do not");
            sg.fx[2].type = FX_ENSEMBLE; sg.fx[2].ret = 100; sg.machine.dsp = DSP_REV_C;
            const double c = smart::slotGainDb(sg, 2); sg.machine.dsp = DSP_REV_B;
            check(std::fabs(c + 0.8) < 1e-9 && smart::slotGainDb(sg, 2) == 0, "rev C's ENSEMBLE: -0.8 dB against rev B's");
        }
        // a reverb's energy from its program (docs/ENGINE-REVIEW.md change 6): a HALL's, through the Reverb itself, within
        // 0.5 dB of SMART MIX's at SIZE 20/50/80 and DAMPING 0/50/100 (the table it replaced knew DAMPING 50 alone); a dark
        // hall has less than a bright one; a second call renders nothing and answers the same
        {
            Reverb rv;
            rv.prepare(48000);
            const int B = 512;
            std::vector<float> iL(B, 0.f), iR(B, 0.f), oL(B), oR(B);
            double worstD = 0;
            for (float size : { 20.f, 50.f, 80.f }) for (float damp : { 0.f, 50.f, 100.f }) {
                FxSlot x; x.type = FX_HALL; x.p[0] = size; x.p[1] = 20; x.p[2] = damp; x.p[3] = 80;
                const float q[4] = { x.p[0] / 100, x.p[1] / 100, x.p[2] / 100, x.p[3] / 100 };
                rv.set(FX_HALL, q);
                rv.reset();
                double e = 0;
                for (int b = 0; b < int(12 * 48000 / B); ++b) {
                    iL[0] = iR[0] = b == 0 ? 1.f : 0.f;
                    rv.process(iL.data(), iR.data(), oL.data(), oR.data(), B);
                    for (int i = 0; i < B; ++i) e += 0.5 * (double(oL[size_t(i)]) * oL[size_t(i)] + double(oR[size_t(i)]) * oR[size_t(i)]);
                }
                worstD = std::max(worstD, std::fabs(smart::reverbEnergyDb(x) - smart::REVERB_ESTIMATE_DB - 10 * std::log10(e)));
            }
            check(worstD < 0.5, "a HALL's energy, SMART MIX's against the Reverb's own, at SIZE 20/50/80 and DAMPING 0/50/100: within " + std::to_string(worstD) + " dB (0.5)");
            FxSlot dark, bright; dark.type = bright.type = FX_HALL; dark.p[0] = bright.p[0] = 60; dark.p[2] = 100; bright.p[2] = 0;
            check(smart::reverbEnergyDb(dark) < smart::reverbEnergyDb(bright) - 0.5, "a dark HALL's energy under a bright one's: " + std::to_string(smart::reverbEnergyDb(dark)) + " against " + std::to_string(smart::reverbEnergyDb(bright)) + " dB");
            const auto t0 = std::chrono::steady_clock::now();
            const double again = smart::reverbEnergyDb(dark);
            const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
            check(again == smart::reverbEnergyDb(dark) && ms < 1, "a reverb's energy asked again: remembered (" + std::to_string(ms) + " ms)");
        }
        // WIDTH: a mono part (a lone carrier, no unison, in the middle) is as loud at any width; a spread one is louder wide
        {
            size_t wide = 0; // (the part with the most side: a kit's pans, a unison's spread)
            for (size_t t = 0; t < doc["tracks"].size(); ++t) if (smart::sideShare(base.first.tracks[t]) > smart::sideShare(base.first.tracks[wide])) wide = t;
            Json d = doc;
            set(d, wide, "width", 200);
            const auto w = est(d);
            const double sd = smart::sideShare(base.first.tracks[wide]);
            const double moved = w.second.tracks[wide].activeDb - base.second.tracks[wide].activeDb, want = 10 * std::log10((1 - sd) + sd * 4);
            check(sd > 0 && std::fabs(moved - want) < 0.05, "WIDTH 200 on " + base.first.tracks[wide].name + " (its side " + std::to_string(sd) + "): +" + std::to_string(moved) + " dB, the side's power four times, the mono sum the same");
            Song mono = base.first; Track& mt = mono.tracks[lead]; mt.patch.width = 0; for (Op& o : mt.patch.ops) { o.unison = 1; o.pan = 0; } mt.nInserts = 0;
            check(smart::sideShare(mt) == 0, "a mono part has no side: WIDTH never changes it");
        }
        // DOUBLER on a mono part: its fitted gain at MIX 100 (about 1.9 dB); FUZZ: its output LEVEL's, whatever goes in
        {
            Json d = doc, ins = Json::array(), x = Json::object();
            x.set("type", "DOUBLER"); x.set("p", Json::parse("[40,30,0,60]", &ok)); x.set("steps", 65535); x.set("mix", 100); x.set("on", 1); x.set("mode", 0);
            ins.push(x); set(d, lead, "inserts", ins);
            const double up = est(d).second.tracks[lead].activeDb - base.second.tracks[lead].activeDb;
            check(std::fabs(up - smart::fitted().doublerDb) < 0.05 && up > 1 && up < 3, "a DOUBLER at MIX 100 (no spread): +" + std::to_string(up) + " dB");
            Json f1 = doc, f2 = doc, fz = Json::object(), i1 = Json::array();
            fz.set("type", "FUZZ"); fz.set("p", Json::parse("[70,50,40,60]", &ok)); fz.set("steps", 65535); fz.set("mix", 100); fz.set("on", 1); fz.set("mode", 0);
            i1.push(fz); set(f1, lead, "inserts", i1); set(f2, lead, "inserts", i1);
            Json* P = f2.find("tracks")->at(lead).find("patch");
            if (P) P->set("level", P->find("level") ? (*P)["level"].num(90) / 4 : 22);
            const double a = est(f1).second.tracks[lead].activeDb, b = est(f2).second.tracks[lead].activeDb;
            check(std::fabs(a - b) < 1, "a FUZZ: the same out with its input 12 dB quieter (" + std::to_string(a) + ", " + std::to_string(b) + " LUFS): LEVEL sets it");
        }
    }
    std::printf("%s: %d failure(s)\n", failures ? "FAIL" : "ok", failures);
    return failures ? 1 : 0;
}
