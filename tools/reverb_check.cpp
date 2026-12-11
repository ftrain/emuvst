// The DSP-88 reverbs measured (a tool, not a test; the test is in tests/s88tune.cpp): does a note's tail ring on its
// pitch, how long each octave band takes to die, does a held note warble, and what it costs. Paul's choir: "it makes
// the chant sound more organic with reverb but throws things off". A sine at C3 into the HALL left a tail whose
// spectrum peaked 7 to 20 cents off the note: the network's modes are a few hertz apart down there and the nearest
// one rang on.
//
//   build/s88reverb [type] [ideal]   type: HALL PLATE ROOM GATED SHIMMER (default: all), at the demo songs' settings
//     tail    a sine held 2 s, let go: the tail's spectral peak (0.15-1.8 s after, Hann, a parabola) in cents from the
//             note, for C2 to C5 every three semitones; the worst and the mean of their sizes
//     warble  the wet signal's pitch while the sine is held (YIN, 0.8-1.9 s): half its 5-95% range, cents; at C3, C4
//     RT60    from an impulse: per octave band (125 Hz .. 4 kHz), the backward integral of the decay, -5 to -25 dB, x3
//     CPU     ns a stereo sample, and the share of one core at 48 kHz
#include "../src/stellate88/Reverb.h"
#include "../tests/Loudness.h"
#include "../tests/Pitch.h"
#include <chrono>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

using namespace s88;

namespace {
constexpr double SR = 48000;
struct Setting { const char* name; int type; float p[4]; };
const Setting SETTINGS[] = {
    { "HALL", FX_HALL, { 0.85f, 0.30f, 0.45f, 0.90f } },      // CHOIR's
    { "HALL CHANT", FX_HALL, { 0.92f, 0.35f, 0.45f, 0.95f } }, // CHANT + BEAT's
    { "HALL SMALL", FX_HALL, { 0.30f, 0.10f, 0.50f, 0.80f } },
    { "PLATE", FX_PLATE, { 0.50f, 0.40f, 0.20f, 0.80f } },
    { "ROOM", FX_ROOM, { 0.50f, 0.50f, 0.50f, 0.80f } },
    { "GATED", FX_GATED, { 0.50f, 0.50f, 0.50f, 0.80f } },
    { "SHIMMER", FX_SHIMMER, { 0.70f, 0.50f, 0.50f, 0.60f } },
};

std::vector<float> run(const Setting& s, const std::vector<float>& in) {
    Reverb r;
    r.prepare(SR);
    r.set(s.type, s.p);
    std::vector<float> L(in.size()), R(in.size());
    const int B = 256;
    for (size_t i = 0; i < in.size(); i += B) {
        const int n = int(std::min<size_t>(B, in.size() - i));
        r.process(&in[i], &in[i], &L[i], &R[i], n);
    }
    for (size_t i = 0; i < in.size(); ++i) L[i] = 0.5f * (L[i] + R[i]);
    return L;
}
// the spectrum's peak near f0 over [a, b) seconds, in cents from f0
bool centroid = false;
double peakCents(const std::vector<float>& m, double a, double b, double f0) {
    const size_t N = 1 << 17, i0 = size_t(a * SR), len = std::min(size_t((b - a) * SR), N);
    std::vector<std::complex<double>> X(N);
    for (size_t i = 0; i < len && i0 + i < m.size(); ++i) X[i] = m[i0 + i] * (0.5 - 0.5 * std::cos(2 * M_PI * double(i) / double(len)));
    meas::fft(X);
    const double bin = SR / double(N);
    size_t lo = size_t(f0 * 0.94 / bin), hi = size_t(f0 * 1.06 / bin), k = lo;
    for (size_t i = lo; i <= hi; ++i) if (std::abs(X[i]) > std::abs(X[k])) k = i;
    if (centroid) { // the power-weighted mean of the cents within a semitone of f0: where the tail's energy sits
        double w = 0, c = 0;
        for (size_t i = size_t(f0 * 0.9439 / bin); i <= size_t(f0 * 1.0595 / bin); ++i) { const double p = std::norm(X[i]); w += p; c += p * pitch::cents(double(i) * bin, f0); }
        return w > 0 ? c / w : 0;
    }
    const double y0 = std::log(std::abs(X[k - 1]) + 1e-30), y1 = std::log(std::abs(X[k]) + 1e-30), y2 = std::log(std::abs(X[k + 1]) + 1e-30);
    const double off = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2);
    return pitch::cents((double(k) + off) * bin, f0);
}
} // namespace

int main(int argc, char** argv) {
    const std::string only = argc > 1 && std::string(argv[1]) != "ideal" && std::string(argv[1]) != "centroid" ? argv[1] : "";
    bool wantIdeal = false;
    for (int i = 1; i < argc; ++i) { wantIdeal = wantIdeal || std::string(argv[i]) == "ideal"; centroid = centroid || std::string(argv[i]) == "centroid"; }
    for (const auto& s : SETTINGS) {
        if (!only.empty() && only != s.name) continue;
        // RT60 per octave band (first: the tail's window is fitted to the mid band's)
        std::vector<float> imp(size_t(9 * SR), 0.f);
        imp[0] = 1;
        const auto ir = run(s, imp);
        std::string rt;
        double rtMid = 1;
        for (double fc : { 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0 }) {
            meas::Bq h1 = meas::Bq::hp(fc / 1.414, 0.707, SR), h2 = h1, l1 = meas::Bq::lp(fc * 1.414, 0.707, SR), l2 = l1;
            std::vector<double> e(ir.size());
            for (size_t i = 0; i < ir.size(); ++i) { const double y = l2.run(l1.run(h2.run(h1.run(ir[i])))); e[i] = y * y; }
            for (size_t i = e.size() - 1; i-- > 0;) e[i] += e[i + 1]; // the backward integral
            const double top = e[0];
            double t5 = -1, t25 = -1;
            for (size_t i = 0; i < e.size(); ++i) {
                const double db = 10 * std::log10(e[i] / top + 1e-30);
                if (t5 < 0 && db <= -5) t5 = double(i) / SR;
                if (t25 < 0 && db <= -25) { t25 = double(i) / SR; break; }
            }
            const double t = t25 > 0 ? (t25 - t5) * 3 : -1.0;
            if (fc == 500) rtMid = t;
            char b[32]; std::snprintf(b, sizeof b, " %.2f", t); rt += b;
        }
        // the tail's pitch: from 50 ms after the note to 70% of the RT60 (at most 1.65 s)
        const double tw = std::clamp(rtMid * 0.7, 0.25, 1.65);
        std::vector<double> errs;
        std::string row;
        for (int note = 36; note <= 72; ++note) {
            const double f0 = 440 * std::pow(2.0, (note - 69) / 12.0);
            std::vector<float> in(size_t(4.2 * SR), 0.f);
            for (size_t i = 0; i < size_t(2 * SR); ++i) in[i] = 0.25f * float(std::sin(2 * M_PI * f0 * double(i) / SR)) * float(std::min(1.0, double(i) / 480));
            const auto out = run(s, in);
            const double c = peakCents(out, 2.05, 2.05 + tw, f0);
            if (std::isfinite(c)) errs.push_back(std::fabs(c));
            if (note % 3 == 0) { char b[32]; std::snprintf(b, sizeof b, " %d:%+.1f", note, c); row += b; }
        }
        double worst = 0, mean = 0;
        for (double e : errs) { worst = std::max(worst, e); mean += e / double(errs.size()); }
        // the same through an ideal reverb of the same RT60 (decaying Gaussian noise: every mode there is), over three
        // seeds: the tail of a held sine wanders off its note by about the ear's own limit (the tail lasts ~RT60,
        // so its spectrum is ~1/RT60 wide); that is the most any reverb can do
        double idealMean = 0, idealWorst = 0;
        if (wantIdeal && s.type != FX_GATED) {
            const size_t NN = 1 << 19;
            int cnt = 0;
            for (int seed = 1; seed <= 3; ++seed) {
                uint32_t z = uint32_t(seed) * 2654435761u;
                auto gauss = [&]() { double u = 0; for (int k = 0; k < 6; ++k) { z = z * 1664525u + 1013904223u; u += double(z) / 4294967296.0; } return (u - 3) * 1.4142; };
                std::vector<std::complex<double>> H(NN);
                for (size_t i = 0; i < size_t(9 * SR); ++i) H[i] = gauss() * std::pow(10.0, -3 * double(i) / SR / rtMid);
                meas::fft(H);
                for (int note = 36; note <= 72; ++note) {
                    const double f0 = 440 * std::pow(2.0, (note - 69) / 12.0);
                    std::vector<std::complex<double>> X(NN);
                    for (size_t i = 0; i < size_t(2 * SR); ++i) X[i] = std::sin(2 * M_PI * f0 * double(i) / SR) * std::min(1.0, double(i) / 480);
                    meas::fft(X);
                    for (size_t i = 0; i < NN; ++i) X[i] = std::conj(X[i] * H[i]);
                    meas::fft(X);
                    std::vector<float> y(size_t(4.2 * SR));
                    for (size_t i = 0; i < y.size(); ++i) y[i] = float(X[i].real() / double(NN));
                    const double c = std::fabs(peakCents(y, 2.05, 2.05 + tw, f0));
                    idealMean += c; idealWorst = std::max(idealWorst, c); ++cnt;
                }
            }
            idealMean /= cnt;
        }
        // warble while held
        auto warble = [&](int note) {
            const double f0 = 440 * std::pow(2.0, (note - 69) / 12.0);
            std::vector<float> in(size_t(2.2 * SR), 0.f);
            for (size_t i = 0; i < in.size(); ++i) in[i] = 0.25f * float(std::sin(2 * M_PI * f0 * double(i) / SR));
            const auto fr = pitch::track(run(s, in), SR);
            std::vector<double> c;
            for (const auto& f : fr) if (f.t > 0.8 && f.t < 1.9 && f.hz > 0) { double x = pitch::cents(f.hz, f0); x -= 1200 * std::round(x / 1200); c.push_back(x); }
            return c.size() > 10 ? (pitch::pct(c, 95) - pitch::pct(c, 5)) / 2 : -1.0;
        };
        // CPU
        std::vector<float> noise(size_t(10 * SR));
        uint32_t z = 1;
        for (auto& x : noise) { z = z * 1664525u + 1013904223u; x = float(int32_t(z)) / 2147483648.f * 0.2f; }
        const auto t0 = std::chrono::steady_clock::now();
        const auto o = run(s, noise);
        if (s.type == FX_GATED) row = " (the gate closes the tail)";
        const double ns = std::chrono::duration<double, std::nano>(std::chrono::steady_clock::now() - t0).count() / double(noise.size());
        std::printf("%-11s tail worst %5.1f mean %4.1f cents (an ideal reverb: worst %.1f mean %.1f) |%s\n            warble C3 %.1f C4 %.1f | RT60 125..4k:%s s | %.0f ns/sample (%.2f%% of a core)%s\n",
                    s.name, worst, mean, idealWorst, idealMean, row.c_str(), warble(48), warble(60), rt.c_str(), ns, ns * SR / 1e7, o.empty() ? "" : "");
    }
    return 0;
}
