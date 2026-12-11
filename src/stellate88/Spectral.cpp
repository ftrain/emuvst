// SPECTRA: a phase vocoder (Kinds.h) on an FFT stage of its own: 1024 points, a frame every 256. Each frame takes two
// windows of the operator's sample a hop apart; a band's level is the later window's, and its phase turns on by what
// it turned between the two, whatever the place in the sample did since the last frame. So time and pitch are apart:
// STRETCH moves through the sample at SPEED (the pitch is the key's), FREEZE stays where PLACE says (one moment's
// spectrum, held as long as the key), SMEAR throws each band's phase away (the spectrum without its shape in time).
// BLUR makes each band slow to follow. The frames overlap and add into a ring the note reads at its pitch.
#include "Kinds.h"
#include "Model.h"
#include "Samples.h"

namespace s88 {
namespace kind {
namespace {

constexpr int N = 1024, HOP = 256, BINS = N / 2 + 1, RING = 2048;
static_assert(RING + 3 * BINS <= memLen, "the ring, each band's phase and its level fit the operator's memory");
struct Voc {
    double place, travel; // where PLACE puts it (frames of the sample), and how far SPEED has taken it since
    double rd, rate;      // the read point in the ring (samples made), and its step a sample
    long made;            // samples the frames have finished
    float speed, blur;
    int model;
    const Sample* smp;
    Rng rng;
};
struct Hann {
    float w[N];
    Hann() { for (int i = 0; i < N; ++i) w[i] = float(0.5 - 0.5 * s88m::cos(2 * PI * i / N)); }
};
const Hann HANN;

// a window of the sample from frame `at`, into re (im zeroed), and its transform
void window(const Sample& sm, long at, float* re, float* im) {
    const float* d = sm.data->data();
    const long len = long(sm.length());
    for (int i = 0; i < N; ++i) {
        const long j = at + i;
        re[i] = j >= 0 && j < len ? d[j] * HANN.w[i] : 0.f;
        im[i] = 0;
    }
    fft(re, im, N, false);
}

void frame(Mem m, Voc& v) {
    float* ring = m.buf;
    float* zr = m.buf + RING;
    float* zi = zr + BINS;
    float* mag = zi + BINS;
    const Sample& sm = *v.smp;
    const double len = double(sm.length());
    double p = v.place + v.travel;
    const bool loops = sm.loop >= 0 && sm.loopEnd > sm.loop + N; // a looped sample: round its loop; another: its end, and silence after
    if (loops && p >= sm.loopEnd - N) p = sm.loop + std::fmod(p - (sm.loopEnd - N), double(sm.loopEnd - N - sm.loop));
    if (p < 0) p = 0;
    float ar[N], ai[N], br[N], bi[N];
    window(sm, long(p) - HOP, ar, ai);
    window(sm, long(p), br, bi);
    const float keep = v.blur;
    for (int k = 0; k < BINS; ++k) {
        const float level = std::sqrt(br[k] * br[k] + bi[k] * bi[k]);
        mag[k] = snap0(level + (mag[k] - level) * keep);
        float cr, ci;
        if (v.model == 2) { // SMEAR: any phase
            const float a = v.rng.uni() * 2 * float(PI);
            cr = s88m::cos(a); ci = s88m::sin(a);
            zr[k] = cr; zi[k] = ci;
        } else if (v.made == 0) { // the first frame: each band starts at the phase the sample has it at
            if (level > 1e-12f) { zr[k] = br[k] / level; zi[k] = bi[k] / level; }
        } else {            // the turn between the two windows: b times a's conjugate, its length let go
            cr = br[k] * ar[k] + bi[k] * ai[k];
            ci = bi[k] * ar[k] - br[k] * ai[k];
            const float cm = std::sqrt(cr * cr + ci * ci);
            if (cm > 1e-12f) {
                cr /= cm; ci /= cm;
                const float x = zr[k] * cr - zi[k] * ci, y = zr[k] * ci + zi[k] * cr;
                const float fix = (3 - (x * x + y * y)) * 0.5f;
                zr[k] = x * fix; zi[k] = y * fix;
            }
        }
    }
    for (int k = 0; k < BINS; ++k) { ar[k] = mag[k] * zr[k]; ai[k] = mag[k] * zi[k]; }
    for (int k = 1; k < N / 2; ++k) { ar[N - k] = ar[k]; ai[N - k] = -ai[k]; }
    ai[0] = ai[N / 2] = 0;
    fft(ar, ai, N, true);
    // the frame, windowed again, added where the last ones left off (the hop it newly reaches is cleared first)
    for (int i = 0; i < HOP; ++i) ring[(v.made + N - HOP + i) & (RING - 1)] = 0;
    const float g = 1 / (1.5f * N);
    for (int i = 0; i < N; ++i) ring[(v.made + i) & (RING - 1)] += ar[i] * HANN.w[i] * g;
    v.made += HOP;
    v.travel += HOP * double(v.speed);
    if (!loops && v.travel > len + N) v.travel = len + N;
    if (loops && v.travel > 64 * len) v.travel -= double(sm.loopEnd - N - sm.loop) * std::floor((v.travel - len) / double(sm.loopEnd - N - sm.loop));
}

void set(Mem m, const Ctl& c) {
    Voc& v = state<Voc>(m);
    v.smp = c.smp != nullptr && c.smp->length() > size_t(2 * N) ? c.smp : nullptr;
    if (v.smp == nullptr) return;
    v.place = double(c.pos) * double(v.smp->length() - N);
    v.speed = v.model == 1 ? 0.f : c.posY * 2;
    v.blur = clip(c.posZ, 0, 1) * 0.97f;
    // the ring read at the key's pitch: the sample's own rate and root, as a SAMPLE plays (at most two octaves up)
    v.rate = double(v.smp->rate) / c.sr * (c.op->keytrack ? c.hz / sampleHz(*v.smp) : 1.0);
    v.rate = v.rate < 0.01 ? 0.01 : v.rate > 4 ? 4 : v.rate;
}
void begin(Mem m, const Ctl& c, int model) {
    Voc& v = state<Voc>(m);
    v.model = model;
    v.rng.s = c.seed | 1;
    for (int k = 0; k < BINS; ++k) m.buf[RING + k] = 1; // each band's phase: a point on the circle
    set(m, c);
}
void startStretch(Mem m, const Ctl& c) { begin(m, c, 0); }
void startFreeze(Mem m, const Ctl& c) { begin(m, c, 1); }
void startSmear(Mem m, const Ctl& c) { begin(m, c, 2); }

float tick(Mem m, float) {
    Voc& v = state<Voc>(m);
    if (v.smp == nullptr) return 0;
    if (v.rd + 2 >= double(v.made)) frame(m, v); // (a frame gives 256 samples and a sample takes at most 4: one is enough)
    const long i = long(v.rd);
    const float f = float(v.rd - double(i));
    const float a = m.buf[i & (RING - 1)], b = m.buf[(i + 1) & (RING - 1)];
    v.rd += v.rate;
    return (a + (b - a) * f) * 2;
}

} // namespace
const Model STRETCH = { "STRETCH", startStretch, set, tick };
const Model FREEZE = { "FREEZE", startFreeze, set, tick };
const Model SMEAR = { "SMEAR", startSmear, set, tick };
} // namespace kind
} // namespace s88
