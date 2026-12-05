// The STELLATE 88 sound engine: eight ISD-88 chips (8 voices x 4 operators each), the
// sequencer, the DSP-88 effects, the master, and capture (tape, resample).
//
// Threads: the message thread builds Snapshots (song + sample bank) and hands them over with
// setSnapshot(); the audio thread picks them up at the start of a block and passes the old ones
// back for deletion (collectGarbage()). Commands go the same way through a lock-free FIFO.
// process() never allocates, locks or frees.
#pragma once
#include "Fx.h"
#include "Model.h"
#include "Samples.h"
#include <atomic>
#include <cstdint>
#include <memory>
#include <mutex>
#include <vector>

namespace s88 {

struct Snapshot {
    Song song;
    Bank bank;
};

// Single-producer single-consumer FIFO of trivially copyable items.
template <typename T, size_t N>
class Fifo {
public:
    bool push(const T& v) {
        const size_t w = wr.load(std::memory_order_relaxed), next = (w + 1) % N;
        if (next == rd.load(std::memory_order_acquire)) return false;
        buf[w] = v;
        wr.store(next, std::memory_order_release);
        return true;
    }
    bool pop(T& v) {
        const size_t r = rd.load(std::memory_order_relaxed);
        if (r == wr.load(std::memory_order_acquire)) return false;
        v = buf[r];
        rd.store((r + 1) % N, std::memory_order_release);
        return true;
    }

private:
    T buf[N] {};
    std::atomic<size_t> wr { 0 }, rd { 0 };
};

struct Command {
    enum Type : uint8_t {
        Play, Stop, NoteOn, NoteOff, LiveNoteOn, LiveNoteOff, Queue, Say, AllOff, AllOffSoft,
        SetMode, SetRec, SetMetro, SetQuant, SetFill, SetModWheel, StartResample, FinishResample, SetCur,
    } type = Play;
    int a = 0, b = 0, c = 0;
    float x = 0;
    float* buf = nullptr;
    size_t cap = 0;
};

// Notes recorded on the audio thread, for the message thread to write into the song.
struct RecordEvent { bool on = true; int t = 0, pat = 0, s = 0, n = 0, v = 100, o = 0, l = 1; };

// A MIDI message for the engine, at a sample offset in the block.
struct MidiEvent { int offset = 0; uint8_t status = 0, d1 = 0, d2 = 0; };

struct Status {
    float meters[9] = {};
    float activity[numTracks][numVoices] = {};
    int pool[numTracks] = {};
    bool playing = false, rec = false, fill = false, metro = false;
    int mode = 0; // 0 PATTERN, 1 SONG
    double posSteps = 0, bpm = 120;
    int bar = 0;
    int playStep[numTracks] = {}, cur[numTracks] = {}, queued[numTracks] = {};
    char speechK[4] = {}, speechWord[32] = {};
    float speechF1 = 500, speechF2 = 1500;
    int speechT = -1;
    int resample = 0; // 0 idle, 1 armed (waiting for the bar), 2 recording
    float reduction = 0;
};

class Engine {
public:
    Engine();
    ~Engine();

    // message thread (or before audio starts)
    void prepare(double sampleRate, int maxBlock);
    void setSnapshot(std::unique_ptr<Snapshot> s);
    void collectGarbage();
    bool command(const Command& c) { return commands.push(c); }
    bool popRecord(RecordEvent& e) { return records.pop(e); }
    Status status() const; // a copy of the last block's status (not for the audio thread)
    double sampleRate() const { return sr; }

    // resample handshake: when finished, the message thread takes the buffer
    bool resampleDone(size_t& len, int& track);

    // tape: the last 30 s of the master, mono
    size_t tapeLength() const { return tapeLen.load(std::memory_order_acquire); }
    void readTape(double secsBack, double secsLen, std::vector<float>& out) const;
    void tapeEnvelope(float* out, int cols) const;

    // settings (any thread)
    std::atomic<bool> follow { true }, syncToHost { true };
    std::atomic<int> selected { 0 };

    // audio thread
    void setParam(int i, float v); // host parameter, applied over the song
    void setHostClock(bool playing, double bpm, double pos16); // call before process() each block
    void clearHostClock() { host.valid = false; }
    // outs: main L/R; trackOuts: 16 channels (L/R per track) or nullptr
    void process(float* mainL, float* mainR, float* const* trackOuts, int n, const MidiEvent* midi = nullptr, int numMidi = 0);

    // direct calls for the audio thread or a headless test (not thread safe against process())
    enum NoteFlags { NOTE_SLIDE = 1, NOTE_ACCENT = 2 }; // a pattern note's g and a
    int noteOn(int t, int note, int vel, int flags = 0);
    void noteOff(int t, int note);
    int liveNoteOn(int t, int note, int vel);
    void liveNoteOff(int t, int note);
    void recordOff(int t, int note);
    void play();
    void stop();
    void say(int t);
    void allOff();
    void allOffSoft();
    void queuePattern(int t, int p);
    void setMode(int m) { mode = m; }
    void setRec(bool r) { rec = r; }
    void setFill(bool f) { fill = f; }
    const Snapshot* current() const { return cur; }

    struct Voice;
    struct TrackRt;

private:
    void swapIn();
    void runCommand(const Command& c);
    void handleMidi(const MidiEvent& e);
    // glideFrom: the pitch to glide from (semitones), or < 0 for none
    void start(int t, int vi, int note, int vel, const Patch& P, bool drum, bool sayAll = false, int flags = 0, double glideFrom = -1);
    void retarget(Voice& v, int note, int vel, const Patch& P, int flags, bool glide); // a legato note or a slide on a sounding voice
    void release(Voice& v, bool fast);
    void makeRoom(int t, int need, int keep);
    const Patch& patchOf(const Voice& v) const;
    float renderVoice(Voice& v, int i0, int i1);
    void sequence(double p1);
    void relocate(double pos16);
    double stepPos(int t, long k) const;
    bool patternFor(int t, long k, int& pat, int& local) const;
    void schedule(double pos, uint8_t type, int t, int note, int vel, int flags = 0);
    void renderSpan(int i0, int i1);
    double s16() const { return sr * 60.0 / bpm / 4; }
    uint32_t rnd();
    float frand() { return float(rnd() >> 8) / float(1 << 24); }      // 0..1
    float srand() { return frand() * 2 - 1; }                         // -1..1

    double sr = 48000;
    int maxBlock = 0;
    Snapshot* cur = nullptr;
    std::atomic<Snapshot*> pending { nullptr };
    Fifo<Snapshot*, 64> retired;
    Fifo<Command, 1024> commands;
    Fifo<RecordEvent, 1024> records;

    // runtime
    std::vector<Voice> voices; // numTracks * numVoices
    std::vector<TrackRt> trk;
    uint64_t ageCount = 0;
    uint32_t seed = 0x1234567;
    double bpm = 120;
    bool playing = false, rec = false, fill = false, metro = false;
    int mode = 0;
    int quant = 100;
    double pos16 = 0;      // transport position, in sixteenths (from play, or from the host's song start)
    double barNext = 0;    // next beat boundary to handle (in beats)
    float modWheelUi = 0, glfo = 0, singer = 0;
    double glfoPh = 0;
    bool anySolo = false;
    int click = 0, clickAt = 0, recStartAt = -1;
    struct Host { bool valid = false, playing = false; double bpm = 120, pos16 = 0; } host;
    bool hostWasPlaying = false;
    double expectedPos = -1;
    float params[numParams] = {};
    bool paramSet[numParams] = {};

    struct Pending { double pos; uint8_t type; int8_t t; uint8_t note, vel, flags; };
    static constexpr int maxPending = 4096;
    Pending pend[maxPending];
    int numPending = 0;
    struct Due { int off; uint8_t type; int8_t t; uint8_t note, vel; double pos; uint8_t flags; };
    Due due[maxPending];

    // buffers
    std::vector<float> trackBuf;  // numTracks * 2 * maxBlock
    std::vector<float> sendBuf;   // numFx * 2 * maxBlock
    std::vector<float> fxOut;     // 2 * maxBlock
    std::vector<float> recMono;   // maxBlock
    FxSlotProc fx[numFx];
    Limiter limiter;
    float peaks[numTracks] = {};

    // capture
    std::vector<float> tape;
    size_t tapePos = 0;
    std::atomic<size_t> tapeWrite { 0 }, tapeLen { 0 };
    struct Resample { int state = 0; int track = -1; float* buf = nullptr; size_t cap = 0, len = 0; } rs;
    std::atomic<bool> rsDone { false };
    std::atomic<size_t> rsLen { 0 };
    std::atomic<int> rsTrack { -1 };

    // status: a triple buffer, written by the audio thread, read by the message thread
    Status st;
    mutable Status sbuf[3];
    int sBack = 0;
    mutable int sFront = 1;
    mutable std::atomic<int> sLatest { 2 };
    mutable std::mutex statusMutex; // between readers only; the audio thread never takes it
};

} // namespace s88
