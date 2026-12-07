// The loaders that read files: the wavetable ROM (tables.json + tables.wav), the sample library (samples.json +
// samples.wav), a song's drawn sets, and the WAV reader under them. Input: a mode byte, a 16-bit JSON length, the
// JSON, then the WAV bytes.
#include "fuzz_common.h"
#include "../../src/stellate88/Samples.h"
#include "../../src/stellate88/Tables.h"

extern "C" int LLVMFuzzerTestOneInput(const uint8_t* data, size_t size) {
    if (size < 3 || size > 4000000) return 0;
    const int mode = data[0] % 4;
    const size_t jl = std::min(size - 3, size_t(data[1]) | size_t(data[2]) << 8);
    const std::string json(reinterpret_cast<const char*>(data + 3), jl);
    const uint8_t* wav = data + 3 + jl;
    const size_t wl = size - 3 - jl;
    switch (mode) {
    case 0: {
        auto rom = s88::loadTableRom(json, wav, wl);
        for (const auto& s : rom->sets) {
            s.ensure();
            if (s.frames < 1 || s.frames > (s.card.empty() ? s88::WaveSet::maxFrames : s88::WaveSet::maxCardFrames) || s.dims[0] * s.dims[1] * s.dims[2] != s.frames) std::abort();
            const float p[3] = { 0.5f, 0.5f, 0.5f };
            s88::Corners c;
            s88::cornersOf(s, p, c);
            for (int q = 0; q < c.n; ++q) if (!std::isfinite(s.at(c.frame[q], 3, 0.3))) std::abort();
        }
        break;
    }
    case 1: {
        s88::Bank b;
        b.loadLibrary(json, wav, wl);
        for (size_t i = 0; i < b.samples.size() && i < 8; ++i) {
            int rr = 0;
            (void)b.pick(int(i), 60, 100, 1, rr, 7);
            (void)b.chop(int(i), 0);
        }
        break;
    }
    case 2: {
        bool ok = false;
        const s88::Json j = s88::Json::parse(json, &ok);
        if (ok) { const s88::WaveSet w = s88::waveSetFromJson(j); if (w.frames > s88::WaveSet::maxFrames) std::abort(); }
        break;
    }
    default: {
        const uint8_t* d = nullptr;
        size_t len = 0;
        int bits = 0, ch = 0, rate = 0;
        if (s88::wavData(wav, wl, d, len, bits, ch, rate) && (d < wav || d + len > wav + wl)) std::abort();
        break;
    }
    }
    return 0;
}
