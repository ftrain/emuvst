// SMART MIX's EQ and dynamics (src/stellate88/SmartEq.h, docs/STELLATE88.md 17.3). Paul: "The demo song -- all the
// EQs are the same. The smart mix function does nothing with the EQ." ... "none of the tracks seem to have meaningful
// inserts". SMART MIX works them out from each track's notes and sound, never a render:
//   1. the spectral estimate against the engine: the demo songs' tracks (30 s of each rendered here, for the test only)
//      in nine octave bands, against the estimate's (dB against each spectrum's total): most bands within 3 dB; and as the screen calls it, with SMART MIX's meter (each note's slope over 1 kHz measured): better
//   2. idempotent: every demo song and every BAND fixture, SMART MIX applied, then again: no EQ or insert op the second
//      time, no level more than 0.2 dB
//   3. the low end: one or two owners (the kick, the bass), under-60 Hz to the genre's; a part's LOW CUT under its
//      lowest note
//   4. the genres differ: one song under DUB's, HOUSE's, JAZZ's and POST-ROCK's leans, and BAND's builds of them
//   5. restraint: no EQ move past 6 dB; a natural genre's moves smaller than a dance genre's; never a DRIVE, a CRUSHER or
//      a gate added; a part that swings gets a COMPRESSOR where the genre allows, set from its level (and not twice)
//   6. quick: the demo song with the most tracks, the whole call, under 50 ms
#include "../src/stellate88/SmartMix.h"
#include "../src/stellate88/SmartMeter.h"
#include "../src/stellate88/Studio.h"
#include "Loudness.h"
#include <algorithm>
#include <chrono>
#include <cstdlib>
#include <dirent.h>
#include <cstdio>
#include <fstream>
#include <map>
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
const std::string UI = S88_UI_DIR, FIX = S88_FIX_DIR;
std::string lib, wav, tj, tw;
std::unique_ptr<Studio> fresh() {
    auto st = std::make_unique<Studio>();
    st->loadLibrary(lib, reinterpret_cast<const uint8_t*>(wav.data()), wav.size());
    st->loadTables(tj, reinterpret_cast<const uint8_t*>(tw.data()), tw.size());
    st->prepare(SR, BLOCK);
    return st;
}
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
Json withProfile(const Json& prof) { Json o = Json::object(); o.set("profile", prof); return o; }
// an op's kind: the track's eq, inserts, level (or a lane), the master
std::string kindOf(const Json& op) { return op["path"][size_t(0)].str("") == "tracks" ? op["path"][size_t(2)].str("") : op["path"][size_t(0)].str(""); }
std::vector<std::string> DEMOS; // (ui/songs, less index and init)
const char* const FIXTURES[] = { "dub.json", "acid-house.json", "jazz.json", "post-rock.json", "gregorian.json", "metal.json" };
// a report's EQ move on a track: the gain (dB) of `what` ("LOW", "MID", "HIGH"), 0 when none
double moveDb(const Json& tr, const char* what) {
    for (const auto& m : tr["eq"].items()) if (m["what"].str("") == what && !m["kept"].isNumber()) { const std::string to = m["to"].str(""); return std::atof(to.c_str()); }
    return 0;
}
} // namespace

int main() {
    lib = readFile(UI + "/samples.json"); wav = readFile(UI + "/samples.wav"); tj = readFile(UI + "/tables.json"); tw = readFile(UI + "/tables.wav");
    { DIR* dir = opendir((UI + "/songs").c_str()); for (dirent* en; dir && (en = readdir(dir));) { std::string f = en->d_name; if (f.size() > 5 && f.substr(f.size() - 5) == ".json" && f != "index.json" && f != "init.json") DEMOS.push_back(f); } if (dir) closedir(dir); std::sort(DEMOS.begin(), DEMOS.end()); }
    bool ok = false;
    const Json profiles = Json::parse(readFile(FIX + "/profiles.json"), &ok);
    check(ok && profiles.isObject(), "the genres' profiles (tests/fixtures/smarteq/profiles.json)");

    // ---- 1. the spectral estimate against renders
    {
        int bands = 0, in3 = 0, cent = 0, spectra = 0;
        double perBand[smart::NB] = {}, perBandN[smart::NB] = {};
        // (the same renders against two more estimates: the model without the factory sounds' fitted trims, and SMART MIX
        // as the screen calls it, with its meter (each note's slope over 1 kHz measured); S88_EQ_TRACKS=1 prints each
        // track's)
        const bool ways = true;
        int wBands[3] = {}, wIn3[3] = {};
        double wPer[3][smart::NB] = {}, wPerN[3][smart::NB] = {};
        for (const std::string& f : DEMOS) {
            auto st = fresh();
            st->setSong(readFile(UI + "/songs/" + f));
            Song song = songFromJson(st->song());
            resolveTables(song, st->bank().tables.get());
            resolveSamples(song, st->bank());
            const smart::SongEst est = smart::estimate(song, st->bank(), smart::fitted(), 30);
            std::vector<smart::SongEst> alt;
            if (ways) {
                smart::Calib nt0 = smart::fitted(); nt0.presets = false;
                alt.push_back(smart::estimate(song, st->bank(), nt0, 30));
                smart::Meter meter(st->bank());
                meter.bind(st->song());
                smart::useMeter(&meter);
                alt.push_back(smart::estimate(song, st->bank(), smart::fitted(), 30));
                smart::useMeter(nullptr);
            }
            Engine& e = st->engine();
            const int nt = song.nTracks;
            std::vector<float> L(BLOCK), R(BLOCK);
            std::vector<std::vector<float>> to(32, std::vector<float>(BLOCK)), tl(static_cast<size_t>(nt)), tr(static_cast<size_t>(nt));
            float* outs[32];
            for (int k = 0; k < 32; ++k) outs[k] = to[size_t(k)].data();
            e.process(L.data(), R.data(), outs, BLOCK);
            st->setTransport(1, 0, 0, -1);
            st->command({ Command::Play });
            for (int b = 0; b < int(est.seconds * SR / BLOCK); ++b) {
                e.process(L.data(), R.data(), outs, BLOCK);
                for (int t = 0; t < nt; ++t) { tl[size_t(t)].insert(tl[size_t(t)].end(), to[size_t(2 * t)].begin(), to[size_t(2 * t)].end()); tr[size_t(t)].insert(tr[size_t(t)].end(), to[size_t(2 * t + 1)].begin(), to[size_t(2 * t + 1)].end()); }
            }
            for (int t = 0; t < nt; ++t) {
                const smart::TrackEst& x = est.tracks[size_t(t)];
                if (!x.sounds || meas::loudness(tl[size_t(t)], tr[size_t(t)], SR).integrated < -60) continue;
                double mes[smart::NB], es[smart::NB], sm = 0, se = 0;
                meas::octaveBands(tl[size_t(t)], tr[size_t(t)], SR, smart::BAND0, smart::NB, mes);
                for (int b = 0; b < smart::NB; ++b) { es[b] = x.spec.u[b] * smart::eqBandPower(song.tracks[size_t(t)].eq, b); sm += mes[b]; se += es[b]; }
                double top = -1e9, cm = 0, ce = 0;
                for (int b = 0; b < smart::NB; ++b) { mes[b] = 10 * std::log10(mes[b] / sm + 1e-30); es[b] = 10 * std::log10(es[b] / se + 1e-30); top = std::max(top, mes[b]); }
                for (int b = 0; b < smart::NB; ++b) { cm += std::pow(10.0, mes[b] / 10) * b; ce += std::pow(10.0, es[b] / 10) * b; }
                ++spectra; cent += std::fabs(cm - ce) <= 0.5;
                for (int b = 0; b < smart::NB; ++b) {
                    if (mes[b] < top - 30) continue;
                    const double d = std::max(es[b], top - 40) - mes[b];
                    ++bands; in3 += std::fabs(d) <= 3; perBand[b] += std::fabs(d) <= 3; perBandN[b] += 1;
                }
                if (std::getenv("S88_EQ_TRACKS") && alt.size() == 2) { // (each track: the render's bands, then the model's and the meter's differences)
                    std::printf("     %-18s %-10s", f.c_str(), song.tracks[size_t(t)].name.c_str());
                    for (int b = 0; b < smart::NB; ++b) std::printf(" %6.1f", mes[b]);
                    for (size_t w = 0; w < 2; ++w) { const smart::TrackEst& y = alt[w].tracks[size_t(t)]; double ew[smart::NB], sw = 0;
                        for (int b = 0; b < smart::NB; ++b) { ew[b] = y.spec.u[b] * smart::eqBandPower(song.tracks[size_t(t)].eq, b); sw += ew[b]; }
                        std::printf(" |");
                        for (int b = 0; b < smart::NB; ++b) std::printf(" %+5.1f", mes[b] < top - 30 ? 0.0 : std::max(10 * std::log10(ew[b] / sw + 1e-30), top - 40) - mes[b]); }
                    std::printf(" mode %d\n", song.tracks[size_t(t)].mode);
                }
                for (size_t w = 0; w < alt.size(); ++w) {
                    const smart::TrackEst& y = alt[w].tracks[size_t(t)];
                    double ew[smart::NB], sw = 0;
                    for (int b = 0; b < smart::NB; ++b) { ew[b] = y.spec.u[b] * smart::eqBandPower(song.tracks[size_t(t)].eq, b); sw += ew[b]; }
                    for (int b = 0; b < smart::NB; ++b) {
                        if (mes[b] < top - 30) continue;
                        const double d = std::max(10 * std::log10(ew[b] / sw + 1e-30), top - 40) - mes[b];
                        ++wBands[w]; wIn3[w] += std::fabs(d) <= 3; wPer[w][b] += std::fabs(d) <= 3; wPerN[w][b] += 1;
                    }
                }
            }
        }
        for (int w = 0; ways && w < 2; ++w) {
            std::printf("     %s: %d of %d bands within 3 dB (%.0f%%):", w == 0 ? "the model, no trims" : "with the meter (the screen's)", wIn3[w], wBands[w], wBands[w] ? 100.0 * wIn3[w] / wBands[w] : 0.0);
            for (int b = 0; b < smart::NB; ++b) std::printf(" %s %.0f%%", smart::BAND_NAMES[b], wPerN[w][b] > 0 ? 100 * wPer[w][b] / wPerN[w][b] : 0.0);
            std::printf("\n");
        }
        std::printf("     the demo songs' tracks: %d spectra, %d bands; within 3 dB by band:", spectra, bands);
        for (int b = 0; b < smart::NB; ++b) std::printf(" %s %.0f%%", smart::BAND_NAMES[b], perBandN[b] > 0 ? 100 * perBand[b] / perBandN[b] : 0.0);
        std::printf("\n");
        check(spectra > 40 && in3 >= int(0.55 * bands), "the spectra estimated: " + std::to_string(in3) + " of " + std::to_string(bands) + " bands within 3 dB of the engine's (55% at least; the corpus: build/s88smartcal --eq, 75%)");
        check(cent >= int(0.7 * spectra), "the spectra's centroids within half an octave: " + std::to_string(cent) + " of " + std::to_string(spectra) + " (70% at least)");
        check(wIn3[1] >= int(0.56 * wBands[1]), "with SMART MIX's meter (the screen's: each note's slope over 1 kHz measured): " + std::to_string(wIn3[1]) + " of " + std::to_string(wBands[1]) + " bands within 3 dB (56% at least; the model's alone 54%)");
    }

    // ---- 2. idempotent, 5. restraint, 3. the low end: every demo song and every fixture
    {
        int songs = 0, eqMoves = 0, insMoves = 0, owners12 = 0, ownersN = 0;
        double worstGain = 0;
        std::vector<std::pair<std::string, Json>> cases;
        for (const std::string& f : DEMOS) cases.push_back({ f, Json::object() });
        for (const char* f : FIXTURES) {
            std::string g = f;
            g = g.substr(0, g.size() - 5);
            for (char& c : g) c = c == '-' ? ' ' : char(std::toupper(static_cast<unsigned char>(c)));
            cases.push_back({ std::string("fixture ") + f, withProfile(profiles[g]) });
        }
        for (const auto& kase : cases) {
            const std::string& name = kase.first;
            const Json& opts = kase.second;
            const bool fx = name.rfind("fixture ", 0) == 0;
            const std::string file = fx ? FIX + "/" + name.substr(8) : UI + "/songs/" + name;
            Json doc = Json::parse(readFile(file), &ok);
            auto st = fresh();
            st->setSong(doc);
            const Json r = run(*st, opts);
            ++songs;
            for (const auto& op : r["ops"].items()) {
                const std::string k = kindOf(op);
                if (k == "eq") {
                    ++eqMoves;
                    for (const char* g : { "low", "mid", "high" }) worstGain = std::max(worstGain, std::fabs(eq::gainDb(op["value"][g].num(64))));
                }
                if (k == "inserts") {
                    ++insMoves;
                    const size_t t = size_t(op["path"][size_t(1)].integer());
                    const Json& before = doc["tracks"][t]["inserts"];
                    std::map<std::string, int> was, now;
                    for (const auto& x : before.items()) ++was[x["type"].str("")];
                    for (const auto& x : op["value"].items()) ++now[x["type"].str("")];
                    for (const char* ch : { "DRIVE", "CRUSHER", "TRANCE GATE", "CHOPPER", "FILTER", "AUTOPAN", "FUZZ", "DOUBLER" }) if (now[ch] > was[ch]) check(false, name + ": SMART MIX added a " + ch);
                    check(op["value"].size() <= 3, name + ": three inserts at most");
                }
            }
            // the low end: one or two owners
            const Json& own = r["report"]["eq"]["lowEnd"];
            ++ownersN; owners12 += own.size() >= 1 && own.size() <= 2;
            // a LOW CUT under the track's lowest note
            for (const auto& t : r["report"]["tracks"].items()) for (const auto& m : t["eq"].items()) if (m["what"].str("") == "LOW CUT" && !m["kept"].isNumber()) {
                const double hz = std::atof(m["to"].str("").c_str());
                check(hz >= 40 && hz <= 320, name + " " + t["name"].str("") + ": a LOW CUT at " + m["to"].str(""));
            }
            if (const char* d = std::getenv("S88_EQDUMP")) if (name.find(d) != std::string::npos) std::printf("%s\n", r["report"].dump().c_str());
            // the second run
            Json after = st->song();
            apply(after, r["ops"]);
            auto st2 = fresh();
            st2->setSong(after);
            const Json r2 = run(*st2, opts);
            int again = 0;
            double lv = 0;
            std::string what;
            for (const auto& op : r2["ops"].items()) { const std::string k = kindOf(op); if (k == "eq" || k == "inserts") { ++again; what += " " + k + " " + std::to_string(op["path"][size_t(1)].integer()) + " " + op["value"].dump(); } }
            for (const auto& t : r2["report"]["tracks"].items()) lv = std::max(lv, std::fabs(t["moved"].num(0)));
            check(again == 0 && lv < 0.2, name + ": a second run changes nothing (" + std::to_string(again) + " EQ or insert ops" + what.substr(0, 300) + ", levels " + std::to_string(lv) + " dB)");
        }
        std::printf("     %d songs: %d EQ moves, %d tracks' inserts set; the largest gain %.1f dB\n", songs, eqMoves, insMoves, worstGain);
        check(eqMoves > 2 * songs, "SMART MIX moves the EQ (" + std::to_string(eqMoves) + " strips over " + std::to_string(songs) + " songs)");
        check(worstGain <= 6.05, "no EQ band past 6 dB (" + std::to_string(worstGain) + ")");
        check(owners12 == ownersN, "the low end owned by one or two parts in every song (" + std::to_string(owners12) + " of " + std::to_string(ownersN) + ")");
    }

    // ---- 4. the genres differ: one song under four leans
    {
        // (its strips flat and its inserts gone first: each lean from nothing)
        Json doc = Json::parse(readFile(FIX + "/dub.json"), &ok);
        for (size_t t = 0; t < doc["tracks"].size(); ++t) { Json& tj = doc.find("tracks")->at(t); Json flat = Json::object(); flat.set("on", 1); tj.set("eq", flat); tj.set("inserts", Json::array()); }
        std::map<std::string, Json> rep, after;
        for (const char* g : { "DUB", "ACID HOUSE", "JAZZ", "POST-ROCK" }) { auto st = fresh(); st->setSong(doc); rep[g] = run(*st, withProfile(profiles[g])); after[g] = st->song(); apply(after[g], rep[g]["ops"]); }
        auto gainOf = [&](const char* g, const char* role, const char* band) {
            for (const auto& t : rep[g]["report"]["tracks"].items()) if (t["role"].str("") == role) return eq::gainDb(after[g]["tracks"][size_t(t["t"].integer())]["eq"][band].num(64));
            return 0.0;
        };
        auto total = [&](const char* g) { double s = 0; for (const auto& t : rep[g]["report"]["tracks"].items()) for (const char* w : { "LOW", "MID", "HIGH" }) s += std::fabs(moveDb(t, w)); return s; };
        const double dubBass = gainOf("DUB", "BASS", "low"), houseBass = gainOf("ACID HOUSE", "BASS", "low");
        const double dubHats = gainOf("DUB", "DRUMS", "high"), houseHats = gainOf("ACID HOUSE", "DRUMS", "high");
        std::printf("     one song four ways (flat to begin with): the bass's low shelf DUB %+.1f, HOUSE %+.1f; the drums' high shelf DUB %+.1f, HOUSE %+.1f; all moves DUB %.1f, HOUSE %.1f, JAZZ %.1f, POST-ROCK %.1f dB\n",
                    dubBass, houseBass, dubHats, houseHats, total("DUB"), total("ACID HOUSE"), total("JAZZ"), total("POST-ROCK"));
        check(dubBass > houseBass + 1, "DUB's bass deeper than HOUSE's");
        check(houseHats > dubHats + 1, "HOUSE's hats brighter than DUB's");
        check(total("JAZZ") < total("ACID HOUSE"), "JAZZ nearly flat: smaller moves than HOUSE's");
        check(rep["DUB"]["report"]["eq"]["under60"].str("") != rep["ACID HOUSE"]["report"]["eq"]["under60"].str("") || rep["DUB"]["report"]["eq"]["under60"].str("").empty(), "under 60 Hz: DUB's bass, HOUSE's kick");
        // BAND's builds start their strips from the genre's lean: their EQs differ by genre
        auto eqs = [&](const char* f) { std::string s; Json d = Json::parse(readFile(FIX + "/" + f), &ok); for (const auto& t : d["tracks"].items()) s += t["eq"].dump(); return s; };
        check(eqs("dub.json") != eqs("acid-house.json") && eqs("acid-house.json") != eqs("jazz.json") && eqs("jazz.json") != eqs("post-rock.json"), "BAND's builds of DUB, ACID HOUSE, JAZZ and POST-ROCK have EQs of their own");
        // a chant's voices get air
        Json greg = Json::parse(readFile(FIX + "/gregorian.json"), &ok);
        auto st = fresh(); st->setSong(greg);
        const Json r = run(*st, withProfile(profiles["GREGORIAN"]));
        bool air = false;
        Json chant = st->song();
        apply(chant, r["ops"]);
        for (const auto& t : chant["tracks"].items()) for (const auto& op : t["patch"]["ops"].items()) if (op["type"].str("") == "VOICE" && t["eq"]["high"].num(64) > 64.5) air = true;
        check(air, "a chant's voices with air");
    }

    // ---- 5. the dynamics: a part that swings gets a COMPRESSOR where the genre allows it, set from its level
    {
        Json doc = Json::parse(readFile(FIX + "/dub.json"), &ok);
        // the bass made uneven: every other note at velocity 20 (its patch's velocity sensitivity at full)
        int bt = -1;
        for (size_t t = 0; t < doc["tracks"].size(); ++t) if (doc["tracks"][t]["name"].str("") == "BASS" || (bt < 0 && doc["tracks"][t]["mode"].integer(0) == 1)) bt = int(t);
        Json& tr = doc.find("tracks")->at(size_t(bt));
        Json ins = Json::array();
        tr.set("inserts", ins);
        if (Json* P = tr.find("patch")) if (Json* ops = P->find("ops")) for (size_t k = 0; k < ops->size(); ++k) ops->at(k).set("vel", 100);
        if (Json* pats = tr.find("patterns")) for (size_t p = 0; p < pats->size(); ++p) if (Json* notes = pats->at(p).find("notes")) for (size_t i = 0; i < notes->size(); ++i) notes->at(i).set("v", i % 2 ? 20 : 127);
        auto st = fresh(); st->setSong(doc);
        const Json r = run(*st, withProfile(profiles["DUB"]));
        bool added = false;
        for (const auto& op : r["ops"].items()) if (kindOf(op) == "inserts" && op["path"][size_t(1)].integer() == bt) for (const auto& x : op["value"].items()) added |= x["type"].str("") == "COMPRESSOR";
        std::string why;
        for (const auto& x : r["report"]["tracks"][size_t(bt)]["inserts"].items()) why += x["why"].str("") + "; ";
        check(added, "an uneven bass gets a COMPRESSOR (" + why + ")");
        Json noAdd = profiles["DUB"];
        Json dyn = noAdd["dyn"]; dyn.set("add", Json::object()); noAdd.set("dyn", dyn);
        auto st2 = fresh(); st2->setSong(doc);
        const Json r2 = run(*st2, withProfile(noAdd));
        bool added2 = false;
        for (const auto& op : r2["ops"].items()) if (kindOf(op) == "inserts" && op["path"][size_t(1)].integer() == bt) added2 = true;
        check(!added2, "and none where the genre does not allow it");
        // its threshold: under the bass's loud beats (the detector's level), so it works; its release from the notes
        Json after = st->song(); apply(after, r["ops"]);
        auto st3 = fresh(); st3->setSong(after);
        const Json r3 = run(*st3, withProfile(profiles["DUB"]));
        int again = 0;
        for (const auto& op : r3["ops"].items()) again += kindOf(op) == "inserts";
        check(again == 0, "and not twice");
    }

    // ---- 6. quick: the demo song with the most tracks
    {
        std::string big;
        size_t most = 0;
        for (const auto& f : DEMOS) { const Json sj = Json::parse(readFile(UI + "/songs/" + f), &ok); if (sj["tracks"].size() > most) { most = sj["tracks"].size(); big = f; } }
        auto st = fresh();
        st->setSong(readFile(UI + "/songs/" + big));
        run(*st);
        const auto t0 = std::chrono::steady_clock::now();
        const Json r = run(*st);
        const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
        check(ms < 50, "SMART MIX with its EQ and dynamics on " + big + " (" + std::to_string(most) + " tracks): " + std::to_string(ms) + " ms (under 50)");
        const Json r2 = run(*st);
        check(r.dump() == r2.dump(), "deterministic: twice, the same answer");
    }
    if (failures) std::printf("FAIL: %d failure(s)\n", failures); else std::printf("PASS\n");
    return failures ? 1 : 0;
}
