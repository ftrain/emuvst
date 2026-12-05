#include "Fx.h"
#include <algorithm>
#include <cmath>

namespace s88 {

namespace {
inline float fastTanh(float x) { // Pade approximation, exact enough for a drive stage
    if (x > 4.97f) return 1;
    if (x < -4.97f) return -1;
    const float x2 = x * x;
    return x * (135135 + x2 * (17325 + x2 * (378 + x2))) / (135135 + x2 * (62370 + x2 * (3150 + x2 * 28)));
}
// WebAudio's StereoPannerNode on a stereo input
inline void stereoPan(float pan, float& L, float& R) {
    const float x = pan <= 0 ? pan + 1 : pan;
    const float gl = std::cos(x * float(PI) / 2), gr = std::sin(x * float(PI) / 2);
    if (pan <= 0) { const float l = L + R * gl; R = R * gr; L = l; }
    else { const float r = R + L * gr; L = L * gl; R = r; }
}
} // namespace

void Biquad::lowpass(double hz, double q, double sr) {
    hz = std::clamp(hz, 10.0, sr * 0.45);
    const double w = 2 * PI * hz / sr, al = std::sin(w) / (2 * q), c = std::cos(w), a0 = 1 + al;
    b0 = (1 - c) / 2 / a0; b1 = (1 - c) / a0; b2 = b0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
}

void Biquad::highpass(double hz, double q, double sr) {
    hz = std::clamp(hz, 10.0, sr * 0.45);
    const double w = 2 * PI * hz / sr, al = std::sin(w) / (2 * q), c = std::cos(w), a0 = 1 + al;
    b0 = (1 + c) / 2 / a0; b1 = -(1 + c) / a0; b2 = b0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
}

void Biquad::allpass(double hz, double q, double sr) {
    hz = std::clamp(hz, 10.0, sr * 0.45);
    const double w = 2 * PI * hz / sr, al = std::sin(w) / (2 * q), c = std::cos(w), a0 = 1 + al;
    b0 = (1 - al) / a0; b1 = -2 * c / a0; b2 = (1 + al) / a0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
}

void FxSlotProc::prepare(double rate) {
    sr = rate;
    for (auto& d : pre) d.init(size_t(sr * 0.25));
    for (auto& d : ap) d.init(size_t(sr * 0.02));
    for (auto& d : fdn) d.init(size_t(sr * 0.2));
    for (auto& d : dl) d.init(size_t(sr * 3.1));
    for (auto& d : ens) d.init(size_t(sr * 0.06));
    for (auto& d : shim) d.init(size_t(sr * 0.2));
    dirty = true;
    reset();
}

void FxSlotProc::reset() {
    for (auto& d : pre) d.clear();
    for (auto& d : ap) d.clear();
    for (auto& d : fdn) d.clear();
    for (auto& d : dl) d.clear();
    for (auto& d : ens) d.clear();
    for (auto& d : shim) d.clear();
    shimFb[0] = shimFb[1] = 0;
    shimHp.reset(); tapeHp.reset();
    for (auto& x : fdnLp) x = 0;
    lp.reset(); tone.reset();
    for (auto& b : lp2) b.reset();
    for (auto& b : aps) b.reset();
    fbL = fbR = 0;
    phFb[0] = phFb[1] = 0;
    hold[0] = hold[1] = 0;
    holdN = 0;
    gate = gateEnv = gateTimer = 0;
    delayNow = -1;
}

void FxSlotProc::set(const FxSlot& slot, double newBpm) {
    float np[4];
    for (int i = 0; i < 4; ++i) np[i] = clampf(slot.p[i], 0, 100) / 100;
    const bool changed = slot.type != type || np[0] != p[0] || np[1] != p[1] || np[2] != p[2] || np[3] != p[3]
        || slot.sync != sync || slot.div != div || (slot.sync && newBpm != bpm);
    if (!changed && !dirty) return;
    if (slot.type != type) reset();
    type = slot.type;
    for (int i = 0; i < 4; ++i) p[i] = np[i];
    sync = slot.sync; div = slot.div; bpm = newBpm;
    dirty = false;

    switch (type) {
    case FX_HALL: case FX_PLATE: case FX_ROOM: case FX_GATED: case FX_SHIMMER: {
        // engine.js convolves with a decaying noise burst of these lengths; the network is tuned to match
        const double secs = type == FX_HALL || type == FX_SHIMMER ? 1 + p[0] * 5 : type == FX_PLATE ? 0.6 + p[0] * 3.4 : type == FX_ROOM ? 0.2 + p[0] * 1.2 : 0.12 + p[0] * 0.5;
        const double size = type == FX_HALL || type == FX_SHIMMER ? 0.8 + p[0] * 0.7 : type == FX_PLATE ? 0.55 : type == FX_ROOM ? 0.3 + p[0] * 0.4 : 0.5;
        const double rt60 = type == FX_GATED ? 3.0 : secs * 0.55;
        const double base[8] = { 29.7, 37.1, 41.1, 43.7, 53.3, 59.9, 67.7, 73.1 };
        for (int i = 0; i < 8; ++i) {
            fdnLen[i] = std::min(base[i] * size * 0.001 * sr, double(fdn[i].buf.size() - 4));
            fdnGain[i] = std::pow(10.0, -3.0 * fdnLen[i] / (rt60 * sr));
        }
        const double apBase[4] = { 4.77, 3.59, 12.73, 9.31 };
        for (int i = 0; i < 4; ++i) apLen[i] = apBase[i] * 0.001 * sr * (type == FX_PLATE ? 1.4 : 1.0);
        const double dampP = type == FX_PLATE ? p[1] : p[2];
        shimHp.highpass(350, 0.7, sr);
        damp = 0.05 + dampP * 0.85;
        preLen = std::max(1.0, sr * (type == FX_SHIMMER ? 0.02 : type == FX_HALL ? p[1] * 0.2 : type == FX_PLATE ? p[2] * 0.1 : type == FX_ROOM ? 0.004 + (1 - p[2]) * 0.01 : 0.004));
        width = 0.5 + p[3] * 0.5;
        apG = type == FX_GATED ? 0.3 + p[1] * 0.4 : type == FX_PLATE ? 0.7 : 0.6;
        wet = type == FX_GATED ? 0.5 : 0.35;
        gated = type == FX_GATED;
        gateLen = secs * sr;
        break;
    }
    case FX_ECHO: case FX_PINGPONG:
        lp.lowpass(1500 + p[2] * 14000, 0.75, sr);
        break;
    case FX_TAPE:
        lp.lowpass(1200 + p[2] * 7000, 0.6, sr);
        tapeHp.highpass(90, 0.6, sr);
        break;
    case FX_ENSEMBLE:
        for (auto& b : lp2) b.lowpass(2000 + p[3] * 16000, 0.75, sr);
        break;
    case FX_CRUSHER:
        tone.lowpass(1200 + p[3] * 16000, 0.75, sr);
        break;
    case FX_DRIVE:
        tone.lowpass(1500 + p[1] * 15000, 0.75, sr);
        break;
    default: break;
    }
}

void FxSlotProc::reverb(const float* inL, const float* inR, float* outL, float* outR, int n) {
    for (int i = 0; i < n; ++i) {
        pre[0].push(inL[i]);
        pre[1].push(inR[i]);
        const float l = pre[0].tap(preLen), r = pre[1].tap(preLen);
        float x = (l + r) * 0.5f;
        if (type == FX_SHIMMER) { // an octave up of the tail, back into the tank
            const float fb = (shimFb[0] + shimFb[1]) * 0.5f;
            shim[0].push(shimHp.run(fb, 0));
            const double W = sr * 0.08;
            shimPh += 1.0 / W; // two read heads moving at twice speed, crossfaded
            if (shimPh >= 1) shimPh -= 1;
            double o = 0;
            for (int h = 0; h < 2; ++h) {
                double ph = shimPh + h * 0.5;
                ph -= std::floor(ph);
                const double d = (1 - ph) * W + 2;
                o += shim[0].tap(d) * std::sin(PI * ph);
            }
            x += float(o) * p[1] * 0.55f;
        }
        if (gated) { // the gate opens on a hit and holds for the gate time
            const double a = std::fabs(x);
            const bool onset = a > 0.02 && a > gateEnv * 1.6;
            gateEnv = std::max(a, gateEnv * 0.9995);
            if (onset) gateTimer = gateLen;
            const double target = gateTimer > 0 ? 1.0 : 0.0;
            gateTimer -= 1;
            gate += (target - gate) * (target > gate ? 0.05 : 0.004);
        }
        for (int k = 0; k < 4; ++k) { // diffusion
            const float d = ap[k].tap(apLen[k]);
            const float v = x + float(apG) * d;
            ap[k].push(v);
            x = d - float(apG) * v;
        }
        float o[8];
        for (int k = 0; k < 8; ++k) {
            const float y = fdn[k].tap(fdnLen[k]);
            fdnLp[k] += (double(y) - fdnLp[k]) * (1 - damp);
            o[k] = float(fdnLp[k] * fdnGain[k]);
        }
        // Householder feedback: y - 2/N * sum
        float sum = 0;
        for (int k = 0; k < 8; ++k) sum += o[k];
        sum *= 0.25f;
        const float inj[2] = { x + (l - r) * 0.15f, x - (l - r) * 0.15f };
        for (int k = 0; k < 8; ++k) fdn[k].push(o[k] - sum + inj[k & 1] * 0.5f);
        float wl = (o[0] + o[2] + o[4] + o[6]), wr = (o[1] + o[3] + o[5] + o[7]);
        const float mid = (wl + wr) * 0.5f, side = (wl - wr) * 0.5f * float(width);
        wl = (mid + side) * float(wet);
        wr = (mid - side) * float(wet);
        if (gated) { wl *= float(gate); wr *= float(gate); }
        shimFb[0] = wl; shimFb[1] = wr;
        outL[i] = wl;
        outR[i] = wr;
    }
}

double FxSlotProc::lfoInc(double freeHz, int k) {
    if (!sync) return freeHz / sr;
    const double beats = RATE_SYNC_BEATS[std::clamp(div, 0, numRateSync - 1)];
    (void)k;
    return clkInc / (beats * 4);
}

void FxSlotProc::process(const float* inL, const float* inR, float* outL, float* outR, int n) {
    if (sync && (type == FX_ENSEMBLE || type == FX_FLANGER || type == FX_PHASER)) { // locked to the bar
        const double beats = RATE_SYNC_BEATS[std::clamp(div, 0, numRateSync - 1)];
        for (int k = 0; k < 3; ++k) { double ph = clkPos / (beats * 4) + k / 3.0; lfo[k] = ph - std::floor(ph) + 1e-9; }
    }
    switch (type) {
    case FX_HALL: case FX_PLATE: case FX_ROOM: case FX_GATED: case FX_SHIMMER:
        reverb(inL, inR, outL, outR, n);
        return;
    case FX_TAPE: { // a tape loop: wow and flutter, the tape's saturation and its band in the feedback
        const double secs = sync ? 60.0 / bpm * ECHO_SYNC_BEATS[std::clamp(div, 0, numEchoSync - 1)] : 0.06 + p[0] * 0.9;
        const double target = std::min(secs * sr, double(dl[0].buf.size()) - 8 - sr * 0.02);
        if (delayNow < 0) delayNow = target;
        const float fb = p[1] * 0.95f;
        const double wowD = (0.0005 + p[3] * 0.003) * sr, flD = (0.0001 + p[3] * 0.0004) * sr;
        for (int i = 0; i < n; ++i) {
            delayNow += (target - delayNow) * 0.0002;
            lfo[0] += 0.6 / sr; if (lfo[0] >= 1) lfo[0] -= 1;
            lfo[1] += 6.3 / sr; if (lfo[1] >= 1) lfo[1] -= 1;
            const double d = delayNow + wowD * (1 + std::sin(2 * PI * lfo[0])) + flD * std::sin(2 * PI * lfo[1]);
            const float yl = dl[0].tap(d), yr = dl[1].tap(d * 1.003);
            const float sl = fastTanh(tapeHp.run(lp.run(yl, 0), 0) * 1.3f) * 0.8f, sr2 = fastTanh(tapeHp.run(lp.run(yr, 1), 1) * 1.3f) * 0.8f;
            dl[0].push(fastTanh(inL[i] * 0.9f + sl * fb));
            dl[1].push(fastTanh(inR[i] * 0.9f + sr2 * fb));
            outL[i] = sl;
            outR[i] = sr2;
        }
        return;
    }
    case FX_ECHO: case FX_PINGPONG: {
        const double secs = sync ? 60.0 / bpm * ECHO_SYNC_BEATS[std::clamp(div, 0, numEchoSync - 1)] : 0.06 + p[0] * 0.9;
        const double target = std::min(secs * sr, double(dl[0].buf.size() - 8));
        if (delayNow < 0) delayNow = target;
        const float fb = p[1] * 0.85f;
        const double wowInc = 0.4 / sr, wowDepth = p[3] * 0.004 * sr;
        for (int i = 0; i < n; ++i) {
            delayNow += (target - delayNow) * 0.0005; // glide to a new time instead of clicking
            if (type == FX_ECHO) {
                lfo[0] += wowInc;
                if (lfo[0] >= 1) lfo[0] -= 1;
                const double d = delayNow + std::sin(2 * PI * lfo[0]) * wowDepth;
                const float yl = lp.run(dl[0].tap(d), 0), yr = lp.run(dl[1].tap(d), 1);
                dl[0].push(inL[i] + yl * fb);
                dl[1].push(inR[i] + yr * fb);
                outL[i] = yl;
                outR[i] = yr;
            } else {
                const float mono = lp.run((inL[i] + inR[i]) * 0.5f, 0);
                const float l = dl[0].tap(delayNow), r = dl[1].tap(delayNow);
                dl[0].push(mono + r * fb);
                dl[1].push(l * fb);
                const float s = p[3];
                const float xl = (-s + 1) * float(PI) / 4, xr = (s + 1) * float(PI) / 4; // equal-power pans of the two taps
                outL[i] = l * std::cos(xl) + r * std::cos(xr);
                outR[i] = l * std::sin(xl) + r * std::sin(xr);
            }
        }
        return;
    }
    case FX_ENSEMBLE: {
        for (int i = 0; i < n; ++i) {
            ens[0].push(inL[i]);
            ens[1].push(inR[i]);
            float L = 0, R = 0;
            for (int k = 0; k < 3; ++k) {
                if (lfo[k] == 0) lfo[k] = (0.2 + p[0] * 5 + k * 0.13) * 0.3 * k; // the oscillators start 0.3 s apart
                lfo[k] += lfoInc(0.2 + p[0] * 5 + k * 0.13, k);
                if (lfo[k] >= 1) lfo[k] -= 1;
                const double d = (0.01 + k * 0.005 + std::sin(2 * PI * lfo[k]) * (0.001 + p[1] * 0.006)) * sr;
                float l = lp2[k].run(ens[0].tap(d), 0), r = lp2[k].run(ens[1].tap(d), 1);
                stereoPan(float(k - 1) * p[2], l, r);
                L += l;
                R += r;
            }
            outL[i] = L;
            outR[i] = R;
        }
        return;
    }
    case FX_FLANGER: {
        const float g = p[2] * 0.9f;
        for (int i = 0; i < n; ++i) {
            lfo[0] += lfoInc(0.05 + p[0] * 3, 0);
            if (lfo[0] >= 1) lfo[0] -= 1;
            const double d = (0.001 + p[3] * 0.006 + std::sin(2 * PI * lfo[0]) * (0.0005 + p[1] * 0.003)) * sr;
            const float yl = dl[0].tap(d), yr = dl[1].tap(d);
            dl[0].push(inL[i] + yl * g);
            dl[1].push(inR[i] + yr * g);
            outL[i] = yl + inL[i];
            outR[i] = yr + inR[i];
        }
        return;
    }
    case FX_PHASER: {
        const int stages = 2 + int(std::lround(p[3] * 4)) * 2;
        const float fbk = p[2] * 0.7f; // engine.js leaves FEEDBACK unused
        for (int i = 0; i < n; i += 16) {
            const int m = std::min(16, n - i);
            lfo[0] += lfoInc(0.05 + p[0] * 4, 0) * m;
            if (lfo[0] >= 1) lfo[0] -= 1;
            const double hz = std::max(20.0, 700 + std::sin(2 * PI * lfo[0]) * (100 + p[1] * 1500));
            for (int k = 0; k < stages; ++k) aps[k].allpass(hz, 1.0, sr);
            for (int j = i; j < i + m; ++j) {
                float l = inL[j] + phFb[0] * fbk, r = inR[j] + phFb[1] * fbk;
                for (int k = 0; k < stages; ++k) { l = aps[k].run(l, 0); r = aps[k].run(r, 1); }
                phFb[0] = l; phFb[1] = r;
                outL[j] = l + inL[j];
                outR[j] = r + inR[j];
            }
        }
        return;
    }
    case FX_CRUSHER: case FX_DRIVE: {
        const bool crusher = type == FX_CRUSHER;
        const float steps = crusher ? std::pow(2.f, 2 + std::round((1 - p[0]) * 10)) : 0;
        const float drive = 1 + (crusher ? p[2] : p[0]) * 10;
        const float bite = crusher ? 1 : 1 - p[2] * 0.3f;
        const float gain = crusher ? 1 : p[3] * 1.4f;
        const int every = crusher ? 1 + int(p[1] * p[1] * 24) : 1; // RATE: sample-rate reduction (engine.js used it as a tone control)
        for (int i = 0; i < n; ++i) {
            float io[2] = { inL[i], inR[i] };
            if (--holdN <= 0) {
                holdN = every;
                for (int c = 0; c < 2; ++c) {
                    float x = fastTanh(clampf(io[c], -1, 1) * drive) * bite;
                    if (steps > 0) x = std::round(x * steps) / steps;
                    hold[c] = x;
                }
            }
            outL[i] = tone.run(hold[0], 0) * gain;
            outR[i] = tone.run(hold[1], 1) * gain;
        }
        return;
    }
    default:
        std::fill(outL, outL + n, 0.f);
        std::fill(outR, outR + n, 0.f);
    }
}

void Limiter::prepare(double sr) {
    att = 1 - std::exp(-1 / (0.002 * sr));
    rel = 1 - std::exp(-1 / (0.12 * sr));
    gr = 0;
}

namespace {
inline float ceiling(float x) { // transparent below 0.8, approaches 1.0
    const float a = std::fabs(x);
    if (a <= 0.8f) return x;
    const float over = (a - 0.8f) / 0.2f;
    const float y = 0.8f + 0.2f * over / (1 + over);
    return x < 0 ? -y : y;
}
} // namespace

void Limiter::process(float* L, float* R, int n) {
    const double thr = -4, knee = 3, ratio = 16;
    for (int i = 0; i < n; ++i) {
        const double pk = std::max(std::fabs(L[i]), std::fabs(R[i]));
        const double db = pk > 1e-6 ? 20 * std::log10(pk) : -120;
        double over = db - thr, target = 0;
        if (over > knee / 2) target = over * (1 - 1 / ratio);
        else if (over > -knee / 2) { const double x = over + knee / 2; target = (1 - 1 / ratio) * x * x / (2 * knee); }
        gr += (target - gr) * (target > gr ? att : rel);
        if (gr > 1e-4) {
            const float g = float(std::pow(10.0, -gr / 20));
            L[i] *= g;
            R[i] *= g;
        }
        // the compressor's 2 ms attack lets the front of a hit through; a soft ceiling keeps it under full scale
        L[i] = ceiling(L[i]);
        R[i] = ceiling(R[i]);
    }
}

} // namespace s88
