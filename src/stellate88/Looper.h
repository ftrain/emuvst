// THE LOOPER (docs/STELLATE88.md section 61): four loops on the transport, played live. A loop is recorded from the
// input (the microphone, the plugin's side input, the app's line in), its length a whole number of bars that it sets
// on the bar lines (or, the transport stopped and nothing looped yet, its own length: the tempo follows it), then played
// in sync with the song (its place is the song's place, so a jump or a tempo change keeps it on the bar) and overdubbed
// layer on layer, the layer under it faded by its FADE each pass. UNDO and REDO of the last layer, CLEAR, HALF and
// DOUBLE, REVERSE; a level each, and the track it plays through (its inserts and strip) or straight to the master.
// The buffers are the studio's (made off the audio thread); here nothing allocates. Pure: tests/s88looper.cpp drives
// it with no engine.
#pragma once
#include <cstddef>
#include <cstdint>

namespace s88 {

constexpr int numLoops = 4;
constexpr double loopSecs = 30; // the longest loop, in seconds at the engine's rate (each loop's buffers: Looper::bytes)

enum LoopState { LP_EMPTY, LP_ARMED, LP_REC, LP_PLAY, LP_DUB, LP_STOP };
// what a loop is told. CYCLE is the footswitch: REC, then PLAY, then OVERDUB and PLAY in turn (STOP: PLAY)
enum LoopAct { LA_REC, LA_PLAY, LA_DUB, LA_STOP, LA_CYCLE, LA_UNDO, LA_REDO, LA_CLEAR, LA_HALF, LA_DOUBLE, LA_REVERSE, LA_COUNT };
extern const char* const LOOP_ACT_NAMES[LA_COUNT]; // "REC" .. "REVERSE"
extern const char* const LOOP_STATE_NAMES[6];      // "EMPTY" .. "STOP"
int loopActIndex(const char* name);

// what a loop is, for the screen
struct LoopStatus {
    int state = LP_EMPTY, pend = -1; // pend: the state it goes to at the next bar line (-1 none)
    long frames = 0;                 // its length in frames (recording: so far)
    double steps = 0;                // its length on the song, in sixteenths
    float pos = 0;                   // where it plays, 0..1
    float level = 1, fade = 1, peak = 0;
    int track = -1;                  // the track it plays through (-1: the master)
    bool rev = false, canUndo = false, canRedo = false, ready = false; // ready: its buffers are there
};

class Looper {
public:
    struct Loop {
        int state = LP_EMPTY, pend = -1;
        long len = 0, cap = 0;    // frames now, and room
        double steps = 0;         // its length in sixteenths
        double start16 = 0;       // the song's place its frame 0 plays on
        float level = 1, fade = 1, peak = 0;
        int track = -1;
        bool rev = false, free = false, oneBar = false; // free: recorded with the transport stopped (sets the tempo)
        bool canUndo = false, canRedo = false, baseLayer = false; // baseLayer: the last layer is the first recording
        bool waitStart = false;  // free, done: its place is the transport's when it starts
        long job = -1;           // UNDO or REDO swapping the layer back, from this frame on (a few blocks)
        float pos = 0;
        int16_t* buf = nullptr;  // stereo, interleaved
        int16_t* undo = nullptr; // what each frame the layer touched held before it
        uint64_t* touched = nullptr;
    };
    // the bytes loop k's buffers take for cap frames (one block: the loop, its undo, the touched frames' bits)
    static size_t bytes(long cap) { return size_t(cap) * 8 + (size_t(cap) / 64 + 1) * 8; }
    // its buffers: mem of bytes(cap), 8-byte aligned (the studio's, made before)
    void setBuffers(int k, void* mem, long cap);
    // the engine's clock for this block
    struct Ctx {
        bool playing = false; // the transport
        double p0 = 0;        // its place at the block's first sample (sixteenths)
        double sps = 1;       // samples a sixteenth
        int n = 0;
        double sr = 48000;
        double late16 = 0;    // (section 62) how late the input is against the song, in sixteenths: the output's delay
                              // (PDC), so what is played to what is heard is written where it was heard
    };
    // a loop told what to do (the audio thread, at a block's start). playing: the transport; canFree: it is stopped and
    // the tempo is ours to set (no host clock leads). Returns true when the transport should start (REC while stopped)
    bool act(int k, int a, bool playing, bool canFree, double sr);
    void setLevel(int k, float v) { if (ok(k)) L[k].level = v < 0 ? 0 : v > 2 ? 2 : v; }
    void setFade(int k, float v) { if (ok(k)) L[k].fade = v < 0 ? 0 : v > 1 ? 1 : v; }
    void setTrack(int k, int t) { if (ok(k)) L[k].track = t < -1 ? -1 : t; }
    // a free loop finished: the tempo it asks for (0 none), taken once; the transport starts at `at` (sixteenths)
    double takeTempo() { const double b = tempoReq; tempoReq = 0; return b; }
    void transportStarted(double at);
    void transportStopped(double at, double sps); // a first recording ends on the last bar line it passed; overdubs end
    // the block: each loop's input recorded, its output added into outL[k], outR[k] (a track's span, or the master's)
    void process(const Ctx& c, const float* inL, const float* inR, float* const* outL, float* const* outR);
    bool active() const; // anything to do in a block
    bool hasContent() const;
    void status(LoopStatus* out) const;
    const Loop& loop(int k) const { return L[k]; }
    int track(int k) const { return L[k].track; }
    void reset(); // every loop empty (the buffers kept)
    // a loop's frames as they play now, forwards (REVERSE applied): stereo floats; false when there is nothing to copy
    bool copy(int k, float* out, long maxFrames, long& frames) const;

private:
    Loop L[numLoops];
    double tempoReq = 0, rate = 48000;
    bool ok(int k) const { return k >= 0 && k < numLoops; }
    void startDub(Loop& l);
    void endRec(Loop& l, long frames, double steps, int next);
    void finishFree(Loop& l, double sr);
    void runJob(Loop& l);
};

} // namespace s88
