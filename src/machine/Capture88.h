// The sound chips' input (spec 44: the AUDIO track's recorder): what an input device hands over, kept until the chips
// ask for it. The device's thread pushes frames as they come (SDL3's recording stream, Snd88.cpp; a test, a buffer);
// the chips' thread pulls a block before each render and gives it to the engine (Engine::setInput), as the browser's
// worklet gives its microphone and the plugin its side input. One pusher, one puller, no locks and no memory taken
// after it is made. No SDL here: tests/s88capture.cpp drives it without a device.
//
// The two devices have clocks of their own, so the ring is kept near now: nothing is handed over until kPrime frames
// wait (the device's blocks are not the chips'), and when more than kMax wait the oldest go (the input ran fast, or
// the chips stopped asking). Frames that have not come are silence, and the ring primes again.
#pragma once
#include <algorithm>
#include <atomic>
#include <cstdint>
#include <vector>

namespace s88m {

class Capture88 {
public:
    static constexpr uint32_t kSize = 16384; // frames (a power of two): a third of a second at 48 kHz
    static constexpr uint32_t kPrime = 512, kMax = 4096;
    Capture88() : buf(2 * kSize, 0.f) {}

    // on: what waits is thrown away (it is from before), and frames are handed over from now
    void start() {
        mark.store(w.load(std::memory_order_acquire), std::memory_order_release); // (nothing is pushed while it is off)
        flush.store(true, std::memory_order_release);
        active.store(true, std::memory_order_release);
    }
    void stop() { active.store(false, std::memory_order_release); }
    bool on() const { return active.load(std::memory_order_acquire); }

    // the device's thread: frames of 1 or 2 channels, interleaved (a mono input is on both sides). What does not fit
    // (nobody is pulling) is left out
    void push(const float* x, int frames, int channels) {
        if (!x || frames <= 0 || channels < 1 || !on()) return;
        const uint32_t w0 = w.load(std::memory_order_relaxed), room = kSize - (w0 - r.load(std::memory_order_acquire));
        const uint32_t n = std::min(uint32_t(frames), room);
        for (uint32_t i = 0; i < n; ++i) {
            const size_t at = size_t((w0 + i) & (kSize - 1)) * 2;
            buf[at] = x[size_t(i) * size_t(channels)];
            buf[at + 1] = channels > 1 ? x[size_t(i) * size_t(channels) + 1] : buf[at];
        }
        w.store(w0 + n, std::memory_order_release);
        if (n < uint32_t(frames)) refused.fetch_add(int64_t(uint32_t(frames) - n), std::memory_order_relaxed);
    }

    // the chips' thread: n frames into L and R. False while the input is off (L and R are not touched: the engine's
    // input is then none)
    bool pull(float* L, float* R, int n) {
        if (!on()) return false;
        uint32_t r0 = r.load(std::memory_order_relaxed);
        if (flush.exchange(false, std::memory_order_acq_rel)) { r0 = mark.load(std::memory_order_acquire); primed = false; }
        const uint32_t w0 = w.load(std::memory_order_acquire);
        uint32_t have = w0 - r0;
        if (!primed && have >= kPrime) primed = true;
        uint32_t take = 0;
        if (primed) {
            if (have > kMax + uint32_t(n)) { // too far behind now: the oldest go
                const uint32_t skip = have - (kPrime + uint32_t(n));
                r0 += skip; have -= skip;
                dropped.fetch_add(int64_t(skip), std::memory_order_relaxed);
            }
            take = std::min(have, uint32_t(n));
            for (uint32_t i = 0; i < take; ++i) {
                const size_t at = size_t((r0 + i) & (kSize - 1)) * 2;
                L[i] = buf[at]; R[i] = buf[at + 1];
            }
            if (take < uint32_t(n)) { primed = false; starved.fetch_add(int64_t(uint32_t(n) - take), std::memory_order_relaxed); }
        }
        for (uint32_t i = take; i < uint32_t(n); ++i) L[i] = R[i] = 0.f;
        r.store(r0 + take, std::memory_order_release);
        return true;
    }

    uint32_t waiting() const { return w.load(std::memory_order_acquire) - r.load(std::memory_order_acquire); }
    // what went wrong, in frames: left out for want of room, thrown away to catch up, asked for before they came
    std::atomic<int64_t> refused { 0 }, dropped { 0 }, starved { 0 };

private:
    std::vector<float> buf;
    std::atomic<uint32_t> w { 0 }, r { 0 }, mark { 0 };
    std::atomic<bool> active { false }, flush { false };
    bool primed = false; // (the puller's)
};

} // namespace s88m
