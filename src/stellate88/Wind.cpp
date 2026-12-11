// PHYS: a waveguide pipe (Kinds.h). REED: a cylindrical bore closed by a single reed, the reed a table of how far
// the pressure across it shuts the opening. JET: a pipe blown across its edge, the jet a delay and a cubic.
// The bore is the operator's delay memory; the breath is the operator's envelope.
#include "Kinds.h"
#include "Model.h"

namespace s88 {
namespace kind {
namespace {

struct Pipe {
    double len, jet;       // the bore's delay and the jet's, in samples
    int w;
    float breath, envT, envS, noise, slope, loss, x1, lp, dcX, dcY, press, lpk, dcR;
    Rng rng;
};
constexpr int HALF = memLen / 2;
double JCAL = 1.0; // the loop's own sample (the line read a sample back)

inline float tap(const float* b, int w, double d, int mask) { // the line read d samples back, between two points
    const int i = int(d);
    const float f = float(d - i);
    const float a = b[(w - i) & mask], c = b[(w - i - 1) & mask];
    return a + (c - a) * f;
}

// the phase delay at w (radians a sample) of a one-pole low-pass y += k (x - y), and of a DC blocker (1 - 1/z) / (1 - R/z)
// (negative: it leads)
inline double lpDelay(double k, double w) { return s88m::atan2((1 - k) * s88m::sin(w), 1 - (1 - k) * s88m::cos(w)) / w; }
inline double dcDelay(double R, double w) { return (s88m::atan2(R * s88m::sin(w), 1 - R * s88m::cos(w)) - (PI - w) / 2) / w; }

void set(Mem m, const Ctl& c, bool jet) {
    Pipe& p = state<Pipe>(m);
    const double hz = c.hz > 1 ? c.hz : 1, per = c.sr / hz;
    // REED: the bore is half a wave long (closed at the reed), less the loop's own delay. JET: a wave and a half
    p.len = jet ? per * 1.5 : per * 0.5 - 1.5; // (the jet's pipe sounds its second mode, a fifth over its length's own)
    const double top = jet ? HALF - 4 : memLen - 4;
    if (jet) {
        // the low-pass in its loop and the DC blocker after it, both set by the pitch (the same shape on every key, so a
        // low note does not find its upper modes brighter and jump to one), their delay at the note taken off the pipe
        const double k = 0.3 * (hz < 220 ? hz / 220 : std::sqrt(hz / 220)) * (1.2 - double(c.op->damp) / 100);
        p.lpk = float(k < 0.004 ? 0.004 : k > 0.6 ? 0.6 : k);
        const double R = 1 - 2 * PI * hz / 8 / c.sr;
        p.dcR = float(R < 0.9 ? 0.9 : R > 0.9995 ? 0.9995 : R);
        const double w = 2 * PI * hz / c.sr;
        p.len -= lpDelay(double(p.lpk), w) + dcDelay(double(p.dcR), w) + JCAL;
    }
    p.len = p.len < 2 ? 2 : p.len > top ? top : p.len;
    p.jet = p.len * (0.30 + 0.04 * double(c.posY));
    if (p.jet < 1) p.jet = 1;
    p.press = (jet ? 1.05f + 0.3f * c.pos : 0.5f + 0.45f * c.pos) * (0.75f + 0.25f * c.vel);
    p.envT = c.held ? (c.env > 0.02f ? 1.f : c.env * 50) : c.env;
    p.noise = (jet ? 0.3f : 0.2f) * clip(c.op->snap / 100, 0, 1);
    p.slope = -0.44f + 0.26f * c.posY;
    p.loss = 0.05f + 0.6f * clip(c.op->damp / 100, 0, 1);
}
void startReed(Mem m, const Ctl& c) { Pipe& p = state<Pipe>(m); p.rng.s = c.seed | 1; set(m, c, false); }
void startJet(Mem m, const Ctl& c) { Pipe& p = state<Pipe>(m); p.rng.s = c.seed | 1; set(m, c, true); }
void blockReed(Mem m, const Ctl& c) { set(m, c, false); }
void blockJet(Mem m, const Ctl& c) { set(m, c, true); }

float tickReed(Mem m, float pm) {
    Pipe& p = state<Pipe>(m);
    p.envS += (p.envT - p.envS) * 0.002f;
    float breath = p.envS * p.press;
    breath += breath * p.noise * p.rng.bi();
    const float bore = tap(m.buf, p.w - 1, p.len, memLen - 1);
    const float z = 0.5f * (bore + p.x1); // the open end: a little of the top lost each trip
    p.x1 = bore;
    p.lp += (z - p.lp) * (1 - p.loss);
    const float pd = -0.95f * p.lp - breath;                        // the pressure across the reed
    const float reed = clip(0.7f + p.slope * pd, -1, 1);            // how far it lets the breath in
    m.buf[p.w & (memLen - 1)] = snap0(breath + pd * reed + pm * 0.1f);
    p.w = (p.w + 1) & (memLen - 1);
    const float dc = bore - p.dcX + 0.995f * p.dcY;
    p.dcX = bore;
    p.dcY = snap0(dc);
    return dc * 1.6f;
}

float tickJet(Mem m, float pm) {
    Pipe& p = state<Pipe>(m);
    float* bore = m.buf;
    float* jet = m.buf + HALF;
    p.envS += (p.envT - p.envS) * 0.002f;
    float breath = p.envS * p.press;
    breath += breath * p.noise * p.rng.bi();
    const float out = tap(bore, p.w - 1, p.len, HALF - 1);
    p.lp += (out - p.lp) * p.lpk; // (a pipe loses its top quickly: without that it jumps to a higher mode)
    const float t0 = -p.lp;
    const float temp = t0 - p.dcX + p.dcR * p.dcY; // (no standing pressure in the pipe)
    p.dcX = t0;
    p.dcY = snap0(temp);
    jet[p.w & (HALF - 1)] = breath - 0.5f * temp + pm * 0.1f;
    float pd = tap(jet, p.w, p.jet, HALF - 1);
    pd = clip(pd * (pd * pd - 1), -1, 1);           // the jet's cubic: it switches in and out of the pipe
    bore[p.w & (HALF - 1)] = snap0(pd + 0.5f * temp);
    p.w = (p.w + 1) & (HALF - 1);
    return out * 0.3f;
}

} // namespace
const Model REED = { "REED", startReed, blockReed, tickReed };
const Model JET = { "JET", startJet, blockJet, tickJet };
} // namespace kind
} // namespace s88
