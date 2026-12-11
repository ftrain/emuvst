// The microcode's machine: a program loaded and running (its instructions and the verifier: MicroProg.h).
#pragma once
#include "MicroProg.h"
#include "Fx.h"
#include <memory>

namespace s88 {
namespace mc {

// a delay line of floats, read d samples back as DelayLine reads it (Fx.h), from a point off samples into the chunk
struct Line {
    std::vector<float> buf;
    size_t w = 0;
    float tap(double d, size_t off) const {
        const size_t n = buf.size();
        d = !(d >= 1) ? 1 : d > double(n - 2) ? double(n - 2) : d; // (a NaN read 1 back, never cast to a place)
        const size_t i = size_t(d);
        const float fr = float(d - double(i));
        size_t wo = w + off;
        if (wo >= n) wo -= n;
        size_t ia = wo + n - i;
        if (ia >= n) ia -= n;
        const size_t ib = ia == 0 ? n - 1 : ia - 1;
        const float a = buf[ia], b = buf[ib];
        return a + (b - a) * fr;
    }
};

// a native block (NATIVE): one of the machine's own inserts, run in place on a chunk. Made by makeNative (Insert.cpp)
// when the program loads, off the audio thread.
struct Native {
    virtual ~Native() = default;
    virtual void reset() = 0;
    virtual void run(float* L, float* R, int n, const float p[4], double bpm, double pos16, double inc16) = 0;
};
std::unique_ptr<Native> makeNative(const std::string& name, double sr);

// (52, LIVE) can a voice design's program run per voice: verified, no delay lines, no native blocks
inline bool liveOk(const Prog& p) { return p.ok && p.lines.empty() && p.natives.empty(); }

// a program loaded and running: its registers and memory, made in load() (never in run())
class Machine {
public:
    bool load(const Prog& p, double sr); // a verified program; false (and silent) otherwise
    void prepare(double sr);             // the lines remade at a new rate, the state reset
    void reset();
    // one block: in and out may be the same buffers. p: the slot's knobs (0..100). pos16, inc16: the song's clock.
    void run(const float* inL, const float* inR, float* outL, float* outR, int n, const float p[4], double bpm, double pos16, double inc16);
    // (52, LIVE) a voice's machine: its rate set as the note's pitch moves (the samples a cycle), the lines left as
    // they are; only for a program with none (liveOk)
    void setRate(double rate) { sr = rate; }
    const Prog& prog() const { return pr; }
    bool ready() const { return pr.ok; }
    // (for the tests and the step-through: the registers as the last chunk left them)
    const double* k() const { return K; }
    const double* b(int i) const { return B[i]; }

private:
    Prog pr;
    double sr = 48000;
    double B[NBUF][CHUNK] = {};
    double K[NK] = {};
    Biquad Q[NBQ];
    Line L[NLINE];
    std::unique_ptr<Native> N[NNAT];
    float nl[CHUNK] = {}, nr[CHUNK] = {};
};

} // namespace mc
} // namespace s88
