// Boots each bundled app headless, plays a few MIDI notes into it and checks
// that sound comes out. Writes <app>.wav and <app>.ppm (screen) to the cwd.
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

static void writeWav(const std::string& path, const std::vector<float>& s, int rate) {
    std::ofstream f(path, std::ios::binary);
    auto u32 = [&](uint32_t v) { f.write((const char*) &v, 4); };
    auto u16 = [&](uint16_t v) { f.write((const char*) &v, 2); };
    f << "RIFF"; u32(36 + uint32_t(s.size()) * 2); f << "WAVEfmt ";
    u32(16); u16(1); u16(1); u32(uint32_t(rate)); u32(uint32_t(rate) * 2); u16(2); u16(16);
    f << "data"; u32(uint32_t(s.size()) * 2);
    for (float x : s) u16(uint16_t(int16_t(std::fmax(-1, std::fmin(1, x)) * 32767)));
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

int main() {
    const int rate = 48000, block = 256;
    const auto kernal = slurp("kernal.rom"), basic = slurp("basic.rom"), chargen = slurp("chargen.rom");
    int failures = 0;
    for (const char* app : { "cynthcart", "sid303", "sid101" }) {
        const auto prg = slurp(std::string(app) + ".prg");
        Machine m({ kernal.data(), basic.data(), chargen.data() }, prg.data(), prg.size());
        m.setSampleRate(rate);
        std::vector<float> wav, buf(block);
        double quiet = 0, loud = 0;
        for (int b = 0; b < 4 * rate / block; ++b) { // 4 s: silence, then notes
            const int t = b * block;
            if (t >= rate && (t - rate) % (rate / 2) < block && t < 3 * rate) {
                const uint8_t note = uint8_t(48 + 7 * ((t - rate) / (rate / 2)));
                const uint8_t on[] = { 0x90, note, 100 }, off[] = { 0x80, uint8_t(note - 7), 0 };
                if (t > rate + block) m.midiIn(off, 3);
                m.midiIn(on, 3);
            }
            if (t >= 3 * rate && t < 3 * rate + block) { const uint8_t off[] = { 0xB0, 123, 0 }; m.midiIn(off, 3); }
            m.render(buf.data(), block);
            for (float x : buf) (t < rate ? quiet : loud) += double(x) * x;
            wav.insert(wav.end(), buf.begin(), buf.end());
        }
        const double rmsQuiet = std::sqrt(quiet / rate), rmsLoud = std::sqrt(loud / (3.0 * rate));
        const bool ok = rmsLoud > 0.01 && rmsLoud > 4 * rmsQuiet;
        std::printf("%-10s silence rms %.4f, notes rms %.4f  %s\n", app, rmsQuiet, rmsLoud, ok ? "ok" : "FAIL");
        failures += !ok;
        writeWav(std::string(app) + ".wav", wav, rate);
        writePpm(std::string(app) + ".ppm", m);
    }
    return failures;
}
