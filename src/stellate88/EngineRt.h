// The engine's per-track runtime, shared by the voice code (Engine.cpp) and the sequencer, the live path and the
// mix (Sequencer.cpp, Live.cpp, Process.cpp). Audio thread only.
#pragma once
#include "Engine.h"
#include "Mangles.h"

namespace s88 {

// pending events (pos16) and live events (samples); EV_STEP carries the lane's destination in the high bits
namespace ev { enum : uint8_t { ON, OFF, STEP, BEAT, MIDI, MUTE }; }
inline int rtmod(long a, int b) { const long r = a % b; return int(r < 0 ? r + b : r); }

struct Engine::TrackRt {
    // the pattern playing
    int cur = 0, songCur = -1, queued = -1;
    double queuedAt = 0, origin = 0;
    long k = 0;
    int pass = 0;
    int laneDst = 0, laneNow = -1, playStep = -1;
    // the voices'
    int word = 0, songWord = -1;
    float bend = 0, modWheel = 0;
    bool sustain = false;
    bool sustained[128] = {};
    float altPan = 1;
    int rr[8][numOps] = {};
    // notes being recorded
    bool recHeld[128] = {};
    double recAt[128] = {};
    int recS[128] = {}, recPat[128] = {}, recN[128] = {};

    // the bar being played, mangled (Sequencer.cpp)
    NoteList bar, carry, carryNext;
    long barK0 = -1;       // the track step the bar starts at (-1: none built)
    bool barDirty = true;  // the song changed: build it again from where we are
    int muteHold = -1;     // a scene's mute waits for the bar: until then, this (-1: the song's)

    // live notes through the mangles (Live.cpp)
    struct Out { int16_t n = 0; uint64_t on = 0; };
    Out outs[128][12];
    uint8_t nouts[128] = {};
    int arpStage = -1;            // the mangle index of the ARP that collects live notes
    int arpN[128][8] = {};        // the notes each key put into the ARP
    uint8_t arpNn[128] = {};
    int held[32] = {}, heldV[32] = {}, nheld = 0;
    bool latched = false;
    int keysDown = 0;
    // MIDI CCs that override the patch (-1: not set)
    float ccGlide = -1;
    int ccGlideOn = -1;
};

} // namespace s88
