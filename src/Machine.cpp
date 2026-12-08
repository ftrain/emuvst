#include "Machine.h"
#include "chips.h"
#include "sid.h"
#include <cstring>
#include <vector>

namespace {
constexpr double clockHz = C64_FREQUENCY;     // PAL, 985248 Hz
constexpr int cyclesPerFrame = 312 * 63;      // PAL raster lines * cycles per line
constexpr int cyclesPerMidiByte = 315;        // 10 bits at 31250 baud = 320 us

chips_range_t range(const void* p, size_t n) { return { const_cast<void*>(p), n }; }

// reSID models leakage in the SID's envelope DAC, so an envelope at zero still
// lets through about 1/255 of the oscillator, which keeps running after a note
// ends. Real SIDs bleed like this, but in a synth it's an endless hum at the
// pitch of the last note. Make zero silent; the tables are built once, by the
// first SID constructed.
struct SilentEnvelopeZero : reSID::EnvelopeGenerator {
    static void apply() { model_dac[0][0] = model_dac[1][0] = 0; }
};

// MC6850 ACIA wired as on a Datel/Siel/JMS MIDI cartridge, interrupting on IRQ:
// $DE04 control (w), $DE05 transmit (w), $DE06 status (r), $DE07 receive (r).
// Cynthcart autodetects it, the SidSynth programs use it by default.
struct Acia {
    uint8_t control = 3, rx = 0; // control & 3 == 3: master reset
    bool full = false;           // receive register full
    int wait = 0;                // cycles until the wire can deliver the next byte
    uint8_t queue[4096];
    unsigned head = 0, tail = 0;

    bool inReset() const { return (control & 3) == 3; }
    bool irq() const {
        return !inReset() && (((control & 0x80) && full) || (control & 0x60) == 0x20);
    }
    uint8_t status() const { // bit 0 RX full, bit 1 TX empty, bit 7 IRQ
        return inReset() ? 0 : uint8_t((full ? 0x01 : 0) | 0x02 | (irq() ? 0x80 : 0));
    }
    void push(uint8_t b) { if (head - tail < sizeof queue) queue[head++ % sizeof queue] = b; }
    void tick() {
        if (inReset()) { tail = head; full = false; return; } // a held ACIA hears nothing
        if (wait > 0) { --wait; return; }
        if (!full && tail != head) { rx = queue[tail++ % sizeof queue]; full = true; wait = cyclesPerMidiByte; }
    }
};
} // namespace

struct Machine::Impl {
    // reSID's Filter() works out its cutoff (set_w0: f0_dac[fc]) before its reset() sets fc, so fc is whatever the heap
    // held: a reused block put it past the table and crashed. Impl is made in zeroed memory: the SIDs start at fc 0
    static void* operator new(size_t n) { void* p = ::operator new(n); std::memset(p, 0, n); return p; }
    static void operator delete(void* p) { ::operator delete(p); }
    c64_t c64;
    reSID::SID sid[2];  // $D400 (mirrored up to $D7FF), and $DF00 like a SIDcart II
    bool stereo = false; // the program has written to the second SID
    Acia acia;
    std::vector<short> out = std::vector<short>(1 << 16); // L/R pairs, rendered, not yet consumed
    int outCount = 0;                                       // in pairs
    reSID::cycle_count pending = 0; // cycles the SIDs still have to catch up on
    double sampleRate = 44100;
    bool muted = false;
    int frameCycles = 0;
    bool newFrame = false;

    void syncSid() {
        if (muted) { sid[0].clock(pending); sid[1].clock(pending); pending = 0; }
        const int room = int(out.size() / 2);
        while (pending > 0) {
            if (outCount == room) outCount = 0; // nobody is listening
            // Both SIDs get the same cycles and the same room, so they stay in
            // step. (Asking the second for only as many samples as the first
            // made doesn't work: given room for none, reSID doesn't clock it.)
            reSID::cycle_count cycles = pending;
            const int n = sid[0].clock(pending, &out[size_t(2 * outCount)], room - outCount, 2);
            sid[1].clock(cycles, &out[size_t(2 * outCount + 1)], room - outCount, 2);
            outCount += n;
        }
    }

    // One bus cycle of the C64, plus the devices chips doesn't have.
    void tick() {
        uint64_t pins = c64_tick(&c64, c64.pins);
        const uint16_t addr = M6502_GET_ADDR(pins);
        const bool read = (pins & M6502_RW) != 0;
        ++pending;
        const int chip = !c64.io_mapped ? -1
                       : (addr & 0xFC00) == 0xD400 ? 0  // $D400-$D7FF
                       : (addr & 0xFFE0) == 0xDF00 ? 1  // $DF00-$DF1F, in I/O 2
                       : -1;
        if (chip >= 0) {
            syncSid();
            if (read) { M6502_SET_DATA(pins, (uint8_t) sid[chip].read(addr & 0x1F)); }
            else { sid[chip].write(addr & 0x1F, M6502_GET_DATA(pins)); stereo |= chip == 1; }
        } else if (c64.io_mapped && (addr & 0xFF00) == 0xDE00) { // I/O 1: MIDI cartridge
            if (read && addr == 0xDE06) { M6502_SET_DATA(pins, acia.status()); }
            else if (read && addr == 0xDE07) { M6502_SET_DATA(pins, acia.rx); acia.full = false; }
            else if (!read && addr == 0xDE04) acia.control = M6502_GET_DATA(pins);
        }
        acia.tick();
        if (acia.irq()) pins |= M6502_IRQ;
        c64.pins = pins;
        if (++frameCycles == cyclesPerFrame) { frameCycles = 0; newFrame = true; }
    }

    void runFor(double seconds) {
        for (int i = 0, n = int(seconds * clockHz); i < n; ++i) tick();
        syncSid();
    }
};

Machine::Machine(const Roms& roms, const uint8_t* prg, size_t prgSize) : impl(new Impl) {
    auto& m = *impl;
    SilentEnvelopeZero::apply();
    c64_desc_t desc = {};
    desc.roms.kernal = range(roms.kernal, 0x2000);
    desc.roms.basic = range(roms.basic, 0x2000);
    desc.roms.chars = range(roms.chargen, 0x1000);
    c64_init(&m.c64, &desc);
    kbd_register_key(&m.c64.kbd, keyShift, 7, 1, 0);     // left SHIFT, held like C= or CTRL
    kbd_register_key(&m.c64.kbd, keyShiftLock, 7, 1, 0); // SHIFT LOCK, a second switch on it
    kbd_register_key(&m.c64.kbd, keyUpArrow, 6, 6, 0);   // the ↑ key, next to RESTORE
    setSampleRate(44100);
    setSidModel(true);

    m.muted = true;
    for (int i = 0; i < 3 * clockHz && !(m.c64.cpu.PC >= 0xE5CD && m.c64.cpu.PC <= 0xE5D6); ++i)
        m.tick(); // power on until the KERNAL waits for keys at READY.
    if (prgSize > 2) {
        const uint16_t loadAddr = uint16_t(prg[0] | prg[1] << 8);
        c64_quickload(&m.c64, range(prg, prgSize));
        if (loadAddr == 0x0801) c64_basic_run(&m.c64);
        else c64_basic_syscall(&m.c64, loadAddr);
        m.runFor(0.5);
    }
    m.muted = false;
}

Machine::~Machine() = default;

void Machine::setSampleRate(double hz) {
    impl->sampleRate = hz;
    for (auto& sid : impl->sid) sid.set_sampling_parameters(clockHz, reSID::SAMPLE_RESAMPLE, hz);
    impl->outCount = 0;
}

void Machine::setSidModel(bool mos8580) {
    for (auto& sid : impl->sid) sid.set_chip_model(mos8580 ? reSID::MOS8580 : reSID::MOS6581);
}

void Machine::midiIn(const uint8_t* bytes, size_t n) {
    for (size_t i = 0; i < n; ++i) impl->acia.push(bytes[i]);
}

void Machine::key(int c64Key, bool down) {
    if (down) c64_key_down(&impl->c64, c64Key);
    else c64_key_up(&impl->c64, c64Key);
}

void Machine::render(float* left, float* right, int n) {
    auto& m = *impl;
    while (m.outCount < n) {
        const int cycles = int((n - m.outCount) * clockHz / m.sampleRate) + 1;
        for (int i = 0; i < cycles; ++i) m.tick();
        m.syncSid();
    }
    for (int i = 0; i < n; ++i) {
        const float l = m.out[size_t(2 * i)] / 32768.0f;
        const float r = m.stereo ? m.out[size_t(2 * i + 1)] / 32768.0f : l; // one SID: centre it
        if (right != nullptr) { left[i] = l; right[i] = r; }
        else left[i] = 0.5f * (l + r);
    }
    std::memmove(m.out.data(), m.out.data() + 2 * n, size_t(2 * (m.outCount - n)) * sizeof(short));
    m.outCount -= n;
    kbd_update(&m.c64.kbd, uint32_t(n * 1e6 / m.sampleRate));
}

bool Machine::copyScreen(uint8_t* dst) {
    if (!impl->newFrame) return false;
    impl->newFrame = false;
    for (int y = 0; y < screenHeight; ++y)
        std::memcpy(dst + y * screenWidth, impl->c64.fb + y * M6569_FRAMEBUFFER_WIDTH, screenWidth);
    return true;
}

const uint32_t* Machine::palette() {
    return static_cast<const uint32_t*>(m6569_palette().ptr);
}
