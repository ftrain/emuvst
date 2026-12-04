#pragma once
#include <cstddef>
#include <cstdint>
#include <memory>

// A PAL Commodore 64 (chips) with a reSID SID chip and a Datel-style MC6850
// MIDI cartridge. Push MIDI bytes in, pull audio out. Not thread safe.
class Machine {
public:
    struct Roms { const void* kernal; const void* basic; const void* chargen; }; // 8K, 8K, 4K
    static constexpr int screenWidth = 392, screenHeight = 272;

    // Boots the C64, loads the PRG and RUNs it (or SYSes its load address).
    Machine(const Roms& roms, const uint8_t* prg, size_t prgSize);
    ~Machine();

    void setSampleRate(double hz);
    void setSidModel(bool mos8580);
    void midiIn(const uint8_t* bytes, size_t n); // into the cartridge's receive queue
    void key(int c64Key, bool down);             // chips C64_KEY_* or ASCII codes
    void render(float* out, int numSamples);     // emulate for as long as the samples last
    bool copyScreen(uint8_t* dst);               // palette indices; false if no new frame
    static const uint32_t* palette();            // 16 colours, 0xAABBGGRR

private:
    struct Impl;
    std::unique_ptr<Impl> impl;
};
