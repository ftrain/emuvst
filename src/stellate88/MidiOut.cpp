// MIDI out (docs/STELLATE88.md 60): a track's notes as it plays them (after its mangles, its chords and its follow:
// what reaches noteOn), to a port and a channel, with or without its own voice (LOCAL); its bend, its mod wheel and
// its lanes as controllers; and the MIDI clock (24 a beat) with start, stop, continue and the song position, following
// the transport. The events of a block are collected here; the plugin hands them to the host, the browser to its
// Web MIDI ports (ui/midi.js), each at its frame.
#include "EngineImpl.h"
#include <algorithm>
#include <cmath>

namespace s88 {
namespace {
// the lanes that are a controller on other gear (LaneDst -> CC), and the mod wheel (CC 1) last
constexpr int numLaneCc = 7;
constexpr int LANE_CC[numLaneCc][2] = { { LD_LEVEL, 7 }, { LD_PAN, 10 }, { LD_CUTOFF, 74 }, { LD_RES, 71 }, { LD_DECAY, 75 }, { LD_SENDA, 91 }, { LD_SENDB, 93 } };
} // namespace

void Engine::outEmit(int port, int off, uint8_t a, uint8_t b, uint8_t c, int n) {
    if (port < 1 || port > 4 || nMout >= maxMidiOut) return;
    MidiOut& e = mout[nMout++];
    e.offset = outBase + std::max(0, off);
    e.port = uint8_t(port);
    e.n = uint8_t(n);
    e.b[0] = a; e.b[1] = b; e.b[2] = c;
}

bool Engine::outNoteOn(int t, int note, int vel) {
    const Track& tr = cur->song.tracks[size_t(t)];
    const int port = tr.midiPort;
    if (port < 1) return true;
    const int key = tr.mode == MODE_DRUMS ? 36 + eng::imod(note, 8) : std::clamp(note, 0, 127); // (a pad: from C1, as MIDI in plays them)
    const int ch = std::clamp(tr.midiOutCh, 1, 16) - 1;
    outControls(t);
    if (outHeld[t][key]) outEmit(outHeld[t][key], blockPos, uint8_t(0x80 | outHeldCh[t][key]), uint8_t(key), 64, 3); // (struck again: the last let go first)
    outEmit(port, blockPos, uint8_t(0x90 | ch), uint8_t(key), uint8_t(std::clamp(vel, 1, 127)), 3);
    outHeld[t][key] = uint8_t(port);
    outHeldCh[t][key] = uint8_t(ch);
    return tr.midiLocal;
}

void Engine::outNoteOff(int t, int note, int rvel) {
    const Track& tr = cur->song.tracks[size_t(t)];
    const int key = tr.mode == MODE_DRUMS ? 36 + eng::imod(note, 8) : std::clamp(note, 0, 127);
    if (!outHeld[t][key]) return;
    outEmit(outHeld[t][key], blockPos, uint8_t(0x80 | outHeldCh[t][key]), uint8_t(key), uint8_t(std::clamp(rvel, 0, 127)), 3);
    outHeld[t][key] = 0;
}

void Engine::outNotesOff() {
    for (int t = 0; t < numTracks; ++t)
        for (int k = 0; k < 128; ++k)
            if (outHeld[t][k]) { outEmit(outHeld[t][k], blockPos, uint8_t(0x80 | outHeldCh[t][k]), uint8_t(k), 64, 3); outHeld[t][k] = 0; }
}

void Engine::outControls(int t) {
    if (cur == nullptr || t < 0 || t >= cur->song.nTracks) return;
    const Track& tr = cur->song.tracks[size_t(t)];
    const int port = tr.midiPort;
    if (port != outPortWas[t]) { outPortWas[t] = uint8_t(port); for (auto& v : outCcSent[t]) v = 0; } // (a new port: it has heard nothing yet)
    if (port < 1) return;
    const TrackRt& rt = trk[size_t(t)];
    const uint8_t cc = uint8_t(0xB0 | (std::clamp(tr.midiOutCh, 1, 16) - 1));
    for (int i = 0; i < numLaneCc; ++i) {
        const float l = rt.lane[LANE_CC[i][0]];
        if (l < 0) continue;
        const int v = std::clamp(int(std::lround(l)), 0, 127);
        if (outCcSent[t][i] == v + 1) continue;
        outCcSent[t][i] = int16_t(v + 1);
        outEmit(port, blockPos, cc, uint8_t(LANE_CC[i][1]), uint8_t(v), 3);
    }
    const float mw = std::max(rt.modWheel, t == selected.load(std::memory_order_relaxed) ? modWheelUi : 0.f);
    const int mv = std::clamp(int(std::lround(mw * 127)), 0, 127);
    if (outCcSent[t][7] != mv + 1 && (outCcSent[t][7] != 0 || mv != 0)) { outCcSent[t][7] = int16_t(mv + 1); outEmit(port, blockPos, cc, 1, uint8_t(mv), 3); }
    const int bv = std::clamp(8192 + int(std::lround(rt.bend / 2 * 8192)), 0, 16383); // (bend: +-2 semitones, as MIDI in has it)
    if (outCcSent[t][8] != (bv >> 1) + 1 && (outCcSent[t][8] != 0 || bv != 8192)) {
        outCcSent[t][8] = int16_t((bv >> 1) + 1);
        outEmit(port, blockPos, uint8_t(0xE0 | (cc & 15)), uint8_t(bv & 127), uint8_t(bv >> 7), 3);
    }
}

// The clock, from p0 to p1 (sixteenths) over the block's n frames: a start (from the top) or the song position and a
// continue as the transport starts, a stop as it stops, stop-position-continue where it jumps (a locate, a loop of the
// host's), and a tick each 1/6 of a sixteenth, at its frame
void Engine::outClock(double p0, double p1, double sps, int n) {
    const int mask = clockOutMask.load(std::memory_order_relaxed);
    const bool was = clkWas, jumped = playing && was && std::fabs(p0 - clkExpect) > 1e-6;
    clkWas = playing;
    clkExpect = p1;
    if (mask == 0) return;
    auto all = [&](int off, uint8_t a, uint8_t b, uint8_t c, int len) { for (int p = 1; p <= 4; ++p) if ((mask >> (p - 1)) & 1) outEmit(p, off, a, b, c, len); };
    auto spp = [&](double at) { const int beats = std::clamp(int(std::floor(at + 1e-9)), 0, 16383); all(0, 0xF2, uint8_t(beats & 127), uint8_t(beats >> 7), 3); };
    if (!playing) { if (was) all(0, 0xFC, 0, 0, 1); return; }
    if (jumped) all(0, 0xFC, 0, 0, 1);
    if (!was || jumped) {
        if (p0 < 1e-9) all(0, 0xFA, 0, 0, 1);
        else { spp(p0); all(0, 0xFB, 0, 0, 1); }
    }
    for (long k = long(std::ceil(p0 * 6 - 1e-9)); double(k) < p1 * 6 - 1e-9; ++k)
        all(std::clamp(int(std::floor((double(k) / 6 - p0) * sps + 1e-9)), 0, n - 1), 0xF8, 0, 0, 1);
}

void Engine::outFinish() {
    for (int i = 1; i < nMout; ++i) { // (in order of frame, the order made kept: the block's events come nearly sorted)
        const MidiOut e = mout[i];
        int j = i;
        while (j > 0 && mout[j - 1].offset > e.offset) { mout[j] = mout[j - 1]; --j; }
        mout[j] = e;
    }
}

} // namespace s88
