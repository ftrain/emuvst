#pragma once
#include <cstddef>
#include <cstdint>
#include <memory>

// A PAL Commodore 64 (chips) with two reSID SID chips and a Datel-style MC6850
// MIDI cartridge. Push MIDI bytes in, pull audio out. Not thread safe.
class Machine {
public:
    struct Roms { const void* kernal; const void* basic; const void* chargen; }; // 8K, 8K, 4K
    static constexpr int screenWidth = 392, screenHeight = 272;
    // Key codes added to chips' set: SHIFT as a key you can hold, SHIFT LOCK
    // (wired to the same switch as left SHIFT) and the ↑ key.
    static constexpr int keyShift = 0x06, keyShiftLock = 0x05, keyUpArrow = '^';

    // Boots the C64, loads the PRG and RUNs it (or SYSes its load address).
    Machine(const Roms& roms, const uint8_t* prg, size_t prgSize);
    ~Machine();

    void setSampleRate(double hz);
    void setSidModel(bool mos8580);
    void midiIn(const uint8_t* bytes, size_t n); // into the cartridge's receive queue
    void key(int c64Key, bool down);             // chips C64_KEY_* or ASCII codes
    // Emulates for as long as the samples last. First SID left, second SID
    // (at $DF00) right; until a program uses the second, the first plays in
    // the centre. right == nullptr: mono mix into left.
    void render(float* left, float* right, int numSamples);
    bool copyScreen(uint8_t* dst);               // palette indices; false if no new frame
    static const uint32_t* palette();            // 16 colours, 0xAABBGGRR

private:
    struct Impl;
    std::unique_ptr<Impl> impl;
};
