// The singing voice's TUBE tract data (spec section 21.3): writes src/stellate88/TractData.h.
//
// Story's modal form of the vocal tract (Story & Titze 1998, Story 2005): the area A(x) = pi/4 [Omega(x) + q1 phi1(x)
// + q2 phi2(x)]^2, Omega the mean "diameter" of a speaker's vowels and phi1, phi2 the first two principal components
// of their deviations from it. Story derived his from MRI area functions of a male speaker's vowels (Story, Titze and
// Hoffman 1996; Story 2008). Those tables are not reproduced here: the vowel area functions below are reconstructions
// with the features those data have (the epilarynx's narrow 2 cm above the glottis; /i/ with a wide pharynx and a narrow
// palate; /a/ with a narrow pharynx and a wide mouth; /u/ with a velar constriction and small lips ...), 17.5 cm long,
// 44 sections as Story's. Their principal components are taken as he took his, and the (q1, q2) of each vowel are
// then fitted, through this tube (tube::Core, the engine's own), to the formants the phoneme table gives the vowel
// (Peterson and Barney's men, as Klatt used them), so all three engines aim at the same vowels.
//
// Also written: the (q1, q2) plane's formants on a grid (F1..F3 and their bandwidths at 17.5 cm), for KLATT and FOF to
// follow the vowel square, for the singer's F1 tuning and for finding any vowel's (q1, q2) from its formants.
//
// Run: build/s88tractfit > src/stellate88/TractData.h   (prints its fit to stderr)
#include "../src/stellate88/Tube.h"
#include <algorithm>
#include <cmath>
#include <complex>
#include <cstdio>
#include <string>
#include <vector>

using namespace s88;
using tube::NS;

namespace {
struct Knot { float s, a; };
struct VowelDef { const char* k; float f1, f2; std::vector<Knot> knots; };
// glottis (s = 0) to lips (s = 1), cm2
const std::vector<VowelDef> VOWELS = {
    { "IY", 280, 2250, { { 0, .5f }, { .06f, .6f }, { .12f, 1.2f }, { .18f, 3.5f }, { .3f, 5.5f }, { .45f, 5.5f }, { .55f, 3.5f }, { .65f, 1.2f }, { .72f, .45f }, { .82f, .35f }, { .9f, .7f }, { .96f, 1.3f }, { 1, 1.5f } } },
    { "IH", 400, 1920, { { 0, .5f }, { .06f, .6f }, { .12f, 1.2f }, { .2f, 3.f }, { .35f, 4.f }, { .5f, 3.6f }, { .62f, 2.f }, { .72f, .9f }, { .82f, .7f }, { .9f, 1.2f }, { 1, 1.8f } } },
    { "E", 440, 1980, { { 0, .5f }, { .06f, .6f }, { .12f, 1.1f }, { .2f, 2.6f }, { .35f, 3.4f }, { .5f, 3.2f }, { .62f, 2.f }, { .74f, 1.f }, { .84f, .9f }, { .92f, 1.4f }, { 1, 2.f } } },
    { "EH", 550, 1770, { { 0, .5f }, { .06f, .6f }, { .12f, 1.f }, { .22f, 2.2f }, { .38f, 2.6f }, { .52f, 2.8f }, { .64f, 2.4f }, { .76f, 1.6f }, { .86f, 1.6f }, { .94f, 2.2f }, { 1, 2.8f } } },
    { "AE", 690, 1660, { { 0, .5f }, { .06f, .6f }, { .12f, .9f }, { .22f, 1.4f }, { .35f, 1.4f }, { .5f, 2.2f }, { .62f, 3.2f }, { .75f, 3.6f }, { .88f, 3.8f }, { 1, 4.2f } } },
    { "AA", 710, 1100, { { 0, .5f }, { .06f, .6f }, { .12f, .8f }, { .22f, .8f }, { .32f, .7f }, { .42f, 1.f }, { .52f, 2.f }, { .62f, 3.8f }, { .74f, 5.5f }, { .86f, 5.8f }, { .95f, 5.f }, { 1, 4.2f } } },
    { "AO", 590, 880, { { 0, .5f }, { .06f, .6f }, { .12f, .9f }, { .25f, 1.f }, { .38f, .8f }, { .48f, 1.4f }, { .58f, 2.8f }, { .7f, 4.2f }, { .82f, 4.f }, { .92f, 2.6f }, { 1, 1.6f } } },
    { "OW", 540, 960, { { 0, .5f }, { .06f, .6f }, { .12f, 1.2f }, { .25f, 2.2f }, { .4f, 2.f }, { .5f, 1.2f }, { .58f, 1.4f }, { .7f, 3.2f }, { .82f, 3.6f }, { .92f, 2.f }, { 1, .9f } } },
    { "UH", 450, 1030, { { 0, .5f }, { .06f, .6f }, { .12f, 1.3f }, { .25f, 3.f }, { .42f, 3.2f }, { .55f, 1.6f }, { .62f, 1.2f }, { .72f, 2.2f }, { .84f, 2.8f }, { .94f, 1.8f }, { 1, 1.2f } } },
    { "UW", 310, 870, { { 0, .5f }, { .06f, .6f }, { .12f, 1.5f }, { .25f, 4.f }, { .42f, 4.5f }, { .54f, 2.f }, { .6f, .7f }, { .66f, .8f }, { .76f, 3.f }, { .86f, 3.6f }, { .95f, 1.5f }, { 1, .4f } } },
    { "AH", 620, 1220, { { 0, .5f }, { .06f, .6f }, { .12f, .9f }, { .25f, 1.3f }, { .38f, 1.3f }, { .5f, 2.2f }, { .62f, 3.2f }, { .75f, 3.6f }, { .88f, 3.4f }, { 1, 3.2f } } },
    { "ER", 470, 1380, { { 0, .5f }, { .06f, .6f }, { .12f, 1.f }, { .25f, 1.8f }, { .38f, 1.2f }, { .5f, 2.2f }, { .62f, 2.4f }, { .72f, 1.6f }, { .8f, .6f }, { .86f, 1.8f }, { .94f, 1.6f }, { 1, 1.2f } } },
    { "AX", 500, 1400, { { 0, .5f }, { .06f, .6f }, { .12f, 1.2f }, { .2f, 2.5f }, { .5f, 3.f }, { .8f, 3.f }, { 1, 2.6f } } },
};

void areaOf(const std::vector<Knot>& k, float* a) {
    for (int i = 0; i < NS; ++i) {
        const float s = float(i) / (NS - 1);
        size_t j = 0;
        while (j + 2 < k.size() && k[j + 1].s < s) ++j;
        const float f = std::clamp((s - k[j].s) / std::max(1e-6f, k[j + 1].s - k[j].s), 0.f, 1.f);
        a[i] = k[j].a + (k[j + 1].a - k[j].a) * f;
    }
}

void fft(std::vector<std::complex<double>>& a) {
    const size_t n = a.size();
    for (size_t i = 1, j = 0; i < n; ++i) { size_t bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) std::swap(a[i], a[j]); }
    for (size_t len = 2; len <= n; len <<= 1) {
        const double ang = -2 * M_PI / double(len);
        for (size_t i = 0; i < n; i += len) for (size_t k = 0; k < len / 2; ++k) {
            const auto w = std::polar(1.0, ang * double(k));
            const auto u = a[i + k], v = a[i + k + len / 2] * w;
            a[i + k] = u + v; a[i + k + len / 2] = u - v;
        }
    }
}

struct Formants { float f[4] = {}, b[4] = {}; int n = 0; };

// the tube's formants: its impulse response (a closed glottis, no noise), its spectrum, the peaks from 120 Hz to 5 kHz
Formants formantsOf(const float* area, float len = 17.5f) {
    static tube::Core<L4> t;
    constexpr double SR = 48000;
    t.prepare(SR);
    t.shape(0, area, len, 0, 0, true);
    for (int i = 1; i < 4; ++i) t.shape(i, area, len, 0, 0, false);
    const int L = 8192, M = 65536;
    std::vector<std::complex<double>> X(M, 0.0);
    const float z[4] = { 0, 0, 0, 0 }, one[4] = { 1, 1, 1, 1 };
    for (int n = 0; n < L; ++n) {
        float src[4] = { n == 0 ? 1.f : 0.f, 0, 0, 0 }, out[4];
        t.run(src, z, z, z, z, out);
        X[size_t(n)] = out[0];
    }
    (void)one;
    fft(X);
    std::vector<double> m(M / 2);
    for (int k = 0; k < M / 2; ++k) m[size_t(k)] = 20 * std::log10(std::abs(X[size_t(k)]) + 1e-12);
    Formants F;
    const double bin = SR / M;
    for (int k = int(120 / bin); k < int(5000 / bin) && F.n < 4; ++k) {
        if (m[size_t(k)] > m[size_t(k - 1)] && m[size_t(k)] >= m[size_t(k + 1)]) {
            // prominence: 2 dB over the lower of the two minima within 300 Hz
            double lo1 = m[size_t(k)], lo2 = m[size_t(k)];
            for (int q = k; q > std::max(1, k - int(300 / bin)); --q) lo1 = std::min(lo1, m[size_t(q)]);
            for (int q = k; q < std::min(M / 2 - 1, k + int(300 / bin)); ++q) lo2 = std::min(lo2, m[size_t(q)]);
            if (m[size_t(k)] - std::max(lo1, lo2) < 1.5) continue;
            int a = k, b = k; // -3 dB
            while (a > 1 && m[size_t(a)] > m[size_t(k)] - 3) --a;
            while (b < M / 2 - 1 && m[size_t(b)] > m[size_t(k)] - 3) ++b;
            // the peak, parabolic
            const double y0 = m[size_t(k - 1)], y1 = m[size_t(k)], y2 = m[size_t(k + 1)], d = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2);
            F.f[F.n] = float((k + d) * bin);
            F.b[F.n] = float((b - a) * bin);
            ++F.n;
        }
    }
    return F;
}

constexpr double LAMBDA = 0.004; // the pull toward a vowel's own shape, against its formants' log error squared

struct Modes { float om[NS], p1[NS], p2[NS]; };
void areaFromQ(const Modes& M, float q1, float q2, float* a) {
    // (no vowel narrower than 0.2 cm2, as Tract.h: the consonants' gestures close the tract, the vowels do not)
    for (int i = 0; i < NS; ++i) { const float d = std::max(0.5f, M.om[i] + q1 * M.p1[i] + q2 * M.p2[i]); a[i] = float(M_PI / 4) * d * d; }
}
double err(const Formants& F, float t1, float t2) {
    if (F.n < 2) return 1e9;
    const double e1 = std::log(F.f[0] / t1), e2 = std::log(F.f[1] / t2);
    return e1 * e1 + e2 * e2;
}
} // namespace

int main() {
    const int nv = int(VOWELS.size());
    // the diameters
    std::vector<std::vector<double>> D(static_cast<size_t>(nv), std::vector<double>(static_cast<size_t>(NS)));
    for (int v = 0; v < nv; ++v) {
        float a[NS];
        areaOf(VOWELS[size_t(v)].knots, a);
        for (int i = 0; i < NS; ++i) D[size_t(v)][size_t(i)] = std::sqrt(4 * a[i] / M_PI);
    }
    Modes M;
    for (int i = 0; i < NS; ++i) { double s = 0; for (int v = 0; v < nv; ++v) s += D[size_t(v)][size_t(i)]; M.om[i] = float(s / nv); }
    // the principal components (power iteration on the covariance, the first deflated for the second)
    std::vector<std::vector<double>> Cv(size_t(NS), std::vector<double>(size_t(NS), 0.0));
    for (int v = 0; v < nv; ++v) for (int i = 0; i < NS; ++i) for (int j = 0; j < NS; ++j)
        Cv[size_t(i)][size_t(j)] += (D[size_t(v)][size_t(i)] - M.om[i]) * (D[size_t(v)][size_t(j)] - M.om[j]) / nv;
    double lam[2] = {};
    std::vector<std::vector<double>> P(2, std::vector<double>(NS, 1.0));
    for (int c = 0; c < 2; ++c) {
        std::vector<double>& p = P[size_t(c)];
        for (int i = 0; i < NS; ++i) p[size_t(i)] = std::sin(0.3 * (i + 1) * (c + 1));
        for (int it = 0; it < 500; ++it) {
            std::vector<double> q(NS, 0);
            for (int i = 0; i < NS; ++i) for (int j = 0; j < NS; ++j) q[size_t(i)] += Cv[size_t(i)][size_t(j)] * p[size_t(j)];
            double n = 0;
            for (double x : q) n += x * x;
            n = std::sqrt(n);
            lam[c] = n;
            for (int i = 0; i < NS; ++i) p[size_t(i)] = q[size_t(i)] / n;
        }
        // sign: phi1 positive at the mouth (an open mouth), phi2 positive in the pharynx
        const double ref = c == 0 ? p[size_t(NS * 3 / 4)] : p[size_t(NS / 3)];
        if (ref < 0) for (double& x : p) x = -x;
        for (int i = 0; i < NS; ++i) for (int j = 0; j < NS; ++j) Cv[size_t(i)][size_t(j)] -= lam[c] * p[size_t(i)] * p[size_t(j)];
    }
    for (int i = 0; i < NS; ++i) { M.p1[i] = float(P[0][size_t(i)]); M.p2[i] = float(P[1][size_t(i)]); }
    double total = 0;
    for (int v = 0; v < nv; ++v) for (int i = 0; i < NS; ++i) total += std::pow(D[size_t(v)][size_t(i)] - M.om[i], 2) / nv;
    std::fprintf(stderr, "modes: phi1 %.0f%% of the variance, phi2 %.0f%% (together %.0f%%)\n", 100 * lam[0] / total, 100 * lam[1] / total, 100 * (lam[0] + lam[1]) / total);
    // each vowel: its projection, then (q1, q2) fitted to its formants
    float qv[64][2];
    float qlo[2] = { 1e9f, 1e9f }, qhi[2] = { -1e9f, -1e9f };
    double worst = 0, sum = 0;
    std::fprintf(stderr, "%-3s %16s %16s %14s %14s %8s\n", "", "projected q", "fitted q", "target F1 F2", "tube F1 F2", "F3");
    for (int v = 0; v < nv; ++v) {
        const VowelDef& vd = VOWELS[size_t(v)];
        float q[2] = { 0, 0 };
        for (int i = 0; i < NS; ++i) { q[0] += float((D[size_t(v)][size_t(i)] - M.om[i]) * M.p1[i]); q[1] += float((D[size_t(v)][size_t(i)] - M.om[i]) * M.p2[i]); }
        const float q0[2] = { q[0], q[1] };
        float a[NS];
        // the error in F1 and F2 (log), and a pull toward the projection (a vowel stays a shape a tract has)
        auto cost = [&](const float* qq) { areaFromQ(M, qq[0], qq[1], a); return err(formantsOf(a), vd.f1, vd.f2) + LAMBDA * ((qq[0] - q0[0]) * (qq[0] - q0[0]) + (qq[1] - q0[1]) * (qq[1] - q0[1])); };
        double e = cost(q);
        for (float step = 0.4f; step > 0.002f; step *= 0.6f) { // a pattern search
            bool moved = true;
            while (moved) {
                moved = false;
                for (int d = 0; d < 4; ++d) {
                    const float t[2] = { q[0] + (d == 0 ? step : d == 1 ? -step : 0), q[1] + (d == 2 ? step : d == 3 ? -step : 0) };
                    const double et = cost(t);
                    if (et < e) { e = et; q[0] = t[0]; q[1] = t[1]; moved = true; }
                }
            }
        }
        areaFromQ(M, q[0], q[1], a);
        const Formants F = formantsOf(a);
        const double e1 = 100 * std::fabs(F.f[0] / vd.f1 - 1), e2 = 100 * std::fabs(F.f[1] / vd.f2 - 1);
        worst = std::max({ worst, e1, e2 });
        sum += e1 + e2;
        float amin = 1e9f, amax = 0;
        for (int i = 4; i < NS; ++i) { amin = std::min(amin, a[i]); amax = std::max(amax, a[i]); }
        std::fprintf(stderr, "%-3s %7.2f %7.2f  %7.2f %7.2f  %6.0f %6.0f  %6.0f %6.0f  %6.0f %6.0f (%.1f%%, %.1f%%) area %.2f..%.2f B %.0f %.0f %.0f\n", vd.k, q0[0], q0[1], q[0], q[1], vd.f1, vd.f2, F.f[0], F.f[1], F.f[2], F.f[3], e1, e2, amin, amax, F.b[0], F.b[1], F.b[2]);
        qv[v][0] = q[0]; qv[v][1] = q[1];
        for (int c = 0; c < 2; ++c) { qlo[c] = std::min(qlo[c], q[c]); qhi[c] = std::max(qhi[c], q[c]); }
    }
    std::fprintf(stderr, "fit: mean error %.1f%%, worst %.1f%%\n", sum / (2 * nv), worst);
    // the square: the vowels' span and a margin
    float lo[2], hi[2];
    for (int c = 0; c < 2; ++c) { const float m = 0.25f * (qhi[c] - qlo[c]); lo[c] = qlo[c] - m; hi[c] = qhi[c] + m; }
    constexpr int G = 33;
    static float grid[G][G][6];
    for (int y = 0; y < G; ++y) for (int x = 0; x < G; ++x) {
        const float q1 = lo[0] + (hi[0] - lo[0]) * x / (G - 1), q2 = lo[1] + (hi[1] - lo[1]) * y / (G - 1);
        float a[NS];
        areaFromQ(M, q1, q2, a);
        const Formants F = formantsOf(a);
        for (int k = 0; k < 3; ++k) { grid[y][x][k] = F.n > k ? F.f[k] : (k == 0 ? 500.f : k == 1 ? 1500.f : 2500.f); grid[y][x][3 + k] = F.n > k ? std::clamp(F.b[k], 30.f, 400.f) : 150.f; }
        if (x > 0 && F.n < 3) for (int k = 0; k < 3; ++k) { grid[y][x][k] = grid[y][x - 1][k]; grid[y][x][3 + k] = grid[y][x - 1][3 + k]; } // (a missing peak: the neighbour's)
    }
    // ---- the header
    auto arr = [&](const char* name, const float* v, int n) {
        std::printf("inline constexpr float %s[%d] = {", name, n);
        for (int i = 0; i < n; ++i) std::printf("%s%.5ff%s", i % 8 ? " " : "\n    ", v[i], i + 1 < n ? "," : "");
        std::printf("\n};\n");
    };
    std::printf("// Generated by tools/tract_fit.cpp (build/s88tractfit > src/stellate88/TractData.h): do not edit. Spec section 21.3.\n");
    std::printf("// Story's modal tract: A(x) = pi/4 [OMEGA(x) + q1 PHI1(x) + q2 PHI2(x)]^2, 44 points glottis to lips, a 17.5 cm tract.\n");
    std::printf("#pragma once\n\nnamespace s88 {\nnamespace tract {\n\n");
    arr("OMEGA", M.om, NS);
    arr("PHI1", M.p1, NS);
    arr("PHI2", M.p2, NS);
    std::printf("// the vowels' (q1, q2), fitted to the phoneme table's F1 and F2\nstruct VowelQ { const char* k; float q1, q2; };\ninline constexpr VowelQ VOWEL_Q[%d] = {\n", nv);
    for (int v = 0; v < nv; ++v) std::printf("    { \"%s\", %.4ff, %.4ff },\n", VOWELS[size_t(v)].k, qv[v][0], qv[v][1]);
    std::printf("};\n// the vowel square: (q1, q2) from Q1_LO..Q1_HI, Q2_LO..Q2_HI on a %dx%d grid of F1 F2 F3 B1 B2 B3 (Hz, 17.5 cm)\n", G, G);
    std::printf("inline constexpr float Q1_LO = %.4ff, Q1_HI = %.4ff, Q2_LO = %.4ff, Q2_HI = %.4ff;\ninline constexpr int GRID = %d;\n", lo[0], hi[0], lo[1], hi[1], G);
    std::printf("inline constexpr float FGRID[%d][%d][6] = {\n", G, G);
    for (int y = 0; y < G; ++y) {
        std::printf("    {");
        for (int x = 0; x < G; ++x) std::printf("%s{%.0f,%.0f,%.0f,%.0f,%.0f,%.0f}", x ? "," : "", grid[y][x][0], grid[y][x][1], grid[y][x][2], grid[y][x][3], grid[y][x][4], grid[y][x][5]);
        std::printf("},\n");
    }
    std::printf("};\n\n} // namespace tract\n} // namespace s88\n");
    return 0;
}
