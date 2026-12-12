// The microcode's machine: a program loaded and running (its instructions and the verifier: MicroProg.h).
#pragma once
#include "MicroProg.h"
#include "Fx.h"
#include <cstring>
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
    // (52, LIVE) a voice's machine: made once with its code's room (reserveLive, off the audio thread), then bound to a
    // program at each note on the audio thread with nothing allocated (bindLive: a liveOk program, else refused)
    void reserveLive() { pr.code.reserve(MAXCODE); }
    bool bindLive(const Prog& p) {
        if (!liveOk(p) || p.code.size() > pr.code.capacity()) { pr.ok = false; return false; }
        pr.code.assign(p.code.begin(), p.code.end());
        std::memcpy(pr.init, p.init, sizeof pr.init);
        pr.lines.clear(); pr.natives.clear();
        pr.ok = true; pr.cost = p.cost; pr.hash = p.hash;
        reset();
        return true;
    }
    // (THE RACKS) which voice this machine is (DRIFT wanders differently in each), and the song's scale for QUANT (a
    // bit a pitch class from the key; the key 0..11)
    void setVoice(uint32_t v) { salt = v; }
    void setScale(int mask, int key) { scaleMask = (mask & 0xFFF) ? (mask & 0xFFF) : 0xFFF; scaleKey = ((key % 12) + 12) % 12; }
    // (THE RACKS) the voice's key, for KNOTE: its gate (1 held, 0 let go) and velocity (0..1); 1 and 1 until told
    void setNote(double g, double v) { gate = g; vel = v; }
    // (49.4, the USER insert) its KEY's signal for this block (mono, nullptr: none), read by BSIDE; the track's newest note
    // (KNOTE 2, -1 none) and whether the song plays (BCLOCK)
    void setSide(const float* s) { side = s; }
    void setTrack(int note, bool run) { trackNote = note; running = run; }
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
    uint32_t salt = 0;
    int scaleMask = 0xFFF, scaleKey = 0;
    double gate = 1, vel = 1;
    const float* side = nullptr;
    int trackNote = -1;
    bool running = true;
    // (49.4) the vector registers and the vector instructions' memory, made when a program that uses them loads
    std::vector<double> V, vst;
    std::vector<uint32_t> vat; // each instruction's place in vst
    std::vector<uint8_t> vn;   // each instruction's lanes
    double* vreg(int r, int lane) { return &V[size_t((r * NLANE + lane) * CHUNK)]; }
};

} // namespace mc
} // namespace s88
