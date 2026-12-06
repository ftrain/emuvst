// SMART MIX's constants, fitted against the engine (a tool: it renders; SMART MIX itself never does). SmartMix.h.
//   build/s88smartfit [ui] [--write]
// 1. the patches: every factory patch and every kit pad at its reference (a held C3 at velocity 100, the loudest 400 ms,
//    as tools/level_presets.cpp measures it), against smart::patchLoudness: the operator kinds, waves, drum models and
//    the filter's slopes fitted (coordinate descent on the squared error), the error reported
// 2. the songs: every demo song played through (its sections in order), each track's integrated loudness at its strip's
//    output and the master's, against smart::estimate: the tracks' offsets, the sends' returns, the master's, and the
//    crests (against the bus's measured peaks) fitted; the error per track reported
// --write puts them into src/stellate88/SmartMixFit.h.
#include "../src/stellate88/SmartMix.h"
#include "../src/stellate88/Studio.h"
#include "../tests/Loudness.h"
#include <chrono>
#include <cstdio>
#include <cstring>
#include <dirent.h>
#include <fstream>
#include <functional>
#include <iomanip>
#include <map>
#include <sstream>
#include <string>
#include <vector>

using namespace s88;

namespace {
constexpr double SR = 48000;
constexpr int BLOCK = 512;
std::string readFile(const std::string& p) { std::ifstream f(p, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); }
std::string lib, wav, tj, tw;
std::unique_ptr<Studio> fresh() {
    auto st = std::make_unique<Studio>();
    st->loadLibrary(lib, reinterpret_cast<const uint8_t*>(wav.data()), wav.size());
    st->loadTables(tj, reinterpret_cast<const uint8_t*>(tw.data()), tw.size());
    st->prepare(SR, BLOCK);
    return st;
}
const char* MIX_OFF = "{\"arbiter\":0,\"glue\":0,\"tape\":0,\"limiter\":0,\"monoBass\":0,\"comp\":1}";
// one patch (or a kit) on a track: the song, as JSON
Json patchSong(const Json& item, bool kit) {
    bool ok = false;
    Json song = Json::parse("{\"v\":2,\"name\":\"L\",\"bpm\":120,\"tracks\":[{\"name\":\"T\",\"level\":100}],\"master\":76.923077}", &ok);
    song.set("mix", Json::parse(MIX_OFF, &ok));
    Json& tr = song.find("tracks")->at(0);
    if (kit) { tr.set("mode", Json(3)); tr.set("kit", item["kit"]); }
    else { tr.set("mode", Json(0)); tr.set("patch", item["patch"]); }
    return song;
}
double measure(const Json& song, int note, double hold, double secs) {
    auto st = fresh();
    st->setSong(song);
    Engine& e = st->engine();
    std::vector<float> L(BLOCK), R(BLOCK), ml, mr;
    e.process(L.data(), R.data(), nullptr, BLOCK);
    e.noteOn(0, note, 100);
    for (int b = 0; b < int(secs * SR / BLOCK); ++b) {
        if (b == int(hold * SR / BLOCK)) e.noteOff(0, note);
        e.process(L.data(), R.data(), nullptr, BLOCK);
        ml.insert(ml.end(), L.begin(), L.end()); mr.insert(mr.end(), R.begin(), R.end());
    }
    return meas::loudness(ml, mr, SR).momentaryMax;
}
struct PatchCase { std::string name; Patch patch; int note; double measured; };
struct TrackCase { std::string song, track; int t; double measured; };
struct SongCase { std::string name; Song song; double master, peak99; std::vector<double> tracks; double window = 0; };
} // namespace

int main(int argc, char** argv) {
    std::string ui = "ui";
    bool write = false;
    for (int i = 1; i < argc; ++i) { if (std::strcmp(argv[i], "--write") == 0) write = true; else ui = argv[i]; }
    // S88_FITCACHE=file: the measurements kept between runs (the renders take minutes; the fit, seconds)
    std::map<std::string, double> cache;
    const char* cacheFile = std::getenv("S88_FITCACHE");
    if (cacheFile) { std::ifstream f(cacheFile); std::string k; double v; while (f >> std::quoted(k) >> v) cache[k] = v; }
    auto cached = [&](const std::string& k, const std::function<double()>& f) { auto it = cache.find(k); if (it != cache.end()) return it->second; const double v = f(); cache[k] = v; return v; };
    lib = readFile(ui + "/samples.json"); wav = readFile(ui + "/samples.wav"); tj = readFile(ui + "/tables.json"); tw = readFile(ui + "/tables.wav");
    auto bankStudio = fresh();
    const Bank& bank = bankStudio->bank();
    bool ok = false;
    // ---------------------------------------------------------------- 1. patches and pads
    std::vector<PatchCase> pc;
    {
        const Json patches = Json::parse(readFile(ui + "/presets/patches.json"), &ok);
        for (const auto& item : patches.items()) {
            const Json song = patchSong(item, false);
            bankStudio->setSong(song); // (resolves the samples against the bank)
            Song parsed = songFromJson(bankStudio->song());
            resolveSamples(parsed, bank);
            pc.push_back({ item["name"].str("?"), parsed.tracks[0].patch, 48, cached("P " + item["name"].str("?"), [&] { return measure(song, 48, 1.2, 1.6); }) });
        }
        const Json kits = Json::parse(readFile(ui + "/presets/kits.json"), &ok);
        for (const auto& item : kits.items()) {
            const Json song = patchSong(item, true);
            bankStudio->setSong(song);
            Song parsed = songFromJson(bankStudio->song());
            resolveSamples(parsed, bank);
            for (int p = 0; p < 8; ++p) pc.push_back({ item["name"].str("?") + " pad " + std::to_string(p + 1), parsed.tracks[0].kit[size_t(p)], 36 + p, cached("K " + item["name"].str("?") + " " + std::to_string(p), [&] { return measure(song, 36 + p, 0.4, 0.6); }) });
        }
    }
    for (auto& x : pc) if (x.name.find(" pad ") != std::string::npos) x.note = x.patch.note; // the pad's own note (patchLoudness)
    smart::Calib c = smart::fitted();
    if (const char* probe = std::getenv("S88_PROBE")) { // file:track: its patch across the keyboard, estimated and measured
        const std::string pr = probe, f = pr.substr(0, pr.find(':'));
        const int t = std::atoi(pr.substr(pr.find(':') + 1).c_str());
        Json doc = Json::parse(readFile(ui + "/songs/" + f), &ok);
        Json one = Json::parse("{\"v\":2,\"name\":\"L\",\"bpm\":120,\"tracks\":[{\"name\":\"T\",\"level\":100}],\"master\":76.923077}", &ok);
        one.set("mix", Json::parse(MIX_OFF, &ok));
        one.find("tracks")->at(0).set("mode", Json(0));
        one.find("tracks")->at(0).set("patch", doc["tracks"][size_t(t)]["patch"]);
        bankStudio->setSong(one);
        Song parsed = songFromJson(bankStudio->song());
        resolveSamples(parsed, bank);
        std::printf("%s track %d (%s):\n", f.c_str(), t, parsed.tracks[0].patch.name.c_str());
        for (int n = 24; n <= 72; n += 6) std::printf("   note %d: estimated %6.1f measured %6.1f\n", n, smart::patchLoudness(parsed.tracks[0].patch, bank, n, c), measure(one, n, 1.2, 1.6));
        auto st = fresh();
        st->setSong(readFile(ui + "/songs/" + f));
        Song song = songFromJson(st->song());
        resolveSamples(song, bank);
        const smart::SongEst e = smart::estimate(song, bank, c);
        const auto& te = e.tracks[size_t(t)];
        std::printf("   the track: active %.1f, mean %.1f, activity %.2f, dr %.1f, velocities %.0f..%.0f, level %.0f, mode %d\n", te.activeDb, te.meanDb, te.activity, te.drDb, te.velLo, te.velHi, double(song.tracks[size_t(t)].level), song.tracks[size_t(t)].mode);
        for (size_t b = 0; b < std::min<size_t>(64, te.bins.size()); ++b) std::printf("%s%.0f", b % 16 ? " " : "\n   ", 10 * std::log10(te.bins[b] + 1e-12));
        std::printf("\n");
        return 0;
    }
    auto patchErr = [&](const smart::Calib& k, double* worst = nullptr, int* within2 = nullptr) {
        double e = 0; int n = 0, w2 = 0; double wo = 0;
        for (const auto& x : pc) {
            if (x.measured < -60) continue;
            const double d = smart::patchLoudness(x.patch, bank, x.note, k) - x.measured;
            e += d * d; ++n; wo = std::max(wo, std::fabs(d)); w2 += std::fabs(d) <= 2;
        }
        if (worst) *worst = wo;
        if (within2) *within2 = w2;
        return std::sqrt(e / std::max(1, n));
    };
    // the parameters the patches fit: pointers into a Calib
    auto params = [](smart::Calib& k) {
        std::vector<float*> v;
        for (float& x : k.osc) v.push_back(&x);
        v.push_back(&k.fm); v.push_back(&k.fmBright); v.push_back(&k.table); v.push_back(&k.pd); v.push_back(&k.pluck); v.push_back(&k.voice); v.push_back(&k.sample);
        for (float& x : k.drum) v.push_back(&x);
        v.push_back(&k.drumDecay);
        return v;
    };
    auto descend = [](smart::Calib& k, const std::vector<float*>& ps, const std::function<double(const smart::Calib&)>& err, int rounds) {
        double best = err(k);
        for (float step : { 4.f, 2.f, 1.f, 0.5f, 0.25f, 0.1f })
            for (int r = 0; r < rounds; ++r) {
                bool moved = false;
                for (float* p : ps) for (float d : { step, -step }) { const float o = *p; *p = o + d; const double e = err(k); if (e < best - 1e-6) { best = e; moved = true; } else *p = o; }
                if (!moved) break;
            }
        return best;
    };
    const double before = patchErr(c);
    descend(c, params(c), [&](const smart::Calib& k) { return patchErr(k); }, 30);
    double worst = 0; int w2 = 0;
    const double after = patchErr(c, &worst, &w2);
    int n = 0; for (const auto& x : pc) n += x.measured >= -60;
    std::printf("patches and pads: %d; the reference loudness estimated within %.2f LU rms (was %.2f), %d within 2 LU, the worst %.1f\n", n, after, before, w2, worst);
    {
        std::vector<std::pair<double, std::string>> bad;
        for (const auto& x : pc) if (x.measured >= -60) { const double d = smart::patchLoudness(x.patch, bank, x.note, c) - x.measured; if (std::fabs(d) > 3) bad.push_back({ d, x.name }); }
        std::sort(bad.begin(), bad.end());
        for (const auto& b : bad) std::printf("     %-28s %+5.1f\n", b.second.c_str(), b.first);
    }
    // ---------------------------------------------------------------- 2. the songs
    std::vector<SongCase> sc;
    {
        std::vector<std::string> files;
        DIR* d = opendir((ui + "/songs").c_str());
        for (dirent* en; d && (en = readdir(d));) { std::string f = en->d_name; if (f.size() > 5 && f.substr(f.size() - 5) == ".json" && f != "index.json" && f != "init.json") files.push_back(f); }
        if (d) closedir(d);
        std::sort(files.begin(), files.end());
        for (const auto& f : files) for (const double win : { 0.0, 60.0 }) { // the whole song, and its first minute (as s88level hears it)
            const std::string key = win > 0 ? "60 " + f : f;
            auto st = fresh();
            st->setSong(readFile(ui + "/songs/" + f));
            Song song = songFromJson(st->song());
            resolveSamples(song, bank);
            const smart::SongEst est = smart::estimate(song, bank, c, win);
            if (cache.count("M " + key)) {
                SongCase x { key, song, cache["M " + key], 0, {}, win };
                for (int t = 0; t < song.nTracks; ++t) x.tracks.push_back(cache["T " + key + " " + std::to_string(t)]);
                sc.push_back(std::move(x));
                continue;
            }
            Engine& e = st->engine();
            const int nt = song.nTracks;
            std::vector<float> L(BLOCK), R(BLOCK), ml, mr;
            std::vector<std::vector<float>> to(32, std::vector<float>(BLOCK)), tl(static_cast<size_t>(nt)), tr(static_cast<size_t>(nt));
            float* outs[32];
            for (int k = 0; k < 32; ++k) outs[k] = to[size_t(k)].data();
            e.process(L.data(), R.data(), outs, BLOCK);
            st->setTransport(1, 0, 0, -1);
            st->command({ Command::Play });
            std::vector<double> lim;
            for (int b = 0; b < int(est.seconds * SR / BLOCK); ++b) {
                e.process(L.data(), R.data(), outs, BLOCK);
                ml.insert(ml.end(), L.begin(), L.end()); mr.insert(mr.end(), R.begin(), R.end());
                for (int t = 0; t < nt; ++t) { tl[size_t(t)].insert(tl[size_t(t)].end(), to[size_t(2 * t)].begin(), to[size_t(2 * t)].end()); tr[size_t(t)].insert(tr[size_t(t)].end(), to[size_t(2 * t + 1)].begin(), to[size_t(2 * t + 1)].end()); }
                lim.push_back(e.status().mix.limiterGr);
            }
            SongCase x { key, song, meas::loudness(ml, mr, SR).integrated, 0, {}, win };
            for (int t = 0; t < nt; ++t) x.tracks.push_back(meas::loudness(tl[size_t(t)], tr[size_t(t)], SR).integrated);
            cache["M " + key] = x.master;
            for (int t = 0; t < nt; ++t) cache["T " + key + " " + std::to_string(t)] = x.tracks[size_t(t)];
            sc.push_back(std::move(x));
            std::printf("     rendered %s (%.0f s)\n", f.c_str(), est.seconds);
        }
    }
    auto songErr = [&](const smart::Calib& k, bool print) {
        double e = 0; int n = 0;
        for (const auto& x : sc) {
            const smart::SongEst est = smart::estimate(x.song, bank, k, x.window);
            if (print) std::printf("%-22s master %6.1f est %6.1f (%+.1f)\n", x.name.c_str(), x.master, est.masterDb, est.masterDb - x.master);
            e += 2 * std::pow(est.masterDb - x.master, 2); n += 2;
            for (size_t t = 0; t < x.tracks.size(); ++t) {
                if (x.tracks[t] < -60 || !est.tracks[t].sounds) continue;
                const double d = est.tracks[t].activeDb - x.tracks[t];
                if (print) std::printf("     %-14s %-6s measured %6.1f estimated %6.1f (%+.1f)\n", x.song.tracks[t].name.c_str(), ROLE_NAMES[est.tracks[t].role], x.tracks[t], est.tracks[t].activeDb, d);
                e += d * d; ++n;
            }
        }
        return std::sqrt(e / std::max(1, n));
    };
    const double sb = songErr(c, false);
    // (the crests are set, not fitted: a peak over the short-term power, by role, as the demo songs' stems measure)
    { const float cr[ROLE_COUNT] = { 12, 15, 9, 10, 12, 8, 12, 12 }; for (int i = 0; i < ROLE_COUNT; ++i) c.crest[i] = cr[i]; }
    // (the sends' returns are set, not fitted: the songs cannot tell them apart from the tracks; a reverb's wet is about
    // 0.7 of what goes in, so a send at 100 into a return at 100 is about -3 dB)
    c.fx = -3;
    std::vector<float*> sp = { &c.track, &c.drums, &c.master, &c.crush };
    descend(c, sp, [&](const smart::Calib& k) { return songErr(k, false); }, 20);
    const double sa = songErr(c, true);
    // the tracks' error, as the tests count it
    int nt = 0, in2 = 0; double ew = 0;
    for (const auto& x : sc) {
        const smart::SongEst est = smart::estimate(x.song, bank, c, x.window);
        for (size_t t = 0; t < x.tracks.size(); ++t) if (x.tracks[t] >= -60 && est.tracks[t].sounds) { const double d = std::fabs(est.tracks[t].activeDb - x.tracks[t]); ++nt; in2 += d <= 2; ew = std::max(ew, d); }
    }
    std::printf("songs: the tracks and masters within %.2f LU rms (was %.2f); %d of %d tracks within 2 LU, the worst %.1f\n", sa, sb, in2, nt, ew);
    // the time, on the biggest song
    {
        const SongCase* big = &sc[0];
        for (const auto& x : sc) if (x.song.nTracks > big->song.nTracks) big = &x;
        const auto t0 = std::chrono::steady_clock::now();
        for (int i = 0; i < 10; ++i) smart::estimate(big->song, bank, c);
        std::printf("estimate(%s): %.1f ms\n", big->name.c_str(), std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count() / 10);
    }
    if (cacheFile) { std::ofstream f(cacheFile); for (const auto& [k, v] : cache) f << std::quoted(k) << ' ' << v << '\n'; }
    if (write) {
        std::ofstream f("src/stellate88/SmartMixFit.h");
        auto num = [](float x) { char b[32]; std::snprintf(b, sizeof b, "%.2ff", double(x)); return std::string(b); };
        auto arr = [&](const float* a, int nn) { std::string s = "{ "; for (int i = 0; i < nn; ++i) { char b[32]; std::snprintf(b, sizeof b, "%.2ff%s", double(a[i]), i + 1 < nn ? ", " : " "); s += b; } return s + "}"; };
        f << "// SMART MIX's constants (SmartMix.h). Written by tools/smartmix_fit.cpp (build/s88smartfit --write): do not edit by hand.\n"
          << "// Fitted: the patches and pads within " << after << " LU rms (" << w2 << " of " << n << " within 2 LU); the songs' tracks and masters within " << sa << " LU rms.\n"
          << "#pragma once\n#include \"SmartMix.h\"\n\nnamespace s88 {\nnamespace smart {\nnamespace fit {\ninline Calib make() {\n    Calib c;\n"
          << "    const float osc[W_COUNT] = " << arr(c.osc, W_COUNT) << ";\n    for (int i = 0; i < W_COUNT; ++i) c.osc[i] = osc[i];\n"
          << "    c.fm = " << num(c.fm) << "; c.fmBright = " << num(c.fmBright) << ";\n"
          << "    c.table = " << num(c.table) << "; c.pd = " << num(c.pd) << "; c.pluck = " << num(c.pluck) << "; c.voice = " << num(c.voice) << "; c.sample = " << num(c.sample) << ";\n"
          << "    const float drum[DR_COUNT] = " << arr(c.drum, DR_COUNT) << ";\n    for (int i = 0; i < DR_COUNT; ++i) c.drum[i] = drum[i];\n"
          << "    c.drumDecay = " << num(c.drumDecay) << ";\n"
          << "    c.track = " << num(c.track) << "; c.drums = " << num(c.drums) << "; c.fx = " << num(c.fx) << "; c.master = " << num(c.master) << "; c.crush = " << num(c.crush) << ";\n"
          << "    const float crest[ROLE_COUNT] = " << arr(c.crest, ROLE_COUNT) << ";\n    for (int i = 0; i < ROLE_COUNT; ++i) c.crest[i] = crest[i];\n"
          << "    return c;\n}\n} // namespace fit\n} // namespace smart\n} // namespace s88\n";
        std::printf("wrote src/stellate88/SmartMixFit.h\n");
    }
    return 0;
}
