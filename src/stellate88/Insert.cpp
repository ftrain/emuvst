#include "Insert.h"
#include "Mangles.h"
#include <algorithm>
#include <cmath>

namespace s88 {

namespace {
inline float softClip(float x) {
    if (x > 3) return 1;
    if (x < -3) return -1;
    return x * (27 + x * x) / (27 + 9 * x * x);
}
inline double rateBeats(float idx) { return RATE_SYNC_BEATS[std::clamp(int(std::lround(idx)), 0, numRateSync - 1)]; }
inline float ringAt(const std::vector<int16_t>& r, double p) {
    const size_t n = r.size();
    double q = std::fmod(p, double(n));
    if (!(q >= 0)) q = q < 0 ? q + double(n) : 0;
    const size_t i = std::min(n - 1, size_t(q)), j = (i + 1) % n;
    const float f = float(q - double(i));
    return (float(r[i]) + float(r[j] - r[i]) * f) * (1.f / 16384);
}
inline int16_t toRing(float x) { return int16_t(std::lround(clampf(std::isfinite(x) ? x : 0.f, -1.99f, 1.99f) * 16384)); } // +-2 full scale
} // namespace

void InsertProc::prepare(double rate, bool withRing) {
    sr = rate;
    for (auto& r : ring) r.assign(withRing ? size_t(sr * 3) : 0, 0);
    reset();
}

void InsertProc::reset() {
    ic1[0] = ic1[1] = ic2[0] = ic2[1] = 0;
    cPk = cMs = cGr = 0;
    tA1 = tA2 = tR1 = tR2 = 0;
    gPk = 0; gGain = 1; gHold = 0; gOpen = true;
    keyHpf.reset(); keyHz = -1;
    tone.reset();
    hold[0] = hold[1] = 0;
    holdN = 0;
    gateEnv = 1;
    slice = -1;
    rd[0] = rd[1] = Reader {};
    fade = 0;
    haveLast = false;
    phOff = 0;
    lastBeats = -1;
}

void InsertProc::process(const InsertSlot& s, float* L, float* R, int n, const Clock& clk, uint32_t seed, const float* key) {
    if (s.type != type) { // a new effect fades in from dry
        if (s.type != INS_OFF) { reset(); wet = 0; }
        type = s.type == INS_OFF && wet > 1e-4f ? type : s.type;
        if (s.type != INS_OFF) type = s.type;
    }
    const float target = s.type == INS_OFF ? 0.f : clampf(s.mix, 0, 100) / 100;
    if (type == INS_OFF || (target == 0 && wet < 1e-4f)) { wet = 0; type = s.type; return; }
    const float wk = float(1 - std::exp(-1 / (0.01 * sr)));
    // the chopper keeps its ring running and works on the whole block
    if (type == INS_CHOPPER && ring[0].empty()) return; // (a pad strip has no CHOPPER)
    if (type == INS_CHOPPER) {
        // process wet into the buffers, mixing with dry inside
        chopper(s, L, R, n, clk, seed);
        wet += (target - wet) * (1 - std::pow(1 - wk, float(n)));
        if (s.type == INS_OFF && wet < 1e-4f) type = INS_OFF;
        return;
    }
    const float* p = s.p;
    // the key (section 35): through its high-pass when the slot has one (designed when it moves, a block at a time)
    const float khz = key != nullptr && s.keyHp > 0 ? float(eq::cutHz(s.keyHp)) : 0.f;
    if (khz > 0 && khz != keyHz) { if (keyHz <= 0) keyHpf.reset(); keyHpf.highpass(khz, 0.7071, sr); }
    keyHz = khz;
    auto keyAt = [&](int i) { return khz > 0 ? keyHpf.run(key[i], 0) : key[i]; };
    // moving: a parameter differs from the last block's; each glides across the block (still: exactly as ever)
    const bool moving = haveLast && (p[0] != lastP[0] || p[1] != lastP[1] || p[2] != lastP[2] || p[3] != lastP[3]);
    const float inv = 1.f / float(std::max(1, n));
    auto at = [&](int q, int i) { return lastP[q] + (p[q] - lastP[q]) * (float(i + 1) * inv); };
    // a synced rate that changes: the phase goes on from where it was (phOff), not from where the new rate would put it
    auto syncPhase = [&](double beats) {
        if (lastBeats > 0 && beats != lastBeats) phOff += clk.pos16 / (lastBeats * 4) - clk.pos16 / (beats * 4);
        lastBeats = beats;
    };
    switch (type) {
    case INS_GATE: {
        static const double RATE[3] = { 1, 2, 0.5 };
        const double step = RATE[std::clamp(int(std::lround(p[0])), 0, 2)];
        float depth = clampf(p[1], 0, 100) / 100, smooth = clampf(p[2], 0, 100) / 100, swing = clampf(p[3], 0, 100) / 100 * 0.33f;
        float att = float(1 - std::exp(-1 / ((0.0005 + smooth * 0.012) * sr))), rel = float(1 - std::exp(-1 / ((0.002 + smooth * 0.04) * sr)));
        for (int i = 0; i < n; ++i) {
            if (moving) {
                depth = clampf(at(1, i), 0, 100) / 100; swing = clampf(at(3, i), 0, 100) / 100 * 0.33f;
                if ((i & 15) == 0) { smooth = clampf(at(2, i), 0, 100) / 100; att = float(1 - std::exp(-1 / ((0.0005 + smooth * 0.012) * sr))); rel = float(1 - std::exp(-1 / ((0.002 + smooth * 0.04) * sr))); }
            }
            const double pos = clk.pos16 + clk.inc16 * i;
            const double sp = pos / step;
            const long si = long(std::floor(sp));
            double fr = sp - double(si);
            const int idx = int(((si % 16) + 16) % 16);
            bool open = (s.steps >> idx) & 1;
            if (si & 1) { if (fr < swing) open = false; fr = (fr - swing) / (1 - swing); }
            if (fr > 0.72) open = false;
            const float tg = open ? 1.f : 1 - depth;
            gateEnv += (tg - gateEnv) * (tg > gateEnv ? att : rel);
            wet += (target - wet) * wk;
            const float g = 1 - wet + wet * gateEnv;
            L[i] *= g;
            R[i] *= g;
        }
        break;
    }
    case INS_FILTER: {
        const double beats = rateBeats(p[3]);
        syncPhase(beats);
        double base = 40 * std::pow(2.0, clampf(p[0], 0, 100) / 100 * 8.6), depthOct = clampf(p[2], 0, 100) / 100 * 4;
        k = 2 - clampf(p[1], 0, 100) / 100 * 1.9;
        for (int i = 0; i < n; i += 16) {
            const int m = std::min(16, n - i);
            if (moving) { // (the coefficients every 16 samples, from the parameters there)
                base = 40 * std::pow(2.0, clampf(at(0, i), 0, 100) / 100 * 8.6); depthOct = clampf(at(2, i), 0, 100) / 100 * 4;
                k = 2 - clampf(at(1, i), 0, 100) / 100 * 1.9;
            }
            const double ph = (clk.pos16 + clk.inc16 * i) / (beats * 4) + phOff;
            const double hz = std::clamp(base * std::pow(2.0, depthOct * std::sin(2 * PI * ph)), 20.0, sr * 0.45);
            const double g = std::tan(PI * hz / sr);
            a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
            for (int j = i; j < i + m; ++j) {
                wet += (target - wet) * wk;
                float* io[2] = { &L[j], &R[j] };
                for (int c = 0; c < 2; ++c) {
                    const double x = *io[c], v3 = x - ic2[c], v1 = a1 * ic1[c] + a2 * v3, v2 = ic2[c] + a2 * ic1[c] + a3 * v3;
                    ic1[c] = 2 * v1 - ic1[c];
                    ic2[c] = 2 * v2 - ic2[c];
                    const double y = s.mode == 1 ? v1 * k : s.mode == 2 ? x - k * v1 - v2 : v2;
                    *io[c] = float(x + (y - x) * wet);
                }
            }
        }
        break;
    }
    case INS_DRIVE: {
        float drive = 1 + clampf(p[0], 0, 100) / 100 * 24, bias = clampf(p[2], 0, 100) / 100 * 0.4f, lev = clampf(p[3], 0, 100) / 100 * 1.6f;
        if (!moving) tone.lowpass(800 + clampf(p[1], 0, 100) / 100 * 16000, 0.7, sr);
        float comp = 1 / std::sqrt(drive);
        for (int i = 0; i < n; ++i) {
            if (moving) {
                drive = 1 + clampf(at(0, i), 0, 100) / 100 * 24; bias = clampf(at(2, i), 0, 100) / 100 * 0.4f; lev = clampf(at(3, i), 0, 100) / 100 * 1.6f;
                comp = 1 / std::sqrt(drive);
                if ((i & 15) == 0) tone.lowpass(800 + clampf(at(1, i), 0, 100) / 100 * 16000, 0.7, sr);
            }
            wet += (target - wet) * wk;
            float io[2] = { L[i], R[i] };
            for (int c = 0; c < 2; ++c) {
                const float y = tone.run((softClip(io[c] * drive + bias) - softClip(bias)) * comp * 1.6f, c) * lev;
                io[c] += (y - io[c]) * wet;
            }
            L[i] = io[0]; R[i] = io[1];
        }
        break;
    }
    case INS_CRUSHER: {
        float steps = std::pow(2.f, 1 + (1 - clampf(p[0], 0, 100) / 100) * 14);
        int every = 1 + int(std::pow(clampf(p[1], 0, 100) / 100, 2.f) * 31);
        float drive = 1 + clampf(p[2], 0, 100) / 100 * 6;
        if (!moving) tone.lowpass(1000 + clampf(p[3], 0, 100) / 100 * 17000, 0.7, sr);
        for (int i = 0; i < n; ++i) {
            if (moving) {
                steps = std::pow(2.f, 1 + (1 - clampf(at(0, i), 0, 100) / 100) * 14);
                every = 1 + int(std::pow(clampf(at(1, i), 0, 100) / 100, 2.f) * 31);
                drive = 1 + clampf(at(2, i), 0, 100) / 100 * 6;
                if ((i & 15) == 0) tone.lowpass(1000 + clampf(at(3, i), 0, 100) / 100 * 17000, 0.7, sr);
            }
            wet += (target - wet) * wk;
            if (--holdN <= 0) {
                holdN = every;
                hold[0] = std::round(softClip(L[i] * drive) * steps) / steps;
                hold[1] = std::round(softClip(R[i] * drive) * steps) / steps;
            }
            const float yl = tone.run(hold[0], 0), yr = tone.run(hold[1], 1);
            L[i] += (yl - L[i]) * wet;
            R[i] += (yr - R[i]) * wet;
        }
        break;
    }
    case INS_AUTOPAN: {
        const double beats = rateBeats(p[0]);
        syncPhase(beats);
        float depth = clampf(p[1], 0, 100) / 100, shape = clampf(p[2], 0, 100) / 100, off = clampf(p[3], 0, 100) / 100;
        for (int i = 0; i < n; ++i) {
            if (moving) { depth = clampf(at(1, i), 0, 100) / 100; shape = clampf(at(2, i), 0, 100) / 100; off = clampf(at(3, i), 0, 100) / 100; }
            wet += (target - wet) * wk;
            const double ph = (clk.pos16 + clk.inc16 * i) / (beats * 4) + off + phOff;
            const float sn = float(std::sin(2 * PI * ph));
            const float sq = clampf(sn * 6, -1, 1);
            const float pan = (sn + (sq - sn) * shape) * depth * wet; // -1..1
            const float a = (pan + 1) * float(PI) / 4;
            const float gl = std::cos(a) * 1.4142f, gr = std::sin(a) * 1.4142f;
            L[i] *= gl;
            R[i] *= gr;
        }
        break;
    }
    case INS_COMPRESSOR: {
        // Feed-forward, stereo-linked. The detector: half a peak follower (instant up, down over the release) and half a
        // 5 ms mean square, in dB; the gain computer (dyn::compGainDb: a 6 dB soft knee); the reduction smoothed with
        // the attack going down and the release coming back; auto makeup (what it takes off a -18 dBFS level); the
        // slot's MIX is the dry/wet: parallel ("New York") compression. Parameters glide across the block when they
        // move: the curve every sample, the times every 16.
        float thr = dyn::thresholdDb(p[0]), rat = dyn::ratio(p[1]);
        double atk = std::exp(-1 / (dyn::attackMs(p[2]) * 0.001 * sr)), rel = std::exp(-1 / (dyn::releaseMs(p[3]) * 0.001 * sr));
        // (keyed by another part, section 35, it ducks: no makeup, the part as it was between the key's hits)
        const bool duck = key != nullptr && s.key >= 0;
        float mk = duck ? 0.f : dyn::makeupDb(thr, rat);
        const double msK = 1 - std::exp(-1 / (0.005 * sr));
        for (int i = 0; i < n; ++i) {
            if (moving) { // the curve every sample (its makeup is heard at once); the times every 16
                thr = dyn::thresholdDb(at(0, i)); rat = dyn::ratio(at(1, i)); mk = duck ? 0.f : dyn::makeupDb(thr, rat);
                if ((i & 15) == 0) { atk = std::exp(-1 / (dyn::attackMs(at(2, i)) * 0.001 * sr)); rel = std::exp(-1 / (dyn::releaseMs(at(3, i)) * 0.001 * sr)); }
            }
            // the detector hears the track, or its key (section 35: another track, a pad, the track high-passed)
            const float kx = key != nullptr ? keyAt(i) : 0.f;
            const float x = key != nullptr ? std::fabs(kx) : std::max(std::fabs(L[i]), std::fabs(R[i]));
            cPk = x > cPk ? x : float(cPk * rel + x * (1 - rel));
            cMs += float(((key != nullptr ? kx * kx : (L[i] * L[i] + R[i] * R[i]) * 0.5f) - cMs) * msK);
            const float lv = 0.5f * (20 * std::log10(cPk + 1e-9f)) + 0.5f * (10 * std::log10(cMs + 1e-12f));
            const float want = dyn::compGainDb(lv, thr, rat);
            cGr = want < cGr ? float(want + (cGr - want) * atk) : float(want + (cGr - want) * rel);
            const float g = std::pow(10.f, (cGr + mk) / 20);
            wet += (target - wet) * wk;
            L[i] += (L[i] * g - L[i]) * wet;
            R[i] += (R[i] * g - R[i]) * wet;
        }
        if (std::fabs(cPk) < 1e-20f) cPk = 0;
        if (cMs < 1e-30f) cMs = 0;
        break;
    }
    case INS_NGATE: {
        // NOISE GATE (section 35): a peak follower (instant up, 10 ms down) on the track or its key, in dB; open over the
        // threshold, closed 3 dB under it after a 15 ms hold; the gain glides open over the attack and closed over the
        // release, down to the RANGE (80 dB: shut; less: an expander's dip). Keyed, it is the gated snare and the
        // ducking trick's other half: a pad that opens only when the kick plays.
        float thr = dyn::gateThresholdDb(p[0]), floorG = std::pow(10.f, -dyn::gateRangeDb(p[1]) / 20);
        float atk = float(1 - std::exp(-1 / (dyn::gateAttackMs(p[2]) * 0.001 * sr))), rel = float(1 - std::exp(-1 / (dyn::gateReleaseMs(p[3]) * 0.001 * sr)));
        const float pkRel = float(std::exp(-1 / (0.010 * sr)));
        const int hold = int(dyn::GATE_HOLD_MS * 0.001 * sr);
        for (int i = 0; i < n; ++i) {
            if (moving && (i & 15) == 0) {
                thr = dyn::gateThresholdDb(at(0, i)); floorG = std::pow(10.f, -dyn::gateRangeDb(at(1, i)) / 20);
                atk = float(1 - std::exp(-1 / (dyn::gateAttackMs(at(2, i)) * 0.001 * sr))); rel = float(1 - std::exp(-1 / (dyn::gateReleaseMs(at(3, i)) * 0.001 * sr)));
            }
            const float x = key != nullptr ? std::fabs(keyAt(i)) : std::max(std::fabs(L[i]), std::fabs(R[i]));
            gPk = x > gPk ? x : gPk * pkRel;
            const float lv = 20 * std::log10(gPk + 1e-9f);
            if (lv > thr) { gOpen = true; gHold = hold; }
            else if (lv < thr - dyn::GATE_HYST_DB) { if (gHold > 0) --gHold; else gOpen = false; }
            const float tg = gOpen ? 1.f : floorG;
            gGain += (tg - gGain) * (tg > gGain ? atk : rel);
            wet += (target - wet) * wk;
            const float g = 1 - wet + wet * gGain;
            L[i] *= g;
            R[i] *= g;
        }
        if (gPk < 1e-20f) gPk = 0;
        break;
    }
    case INS_TRANSIENT: {
        // The differential envelope of the SPL Transient Designer: two followers with the same release and a fast and a
        // slow attack (their ratio, in dB, is how much a sound is rising: the attack), two with the same fast attack and
        // a fast and a slow release (how much it is dying away: the sustain). ATTACK and SUSTAIN (50: none) scale those
        // into a gain, at most 18 dB either way; SPEED scales the times (x 0.5 .. 2); OUTPUT -12 .. +12 dB.
        float aAmt = dyn::transientAmount(p[0]), sAmt = dyn::transientAmount(p[1]), spd = dyn::transientSpeed(p[2]), out = dyn::outputDb(p[3]);
        auto coef = [&](float ms) { return float(std::exp(-1 / (double(ms) * spd * 0.001 * sr))); };
        float kFastA = coef(1), kSlowA = coef(25), kRelA = coef(60), kRelFast = coef(15), kRelSlow = coef(250);
        for (int i = 0; i < n; ++i) {
            if (moving && (i & 15) == 0) {
                aAmt = dyn::transientAmount(at(0, i)); sAmt = dyn::transientAmount(at(1, i)); out = dyn::outputDb(at(3, i));
                const float sp2 = dyn::transientSpeed(at(2, i));
                if (sp2 != spd) { spd = sp2; kFastA = coef(1); kSlowA = coef(25); kRelA = coef(60); kRelFast = coef(15); kRelSlow = coef(250); }
            }
            const float x = std::max(std::fabs(L[i]), std::fabs(R[i]));
            auto follow = [x](float& e, float up, float down) { const float k = x > e ? up : down; e = x + (e - x) * k; };
            follow(tA1, kFastA, kRelA);
            follow(tA2, kSlowA, kRelA);
            follow(tR1, kFastA, kRelFast);
            follow(tR2, kFastA, kRelSlow);
            const float attackDb = 20 * std::log10((tA1 + 1e-6f) / (tA2 + 1e-6f)), sustainDb = 20 * std::log10((tR2 + 1e-6f) / (tR1 + 1e-6f));
            const float gDb = clampf(aAmt * std::max(0.f, attackDb) + sAmt * std::max(0.f, sustainDb), -18, 18) + out;
            const float g = std::pow(10.f, gDb / 20);
            wet += (target - wet) * wk;
            L[i] += (L[i] * g - L[i]) * wet;
            R[i] += (R[i] * g - R[i]) * wet;
        }
        for (float* e : { &tA1, &tA2, &tR1, &tR2 }) if (*e < 1e-20f) *e = 0;
        break;
    }
    default: break;
    }
    for (int q = 0; q < 4; ++q) lastP[q] = p[q];
    haveLast = true;
    if (s.type == INS_OFF && wet < 1e-4f) type = INS_OFF;
}

void InsertProc::chopper(const InsertSlot& s, float* L, float* R, int n, const Clock& clk, uint32_t seed) {
    static const double SLICE[4] = { 0.5, 1, 2, 4 };
    const double sl16 = SLICE[std::clamp(int(std::lround(s.p[0])), 0, 3)];
    const double sliceSamples = sl16 / std::max(1e-9, clk.inc16);
    const size_t N = ring[0].size();
    const int FADE = int(std::max(32.0, sr * 0.003));
    const float wk = float(1 - std::exp(-1 / (0.01 * sr)));
    const float target = s.type == INS_OFF ? 0.f : clampf(s.mix, 0, 100) / 100;
    for (int i = 0; i < n; ++i) {
        ring[0][w] = toRing(L[i]);
        ring[1][w] = toRing(R[i]);
        const double pos = clk.pos16 + clk.inc16 * i;
        const long si = long(std::floor(pos / sl16 + 1e-9));
        if (si != slice) { // a slice boundary: what does the next one do?
            slice = si;
            rd[1] = rd[0];
            Reader r;
            const uint32_t h = hash32(seed, uint32_t(si), 77u);
            if (clk.running && hash01(h) * 100 < s.p[1]) {
                r.mode = 1;
                if (hash01(hash32(h, 1)) * 100 < s.p[2]) r.mode = 2;
                else if (hash01(hash32(h, 2)) * 100 < s.p[3]) r.mode = 3;
                r.len = std::min(sliceSamples, double(N) / 2);
                r.start = double(w) - r.len * (1 + double(hash32(h, 3) % 2)); // the slice before (or the one before that)
            }
            rd[0] = r;
            fade = FADE;
        }
        float out[2];
        for (int c = 0; c < 2; ++c) {
            auto read = [&](Reader& r) -> float {
                switch (r.mode) {
                case 1: return ringAt(ring[c], r.start + std::fmod(r.pos, r.len));
                case 2: return ringAt(ring[c], r.start + r.len - 1 - std::fmod(r.pos, r.len));
                case 3: return ringAt(ring[c], r.start + std::fmod(r.pos * 0.5, r.len));
                default: return c ? R[i] : L[i];
                }
            };
            const float a = read(rd[0]);
            if (fade > 0) { const float b = read(rd[1]), f = float(fade) / float(FADE); out[c] = a + (b - a) * f; }
            else out[c] = a;
        }
        rd[0].pos += 1;
        rd[1].pos += 1;
        if (fade > 0) --fade;
        wet += (target - wet) * wk;
        L[i] += (out[0] - L[i]) * wet;
        R[i] += (out[1] - R[i]) * wet;
        if (++w == N) w = 0;
    }
}

void TrackStrip::process(const float* L, const float* R, float level, float pan, bool muted, const float* sends,
                         float* mainL, float* mainR, float* const* sendL, float* const* sendR, float* outL, float* outR, int n, double sr, int pre) {
    const float p = clampf(pan / 100, -1, 1), lv = muted ? 0.f : clampf(level, 0, 200) / 100;
    const float tl = lv * std::min(1.f, 1 - p), tr = lv * std::min(1.f, 1 + p);
    const float k = float(1 - std::exp(-1 / (0.004 * sr)));
    if (gl < 0) { gl = tl0 = tl; gr = tr0 = tr; gm = muted ? 0.f : 1.f; for (int s = 0; s < numFx; ++s) gs[s] = ts0[s] = sends[s]; }
    if (pre & ((1 << numFx) - 1)) { // (section 35) a pre-fader send: the strip's input, cut only by the mute
        const float tm = muted ? 0.f : 1.f;
        for (int i = 0; i < n; ++i) {
            gm += (tm - gm) * k;
            for (int s = 0; s < numFx; ++s) {
                if (!((pre >> s) & 1)) continue;
                const float g = (ts0[s] + (sends[s] - ts0[s]) * float(i + 1) / float(std::max(1, n))) * gm;
                if (g > 1e-5f) { sendL[s][i] += L[i] * g; sendR[s][i] += R[i] * g; }
            }
        }
    } else gm = muted ? 0.f : 1.f;
    // the targets glide in a line across the block (a ramp's steps join up), and a 4 ms one-pole takes off the corners
    const float inv = 1.f / float(std::max(1, n)), dl = (tl - tl0) * inv, dr = (tr - tr0) * inv;
    float ds[numFx];
    for (int s = 0; s < numFx; ++s) ds[s] = (sends[s] - ts0[s]) * inv;
    float pk = 0;
    for (int i = 0; i < n; ++i) {
        const float fi = float(i + 1);
        gl += (tl0 + dl * fi - gl) * k;
        gr += (tr0 + dr * fi - gr) * k;
        const float l = L[i] * gl, r = R[i] * gr;
        mainL[i] += l;
        mainR[i] += r;
        if (outL) outL[i] = l;
        if (outR) outR[i] = r;
        pk = std::max(pk, std::fabs(l) + std::fabs(r));
        for (int s = 0; s < numFx; ++s) {
            gs[s] += (ts0[s] + ds[s] * fi - gs[s]) * k;
            if (gs[s] > 1e-5f && !((pre >> s) & 1)) { sendL[s][i] += l * gs[s]; sendR[s][i] += r * gs[s]; }
        }
    }
    peak = pk;
    tl0 = tl; tr0 = tr;
    for (int s = 0; s < numFx; ++s) ts0[s] = sends[s];
}

} // namespace s88
