// SMART MIX's calibration against the engine (a tool: it renders; SMART MIX never does). docs/STELLATE88.md 17.2.
//   node tools/smartcal_corpus.js DIR        the corpus: BAND builds, the demo songs, MORE LIKE moves, laned builds
//                                            (DIR/songs, DIR/corpus.json)
//   build/s88smartcal DIR [ui] [--jobs N]    every song played (its first 60 s), each track's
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
//   --eq [--write-eq]                        the spectra (SmartEq.h, docs/STELLATE88.md 17.3): each track's power in nine
//                                            octave bands, measured from the renders (an FFT), against the estimate's,
//                                            by band; the factory sounds held alone the same. --write-eq fits each sound
//                                            kind's and drum model's band corrections on the factory sounds, the median
//                                            mix and the roles' brightness on the corpus (SmartEqFit.h)
//   --fit-fx [--write-fx]                    the DSP-88 chain's three (17.4: FUZZ's output, DOUBLER's gain, the side's
//                                            share WIDTH scales) fitted alone, one at a time over its range, for the
//                                            share of the tracks within 2 LU on the half fitted on (the rest held as
//                                            SmartMixFit.h has them); --write-fx rewrites SmartMixFit.h with them
//                                            (SmartMixPresets.h untouched)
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
// the power in the nine octave bands of a stereo signal (tests/Loudness.h: an FFT of 131072 points through a
// Blackman-Harris window), the bands' edges SMART MIX's (SmartEq.h)
void octaves(const std::vector<float>& L, const std::vector<float>& R, double* out) { meas::octaveBands(L, R, SR, smart::BAND0, smart::NB, out); }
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
struct Case { std::string file, kind, genre; Song song; std::vector<double> measured; bool train; double master = -70; };
struct PresetCase { std::string name; Patch patch; int note; double measured; bool pad; };

// ---------------------------------------------------------------- the spectra (SmartEq.h): --eq, --write-eq
// a spectrum's bands as dB against its total
void normDb(const double* p, double* out) {
    double s = 0;
    for (int b = 0; b < smart::NB; ++b) s += std::max(0.0, p[b]);
    for (int b = 0; b < smart::NB; ++b) out[b] = 10 * std::log10(std::max(1e-30, p[b]) / std::max(1e-30, s));
}
struct BandStats {
    std::vector<double> d[smart::NB];
    std::vector<double> cent; // the centroid's error, octaves
    void add(const double* est0, const double* mes0) { // (dB against their totals, each floored 40 dB under the measured
        // top; a band 30 dB under it left out of the bands' errors)
        double top = -1e9;
        for (int b = 0; b < smart::NB; ++b) top = std::max(top, mes0[b]);
        double est[smart::NB], mes[smart::NB];
        for (int b = 0; b < smart::NB; ++b) { est[b] = std::max(est0[b], top - 40); mes[b] = std::max(mes0[b], top - 40); }
        double ce = 0, cm = 0, se = 0, sm = 0;
        for (int b = 0; b < smart::NB; ++b) {
            if (mes[b] >= top - 30) d[b].push_back(est[b] - mes[b]);
            const double pe = std::pow(10.0, est[b] / 10), pm = std::pow(10.0, mes[b] / 10);
            ce += pe * b; se += pe; cm += pm * b; sm += pm;
        }
        cent.push_back(ce / std::max(1e-30, se) - cm / std::max(1e-30, sm));
    }
    int n() const { return int(cent.size()); }
    double within3() const { int a = 0, k = 0; for (const auto& v : d) for (double x : v) { ++k; a += std::fabs(x) <= 3; } return 100.0 * a / std::max(1, k); }
    double rms() const { double q = 0; int k = 0; for (const auto& v : d) for (double x : v) { ++k; q += x * x; } return std::sqrt(q / std::max(1, k)); }
    double centWithin() const { return 100.0 * double(std::count_if(cent.begin(), cent.end(), [](double x) { return std::fabs(x) <= 1.0 / 3; })) / std::max(1, n()); }
    void print(const char* title) const {
        std::printf("\n%s: %d spectra; the bands within 3 dB: %.1f%% (rms %.2f dB); the centroid within a third of an octave: %.0f%%\n", title, n(), within3(), rms(), centWithin());
        std::printf("  %-6s %5s %7s %7s %7s\n", "band", "n", "mean", "rms", "<=3dB");
        for (int b = 0; b < smart::NB; ++b) {
            double m = 0, q = 0; int in = 0;
            for (double x : d[b]) { m += x; q += x * x; in += std::fabs(x) <= 3; }
            const double k = double(std::max<size_t>(1, d[b].size()));
            std::printf("  %-6s %5zu %+7.2f %7.2f %6.0f%%\n", smart::BAND_NAMES[b], d[b].size(), m / k, std::sqrt(q / k), 100.0 * in / k);
        }
    }
};
// a patch's kind for its correction: the loudest carrier's operator type (a pad of drums: its drum model, -1 - model)
int soundKind(const Patch& P) {
    const Algo& A = ALGOS[std::clamp(P.algo, 0, numAlgos - 1)];
    int best = -1;
    for (int k = 0; k < numOps; ++k) if (P.ops[size_t(k)].type != OP_OFF && A.out[k] && (best < 0 || P.ops[size_t(k)].level > P.ops[size_t(best)].level)) best = k;
    if (best < 0) return 0;
    const Op& o = P.ops[size_t(best)];
    return o.type == OP_DRUM ? -1 - o.wave : o.type;
}
int eqFit(std::vector<Case>& cases, std::vector<PresetCase>& pcs, std::map<std::string, double>& cache, const Bank& bank, bool write, int jobs) {
    smart::EqCalib cal = smart::eqFitted();
    smart::useEqCalib(&cal);
    const int NB = smart::NB;
    // the factory sounds: measured, and what kind each is
    struct PR { const PresetCase* pc; double mes[smart::NB]; int kind; };
    std::vector<PR> prs;
    for (const auto& x : pcs) {
        if (x.measured < -60 || !cache.count(x.name + " r0")) continue;
        PR r { &x, {}, soundKind(x.patch) };
        double raw[smart::NB];
        for (int b = 0; b < NB; ++b) raw[b] = std::pow(10.0, cache[x.name + " r" + std::to_string(b)] / 10);
        normDb(raw, r.mes);
        prs.push_back(r);
    }
    auto presetStats = [&](BandStats& st, std::vector<std::array<double, smart::NB>>* res) {
        if (res) res->assign(prs.size(), {});
        for (size_t i = 0; i < prs.size(); ++i) {
            const smart::Shape sh = smart::patchSpectrum(prs[i].pc->patch, bank, prs[i].pc->note);
            double e[smart::NB];
            normDb(sh.u, e);
            st.add(e, prs[i].mes);
            if (std::getenv("S88_EQDIAG")) { std::printf("%-28s k%3d note %3d est", prs[i].pc->name.c_str(), prs[i].kind, prs[i].pc->note); for (int b = 0; b < NB; ++b) std::printf(" %6.1f", std::max(-99.0, e[b])); std::printf("\n%-42s mes", ""); for (int b = 0; b < NB; ++b) std::printf(" %6.1f", prs[i].mes[b]); std::printf("\n"); }
            if (res) { double top = -1e9; for (int b = 0; b < NB; ++b) top = std::max(top, prs[i].mes[b]); for (int b = 0; b < NB; ++b) (*res)[i][size_t(b)] = std::max(e[b], top - 40) - prs[i].mes[b]; }
        }
    };
    // the corpus: every sounding track's bands at its strip (after its EQ) against the render's
    // which: 0 every song, 1 the half fitted on, 2 the other; res: each pitched track's residual by its kind and band
    auto corpusStats = [&](BandStats& all, std::map<std::string, BandStats>* byKind, int which = 0, std::map<int, std::array<std::vector<double>, smart::NB>>* res = nullptr) {
        std::vector<std::vector<std::array<double, smart::NB>>> est(cases.size());
        std::atomic<size_t> nx { 0 };
        auto w = [&] {
            for (size_t i; (i = nx++) < cases.size();) {
                if ((which == 1 && !cases[i].train) || (which == 2 && cases[i].train)) continue;
                const smart::SongEst se = smart::estimate(cases[i].song, bank, smart::fitted(), WINDOW);
                for (int t = 0; t < cases[i].song.nTracks; ++t) {
                    std::array<double, smart::NB> a {};
                    for (int b = 0; b < NB; ++b) a[size_t(b)] = se.tracks[size_t(t)].sounds ? se.tracks[size_t(t)].spec.u[b] * smart::eqBandPower(cases[i].song.tracks[size_t(t)].eq, b) : -1;
                    est[i].push_back(a);
                }
            }
        };
        std::vector<std::thread> ts;
        for (int j = 0; j < jobs; ++j) ts.emplace_back(w);
        for (auto& x : ts) x.join();
        for (size_t i = 0; i < cases.size(); ++i) for (int t = 0; t < int(est[i].size()); ++t) {
            const std::string k = cases[i].file + " " + std::to_string(t);
            if (cases[i].measured[size_t(t)] < -60 || !cache.count(k + " r0") || est[i][size_t(t)][0] < 0) continue;
            double raw[smart::NB], mes[smart::NB], e[smart::NB];
            for (int b = 0; b < NB; ++b) raw[b] = std::pow(10.0, cache[k + " r" + std::to_string(b)] / 10);
            normDb(raw, mes);
            normDb(est[i][size_t(t)].data(), e);
            all.add(e, mes);
            if (byKind) (*byKind)[kindOf(cases[i].song.tracks[size_t(t)])].add(e, mes);
            const Track& tk = cases[i].song.tracks[size_t(t)];
            if (res) {
                const int kind = tk.mode == MODE_DRUMS ? (kindOf(tk) == "KIT SAMPLE" ? 100 : -1) : soundKind(tk.patch); // (100: a sampled kit)
                double top = -1e9;
                for (int b = 0; b < NB; ++b) top = std::max(top, mes[b]);
                for (int b = 0; b < NB; ++b) if (mes[b] >= top - 30 && kind > 0) (*res)[kind][size_t(b)].push_back(std::clamp(std::max(e[b], top - 40) - mes[b], -15.0, 15.0));
            }
        }
    };
    { BandStats p0; presetStats(p0, nullptr); p0.print("the factory sounds held alone, the model before fitting"); }
    { BandStats c0; corpusStats(c0, nullptr); c0.print("the corpus's tracks, the model before fitting"); }
    if (write) {
        // each kind's (and drum model's) correction per band: the median of what is left, a few rounds (the corrections
        // move each spectrum's total); then the resonance's Q and the drive's brightening by a search
        auto err = [&] { BandStats st; presetStats(st, nullptr); return st.rms(); };
        for (int round = 0; round < 6; ++round) {
            BandStats st;
            std::vector<std::array<double, smart::NB>> res;
            presetStats(st, &res);
            std::map<int, std::array<std::vector<double>, smart::NB>> by;
            for (size_t i = 0; i < prs.size(); ++i) {
                double top = -1e9;
                for (int b = 0; b < NB; ++b) top = std::max(top, prs[i].mes[b]);
                for (int b = 0; b < NB; ++b) if (prs[i].mes[b] >= top - 30) by[prs[i].kind][size_t(b)].push_back(std::clamp(res[i][size_t(b)], -15.0, 15.0));
            }
            for (auto& [kind, arr] : by) for (int b = 0; b < NB; ++b) {
                if (arr[size_t(b)].size() < 3) continue;
                std::vector<double> v = arr[size_t(b)];
                std::sort(v.begin(), v.end());
                const double med = v[v.size() / 2];
                float& c = kind < 0 ? cal.drum[-1 - kind][b] : cal.kind[kind][b];
                c = float(std::clamp(double(c) - 0.8 * med, -10.0, 10.0));
            }
            for (float rq : { 0.6f, 0.8f, 1.0f, 1.2f }) { const float o = cal.resQ; const double e0 = err(); cal.resQ = rq; if (err() >= e0) cal.resQ = o; }
            for (float dv : { 0.0f, 0.5f, 1.0f, 1.5f, 2.0f }) { const float o = cal.drive; const double e0 = err(); cal.drive = dv; if (err() >= e0) cal.drive = o; }
            std::fprintf(stderr, "  round %d: the factory sounds' bands rms %.2f dB\n", round, err());
        }
        // then each kind's correction by how the songs play it (their notes, inserts, filters' lanes): the half of the
        // corpus fitted on, the rest the check
        for (int round = 0; round < 4; ++round) {
            BandStats st;
            std::map<int, std::array<std::vector<double>, smart::NB>> res;
            corpusStats(st, nullptr, 1, &res);
            for (auto& [kind, arr] : res) for (int b = 0; b < NB; ++b) {
                if (arr[size_t(b)].size() < 8) continue;
                std::vector<double> v = arr[size_t(b)];
                std::sort(v.begin(), v.end());
                float& c = kind == 100 ? cal.kit[b] : cal.kind[kind][b];
                c = float(std::clamp(double(c) - 0.7 * v[v.size() / 2], -12.0, 12.0));
            }
            std::fprintf(stderr, "  the songs, round %d: %.1f%% of the bands within 3 dB (the half fitted on)\n", round, st.within3());
        }
        // the median mix (the corpus's BAND builds, each track at its role's place) and each role's brightness and presence
        const double tgt[ROLE_COUNT] = { -7, 0, -2, -2.5, -1, -5.5, -4.5, -7 };
        std::vector<double> mix[smart::NB], br[8], pr[8];
        for (const Case& c : cases) {
            const smart::SongEst se = smart::estimate(c.song, bank, smart::fitted(), WINDOW);
            double S[smart::NB] = {};
            for (int t = 0; t < c.song.nTracks; ++t) {
                const smart::TrackEst& x = se.tracks[size_t(t)];
                const double sk = x.spec.sumK();
                if (!x.sounds || c.song.tracks[size_t(t)].mute || sk <= 0) continue;
                double N[smart::NB];
                for (int b = 0; b < NB; ++b) { N[b] = x.spec.u[b] / sk * std::pow(10.0, tgt[x.role] / 10); S[b] += N[b] * x.activity; }
                const int r = std::clamp(x.role, 0, 7);
                br[r].push_back(10 * std::log10((N[7] + N[8] + 1e-30) / (N[5] + N[6] + 1e-30)));
                pr[r].push_back(10 * std::log10((N[6] + 1e-30) / ((N[4] + N[5]) / 2 + 1e-30)));
            }
            if (c.kind != "band") continue;
            double mean = 0;
            for (int b = 2; b <= 8; ++b) mean += 10 * std::log10(S[b] + 1e-30) / 7;
            for (int b = 0; b < NB; ++b) mix[b].push_back(10 * std::log10(S[b] + 1e-30) - mean);
        }
        auto med = [](std::vector<double> v) { if (v.empty()) return 0.0; std::sort(v.begin(), v.end()); return v[v.size() / 2]; };
        for (int b = 0; b < NB; ++b) cal.mixRef[b] = float(med(mix[b]));
        for (int r = 0; r < 8; ++r) { cal.bright[r] = float(med(br[r])); cal.presence[r] = float(med(pr[r])); }
        BandStats p1; presetStats(p1, nullptr); p1.print("the factory sounds held alone, fitted");
    }
    BandStats c1, cTest;
    std::map<std::string, BandStats> byKind;
    corpusStats(c1, &byKind);
    corpusStats(cTest, nullptr, 2);
    c1.print(write ? "the corpus's tracks, fitted" : "the corpus's tracks");
    cTest.print("the half of the corpus not fitted on");
    std::printf("\n  by the sound's kind: the bands within 3 dB\n");
    for (const auto& [k, st] : byKind) std::printf("  %-22s %5d %6.1f%%  (rms %.2f)\n", k.c_str(), st.n(), st.within3(), st.rms());
    if (write) {
        std::ofstream f("src/stellate88/SmartEqFit.h");
        auto arr = [&](const float* a, int nn) { std::string s = "{ "; for (int i = 0; i < nn; ++i) { char b[32]; std::snprintf(b, sizeof b, "%.2ff%s", double(a[i]), i + 1 < nn ? ", " : " "); s += b; } return s + "}"; };
        char head[256];
        std::snprintf(head, sizeof head, "the corpus's tracks: %.1f%% of their bands within 3 dB of the renders (rms %.2f dB)", c1.within3(), c1.rms());
        f << "// SMART MIX's spectral constants (SmartEq.h). Written by tools/smartmix_cal.cpp (build/s88smartcal DIR --write-eq): do\n"
          << "// not edit by hand. Fitted on the factory sounds held alone; " << head << ".\n"
          << "#pragma once\n#include \"SmartEq.h\"\n\nnamespace s88 {\nnamespace smart {\nnamespace eqfit {\ninline EqCalib make() {\n    EqCalib c;\n";
        char b[64];
        std::snprintf(b, sizeof b, "    c.resQ = %.2ff; c.drive = %.2ff;\n", double(cal.resQ), double(cal.drive));
        f << b;
        for (int k = 0; k < OP_TYPE_COUNT; ++k) { bool any = false; for (int q = 0; q < NB; ++q) any |= cal.kind[k][q] != 0; if (!any) continue;
            f << "    { const float v[NB] = " << arr(cal.kind[k], NB) << "; for (int b = 0; b < NB; ++b) c.kind[" << k << "][b] = v[b]; } // " << OPN[k] << "\n"; }
        for (int k = 0; k < DR_COUNT; ++k) { bool any = false; for (int q = 0; q < NB; ++q) any |= cal.drum[k][q] != 0; if (!any) continue;
            f << "    { const float v[NB] = " << arr(cal.drum[k], NB) << "; for (int b = 0; b < NB; ++b) c.drum[" << k << "][b] = v[b]; } // " << DRN[k] << "\n"; }
        f << "    { const float v[NB] = " << arr(cal.kit, NB) << "; for (int b = 0; b < NB; ++b) c.kit[b] = v[b]; } // a kit as songs play it\n";
        f << "    { const float v[NB] = " << arr(cal.mixRef, NB) << "; for (int b = 0; b < NB; ++b) c.mixRef[b] = v[b]; } // the median mix\n";
        f << "    { const float v[8] = " << arr(cal.bright, 8) << "; for (int r = 0; r < 8; ++r) c.bright[r] = v[r]; } // by role: 4-16 kHz against 1-4 kHz\n";
        f << "    { const float v[8] = " << arr(cal.presence, 8) << "; for (int r = 0; r < 8; ++r) c.presence[r] = v[r]; } // by role: 2-4 kHz against 0.5-2 kHz\n";
        f << "    return c;\n}\n} // namespace eqfit\n} // namespace smart\n} // namespace s88\n";
        std::printf("wrote src/stellate88/SmartEqFit.h\n");
    }
    smart::useEqCalib(nullptr);
    return 0;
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
        resolveTables(song, st->bank().tables.get());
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
        resolveTables(song, st->bank().tables.get());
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
        resolveTables(song, st->bank().tables.get());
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
            { std::lock_guard<std::mutex> l(mu); if (cache.count(file + " 0") && cache.count(file + " M") && cache.count(file + " 0 r0")) continue; }
            auto st = fresh();
            st->setSong(readFile(dir + "/songs/" + file));
            Song song = songFromJson(st->song());
            resolveTables(song, st->bank().tables.get());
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
            for (int t = 0; t < nt; ++t) { double ob[smart::NB]; octaves(tl[size_t(t)], tr[size_t(t)], ob); for (int b = 0; b < smart::NB; ++b) cache[file + " " + std::to_string(t) + " r" + std::to_string(b)] = 10 * std::log10(ob[b] + 1e-20); }
            if (nt == 0) cache[file + " 0 r0"] = -200;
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
    std::vector<Case> cases;
    auto st = fresh();
    for (const auto& c : corpus.items()) {
        const std::string file = c["file"].str("");
        st->setSong(readFile(dir + "/songs/" + file));
        Case k { file, c["kind"].str(""), c["genre"].str(""), songFromJson(st->song()), {}, false };
        resolveTables(k.song, st->bank().tables.get());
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
    bool fit = false, write = false, trimsOnly = false, eqMode = false, writeEq = false, fitFx = false, writeFx = false;
    for (int i = 2; i < argc; ++i) {
        if (std::strcmp(argv[i], "--fit") == 0) fit = true;
        if (std::strcmp(argv[i], "--write") == 0) write = fit = true;
        if (std::strcmp(argv[i], "--trims") == 0) write = fit = trimsOnly = true;
        if (std::strcmp(argv[i], "--eq") == 0) eqMode = true;
        if (std::strcmp(argv[i], "--write-eq") == 0) writeEq = eqMode = true;
        if (std::strcmp(argv[i], "--fit-fx") == 0) fitFx = true;
        if (std::strcmp(argv[i], "--write-fx") == 0) writeFx = fitFx = true;
    }
    // ---------------------------------------------------------------- the factory sounds
    // every patch held at C1, C2, C3 and C4 (velocity 100, 1.2 s, the loudest 400 ms, as the leveller measures a preset);
    // every kit's pads hit at their own note. The model's constants (the operator kinds, waves, drum models) are fitted on
    // them with the trims off (so a sound of the player's own is as near as the model gets); then each sound's trim is
    // what is left (SmartMixPresets.h)
    std::vector<PresetCase> pcs;
    std::vector<smart::PresetTrim> trims;
    if (fit || eqMode) {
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
                resolveTables(parsed, bank.tables.get());
                resolveSamples(parsed, bank);
                const std::string nm = item["name"].str("?");
                if (kit) for (int p = 0; p < 8 && p < int(parsed.tracks[0].kit.size()); ++p) {
                    const std::string key = "K " + nm + " " + std::to_string(p);
                    pcs.push_back({ parsed.tracks[0].kit[size_t(p)].name, parsed.tracks[0].kit[size_t(p)], parsed.tracks[0].kit[size_t(p)].note, 0, true });
                    if (!cache.count(key) || !cache.count(key + " r0")) todo.push_back({ key, song, p, 0.4, 0.6 }); // (a kit plays pad note mod 8)
                    pcs.back().name = key;
                }
                else for (int n : { 36, 48, 60, 72 }) {
                    const std::string key = "P " + nm + " " + std::to_string(n);
                    pcs.push_back({ key, parsed.tracks[0].patch, n, 0, false });
                    if (!cache.count(key) || !cache.count(key + " r0")) todo.push_back({ key, song, n, 1.2, 1.6 });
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
                double ob[smart::NB];
                octaves(ml, mr, ob);
                std::lock_guard<std::mutex> l(mu);
                cache[todo[i].key] = v;
                for (int b = 0; b < smart::NB; ++b) cache[todo[i].key + " r" + std::to_string(b)] = 10 * std::log10(ob[b] + 1e-20);
            }
        };
        { std::vector<std::thread> ts; for (int j = 0; j < jobs; ++j) ts.emplace_back(w); for (auto& x : ts) x.join(); }
        { std::ofstream f(dir + "/measured.txt"); for (const auto& [k, v] : cache) f << std::quoted(k) << ' ' << v << '\n'; }
        for (auto& x : pcs) x.measured = cache[x.name];
    }
    if (eqMode) return eqFit(cases, pcs, cache, bank, writeEq, jobs);
    if (fit) {
        smart::Calib raw = cal;
        raw.presets = false;
        auto patchErr = [&](const smart::Calib& k) {
            double e = 0; int n = 0;
            for (const auto& x : pcs) { if (x.measured < -60) continue; const double d = smart::patchLoudness(x.patch, bank, x.note, k) - x.measured; e += d * d; ++n; }
            return std::sqrt(e / std::max(1, n));
        };
        // a wave fitted on a sound or two runs off (nothing else pulls it back, and that sound's trim takes the rest): a wave
        // fewer than three factory sounds play stays out of the fit, its value held within 3 dB of the median of those fitted
        std::vector<std::set<std::string>> waveUsers{ size_t(W_COUNT) };
        for (const auto& x : pcs) for (const Op& o : x.patch.ops) if (o.type == OP_OSC) waveUsers[size_t(std::clamp(o.wave, 0, W_COUNT - 1))].insert(x.patch.name);
        auto sparse = [&](int i) { return waveUsers[size_t(i)].size() < 3; };
        std::vector<float*> kp;
        for (int i = 0; i < W_COUNT; ++i) if (!sparse(i)) kp.push_back(&raw.osc[size_t(i)]);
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
        if (!trimsOnly) {
            std::vector<float> fitted;
            for (int i = 0; i < W_COUNT; ++i) if (!sparse(i)) fitted.push_back(raw.osc[size_t(i)]);
            std::sort(fitted.begin(), fitted.end());
            const float mid = fitted.empty() ? -10.f : std::round(fitted[fitted.size() / 2] * 20) / 20;
            int n = 0;
            for (int i = 0; i < W_COUNT; ++i) if (sparse(i)) { const float o = raw.osc[size_t(i)]; raw.osc[size_t(i)] = std::clamp(o, mid - 3, mid + 3); n += o != raw.osc[size_t(i)]; }
            best = patchErr(raw);
            std::printf("the waves fewer than three factory sounds play: within 3 dB of the median (%.2f dB), %d moved\n", double(mid), n);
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
        ps.push_back(&cal.crestK); ps.push_back(&cal.crestP); ps.push_back(&cal.knee); ps.push_back(&cal.trA); ps.push_back(&cal.trS); ps.push_back(&cal.compDet); ps.push_back(&cal.compDetK);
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
    if (fitFx) {
        // the chain's three (17.4), alone: the share of the tracks within 2 LU on the half fitted on (the tracks with a
        // FUZZ, a DOUBLER or a WIDTH off 100 are few; a Huber loss over all of them hardly sees them), each over its range
        // in turn, twice; a tie keeps the one nearer the arithmetic's (what SmartMixFit.h has)
        auto share = [&](const smart::Calib& k, int which) {
            std::vector<std::vector<double>> e;
            errors(k, which, &e);
            int n = 0, i2 = 0;
            for (size_t i = 0; i < cases.size(); ++i) for (size_t t = 0; t < e[i].size(); ++t) {
                if (e[i][t] <= -99) continue;
                ++n; i2 += std::fabs(e[i][t] - cases[i].measured[t]) <= 2;
            }
            return std::make_pair(i2, n);
        };
        const auto b0 = share(cal, 1), t0 = share(cal, 2);
        smart::Calib best = cal;
        int bestIn = b0.first;
        struct Axis { float smart::Calib::*p; float lo, hi, step, scale; };
        const Axis axes[] = { { &smart::Calib::fuzzDb, -12, 0, 1, 6 }, { &smart::Calib::doublerDb, 0.5f, 3, 0.2f, 1.9f }, { &smart::Calib::side, 0, 0.8f, 0.1f, 0.3f } };
        for (int round = 0; round < 2; ++round)
            for (const Axis& a : axes)
                for (float v = a.lo; v <= a.hi + a.step / 2; v += a.step) {
                    smart::Calib k = best;
                    k.*a.p = v;
                    const int in = share(k, 1).first;
                    if (in > bestIn || (in == bestIn && std::fabs(v - cal.*a.p) < std::fabs(best.*a.p - cal.*a.p))) { bestIn = in; best = k; }
                }
        const auto t1 = share(best, 2);
        std::printf("the chain's three: FUZZ %.2f -> %.2f dB, DOUBLER %.2f -> %.2f dB, the side %.2f -> %.2f\n", double(cal.fuzzDb), double(best.fuzzDb),
                    double(cal.doublerDb), double(best.doublerDb), double(cal.side), double(best.side));
        std::printf("  the half fitted on: %d -> %d of %d within 2 LU; the other half: %d -> %d of %d\n", b0.first, bestIn, b0.second, t0.first, t1.first, t0.second);
        cal.fuzzDb = best.fuzzDb; cal.doublerDb = best.doublerDb; cal.side = best.side;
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
    if ((write && !trimsOnly) || writeFx) { // (--trims: SmartMixFit.h untouched)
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
          << "    c.crestK = " << num(cal.crestK) << "; c.crestP = " << num(cal.crestP) << "; c.knee = " << num(cal.knee) << "; c.trA = " << num(cal.trA) << "; c.trS = " << num(cal.trS) << "; c.compDet = " << num(cal.compDet) << "; c.compDetK = " << num(cal.compDetK) << ";\n"
          << "    const float crest[ROLE_COUNT] = " << arr(cal.crest, ROLE_COUNT) << ";\n    for (int i = 0; i < ROLE_COUNT; ++i) c.crest[i] = crest[i];\n"
          << "    c.fuzzDb = " << num(cal.fuzzDb) << "; c.doublerDb = " << num(cal.doublerDb) << "; c.side = " << num(cal.side) << ";\n"
          << "    return c;\n}\n} // namespace fit\n} // namespace smart\n} // namespace s88\n";
        std::printf("wrote src/stellate88/SmartMixFit.h\n");
    }
    if (write) {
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
