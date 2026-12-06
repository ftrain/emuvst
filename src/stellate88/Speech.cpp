#include "Speech.h"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace s88 {

namespace {
inline float rnd(uint32_t& s) { s = s * 1664525u + 1013904223u; return float(int32_t(s)) / 2147483648.f; } // -1..1
inline float lerpf(float a, float b, float t) { return a + (b - a) * t; }
constexpr float EMPH = 2.0f; // the output stage's lift in the highs
constexpr float AGC_REF = 1.63f; // the voiced power (at full voicing) that AH has at A3: what the vowels are evened to
inline float polyblep(double t, double dt) {
    if (t < dt) { const double x = t / dt; return float(x + x - x * x - 1); }
    if (t > 1 - dt) { const double x = (t - 1) / dt; return float(x * x + x + x + 1); }
    return 0;
}

// formant transitions (ms) between two kinds of segment, as Klatt's rules have them roughly
float transMs(char a, char b) {
    auto has = [&](char k) { return a == k || b == k; };
    if (has('P')) return 0;
    if (has('S') || has('G')) return 70;
    if (has('N')) return 20;
    if (has('C') || has('B') || has('A')) return 45;
    if (has('F')) return 40;
    return 60;
}
bool vowelish(char k) { return k == 'V' || k == 'G'; }

void arc(float x, float out[3]) { // -1 (IY) .. +1 (UW) along the vowel arc
    static const float F[5][3] = { { 280, 2250, 2890 }, { 550, 1770, 2490 }, { 710, 1100, 2540 }, { 590, 880, 2540 }, { 310, 870, 2250 } };
    const float p = (std::clamp(x, -1.f, 1.f) + 1) / 2 * 4;
    const int i = std::min(3, int(p));
    const float f = p - float(i);
    for (int k = 0; k < 3; ++k) out[k] = F[i][k] + (F[i + 1][k] - F[i][k]) * f;
}

struct TypeInfo { float scale, oq, tilt, jitter, shimmer, breath; };
const TypeInfo TYPES[VT_COUNT] = {
    { 0.90f, 0.62f, 0.45f, 0.008f, 0.06f, 0.03f }, // BASS: a long tract, a dark, soft source
    { 1.00f, 0.58f, 0.55f, 0.008f, 0.06f, 0.03f }, // TENOR
    { 1.12f, 0.62f, 0.62f, 0.007f, 0.05f, 0.05f }, // ALTO
    { 1.20f, 0.66f, 0.68f, 0.006f, 0.05f, 0.06f }, // SOPRANO
    { 1.00f, 0.32f, 1.00f, 0.0f, 0.0f, 0.0f },     // ROBOT: a monotone buzz, steady as a machine
    { 1.00f, 0.60f, 0.55f, 0.0f, 0.0f, 0.0f },     // WHISPER: no voicing at all
};
} // namespace

void Reso::set(double f, double bw, double sr, bool anti) {
    f = std::min(f, sr * 0.47);
    const double T = 1 / sr;
    const double C = -std::exp(-2 * PI * bw * T), B = 2 * std::exp(-PI * bw * T) * std::cos(2 * PI * f * T), A = 1 - B - C;
    if (!anti) { a = float(A); b = float(B); c = float(C); }
    else { a = float(1 / A); b = float(-B / A); c = float(-C / A); }
}

void Bp::set(double f, double bw, double sr) {
    f = std::min(f, sr * 0.47);
    const double r = std::exp(-PI * bw / sr);
    b = float(2 * r * std::cos(2 * PI * f / sr));
    c = float(-r * r);
    g = float((1 - r * r) / 2);
}

void Choir::start(const Seg* s, int count, int holdIdx, bool rel, const ChoirSetup& su, double rate) {
    const bool legato = on && !fin; // a word sung straight on from the last: no gap, the filters keep ringing
    segs = s;
    nsegs = std::max(1, count);
    hold = holdIdx;
    released = rel;
    fin = false;
    on = true;
    sr = rate;
    frameLen = sr * 0.01;
    frameAt = 0;
    ageMs = legato ? ageMs : 0;
    n = std::clamp(su.singers, 1, maxSingers);
    type = std::clamp(su.voiceType, 0, VT_COUNT - 1);
    const TypeInfo& ti = TYPES[type];
    stepMs = 10 * std::max(0.1f, su.rate / 100);
    transK = std::clamp(su.glide / 35, 0.2f, 4.f);
    cons = su.cons / 100;
    breath = su.breath / 100 + ti.breath;
    vib = type == VT_ROBOT ? 0 : su.vib / 100;
    oq = ti.oq;
    tiltK = ti.tilt;
    jitter = ti.jitter;
    shimmer = ti.shimmer;
    gain = 1 / std::sqrt(float(n)); // singers apart in pitch and phase add in power, as unison does
    agcPw = float(1 - std::exp(-1 / (0.06 * sr)));
    agcK = float(1 - std::exp(-16 / (0.09 * sr))); // (a control block of 16)
    // the syllable's envelope, 15..40 ms: slower with a slow glide, faster when the words come fast
    atkMs = std::clamp(22.f * std::sqrt(transK) / std::sqrt(std::max(0.25f, su.rate / 100)), 15.f, 40.f);
    relMs = std::clamp(atkMs * 1.3f, 15.f, 40.f);
    // the harmony: semitones per singer
    int iv[maxSingers] = { 0, 0, 0, 0 };
    switch (su.harmony) {
    case HM_OCTAVES: iv[1] = -12; iv[2] = 12; iv[3] = -12; break;
    case HM_FIFTHS: iv[1] = 7; iv[2] = -5; iv[3] = 12; break;
    case HM_SPREAD: iv[1] = -12; iv[2] = 12; iv[3] = 19; break;
    case HM_TRIAD: {
        const std::vector<int>& sc = su.scale != nullptr && !su.scale->empty() ? *su.scale : scaleSteps("MAJOR");
        const int m = int(sc.size());
        const int pc = ((su.note - su.key) % 12 + 12) % 12;
        int deg = 0, best = 99;
        for (int d = 0; d < m; ++d) { const int dd = std::abs(sc[size_t(d)] - pc); if (dd < best) { best = dd; deg = d; } }
        auto up = [&](int steps) { const int d = deg + steps, o = d / m; return sc[size_t(d % m)] + o * 12 - sc[size_t(deg)]; };
        iv[1] = up(2); iv[2] = up(4); iv[3] = -12;
        break;
    }
    default: break;
    }
    static const float spread[maxSingers] = { 0, 0.6f, -0.55f, 0.95f }, tract[maxSingers] = { 1, 0.95f, 1.05f, 0.92f };
    static const float onset[maxSingers] = { 0, 14, 27, 41 }, vrate[maxSingers] = { 5.3f, 4.9f, 5.7f, 5.1f };
    // the singers' detune is centred on the note: the spread's mean over the singers singing is taken off. It was not:
    // two singers sat 0.30 x detune sharp (+3.6 cents at the default 12), four 0.25 x (+3.0), three +0.2; a choir
    // against a single voice, an organ or the reverb's tail of the note before sounded a little off (Paul: "the speech
    // synthesis pitch is slightly off ... hard to pin down"). The spread itself is as it was.
    float mid = 0;
    for (int i = 0; i < n; ++i) mid += spread[i];
    mid /= float(n);
    for (int i = 0; i < maxSingers; ++i) {
        Singer& g = sg[i];
        const Singer keep = g;
        g = Singer();
        g.semis = float(iv[i]);
        g.cents = n > 1 ? su.detune * (spread[i] - mid) : 0;
        // a singer an octave down has a longer tract, one up a shorter
        g.scale = ti.scale * su.size / 100 * (n > 1 ? tract[i] : 1) * (iv[i] < 0 ? 0.94f : iv[i] > 7 ? 1.06f : 1);
        g.vibRate = vrate[i];
        g.vibPh = float(i) * 1.7f;
        g.wait = legato ? 0 : onset[i] * (n > 1 ? 1 : 0);
        g.rng = su.seed * 2654435761u + uint32_t(i) * 40503u + 1;
        if (legato && i < n) { // carry on from where the last word was: one breath, the filters ringing on
            g.ph = keep.ph; g.tilt = keep.tilt; g.asp = keep.asp; g.xPrev = keep.xPrev; g.jit = keep.jit; g.shim = keep.shim;
            for (int k = 0; k < 5; ++k) g.r[k] = keep.r[k];
            g.npole = keep.npole; g.nzero = keep.nzero; g.p1 = keep.p1; g.p2 = keep.p2;
            g.fp1 = keep.fp1; g.bp1 = keep.bp1; g.fp2 = keep.fp2; g.bp2 = keep.bp2;
            g.vibPh = keep.vibPh;
            // the frame it is at now (between its last two targets): the new word's first sound glides from it
            const float k0 = float(frameAt / std::max(1.0, frameLen));
            ChoirFrame& c = g.carry;
            const ChoirFrame &a = keep.from, &b = keep.to;
            for (int q = 0; q < 5; ++q) { c.f[q] = lerpf(a.f[q], b.f[q], k0); c.bw[q] = lerpf(a.bw[q], b.bw[q], k0); }
            c.av = lerpf(a.av, b.av, k0); c.ah = lerpf(a.ah, b.ah, k0); c.af = lerpf(a.af, b.af, k0); c.ab = lerpf(a.ab, b.ab, k0);
            c.nasal = lerpf(a.nasal, b.nasal, k0);
            c.fp1 = b.fp1; c.bp1 = b.bp1; c.ap1 = b.ap1; c.fp2 = b.fp2; c.bp2 = b.bp2; c.ap2 = b.ap2;
            g.carryOn = c.av + c.ah + c.af > 1e-3f;
            g.from = c;
        }
        g.idx = 0;
        g.t = 0;
        g.done = i >= n;
        if (!g.carryOn) g.from = eval(g, 0, 0, 0), g.from.av = g.from.ah = g.from.af = g.from.ab = 0;
        g.to = eval(g, 0, 0, 0);
        if (legato && i < n) { g.pw = keep.pw; g.agc = keep.agc; }
        coeffs(g, 0);
    }
}

ChoirFrame Choir::eval(const Singer& s, int idx, double t, float shiftNow) const {
    ChoirFrame F;
    const Seg& g = segs[idx];
    const Seg& p = idx > 0 ? segs[idx - 1] : g;
    const Seg& q = idx + 1 < nsegs ? segs[idx + 1] : g;
    const double D = g.dur;
    const double tin = std::min(double(transMs(p.kind, g.kind) * transK), D / 2), tout = std::min(double(transMs(g.kind, q.kind) * transK), D / 2);
    const bool first = idx == 0, last = idx + 1 >= nsegs;
    const bool carried = first && s.carryOn; // legato: from where the last word was, not from silence
    // the amplitudes between segments move in 8 ms; a word's first sound comes in, and its last goes out, over the
    // syllable's envelope (15..40 ms), so no word starts or stops with a click
    const double ain = first && !carried ? std::min(double(atkMs), D * 0.6) : std::min(8.0, D / 2);
    const double aout = last ? std::min(double(relMs), D * 0.6) : std::min(8.0, D / 2);
    if (idx == hold && !released) t = std::min(t, D - tout);
    auto shape = [&](float a, float v, float b, double ti, double to) { // boundary -> target -> boundary
        const float bin = (a + v) / 2, bout = (v + b) / 2;
        if (ti > 0 && t < ti) return lerpf(bin, v, float(t / ti));
        if (to > 0 && t > D - to) return lerpf(v, bout, float((t - (D - to)) / to));
        return v;
    };
    // vowels move along the arc with the shift
    float tv[3] = { g.f1, g.f2, g.f3 }, pv[3] = { p.f1, p.f2, p.f3 }, qv[3] = { q.f1, q.f2, q.f3 };
    if (shiftNow != 0) {
        float a[3];
        arc(shiftNow, a);
        const float w = std::fabs(shiftNow);
        auto mv = [&](const Seg& x, float* f) { if (vowelish(x.kind)) for (int k = 0; k < 3; ++k) f[k] += (a[k] - f[k]) * w; };
        mv(g, tv); mv(p, pv); mv(q, qv);
    }
    const float tb[3] = { g.b1, g.b2, g.b3 }, pb[3] = { p.b1, p.b2, p.b3 }, qb[3] = { q.b1, q.b2, q.b3 };
    // legato: the first segment's formants glide from the last word's (coarticulation across the join)
    const double tLeg = std::min(D * 0.8, 45.0 * transK);
    auto glide = [&](float from, float v, float b, double to) { // from the carried value to the target, then on
        if (t < tLeg) return lerpf(from, v, float(t / tLeg));
        if (to > 0 && t > D - to) return lerpf(v, (v + b) / 2, float((t - (D - to)) / to));
        return v;
    };
    for (int k = 0; k < 3; ++k) {
        F.f[k] = carried ? glide(s.carry.f[k], tv[k] * s.scale, qv[k] * s.scale, tout) : shape(pv[k], tv[k], qv[k], tin, tout) * s.scale;
        F.bw[k] = carried ? glide(s.carry.bw[k], tb[k], qb[k], tout) : shape(pb[k], tb[k], qb[k], tin, tout);
    }
    F.f[3] = 3300 * s.scale;
    F.f[4] = 3850 * s.scale;
    // the amplitudes: from silence at the start of a word (or from the last word's, legato), to silence at its end
    auto amp = [&](float a, float v, float b, float carry) {
        const float bout = last ? 0 : (v + b) / 2;
        const double ti = carried ? tLeg : ain;
        const float bin = carried ? carry : first ? 0 : (a + v) / 2;
        if (ti > 0 && t < ti) return lerpf(bin, v, float(t / ti));
        const double to = last ? aout : tout > 0 ? std::min(tout, aout) : 0;
        if (to > 0 && t > D - to) return lerpf(v, bout, float((t - (D - to)) / to));
        return v;
    };
    F.av = amp(p.av, g.av, q.av, s.carry.av);
    F.ah = amp(p.ah, g.ah, q.ah, s.carry.ah);
    F.af = g.kind == 'B' ? 0 : amp(p.kind == 'B' ? 0 : p.af, g.af, q.kind == 'B' ? 0 : q.af, s.carry.af);
    F.ab = g.kind == 'B' ? 0 : amp(p.kind == 'B' ? 0 : p.ab, g.ab, q.kind == 'B' ? 0 : q.ab, s.carry.ab);
    F.nasal = carried ? glide(s.carry.nasal, g.nasal, q.nasal, std::min(30.0, D / 2)) : shape(p.nasal, g.nasal, q.nasal, std::min(30.0, D / 2), std::min(30.0, D / 2));
    // the parallel filters: this segment's, or the neighbour's whose noise is fading in or out
    const Seg& src = g.af > 0 || g.ab > 0 || g.kind == 'B' ? g : (q.af > 0 || q.ab > 0) ? q : p;
    F.fp1 = src.fp1; F.bp1 = src.bp1; F.ap1 = src.ap1; F.fp2 = src.fp2; F.bp2 = src.bp2; F.ap2 = src.ap2;
    return F;
}

void Choir::advance(Singer& s, double ms) {
    if (s.done) return;
    if (s.wait > 0) { s.wait -= ms; if (s.wait > 0) return; ms = -s.wait; s.wait = 0; }
    s.t += ms;
    for (;;) {
        const Seg& g = segs[s.idx];
        if (s.idx == hold && !released) {
            if (s.t > g.dur) s.t = g.dur;
            return;
        }
        if (s.t < g.dur) return;
        if (s.idx + 1 >= nsegs) { s.done = true; s.t = g.dur; return; }
        s.t -= g.dur;
        s.idx++;
        s.carryOn = false;
        const Seg& ng = segs[s.idx];
        if (ng.kind == 'B') { // the release of a stop: a click and a burst of shaped noise
            s.burst = ng.af * cons;
            s.burstK = float(std::exp(-1000 / (std::max(4.f, ng.dur) * 0.6 * sr)));
            s.click = 0.6f * cons;
            s.fp1 = ng.fp1; s.bp1 = ng.bp1; s.fp2 = ng.fp2; s.bp2 = ng.bp2;
        }
    }
}

void Choir::coeffs(Singer& s, float k) {
    if (s.steady && s.burst <= 0) return;
    ChoirFrame F;
    const ChoirFrame &a = s.from, &b = s.to;
    for (int i = 0; i < 5; ++i) { F.f[i] = lerpf(a.f[i], b.f[i], k); F.bw[i] = lerpf(a.bw[i], b.bw[i], k); }
    F.nasal = lerpf(a.nasal, b.nasal, k);
    for (int i = 0; i < 5; ++i) s.r[i].set(F.f[i], F.bw[i], sr);
    s.npole.set(270, 100, sr);
    s.nzero.set(270 + F.nasal * 180, 100, sr, true); // apart in a nasal murmur, cancelling otherwise
    if (b.ap1 > 0 && s.burst <= 0.01f) { s.fp1 = b.fp1; s.bp1 = b.bp1; s.fp2 = b.fp2; s.bp2 = b.bp2; }
    if (s.fp1 > 0) s.p1.set(s.fp1, std::max(100.f, s.bp1), sr);
    if (s.fp2 > 0) s.p2.set(s.fp2, std::max(100.f, s.bp2), sr);
    s.f1 = F.f[0];
    s.f2 = F.f[1];
}

void Choir::control(int count, float vowelShift, double hz) {
    if (!on) return;
    shift = vowelShift;
    hzNow = hz;
    ageMs += count * 1000 / sr;
    frameAt += count;
    bool all = true;
    if (frameAt >= frameLen) { // the frame clock: every singer moves on 10 ms and takes a new target
        frameAt -= frameLen;
        for (int i = 0; i < n; ++i) {
            Singer& s = sg[i];
            s.from = s.to;
            advance(s, stepMs);
            if (s.done) { s.to.av = s.to.ah = s.to.af = s.to.ab = 0; continue; }
            if (s.wait > 0) continue;
            s.to = eval(s, s.idx, s.t, shift);
        }
    }
    const float k = float(frameAt / frameLen);
    for (int i = 0; i < n; ++i) {
        Singer& s = sg[i];
        auto flush = [](float& z) { if (std::fabs(z) < 1e-20f) z = 0; }; // no denormals in the silences
        for (auto& r : s.r) { flush(r.z1); flush(r.z2); }
        flush(s.npole.z1); flush(s.npole.z2); flush(s.nzero.z1); flush(s.nzero.z2);
        flush(s.p1.y1); flush(s.p1.y2); flush(s.p2.y1); flush(s.p2.y2); flush(s.tilt); flush(s.asp);
        // a held sound keeps its filters; anything moving is recomputed every block
        const bool same = std::memcmp(&s.from, &s.to, sizeof(ChoirFrame)) == 0;
        if (!same) s.steady = false;
        coeffs(s, k);
        s.steady = same;
        if (s.voiced) { // the vowels evened out (run() follows the voiced power)
            s.voiced = false;
            const float want = std::clamp(std::pow(AGC_REF / std::sqrt(std::max(1e-9f, s.pw)), 0.8f), 0.8f, 3.2f);
            s.agc += (want - s.agc) * agcK * float(count) / 16;
        }
        all = all && sg[i].done && sg[i].from.av + sg[i].from.ah + sg[i].from.af + sg[i].from.ab < 1e-4f;
    }
    if (all) fin = true;
}

float Choir::run(double hz, float in) {
    if (!on) return 0;
    float out = 0;
    const float k = float(frameAt / frameLen);
    const float vibDepth = vib * 0.5f * std::min(1.f, float(ageMs / 300)); // semitones, fading in
    for (int i = 0; i < n; ++i) {
        Singer& s = sg[i];
        if (s.wait > 0) continue;
        const ChoirFrame &a = s.from, &b = s.to;
        float av = lerpf(a.av, b.av, k), ah = lerpf(a.ah, b.ah, k) * cons, af = lerpf(a.af, b.af, k) * cons, ab = lerpf(a.ab, b.ab, k) * cons;
        if (type == VT_WHISPER) { ah = std::max(ah, av * 0.7f); av = 0; }
        // the glottis
        s.vibPh += float(2 * PI * s.vibRate / sr);
        if (s.vibPh > float(2 * PI)) s.vibPh -= float(2 * PI);
        const double f0 = hz * std::exp2((s.semis + s.cents / 100 + vibDepth * std::sin(s.vibPh)) / 12) * s.jit;
        const double dt = std::min(0.5, f0 / sr);
        s.ph += dt;
        if (s.ph >= 1) {
            s.ph -= 1;
            s.jit = 1 + jitter * rnd(s.rng);
            s.shim = 1 + shimmer * rnd(s.rng);
        }
        const double q = s.ph;
        float g = 0;
        if (q < oq) { const double tau = q / oq; g = float(2 * tau - 3 * tau * tau) * 1.5f; }
        double tq = q - oq;
        if (tq < 0) tq += 1;
        g += 0.75f * polyblep(tq, dt / oq); // the closure is a step up of 1.5: smooth it, so high voices do not alias
        g *= s.shim;
        s.tilt += (g - s.tilt) * tiltK;
        // aspiration: the H and the breath, louder while the glottis is open
        const float nz = rnd(s.rng);
        s.asp += (nz - s.asp) * 0.5f;
        const float open = q < oq ? 1.f : 0.45f;
        float x = s.tilt * av + s.asp * (ah * 0.9f + breath * av * open * 0.6f) + in * 0.5f;
        x = s.nzero.runAnti(x);
        x = s.npole.run(x);
        for (int r = 4; r >= 0; --r) x = s.r[r].run(x);
        // the parallel branch: frication and the stops' bursts
        float fr = 0;
        const float fa = af + s.burst;
        if (fa > 1e-4f || ab > 1e-4f || s.click > 0) {
            const float ns = rnd(s.rng) + s.click;
            s.click = 0;
            float p1 = 0, p2 = 0;
            const float ap1 = lerpf(a.ap1, b.ap1, k), ap2 = lerpf(a.ap2, b.ap2, k);
            if (s.fp1 > 0) p1 = s.p1.run(ns);
            if (s.fp2 > 0) p2 = s.p2.run(ns);
            const float w1 = s.burst > 0.01f ? 1.f : ap1, w2 = s.burst > 0.01f ? 0.4f : ap2;
            fr = fa * (w1 * p1 + w2 * p2) * 1.4f + ab * ns * 0.25f + s.burst * ns * 0.1f;
            s.burst *= s.burstK;
            if (s.burst < 1e-4f) s.burst = 0;
        }
        const float bright = x + EMPH * (x - s.xPrev); // the chip's output stage: a lift in the highs, for the consonants and the buzz
        s.xPrev = x;
        // a singer evens the vowels out: EE, OO and a hum let less of the buzz through the tract than AH does. The
        // voiced sound's        // power (over its voicing) is followed while it is voiced; control() brings it toward AH's, partly
        if (av > 0.25f && type != VT_WHISPER) { s.pw += (bright * bright / (av * av) - s.pw) * agcPw; s.voiced = true; }
        out += bright * s.agc * 0.55f + fr * 0.5f;
    }
    return out * gain * 0.6f;
}

} // namespace s88
