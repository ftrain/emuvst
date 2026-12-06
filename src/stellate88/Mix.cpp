#include "Mix.h"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace s88 {

const char* const ROLE_NAMES[ROLE_COUNT] = { "AUTO", "DRUMS", "BASS", "LEAD", "VOICE", "PAD", "KEYS", "OTHER" };

int roleIndex(const std::string& name) {
    for (int i = 0; i < ROLE_COUNT; ++i) if (name == ROLE_NAMES[i]) return i;
    return ROLE_AUTO;
}

int inferRole(const Track& t) {
    if (t.role > ROLE_AUTO && t.role < ROLE_COUNT) return t.role;
    if (t.mode == MODE_DRUMS) return ROLE_DRUMS;
    for (const Op& o : t.patch.ops) if (o.type == OP_VOICE) return ROLE_VOICE;
    auto has = [&](const char* w) { return t.name.find(w) != std::string::npos; };
    if (has("BASS") || has("SUB")) return ROLE_BASS;
    if (has("RISER") || has("FX") || has("NOISE") || has("SWEEP")) return ROLE_OTHER;
    // the notes: their middle pitch, their mean length
    int hist[128] = {};
    long count = 0;
    double steps = 0;
    for (const Pattern& p : t.patterns)
        for (const NoteEv& n : p.notes) { ++hist[std::clamp(n.n, 0, 127)]; ++count; steps += n.l; }
    int med = 60;
    if (count > 0) for (long acc = 0, k = 0; k < 128; ++k) { acc += hist[k]; if (acc * 2 >= count) { med = int(k); break; } }
    if (count > 0 && med < 48) return ROLE_BASS;
    if (has("LEAD")) return ROLE_LEAD;
    if (has("PAD") || has("CHOIR") || has("STRING") || has("ORGAN")) return ROLE_PAD;
    if (has("KEYS") || has("PIANO") || has("STAB") || has("CHORD") || has("EP")) return ROLE_KEYS;
    if (t.mode != MODE_POLY) return ROLE_LEAD;
    const double meanLen = count > 0 ? steps / double(count) : 1;
    float attack = 0;
    for (const Op& o : t.patch.ops) if (o.type != OP_OFF) attack = std::max(attack, o.env.a);
    return meanLen >= 4 || attack > 120 ? ROLE_PAD : ROLE_KEYS;
}

// ====================================================================== drive and resonance compensation
namespace {
// dB to add, measured on the rev A voice at C3 (rev B's ZDF filters and ADAA drive measure the same, within 0.2 dB) (a saw and a sine, cutoff 110 and 70, averaged): see Mix.h
constexpr float DRIVE_DB[6] = { 0, -0.45f, 0.2f, 0.9f, 1.6f, 2.15f };      // drive 0, 20 .. 100
constexpr float LADDER_RES_DB[5] = { 0, 1.45f, 2.7f, 3.5f, 3.9f };        // the 24 dB ladder, resonance 0, 25 .. 100
constexpr float ACID_RES_DB[5] = { 0, 2.2f, 3.6f, 4.5f, 4.9f };          // rev B's ACID 24 (the saturating ladder)
constexpr float SVF_RES_DB[5] = { 0, -0.1f, -0.3f, -0.55f, -0.9f };       // the 12 dB state-variable modes
float lerpTable(const float* t, int n, float x01) {
    const float x = clampf(x01, 0, 1) * float(n - 1);
    const int i = std::min(n - 2, int(x));
    return t[i] + (t[i + 1] - t[i]) * (x - float(i));
}
inline float dbToLin(float db) { return std::pow(10.f, db / 20); }
inline float linToDb(float x) { return x > 1e-10f ? 20 * std::log10(x) : -200.f; }
inline float msToDb(float ms) { return ms > 1e-10f ? 10 * std::log10(ms) : -100.f; }
// fast log2 and exp2 for the control path (within 0.01 dB), so the arbiter's 1500 decisions a second per track cost nothing
inline float fastLog2(float x) {
    uint32_t b;
    std::memcpy(&b, &x, 4);
    const float e = float(int((b >> 23) & 255) - 128);
    b = (b & 0x007FFFFFu) | 0x3F800000u; // the mantissa, 1..2
    float m;
    std::memcpy(&m, &b, 4);
    return e + (-0.34484843f * m + 2.02466578f) * m - 0.67487759f; // (the exponent less 128, so this part is 1..2)
}
inline float fastDb10(float ratio) { return ratio > 1e-12f ? 3.0103f * fastLog2(ratio) : -120.f; } // 10 log10
inline float fastDbToLin(float db) { // 10^(db / 20)
    const float x = db * 0.16609640f; // log2(10) / 20
    const float fl = std::floor(x), f = x - fl;
    const float p = 1 + f * (0.69606564f + f * (0.22449433f + f * 0.07944023f)); // 2^f on 0..1
    return std::ldexp(p, int(fl));
}
} // namespace

float loudnessCompDb(int filter, float drive, float res) {
    float db = lerpTable(DRIVE_DB, 6, drive / 100);
    if (filter == 2) db += lerpTable(LADDER_RES_DB, 5, res / 100);
    else if (filter == 6) db += lerpTable(ACID_RES_DB, 5, res / 100);
    else if (filter > 0) db += lerpTable(SVF_RES_DB, 5, res / 100);
    return db;
}

// ====================================================================== the arbiter
void Arbiter::Svf::set(double hz, double q, double rate) {
    const double gg = std::tan(PI * std::min(hz, rate * 0.45) / rate);
    g = float(gg);
    k = float(1 / q);
    a1 = float(1 / (1 + gg * (gg + 1 / q)));
    a2 = float(gg) * a1;
    a3 = float(gg) * a2;
}

namespace {
constexpr int PIECE = 32; // the arbiter's step: analysis and gain every 32 samples (0.7 ms at 48 kHz)
constexpr double AN_HZ[numBands] = { 120, 280, 1000, 3500, 7500 };
constexpr double AN_Q[numBands] = { 0.7071, 0.8, 0.7, 0.9, 0.7071 };
} // namespace

void Arbiter::prepare(double rate) {
    sr = rate;
    const double hr = sr / 2; // the analyser runs at half rate
    for (auto& t : ts) {
        for (int b = 0; b < numBands; ++b) {
            Svf f;
            f.set(AN_HZ[b], AN_Q[b], hr);
            t.an.a1[b] = f.a1; t.an.a2[b] = f.a2; t.an.a3[b] = f.a3;
            t.an.m0[b] = b == BAND_AIR ? 1.f : 0.f;                                  // AIR: the high-pass, x - k bp - lp
            t.an.m1[b] = b == BAND_SUB ? 0.f : b == BAND_AIR ? -f.k : f.k;            // the bands between: k bp (unity peak)
            t.an.m2[b] = b == BAND_SUB ? 1.f : b == BAND_AIR ? -1.f : 0.f;            // SUB: the low-pass
        }
    }
    const double piece = PIECE / sr;
    auto k = [&](double secs) { return float(1 - std::exp(-piece / secs)); };
    envA = k(0.001); envR = k(0.045);   // fast band envelopes: the kick's hit
    slowK = k(0.25);                   // slow: what a track usually has in a band
    keyA = k(0.005); keyR = k(0.15);   // the voice or lead's presence key
    gAtt = k(0.0015); gRel = k(0.07);  // the dip itself
    compK = k(0.05);
    reset();
}

void Arbiter::reset() {
    for (auto& t : ts) {
        for (int b = 0; b < 8; ++b) t.an.ic1[b] = t.an.ic2[b] = 0;
        for (auto& f : t.eq) f.ic1 = f.ic2 = 0;
        for (int b = 0; b < numBands; ++b) t.env[b] = t.slow[b] = 0;
        t.g = 1; t.comp = 1; t.compTarget = 1; t.half = 0; t.eqBand = -1; t.quiet = true;
    }
    kickKey = leadKey = 0;
}

void Arbiter::process(const Song& S, float* const* L, float* const* R, const float* gain, const float* drive, const float* res, int n, MixStatus& st,
                      const int* prog) {
    const int nt = std::clamp(S.nTracks, 0, numTracks);
    const float amount = clampf(S.mix.arbiter, 0, 100) / 100;
    // the tracks' roles, their EQs, their compensation and whether they sound at all this block
    for (int t = 0; t < nt; ++t) {
        const Track& tr = S.tracks[size_t(t)];
        TrackState& s = ts[t];
        const int role = tr.roleNow;
        st.role[t] = role;
        const int band = !tr.arbiter || amount <= 0 ? -1 : role == ROLE_BASS ? BAND_SUB : role == ROLE_PAD || role == ROLE_KEYS ? BAND_PRES : -1;
        if (band != s.eqBand) { s.eqBand = band; s.eqA = -1; for (auto& f : s.eq) f.ic1 = f.ic2 = 0; }
        st.duckBand[t] = band;
        // the preset's trim (patch.gain, the leveller's) and the drive/resonance compensation
        float cdb = 0;
        const int pg = prog != nullptr ? prog[t] : 0;
        if (tr.mode == MODE_DRUMS) {
            const auto& kit = tr.kitOf(pg);
            for (const Patch& P : kit) cdb += P.gain + (S.mix.comp ? loudnessCompDb(P.filter, P.drive, P.res) : 0.f);
            cdb /= float(std::max<size_t>(1, kit.size()));
        } else cdb = tr.sound(pg).gain + (S.mix.comp ? loudnessCompDb(tr.sound(pg).filter, drive[t], res[t]) : 0.f);
        st.comp[t] = cdb;
        s.compTarget = dbToLin(cdb);
        float pk = 0;
        for (int i = 0; i < n; ++i) pk = std::max(pk, std::fabs(L[t][i]) + std::fabs(R[t][i]));
        s.quiet = pk < 1e-7f;
    }
    for (int i0 = 0; i0 < n; i0 += PIECE) {
        const int m = std::min(PIECE, n - i0);
        const float scale = float(m) / PIECE;
        // analyse: each track's band energies, as the mix hears it (after its fader)
        float kick = 0, lead = 0;
        for (int t = 0; t < nt; ++t) {
            TrackState& s = ts[t];
            const Track& tr = S.tracks[size_t(t)];
            float acc[numBands] = {}, acc8[8] = {};
            if (!s.quiet && gain[t] > 0) {
                const float gg = gain[t] * 0.5f;
                const float* l = L[t] + i0;
                const float* r = R[t] + i0;
                // the piece at half rate, into a local buffer, and the filters' state in locals (no aliasing with the
                // track's buffers), so the eight lanes run as SIMD
                float hb[PIECE / 2];
                int nh = 0;
                float half = s.half;
                for (int i = 0; i < m; ++i) {
                    const float x = (l[i] + r[i]) * gg;
                    if ((i & 1) == 0) half = x;
                    else hb[nh++] = (x + half) * 0.5f;
                }
                s.half = half;
                const auto& a = s.an;
                float ic1[8], ic2[8];
                for (int b = 0; b < 8; ++b) { ic1[b] = a.ic1[b]; ic2[b] = a.ic2[b]; }
                for (int i = 0; i < nh; ++i) {
                    const float h = hb[i];
                    for (int b = 0; b < 8; ++b) {
                        const float v3 = h - ic2[b], v1 = a.a1[b] * ic1[b] + a.a2[b] * v3, v2 = ic2[b] + a.a2[b] * ic1[b] + a.a3[b] * v3;
                        ic1[b] = 2 * v1 - ic1[b];
                        ic2[b] = 2 * v2 - ic2[b];
                        const float y = a.m0[b] * h + a.m1[b] * v1 + a.m2[b] * v2;
                        acc8[b] += y * y;
                    }
                }
                for (int b = 0; b < 8; ++b) { s.an.ic1[b] = ic1[b]; s.an.ic2[b] = ic2[b]; }
                for (int b = 0; b < numBands; ++b) acc[b] = acc8[b] * 2.f / float(std::max(1, m));
            }
            for (int b = 0; b < numBands; ++b) {
                s.env[b] += (acc[b] - s.env[b]) * (acc[b] > s.env[b] ? envA : envR) * scale;
                s.slow[b] += (acc[b] - s.slow[b]) * slowK * scale;
                if (s.env[b] < 1e-12f) s.env[b] = 0;
                if (s.slow[b] < 1e-12f) s.slow[b] = 0;
            }
            if (!tr.arbiter) continue;
            if (tr.roleNow == ROLE_DRUMS) kick = std::max(kick, s.env[BAND_SUB]);
            if (tr.roleNow == ROLE_VOICE || tr.roleNow == ROLE_LEAD) lead = std::max(lead, s.env[BAND_PRES]);
        }
        kickKey = kick; // the kick's own envelope is already fast up, quick down
        leadKey += (lead - leadKey) * (lead > leadKey ? keyA : keyR) * scale;

        // the dips, and the EQs that make them
        for (int t = 0; t < nt; ++t) {
            TrackState& s = ts[t];
            float target = 1;
            if (s.eqBand == BAND_SUB && kickKey > 1e-9f) { // the kick against this bass's usual sub: dip up to 10 dB x amount
                const float f = clampf((fastDb10(kickKey / (s.slow[BAND_SUB] + 1e-12f)) + 9) / 9, 0, 1);
                target = f > 0 ? fastDbToLin(-10 * amount * f) : 1.f;
            } else if (s.eqBand == BAND_PRES && leadKey > 1e-9f) { // a voice or lead over this pad: up to 5 dB x amount
                const float f = clampf((fastDb10(leadKey / (s.slow[BAND_PRES] + 1e-12f)) + 6) / 12, 0, 1);
                target = f > 0 ? fastDbToLin(-5 * amount * f) : 1.f;
            }
            const float g0 = s.g, c0 = s.comp;
            s.g += (target - s.g) * (target < s.g ? gAtt : gRel) * scale;
            if (std::fabs(s.g - 1) < 1e-5f && target == 1) s.g = 1;
            if (s.quiet) s.comp = s.compTarget; // nothing sounds: it can jump
            else s.comp += (s.compTarget - s.comp) * compK * scale;
            if (s.quiet) continue;
            const float dg = (s.g - g0) / float(m), dc = (s.comp - c0) / float(m);
            float* l = L[t] + i0;
            float* r = R[t] + i0;
            if (s.eqBand < 0 || (s.g == 1 && g0 == 1)) { // no dip: the EQ rests (its state starts from zero, where a dip starts from 0 dB)
                for (auto& f : s.eq) f.ic1 = f.ic2 = 0;
                if (c0 != 1 || dc != 0) for (int i = 0; i < m; ++i) { const float c = c0 + dc * float(i + 1); l[i] *= c; r[i] *= c; }
                continue;
            }
            // Simper's state-variable shelf and bell: the gain exact at the band, the filter's state kept as it moves
            //   low shelf under 100 Hz: y = x + k (A - 1) bp + (A^2 - 1) lp, g = tan(pi f / fs) / sqrt(A)
            //   bell at 3 kHz:          y = x + k (A^2 - 1) bp, k = 1 / (Q A)
            const bool sub = s.eqBand == BAND_SUB;
            const float A = std::sqrt(s.g);
            if (s.eqA < 0) { // the filter is fixed; the gain moves only the mix of its outputs (Simper's shelf and bell, at their mean width)
                s.eqA = 1;
                if (sub) s.eq[0].set(110, 0.7071, sr);
                else s.eq[0].set(3000, 0.7, sr);
                s.eq[1].g = s.eq[0].g; s.eq[1].k = s.eq[0].k; s.eq[1].a1 = s.eq[0].a1; s.eq[1].a2 = s.eq[0].a2; s.eq[1].a3 = s.eq[0].a3;
            }
            const float m1 = sub ? s.eq[0].k * (A - 1) : s.eq[0].k * (A * A - 1), m2 = sub ? A * A - 1 : 0.f;
            (void)dg;
            // on the middle only: what the kick and the voice sit in (the side's width is left as it is)
            Svf e0 = s.eq[0]; // in a local: no aliasing with the buffers
            for (int i = 0; i < m; ++i) {
                const float c = c0 + dc * float(i + 1);
                float lp, bp;
                e0.run((l[i] + r[i]) * 0.5f, lp, bp);
                const float d = m1 * bp + m2 * lp;
                l[i] = (l[i] + d) * c;
                r[i] = (r[i] + d) * c;
            }
            s.eq[0] = e0;
        }
    }
    for (int t = 0; t < nt; ++t) {
        TrackState& s = ts[t];
        for (int b = 0; b < numBands; ++b) st.bands[t][b] = msToDb(s.slow[b]);
        st.gr[t] = -linToDb(s.g);
        for (auto& f : s.eq) { if (std::fabs(f.ic1) < 1e-20f) f.ic1 = 0; if (std::fabs(f.ic2) < 1e-20f) f.ic2 = 0; }
        for (int b = 0; b < 8; ++b) { if (std::fabs(s.an.ic1[b]) < 1e-20f) s.an.ic1[b] = 0; if (std::fabs(s.an.ic2[b]) < 1e-20f) s.an.ic2[b] = 0; }
    }
    for (int t = nt; t < numTracks; ++t) { st.gr[t] = 0; st.comp[t] = 0; st.duckBand[t] = -1; for (auto& b : st.bands[t]) b = -100; }
}

} // namespace s88
