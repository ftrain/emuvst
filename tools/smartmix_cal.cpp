// SMART MIX's calibration against the engine (a tool: it renders; SMART MIX never does). docs/STELLATE88.md 17.2.
//   node tools/smartcal_corpus.js DIR        the corpus: BAND builds, the demo songs, MORE LIKE moves, JOURNEYs and
//                                            their sections (DIR/songs, DIR/corpus.json)
//   build/s88smartcal DIR [ui] [--jobs N]    every song played (its first 60 s; a journey's section whole), each track's
//                                            integrated loudness at its strip's output (what it plays, gated as
//                                            BS.1770 gates) against smart::estimate's; the error by kind of sound
//                                            (VOICE by its choir, the kits by their drum models, SAMPLE, FM, TABLE,
//                                            PLUCK ...), by density, by insert, by role; the share within 2 LU; and,
//                                            as SMART MIX balances, each track's place against the song's others
//                                            (the error less the song's median). The renders are kept in DIR/measured.txt.
//   --rows FILE                              every track's row as JSON lines (for a look of one's own)
//   --write                                  fits the model's constants (SmartMixFit.h) and each factory sound's trim
//                                            (SmartMixPresets.h)
//   --trims                                  the factory sounds' trims only, against the model's constants as they are
//                                            (after a change to the presets): SmartMixPresets.h; a sound whose structure
//                                            changed keeps its old trim too, for the songs saved with it
#include "../src/stellate88/SmartMix.h"
#include "../src/stellate88/SmartMixPresets.h"
#include "../src/stellate88/Studio.h"
#include "../tests/Loudness.h"
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <set>
#include <iomanip>
#include <map>
#include <mutex>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

using namespace s88;

namespace {
constexpr double SR = 48000;
constexpr int BLOCK = 512;
constexpr double WINDOW = 60;
std::string readFile(const std::string& p) { std::ifstream f(p, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); }
std::string lib, wav, tj, tw;
std::unique_ptr<Studio> fresh() {
    auto st = std::make_unique<Studio>();
    st->loadLibrary(lib, reinterpret_cast<const uint8_t*>(wav.data()), wav.size());
    st->loadTables(tj, reinterpret_cast<const uint8_t*>(tw.data()), tw.size());
    st->prepare(SR, BLOCK);
    return st;
}
const char* OPN[] = { "OFF", "OSC", "FM", "TABLE", "PD", "PLUCK", "SAMPLE", "VOICE", "DRUM" };
const char* DRN[] = { "KICK808", "KICK909", "SNARE808", "SNARE909", "TOM", "CONGA", "RIM", "CLAP", "CLOSEDHAT", "OPENHAT", "CYMBAL", "COWBELL" };
// a track's kind: a kit by its models (909, 808, sampled, other), a patch by its loudest carrier (a VOICE by its choir)
std::string kindOf(const Track& tr) {
    if (tr.mode == MODE_DRUMS) {
        int n909 = 0, n808 = 0, smp = 0, other = 0;
        for (const Patch& p : tr.kit) for (const Op& o : p.ops) {
            if (o.type == OP_DRUM) { if (o.wave == DR_KICK909 || o.wave == DR_SNARE909) ++n909; else if (o.wave == DR_KICK808 || o.wave == DR_SNARE808) ++n808; else ++other; }
            else if (o.type == OP_SAMPLE) ++smp;
            else if (o.type != OP_OFF) ++other;
        }
        if (smp > n909 + n808 + other) return "KIT SAMPLE";
        if (n909 >= n808 && n909 > 0) return "KIT 909";
        if (n808 > 0) return "KIT 808";
        return "KIT OTHER";
    }
    const Patch& P = tr.patch;
    const Algo& A = ALGOS[std::clamp(P.algo, 0, numAlgos - 1)];
    int best = -1;
    for (int k = 0; k < numOps; ++k) if (P.ops[size_t(k)].type != OP_OFF && A.out[k] && (best < 0 || P.ops[size_t(k)].level > P.ops[size_t(best)].level)) best = k;
    if (best < 0) return "NONE";
    const Op& o = P.ops[size_t(best)];
    std::string k = OPN[std::clamp(o.type, 0, 8)];
    if (o.type == OP_VOICE) k += o.choir <= 1 ? " SOLO" : o.choir <= 4 ? " CHOIR 2-4" : " CHOIR 5+";
    if (o.type == OP_OSC) k += o.wave == W_NOISE ? " NOISE" : o.wave == W_SINE ? " SINE" : "";
    return k;
}
std::string insertsOf(const Track& tr) {
    std::string s;
    for (int q = 0; q < tr.nInserts; ++q) if (tr.inserts[size_t(q)].on && tr.inserts[size_t(q)].type != INS_OFF) s += (s.empty() ? "" : "+") + std::string(INSERT_NAMES[tr.inserts[size_t(q)].type]);
    return s.empty() ? "none" : s;
}
struct Row { std::string file, kind, genre, name, sound, ins; int t, role; double measured, est, rel = 0, poly; bool hasLane; bool train = false; };
struct Group { std::vector<double> d; };
void table(const char* title, const std::vector<Row>& rows, const std::function<std::string(const Row&)>& key, bool rel = false) {
    std::map<std::string, std::vector<double>> g;
    for (const Row& r : rows) g[key(r)].push_back(rel ? r.rel : r.est - r.measured);
    std::printf("\n%s%s\n  %-22s %5s %7s %7s %6s %6s %6s\n", title, rel ? " (against the song's others)" : "", "", "n", "mean", "rms", "p10", "p90", "<=2LU");
    for (auto& [k, v] : g) {
        std::sort(v.begin(), v.end());
        double m = 0, q = 0; int in = 0;
        for (double x : v) { m += x; q += x * x; in += std::fabs(x) <= 2; }
        std::printf("  %-22s %5zu %+7.2f %7.2f %+6.1f %+6.1f %5.0f%%\n", k.c_str(), v.size(), m / double(v.size()), std::sqrt(q / double(v.size())), v[v.size() / 10], v[v.size() * 9 / 10], 100.0 * in / double(v.size()));
    }
}
} // namespace

int main(int argc, char** argv) {
    if (argc < 2) { std::printf("usage: s88smartcal DIR [ui] [--jobs N] [--rows FILE]\n"); return 1; }
    const std::string dir = argv[1];
    std::string ui = "ui", rowsFile;
    int jobs = std::max(1u, std::thread::hardware_concurrency() / 2);
    for (int i = 2; i < argc; ++i) {
        if (std::strcmp(argv[i], "--jobs") == 0 && i + 1 < argc) jobs = std::atoi(argv[++i]);
        else if (std::strcmp(argv[i], "--rows") == 0 && i + 1 < argc) rowsFile = argv[++i];
        else if (std::strcmp(argv[i], "--probe") == 0 || std::strcmp(argv[i], "--solo") == 0 || std::strcmp(argv[i], "--mix") == 0) ++i;
        else if (argv[i][0] == '-') {}
        else ui = argv[i];
    }
    lib = readFile(ui + "/samples.json"); wav = readFile(ui + "/samples.wav"); tj = readFile(ui + "/tables.json"); tw = readFile(ui + "/tables.wav");
    bool ok = false;
    const Json corpus = Json::parse(readFile(dir + "/corpus.json"), &ok);
    if (!ok || !corpus.isArray()) { std::printf("no %s/corpus.json (node tools/smartcal_corpus.js %s)\n", dir.c_str(), dir.c_str()); return 1; }
    // --mix file[:seconds]: SMART MIX's report on a song of the corpus (its moves, its estimates)
    for (int i = 2; i + 1 < argc; ++i) if (std::strcmp(argv[i], "--mix") == 0) {
        const std::string pr = argv[i + 1], file = pr.substr(0, pr.find(':'));
        const double secs = pr.find(':') == std::string::npos ? 0 : std::atof(pr.substr(pr.find(':') + 1).c_str());
        auto st = fresh();
        st->setSong(readFile(dir + "/songs/" + file));
        Song song = songFromJson(st->song());
        resolveSamples(song, st->bank());
        Json o = Json::object();
        if (secs > 0) o.set("seconds", secs);
        const Json r = smart::smartMix(song, st->song(), st->bank(), o);
        for (const auto& t : r["report"]["tracks"].items())
            std::printf("  %-10s %-6s level %5.1f > %5.1f (%+5.1f dB)  loudness %6.1f target %6.1f  %s\n", t["name"].str("").c_str(), t["role"].str("").c_str(), t["levelBefore"].num(0), t["levelAfter"].num(0), t["moved"].num(0), t["loudness"].num(0), t["target"].num(0), t["why"].str("").c_str());
        std::printf("  master %.1f > %.1f LUFS, gain %+.2f > %+.2f, %.0f s\n", r["report"]["master"]["before"].num(0), r["report"]["master"]["after"].num(0), r["report"]["master"]["gainBefore"].num(0), r["report"]["master"]["gainAfter"].num(0), r["report"]["seconds"].num(0));
        return 0;
    }
    // --solo file:t:note:vel[:steps]: that track alone, one note a beat (steps long) for 4 bars: estimated against measured
    for (int i = 2; i + 1 < argc; ++i) if (std::strcmp(argv[i], "--solo") == 0) {
        std::string pr = argv[i + 1];
        std::vector<std::string> f;
        for (size_t a = 0, b; a <= pr.size(); a = b + 1) { b = pr.find(':', a); if (b == std::string::npos) b = pr.size(); f.push_back(pr.substr(a, b - a)); }
        Json doc = Json::parse(readFile(dir + "/songs/" + f[0]), &ok);
        const int t = std::atoi(f[1].c_str()), note = std::atoi(f[2].c_str()), vel = std::atoi(f[3].c_str()), steps = f.size() > 4 ? std::atoi(f[4].c_str()) : 1;
        Json tr = doc["tracks"][size_t(t)];
        Json pat = Json::object(), notes = Json::array();
        for (int k = 0; k < 16; k += 4) { Json n = Json::object(); n.set("s", k); n.set("n", note); n.set("l", steps); n.set("v", vel); notes.push(n); }
        pat.set("len", 16); pat.set("notes", notes);
        Json pats = Json::array(); pats.push(pat);
        tr.set("patterns", pats); if (!(f.size() > 5 && f[5] == "ins")) tr.set("inserts", Json::array()); tr.set("level", 100); tr.set("pan", 0);
        Json tracks = Json::array(); tracks.push(tr);
        Json one = Json::object();
        one.set("v", doc["v"]); one.set("name", "SOLO"); one.set("bpm", doc["bpm"].num(120)); one.set("master", 76.923077);
        one.set("tracks", tracks);
        one.set("scenes", Json::parse("[{\"id\":\"a\",\"pats\":[0]}]", &ok));
        one.set("sections", Json::parse("[{\"scene\":\"a\",\"bars\":4,\"repeat\":1}]", &ok));
        one.set("mix", Json::parse("{\"glue\":0,\"tape\":0,\"limiter\":0,\"monoBass\":0,\"comp\":1}", &ok));
        auto st = fresh();
        st->setSong(one);
        Song song = songFromJson(st->song());
        resolveSamples(song, st->bank());
        const smart::SongEst est = smart::estimate(song, st->bank(), smart::fitted(), WINDOW);
        Engine& e = st->engine();
        std::vector<float> L(BLOCK), R(BLOCK), tl, tr2;
        std::vector<std::vector<float>> to(32, std::vector<float>(BLOCK));
        float* outs[32];
        for (int k = 0; k < 32; ++k) outs[k] = to[size_t(k)].data();
        e.process(L.data(), R.data(), outs, BLOCK);
        st->setTransport(1, 0, 0, -1);
        st->command({ Command::Play });
        for (int b = 0; b < int(est.seconds * SR / BLOCK); ++b) { e.process(L.data(), R.data(), outs, BLOCK); tl.insert(tl.end(), to[0].begin(), to[0].end()); tr2.insert(tr2.end(), to[1].begin(), to[1].end()); }
        const double m = meas::loudness(tl, tr2, SR).integrated;
        std::printf("%s track %d note %d vel %d: measured %.1f, estimated %.1f (%+.1f)\n", f[0].c_str(), t, note, vel, m, est.tracks[0].activeDb, est.tracks[0].activeDb - m);
        return 0;
    }
    // --probe file:t: one track, beat by beat, estimated against measured (K-weighted power a beat, dB)
    for (int i = 2; i + 1 < argc; ++i) if (std::strcmp(argv[i], "--probe") == 0) {
        const std::string pr = argv[i + 1], file = pr.substr(0, pr.find(':'));
        const int t = std::atoi(pr.substr(pr.find(':') + 1).c_str());
        auto st = fresh();
        st->setSong(readFile(dir + "/songs/" + file));
        Song song = songFromJson(st->song());
        resolveSamples(song, st->bank());
        const smart::SongEst est = smart::estimate(song, st->bank(), smart::fitted(), WINDOW);
        Engine& e = st->engine();
        std::vector<float> L(BLOCK), R(BLOCK), tl, tr;
        std::vector<std::vector<float>> to(32, std::vector<float>(BLOCK));
        float* outs[32];
        for (int k = 0; k < 32; ++k) outs[k] = to[size_t(k)].data();
        e.process(L.data(), R.data(), outs, BLOCK);
        st->setTransport(1, 0, 0, -1);
        st->command({ Command::Play });
        for (int b = 0; b < int(est.seconds * SR / BLOCK); ++b) {
            e.process(L.data(), R.data(), outs, BLOCK);
            tl.insert(tl.end(), to[size_t(2 * t)].begin(), to[size_t(2 * t)].end()); tr.insert(tr.end(), to[size_t(2 * t + 1)].begin(), to[size_t(2 * t + 1)].end());
        }
        meas::Bq s0, h0, s1, h1;
        meas::kweight(SR, s0, h0); meas::kweight(SR, s1, h1);
        const double B = 60 / song.bpm;
        std::vector<double> mb(est.tracks[size_t(t)].bins.size(), 0);
        for (size_t k = 0; k < tl.size(); ++k) { const double l = h0.run(s0.run(tl[k])), r = h1.run(s1.run(tr[k])); const size_t b = size_t(double(k) / SR / B); if (b < mb.size()) mb[b] += (l * l + r * r) / (B * SR); }
        const auto& te = est.tracks[size_t(t)];
        std::printf("%s track %d %s: measured %.1f LUFS, estimated %.1f (activity %.2f, poly %.1f)\n", file.c_str(), t, song.tracks[size_t(t)].name.c_str(), meas::loudness(tl, tr, SR).integrated, te.activeDb, te.activity, te.poly);
        for (size_t b = 0; b < std::min<size_t>(64, mb.size()); ++b) std::printf("%s%5.1f/%5.1f", b % 8 ? " " : "\n  ", -0.691 + 10 * std::log10(mb[b] + 1e-12), 10 * std::log10(te.bins[b] + 1e-12));
        std::printf("\n");
        return 0;
    }
    // the measurements kept: "file t" -> LUFS
    std::map<std::string, double> cache;
    { std::ifstream f(dir + "/measured.txt"); std::string k; double v; while (f >> std::quoted(k) >> v) cache[k] = v; }
    std::mutex mu;
    std::atomic<size_t> next { 0 };
    std::atomic<int> rendered { 0 };
    auto work = [&] {
        for (size_t i; (i = next++) < corpus.size();) {
            const std::string file = corpus[i]["file"].str("");
            { std::lock_guard<std::mutex> l(mu); if (cache.count(file + " 0") && cache.count(file + " M")) continue; }
            auto st = fresh();
            st->setSong(readFile(dir + "/songs/" + file));
            Song song = songFromJson(st->song());
            resolveSamples(song, st->bank());
            const smart::SongEst est = smart::estimate(song, st->bank(), smart::fitted(), WINDOW);
            Engine& e = st->engine();
            const int nt = song.nTracks;
            std::vector<float> L(BLOCK), R(BLOCK);
            std::vector<std::vector<float>> to(32, std::vector<float>(BLOCK)), tl(static_cast<size_t>(nt)), tr(static_cast<size_t>(nt));
            float* outs[32];
            for (int k = 0; k < 32; ++k) outs[k] = to[size_t(k)].data();
            e.process(L.data(), R.data(), outs, BLOCK);
            st->setTransport(1, 0, 0, -1);
            st->command({ Command::Play });
            std::vector<float> ml, mr;
            for (int b = 0; b < int(est.seconds * SR / BLOCK); ++b) {
                e.process(L.data(), R.data(), outs, BLOCK);
                ml.insert(ml.end(), L.begin(), L.end()); mr.insert(mr.end(), R.begin(), R.end());
                for (int t = 0; t < nt; ++t) { tl[size_t(t)].insert(tl[size_t(t)].end(), to[size_t(2 * t)].begin(), to[size_t(2 * t)].end()); tr[size_t(t)].insert(tr[size_t(t)].end(), to[size_t(2 * t + 1)].begin(), to[size_t(2 * t + 1)].end()); }
            }
            std::lock_guard<std::mutex> l(mu);
            cache[file + " M"] = meas::loudness(ml, mr, SR).integrated;
            for (int t = 0; t < nt; ++t) cache[file + " " + std::to_string(t)] = meas::loudness(tl[size_t(t)], tr[size_t(t)], SR).integrated;
            if (nt == 0) cache[file + " 0"] = -70;
            ++rendered;
            std::fprintf(stderr, "  rendered %d: %s (%.0f s of song)\n", rendered.load(), file.c_str(), est.seconds);
        }
    };
    std::vector<std::thread> th;
    for (int j = 0; j < jobs; ++j) th.emplace_back(work);
    for (auto& x : th) x.join();
    { std::ofstream f(dir + "/measured.txt"); for (const auto& [k, v] : cache) f << std::quoted(k) << ' ' << v << '\n'; }
    // the corpus in memory: its songs as parsed, what each track measured
    struct Case { std::string file, kind, genre; Song song; std::vector<double> measured; bool train; double master = -70; };
    std::vector<Case> cases;
    auto st = fresh();
    for (const auto& c : corpus.items()) {
        const std::string file = c["file"].str("");
        st->setSong(readFile(dir + "/songs/" + file));
        Case k { file, c["kind"].str(""), c["genre"].str(""), songFromJson(st->song()), {}, false };
        resolveSamples(k.song, st->bank());
        for (int t = 0; t < k.song.nTracks; ++t) { const auto it = cache.find(file + " " + std::to_string(t)); k.measured.push_back(it == cache.end() ? -70 : it->second); }
        { const auto it = cache.find(file + " M"); k.master = it == cache.end() ? -70 : it->second; }
        // the half it is fitted on: the BAND builds of seed 7, every other one of the rest (by its name); the other half
        // tells how it does on songs it was not fitted on
        unsigned h = 2166136261u;
        for (char ch : file) h = (h ^ unsigned(static_cast<unsigned char>(ch))) * 16777619u;
        k.train = k.kind == "band" ? file.find("-7.json") != std::string::npos : (h >> 7) % 2 == 0;
        cases.push_back(std::move(k));
    }
    const Bank& bank = st->bank();
    smart::Calib cal = smart::fitted();
    bool fit = false, write = false, trimsOnly = false;
    for (int i = 2; i < argc; ++i) {
        if (std::strcmp(argv[i], "--fit") == 0) fit = true;
        if (std::strcmp(argv[i], "--write") == 0) write = fit = true;
        if (std::strcmp(argv[i], "--trims") == 0) write = fit = trimsOnly = true;
    }
    // ---------------------------------------------------------------- the factory sounds
    // every patch held at C1, C2, C3 and C4 (velocity 100, 1.2 s, the loudest 400 ms, as the leveller measures a preset);
    // every kit's pads hit at their own note. The model's constants (the operator kinds, waves, drum models) are fitted on
    // them with the trims off (so a sound of the player's own is as near as the model gets); then each sound's trim is
    // what is left (SmartMixPresets.h)
    struct PresetCase { std::string name; Patch patch; int note; double measured; bool pad; };
    std::vector<PresetCase> pcs;
    std::vector<smart::PresetTrim> trims;
    if (fit) {
        auto patchSong = [&](const Json& item, bool kit) {
            Json song = Json::parse("{\"v\":2,\"name\":\"L\",\"bpm\":120,\"tracks\":[{\"name\":\"T\",\"level\":100}],\"master\":76.923077}", &ok);
            song.set("mix", Json::parse("{\"glue\":0,\"tape\":0,\"limiter\":0,\"monoBass\":0,\"comp\":1}", &ok));
            Json& tr = song.find("tracks")->at(0);
            if (kit) { tr.set("mode", Json(3)); tr.set("kit", item["kit"]); } else { tr.set("mode", Json(0)); tr.set("patch", item["patch"]); }
            return song;
        };
        struct Job { std::string key; Json song; int note; double hold, secs; };
        std::vector<Job> todo;
        for (const char* file : { "patches.json", "kits.json" }) {
            const bool kit = std::strcmp(file, "kits.json") == 0;
            const Json list = Json::parse(readFile(ui + "/presets/" + file), &ok);
            for (const auto& item : list.items()) {
                const Json song = patchSong(item, kit);
                st->setSong(song);
                Song parsed = songFromJson(st->song());
                resolveSamples(parsed, bank);
                const std::string nm = item["name"].str("?");
                if (kit) for (int p = 0; p < 8 && p < int(parsed.tracks[0].kit.size()); ++p) {
                    const std::string key = "K " + nm + " " + std::to_string(p);
                    pcs.push_back({ parsed.tracks[0].kit[size_t(p)].name, parsed.tracks[0].kit[size_t(p)], parsed.tracks[0].kit[size_t(p)].note, 0, true });
                    if (!cache.count(key)) todo.push_back({ key, song, p, 0.4, 0.6 }); // (a kit plays pad note mod 8)
                    pcs.back().name = key;
                }
                else for (int n : { 36, 48, 60, 72 }) {
                    const std::string key = "P " + nm + " " + std::to_string(n);
                    pcs.push_back({ key, parsed.tracks[0].patch, n, 0, false });
                    if (!cache.count(key)) todo.push_back({ key, song, n, 1.2, 1.6 });
                }
            }
        }
        std::atomic<size_t> nx { 0 };
        auto w = [&] {
            for (size_t i; (i = nx++) < todo.size();) {
                auto s2 = fresh();
                s2->setSong(todo[i].song);
                Engine& e = s2->engine();
                std::vector<float> L(BLOCK), R(BLOCK), ml, mr;
                e.process(L.data(), R.data(), nullptr, BLOCK);
                e.noteOn(0, todo[i].note, 100);
                for (int b = 0; b < int(todo[i].secs * SR / BLOCK); ++b) {
                    if (b == int(todo[i].hold * SR / BLOCK)) e.noteOff(0, todo[i].note);
                    e.process(L.data(), R.data(), nullptr, BLOCK);
                    ml.insert(ml.end(), L.begin(), L.end()); mr.insert(mr.end(), R.begin(), R.end());
                }
                const double v = meas::loudness(ml, mr, SR).momentaryMax;
                std::lock_guard<std::mutex> l(mu);
                cache[todo[i].key] = v;
            }
        };
        { std::vector<std::thread> ts; for (int j = 0; j < jobs; ++j) ts.emplace_back(w); for (auto& x : ts) x.join(); }
        { std::ofstream f(dir + "/measured.txt"); for (const auto& [k, v] : cache) f << std::quoted(k) << ' ' << v << '\n'; }
        for (auto& x : pcs) x.measured = cache[x.name];
        smart::Calib raw = cal;
        raw.presets = false;
        auto patchErr = [&](const smart::Calib& k) {
            double e = 0; int n = 0;
            for (const auto& x : pcs) { if (x.measured < -60) continue; const double d = smart::patchLoudness(x.patch, bank, x.note, k) - x.measured; e += d * d; ++n; }
            return std::sqrt(e / std::max(1, n));
        };
        std::vector<float*> kp;
        for (float& x : raw.osc) kp.push_back(&x);
        kp.push_back(&raw.fm); kp.push_back(&raw.fmBright); kp.push_back(&raw.table); kp.push_back(&raw.pd); kp.push_back(&raw.pluck); kp.push_back(&raw.voice); kp.push_back(&raw.sample);
        for (float& x : raw.drum) kp.push_back(&x);
        kp.push_back(&raw.drumDecay);
        const double pb = patchErr(raw);
        double best = pb;
        if (!trimsOnly) // (--trims: the model's constants as they are, SmartMixFit.h untouched; only the sounds' trims)
        for (float step : { 2.f, 1.f, 0.5f, 0.25f, 0.1f })
            for (int r = 0; r < 20; ++r) {
                bool moved = false;
                for (float* q : kp) for (float d : { step, -step }) { const float o = *q; *q = o + d; const double e = patchErr(raw); if (e < best - 1e-6) { best = e; moved = true; } else *q = o; }
                if (!moved) break;
            }
        std::printf("the factory sounds: %zu (patches at four notes, pads); the model alone within %.2f LU rms (was %.2f)\n", pcs.size(), best, pb);
        // the trims: what is left, by name and structure (a name twice with the same structure: their mean)
        std::map<std::pair<std::string, uint32_t>, std::pair<std::vector<double>, std::vector<int>>> acc;
        for (const auto& x : pcs) {
            if (x.measured < -60) continue;
            const double d = x.measured - smart::patchLoudness(x.patch, bank, x.note, raw);
            auto& a = acc[{ x.patch.name, smart::soundPrint(x.patch) }];
            if (a.first.empty()) { a.first.assign(4, 0); a.second.assign(4, 0); }
            for (int i = 0; i < 4; ++i) if (x.pad || x.note == 36 + 12 * i) { a.first[size_t(i)] += d; a.second[size_t(i)] += 1; }
        }
        for (auto& [k, a] : acc) {
            smart::PresetTrim t;
            t.name = k.first; t.print = k.second;
            double last = 0; bool any = false;
            for (int i = 0; i < 4; ++i) if (a.second[size_t(i)]) { last = a.first[size_t(i)] / a.second[size_t(i)]; any = true; break; }
            if (!any) continue;
            for (int i = 0; i < 4; ++i) { if (a.second[size_t(i)]) last = a.first[size_t(i)] / a.second[size_t(i)]; t.db[i] = float(std::clamp(last, -24.0, 24.0)); }
            trims.push_back(t);
        }
        // --trims: a factory sound edited since keeps its old trim under its old structure, for the songs saved with it
        // (a song carries its patches): the constants are the same, so the old trim still fits the old sound
        if (trimsOnly) {
            std::set<std::pair<std::string, uint32_t>> have;
            for (const auto& t : trims) have.insert({ t.name, t.print });
            for (const auto& o : smart::presets::TRIMS) {
                if (have.count({ o.name, o.print })) continue;
                smart::PresetTrim t;
                t.name = o.name; t.print = o.print;
                for (int i = 0; i < 4; ++i) t.db[i] = o.db[i];
                trims.push_back(t);
                have.insert({ t.name, t.print });
            }
            std::stable_sort(trims.begin(), trims.end(), [](const smart::PresetTrim& a, const smart::PresetTrim& b) { return a.name < b.name; });
        }
        smart::usePresetTrims(&trims);
        for (int i = 0; i < W_COUNT; ++i) cal.osc[i] = raw.osc[i];
        cal.fm = raw.fm; cal.fmBright = raw.fmBright; cal.table = raw.table; cal.pd = raw.pd; cal.pluck = raw.pluck; cal.voice = raw.voice; cal.sample = raw.sample;
        for (int i = 0; i < DR_COUNT; ++i) cal.drum[i] = raw.drum[i];
        cal.drumDecay = raw.drumDecay;
        std::printf("the factory sounds with their trims: within %.2f LU rms; %zu trims\n", patchErr(cal), trims.size());
    }
    std::vector<double> lastMasters;
    // the tracks' errors over a part of the corpus (in parallel: an estimate is a few ms)
    auto errors = [&](const smart::Calib& k, int which, std::vector<std::vector<double>>* est = nullptr) { // which: 0 all, 1 train, 2 test
        std::vector<std::vector<double>> e(cases.size());
        std::vector<double> masters(cases.size(), -100);
        std::atomic<size_t> nx { 0 };
        auto w = [&] {
            for (size_t i; (i = nx++) < cases.size();) {
                if ((which == 1 && !cases[i].train) || (which == 2 && cases[i].train)) continue;
                const auto t0 = std::chrono::steady_clock::now();
                const smart::SongEst se = smart::estimate(cases[i].song, bank, k, WINDOW);
                const double secs = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
                if (secs > 1) std::fprintf(stderr, "  SLOW: estimate(%s) took %.1f s\n", cases[i].file.c_str(), secs);
                masters[i] = se.masterDb;
                for (int t = 0; t < cases[i].song.nTracks; ++t) e[i].push_back(se.tracks[size_t(t)].sounds && cases[i].measured[size_t(t)] > -60 ? se.tracks[size_t(t)].activeDb : -100);
            }
        };
        std::vector<std::thread> ts;
        for (int j = 0; j < jobs; ++j) ts.emplace_back(w);
        for (auto& x : ts) x.join();
        if (est) *est = e;
        double q = 0; int n = 0;
        for (size_t i = 0; i < cases.size(); ++i) for (size_t t = 0; t < e[i].size(); ++t) {
            if (e[i][t] <= -99) continue;
            const double d = std::fabs(e[i][t] - cases[i].measured[t]);
            q += d < 2 ? d * d : 4 * d - 4; ++n; // (Huber: a few wild tracks do not pull the rest)
        }
        for (size_t i = 0; i < cases.size(); ++i) {
            if (masters[i] <= -99 || cases[i].master < -60) continue;
            const double d = std::fabs(masters[i] - cases[i].master);
            q += d < 2 ? d * d : 4 * d - 4; ++n;
        }
        lastMasters = masters;
        return n ? q / n : 0;
    };
    if (fit && !trimsOnly) {
        // the corpus: what the songs add to the sounds (the track's offsets, the clippers' crests, the transient designer)
        std::vector<float*> ps;
        ps.push_back(&cal.track); ps.push_back(&cal.drums); ps.push_back(&cal.fx); ps.push_back(&cal.master);
        for (int k = OP_OSC; k < OP_DRUM; ++k) ps.push_back(&cal.ctx[k]);
        ps.push_back(&cal.sung);
        ps.push_back(&cal.crestK); ps.push_back(&cal.crestP); ps.push_back(&cal.knee); ps.push_back(&cal.trA); ps.push_back(&cal.trS);
        double best = errors(cal, 1);
        std::fprintf(stderr, "  fit: %.3f\n", best);
        for (float step : { 2.f, 1.f, 0.5f, 0.25f, 0.1f })
            for (int r = 0; r < 6; ++r) {
                bool moved = false;
                for (float* p : ps) for (float d : { step, -step }) {
                    const float o = *p;
                    *p = o + d;
                    if (p == &cal.knee && *p < 0.3f) { *p = o; continue; }
                    const double e = errors(cal, 1);
                    if (e < best - 1e-5) { best = e; moved = true; } else *p = o;
                }
                std::fprintf(stderr, "  fit: step %.2f round %d: %.3f\n", double(step), r, best);
                if (!moved) break;
            }
    }
    if (fit) {
        // a factory sound as the songs play it: its error over the half fitted on (a pitched sound's: a kit's pads share
        // their names across kits), drawn toward none by how few songs it is in, into its trim
        std::vector<std::vector<double>> e;
        errors(cal, 1, &e);
        std::map<std::pair<std::string, uint32_t>, std::vector<double>> by;
        for (size_t i = 0; i < cases.size(); ++i) for (size_t t = 0; t < e[i].size(); ++t) {
            const Track& tr = cases[i].song.tracks[t];
            if (e[i][t] <= -99 || tr.mode == MODE_DRUMS) continue;
            by[{ tr.patch.name, smart::soundPrint(tr.patch) }].push_back(e[i][t] - cases[i].measured[t]);
        }
        int moved = 0;
        for (auto& t : trims) {
            const auto it = by.find({ t.name, t.print });
            if (it == by.end() || it->second.size() < 2) continue;
            double m = 0;
            for (double d : it->second) m += d;
            m /= double(it->second.size());
            const double k = double(it->second.size()) / double(it->second.size() + 2);
            for (float& d : t.db) d = float(std::clamp(double(d) - m * k, -24.0, 24.0));
            ++moved;
        }
        // a sound the factory songs play that is no preset (RIVER's CHOIR BOT, a demo's own patch): a trim of its own from
        // the songs alone, when three or more play it, drawn toward none as the presets' are
        std::set<std::pair<std::string, uint32_t>> known;
        for (const auto& t : trims) known.insert({ t.name, t.print });
        int added = 0;
        for (const auto& [key, ds] : by) {
            if (known.count(key) || ds.size() < 3) continue;
            double m = 0;
            for (double d : ds) m += d;
            m /= double(ds.size());
            const double k = double(ds.size()) / double(ds.size() + 2);
            smart::PresetTrim t;
            t.name = key.first; t.print = key.second;
            for (float& d : t.db) d = float(std::clamp(-m * k, -24.0, 24.0));
            trims.push_back(t);
            ++added;
        }
        if (added) std::stable_sort(trims.begin(), trims.end(), [](const smart::PresetTrim& a, const smart::PresetTrim& b) { return a.name < b.name; });
        std::fprintf(stderr, "  %d sounds of the songs' own given trims\n", added);
        smart::usePresetTrims(&trims);
        std::fprintf(stderr, "  %d sounds' trims moved by the songs: %.3f\n", moved, errors(cal, 1));
    }
    std::vector<std::vector<double>> estAll;
    errors(cal, 0, &estAll);
    std::vector<Row> rows;
    double worstMs = 0;
    std::string worstFile;
    for (size_t ci = 0; ci < cases.size(); ++ci) {
        const Case& c = cases[ci];
        if (ci % 25 == 0) std::fprintf(stderr, "  estimated %zu of %zu\n", ci, cases.size());
        const Song& song = c.song;
        const auto t0 = std::chrono::steady_clock::now();
        const smart::SongEst est = smart::estimate(song, bank, cal, WINDOW);
        const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
        if (ms > worstMs) { worstMs = ms; worstFile = c.file; }
        const size_t first = rows.size();
        for (int t = 0; t < song.nTracks; ++t) {
            const double m = c.measured[size_t(t)];
            if (m < -60 || !est.tracks[size_t(t)].sounds) continue;
            const Track& tr = song.tracks[size_t(t)];
            bool lane = false;
            for (const Pattern& p : tr.patterns) for (const LaneDef& l : p.lanes) lane |= l.on && (l.dst == LD_LEVEL || l.dst == LD_VELOCITY);
            rows.push_back({ c.file, c.kind + "|" + kindOf(tr), c.genre, tr.name, tr.mode == MODE_DRUMS && !tr.kit.empty() ? tr.kit[0].name : tr.patch.name, insertsOf(tr), t, est.tracks[size_t(t)].role, m, est.tracks[size_t(t)].activeDb, 0, est.tracks[size_t(t)].poly, lane });
            rows.back().train = c.train;
        }
        std::vector<double> d;
        for (size_t r = first; r < rows.size(); ++r) d.push_back(rows[r].est - rows[r].measured);
        std::sort(d.begin(), d.end());
        for (size_t r = first; r < rows.size(); ++r) rows[r].rel = rows[r].est - rows[r].measured - (d.empty() ? 0 : d[d.size() / 2]);
    }
    if (write) {
        if (!trimsOnly) {
        std::ofstream f("src/stellate88/SmartMixFit.h");
        auto num = [](float x) { char b[32]; std::snprintf(b, sizeof b, "%.2ff", double(x)); return std::string(b); };
        auto arr = [&](const float* a, int nn) { std::string s = "{ "; for (int i = 0; i < nn; ++i) { char b[32]; std::snprintf(b, sizeof b, "%.2ff%s", double(a[i]), i + 1 < nn ? ", " : " "); s += b; } return s + "}"; };
        int in2 = 0;
        for (const Row& r : rows) in2 += std::fabs(r.est - r.measured) <= 2;
        f << "// SMART MIX's constants (SmartMix.h). Written by tools/smartmix_cal.cpp (build/s88smartcal DIR --write, over the corpus of\n"
          << "// tools/smartcal_corpus.js): do not edit by hand. Fitted on half the corpus; " << in2 << " of " << rows.size() << " tracks within 2 LU.\n"
          << "#pragma once\n#include \"SmartMix.h\"\n\nnamespace s88 {\nnamespace smart {\nnamespace fit {\ninline Calib make() {\n    Calib c;\n"
          << "    const float osc[W_COUNT] = " << arr(cal.osc, W_COUNT) << ";\n    for (int i = 0; i < W_COUNT; ++i) c.osc[i] = osc[i];\n"
          << "    c.fm = " << num(cal.fm) << "; c.fmBright = " << num(cal.fmBright) << ";\n"
          << "    c.table = " << num(cal.table) << "; c.pd = " << num(cal.pd) << "; c.pluck = " << num(cal.pluck) << "; c.voice = " << num(cal.voice) << "; c.sample = " << num(cal.sample) << ";\n"
          << "    const float drum[DR_COUNT] = " << arr(cal.drum, DR_COUNT) << ";\n    for (int i = 0; i < DR_COUNT; ++i) c.drum[i] = drum[i];\n"
          << "    c.drumDecay = " << num(cal.drumDecay) << ";\n"
          << "    c.track = " << num(cal.track) << "; c.drums = " << num(cal.drums) << "; c.fx = " << num(cal.fx) << "; c.master = " << num(cal.master) << ";\n"
          << "    const float ctx[OP_TYPE_COUNT] = " << arr(cal.ctx, OP_TYPE_COUNT) << ";\n    for (int i = 0; i < OP_TYPE_COUNT; ++i) c.ctx[i] = ctx[i];\n"
          << "    c.sung = " << num(cal.sung) << ";\n"
          << "    c.crestK = " << num(cal.crestK) << "; c.crestP = " << num(cal.crestP) << "; c.knee = " << num(cal.knee) << "; c.trA = " << num(cal.trA) << "; c.trS = " << num(cal.trS) << ";\n"
          << "    const float crest[ROLE_COUNT] = " << arr(cal.crest, ROLE_COUNT) << ";\n    for (int i = 0; i < ROLE_COUNT; ++i) c.crest[i] = crest[i];\n"
          << "    return c;\n}\n} // namespace fit\n} // namespace smart\n} // namespace s88\n";
        std::printf("wrote src/stellate88/SmartMixFit.h\n");
        }
        std::ofstream g("src/stellate88/SmartMixPresets.h");
        g << "// SMART MIX's trims for the factory sounds (SmartMix.h presetTrimDb): each one's measured loudness against the model's, at\n"
          << "// C1, C2, C3 and C4 (a kit's pad: at its note). Written by tools/smartmix_cal.cpp (build/s88smartcal DIR --write): do not\n"
          << "// edit by hand.\n#pragma once\n#include <cstdint>\n\nnamespace s88 {\nnamespace smart {\nnamespace presets {\n"
          << "struct Trim { const char* name; uint32_t print; float db[4]; };\ninline const Trim TRIMS[] = {\n";
        for (const auto& t : trims) {
            char b[256];
            std::snprintf(b, sizeof b, "    { \"%s\", %uu, { %.1ff, %.1ff, %.1ff, %.1ff } },\n", t.name.c_str(), t.print, double(t.db[0]), double(t.db[1]), double(t.db[2]), double(t.db[3]));
            g << b;
        }
        g << "};\n} // namespace presets\n} // namespace smart\n} // namespace s88\n";
        std::printf("wrote src/stellate88/SmartMixPresets.h (%zu trims)\n", trims.size());
    }
    auto part = [](const std::string& k, int i) { const size_t b = k.find('|'); return i == 0 ? k.substr(0, b) : k.substr(b + 1); };
    table("by the sound's kind", rows, [&](const Row& r) { return part(r.kind, 1); });
    table("by the sound's kind", rows, [&](const Row& r) { return part(r.kind, 1); }, true);
    table("by the corpus", rows, [&](const Row& r) { return part(r.kind, 0); });
    table("by the corpus", rows, [&](const Row& r) { return part(r.kind, 0); }, true);
    table("by role", rows, [&](const Row& r) { return std::string(ROLE_NAMES[r.role]); });
    table("by density (pitched: voices at once; kits: hits a beat)", rows, [&](const Row& r) {
        const bool kit = part(r.kind, 1).rfind("KIT", 0) == 0;
        const double p = r.poly;
        return std::string(kit ? "kit " : "pitched ") + (p < 0.8 ? "<0.8" : p < 1.5 ? "0.8-1.5" : p < 3 ? "1.5-3" : p < 6 ? "3-6" : "6+");
    });
    table("by insert", rows, [&](const Row& r) { return r.ins; });
    table("by LEVEL/VELOCITY lanes", rows, [&](const Row& r) { return std::string(r.hasLane ? "lanes" : "no lanes"); });
    {
        errors(cal, 0);
        int n = 0, i2 = 0; double q = 0, w = 0; std::string wf;
        for (size_t i = 0; i < cases.size(); ++i) {
            if (lastMasters[i] <= -99 || cases[i].master < -60) continue;
            const double d = lastMasters[i] - cases[i].master;
            ++n; i2 += std::fabs(d) <= 2; q += d * d;
            if (std::fabs(d) > std::fabs(w)) { w = d; wf = cases[i].file; }
        }
        std::printf("the masters: %d songs, %.1f%% within 2 LU (rms %.2f), the worst %+.1f (%s)\n", n, 100.0 * i2 / std::max(1, n), std::sqrt(q / std::max(1, n)), w, wf.c_str());
    }
    for (int half = 1; half <= 2; ++half) {
        int n = 0, i2 = 0;
        for (const Row& r : rows) if (r.train == (half == 1)) { ++n; i2 += std::fabs(r.est - r.measured) <= 2; }
        std::printf("%s: %d tracks, %.1f%% within 2 LU\n", half == 1 ? "the half fitted on" : "the other half", n, 100.0 * i2 / std::max(1, n));
    }
    int in2 = 0, rin2 = 0;
    double q = 0;
    for (const Row& r : rows) { in2 += std::fabs(r.est - r.measured) <= 2; rin2 += std::fabs(r.rel) <= 2; q += (r.est - r.measured) * (r.est - r.measured); }
    std::printf("\n%zu tracks in %zu songs: %.1f%% within 2 LU (rms %.2f); against the song's others %.1f%% within 2 LU. The slowest estimate %.1f ms (%s)\n",
                rows.size(), corpus.size(), 100.0 * in2 / double(std::max<size_t>(1, rows.size())), std::sqrt(q / double(std::max<size_t>(1, rows.size()))),
                100.0 * rin2 / double(std::max<size_t>(1, rows.size())), worstMs, worstFile.c_str());
    if (!rowsFile.empty()) {
        std::ofstream f(rowsFile);
        for (const Row& r : rows) {
            Json j = Json::object();
            j.set("file", r.file); j.set("kind", r.kind); j.set("genre", r.genre); j.set("t", r.t); j.set("name", r.name); j.set("sound", r.sound);
            j.set("role", ROLE_NAMES[r.role]); j.set("ins", r.ins); j.set("measured", r.measured); j.set("est", r.est); j.set("rel", r.rel); j.set("poly", r.poly); j.set("lane", r.hasLane);
            f << j.dump() << '\n';
        }
    }
    return 0;
}
