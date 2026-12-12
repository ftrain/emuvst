// CHIP (docs/STELLATE88.md section 62): the macros' stepping, the period registers, the 4-bit tables, the console's mixer,
// and patch.chip read from the song. The voice's side is ChipVoice.h (run from Synth.cpp).
#include "Chip.h"
#include "Json.h"
#include "Maths.h"
#include <algorithm>
#include <cmath>

namespace s88 {

// 3 dB a step: level k is 10^(-3 (15 - k) / 20), 0 silent
const float CHIP_VOL[16] = { 0.f, 0.00794f, 0.01122f, 0.01585f, 0.02239f, 0.03162f, 0.04467f, 0.06310f,
                             0.08913f, 0.12589f, 0.17783f, 0.25119f, 0.35481f, 0.50119f, 0.70795f, 1.f };
const float CHIP_DUTY[4] = { 0.125f, 0.25f, 0.5f, 0.75f };

double ChipPatch::tickHz(double bpm) const {
    static const double HZ[4] = { 50, 60, 100, 200 };
    return rate >= 4 ? std::max(1.0, bpm) / 15 * std::clamp(sync, 1, 48) : HZ[std::clamp(rate, 0, 3)];
}

int macroStep(const Macro& m, int& pos, bool held) {
    if (m.n <= 0) return 0;
    pos = std::clamp(pos, 0, m.n - 1);
    const int v = m.v[size_t(pos)];
    const int rel = m.rel < m.n ? m.rel : -1, loop = m.loop < m.n ? m.loop : -1;
    if (held && rel >= 0 && pos == rel) { if (loop >= 0 && loop <= rel) pos = loop; } // (held at the release point, or round its loop)
    else if (pos + 1 < m.n) ++pos;
    else if (loop >= 0 && (rel < 0 || loop > rel)) pos = loop; // (a loop after the release point loops once let go)
    return v;
}

void macroRelease(const Macro& m, int& pos) {
    if (m.rel >= 0 && m.rel < m.n && pos <= m.rel) pos = std::min(m.rel + 1, m.n - 1);
}

double chipQuantHz(double hz, int clock, int voice, bool buzzEnv) {
    if (clock <= CK_FREE || clock >= numChipClocks || !(hz > 0)) return hz;
    static const double MASTER[numChipClocks] = { 0, 1789773, 2000000, 4194304, 3579545 };
    double base = 0, off = 0;
    int lo = 1, hi = 2047;
    if (buzzEnv) { base = MASTER[clock] / 256; hi = 65535; }
    else switch (clock) {
    case CK_CONSOLE: base = MASTER[clock] / (voice == CV_TRI ? 32 : 16); off = 1; lo = 0; hi = 2047; break;
    case CK_BUZZER: base = MASTER[clock] / 16; hi = 4095; break;
    case CK_HANDHELD: base = voice == CV_WAVE ? 65536 : 131072; hi = 2048; break; // (the register counts up to 2048: f = base / (2048 - x))
    default: base = MASTER[clock] / 32; hi = 1023; break;                          // (CK_PSG)
    }
    const double p = std::clamp(std::round(base / hz - off), double(lo), double(hi));
    return base / (p + off);
}

int chipLevelIndex(float lin) {
    if (!(lin > 0)) return 0;
    const double k = std::round(15 + 20 * std::log10(double(lin)) / 3);
    return int(std::clamp(k, 0.0, 15.0));
}

int buzzStep(int shape, double e) {
    if (e < 0) e = 0;
    const int r = int(std::floor(e * 16)), s = r & 15, cycle = int(std::floor(e));
    switch (shape) {
    case BZ_SAWDOWN: return 15 - s;
    case BZ_SAWUP: return s;
    case BZ_TRIDOWN: return (cycle & 1) ? s : 15 - s;
    case BZ_TRIUP: return (cycle & 1) ? 15 - s : s;
    case BZ_DOWNLOW: return e < 1 ? 15 - s : 0;
    case BZ_UPLOW: return e < 1 ? s : 0;
    case BZ_DOWNHIGH: return e < 1 ? 15 - s : 15;
    default: return e < 1 ? s : 15; // BZ_UPHIGH
    }
}

float consoleMix(float pulse, float tri, float noise) {
    const float p = pulse > 0 ? 95.88f / (8128.f / pulse + 100.f) : 0.f;
    const float tn = tri / 8227.f + noise / 12241.f;
    const float t = tn > 0 ? 159.79f / (1.f / tn + 100.f) : 0.f;
    return p + t;
}

namespace {
Macro macroFrom(const Json& j, int lo, int hi, int modes) {
    Macro m;
    if (!j.isObject()) return m;
    for (const auto& x : j["v"].items()) {
        if (m.n >= macLen) break;
        m.v[size_t(m.n++)] = int16_t(std::clamp(x.integer(0), lo, hi));
    }
    m.loop = std::clamp(j["loop"].integer(-1), -1, macLen - 1);
    m.rel = std::clamp(j["rel"].integer(-1), -1, macLen - 1);
    m.mode = std::clamp(j["mode"].integer(0), 0, modes - 1);
    return m;
}
} // namespace

ChipPatch chipFrom(const Json& j) {
    ChipPatch c;
    // wave RAM's first wave as it comes: a sine, 4 bits deep
    for (int i = 0; i < wramLen; ++i) c.wram[0][size_t(i)] = uint8_t(std::lround(7.5 + 7.5 * s88m::sin(2 * 3.14159265358979 * (i + 0.5) / wramLen)));
    if (!j.isObject()) return c;
    c.on = true;
    c.rate = std::clamp(j["rate"].integer(0), 0, 4);
    c.sync = std::clamp(j["sync"].integer(6), 1, 48);
    const Json& vj = j["voice"];
    for (size_t k = 0; k < 4; ++k) c.voice[k] = std::clamp(vj[k].integer(CV_NONE), 0, numChipVoices - 1);
    c.clock = std::clamp(j["clock"].integer(CK_FREE), 0, numChipClocks - 1);
    c.mix = std::clamp(j["mix"].integer(CM_LINEAR), 0, 1);
    c.buzz = std::clamp(j["buzz"].integer(BZ_SAWDOWN), 0, numBuzzShapes - 1);
    c.ratio = std::clamp(float(j["ratio"].num(1)), 0.125f, 8.f);
    c.sq = std::clamp(float(j["sq"].num(0)), 0.f, 100.f);
    c.semi = std::clamp(float(j["semi"].num(0)), -24.f, 24.f);
    const Json& wj = j["wram"];
    if (wj.isArray() && wj.size() > 0) {
        c.nw = int(std::min<size_t>(wramWaves, wj.size()));
        for (int w = 0; w < c.nw; ++w)
            for (size_t i = 0; i < size_t(wramLen); ++i) c.wram[size_t(w)][i] = uint8_t(std::clamp(wj[size_t(w)][i].integer(0), 0, 15));
    }
    c.mac[MAC_ARP] = macroFrom(j["arp"], -96, 127, 2);
    c.mac[MAC_PITCH] = macroFrom(j["pitch"], -4800, 4800, 2);
    c.mac[MAC_VOL] = macroFrom(j["vol"], 0, 15, 1);
    c.mac[MAC_DUTY] = macroFrom(j["duty"], 0, 7, 1);
    c.mac[MAC_NOISE] = macroFrom(j["noise"], 0, 2, 1);
    return c;
}

int chipCost(const ChipPatch& c) { return c.on ? 1 : 0; }

} // namespace s88
