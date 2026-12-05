// Pitch, measured through the engine (a tool, not a test; the tests are in tests/s88sound.cpp): how steady a held
// note is, how wide its vibrato, how long a note takes to arrive (glide), for every factory patch and every pitched
// track of a song. Paul: "The viola in taqsim is just endless pitch wobble. Everything sounds drunk."
//
//   build/s88pitch patches [ui] [name filter]   each patch alone (no sends, the master out of the way):
//       held     one note for 2 s (C4; C2 for a bass): its offset from the note (cents, median after 150 ms), its
//                wobble (half the 5-95% range over 0.6-2 s: a vibrato's depth) and its drift (first half vs second)
//       legato   a MONO line, the second note (a third up) overlapping the first: ms until it is within 20 cents of
//                the third (5% of the interval), against the patch's glide
//       detached the same with a gap: ms to arrive (no glide asked for: one or two frames)
//   build/s88pitch song <song.json> [seconds] [ui]   each pitched track's own output (tests/Pitch.h's line()):
//       off% (frames more than 20 cents from a note), the 95th percentile distance, wobble per held note (median and
//       90th percentile), arrival per note (median, 90th percentile)
#include "../src/stellate88/Studio.h"
#include "../tests/Pitch.h"
#include "../tests/Loudness.h"
#include <cstdio>
#include <cstring>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

using namespace s88;

namespace {
constexpr double SR = 48000;
constexpr int BLOCK = 256;
std::string readFile(const std::string& p) { std::ifstream f(p, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); }

struct Rig {
    std::string lib, wav, tj, tw;
    std::unique_ptr<Studio> fresh() const {
        auto st = std::make_unique<Studio>();
        st->loadLibrary(lib, reinterpret_cast<const uint8_t*>(wav.data()), wav.size());
        st->loadTables(tj, reinterpret_cast<const uint8_t*>(tw.data()), tw.size());
        st->prepare(SR, BLOCK);
        return st;
    }
};

// a patch alone on one track (mode 0 POLY, 1 MONO): the events (seconds, note, on) rendered for secs
std::vector<float> renderPatch(const Rig& rig, const Json& patch, int mode, const std::vector<std::tuple<double, int, bool>>& ev, double secs) {
    auto st = rig.fresh();
    bool ok = false;
    Json song = Json::parse("{\"v\":2,\"name\":\"P\",\"bpm\":120,\"tracks\":[{\"name\":\"T\",\"level\":100,\"sends\":[0,0,0]}],\"master\":76.923077,"
                            "\"mix\":{\"arbiter\":0,\"glue\":0,\"tape\":0,\"limiter\":0,\"monoBass\":0,\"comp\":1}}", &ok);
    Json& tr = song.find("tracks")->at(0);
    tr.set("mode", Json(mode));
    tr.set("patch", patch);
    st->setSong(song);
    Engine& e = st->engine();
    std::vector<float> L(BLOCK), R(BLOCK), out;
    e.process(L.data(), R.data(), nullptr, BLOCK); // the song arrives
    size_t k = 0;
    for (int b = 0; b < int(secs * SR / BLOCK); ++b) {
        const double t = double(b) * BLOCK / SR;
        while (k < ev.size() && std::get<0>(ev[k]) <= t) { if (std::get<2>(ev[k])) e.noteOn(0, std::get<1>(ev[k]), 100); else e.noteOff(0, std::get<1>(ev[k])); ++k; }
        e.process(L.data(), R.data(), nullptr, BLOCK);
        for (int i = 0; i < BLOCK; ++i) out.push_back(0.5f * (L[size_t(i)] + R[size_t(i)]));
    }
    return out;
}

// the tone of a track: its long-term spectrum (Hann frames of 4096, power averaged): the centroid (Hz) and the share of
// the energy in 2-5 kHz (where a nasal, whiny or harsh sound puts it), from the frames within 30 dB of the loudest
struct Tone { double centroid = 0, presence = 0; };
Tone toneOf(const std::vector<float>& x) {
    const size_t N = 4096;
    std::vector<double> pw(N / 2, 0), fe;
    for (size_t a = 0; a + N <= x.size(); a += N / 2) { double e = 0; for (size_t i = 0; i < N; ++i) e += double(x[a + i]) * x[a + i]; fe.push_back(e); }
    if (fe.empty()) return {};
    const double top = *std::max_element(fe.begin(), fe.end());
    size_t k = 0;
    for (size_t a = 0; a + N <= x.size(); a += N / 2, ++k) {
        if (fe[k] < top * 1e-3 || fe[k] <= 0) continue;
        std::vector<std::complex<double>> b(N);
        for (size_t i = 0; i < N; ++i) b[i] = double(x[a + i]) * (0.5 - 0.5 * std::cos(2 * M_PI * double(i) / double(N)));
        meas::fft(b);
        for (size_t i = 0; i < N / 2; ++i) pw[i] += std::norm(b[i]);
    }
    double tot = 0, cw = 0, pr = 0;
    for (size_t i = 1; i < N / 2; ++i) { const double hz = double(i) * SR / double(N); tot += pw[i]; cw += pw[i] * hz; if (hz >= 2000 && hz < 5000) pr += pw[i]; }
    return tot > 0 ? Tone { cw / tot, 100 * pr / tot } : Tone {};
}

// cents of the frames in [t0, t1) against a note
std::vector<double> centsIn(const std::vector<pitch::Frame>& fr, double t0, double t1, int note) {
    std::vector<double> c;
    const double ref = 440 * std::pow(2.0, (note - 69) / 12.0);
    double top = -200;
    for (const auto& f : fr) if (f.hz > 0) top = std::max(top, f.db);
    for (const auto& f : fr) if (f.t >= t0 && f.t < t1 && f.hz > 0 && f.db > top - 35) { double x = pitch::cents(f.hz, ref); while (x > 600) x -= 1200; while (x < -600) x += 1200; c.push_back(x); }
    return c;
}
// ms after t0 until the pitch is within tol cents of the note (and stays for three frames); -1 never
double arrival(const std::vector<pitch::Frame>& fr, double t0, int note, double tol) {
    const double ref = 440 * std::pow(2.0, (note - 69) / 12.0);
    int run = 0;
    for (const auto& f : fr) {
        if (f.t < t0 + 0.0215) continue; // the frame's window must start after the note does
        const bool in = f.hz > 0 && std::fabs(pitch::cents(f.hz, ref)) <= tol;
        run = in ? run + 1 : 0;
        if (run == 3) return std::max(0.0, (f.t - 0.02 - 0.0215 - t0) * 1000);
    }
    return -1;
}
} // namespace

int main(int argc, char** argv) {
    const std::string mode = argc > 1 ? argv[1] : "patches";
    std::string ui = "ui";
    if (mode == "song" && argc > 4) ui = argv[4];
    if (mode == "patches" && argc > 2) ui = argv[2];
    if (mode == "notes" && argc > 3) ui = argv[3];
    Rig rig { readFile(ui + "/samples.json"), readFile(ui + "/samples.wav"), readFile(ui + "/tables.json"), readFile(ui + "/tables.wav") };
    bool ok = false;
    if (mode == "patches") {
        const std::string filter = argc > 3 ? argv[3] : "";
        Json list = Json::parse(readFile(ui + "/presets/patches.json"), &ok);
        std::printf("%-20s %-7s %6s %7s %6s | %6s %7s | %6s %6s\n", "PATCH", "CAT", "offset", "wobble", "drift", "glide", "legato", "detach", "");
        for (const auto& item : list.items()) {
            const std::string name = item["name"].str("?");
            if (!filter.empty() && name.find(filter) == std::string::npos) continue;
            const bool bass = item["cat"].str("") == "BASS";
            const int n = bass ? 36 : 60;
            const auto held = pitch::track(renderPatch(rig, item["patch"], 0, { { 0.0, n, true }, { 2.0, n, false } }, 2.2), SR);
            const auto c0 = centsIn(held, 0.15, 2.0, n), ca = centsIn(held, 0.6, 1.3, n), cb = centsIn(held, 1.3, 2.0, n), cl = centsIn(held, 0.6, 2.0, n);
            const double off = pitch::pct(c0, 50), wob = (pitch::pct(cl, 95) - pitch::pct(cl, 5)) / 2, drift = cl.size() > 20 ? pitch::pct(cb, 50) - pitch::pct(ca, 50) : 0;
            const auto leg = pitch::track(renderPatch(rig, item["patch"], 1, { { 0.0, n, true }, { 0.5, n + 4, true }, { 0.55, n, false }, { 1.2, n + 4, false } }, 1.3), SR);
            const auto det = pitch::track(renderPatch(rig, item["patch"], 1, { { 0.0, n, true }, { 0.4, n, false }, { 0.5, n + 4, true }, { 1.2, n + 4, false } }, 1.3), SR);
            std::printf("%-20s %-7s %+6.1f %7.1f %+6.1f | %6.0f %7.0f | %6.0f   %s\n", name.c_str(), item["cat"].str("").c_str(), off, c0.size() > 10 ? wob : -1.0, drift,
                        item["patch"]["glide"].num(0), arrival(leg, 0.5, n + 4, 20), arrival(det, 0.5, n + 4, 20), c0.size() > 10 ? "" : "(unpitched or too short)");
        }
        return 0;
    }
    if (mode == "notes" && argc > 2) { // one patch's tuning across the keyboard (sample zones, stretch): cents per note
        Json list = Json::parse(readFile(ui + "/presets/patches.json"), &ok);
        for (const auto& item : list.items()) {
            if (item["name"].str("") != argv[2]) continue;
            std::printf("%s:", argv[2]);
            for (int n = 28; n <= 96; n += 4) {
                const auto fr = pitch::track(renderPatch(rig, item["patch"], 0, { { 0.0, n, true }, { 1.0, n, false } }, 1.1), SR);
                const auto c = centsIn(fr, 0.15, 0.9, n);
                if (c.size() > 10) std::printf(" %d:%+.0f", n, pitch::pct(c, 50)); else std::printf(" %d:?", n);
            }
            std::printf("\n");
        }
        return 0;
    }
    if (mode == "song" && argc > 2) {
        const double secs = argc > 3 ? std::atof(argv[3]) : 60;
        Json song = Json::parse(readFile(argv[2]), &ok);
        if (!ok) { std::printf("can't read %s\n", argv[2]); return 1; }
        auto st = rig.fresh();
        st->setSong(song);
        Engine& e = st->engine();
        const int nt = int(song["tracks"].size());
        std::vector<float> L(BLOCK), R(BLOCK);
        std::vector<std::vector<float>> to(32, std::vector<float>(BLOCK));
        float* outs[32];
        for (int c = 0; c < 32; ++c) outs[c] = to[size_t(c)].data();
        std::vector<std::vector<float>> tm(static_cast<size_t>(nt));
        e.process(L.data(), R.data(), outs, BLOCK);
        st->setTransport(1, 0, 0, -1);
        st->command({ Command::Play });
        for (int b = 0; b < int(secs * SR / BLOCK); ++b) {
            e.process(L.data(), R.data(), outs, BLOCK);
            for (int t = 0; t < nt; ++t) for (int i = 0; i < BLOCK; ++i) tm[size_t(t)].push_back(0.5f * (to[size_t(2 * t)][size_t(i)] + to[size_t(2 * t + 1)][size_t(i)]));
        }
        std::printf("%s (%.0f s)\n%-12s %-16s %-4s %6s %6s %6s %7s %7s %7s %7s\n", song["name"].str("?").c_str(), secs, "TRACK", "PATCH", "MODE", "off%", "dev95", "notes", "wobble", "wob90", "arrive", "arr90");
        std::printf("%*s(and the tone: the spectral centroid in Hz, the share of the energy in 2-5 kHz)\n", 0, "");
        for (int t = 0; t < nt; ++t) {
            const Json& tj = song["tracks"][t];
            if (tj["mode"].integer(0) == 3) continue;
            const auto s = pitch::line(pitch::track(tm[size_t(t)], SR));
            const char* md = tj["mode"].integer(0) == 1 ? "MONO" : "POLY";
            if (s.frames < 50) { std::printf("%-12s %-16s %-4s (too little pitched sound)\n", tj["name"].str("?").c_str(), tj["patch"]["name"].str("").c_str(), md); continue; }
            const Tone tn = toneOf(tm[size_t(t)]);
            std::printf("%-12s %-16s %-4s %6.1f %6.1f %6d %7.1f %7.1f %7.0f %7.0f   %5.0f Hz %5.1f%%\n", tj["name"].str("?").c_str(), tj["patch"]["name"].str("").c_str(), md,
                        s.off, s.devP95, s.notes, s.wobble, s.wobbleP90, s.arrive, s.arriveP90, tn.centroid, tn.presence);
        }
        return 0;
    }
    std::printf("usage: s88pitch patches [ui] [name filter] | s88pitch song <song.json> [seconds] [ui]\n");
    return 1;
}
