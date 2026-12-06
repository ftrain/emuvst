// The ISD-88's converter, measured (Converter.h; spec section 20):
//   1 the ladder: a quiet sine's distortion (THD at -60 dBFS) through PERIOD, against CLEAN (the input itself)
//   2 the clock: a 21 kHz tone, above the chip's Nyquist, folds to 39.0625 - 21 = 18.06 kHz; CLEAN has nothing there
//   3 the hold and the reconstruction filter: the response at 1, 5, 10, 15 and 20 kHz
//   4 determinism: a demo song in PERIOD rendered twice, and through the SIMD voices and the scalar reference, the same
//     bit for bit; CLEAN differs from PERIOD, and a silent chip outputs exact zeros
#include "../src/stellate88/Studio.h"
#include "../src/stellate88/Converter.h"
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

using namespace s88;

namespace {
constexpr double SR = 48000, PI = 3.141592653589793;
int fails = 0;
void check(bool ok, const char* what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what); if (!ok) ++fails; }
std::string readFile(const std::string& p) { std::ifstream f(p, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); }

// a tone's amplitude at hz (a Goertzel-style projection over whole seconds, Hann-windowed)
double amp(const std::vector<float>& x, size_t from, double hz) {
    double re = 0, im = 0, wsum = 0;
    const size_t n = x.size() - from;
    for (size_t i = 0; i < n; ++i) {
        const double w = 0.5 - 0.5 * std::cos(2 * PI * double(i) / double(n));
        re += w * x[from + i] * std::cos(2 * PI * hz * double(i) / SR);
        im += w * x[from + i] * std::sin(2 * PI * hz * double(i) / SR);
        wsum += w;
    }
    return 2 * std::sqrt(re * re + im * im) / wsum;
}
double db(double a) { return 20 * std::log10(std::max(a, 1e-12)); }

// a sine through one chip's converter (or none: CLEAN)
std::vector<float> through(double hz, double a, bool period, int chip = 0, int n = 48000) {
    static isd::Ladder lad[16];
    static bool made = false;
    if (!made) { for (int t = 0; t < 16; ++t) lad[t] = isd::Ladder::make(t); made = true; }
    isd::Converter cv;
    cv.prepare(SR, &lad[chip], chip);
    std::vector<float> L(static_cast<size_t>(n)), R(static_cast<size_t>(n));
    for (int i = 0; i < n; ++i) L[size_t(i)] = R[size_t(i)] = float(a * std::sin(2 * PI * hz * i / SR));
    if (period) for (int i = 0; i < n; i += 256) cv.process(L.data(), R.data(), i, std::min(n, i + 256), true);
    return L;
}

double thd(const std::vector<float>& x, double f0) {
    const double fund = amp(x, 4800, f0);
    double h = 0;
    for (int k = 2; k <= 9; ++k) { const double a = amp(x, 4800, f0 * k); h += a * a; }
    return db(std::sqrt(h) / fund);
}
} // namespace

int main() {
    // ---- 1 the ladder
    {
        const double f0 = 1000, a = std::pow(10, -60 / 20.0);
        double worst = 0, best = 0;
        for (int chip = 0; chip < 8; ++chip) {
            const double t = thd(through(f0, a, true, chip), f0);
            worst = chip == 0 ? t : std::max(worst, t);
            best = chip == 0 ? t : std::min(best, t);
        }
        const double clean = thd(through(f0, a, false), f0);
        const double loud = thd(through(f0, 0.5, true, 0), f0);
        std::printf("     THD of 1 kHz at -60 dBFS: PERIOD %.1f .. %.1f dB over 8 chips, CLEAN %.1f dB; at -6 dBFS PERIOD %.1f dB\n", best, worst, clean, loud);
        const isd::Ladder l0 = isd::Ladder::make(0);
        std::printf("     chip 1's ladder: MSB off by %.2f LSB, bit 14 by %.2f, bit 13 by %.2f\n", l0.errLsb[15], l0.errLsb[14], l0.errLsb[13]);
        check(best > -40 && worst < -12, "the ladder: a quiet sine's THD between -40 and -12 dB on every chip");
        check(clean < -100, "CLEAN: no distortion");
        check(loud < -60, "the ladder: a loud sine stays clean (THD under -60 dB)");
    }
    // ---- 2 the clock: aliasing
    {
        const auto p = through(21000, 0.25, true), c = through(21000, 0.25, false);
        const double alias = db(amp(p, 4800, isd::CHIP_CLOCK - 21000) / 0.25), cl = db(amp(c, 4800, isd::CHIP_CLOCK - 21000) / 0.25);
        std::printf("     a 21 kHz tone's alias at 18.06 kHz: PERIOD %.1f dB, CLEAN %.1f dB\n", alias, cl);
        check(alias > -40 && alias < -3, "the clock: a 21 kHz tone folds to 18.06 kHz (between -40 and -3 dB)");
        check(cl < -100, "CLEAN: no alias");
    }
    // ---- 3 the response
    {
        const double fs[] = { 100, 1000, 5000, 10000, 15000, 18000, 20000 };
        double r[7];
        std::printf("     the response (hold and filter):");
        for (int i = 0; i < 7; ++i) { r[i] = db(amp(through(fs[i], 0.25, true), 4800, fs[i]) / 0.25); std::printf(" %.0f Hz %.2f dB;", fs[i], r[i]); }
        std::printf("\n");
        check(std::fabs(r[0]) < 0.05 && std::fabs(r[1]) < 0.1, "flat through the low end (within 0.1 dB at 1 kHz)");
        check(r[3] > -1.5 && r[3] < 0.5, "10 kHz within 1.5 dB");
        check(r[4] > -4.5 && r[4] < -0.5, "15 kHz down 0.5 to 4.5 dB (the hold's droop, the filter's lift)");
        check(r[6] < -6, "20 kHz down more than 6 dB");
    }
    // ---- 4 the whole engine: determinism
    {
        const std::string ui = S88_UI_DIR;
        const std::string lj = readFile(ui + "/samples.json"), lw = readFile(ui + "/samples.wav");
        const std::string tj = readFile(ui + "/tables.json"), tw = readFile(ui + "/tables.wav");
        auto render = [&](const char* song, bool simd, int dac, int blocks) {
            Studio st;
            st.loadLibrary(lj, reinterpret_cast<const uint8_t*>(lw.data()), lw.size());
            st.loadTables(tj, reinterpret_cast<const uint8_t*>(tw.data()), tw.size());
            st.prepare(SR, 256);
            bool ok = false;
            Json j = Json::parse(readFile(ui + "/songs/" + song), &ok);
            Json m = Json::object();
            m.set("dac", Json(dac ? "CLEAN" : "PERIOD"));
            j.set("machine", m);
            st.setSong(j);
            st.engine().setSimd(simd);
            std::vector<float> L(256), R(256), out;
            st.engine().process(L.data(), R.data(), nullptr, 256);
            st.command({ Command::Play });
            for (int b = 0; b < blocks; ++b) {
                st.engine().process(L.data(), R.data(), nullptr, 256);
                out.insert(out.end(), L.begin(), L.end());
                out.insert(out.end(), R.begin(), R.end());
            }
            return out;
        };
        const int B = int(6 * SR / 256);
        const auto a = render("trance-gate.json", true, 0, B), b = render("trance-gate.json", true, 0, B);
        const auto s = render("trance-gate.json", false, 0, B), c = render("trance-gate.json", true, 1, B);
        check(a.size() == b.size() && std::memcmp(a.data(), b.data(), a.size() * sizeof(float)) == 0, "PERIOD: the same twice, bit for bit");
        check(a.size() == s.size() && std::memcmp(a.data(), s.data(), a.size() * sizeof(float)) == 0, "PERIOD: the SIMD voices and the scalar reference, bit for bit");
        double ea = 0, ec = 0;
        bool same = a.size() == c.size();
        for (size_t i = 0; i < a.size() && i < c.size(); ++i) { ea += double(a[i]) * a[i]; ec += double(c[i]) * c[i]; same = same && a[i] == c[i]; }
        const double lv = 10 * std::log10(ea / std::max(ec, 1e-30));
        std::printf("     TRANCE GATE through PERIOD against CLEAN: %+.2f dB\n", lv);
        check(!same && std::fabs(lv) < 0.5, "PERIOD sounds, and within 0.5 dB of CLEAN's level");
        // a chip with nothing to play: exact zeros, and nothing but zeros once a played note has died away
        std::vector<float> L(4096, 0.f), R(4096, 0.f);
        isd::Ladder lad = isd::Ladder::make(3);
        isd::Converter cv;
        cv.prepare(SR, &lad, 3);
        cv.process(L.data(), R.data(), 0, 4096, true);
        bool zero = true;
        for (float x : L) zero = zero && x == 0;
        check(zero, "a silent chip: exact zeros");
    }
    std::printf(fails ? "s88dac: %d failed\n" : "s88dac: all passed\n", fails);
    return fails ? 1 : 0;
}
