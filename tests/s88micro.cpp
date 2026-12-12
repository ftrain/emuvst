// The DSP-88's microcode (docs/STELLATE88.md section 49; src/stellate88/Micro.h):
//   - the factory ECHO written in it (ui/micro/echo.json) plays sample for sample as the C++ ECHO (Reverb.cpp), at
//     several settings and block lengths, and its price is printed beside the C++ one's;
//   - the verifier refuses the hostile: an unknown instruction, an operand out of range, a write to an input, a line
//     too long, a version too new, a constant not finite, a program too long or over budget;
//   - the engine owns the output: a deafening program through the USER insert comes out finite and within +-4;
//   - a song's USER insert plays its program; a song without one is untouched (its price, its sound);
//   - a native block (NATIVE: one of the machine's own inserts, called from the microcode) plays sample for sample as
//     the insert itself, at its price; the verifier refuses one it does not know, a fifth, a pair past B15.
#include "../src/stellate88/Engine.h"
#include "../src/stellate88/Insert.h"
#include "../src/stellate88/Micro.h"
#include "../src/stellate88/Reverb.h"
#include "../src/stellate88/Samples.h"
#include <chrono>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

using namespace s88;

namespace {
int failures = 0;
void check(bool ok, const std::string& what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what.c_str()); if (!ok) ++failures; }
constexpr double SR = 48000;

std::string slurp(const std::string& path) { std::ifstream f(path); std::stringstream b; b << f.rdbuf(); return b.str(); }
Json echoJson() { return Json::parse(slurp(std::string(S88_UI_DIR) + "/micro/echo.json")); }

// a test signal: a chord with a noise burst every half second, then silence (the tail)
std::vector<float> signal(size_t n, int ch) {
    std::vector<float> x(n);
    uint32_t r = 12345u + uint32_t(ch);
    for (size_t i = 0; i < n; ++i) {
        const double t = double(i) / SR;
        double v = t < 3 ? 0.3 * std::sin(2 * M_PI * 220 * t) + 0.2 * std::sin(2 * M_PI * 331 * t + ch) : 0;
        if (std::fmod(t, 0.5) < 0.02 && t < 3) { r = r * 1664525u + 1013904223u; v += (double(r >> 8) / double(1 << 23) - 1) * 0.6; }
        x[i] = float(v);
    }
    return x;
}

// ---- (49.3) the frame instructions: spectra on a hop, the bin instructions, convolution
double dbOf(double x) { return 20 * std::log10(std::max(x, 1e-30)); }
// the level of a frequency in a signal (a Goertzel over n samples from i0)
double toneAt(const std::vector<float>& x, size_t i0, size_t n, double hz) {
    const double w = 2 * M_PI * hz / SR, c = 2 * std::cos(w);
    double s1 = 0, s2 = 0;
    for (size_t i = i0; i < i0 + n && i < x.size(); ++i) { const double s0 = double(x[i]) + c * s1 - s2; s2 = s1; s1 = s0; }
    return std::sqrt(std::max(0.0, s1 * s1 + s2 * s2 - c * s1 * s2)) / double(n);
}
mc::Prog progOf(const std::string& js) { return mc::fromJson(Json::parse(js)); }
// a program run over a signal in blocks of B, the knobs p; the left channel out
std::vector<float> runProg(const mc::Prog& p, const std::vector<float>& L, const std::vector<float>& R, int B, const float* knobs, std::vector<float>* outR = nullptr, double* ns = nullptr) {
    mc::Machine m;
    m.load(p, SR);
    std::vector<float> a(L.size()), b(L.size());
    const auto t0 = std::chrono::steady_clock::now();
    for (size_t i = 0; i < L.size(); i += size_t(B)) { const int n = int(std::min(size_t(B), L.size() - i)); m.run(&L[i], &R[i], &a[i], &b[i], n, knobs, 120, 0, 0); }
    if (ns) *ns = std::chrono::duration<double, std::nano>(std::chrono::steady_clock::now() - t0).count() / double(L.size());
    if (outR) *outR = b;
    return a;
}
std::vector<float> noise(size_t n, uint32_t seed, double amp) {
    std::vector<float> x(n);
    for (size_t i = 0; i < n; ++i) { seed = seed * 1664525u + 1013904223u; x[i] = float((double(seed >> 8) / double(1 << 23) - 1) * amp); }
    return x;
}
// direct-form convolution (the reference)
std::vector<double> direct(const std::vector<float>& x, const std::vector<float>& h) {
    std::vector<double> y(x.size(), 0.0);
    for (size_t i = 0; i < x.size(); ++i) {
        double acc = 0;
        const size_t kn = std::min(h.size(), i + 1);
        for (size_t k = 0; k < kn; ++k) acc += double(h[k]) * double(x[i - k]);
        y[i] = acc;
    }
    return y;
}

void frameTests() {
    const float k0[4] = { 0, 0, 0, 0 };
    const std::vector<float> nz = noise(size_t(SR), 77u, 0.5), nz2 = noise(size_t(SR), 99u, 0.5);
    // the round trip: FFT then IFFT gives the track back, a frame late, within -90 dB, at every size and in odd blocks
    for (int N : { 256, 512, 1024, 2048 })
        for (int B : { 256, 37 }) {
            const mc::Prog p = progOf("{\"mc\":3,\"frames\":[" + std::to_string(N) + "," + std::to_string(N) + "],\"code\":[[\"FFT\",0,0],[\"IFFT\",2,0],[\"FFT\",1,1],[\"IFFT\",3,1],[\"BMOV\",0,2],[\"BMOV\",1,3]]}");
            std::vector<float> outR;
            const std::vector<float> y = runProg(p, nz, nz2, B, k0, &outR);
            double err = 0, peak = 0;
            for (size_t i = size_t(2 * N); i < nz.size(); ++i) { err = std::max(err, std::max(std::fabs(double(y[i]) - nz[i - size_t(N)]), std::fabs(double(outR[i]) - nz2[i - size_t(N)]))); peak = std::max(peak, double(std::fabs(nz[i]))); }
            check(p.ok && p.latency == N && dbOf(err / peak) < -90, "FFT then IFFT at " + std::to_string(N) + " in blocks of " + std::to_string(B) + ": the track back " + std::to_string(N)
                + " samples late (latency " + std::to_string(p.latency) + "), within " + std::to_string(dbOf(err / peak)) + " dB" + (p.ok ? "" : ": " + p.error));
        }
    // FREEZE: a tone held while the key is down, the track gone silent under it; let go, silence
    {
        const mc::Prog p = progOf("{\"mc\":3,\"frames\":[1024,1024],\"code\":[[\"FFT\",0,0],[\"FFREEZE\",1,0,0],[\"IFFT\",2,1],[\"BMOV\",0,2],[\"BMOV\",1,2]]}");
        const size_t n = size_t(1.5 * SR), half = size_t(0.5 * SR);
        std::vector<float> x(n, 0.f);
        for (size_t i = 0; i < half; ++i) x[i] = float(0.5 * std::sin(2 * M_PI * 440 * double(i) / SR));
        mc::Machine m;
        m.load(p, SR);
        std::vector<float> y(n), r(n);
        for (size_t i = 0; i < n; i += 128) {
            const float held[4] = { i >= half - 4096 && i < size_t(SR) ? 100.f : 0.f, 0, 0, 0 }; // (held from just before the tone stops until a second)
            m.run(&x[i], &x[i], &y[i], &r[i], int(std::min<size_t>(128, n - i)), held, 120, 0, 0);
        }
        const double before = toneAt(y, size_t(0.3 * SR), 4800, 440), during = toneAt(y, size_t(0.8 * SR), 4800, 440), after = toneAt(y, size_t(1.3 * SR), 4800, 440);
        check(p.ok && during > 0.5 * before && after < 0.01 * before, "FFREEZE holds a 440 Hz tone while held, the track silent under it (" + std::to_string(dbOf(during / before)) + " dB), and lets it go ("
            + std::to_string(dbOf(after / before)) + " dB)" + (p.ok ? "" : ": " + p.error));
    }
    // SHIFT: a sine at bin 40 of 1024 moved 8 bins up, 5 down
    for (int sh : { 8, -5 }) {
        const int N = 1024, kin = 40;
        const double hz = kin * SR / N, to = (kin + sh) * SR / N;
        const mc::Prog p = progOf("{\"mc\":3,\"frames\":[1024,1024],\"init\":[0,0,0,0,0,0,0,0," + std::to_string(sh) + "],\"code\":[[\"FFT\",0,0],[\"FSHIFT\",1,0,8],[\"IFFT\",2,1],[\"BMOV\",0,2],[\"BMOV\",1,2]]}");
        std::vector<float> x(static_cast<size_t>(SR));
        for (size_t i = 0; i < x.size(); ++i) x[i] = float(0.5 * std::sin(2 * M_PI * hz * double(i) / SR));
        const std::vector<float> y = runProg(p, x, x, 256, k0);
        const double moved = toneAt(y, 20000, 19200, to), left = toneAt(y, 20000, 19200, hz), in = toneAt(x, 20000, 19200, hz);
        check(p.ok && moved > 0.5 * in && left < 0.01 * moved, "FSHIFT " + std::to_string(sh) + " bins: " + std::to_string(hz) + " Hz moved to " + std::to_string(to) + " Hz (" + std::to_string(dbOf(moved / in))
            + " dB there, " + std::to_string(dbOf(left / moved)) + " dB left where it was)" + (p.ok ? "" : ": " + p.error));
    }
    // the other bin instructions run, verify and are heard (each into an IFFT)
    {
        const char* ops[] = { "[\"FBAND\",1,0,8]", "[\"FCURVE\",1,0,4]", "[\"FBLUR\",1,0,8]", "[\"FMORPH\",1,0,8,2]", "[\"FKEEP\",1,0,8]", "[\"FROBOT\",1,0,0,0]", "[\"FROBOT\",1,0,0,1]", "[\"FVOCODE\",1,0,8,2]" };
        for (const char* op : ops) {
            const std::string js = std::string("{\"mc\":3,\"frames\":[512,512,512],\"init\":[0,0,0,0,0,0,0,0,200,4000,1,0.1],\"code\":[[\"FFT\",0,0],[\"FFT\",2,1],[\"BSET\",4,0,0,0.7],") + op + ",[\"IFFT\",2,1],[\"BMOV\",0,2],[\"BMOV\",1,2]]}";
            const mc::Prog p = progOf(js);
            const std::vector<float> y = runProg(p, nz, nz2, 128, k0);
            double e = 0; bool fin = true;
            for (size_t i = 4096; i < y.size(); ++i) { e += double(y[i]) * y[i]; fin = fin && std::isfinite(y[i]); }
            check(p.ok && fin && e > 1, std::string("a bin instruction ") + op + " verifies, runs and is heard (" + std::to_string(e) + ")" + (p.ok ? "" : ": " + p.error));
        }
    }
    // KEEP 1: a sine and quiet noise, the sine kept alone
    {
        const mc::Prog p = progOf("{\"mc\":3,\"frames\":[1024,1024],\"init\":[0,0,0,0,0,0,0,0,3],\"code\":[[\"FFT\",0,0],[\"FKEEP\",1,0,8],[\"IFFT\",2,1],[\"BMOV\",0,2],[\"BMOV\",1,2]]}");
        std::vector<float> x(static_cast<size_t>(SR));
        const std::vector<float> q = noise(x.size(), 5u, 0.05);
        for (size_t i = 0; i < x.size(); ++i) x[i] = float(0.5 * std::sin(2 * M_PI * 40 * SR / 1024 * double(i) / SR)) + q[i];
        const std::vector<float> y = runProg(p, x, x, 64, k0);
        const double tone = toneAt(y, 20000, 19200, 40 * SR / 1024), off = toneAt(y, 20000, 19200, 300 * SR / 1024), offIn = toneAt(x, 20000, 19200, 300 * SR / 1024);
        check(p.ok && tone > 0.2 && off < 0.1 * offIn, "FKEEP 3: the sine kept, the noise elsewhere gone (" + std::to_string(dbOf(off / offIn)) + " dB)");
    }
    // CONV: SHORT impulses (a factory cabinet, a sample's 40 ms) against direct form, within -80 dB, no latency
    {
        auto conv = [&](mc::Prog p, const std::string& what) {
            const std::vector<float> x = noise(size_t(0.5 * SR), 3u, 0.5);
            mc::Machine m;
            m.load(p, SR);
            std::vector<float> y(x.size()), r(x.size());
            for (size_t i = 0; i < x.size(); i += 37) { const int n = int(std::min<size_t>(37, x.size() - i)); m.run(&x[i], &x[i], &y[i], &r[i], n, k0, 120, 0, 0); }
            const std::vector<float>* h = m.frames() ? mc::frameImpulse(*m.frames(), 0) : nullptr;
            if (!p.ok || !h) { check(false, what + ": " + p.error); return; }
            const std::vector<double> ref = direct(x, *h);
            double err = 0, peak = 0;
            for (size_t i = 0; i < x.size(); ++i) { err = std::max(err, std::fabs(double(y[i]) - ref[i])); peak = std::max(peak, std::fabs(ref[i])); }
            check(p.latency == 0 && dbOf(err / peak) < -80 && h->size() > 100, what + " (" + std::to_string(h->size()) + " points, " + std::to_string(p.cost) + " cycles): direct form's to "
                + std::to_string(dbOf(err / peak)) + " dB, no latency");
        };
        conv(progOf("{\"mc\":3,\"irs\":[[\"@BOX 1X12\",0.02]],\"code\":[[\"CONV\",2,0,0,0],[\"BMOV\",0,2],[\"BMOV\",1,2]]}"), "CONV through the factory's BOX 1X12");
        mc::Prog sp = progOf("{\"mc\":3,\"irs\":[[\"MY BODY\",0.05]],\"code\":[[\"CONV\",2,0,0,0],[\"BMOV\",0,2],[\"BMOV\",1,2]]}");
        auto body = std::make_shared<std::vector<float>>(noise(size_t(0.04 * 32000), 11u, 1.0));
        for (size_t i = 0; i < body->size(); ++i) (*body)[i] *= float(std::exp(-double(i) / 300));
        if (!sp.irs.empty()) { sp.irs[0].data = body; sp.irs[0].rate = 32000; }
        conv(sp, "CONV through a sample's 40 ms (at 32 kHz, resampled)");
        mc::Prog none = progOf("{\"mc\":3,\"irs\":[[\"NOT THERE\",0.05]],\"code\":[[\"CONV\",2,0,0,0],[\"BMOV\",0,2],[\"BMOV\",1,2]]}");
        const std::vector<float> y = runProg(none, nz, nz, 64, k0);
        double e = 0; for (float v : y) e += double(v) * v;
        check(none.ok && e == 0, "CONV through a sample not found: silence");
    }
    // LONG: the CONVOLVER's partitions (64 direct, then 64, 512, 4096) against direct form, a 2 s impulse
    {
        const std::vector<float> h = mc::factoryImpulse(1, 0, SR, 2.0);
        mc::Convolver cv;
        cv.build({ h }, 1, { 64, 512, 4096 }, { 1024, 8192, 1 << 30 });
        const std::vector<float> x = noise(size_t(0.4 * SR), 8u, 0.5);
        std::vector<double> y(x.size());
        for (size_t i = 0; i < x.size(); ++i) { const double v = x[i]; cv.tick(&v, &y[i]); }
        const std::vector<double> ref = direct(x, h);
        double err = 0, peak = 0;
        for (size_t i = 0; i < x.size(); ++i) { err = std::max(err, std::fabs(y[i] - ref[i])); peak = std::max(peak, std::fabs(ref[i])); }
        check(h.size() == size_t(2 * SR) && dbOf(err / peak) < -80, "the CONVOLVER's partitions over SHEET's 2 s: direct form's to " + std::to_string(dbOf(err / peak)) + " dB, no latency");
    }
    // the factory's impulses: made, finite, each its length, the right channel apart from the left
    for (int k = 0; k < mc::NIMPULSE; ++k) {
        const std::vector<float> l = mc::factoryImpulse(k, 0, SR, 8), r = mc::factoryImpulse(k, 1, SR, 8);
        double e = 0, d = 0; bool fin = true;
        for (size_t i = 0; i < l.size(); ++i) { e += double(l[i]) * l[i]; d += std::fabs(double(l[i]) - r[i]); fin = fin && std::isfinite(l[i]); }
        check(fin && std::fabs(e - 1) < 1e-3 && d > 0 && mc::impulseIndex(std::string("@") + mc::IMPULSE_NAMES[k]) == k,
            std::string("the factory's impulse ") + mc::IMPULSE_NAMES[k] + ": " + std::to_string(double(l.size()) / SR) + " s, its energy 1, the right apart from the left");
    }
    // the verifier: the declarations and the order
    {
        auto bad = [](const std::string& js, const std::string& what) { const mc::Prog p = progOf(js); check(!p.ok, "refused: " + what + (p.ok ? "" : " (" + p.error + ")")); };
        bad("{\"mc\":3,\"frames\":[300],\"code\":[]}", "a spectrum of 300 points");
        bad("{\"mc\":3,\"frames\":[256,256,256,256,256,256,256,256,256],\"code\":[]}", "nine spectra");
        bad("{\"mc\":3,\"frames\":[256],\"code\":[[\"IFFT\",2,0]]}", "a spectrum heard before it is made");
        bad("{\"mc\":3,\"frames\":[256],\"code\":[[\"FFT\",0,0],[\"FFT\",0,1]]}", "a spectrum made twice");
        bad("{\"mc\":3,\"frames\":[256],\"code\":[[\"FFT\",0,0],[\"IFFT\",2,0],[\"IFFT\",3,0]]}", "a spectrum heard twice");
        bad("{\"mc\":3,\"frames\":[256,512],\"code\":[[\"FFT\",0,0],[\"FBLUR\",1,0,8]]}", "spectra of two sizes");
        bad("{\"mc\":3,\"frames\":[256],\"code\":[[\"FFT\",1,0]]}", "a spectrum not declared");
        bad("{\"mc\":3,\"frames\":[256],\"code\":[[\"FFT\",0,0,0,0,1]]}", "a frame instruction with the float flag");
        bad("{\"mc\":2,\"frames\":[256],\"code\":[[\"FFT\",0,0]]}", "a frame instruction in a version 2 program");
        bad("{\"mc\":3,\"irs\":[[\"@SHEET\",0.06]],\"code\":[]}", "an impulse of 60 ms in a program");
        bad("{\"mc\":3,\"irs\":[[\"A\",0.01],[\"B\",0.01],[\"C\",0.01]],\"code\":[]}", "three impulses");
        bad("{\"mc\":3,\"irs\":[[\"A\",0.01]],\"code\":[[\"CONV\",2,0,0,1]]}", "an impulse not declared");
        const mc::Prog live = progOf("{\"mc\":3,\"frames\":[256],\"code\":[[\"FFT\",0,0],[\"IFFT\",0,0]]}");
        check(live.ok && !mc::liveOk(live), "a program with spectra may not run LIVE");
    }
    // the prices: each instruction's time measured, beside its price (against BQ's 10, as the others are priced)
    {
        const std::vector<float> x = noise(size_t(2 * SR), 21u, 0.5);
        double nsBase = 0, nsBq = 0;
        runProg(progOf("{\"mc\":3,\"code\":[]}"), x, x, 256, k0, nullptr, &nsBase);
        runProg(progOf("{\"mc\":3,\"init\":[0,0,0,0,0,0,0,0,1000],\"code\":[[\"QLP\",0,8,0,0.7],[\"BQ\",2,0,0,0],[\"BQ\",3,1,0,1],[\"BQ\",4,0,0,0],[\"BQ\",5,1,0,1]]}"), x, x, 256, k0, nullptr, &nsBq);
        const double perCycle = (nsBq - nsBase) / 40; // (four BQs, 40 cycles)
        std::printf("     a cycle is %.3f ns here (four BQs: %.1f ns a sample)\n", perCycle, nsBq - nsBase);
        for (int N : { 256, 512, 1024, 2048 }) {
            const std::string fr = std::to_string(N);
            double nsF = 0, nsFI = 0;
            const mc::Prog pf = progOf("{\"mc\":3,\"frames\":[" + fr + "],\"code\":[[\"FFT\",0,0]]}");
            const mc::Prog pfi = progOf("{\"mc\":3,\"frames\":[" + fr + "],\"code\":[[\"FFT\",0,0],[\"IFFT\",2,0]]}");
            runProg(pf, x, x, 256, k0, nullptr, &nsF);
            runProg(pfi, x, x, 256, k0, nullptr, &nsFI);
            std::printf("     %4d: FFT %.1f ns a sample (%.1f cycles; priced %d), IFFT %.1f (%.1f; priced %d)", N, nsF - nsBase, (nsF - nsBase) / perCycle, pf.cost, nsFI - nsF, (nsFI - nsF) / perCycle, pfi.cost - pf.cost);
            const char* bins[] = { "FBAND\",1,0,8", "FCURVE\",1,0,4", "FFREEZE\",1,0,8", "FBLUR\",1,0,8", "FSHIFT\",1,0,8", "FMORPH\",1,0,8,0", "FKEEP\",1,0,8", "FROBOT\",1,0,0,1", "FVOCODE\",1,0,8,0" };
            for (const char* b : bins) {
                double ns = 0;
                const mc::Prog pb = progOf("{\"mc\":3,\"frames\":[" + fr + "," + fr + "],\"init\":[0,0,0,0,0,0,0,0,100,1000,0.5,0.5],\"code\":[[\"FFT\",0,0],[\"" + std::string(b) + "],[\"IFFT\",2,1]]}");
                runProg(pb, x, x, 256, k0, nullptr, &ns);
                std::printf(" %s %.1f/%d", std::string(b).substr(1, std::string(b).find('"') - 1).c_str(), (ns - nsFI) / perCycle, pb.cost - pfi.cost);
            }
            std::printf("\n");
        }
        for (double secs : { 0.005, 0.02, 0.05 }) {
            double ns = 0;
            const mc::Prog pc = progOf("{\"mc\":3,\"irs\":[[\"@SHEET\"," + std::to_string(secs) + "]],\"code\":[[\"CONV\",2,0,0,0]]}");
            runProg(pc, x, x, 256, k0, nullptr, &ns);
            std::printf("     CONV %.0f ms: %.1f ns a sample (%.1f cycles; priced %d)\n", secs * 1000, ns - nsBase, (ns - nsBase) / perCycle, pc.cost);
        }
    }
}

// ---- (49.3) the CONVOLVER insert: an impulse (the factory's, a sample's), heard, finite, priced by its length, its time
void convolverTests() {
    const std::vector<float> x = noise(size_t(2 * SR), 31u, 0.3);
    auto run = [&](InsertSlot s, double* ns) {
        InsertProc ip;
        ip.prepare(SR);
        ip.provision(s.type);
        ip.provisionConv(s);
        std::vector<float> L = x, R = x;
        Clock clk;
        const auto t0 = std::chrono::steady_clock::now();
        for (size_t i = 0; i < L.size(); i += 128) ip.process(s, &L[i], &R[i], int(std::min<size_t>(128, L.size() - i)), clk, 1);
        if (ns) *ns = std::chrono::duration<double, std::nano>(std::chrono::steady_clock::now() - t0).count() / double(L.size());
        return std::make_pair(L, R);
    };
    // (its price against the HALL's 196, timed here beside it)
    double nsHall = 0;
    { InsertSlot h; h.type = INS_HALL; h.mix = 100; run(h, &nsHall); }
    std::printf("     the HALL insert: %.1f ns a stereo sample (priced %d)\n", nsHall, INS_COST[INS_HALL]);
    for (int mode = 0; mode < mc::NIMPULSE; ++mode) {
        InsertSlot s;
        s.type = INS_CONVOLVER; s.mode = mode; s.mix = 100;
        s.p[0] = 0; s.p[1] = 100; s.p[2] = 0; s.p[3] = 100;
        double ns = 0;
        const auto [L, R] = run(s, &ns);
        double e = 0, d = 0; bool fin = true;
        for (size_t i = 0; i < L.size(); ++i) { e += double(L[i]) * L[i]; d += std::fabs(double(L[i]) - R[i]); fin = fin && std::isfinite(L[i]) && std::isfinite(R[i]); }
        check(fin && e > 100 && d > 1, std::string("the CONVOLVER through ") + mc::IMPULSE_NAMES[mode] + ": heard, finite, the sides apart (" + std::to_string(ns) + " ns a stereo sample, priced "
            + std::to_string(convolverCost(mc::impulseSecs(mode))) + ")");
    }
    for (double secs : { 0.5, 2.0, 8.0 }) {
        InsertSlot s;
        s.type = INS_CONVOLVER; s.mode = CONV_SAMPLE; s.mix = 100; s.ir = "MY HALL";
        auto h = std::make_shared<std::vector<float>>(noise(size_t(secs * 32000), 9u, 0.5));
        for (size_t i = 0; i < h->size(); ++i) (*h)[i] *= float(std::exp(-double(i) / (0.3 * 32000)));
        s.irData = h; s.irRate = 32000;
        double ns = 0;
        const auto res = run(s, &ns);
        double e = 0;
        for (float v : res.first) e += double(v) * v;
        std::printf("     the CONVOLVER through a sample's %.1f s: %.1f ns a stereo sample (%.0f cycles against the HALL's time; priced %d; %.1f%% of a core at 48 kHz)\n", secs, ns, ns / nsHall * INS_COST[INS_HALL], convolverCost(convolverSecs(s)), ns * 48000 / 1e7);
        check(e > 100 && convolverSecs(s) == secs, "the CONVOLVER through a sample of " + std::to_string(secs) + " s: heard");
    }
    {
        InsertSlot s;
        s.type = INS_CONVOLVER; s.mode = CONV_SAMPLE; s.mix = 100; s.ir = "NOT THERE";
        const auto res = run(s, nullptr);
        double e = 0;
        for (size_t i = size_t(0.2 * SR); i < res.first.size(); ++i) e += double(res.first[i]) * res.first[i];
        check(e < 1e-6, "the CONVOLVER with a sample not found: nothing wet (at MIX 100, silence once it has faded in)");
    }
    {
        Json j = Json::parse("{\"type\":\"CONVOLVER\",\"mode\":9,\"ir\":\"MY HALL\",\"p\":[10,90,20,80]}");
        InsertSlot s;
        insertSlotFromJson(j, s);
        check(s.type == INS_CONVOLVER && s.mode == CONV_SAMPLE && s.ir == "MY HALL" && std::string(INSERT_NAMES[INS_CONVOLVER]) == "CONVOLVER", "a CONVOLVER read from a song: its impulse a sample by name");
    }
}
} // namespace

int main() {
    // ---- the ECHO, sample for sample
    const mc::Prog echo = mc::fromJson(echoJson());
    check(echo.ok, "ui/micro/echo.json loads and verifies" + (echo.ok ? std::string() : ": " + echo.error));
    std::printf("     the microcode ECHO costs %d cycles a sample (the C++ ECHO is priced %d)\n", echo.cost, FX_COST[FX_ECHO]);
    const size_t N = size_t(5 * SR);
    const std::vector<float> inL = signal(N, 0), inR = signal(N, 1);
    const float settings[][4] = { { 50, 50, 50, 50 }, { 0, 100, 0, 100 }, { 100, 90, 100, 0 }, { 23, 71, 38, 12 } };
    const int blocks[] = { 128, 37, 256 };
    double nsC = 0, nsM = 0;
    for (const auto& pp : settings)
        for (int B : blocks) {
            Echo e;
            e.prepare(SR);
            float np[4];
            for (int q = 0; q < 4; ++q) np[q] = clampf(pp[q], 0, 100) / 100;
            e.set(FX_ECHO, np, 0, 0, 120);
            mc::Machine m;
            m.load(echo, SR);
            std::vector<float> aL(N), aR(N), bL(N), bR(N);
            auto t0 = std::chrono::steady_clock::now();
            for (size_t i = 0; i < N; i += size_t(B)) { const int n = int(std::min(size_t(B), N - i)); e.process(&inL[i], &inR[i], &aL[i], &aR[i], n); }
            auto t1 = std::chrono::steady_clock::now();
            for (size_t i = 0; i < N; i += size_t(B)) { const int n = int(std::min(size_t(B), N - i)); m.run(&inL[i], &inR[i], &bL[i], &bR[i], n, pp, 120, 0, 0); }
            auto t2 = std::chrono::steady_clock::now();
            nsC += std::chrono::duration<double, std::nano>(t1 - t0).count() / double(N);
            nsM += std::chrono::duration<double, std::nano>(t2 - t1).count() / double(N);
            size_t first = N;
            double peak = 0;
            for (size_t i = 0; i < N && first == N; ++i) if (aL[i] != bL[i] || aR[i] != bR[i]) first = i;
            for (size_t i = 0; i < N; ++i) peak = std::max(peak, double(std::fabs(aL[i])));
            char what[160];
            std::snprintf(what, sizeof what, "ECHO %g/%g/%g/%g in blocks of %d: the microcode's samples are the C++'s, all %zu (peak %.2f)%s",
                          double(pp[0]), double(pp[1]), double(pp[2]), double(pp[3]), B, N, peak, first == N ? "" : (" -- apart from sample " + std::to_string(first)).c_str());
            check(first == N && peak > 0.05, what);
        }
    const double runs = double(std::size(settings) * std::size(blocks));
    std::printf("     time: the C++ ECHO %.1f ns a stereo sample, the microcode's %.1f (x%.2f)\n", nsC / runs, nsM / runs, nsM / nsC);

    // ---- the verifier
    auto refused = [](Json j, const std::string& what) {
        const mc::Prog p = mc::fromJson(j);
        check(!p.ok, "refused: " + what + (p.ok ? "" : " (" + p.error + ")"));
    };
    auto withCode = [](const std::string& code, const std::string& extra = "") { return Json::parse("{\"mc\":1,\"lines\":[0.1]" + extra + ",\"code\":[" + code + "]}"); };
    refused(withCode("[\"JUMP\",0,0,0]"), "an instruction it does not know");
    refused(withCode("[\"BADD\",16,0,1]"), "a block register past B15");
    refused(withCode("[\"KSET\",3,0,0,1]"), "a write to an input (P4)");
    refused(withCode("[\"KADD\",8,64,0]"), "a scalar register past K63");
    refused(withCode("[\"DTAP\",2,0,1]"), "a line it did not ask for");
    refused(withCode("[\"BQ\",2,0,16]"), "a biquad past Q15");
    refused(withCode("[\"BQ\",2,0,0,2]"), "a biquad's third channel");
    refused(withCode("[\"QLP\",0,8,0,0]"), "a Q of 0");
    { mc::Prog p = mc::fromJson(withCode("[\"KSET\",8,0,0,1]")); p.code[0].imm = INFINITY; check(!mc::verify(p), "refused: a constant not finite (" + p.error + ")"); }
    refused(Json::parse("{\"mc\":1,\"lines\":[4,4],\"code\":[]}"), "8 s of lines (6.4 at most)");
    refused(Json::parse("{\"mc\":1,\"lines\":[1,1,1,1,1],\"code\":[]}"), "five lines");
    refused(Json::parse("{\"mc\":99,\"code\":[]}"), "a microcode newer than the engine's");
    {
        std::string many;
        for (int i = 0; i < 257; ++i) many += std::string(i ? "," : "") + "[\"BADD\",2,0,1]";
        refused(withCode(many), "257 instructions");
        std::string dear;
        for (int i = 0; i < 128; ++i) dear += std::string(i ? "," : "") + "[\"BSIN\",2,0,0]";
        const mc::Prog p = mc::fromJson(withCode(dear));
        check(p.ok && p.cost == 1536, "128 sines cost 1536 cycles, the DSP-88 whole: allowed (" + std::to_string(p.cost) + ")");
        mc::Prog q = p;
        check(!mc::verify(q, 1535), "and refused where there are only 1535");
    }

    // ---- the engine owns the output: a deafening program, a NaN
    {
        Song song;
        song.micro.push_back(mc::fromJson(withCode("[\"BSET\",0,0,0,1e30],[\"BSET\",1,0,0,-1e30]")));
        song.micro.push_back(mc::fromJson(withCode("[\"KSET\",8,0,0,-1],[\"BK\",2,8,0],[\"KPOW\",9,8,8],[\"BK\",0,9,0],[\"BK\",1,9,0],[\"BMUL\",1,1,0]")));
        for (int k = 0; k < 2; ++k) {
            InsertSlot s;
            s.type = INS_USER;
            s.prog = k;
            InsertProc ip;
            ip.prepare(SR);
            ip.provisionMicro(s, song);
            std::vector<float> L(4096, 0.5f), R(4096, -0.5f);
            Clock clk;
            for (int i = 0; i < 4096; i += 128) ip.process(s, &L[size_t(i)], &R[size_t(i)], 128, clk, 1);
            double worst = 0;
            bool finite = true;
            for (size_t i = 0; i < L.size(); ++i) { finite = finite && std::isfinite(L[i]) && std::isfinite(R[i]); worst = std::max(worst, double(std::max(std::fabs(L[i]), std::fabs(R[i])))); }
            check(finite && worst <= 4, std::string(k ? "a program of NaNs" : "a program at 1e30") + " comes out finite and within +-4 (" + std::to_string(worst) + ")");
        }
    }

    // ---- a song's USER insert: its price, and its sound against the C++ ECHO's
    {
        Json songJ = Json::parse(slurp(std::string(S88_UI_DIR) + "/songs/init.json"));
        Song plain = songFromJson(songJ);
        const int before = dspLoad(plain);
        Song with = plain;
        with.micro.push_back(echo);
        with.tracks[0].nInserts = 1;
        with.tracks[0].inserts[0].type = INS_USER;
        with.tracks[0].inserts[0].prog = 0;
        check(dspLoad(with) == before + echo.cost, "a USER insert costs its program's cycles in the DSP-88's budget (" + std::to_string(before) + " + " + std::to_string(echo.cost) + ")");
        with.tracks[0].inserts[0].prog = 1;
        check(dspLoad(with) == before, "a USER insert with no program costs nothing");
        check(insertTypeIndex("USER") == INS_USER && std::string(INSERT_NAMES[INS_USER]) == "USER", "the insert is called USER");
    }

    // ---- native blocks: the machine's own inserts called from the microcode, each sample for sample as the insert
    {
        refused(withCode("[\"NATIVE\",2,0,8,0]", ",\"natives\":[\"WOBBLE\"]"), "a native block it does not know");
        refused(withCode("[\"NATIVE\",2,0,8,0]", ",\"natives\":[\"USER\"]"), "a program calling a program (USER)");
        refused(withCode("[\"NATIVE\",2,0,8,1]", ",\"natives\":[\"PHASER\"]"), "a native block not declared");
        refused(withCode("[\"NATIVE\",15,0,8,0]", ",\"natives\":[\"PHASER\"]"), "a native block's pair past B15");
        refused(withCode("[\"NATIVE\",2,0,61,0]", ",\"natives\":[\"PHASER\"]"), "a native block's settings past K63");
        refused(withCode("[\"NATIVE\",2,0,8,0.5]", ",\"natives\":[\"PHASER\"]"), "a native block's number not whole");
        refused(withCode("[\"NATIVE\",2,0,8,0]", ",\"natives\":[\"FILTER:x\"]"), "a mode that is not a digit");
        refused(withCode("", ",\"natives\":[\"ECHO\",\"ECHO\",\"ECHO\",\"ECHO\",\"ECHO\"]"), "five native blocks");
        // (a list's place where the insert keeps one: PING-PONG II's STYLE and TIME, ECHO's TIME, a 1/8 at 120)
        struct Kind { const char* nm; float set[4]; };
        const Kind kinds[] = { { "PHASER", { 37, 64, 20, 81 } }, { "FILTER:2", { 37, 64, 20, 81 } }, { "COMPRESSOR", { 37, 64, 20, 81 } },
                               { "HALL", { 37, 64, 20, 81 } }, { "WAH", { 37, 64, 20, 81 } }, { "CHOPPER", { 1, 64, 20, 81 } },
                               { "PING-PONG II", { 0, 2, 60, 70 } }, { "FUZZ", { 37, 64, 20, 81 } }, { "ECHO", { 2, 64, 20, 81 } } };
        for (const Kind& kd : kinds) {
            const char* nm = kd.nm;
            const float* set = kd.set;
            // the program: K8..K11 the settings (as the slot keeps them), B0, B1 through the block into B2, B3, out
            const std::string js = std::string("{\"mc\":1,\"natives\":[\"") + nm + "\"],\"init\":[0,0,0,0,0,0,0,0,"
                + std::to_string(set[0]) + "," + std::to_string(set[1]) + "," + std::to_string(set[2]) + "," + std::to_string(set[3])
                + "],\"code\":[[\"NATIVE\",2,0,8,0],[\"BMOV\",0,2],[\"BMOV\",1,3]]}";
            const mc::Prog p = mc::fromJson(Json::parse(js));
            int mode = 0;
            const int t = mc::nativeType(nm, &mode);
            check(p.ok && t > 0 && p.cost == INS_COST[t] + 4, std::string("a native ") + nm + " verifies at the insert's price, and two moves' (" + std::to_string(p.cost) + ")" + (p.ok ? "" : ": " + p.error));
            mc::Machine m;
            m.load(p, SR);
            InsertProc ref;
            ref.prepare(SR, true, false, false);
            ref.provision(t);
            InsertSlot sl;
            sl.type = t; sl.mode = mode;
            for (int q = 0; q < 4; ++q) sl.p[q] = set[q];
            const size_t n = size_t(2 * SR);
            std::vector<float> aL(inL.begin(), inL.begin() + long(n)), aR(inR.begin(), inR.begin() + long(n)), bL = aL, bR = aR;
            const float zero[4] = { 0, 0, 0, 0 };
            const double bpm = 120, inc16 = bpm / 60 * 4 / SR;
            bool same = true;
            double diff = 0;
            for (size_t i0 = 0; i0 < n; i0 += 256) {
                const int b = int(std::min<size_t>(256, n - i0));
                m.run(&aL[i0], &aR[i0], &aL[i0], &aR[i0], b, zero, bpm, double(i0) * inc16, inc16);
                for (int j0 = 0; j0 < b; j0 += mc::CHUNK) { // (the machine's chunks)
                    Clock c;
                    c.pos16 = double(i0 + size_t(j0)) * inc16; c.inc16 = inc16; c.bpm = bpm; c.sr = SR; c.running = true;
                    ref.process(sl, &bL[i0 + size_t(j0)], &bR[i0 + size_t(j0)], std::min(mc::CHUNK, b - j0), c, 0x5338u);
                }
            }
            for (size_t i = 0; i < n; ++i) { if (aL[i] != bL[i] || aR[i] != bR[i]) same = false; diff += std::fabs(bL[i] - inL[i]); }
            check(same && diff > 1, std::string("a native ") + nm + " plays sample for sample as the insert (and is heard: " + std::to_string(diff) + ")");
        }
    }

    // ---- (52, LIVE) a voice's machine: run a sample at a time, its rate moved, it plays as one run on the whole block
    {
        // (ui/os/core/micro.js compiles: an LFO at 3 Hz added to IN's L, through a LOWPASS whose Hz is KNOB 1, 2 to 20)
        const mc::Prog p = mc::fromJson(Json::parse(R"({"mc":1,"name":"LIVE","lines":[],"init":[0,0,0,0,0,0,0,0],"code":[["KSET",8,0,0,3],["KSET",9,0,0,1],["KMUL",10,8,6],["BPHASE",2,11,10],["BSIN",2,2,0],["BADD",3,2,0],["KMULI",12,0,0,18],["KADDI",12,12,0,2],["QLP",0,12,0,3],["BQ",2,3,0,0],["BSET",3,0,0,0],["BMOV",0,2,0],["BMOV",1,3,0]]})"));
        check(mc::liveOk(p), "a program with no lines and no native blocks may run LIVE");
        mc::Prog withLine = p; withLine.lines.push_back(0.01);
        check(!mc::liveOk(withLine), "a program with a delay line may not run LIVE");
        if (p.ok) {
            const int n = 1024;
            std::vector<float> ph(n), a(n), aR(n), b(n);
            for (int i = 0; i < n; ++i) ph[size_t(i)] = float(i % 256) / 256;
            const float k[4] = { 30, 50, 50, 50 };
            mc::Machine whole, one;
            whole.load(p, 256); one.load(p, 48000);
            whole.run(ph.data(), ph.data(), a.data(), aR.data(), n, k, 120, 0, 0);
            float r = 0;
            for (int i = 0; i < n; ++i) { one.setRate(256); one.run(&ph[size_t(i)], &ph[size_t(i)], &b[size_t(i)], &r, 1, k, 120, 0, 0); }
            double d = 0;
            for (int i = 0; i < n; ++i) d = std::max(d, double(std::fabs(a[size_t(i)] - b[size_t(i)])));
            check(d < 1e-6, "a voice's machine run a sample at a time at its rate plays as the whole block (" + std::to_string(d) + ")");
        } else check(false, "the LIVE test's program verifies: " + p.error);
    }

    // ---- THE RACKS' blocks (roadmap 6): what the verifier refuses of them, and one run a sample at a time as a voice does
    {
        auto prog = [](const std::string& code) { return mc::fromJson(Json::parse("{\"mc\":1,\"name\":\"R\",\"lines\":[],\"init\":[],\"code\":[" + code + "]}")); };
        check(prog("[\"BVCO\",2,0,59,2]").ok && !prog("[\"BVCO\",2,0,60,2]").ok && !prog("[\"BLADDER\",2,0,59,0]").ok && !prog("[\"BDRIFT\",2,0,59]").ok, "refused: a rack block whose memory would run past K63");
        check(!prog("[\"BVCO\",2,0,4,0]").ok && !prog("[\"BSLEW\",2,0,7]").ok, "refused: a rack block's memory among the inputs");
        check(!prog("[\"BVCO\",2,0,8,65536]").ok && !prog("[\"BFUNC\",2,0,8,3]").ok && !prog("[\"BSH\",2,0,8,1.5]").ok && !prog("[\"BQUANT\",2,0,0,-1]").ok && !prog("[\"BLPG\",2,0,8,48]").ok,
            "refused: a rack block's immediate naming a register or a mode that is not there");
        // (version 2) KNOTE: the voice's gate and velocity; refused in a program written for version 1
        {
            const mc::Prog v2 = mc::fromJson(Json::parse("{\"mc\":2,\"name\":\"N\",\"lines\":[],\"init\":[],\"code\":[[\"KNOTE\",8,0,0,0],[\"KNOTE\",9,0,0,1],[\"BK\",0,8],[\"BK\",1,9]]}"));
            const mc::Prog v3 = mc::fromJson(Json::parse("{\"mc\":4,\"name\":\"N\",\"lines\":[],\"init\":[],\"code\":[]}")); // (version 4 not known: 3 is the frame instructions)
            check(mc::VERSION == 3 && v2.ok && !prog("[\"KNOTE\",8,0,0,0]").ok && prog("[\"KNOTE\",8,0,0,0]").error.find("LATER MICROCODE") != std::string::npos && !v3.ok
                && !mc::fromJson(Json::parse("{\"mc\":2,\"code\":[[\"KNOTE\",8,0,0,2]]}")).ok && !mc::fromJson(Json::parse("{\"mc\":2,\"code\":[[\"KNOTE\",4,0,0,0]]}")).ok,
                "KNOTE (version 2): allowed in a version 2 program; refused in a version 1 program, with an immediate past 1, or writing an input; version 4 not known");
            mc::Machine m; m.load(v2, 48000);
            const float k[4] = { 0, 0, 0, 0 }, z[2] = { 0, 0 };
            float l[2], r[2], l2[2], r2[2];
            m.run(z, z, l, r, 2, k, 120, 0, 0);
            m.setNote(1, 0.25); m.run(z, z, l2, r2, 1, k, 120, 0, 0);
            m.setNote(0, 0.25); m.run(z, z, l2 + 1, r2 + 1, 1, k, 120, 0, 0);
            check(l[0] == 1 && r[0] == 1 && l2[0] == 1 && r2[0] == 0.25f && l2[1] == 0 && r2[1] == 0.25f, "KNOTE reads 1 and 1 until told, then the key: held, let go, its velocity");
        }
        // a saw into the ladder, the whole block against a sample at a time (the state all in the scalar registers)
        const mc::Prog p = prog("[\"BSET\",2,0,0,0],[\"KSET\",13,0,0,3],[\"BVCO\",3,2,8,546],[\"BSET\",4,0,0,40],[\"BSET\",5,0,0,0.9],[\"KSET\",21,0,0,1],[\"BLADDER\",6,3,16,84],[\"BFOLD\",7,6,24,4],[\"BMOV\",0,6],[\"BMOV\",1,7]");
        check(p.ok && mc::liveOk(p), "a program of rack blocks verifies and may run LIVE" + (p.ok ? std::string() : ": " + p.error));
        if (p.ok) {
            const int n = 2048;
            std::vector<float> z(n, 0.f), a(n), aR(n), b(n), bR(n);
            const float k[4] = { 50, 50, 50, 50 };
            mc::Machine whole, one;
            whole.load(p, 256); one.load(p, 256);
            whole.run(z.data(), z.data(), a.data(), aR.data(), n, k, 120, 0, 0);
            for (int i = 0; i < n; ++i) one.run(&z[size_t(i)], &z[size_t(i)], &b[size_t(i)], &bR[size_t(i)], 1, k, 120, 0, 0);
            bool same = true; double peak = 0;
            for (int i = 0; i < n; ++i) { same = same && a[size_t(i)] == b[size_t(i)] && aR[size_t(i)] == bR[size_t(i)]; peak = std::max(peak, double(std::fabs(a[size_t(i)]))); }
            check(same && peak > 0.05, "rack blocks run a sample at a time (a voice's machine) play as the whole block, to the bit (peak " + std::to_string(peak) + ")");
        }
    }

    frameTests();
    convolverTests();

    // ---- the core's table of instructions (ui/os/core/micro.js, S88Micro.OPS) is the engine's
    {
        const std::string src = slurp(std::string(S88_UI_DIR) + "/os/core/micro.js");
        const size_t a = src.find("/*OPS*/"), b = src.find("/*END*/");
        const Json ops = a != std::string::npos && b != std::string::npos ? Json::parse(src.substr(a + 7, b - a - 7)) : Json();
        bool same = ops.isArray() && int(ops.items().size()) == mc::OP_COUNT;
        const char kinds[] = { '-', 'B', 'K', 'W', 'Q', 'L', 'C', 'F' };
        for (int i = 0; same && i < mc::OP_COUNT; ++i) {
            const mc::OpInfo& o = mc::info(i);
            const Json& r = ops[size_t(i)];
            same = r[size_t(0)].str("") == o.name && r[size_t(1)].str("") == std::string(1, kinds[o.d]) && r[size_t(2)].str("") == std::string(1, kinds[o.a])
                && r[size_t(3)].str("") == std::string(1, kinds[o.b]) && r[size_t(4)].integer(-1) == o.cost && (r[size_t(5)].integer(-1) != 0) == o.scalar && (r[size_t(6)].integer(-1) != 0) == o.imm
                && r[size_t(7)].integer(0) == o.span && r[size_t(8)].integer(0) == o.immMax // (THE RACKS' blocks: their memory from K b, their immediate's most)
                && r[size_t(9)].integer(1) == o.since; // (the version that first has it)
            if (!same) std::printf("     differs at %d (%s)\n", i, o.name);
        }
        check(same, "the core's instructions (S88Micro.OPS) are the engine's, in its order, at its prices");
        const size_t c = src.find("/*NATIVE*/"), e = src.find("/*NEND*/");
        const Json nat = c != std::string::npos && e != std::string::npos ? Json::parse(src.substr(c + 10, e - c - 10)) : Json();
        bool natSame = nat.isArray() && nat.items().size() == size_t(INS_USER) && nat[size_t(INS_USER - 1)][size_t(0)].str("") == "CONVOLVER" && nat[size_t(INS_USER - 1)][size_t(1)].integer(-1) == INS_COST[INS_CONVOLVER]; // (49.3: and the CONVOLVER, last)
        for (int t = 1; natSame && t < INS_USER; ++t) natSame = nat[size_t(t - 1)][size_t(0)].str("") == INSERT_NAMES[t] && nat[size_t(t - 1)][size_t(1)].integer(-1) == INS_COST[t] && mc::nativeCost(INSERT_NAMES[t]) == INS_COST[t];
        check(natSame && mc::nativeCost("MULTIMODE") < 0 && mc::nativeCost("CONVOLVER:5") < 0 && mc::nativeCost("CONVOLVER:1") == convolverCost(2.4), "the core's native blocks (S88Micro.NATIVES) are the engine's inserts before USER and the CONVOLVER, in its order, at its prices");
    }

    std::printf(failures ? "%d FAILED\n" : "all passed\n", failures);
    return failures ? 1 : 0;
}
