// The ISD-88's filter library (docs/STELLATE88.md 50), every type swept as the voice runs it (isd::Filter, a control
// block of 16 samples gliding to the next): at full RESONANCE and every SHAPE, under noise, an impulse and a cutoff
// thrown from end to end each block, the output stays finite and bounded and dies away after the input stops; the
// low-pass types pass 100 Hz and cut 8 kHz with the cutoff at 500 Hz; the band and high types do what they say; a
// voice gone stereo mid-note carries on from its mono state. `s88filters bench` prints each type's time per sample
// (one channel) and its level for a saw, for pricing a type's slots (section 22.10) and its make-up.
#include "../src/stellate88/Filter.h"
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

using namespace s88;
using namespace s88::isd;

namespace {
int failures = 0;
void check(bool ok, const std::string& what) {
    if (!ok) std::printf("FAIL %s\n", what.c_str());
    if (!ok) ++failures;
}
constexpr double SR = 48000;
constexpr double PI = 3.14159265358979323846;
uint32_t rs = 0x12345678u;
float noise() { rs = rs * 1664525u + 1013904223u; return float(int32_t(rs)) / 2147483648.f; }

// run a signal through a type, the cutoff (Hz) and the rest set each block; returns the output
template <class In, class Fc>
std::vector<float> through(int m, size_t n, In in, Fc fcAt, double res, double shape) {
    Filter f;
    std::vector<float> out(n);
    for (size_t i = 0; i < n; i += 16) {
        f.set(m, fcAt(i), res, SR, false, i == 0 ? 0 : 16, shape);
        for (size_t j = i; j < std::min(n, i + 16); ++j) out[j] = f.tickMono(in(j));
        f.flush();
    }
    return out;
}
double rms(const std::vector<float>& v, size_t from, size_t to) {
    double s = 0;
    for (size_t i = from; i < to; ++i) s += double(v[i]) * double(v[i]);
    return std::sqrt(s / double(std::max<size_t>(1, to - from)));
}
double db(double x) { return 20 * std::log10(std::max(1e-12, x)); }
// the gain (dB) of a sine at hz through a type at a fixed cutoff
double gainAt(int m, double hz, double fc, double res, double shape) {
    const size_t n = 24000;
    auto o = through(m, n, [&](size_t i) { return float(0.25 * std::sin(2 * PI * hz * double(i) / SR)); }, [&](size_t) { return fc; }, res, shape);
    return db(rms(o, n / 2, n) / (0.25 / std::sqrt(2.0)));
}
const char* nm(int m) { return filterInfo(m).name; }
} // namespace

int main(int argc, char** argv) {
    const bool bench = argc > 1 && std::strcmp(argv[1], "bench") == 0;
    if (bench) {
        std::printf("%-10s %8s %9s %9s\n", "TYPE", "ns/smp", "saw dB", "res dB");
        for (int m = 1; m < FILTER_COUNT; ++m) {
            const size_t n = 1 << 20;
            std::vector<float> in(n);
            for (size_t i = 0; i < n; ++i) in[i] = 0.5f * noise();
            float acc = 0;
            double ns = 1e9;
            for (int rep = 0; rep < 5; ++rep) { // (the fastest of five: a shared machine's noise is all one way)
                Filter f;
                const auto t0 = std::chrono::steady_clock::now();
                for (size_t i = 0; i < n; i += 16) {
                    f.set(m, 300 + 2000 * (0.5 + 0.5 * std::sin(double(i) * 1e-4)), 0.5, SR, false, i == 0 ? 0 : 16, 0.5);
                    for (size_t j = i; j < i + 16; ++j) acc += f.tickMono(in[j]);
                }
                ns = std::min(ns, std::chrono::duration<double, std::nano>(std::chrono::steady_clock::now() - t0).count() / double(n));
            }
            auto saw = [](size_t i) { return float(0.5 * (2 * std::fmod(110.0 * double(i) / SR, 1.0) - 1)); };
            const auto a = through(m, 48000, saw, [](size_t) { return 2000.0; }, 0.3, 0.5);
            const auto b = through(m, 48000, saw, [](size_t) { return 2000.0; }, 0.9, 0.5);
            const double ref = 0.5 / std::sqrt(3.0);
            std::printf("%-10s %8.1f %9.1f %9.1f%s\n", nm(m), ns, db(rms(a, 24000, 48000) / ref), db(rms(b, 24000, 48000) / ref), acc == 12345.f ? " " : "");
        }
        return 0;
    }

    // ---------------------------------------------------------------- every type, stable and bounded
    for (int m = 1; m < FILTER_COUNT; ++m) {
        for (double shape : { 0.0, 0.33, 0.5, 0.77, 1.0 }) {
            for (double res : { 0.0, 1.0 }) {
                const size_t n = 48000, quiet = 24000;
                // noise and an impulse, then silence; the cutoff thrown between 20 Hz and 20 kHz every block, and swept
                auto in = [&](size_t i) { return i >= quiet ? 0.f : i == 100 ? 4.f : 1.2f * noise(); };
                auto fc = [&](size_t i) { return (i / 16) % 2 ? 20.0 : 21000.0 * (0.5 + 0.5 * std::sin(double(i) * 3e-4)) + 20; };
                const auto o = through(m, n, in, fc, res, shape);
                bool finite = true;
                double peak = 0;
                for (float v : o) { finite &= std::isfinite(v); peak = std::max(peak, double(std::fabs(v))); }
                char what[160];
                std::snprintf(what, sizeof what, "%s at res %.0f shape %.2f: finite", nm(m), res, shape);
                check(finite, what);
                std::snprintf(what, sizeof what, "%s at res %.0f shape %.2f: bounded (peak %.1f)", nm(m), res, shape, peak);
                check(peak < 40, what);
                // a filter that sings by itself may keep singing (at full resonance); otherwise it dies away
                if (res == 0) {
                    std::snprintf(what, sizeof what, "%s at res 0 shape %.2f: silent after the input stops (%.1f dB)", nm(m), shape, db(rms(o, n - 4800, n)));
                    check(rms(o, n - 4800, n) < 1e-3, what);
                }
                // audio-rate cutoff modulation: a 3 kHz swing of the cutoff
                const auto p = through(m, 9600, [&](size_t i) { return 0.8f * noise(); }, [&](size_t i) { return 2000 + 1900 * std::sin(double(i) * 0.4); }, res, shape);
                bool fin2 = true;
                double pk2 = 0;
                for (float v : p) { fin2 &= std::isfinite(v); pk2 = std::max(pk2, double(std::fabs(v))); }
                std::snprintf(what, sizeof what, "%s at res %.0f shape %.2f: finite and bounded under a fast cutoff (peak %.1f)", nm(m), res, shape, pk2);
                check(fin2 && pk2 < 40, what);
            }
        }
    }
    std::printf("ok   every type finite, bounded and quiet after its input, at every shape, at no and full resonance\n");

    // ---------------------------------------------------------------- the low-pass types cut above their cutoff
    {
        struct Lp { int m; double shape; double cut; };
        const Lp LP[] = { { FILTER_LP12, .5, 20 }, { FILTER_LP24, .5, 30 }, { FILTER_ACID, .5, 30 }, { FILTER_LOW6, .5, 12 },
                          { FILTER_LADDER, 0, 30 }, { FILTER_DIODE, 0, 30 }, { FILTER_OTA, 0, 30 }, { FILTER_POLEMIX, 0, 30 },
                          { FILTER_SVFMORPH, 0, 20 }, { FILTER_SVF24, 0, 30 }, { FILTER_MULTI12, 0, 20 }, { FILTER_CLIP12, 0, 20 },
                          { FILTER_DUAL12, 0, 20 }, { FILTER_LPG, 0, 20 }, { FILTER_SLOPE, .5, 20 }, { FILTER_FOLD, 0, 30 },
                          { FILTER_RING, .5, 30 }, { FILTER_FMCUT, 0, 20 }, { FILTER_CRUSH, 0, 30 } };
        for (const Lp& t : LP) {
            const double lo = gainAt(t.m, 100, 500, 0.2, t.shape), hi = gainAt(t.m, 8000, 500, 0.2, t.shape);
            char what[160];
            std::snprintf(what, sizeof what, "%s passes 100 Hz (%.1f dB) and cuts 8 kHz by %.0f dB (%.1f dB) with the cutoff at 500 Hz", nm(t.m), lo, t.cut, hi);
            check(lo > -9 && hi < lo - t.cut, what);
        }
        std::printf("ok   the low-pass types pass the lows and cut above the cutoff\n");
    }
    // ---------------------------------------------------------------- the others do what they say
    {
        char what[160];
        auto say = [&](bool ok, const char* fmt, int m, double a, double b) { std::snprintf(what, sizeof what, fmt, nm(m), a, b); check(ok, what); };
        double a = gainAt(FILTER_HIGH24, 8000, 1000, 0.2, .5), b = gainAt(FILTER_HIGH24, 100, 1000, 0.2, .5);
        say(a > -6 && b < a - 60, "%s passes 8 kHz (%.1f dB), cuts 100 Hz (%.1f dB)", FILTER_HIGH24, a, b);
        a = gainAt(FILTER_BAND24, 1000, 1000, 0.2, .5), b = gainAt(FILTER_BAND24, 8000, 1000, 0.2, .5);
        say(b < a - 20, "%s passes its cutoff (%.1f dB) over 8 kHz (%.1f dB)", FILTER_BAND24, a, b);
        a = gainAt(FILTER_POLEMIX, 8000, 500, 0.2, 1), b = gainAt(FILTER_POLEMIX, 100, 500, 0.2, 1);
        say(b < a - 40, "%s at its last shape (HP 24): 8 kHz %.1f dB, 100 Hz %.1f dB", FILTER_POLEMIX, a, b);
        a = gainAt(FILTER_PEAK, 1000, 1000, 0.5, 1), b = gainAt(FILTER_PEAK, 1000, 1000, 0.5, 0);
        say(a > 15 && b < -15, "%s at its cutoff: +%.1f dB at shape 127, %.1f dB at 0", FILTER_PEAK, a, b);
        a = gainAt(FILTER_TILT, 8000, 1000, 0, 1) - gainAt(FILTER_TILT, 100, 1000, 0, 1);
        say(a > 9, "%s at shape 127 lifts the highs over the lows by %.1f dB%.0f", FILTER_TILT, a, 0);
        a = gainAt(FILTER_SLOPE, 8000, 250, 0, 1) - gainAt(FILTER_SLOPE, 2000, 250, 0, 1);
        b = gainAt(FILTER_SLOPE, 8000, 250, 0, 0.5) - gainAt(FILTER_SLOPE, 2000, 250, 0, 0.5);
        say(a < -40 && b > -30 && b < -18, "%s falls %.1f dB over two octaves at shape 127 (24 dB an octave), %.1f at 64", FILTER_SLOPE, a, b);
        a = gainAt(FILTER_SVFMORPH, 8000, 1000, 0, 1), b = gainAt(FILTER_SVFMORPH, 1000, 1000, 0, 0.5);
        say(a > -3 && b < -20, "%s high-passes at shape 127 (%.1f dB) and notches at 64 (%.1f dB)", FILTER_SVFMORPH, a, b);
        a = gainAt(FILTER_COMBP, 440, 440, 0.9, 0), b = gainAt(FILTER_COMBP, 660, 440, 0.9, 0);
        say(a > b + 12, "%s rings at its cutoff (%.1f dB) over a frequency between (%.1f dB)", FILTER_COMBP, a, b);
        a = gainAt(FILTER_COMBN, 440, 440, 0.9, 0), b = gainAt(FILTER_COMBN, 880, 440, 0.9, 0);
        say(a > b + 12, "%s rings at its cutoff (%.1f dB), not at twice it (%.1f dB)", FILTER_COMBN, a, b);
        a = gainAt(FILTER_VOWEL, 650, 2470, 0.5, 0), b = gainAt(FILTER_VOWEL, 4500, 2470, 0.5, 0);
        say(a > b + 20, "%s A: its first formant (%.1f dB) over 4.5 kHz (%.1f dB)", FILTER_VOWEL, a, b);
        a = gainAt(FILTER_RESON, 300, 300, 0.5, 0), b = gainAt(FILTER_RESON, 450, 300, 0.5, 0);
        say(a > b + 12, "%s rings at its first partial (%.1f dB) over a frequency between (%.1f dB)", FILTER_RESON, a, b);
        std::printf("ok   HIGH 24, BAND 24, POLE MIX, PEAK, TILT, SLOPE, SVF MORPH, the combs, VOWEL and RESONATOR shape the response as named\n");
    }
    // ---------------------------------------------------------------- mono, then stereo: the right channel takes up the left's state
    for (int m = FILTER_FIRST_X; m < FILTER_COUNT; ++m) {
        Filter a, b;
        a.set(m, 800, 0.6, SR, false, 0, 0.4);
        b.set(m, 800, 0.6, SR, false, 0, 0.4);
        bool same = true;
        for (int i = 0; i < 4000; ++i) {
            const float x = 0.7f * noise();
            if (i < 2000) { const float y = a.tickMono(x); float l = x, r = x; b.tick(l, r); same &= l == y && r == y; }
            else { if (i == 2000) a.split(); float l = x, r = x, l2 = x, r2 = x; a.tick(l, r); b.tick(l2, r2); same &= l == l2 && r == r2 && l == r; }
        }
        check(same, std::string(nm(m)) + ": mono, split, stereo the same as stereo throughout");
    }
    std::printf("ok   a voice that goes stereo carries on where its mono state was\n");
    std::printf(failures ? "%d FAILED\n" : "all passed\n", failures);
    return failures ? 1 : 0;
}
