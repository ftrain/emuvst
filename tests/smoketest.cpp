// Boots each bundled app headless, plays a few MIDI notes into it and checks
// that sound comes out, and that a program using the second SID plays on the
// right, that a second SID sounds as clean as the first, and that notes
// end in silence. Writes <app>.wav and <app>.ppm (screen) to the cwd.
#include "../src/Machine.h"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <iterator>
#include <vector>

static std::vector<uint8_t> slurp(const std::string& name) {
    std::ifstream f(std::string(RES_DIR) + "/" + name, std::ios::binary);
    return { std::istreambuf_iterator<char>(f), {} };
}

static void writeWav(const std::string& path, const std::vector<float>& lr, int rate) { // stereo
    std::ofstream f(path, std::ios::binary);
    auto u32 = [&](uint32_t v) { f.write((const char*) &v, 4); };
    auto u16 = [&](uint16_t v) { f.write((const char*) &v, 2); };
    f << "RIFF"; u32(36 + uint32_t(lr.size()) * 2); f << "WAVEfmt ";
    u32(16); u16(1); u16(2); u32(uint32_t(rate)); u32(uint32_t(rate) * 4); u16(4); u16(16);
    f << "data"; u32(uint32_t(lr.size()) * 2);
    for (float x : lr) u16(uint16_t(int16_t(std::fmax(-1, std::fmin(1, x)) * 32767)));
}

static void writePpm(const std::string& path, Machine& m) {
    std::vector<uint8_t> idx(Machine::screenWidth * Machine::screenHeight);
    m.copyScreen(idx.data());
    std::ofstream f(path, std::ios::binary);
    f << "P6\n" << Machine::screenWidth << " " << Machine::screenHeight << "\n255\n";
    for (uint8_t i : idx) {
        const uint32_t c = Machine::palette()[i & 15];
        const char rgb[] = { char(c), char(c >> 8), char(c >> 16) };
        f.write(rgb, 3);
    }
}

// Plays a tone on the second SID ($DF00) only, then loops: LDA #v / STA $DFxx ... JMP *
static const std::vector<uint8_t> sid2Tone = {
    0x00, 0xC0,                                                     // load at $C000, SYS 49152
    0xA9, 0x0F, 0x8D, 0x18, 0xDF, 0xA9, 0x00, 0x8D, 0x05, 0xDF,     // volume 15, attack/decay 0
    0xA9, 0xF0, 0x8D, 0x06, 0xDF, 0xA9, 0x00, 0x8D, 0x00, 0xDF,     // sustain 15, freq lo 0
    0xA9, 0x1C, 0x8D, 0x01, 0xDF, 0xA9, 0x21, 0x8D, 0x04, 0xDF,     // freq hi $1C, saw + gate
    0x4C, 0x1E, 0xC0,                                               // JMP $C01E
};

int main() {
    const int rate = 48000, block = 256;
    const auto kernal = slurp("kernal.rom"), basic = slurp("basic.rom"), chargen = slurp("chargen.rom");
    int failures = 0;
    // cynthcart6581: on the 6581 every released note would leave the oscillator humming
    for (const char* app : { "cynthcart", "cynthcart6581", "sid303", "sid101", "sid2tone" }) {
        const std::string name = app, file = name == "cynthcart6581" ? "cynthcart" : name;
        const auto prg = name == "sid2tone" ? sid2Tone : slurp(file + ".prg");
        Machine m({ kernal.data(), basic.data(), chargen.data() }, prg.data(), prg.size());
        m.setSampleRate(rate);
        if (name == "cynthcart6581") m.setSidModel(false);
        std::vector<float> wav, left(block), right(block);
        double quiet = 0, loudL = 0, loudR = 0, maxDiff = 0, tail = 0, tailMean[2] = {}, tailSq[2] = {};
        int spikesL = 0, spikesR = 0; // samples far off the line through their neighbours: clicks
        float prev[2][2] = {};        // the two samples before this one, per channel
        for (int b = 0; b < 4 * rate / block; ++b) { // 4 s: silence, then notes
            const int t = b * block;
            if (t >= rate && (t - rate) % (rate / 2) < block && t < 3 * rate) {
                const uint8_t note = uint8_t(48 + 7 * ((t - rate) / (rate / 2)));
                const uint8_t on[] = { 0x90, note, 100 }, off[] = { 0x80, uint8_t(note - 7), 0 };
                if (t > rate + block) m.midiIn(off, 3);
                m.midiIn(on, 3);
            }
            if (t >= 3 * rate && t < 3 * rate + block) { const uint8_t off[] = { 0x80, 48 + 7 * 3, 0 }; m.midiIn(off, 3); }
            m.render(left.data(), right.data(), block);
            for (int i = 0; i < block; ++i) {
                if (t >= 3.5 * rate) // the last half second, well after all notes off
                    for (int c = 0; c < 2; ++c) { const double v = c ? right[i] : left[i]; tailMean[c] += v; tailSq[c] += v * v; }
                if (t < rate) quiet += double(left[i]) * left[i];
                else { loudL += double(left[i]) * left[i]; loudR += double(right[i]) * right[i]; }
                maxDiff = std::fmax(maxDiff, std::fabs(left[i] - right[i]));
                const float now[2] = { left[i], right[i] };
                for (int c = 0; c < 2; ++c) {
                    if (t >= rate && std::fabs(2 * prev[c][1] - prev[c][0] - now[c]) > 0.25f) ++(c ? spikesR : spikesL);
                    prev[c][0] = prev[c][1];
                    prev[c][1] = now[c];
                }
                wav.push_back(left[i]);
                wav.push_back(right[i]);
            }
        }
        const double rmsQuiet = std::sqrt(quiet / rate);
        for (int c = 0; c < 2; ++c) { // AC only: a released note must not leave a hum
            const double n = 0.5 * rate, mean = tailMean[c] / n;
            tail = std::fmax(tail, std::sqrt(std::fmax(0, tailSq[c] / n - mean * mean)));
        }
        const double rmsL = std::sqrt(loudL / (3.0 * rate)), rmsR = std::sqrt(loudR / (3.0 * rate));
        const bool ok = name == "sid2tone"  ? rmsL < 0.001 && rmsR > 0.01            // second SID: right only
                      : name == "cynthcart6581" ? rmsL > 0.01 && tail < 0.0003 // its DC offset fails the rest
                      : name == "cynthcart" ? rmsL > 0.01 && rmsR > 0.01 && rmsL > 4 * rmsQuiet // doubled on both SIDs
                                              && spikesR < spikesL * 1.1 + 10 && tail < 0.0003
                                            : rmsL > 0.01 && rmsL > 4 * rmsQuiet && maxDiff == 0; // one SID: centred
        std::printf("%-13s silence %.4f, left %.4f, right %.4f, max L-R %.4f, clicks %d/%d, tail %.5f  %s\n",
                    app, rmsQuiet, rmsL, rmsR, maxDiff, spikesL, spikesR, tail, ok ? "ok" : "FAIL");
        failures += !ok;
        writeWav(name + ".wav", wav, rate);
        writePpm(name + ".ppm", m);
    }
    return failures;
}
