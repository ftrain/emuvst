// PDC: the delay compensation (docs/STELLATE88.md section 69). An insert that reports latency (latency(), in samples)
// makes its track late; the engine delays the paths that are early so everything meets in time at each place signals
// add: the tracks into a GROUP, the tracks and GROUPs into the sends and the master, the KEY into the insert it keys.
// A PdcLine is one such delay: a ring of PDC_CAP samples (one or two channels), made off the audio thread
// (Engine::setSnapshot, the first time a song may need it) and never freed while the engine runs. A change of its
// delay crossfades the old read into the new over PDC_FADE samples: no click. At a delay of 0 it leaves the signal as
// it is (the samples untouched), and keeps writing its ring, so a delay that comes later has the past to read.
#pragma once
#include <algorithm>
#include <atomic>
#include <cstddef>
#include <memory>
#include <vector>

namespace s88 {

constexpr int PDC_CAP = 16384;  // the longest delay a path may need (341 ms at 48 kHz), a power of two
constexpr int PDC_FADE = 256;   // a change of delay: the crossfade, in samples

class PdcLine {
public:
    explicit PdcLine(int channels) { for (int c = 0; c < std::min(2, channels); ++c) buf[c].assign(PDC_CAP, 0.f); ch = std::min(2, channels); }
    // in place: L (and R, for a stereo line) delayed by the line's delay, which moves to want (0..PDC_CAP - 1)
    void run(float* L, float* R, int n, int want) {
        want = std::clamp(want, 0, PDC_CAP - 1);
        if (fade == 0 && want != cur) { nxt = want; fade = PDC_FADE; }
        float* io[2] = { L, R };
        if (fade == 0 && cur == 0) { // (still, at none: the ring written, the signal left alone)
            for (int c = 0; c < ch; ++c) for (int i = 0; i < n; ++i) buf[c][(w + size_t(i)) & MASK] = io[c][i];
            w = (w + size_t(n)) & MASK;
            return;
        }
        for (int i = 0; i < n; ++i) {
            for (int c = 0; c < ch; ++c) buf[c][w] = io[c][i];
            if (fade > 0) {
                const float g = float(PDC_FADE - fade + 1) / float(PDC_FADE);
                for (int c = 0; c < ch; ++c) io[c][i] = at(c, cur) * (1 - g) + at(c, nxt) * g;
                if (--fade == 0) { cur = nxt; if (want != cur) { nxt = want; fade = PDC_FADE; } }
            } else for (int c = 0; c < ch; ++c) io[c][i] = at(c, cur);
            w = (w + 1) & MASK;
        }
    }
    // in place, held at d exactly (no crossfade: a delay that is the sound, INS_TEST_DELAY)
    void hold(float* L, float* R, int n, int d) { cur = nxt = std::clamp(d, 0, PDC_CAP - 1); fade = 0; run(L, R, n, cur); }
    int delay() const { return fade > 0 ? nxt : cur; }
    void reset() { for (auto& b : buf) std::fill(b.begin(), b.end(), 0.f); w = 0; cur = 0; nxt = 0; fade = 0; }

private:
    static constexpr size_t MASK = PDC_CAP - 1;
    float at(int c, int d) const { return buf[c][(w + PDC_CAP - size_t(d)) & MASK]; }
    std::vector<float> buf[2];
    int ch = 2, cur = 0, nxt = 0, fade = 0;
    size_t w = 0;
};

// a line made off the audio thread and taken up there: once made it stays (freed with the engine)
struct PdcSlot {
    std::atomic<PdcLine*> line { nullptr };
    PdcSlot() = default;
    PdcSlot(const PdcSlot&) = delete;
    PdcSlot& operator=(const PdcSlot&) = delete;
    ~PdcSlot() { delete line.exchange(nullptr); }
    void make(int channels) { if (line.load(std::memory_order_acquire) == nullptr) { auto* l = new PdcLine(channels); PdcLine* none = nullptr; if (!line.compare_exchange_strong(none, l, std::memory_order_acq_rel)) delete l; } }
    PdcLine* get() const { return line.load(std::memory_order_acquire); }
};

} // namespace s88
