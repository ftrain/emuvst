#include "Speech.h"
#include "Glottis.h"
#include "Tract.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <cstdio>
#include <cstdlib>
#include "Maths.h"

namespace s88 {

namespace {
inline float rnd(uint32_t& s) { s = s * 1664525u + 1013904223u; return float(int32_t(s)) / 2147483648.f; } // -1..1
inline float gauss(uint32_t& s) { return (rnd(s) + rnd(s) + rnd(s) + rnd(s)) * 0.8660254f; } // ~N(0, 1), deterministic
inline float lerpf(float a, float b, float t) { return a + (b - a) * t; }
inline float smoothstep(float x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
constexpr float EMPH = 2.0f;     // KLATT's output stage: a lift in the highs
constexpr float AGC_REF = 1.63f; // the voiced power (at full voicing) that AH has at A3: what the vowels are evened to
constexpr float SRC_GAIN = 0.42f; // the PULSE tables (unit power from 300 Hz to 4 kHz) to the level the tract was tuned for
constexpr float LEN_REF = 17.5f; // cm: the tract the phoneme table's formants are for (an adult male's)
constexpr float TUBE_GAIN = 0.55f; // TUBE's radiated sound to KLATT's level (the AGC evens the rest)
constexpr float TUBE_ASP = 0.6f;  // the aspiration into the tube's glottis
constexpr float FOF_GAIN = 4.5f;  // FOF's grains to KLATT's level
constexpr float FOF_LO = 1.0f;    // FOF's source below F1 (the fundamental) to KLATT's
constexpr float CUBE_GAIN = 3.2f; // the SUNG VOWEL CUBE's frames (peak 0.95) to the voiced power KLATT's vowels have (the AGC evens the rest)
// the SUNG VOWEL CUBE's registers (its X: tools/make_sung_cube.py's NOTES, E2 .. C6)
constexpr float SUNG_NOTES[8] = { 40, 46, 53, 59, 65, 71, 78, 84 };
// the pitch's fine fluctuation (ENGINE-REVIEW 5): FLUTTER, Klatt and Klatt's (JASA 1990, KLSYN88) three incommensurate
// sines, F0 x (1 + FLUTTER x their sum) (Klatt's FL about 7: 3 cents RMS, 7 at most), in place of 30% of the white jitter
// (JITTER_K); the drift's walk (DRIFT_SD: 3.5 cents SD on a held note, Saitou's fine
// fluctuation, a singer's held note wandering several cents); the vibrato's rate rising 10% over two seconds of a held
// note (Prame, JASA 1994)
constexpr double FLUTTER = 0.0014;
constexpr float JITTER_K = 0.7f, VIB_RISE = 0.1f;
// the drift: a walk pulled home over DRIFT_TAU seconds, DRIFT_SD cents SD when it has settled (sigma sqrt(tau / 2))
constexpr float DRIFT_TAU = 1.5f, DRIFT_SD = 3.5f, DRIFT_SIGMA = DRIFT_SD / 100 / 0.8660254f;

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

// (the voice types, their tracts, ranges, breath, vibrato and wobble: Model.cpp, voiceTypeInfo)

// JUST: cents from equal temperament to the just ratio, for a tone `rel` semitones over the chord's root; tones: the
// chord's intervals (bit i: i semitones over the root). A dominant seventh is 7/4 (the barbershop seventh), a minor
// seventh over a minor third 9/5, a diminished fifth over a minor third 7/5, an augmented fifth 25/16.
float justCents(int rel, int tones) {
    const bool min3 = tones & (1 << 3), maj3 = tones & (1 << 4), b7 = tones & (1 << 10), dim5 = tones & (1 << 6), aug5 = tones & (1 << 8), p5 = tones & (1 << 7);
    switch (((rel % 12) + 12) % 12) {
    case 0: return 0;
    case 1: return 11.73f;                                  // 16/15
    case 2: return 3.91f;                                   // 9/8
    case 3: return 15.64f;                                  // 6/5
    case 4: return -13.69f;                                 // 5/4
    case 5: return -1.96f;                                  // 4/3
    case 6: return min3 && dim5 ? -17.49f : -9.78f;         // 7/5 in a diminished chord, else 45/32
    case 7: return 1.96f;                                   // 3/2
    case 8: return maj3 && aug5 && !p5 ? -27.37f : 13.69f;  // 25/16 in an augmented chord, else 8/5
    case 9: return -15.64f;                                 // 5/3
    case 10: return maj3 && b7 ? -31.17f : min3 ? 17.60f : 3.91f; // 7/4, 9/5, 16/9
    default: return -11.73f;                                // 15/8
    }
}
} // namespace

float Choir::lenOfType(int vt) { return voiceTypeLen(vt); }

PeriodTapFn periodTap = nullptr;
void* periodTapCtx = nullptr;

void Reso::set(double f, double bw, double sr, bool anti) {
    f = std::min(f, sr * 0.47);
    const double T = 1 / sr;
    const double C = -s88m::exp(-2 * PI * bw * T), B = 2 * s88m::exp(-PI * bw * T) * s88m::cos(2 * PI * f * T), A = 1 - B - C;
    if (!anti) { a = float(A); b = float(B); c = float(C); }
    else { a = float(1 / A); b = float(-B / A); c = float(-C / A); }
}

void Bp::set(double f, double bw, double sr) {
    f = std::min(f, sr * 0.47);
    const double r = s88m::exp(-PI * bw / sr);
    b = float(2 * r * s88m::cos(2 * PI * f / sr));
    c = float(-r * r);
    g = float((1 - r * r) / 2);
}

void Choir::start(const Seg* s, int count, int holdIdx, bool rel, const ChoirSetup& su, double rate) {
    const bool legato = on && !fin; // a word sung straight on from the last: no gap, the filters keep ringing
    sing::pulseTables();               // (built already: Engine::prepare)
    // a new word (not legato) starts clean: nothing of what this voice sang before (its last control block, the inhale's
    // filter) carries into it, so a note sounds the same whichever voice sings it
    if (!legato) { c = ChoirCtl(); inhaleBp = Bp(); }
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
    noteMs = 0;
    type = std::clamp(su.voiceType, 0, VT_COUNT - 1);
    const VoiceTypeInfo& ti = su.voice != nullptr ? *su.voice : voiceTypeInfo(type);
    buzz = ti.buzz; unvoiced = ti.unvoiced;
    n = std::clamp(std::max(su.singers, ti.minSingers), 1, maxSingers);
    stepMs = 10 * std::max(0.1f, su.rate / 100) * ti.speed;
    transK = std::clamp(su.glide / 35, 0.2f, 4.f);
    breath = ti.breath;
    jitter = ti.jitter * JITTER_K;
    shimmer = ti.shimmer;
    vibD = ti.vibDepth;
    vibR = ti.vibRate;
    wobble = ti.wobble;
    sharp = ti.sharp; nasalT = ti.nasal; round = ti.round; bounce = ti.bounce; apart = ti.apart; cackle = ti.cackle;
    press = ti.press; growlT = ti.growl; whistleT = ti.whistle; flip = ti.flip; snap = ti.snap; cubeReg = ti.cubeReg;
    if (snap) vibD = 0;
    tailMs = ti.tail; fading = false; fadeLeft = 0; fadeG = 1;
    keepLo = ti.keep ? ti.lo : -1;
    keepHi = ti.hi;
    foldSet = false; // (a character's octave, found from the note's pitch at its first control block)
    gain = 1 / std::sqrt(float(n)); // singers apart in pitch and phase add in power, as unison does
    if (ti.gain != 1) gain *= ti.gain;
    agcPw = float(1 - s88m::exp(-1 / (0.06 * sr)));
    agcK = float(1 - s88m::exp(-16 / (0.09 * sr))); // (a control block of 16)
    nrng = su.seed * 747796405u + 2891336453u;
    // the syllable's envelope, 15..40 ms: slower with a slow glide, faster when the words come fast
    atkMs = std::clamp(22.f * std::sqrt(transK) / std::sqrt(std::max(0.25f, su.rate / 100)), 15.f, 40.f);
    relMs = std::clamp(atkMs * 1.3f, 15.f, 40.f);
    // BREATH SYNC: a phrase after a rest starts with a breath in, as long as the sequencer started the note early for it
    inhaleLen = !legato && su.phrase && su.inhale > 0 ? 180 + su.inhale * 2.2f : 0;
    inhaleMs = 0;
    inhaleAmt = su.inhale / 100;
    inhaleBp.set(1600, 2200, sr);
    scoopNow = legato || ti.snap ? 0.f : su.scoop / 100 * 2.5f + ti.swoop; // semitones below (a character's swoop on top)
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
    // BLEND: how alike the singers are. At 50 they differ as the old choir's did (tract, vibrato rate); at 100 they are
    // one voice four times, at 0 twice as different (and their Rd too)
    const float unlike = 2 * (1 - su.blend / 100);
    static const float spread[maxSingers] = { 0, 0.6f, -0.55f, 0.95f }, tractDev[maxSingers] = { 0, -0.05f, 0.05f, -0.08f };
    static const float rdDev[maxSingers] = { 0, 0.12f, -0.1f, 0.18f }, vibDev[maxSingers] = { 0, -0.075f, 0.075f, -0.038f };
    // the singers' detune is centred on the note: the spread's mean over the singers singing is taken off
    float mid = 0;
    for (int i = 0; i < n; ++i) mid += spread[i];
    mid /= float(n);
    // SCATTER: each singer's onset, log-normal about a median of 10..60 ms; the first in comes in on time
    float onset[maxSingers] = { 0, 0, 0, 0 };
    {
        uint32_t r = su.seed * 2246822519u + 3266489917u;
        const float med = 10 + su.scatter / 100 * 50;
        float lo = 1e9f;
        for (int i = 0; i < n; ++i) { onset[i] = su.scatter > 0 ? med * s88m::exp(0.5f * gauss(r)) : 0; lo = std::min(lo, onset[i]); }
        for (int i = 0; i < n; ++i) onset[i] -= lo;
    }
    const float baseLen = su.len >= 13 ? su.len : ti.len;
    // TUBE: the singers that sing through it (a legato word keeps each singer's engine)
    anyTube = false;
    for (int i = 0; i < n; ++i) anyTube = anyTube || (legato ? sg[i].engine : std::clamp(su.engines[i], 0, SE_COUNT - 1)) == SE_TUBE;
    if (anyTube && tubeRate != sr) { tube.prepare(sr); tubeRate = sr; tubeLpK = float(1 - s88m::exp(-2 * PI * 4000 / sr)); }
    for (int i = 0; i < maxSingers; ++i) {
        Singer& g = sg[i];
        const Singer keep = g;
        g = Singer();
        g.semis = float(iv[i]);
        g.cents = n > 1 ? su.detune * (spread[i] - mid) : 0;
        g.lenK = n > 1 ? 1 + tractDev[i] * unlike : 1;
        // a singer an octave down has a longer tract, one up a shorter
        g.scale = LEN_REF / (baseLen * g.lenK) * su.size / 100 * (iv[i] < 0 ? 0.94f : iv[i] > 7 ? 1.06f : 1);
        g.rdK = n > 1 ? 1 + rdDev[i] * unlike : 1;
        g.vibK = n > 1 ? 1 + vibDev[i] * unlike : 1;
        g.apartK = n > 1 ? spread[i] - mid : 0;
        g.vibPh = float(i) * 1.7f;
        g.flPh = float(i) * 0.731f;
        g.engine = std::clamp(su.engines[i], 0, SE_COUNT - 1);
        g.wait = legato ? 0 : onset[i] + inhaleLen;
        g.rng = su.seed * 2654435761u + uint32_t(i) * 40503u + 1;
        // SPREAD: a singer comes in a little off the pitch and corrects it (0..30 cents, gone in about a quarter second)
        uint32_t r2 = g.rng ^ 0x9E3779B9u;
        g.spread0 = n > 1 || su.spread > 0 ? gauss(r2) * su.spread / 100 * 0.3f : 0;
        if (legato && i < n) { // carry on from where the last word was: one breath, the filters ringing on
            g.ph = keep.ph; g.dph = keep.dph; g.row = keep.row; g.w = keep.w; g.mip = keep.mip; g.len = keep.len; g.t0 = keep.t0; g.t1 = keep.t1;
            g.amp = keep.amp; g.leak = keep.leak; g.rdNow = keep.rdNow; g.hz = keep.hz; g.parity = keep.parity; g.fryAmp = keep.fryAmp;
            g.tiltZ = keep.tiltZ; g.tiltA = keep.tiltA; g.asp = keep.asp; g.xPrev = keep.xPrev; g.jit = keep.jit; g.shim = keep.shim;
            for (int k = 0; k < 5; ++k) g.r[k] = keep.r[k];
            g.npole = keep.npole; g.nzero = keep.nzero; g.p1 = keep.p1; g.p2 = keep.p2;
            g.fp1 = keep.fp1; g.bp1 = keep.bp1; g.fp2 = keep.fp2; g.bp2 = keep.bp2;
            g.vibPh = keep.vibPh; g.vibRw = keep.vibRw; g.vibDw = keep.vibDw; g.drift = keep.drift;
            g.px = keep.px; g.pv = keep.pv; g.pitchOn = keep.pitchOn; g.justC = keep.justC;
            for (int k = 0; k < 5; ++k) g.fof[k] = keep.fof[k];
            for (int k = 0; k < 3; ++k) g.fn[k] = keep.fn[k];
            g.wh = keep.wh; g.engine = keep.engine;
            // the frame it is at now (between its last two targets): the new word's first sound glides from it
            const float k0 = float(frameAt / std::max(1.0, frameLen));
            ChoirFrame& c0 = g.carry;
            const ChoirFrame &a = keep.from, &b = keep.to;
            for (int q = 0; q < 5; ++q) { c0.f[q] = lerpf(a.f[q], b.f[q], k0); c0.bw[q] = lerpf(a.bw[q], b.bw[q], k0); }
            c0.av = lerpf(a.av, b.av, k0); c0.ah = lerpf(a.ah, b.ah, k0); c0.af = lerpf(a.af, b.af, k0); c0.ab = lerpf(a.ab, b.ab, k0);
            c0.nasal = lerpf(a.nasal, b.nasal, k0);
            c0.q1 = lerpf(a.q1, b.q1, k0); c0.q2 = lerpf(a.q2, b.q2, k0);
            c0.fp1 = b.fp1; c0.bp1 = b.bp1; c0.ap1 = b.ap1; c0.fp2 = b.fp2; c0.bp2 = b.bp2; c0.ap2 = b.ap2;
            g.carryOn = c0.av + c0.ah + c0.af > 1e-3f;
            g.from = c0;
        }
        g.idx = 0;
        g.t = 0;
        g.done = i >= n;
        if (!g.carryOn) g.from = eval(g, 0, 0, 0), g.from.av = g.from.ah = g.from.af = g.from.ab = 0;
        g.to = eval(g, 0, 0, 0);
        if (legato && i < n) { g.pw = keep.pw; g.agc = keep.agc; }
        g.now = g.from;
        shapeFrame(g, g.now, 0);
        coeffs(g, g.now);
        if (anyTube) {
            if (i < n && g.engine == SE_TUBE) { if (!legato) tube.core.resetLane(i); tubeShape(i, g.now); }
            else tube.shape(i, nullptr, 0, 0, 0, false);
        }
        if (!legato) period(g), g.ph = 0; // (its first real period starts when it does: control())
    }
    effortNow = clampf(c.effort + (su.vel * 127 - 100) * 0.5f, 0, 100);
}

ChoirFrame Choir::eval(const Singer& s, int idx, double t, float shiftNow) const {
    ChoirFrame F;
    const Seg& g = segs[idx];
    const Seg& p = idx > 0 ? segs[idx - 1] : g;
    const Seg& q = idx + 1 < nsegs ? segs[idx + 1] : g;
    const double D = g.dur;
    // DICTION: crisper (faster) transitions and stronger consonants as it goes up
    const double tk = transK * s88m::exp2(-(c.diction - 50) / 50 * 0.6);
    const double tin = std::min(double(transMs(p.kind, g.kind) * tk), D / 2), tout = std::min(double(transMs(g.kind, q.kind) * tk), D / 2);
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
    // legato: the first segment's formants glide from the last word's (coarticulation across the join); LEGATO slows it
    const double tLeg = std::min(D * 0.8, 45.0 * transK * s88m::exp2((c.legato - 50) / 50));
    auto glide = [&](float from, float v, float b, double to) { // from the carried value to the target, then on
        if (t < tLeg) return lerpf(from, v, float(t / tLeg));
        if (to > 0 && t > D - to) return lerpf(v, (v + b) / 2, float((t - (D - to)) / to));
        return v;
    };
    // (the carried frame was the last word's as sung: its formants scaled; these are the table's, scaled in shapeFrame)
    for (int k = 0; k < 3; ++k) {
        F.f[k] = carried ? glide(s.carry.f[k], tv[k], qv[k], tout) : shape(pv[k], tv[k], qv[k], tin, tout);
        F.bw[k] = carried ? glide(s.carry.bw[k], tb[k], qb[k], tout) : shape(pb[k], tb[k], qb[k], tin, tout);
    }
    F.f[3] = 3300;
    F.f[4] = 3850;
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
    // the tube's (spec 21.3): the vowel's (q1, q2) and the gestures in the tract, coarticulated as the formants are (the
    // vowels' shapes glide from one to the next under the consonants; a constriction forms and lets go over its
    // transitions)
    float gq[2] = { g.q1, g.q2 }, pq[2] = { p.q1, p.q2 }, qq[2] = { q.q1, q.q2 };
    if (shiftNow != 0) { // the arc moved a vowel's formants: its shape found again for them
        auto mvq = [&](const Seg& x, const float* f, float* qv) { if (vowelish(x.kind)) tract::qFromFormants(f[0], f[1], qv[0], qv[1]); };
        mvq(g, tv, gq); mvq(p, pv, pq); mvq(q, qv, qq);
    }
    F.q1 = carried ? glide(s.carry.q1, gq[0], qq[0], tout) : shape(pq[0], gq[0], qq[0], tin, tout);
    F.q2 = carried ? glide(s.carry.q2, gq[1], qq[1], tout) : shape(pq[1], gq[1], qq[1], tin, tout);
    const double ct = std::min(D / 2, 25.0 * tk); // a gesture's transition
    F.cw = shape(p.cw, g.cw, q.cw, ct, ct);
    const Seg& cs = g.cw > 0 ? g : t < D / 2 ? (p.cw > 0 ? p : q) : (q.cw > 0 ? q : p);
    F.cx = cs.cx;
    F.ca = cs.ca;
    if (g.kind == 'B') F.ca = 0.03f + 0.4f * float(t / std::max(1.0, D)); // the release opening
    F.cw2 = shape(p.cw2, g.cw2, q.cw2, ct, ct);
    const Seg& cs2 = g.cw2 > 0 ? g : t < D / 2 ? (p.cw2 > 0 ? p : q) : (q.cw2 > 0 ? q : p);
    F.cx2 = cs2.cx2;
    F.ca2 = cs2.ca2;
    F.lips = shape(p.lips, g.lips, q.lips, ct, ct);
    F.velum = shape(p.velum, g.velum, q.velum, std::min(30.0, D / 2), std::min(30.0, D / 2));
    F.abd = shape(p.abd, g.abd, q.abd, ct, ct);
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
            const float dk = 0.7f + 0.6f * c.diction / 100;
            s.burst = ng.af * cons * dk;
            s.burstK = float(s88m::exp(-1000 / (std::max(4.f, ng.dur) * 0.6 * sr)));
            s.click = 0.6f * cons * dk;
            s.fp1 = ng.fp1; s.bp1 = ng.bp1; s.fp2 = ng.fp2; s.bp2 = ng.bp2;
        }
    }
}

// the singer's own changes to a frame: its tract's length, OPEN, TONGUE, NASAL, RING, the vowel tuned above the
// pitch (F1 tuning), WHISTLE
void Choir::shapeFrame(Singer& s, ChoirFrame& F, float) {
    const float sc = s.scale;
    // the vowel square: the vowels pulled toward its point (its shape for the tube, its formants for the others)
    if (c.sqPull > 0) {
        float sq1, sq2, f6[6];
        tract::squareToQ(c.sqX, c.sqY, sq1, sq2);
        F.q1 = lerpf(F.q1, sq1, c.sqPull);
        F.q2 = lerpf(F.q2, sq2, c.sqPull);
        tract::formantsAt(sq1, sq2, f6);
        for (int i = 0; i < 3; ++i) { F.f[i] = lerpf(F.f[i], f6[i], c.sqPull); F.bw[i] = lerpf(F.bw[i], f6[3 + i], c.sqPull); }
    }
    if (s.engine == SE_TUBE) shapeTube(s, F);
    for (int i = 0; i < 5; ++i) F.f[i] *= sc;
    // OPEN: the jaw (F1 up as it opens); TONGUE: forward and back (F2)
    F.f[0] *= s88m::exp2(c.open / 100 * 0.45f);
    F.f[1] *= s88m::exp2(c.tongue / 100 * 0.45f + c.open / 100 * 0.06f);
    F.nasal = std::max(F.nasal, c.nasal / 100 * 0.8f);
    // RING: the epilarynx narrowed, F3..F5 drawn into a cluster near 3 kHz (the singer's formant), and sharper
    const float rg = c.ring / 100;
    if (rg > 0) {
        F.f[2] = lerpf(F.f[2], 2650 * sc, rg * 0.4f);
        F.f[3] = lerpf(F.f[3], 2950 * sc, rg);
        F.f[4] = lerpf(F.f[4], 3300 * sc, rg);
        F.bw[2] = lerpf(F.bw[2], 110, rg * 0.5f);
        F.bw[3] = lerpf(F.bw[3], 130, rg);
        F.bw[4] = lerpf(F.bw[4], 150, rg);
    }
    // F1 tuning: as the pitch nears F1 the singer opens the jaw so F1 stays above it (a soprano's high notes)
    // (a jaw opens so far: F1 goes no higher than about 1.2 kHz, scaled with the tract; above that the pitch is over it)
    const float need = std::min(1.1f * s.hz, 1150 * std::sqrt(sc));
    if (need > 0.7f * F.f[0]) {
        const float a = F.f[0], k = 0.12f * a;
        F.f[0] = 0.5f * (a + need + std::sqrt((a - need) * (a - need) + k * k));
        F.bw[0] = std::max(F.bw[0], 0.08f * F.f[0]);
    }
    // WHISTLE: F2 and F3 merged into one narrow peak on a harmonic of the pitch (overtone singing)
    const float wv = c.whistle / 100;
    if (wv > 0) {
        const float hn = std::round(c.wharm);
        float tgt = hn * s.hz;
        while (tgt > 0.42f * float(sr) && tgt > s.hz) tgt -= s.hz;
        F.f[1] = lerpf(F.f[1], tgt * 0.99f, wv);
        F.f[2] = lerpf(F.f[2], tgt * 1.01f, wv);
        F.bw[1] = lerpf(F.bw[1], 22, wv);
        F.bw[2] = lerpf(F.bw[2], 22, wv);
        F.f[0] = std::min(F.f[0], std::max(250.f, tgt * 0.45f));
        s.whG = wv;
        s.wh.set(tgt, 18, sr);
    } else s.whG = 0;
    // order and room: each formant above the last
    F.f[1] = std::max(F.f[1], F.f[0] + 150);
    F.f[2] = std::max(F.f[2], F.f[1] + 150);
    F.f[3] = std::max(F.f[3], F.f[2] + 150);
    F.f[4] = std::max(F.f[4], F.f[3] + 150);
    for (int i = 0; i < 5; ++i) F.f[i] = std::min(F.f[i], float(sr) * 0.46f);
}

// the tube's shape for the singer's own changes: OPEN and TONGUE along the plane's directions for F1 and F2, the F1
// tuning, WHISTLE's F2 on its harmonic
void Choir::shapeTube(Singer& s, ChoirFrame& F) {
    const float sc = s.scale;
    if (c.open != 0 || c.tongue != 0) {
        float a1, a2, b1, b2;
        tract::gradientOf(0, F.q1, F.q2, a1, a2);
        tract::gradientOf(1, F.q1, F.q2, b1, b2);
        F.q1 += 1.6f * (c.open / 100 * a1 + c.tongue / 100 * b1);
        F.q2 += 1.6f * (c.open / 100 * a2 + c.tongue / 100 * b2);
    }
    float f6[6];
    tract::formantsAt(F.q1, F.q2, f6);
    const float need = std::min(1.1f * s.hz, 1150 * std::sqrt(sc)) / sc; // (at 17.5 cm, as the grid is)
    if (need > 0.7f * f6[0]) {
        const float a = f6[0], k = 0.12f * a, t1 = 0.5f * (a + need + std::sqrt((a - need) * (a - need) + k * k));
        float q1 = F.q1, q2 = F.q2;
        tract::qFromFormants(t1, f6[1], q1, q2);
        F.q1 = q1; F.q2 = q2;
    }
    const float wv = c.whistle / 100;
    if (wv > 0) {
        float tgt = std::round(c.wharm) * s.hz;
        while (tgt > 0.42f * float(sr) && tgt > s.hz) tgt -= s.hz;
        float q1 = F.q1, q2 = F.q2;
        tract::qFromFormants(std::min(f6[0], std::max(250.f, tgt * 0.45f / sc)), tgt / sc, q1, q2);
        F.q1 = lerpf(F.q1, q1, wv);
        F.q2 = lerpf(F.q2, q2, wv);
    }
}

// the singer's tract for TUBE this block: the area function, then the rings, the lips and the gestures in it
void Choir::areaOf(const ChoirFrame& F, float* a) const {
    tract::areaFromQ(F.q1, F.q2, a);
    const float rg = c.ring / 100; // RING: the epilarynx narrowed (to a sixth of the pharynx above it), the pharynx a little wider
    if (rg > 0) for (int j = 0; j < 12; ++j) a[j] *= j < 5 ? 1 - 0.6f * rg : 1 + 0.25f * rg * float(j - 4) / 7;
    if (F.lips > 0) for (int j = tract::NS - 4; j < tract::NS; ++j) a[j] *= 1 - 0.85f * F.lips * float(j - (tract::NS - 5)) / 4;
    auto gesture = [&](float cx, float ca, float w, float wd) {
        if (w <= 1e-4f) return;
        for (int j = 0; j < tract::NS; ++j) {
            const float x = float(j) / float(tract::NS - 1), u = (x - cx) / wd;
            if (u <= -1 || u >= 1) continue;
            const float au = std::fabs(u), v = au < 0.45f ? 0.f : (au - 0.45f) / 0.55f, g = (1 - v * v) * (1 - v * v) * w; // (a flat top: the constriction reaches its area over a few points)
            a[j] -= g * (a[j] - std::min(a[j], ca));
        }
    };
    gesture(F.cx2, F.ca2, F.cw2, 0.08f);
    gesture(F.cx, F.ca, F.cw, F.cx > 0.97f ? 0.06f : 0.05f);
}

void Choir::tubeShape(int i, const ChoirFrame& F) {
    Singer& s = sg[i];
    float a[tract::NS];
    areaOf(F, a);
    const float velum = F.velum + c.nasal / 100 * 0.25f;
    tube.shape(i, a, LEN_REF / s.scale, velum, F.abd + (unvoiced ? 0.2f : 0.f), true);
}

void Choir::coeffs(Singer& s, const ChoirFrame& F) {
    for (int i = 0; i < 5; ++i) s.r[i].set(F.f[i], F.bw[i], sr);
    s.npole.set(270, 100, sr);
    s.nzero.set(270 + F.nasal * 180, 100, sr, true); // apart in a nasal murmur, cancelling otherwise
    if (s.to.ap1 > 0 && s.burst <= 0.01f) { s.fp1 = s.to.fp1; s.bp1 = s.to.bp1; s.fp2 = s.to.fp2; s.bp2 = s.to.bp2; }
    if (s.fp1 > 0) s.p1.set(s.fp1, std::max(100.f, s.bp1), sr);
    if (s.fp2 > 0) s.p2.set(s.fp2, std::max(100.f, s.bp2), sr);
    s.f1 = F.f[0];
    s.f2 = F.f[1];
    if (s.engine == SE_FOF) {
        for (int k = 0; k < 5; ++k) {
            // the cascade's gain at each formant (the tract as KLATT has it, each resonator 1 at DC)
            double g = 1;
            for (int j = 0; j < 5; ++j) {
                const double r = F.f[k] / F.f[j], x = 1 - r * r, y = F.f[k] * F.bw[j] / (F.f[j] * F.f[j]);
                g /= std::sqrt(x * x + y * y);
            }
            s.fofF[k] = F.f[k];
            s.fofBw[k] = F.bw[k];
            s.fofAmp[k] = float(g * F.bw[k] / 700); // (a grain's spectral peak goes as its amplitude over its bandwidth)
        }
        for (int k = 0; k < 3; ++k) s.fn[k].set(F.f[k], std::max(80.f, F.bw[k] * 1.5f), sr);
        // (two poles at half F1, or over the pitch when F1 is near it: a high note's fundamental is the source's too)
        s.fofLoK = float(1 - s88m::exp(-2 * PI * std::max(0.5 * F.f[0], 1.25 * double(s.hz)) / sr));
    }
}

// a glottal closure: the next period's pitch, Rd, tables and amplitude (pitch-synchronous)
void Choir::period(Singer& s) {
    const sing::PulseTables& T = sing::pulseTables();
    const bool robot = buzz;
    // the pitch: the second-order system's, the vibrato (in late, growing), the drift, the jitter
    const float vEnv = smoothstep(float((ageMs - c.vibDelay) / 350));
    const float depth = robot ? 0.f : c.vibDepth * vibD * (0.5f + c.shape / 100) * (1 + 0.25f * s.vibDw) * vEnv;
    const double semis = s.px + depth * s88m::sin(s.vibPh) + (robot ? 0.f : s.drift);
    double f0 = 440.0 * s88m::exp2(semis / 12);
    if (!s.pitchOn) f0 = c.hz * s88m::exp2((s.semis + s.cents / 100) / 12);
    const double ctlHz = f0;
    if (!robot) { // FLUTTER: slow, as a real glottis's period wanders (not the white jitter's period to period)
        const double tt = ageMs / 1000 + s.flPh;
        f0 *= 1 + FLUTTER * (s88m::sin(2 * PI * 12.7 * tt) + s88m::sin(2 * PI * 7.1 * tt) + s88m::sin(2 * PI * 4.7 * tt));
    }
    // (jitter steadies up high: a head voice's periods are as even in time as a chest voice's, so less in proportion; and
    // a period's error rings in an F1 tuned near the pitch, heard as a rough second pitch an octave down)
    s.jit = 1 + jitter * clampf(1 - float(f0 - 500) / 300, 0.1f, 1) * rnd(s.rng);
    s.shim = 1 + shimmer * rnd(s.rng);
    f0 *= s.jit;
    // (high notes are sung laxer, in head voice: the open phase longer, the fundamental stronger)
    const float head = 1 + 0.8f * clampf(float(f0 - 300) / 500, 0, 1);
    // (a growl keeps its fundamental: pressed past Rd 0.3 + 0.4 x GROWL, its H1 sinks under H2 and the note reads an octave up)
    float rd = clampf(c.rd * s.rdK * head * s88m::exp2(-(effortNow - 50) / 50 * 1.3f), 0.3f + 0.4f * c.growl / 100, 2.7f);
    if (robot) rd = 0.5f;
    float amp = s.shim;
    if (wobble > 0) amp *= 1 + 0.18f * wobble * s88m::sin(s.vibPh * 0.73f + s.vibDw); // WOBBLE: the level trembles too
    if (cackle > 0) { // GOBLINS: a cackle, heh-heh-heh, each singer at its own 7 or 8 a second, each heh a jump up
        const float ck = float(s88m::sin(2 * PI * (7.0 + 0.8 * s.flPh) * ageMs / 1000 + 3 * s.flPh));
        amp *= 1 - cackle * 0.45f * (1 - ck);
        f0 *= 1 + cackle * 0.05f * std::max(0.f, ck);
    }
    // GROWL: every other period longer, weaker and laxer (a subharmonic, an octave down)
    const float gr = c.growl / 100;
    s.parity ^= 1;
    if (gr > 0) {
        f0 /= 1 + 0.1f * gr * (s.parity ? 1 : -1);
        if (s.parity) { amp *= 1 - 0.55f * gr; rd = std::min(2.7f, rd + 0.4f * gr); }
    }
    // FRY: long, irregular, pressed periods (creak)
    const float fr = c.fry / 100;
    if (fr > 0) {
        const float u = (rnd(s.rng) + 1) / 2;
        f0 /= 1 + fr * (1.2f + 1.8f * u);
        rd = lerpf(rd, 0.35f, fr);
        amp *= 1 - 0.35f * fr * u;
    }
    s.hz = float(f0);
    // (above C6 a voice thins, 12 dB an octave: no singer has the breath to fill the whistle register as the AGC would)
    s.gainNow = f0 > 1000 ? float(s88m::pow(1000 / f0, 2.0)) : 1.f;
    s.dph = std::min(0.5, f0 / sr);
    s.rdNow = rd;
    sing::lfRow(rd, s.row, s.w);
    s.mip = sing::lfMip(f0, sr);
    s.t0 = T.table(s.row, s.mip);
    s.t1 = T.table(s.row + 1, s.mip);
    // the two rows are read time-warped so their main excitations (te) fall together, at the blend's own te: blended
    // as they are, two pulses a little apart would comb the spectrum (a notch near 1 kHz at 110 Hz)
    s.te0 = T.te[s.row];
    s.te1 = T.te[s.row + 1];
    s.teb = s.te0 + (s.te1 - s.te0) * s.w;
    s.wa0 = s.te0 / s.teb; s.wb0 = (1 - s.te0) / (1 - s.teb);
    s.wa1 = s.te1 / s.teb; s.wb1 = (1 - s.te1) / (1 - s.teb);
    s.len = T.len[s.mip];
    // breathy voices never quite close: a leak of flow (and of noise) through the closed phase
    s.leak = clampf((rd - 0.6f) / 2.1f, 0, 1) * 0.35f;
    s.amp = amp;
    s.newPeriod = true;
    if (periodTap != nullptr) periodTap(periodTapCtx, PeriodInfo { this, int(&s - sg), double(s.hz), ctlHz, ageMs });
}

float Choir::glottis(Singer& s, float& flow) {
    s.ph += s.dph;
    if (s.ph >= 1) { s.ph -= 1; period(s); }
    float v;
    if (c.wave != nullptr) { // WAVE GLOTTIS: a frame of a ROM table (two, blended), band-limited for this period's pitch
        const WaveSet& ws = *c.wave;
        const float fp = clampf(c.wavePos / 127, 0, 1) * float(std::max(0, ws.frames - 1));
        const int f0 = int(fp), f1 = std::min(ws.frames - 1, f0 + 1);
        const int l = ws.levelFor(s.dph);
        const float a = ws.at(f0, l, s.ph), b = ws.at(f1, l, s.ph);
        v = (a + (b - a) * (fp - float(f0))) * 0.6f;
    } else {
        const double p = s.ph, tb = s.teb;
        const double p0 = p < tb ? p * s.wa0 : s.te0 + (p - tb) * s.wb0;
        const double p1 = p < tb ? p * s.wa1 : s.te1 + (p - tb) * s.wb1;
        const float a = sing::lfRead(s.t0, s.len, p0), b = sing::lfRead(s.t1, s.len, p1);
        v = (a + (b - a) * s.w) * SRC_GAIN;
    }
    flow = sing::flowRead(sing::pulseTables(), s.row, s.w, s.ph);
    if (s.tiltA < 1) { s.tiltZ += (v - s.tiltZ) * s.tiltA; v = s.tiltZ; }
    return v * s.amp;
}

void Choir::release() {
    if (released || fading) return;
    if (tailMs > 0 && on && !fin) { fading = true; fadeLeft = tailMs; } // the tail: the vowel held on, fading
    else released = true;
}

void Choir::control(int count, const ChoirCtl& ctl) {
    if (!on) return;
    c = ctl;
    if (fading) { // the tail fades (quadratic, so most of it goes early); at its end the word ends silent
        fadeLeft -= float(count / sr * 1000);
        const float u = std::max(0.f, fadeLeft / tailMs);
        fadeG = u * u;
        if (fadeLeft <= 0) { fading = false; released = true; }
    }
    // a character keeps to its range: a note outside it sung an octave (or more) in, the octave chosen as the note
    // starts (a slide across the edge does not jump); then COARSE and FINE over it
    if (keepLo >= 0) {
        if (!foldSet) {
            const double m = 69 + 12 * s88m::log2(std::max(1.0, c.hz) / 440);
            foldOct = m < keepLo - 0.5 ? int(std::ceil((keepLo - 0.5 - m) / 12)) : m > keepHi + 0.5 ? -int(std::ceil((m - keepHi - 0.5) / 12)) : 0;
            foldSet = true;
        }
        if (foldOct != 0) c.hz *= s88m::exp2(double(foldOct));
    }
    // SNAP: the pitch snapped to the semitone (a slide or a bend steps), before COARSE and FINE
    if (snap) { const double m = 69 + 12 * s88m::log2(std::max(1.0, c.hz) / 440); c.hz = 440 * s88m::exp2((std::round(m) - 69) / 12); c.overshoot = 0; c.legato = 0; }
    if (c.tune != 0) c.hz *= s88m::exp2(double(c.tune) / 12);
    // the doomed workstation's singers: pushed sharp, a sing-song bounce on each note, a nose, rounded vowels
    if (sharp != 0) c.hz *= s88m::exp2(double(sharp) / 1200);
    if (bounce != 0) c.hz *= s88m::exp2(double(bounce) * s88m::sin(2 * PI * 2.2 * noteMs / 1000) / 12);
    if (nasalT > 0) c.nasal = std::max(c.nasal, nasalT);
    // the new voices': FLIP (two quick turns up and back in a note's first 240 ms), PRESS (Rd pressed, the effort up),
    // GROWL and WHISTLE under the singer's own
    if (flip > 0 && noteMs < 240) { const double u = s88m::sin(PI * noteMs / 120); c.hz *= s88m::exp2(double(flip) * u * u / 12); }
    if (press > 0) { c.rd *= 1 - 0.6f * press; c.effort = std::min(100.f, c.effort + 50 * press); }
    if (growlT > 0) c.growl = std::max(c.growl, growlT);
    if (whistleT > 0) c.whistle = std::max(c.whistle, whistleT);
    if (round > 0) c.vowelShift = clampf(c.vowelShift + round, -1, 1);
    cons = c.cons;
    const double dt = count / sr;
    ageMs += dt * 1000;
    noteMs += dt * 1000;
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
            s.to = eval(s, s.idx, s.t, c.vowelShift);
        }
    }
    if (inhaleLen > 0 && inhaleMs < inhaleLen) inhaleMs += float(dt * 1000);
    // EFFORT (the velocity moves it: 100 is as set; SHAPE moves it too): Rd, a tilt, a level and the breath
    effortNow = clampf(c.effort + (c.vel * 127 - 100) * 0.5f + (c.shape - 50) * 0.8f, 0, 100);
    const float soft = clampf((50 - effortNow) / 50, 0, 1);
    const float tl = soft * 14; // dB down at 3 kHz
    tiltHz = tl > 0.1f ? 3000 / std::sqrt(s88m::pow(10.f, tl / 10) - 1) : 0;
    const float tiltA = tiltHz > 0 ? float(1 - s88m::exp(-2 * PI * tiltHz / sr)) : 1.f;
    levelK = s88m::pow(10.f, (effortNow - 50) / 50 * 4 / 20);
    aspK = breath + c.breath + soft * 0.2f;
    // the pitch's dynamics: OVERSHOOT sets the damping (1 none .. 0.3 a lot), LEGATO how slowly the pitch moves
    const bool robot = buzz;
    const double zeta = robot ? 1.0 : 1.0 - 0.7 * c.overshoot / 100;
    const double wn = 2 * PI * (robot ? 20.0 : 14.0 * s88m::exp2(-c.legato / 100 * 2.5));
    const double base = 12 * s88m::log2(std::max(1.0, c.hz) / 440);
    const float jk = float(1 - s88m::exp(-dt / 0.2)), sq = robot ? 0.f : 1.f;
    float reg = clampf(1 - c.vibReg / 100, 0, 1);
    if (wobble > 0) reg = clampf(reg + 0.8f * wobble, 0, 1.6f); // WOBBLE: the vibrato's rate and depth wander more
    const float pos4[maxSingers] = { -0.27f, 0.27f, -0.8f, 0.8f }, pos3[3] = { 0, -0.8f, 0.8f }, pos2[2] = { -0.5f, 0.5f };
    for (int i = 0; i < n; ++i) {
        Singer& s = sg[i];
        s.tiltA = tiltA;
        // STAGE: the singers placed left to right (equal power; one in the middle is in both at full)
        const float p = clampf(c.stage / 100 * (n == 4 ? pos4[i] : n == 3 ? pos3[i] : n == 2 ? pos2[i] : 0.f), -1, 1);
        const float th = float((p + 1) * PI / 4);
        s.panL = s88m::cos(th) * 1.41421356f;
        s.panR = s88m::sin(th) * 1.41421356f;
        // JUST: toward the just ratio of this singer's tone over the chord's root, with a lag of about 200 ms
        float want = 0;
        if (c.just > 0) {
            const int midi = int(std::lround(69 + base + s.semis));
            const int root = c.root >= 0 ? c.root : ((int(std::lround(69 + base)) % 12) + 12) % 12;
            int tones = c.root >= 0 ? c.tones : 0;
            if (c.root < 0) for (int k = 0; k < n; ++k) tones |= 1 << ((int(sg[k].semis) % 12 + 12) % 12);
            want = justCents(midi - root, tones) / 100 * c.just / 100;
        }
        s.justC += (want - s.justC) * jk;
        // SPREAD: the onset's error, corrected over about a quarter second
        const float sp = s.spread0 * s88m::exp(-float(noteMs) / 250) * sq;
        // GHOST CHOIR: the singers drift apart over the note's first two seconds
        const float apartC = apart > 0 ? s.apartK * apart * std::min(2.f, float(noteMs) / 1000) : 0.f;
        const double target = base + s.semis + (s.cents + apartC) / 100 + s.justC + sp;
        if (!s.pitchOn && s.wait <= 0) { // SCOOP: a fresh note comes up from below; its first period starts now
            s.px = target - (robot ? 0.0 : double(scoopNow));
            s.pv = 0;
            s.pitchOn = true;
            period(s);
            s.ph = 0;
        }
        // the second-order system: f'' + 2 zeta w f' + w^2 f = w^2 target (semi-implicit Euler, a control block a step)
        if (s.pitchOn) {
            s.pv += (wn * wn * (target - s.px) - 2 * zeta * wn * s.pv) * dt;
            s.px += s.pv * dt;
        }
        // the vibrato's rate and depth wander (random walks pulled home over about half a second) unless REGULARITY
        // is 100; the drift is a slower walk of a few cents
        const float sdt = float(std::sqrt(dt));
        s.vibRw += -s.vibRw * float(dt / 0.6) + reg * 1.1f * sdt * gauss(s.rng);
        s.vibDw += -s.vibDw * float(dt / 0.8) + reg * 1.1f * sdt * gauss(s.rng);
        // (DRIFT_SD cents SD, as designed, at full REGULARITY and half again at none; WOBBLE up to ten. It was 0.005 +
        // 0.012 x reg, 7 cents SD at REGULARITY 60 and 12 at 0: a held note's mean off by 10 to 18 on some draws, 2026-12-09)
        s.drift += -s.drift * float(dt / DRIFT_TAU) + DRIFT_SIGMA * (1 + 0.5f * reg) * (1 + 1.5f * wobble) * sdt * gauss(s.rng);
        s.vibPh += float(2 * PI * c.vibRate * vibR * s.vibK * (1 + 0.06f * s.vibRw) * (1 + VIB_RISE * smoothstep(float((ageMs - c.vibDelay) / 2000))) * dt);
        if (s.vibPh > float(2 * PI)) s.vibPh -= float(2 * PI);
    }
    // JUST: singers tuning to each other listen to each other, and their slow drift goes together (the ensemble's
    // pitch wanders, its intervals don't); the fast flutter stays each one's own
    if (c.just > 0 && n > 1) {
        float m = 0;
        for (int i = 0; i < n; ++i) m += sg[i].drift / float(n);
        for (int i = 0; i < n; ++i) sg[i].drift += (m - sg[i].drift) * c.just / 100;
    }
    const float k = float(frameAt / frameLen);
    for (int i = 0; i < n; ++i) {
        Singer& s = sg[i];
        auto flush = [](float& z) { if (std::fabs(z) < 1e-20f) z = 0; }; // no denormals in the silences
        for (auto& r : s.r) { flush(r.z1); flush(r.z2); }
        flush(s.npole.z1); flush(s.npole.z2); flush(s.nzero.z1); flush(s.nzero.z2);
        flush(s.p1.y1); flush(s.p1.y2); flush(s.p2.y1); flush(s.p2.y2); flush(s.tiltZ); flush(s.asp);
        flush(s.wh.y1); flush(s.wh.y2);
        // this block's frame: between the frame clock's targets, then the singer's own changes
        ChoirFrame F;
        const ChoirFrame &a = s.from, &b = s.to;
        for (int q = 0; q < 5; ++q) { F.f[q] = lerpf(a.f[q], b.f[q], k); F.bw[q] = lerpf(a.bw[q], b.bw[q], k); }
        F.nasal = lerpf(a.nasal, b.nasal, k);
        F.av = lerpf(a.av, b.av, k);
        F.q1 = lerpf(a.q1, b.q1, k); F.q2 = lerpf(a.q2, b.q2, k);
        F.cw = lerpf(a.cw, b.cw, k); F.cx = b.cx; F.ca = lerpf(a.cx == b.cx ? a.ca : b.ca, b.ca, k);
        F.cw2 = lerpf(a.cw2, b.cw2, k); F.cx2 = b.cx2; F.ca2 = b.ca2;
        F.lips = lerpf(a.lips, b.lips, k); F.velum = lerpf(a.velum, b.velum, k); F.abd = lerpf(a.abd, b.abd, k);
        if (s.engine == SE_CUBE && c.cube != nullptr) cubeAim(s, F);
        shapeFrame(s, F, k);
        if (std::memcmp(&F, &s.now, sizeof(ChoirFrame)) != 0 || s.burst > 0) {
            s.now = F;
            if (s.engine == SE_TUBE) { tubeShape(i, F); s.f1 = F.f[0]; s.f2 = F.f[1]; }
            else coeffs(s, F);
        }
        if (s.voiced) { // the vowels evened out (run() follows the voiced power)
            s.voiced = false;
            const float want = std::clamp(s88m::pow(AGC_REF / std::sqrt(std::max(1e-9f, s.pw)), 0.8f), 0.25f, 3.2f);
            s.agc += (want - s.agc) * agcK * float(count) / 16;
        }
        all = all && sg[i].done && sg[i].from.av + sg[i].from.ah + sg[i].from.af + sg[i].from.ab < 1e-4f;
    }
    if (all && (inhaleLen <= 0 || inhaleMs >= inhaleLen)) fin = true;
}

// the parallel branch (KLATT's and FOF's): frication and the stops' bursts, noise through two band-passes
float Choir::parallel(Singer& s, float af, float ab, float k) {
    const ChoirFrame &a = s.from, &b = s.to;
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
    return fr;
}

float Choir::klatt(Singer& s, float src, float aspN, float in, float av, float ah, float af, float ab, float k) {
    float x = src * av + aspN * (ah * 0.9f + aspK * av * 0.6f) + in * 0.5f;
    x = s.nzero.runAnti(x);
    x = s.npole.run(x);
    for (int r = 4; r >= 0; --r) x = s.r[r].run(x);
    const float fr = parallel(s, af, ab, k);
    const float bright = x + EMPH * (x - s.xPrev); // the chip's output stage: a lift in the highs, for the consonants and the buzz
    s.xPrev = x;
    // a singer evens the vowels out: EE, OO and a hum let less of the buzz through the tract than AH does. The voiced
    // sound's power (over its voicing) is followed while it is voiced; control() brings it toward AH's, partly
    if (av > 0.25f && !unvoiced) { s.pw += (bright * bright / (av * av) - s.pw) * agcPw; s.voiced = true; }
    float out = bright * s.agc * 0.55f;
    if (s.whG > 0) out += s.wh.run(bright) * s.whG * 2.5f * s.agc;
    return out * levelK + fr * 0.5f;
}

// FOF: at each glottal closure a grain starts for each formant, a sinusoid at the formant's frequency under an
// envelope that rises over the skirt's time ((1 - cos) / 2, its width the skirt's bandwidth) and decays as the
// formant's bandwidth says (exp(-pi B t)); its amplitude is the source's at that frequency (the PULSE table's harmonic,
// this period's Rd) times the tract's gain there. Rodet (1984)
void Choir::fofStart(Singer& s, float av) {
    const sing::PulseTables& T = sing::pulseTables();
    // the skirt: sharper (a wider skirt, a brighter grain) the harder the singer sings
    // (F1's the longest: its skirt is what would bury F2 under it)
    const float attMs = 2.2f + 1.6f * clampf((60 - effortNow) / 60, 0, 1);
    for (int k = 0; k < 5; ++k) {
        const int attN = std::max(2, int(attMs * (k == 0 ? 2.f : 1.f) * 0.001f * float(sr)));
        const float f = s.fofF[k];
        if (f >= 0.46f * float(sr) || av <= 1e-4f) continue;
        const float hh = std::clamp(f / std::max(20.f, s.hz), 1.f, float(sing::PulseTables::MAXH - 1));
        const int h = int(hh);
        const float u = hh - float(h);
        const float m0 = T.hmag[s.row][h] + (T.hmag[s.row][h + 1] - T.hmag[s.row][h]) * u;
        const float m1 = T.hmag[s.row + 1][h] + (T.hmag[s.row + 1][h + 1] - T.hmag[s.row + 1][h]) * u;
        FofGrain& g = s.fof[k].g[s.fof[k].next];
        s.fof[k].next = (s.fof[k].next + 1) % 6;
        const double w = 2 * PI * f / sr;
        g.re = 1; g.im = 0;
        g.cr = float(s88m::cos(w)); g.ci = float(s88m::sin(w));
        g.env = s.fofAmp[k] * (m0 + (m1 - m0) * s.w) * s.amp * av * FOF_GAIN * std::sqrt(150 / std::max(40.f, s.hz)); // (grains come f0 times a second: their power goes as f0)
        g.decay = float(s88m::exp(-PI * std::max(20.f, s.fofBw[k]) / sr));
        g.attN = attN;
        g.attC = float(s88m::cos(PI / attN)); g.attS = float(s88m::sin(PI / attN));
        g.att = 1; g.atS = 0;
        g.age = 0;
        g.life = int(std::min(0.035 * sr, 5.75 / (PI * std::max(20.f, s.fofBw[k])) * sr)); // (to -50 dB)
    }
}

float Choir::fofRun(Singer& s, float src, float aspN, float av, float ah, float af, float ab, float k) {
    if (s.newPeriod) { s.newPeriod = false; fofStart(s, av); }
    // below F1 the tract passes the source as it is (the cascade's gain is 1 there): the grains, each a formant, leave
    // the fundamental out, and a bass without it is heard an octave up (Paul: "the tenor and bass play the same octave")
    s.fofLo1 += (src * av - s.fofLo1) * s.fofLoK;
    s.fofLo2 += (s.fofLo1 - s.fofLo2) * s.fofLoK;
    float y = s.fofLo2 * FOF_LO;
    for (int f = 0; f < 5; ++f)
        for (FofGrain& g : s.fof[f].g) {
            if (g.age >= g.life) continue;
            const float re = g.re * g.cr - g.im * g.ci, im = g.re * g.ci + g.im * g.cr;
            g.re = re; g.im = im;
            float e = g.env;
            if (g.age < g.attN) { // (1 - cos) / 2, the cosine turned a step a sample
                e *= 0.5f * (1 - g.att);
                const float c2 = g.att * g.attC - g.atS * g.attS, s2 = g.att * g.attS + g.atS * g.attC;
                g.att = c2; g.atS = s2;
            }
            y += e * im;
            g.env *= g.decay;
            ++g.age;
        }
    // the breath and the H: noise through band-passes at F1..F3
    const float nz = aspN * (ah * 0.9f + aspK * av * 0.6f);
    if (nz != 0) y += (s.fn[0].run(nz) + 0.7f * s.fn[1].run(nz) + 0.4f * s.fn[2].run(nz)) * 2.5f;
    if (av > 0.25f && !unvoiced) { s.pw += (y * y / (av * av) - s.pw) * agcPw; s.voiced = true; }
    float out = y * s.agc * 0.55f;
    if (s.whG > 0) out += s.wh.run(y) * s.whG * 2.5f * s.agc;
    return out * levelK + parallel(s, af, ab, k) * 0.5f;
}

// CUBE (section 47): the vowel read from the SUNG VOWEL CUBE at the glottis's phase (so the period's jitter, growl and
// fry are the cube's too), KLATT's consonants, breath and H around it. Where the tract closes (a consonant's
// constriction: M, L, V ...) KLATT voices it, the cube giving way over the constriction's own transition
namespace {
// where (q1, q2) lies along the vowel arc (IY EH AA AO UW: the cube's Y, 0..4), the nearest point on its four legs
float arcOf(float q1, float q2) {
    static const auto pts = [] {
        std::array<std::array<float, 2>, 5> p {};
        for (int v = 0; v < 5; ++v) { Seg g; phoneme(VOWEL_ARC[v], g); tract::qFromFormants(g.f1, g.f2, p[size_t(v)][0], p[size_t(v)][1]); }
        return p;
    }();
    float best = 1e30f, at = 2;
    for (int i = 0; i < 4; ++i) {
        const float ax = pts[size_t(i)][0], ay = pts[size_t(i)][1], dx = pts[size_t(i + 1)][0] - ax, dy = pts[size_t(i + 1)][1] - ay;
        const float u = clampf(((q1 - ax) * dx + (q2 - ay) * dy) / std::max(1e-9f, dx * dx + dy * dy), 0, 1);
        const float ex = ax + u * dx - q1, ey = ay + u * dy - q2, d = ex * ex + ey * ey;
        if (d < best) { best = d; at = float(i) + u; }
    }
    return at;
}
}

void Choir::cubeAim(Singer& s, const ChoirFrame& F) {
    s.cubeY = arcOf(F.q1, F.q2);
    s.cubeV = clampf(1 - F.cw, 0, 1);
    const WaveSet& ws = *c.cube;
    const float m = float(69 + 12 * s88m::log2(std::max(20.0, double(s.hz)) / 440)) + cubeReg; // (CUBE REG: another register's vowels)
    float x = 7;
    if (m <= SUNG_NOTES[0]) x = 0;
    else for (int i = 0; i < 7; ++i) if (m < SUNG_NOTES[i + 1]) { x = float(i) + (m - SUNG_NOTES[i]) / (SUNG_NOTES[i + 1] - SUNG_NOTES[i]); break; }
    const float p[3] = { x / 7 * float(std::max(1, ws.dims[0]) - 1), s.cubeY / 4 * float(std::max(1, ws.dims[1]) - 1),
                         effortNow / 100 * float(std::max(1, ws.dims[2]) - 1) };
    cornersOf(ws, p, s.cubeCn);
}

float Choir::cubeRead(const Singer& s) const {
    const WaveSet& ws = *c.cube;
    const int l = ws.levelFor(s.dph);
    float v = 0;
    for (int i = 0; i < s.cubeCn.n; ++i) v += s.cubeCn.w[i] * ws.at(s.cubeCn.frame[i], l, s.ph);
    return v;
}

float Choir::cubeRun(Singer& s, float src, float aspN, float in, float av, float ah, float af, float ab, float k) {
    const float vw = s.cubeV;
    // KLATT: the consonants' voicing, the breath and the H, the frication. The voiced power followed (the AGC) is
    // the cube's in a vowel, KLATT's in a consonant (a hum, held, evened as KLATT evens it)
    const float pw = s.pw;
    const bool vd = s.voiced;
    const float rest = klatt(s, src * (1 - vw), aspN, in, av, ah, af, ab, k);
    const float y = cubeRead(s) * s.amp * CUBE_GAIN; // (s.amp: the period's shimmer, growl's and fry's)
    if (vw >= 0.5f) {
        s.pw = pw;
        s.voiced = vd;
        if (av * vw > 0.25f && !unvoiced) { s.pw += (y * y - s.pw) * agcPw; s.voiced = true; }
    }
    return y * av * vw * s.agc * 0.55f * levelK + rest;
}

void Choir::run(float in, float& L, float& R) {
    L = R = 0;
    if (!on) return;
    const float k = float(frameAt / frameLen);
    for (int i = 0; i < n; ++i) {
        Singer& s = sg[i];
        if (s.wait > 0) continue;
        const ChoirFrame &a = s.from, &b = s.to;
        float av = lerpf(a.av, b.av, k), ah = lerpf(a.ah, b.ah, k) * cons, af = lerpf(a.af, b.af, k) * cons, ab = lerpf(a.ab, b.ab, k) * cons;
        if (unvoiced) { ah = std::max(ah, av * 0.7f); av = 0; }
        float flow = 0;
        const float src = glottis(s, flow);
        // aspiration: the H and the breath, gated by the glottal flow (pulsed), with what leaks through when it closes
        const float nz = rnd(s.rng);
        s.asp += (nz - s.asp) * 0.5f;
        const float gr = c.growl / 100;
        // (a whisper holds the glottis open: its noise is not pulsed)
        const float aspN = unvoiced ? s.asp * 1.25f : s.asp * (s.leak + (1 - s.leak) * flow) * (1 + gr * 0.8f);
        if (s.engine == SE_TUBE) { // (the tube runs its lanes together, after)
            tSrc[i] = src * av + in * 0.5f;
            tFlow[i] = flow;
            tAsp[i] = aspN * (ah * 0.9f + aspK * av * 0.6f) * TUBE_ASP;
            tFric[i] = cons * (0.7f + 0.6f * c.diction / 100);
            tNoise[i] = rnd(s.rng);
            tAv[i] = av;
            continue;
        }
        const float out = s.engine == SE_FOF ? fofRun(s, src, aspN, av, ah, af, ab, k)
                        : s.engine == SE_CUBE && c.cube != nullptr ? cubeRun(s, src, aspN, in, av, ah, af, ab, k)
                        : klatt(s, src, aspN, in, av, ah, af, ab, k);
        L += out * s.panL * s.gainNow;
        R += out * s.panR * s.gainNow;
    }
    if (anyTube) {
        float y[4];
        tube.run(tSrc, tFlow, tAsp, tFric, tNoise, y);
        for (int i = 0; i < n; ++i) {
            Singer& s = sg[i];
            if (s.engine != SE_TUBE || s.wait > 0) continue;
            s.tubeLp += (y[i] * TUBE_GAIN - s.tubeLp) * tubeLpK; const float x = s.tubeLp, av = tAv[i];
            if (av > 0.25f && !unvoiced) { s.pw += (x * x / (av * av) - s.pw) * agcPw; s.voiced = true; }
            float out = x * s.agc * 0.55f;
            if (s.whG > 0) out += s.wh.run(x) * s.whG * 2.5f * s.agc;
            out *= levelK * s.gainNow;
            L += out * s.panL;
            R += out * s.panR;
        }
        for (int i = 0; i < 4; ++i) tSrc[i] = tAsp[i] = tNoise[i] = 0;
    }
    // BREATH SYNC: the breath in before the phrase, a rush of noise through the open mouth
    if (inhaleLen > 0 && inhaleMs < inhaleLen) {
        const float u = inhaleMs / inhaleLen;
        const float env = s88m::sin(float(PI) * s88m::pow(u, 0.7f)) * inhaleAmt;
        const float nz = inhaleBp.run(rnd(nrng)) * env * 0.35f;
        L += nz;
        R += nz;
    }
    L *= gain * 0.6f * fadeG;
    R *= gain * 0.6f * fadeG;
}

} // namespace s88
