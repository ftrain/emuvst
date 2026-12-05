// STELLATE 88 song model and constant tables, as in the prototype's engine.js.
// Plain C++17, no JUCE: the same code runs headless, in the plugin and (later) in WebAssembly.
#pragma once
#include "Json.h"
#include <array>
#include <cmath>
#include <cstdint>
#include <string>
#include <vector>

namespace s88 {
constexpr double PI = 3.14159265358979323846;

constexpr int numTracks = 16, numVoices = 8, numOps = 4, opPool = 128; // numTracks: track slots (a song uses 1..16)
constexpr int numFx = 3;

enum OpType { OP_OFF, OP_OSC, OP_SAMPLE, OP_VOICE };
enum Wave { W_SINE, W_TRIANGLE, W_SAW, W_PULSE, W_TRISAW, W_PULSESAW, W_NOISE, W_METAL, W_TABLE_SAW, W_TABLE_SQUARE, W_TABLE_DRAWN };
enum TrackMode { MODE_POLY, MODE_MONO, MODE_LEGATO, MODE_DRUMS };
enum FxType { FX_OFF, FX_HALL, FX_PLATE, FX_ROOM, FX_GATED, FX_ECHO, FX_PINGPONG, FX_ENSEMBLE, FX_FLANGER, FX_PHASER, FX_CRUSHER, FX_DRIVE,
              FX_TAPE, FX_SHIMMER, FX_COUNT };
// the per-track insert (section 3 of docs/STELLATE88.md)
enum InsertType { INS_OFF, INS_GATE, INS_CHOPPER, INS_FILTER, INS_DRIVE, INS_CRUSHER, INS_AUTOPAN, INS_COUNT };
extern const char* const INSERT_NAMES[INS_COUNT];
// synced times: ECHO_SYNC for the delays (beats), RATE_SYNC for modulation, inserts and the stutter (beats)
constexpr int numEchoSync = 9, numRateSync = 8;
extern const double ECHO_SYNC_BEATS[numEchoSync]; // 1/16, 1/8 T, 1/8, 1/8 DOT, 1/4 T, 1/4, 1/4 DOT, 1/2, 1 BAR
extern const double RATE_SYNC_BEATS[numRateSync]; // 4 BARS, 2 BARS, 1 BAR, 1/2, 1/4, 1/8, 1/16, 1/32
// perform smoothing: JUMP, STEP (next 16th), 1/4, 1 BAR, 2 BARS, 4 BARS (in sixteenths; STEP is -1)
constexpr int numSmooth = 6;
extern const char* const SMOOTH_NAMES[numSmooth];
extern const double SMOOTH_STEPS[numSmooth];
// the master stutter's lengths, in sixteenths (the last, SHRINK, starts at 1/4 and halves down to 1/32)
constexpr int numStutterLen = 5;
extern const double STUTTER_STEPS[numStutterLen];

extern const float RATIOS[20];
struct Algo { const char* name; int mods[4][3]; int numMods[4]; bool out[4]; };
extern const Algo ALGOS[8];
extern const double SYNC_BEATS[13];
extern const double DIV_STEPS[5];   // per track division, in sixteenths
extern const double ECHO_BEATS[6]; // v1's echo divisions, for migration
extern const char* const FX_NAMES[FX_COUNT];
extern const char* const OP_TYPE_NAMES[4];

// wavetables: 8 saw, 8 square, 8 drawn; 256 points each
const float* table(int i);
float tableAt(int wave, float pos, int ix);

struct Env { float a = 2, d = 400, s = 80, r = 300; };

struct Op {
    int type = OP_OFF, wave = 0;
    float pos = 0;
    int ratio = 3;
    float fine = 0;
    int fixed = 0;
    float hz = 440, level = 100, fb = 0;
    int unison = 1;
    float detune = 12, pan = 0, pw = 50, bend = 0;
    int sample = 0, rrMode = 1, slice = -1;
    float start = 0;
    int rev = 0, keytrack = 1;
    float vel = 50, vowel = 0, cons = 100, breath = 0;
    Env env;
};

struct Lfo { int shape = 0; float rate = 50; int sync = 0; float delay = 0; int retrig = 1, uni = 0; };
struct Route { int src = 0, dst = 0; float amt = 0; };
struct Speech { float rate = 100, size = 100, vib = 30, glide = 35; };

struct Patch {
    std::string name = "INIT";
    int algo = 7, filter = 1;
    float cut = 110, res = 10, drive = 0;
    int grit = 0;
    float keytrack = 30, fenv = 0;
    Env menv { 5, 300, 0, 300 };
    float glide = 0;
    int glideMode = 0; // 0 ALWAYS, 1 LEGATO, 2 SLIDE
    int panMode = 0;
    float width = 30;
    int bits = 12;
    float crush = 0, age = 0, level = 90;
    int note = 60, choke = 0;
    Speech speech;
    std::array<Op, numOps> ops;
    std::array<Lfo, 2> lfo;
    std::array<Route, 6> mod;
    int cost = 0; // oscillators this patch uses from the chip's pool
};

struct NoteEv { int s = 0, n = 60, l = 1, v = 100, p = 100, c = 0, r = 1; float o = 0; int g = 0, a = 0; };
struct Lane { int dst = 0; std::vector<int> vals; };
struct Pattern { std::string name; int len = 16; std::vector<NoteEv> notes; Lane lane; };

// speech
struct Seg { char k[4] = {}; float f1 = 0, f2 = 0, f3 = 0, av = 0, an = 0, fn = 0, dur = 90; char kind = 'P'; };
std::vector<std::string> wordPhonemes(const std::string& word);
std::vector<Seg> wordSegments(const std::string& word);
std::vector<std::string> lyricWords(const std::string& s);
bool phoneme(const std::string& k, Seg& out);
extern const char* const VOWEL_ARC[5];

struct Word { std::string word; std::vector<Seg> segs; };

// A chord: its root and tones as pitch classes (0..11, C = 0), the bass (the root unless a slash chord).
struct Chord { int root = 0, bass = 0, n = 0; int tones[6] = {}; }; // tones: semitones above the root, tones[0] = 0
// "i VI III VII" (Roman numerals in the key and scale), or "Dm7 Bb C/E F#m7b5" (names). Unknown tokens are skipped.
std::vector<Chord> parseProgression(const std::string& text, int key, const std::string& scale);
bool parseChord(const std::string& token, int key, const std::string& scale, Chord& out);
const std::vector<int>& scaleSteps(const std::string& name); // MAJOR if unknown

struct InsertSlot { int type = INS_OFF; float p[4] = { 50, 50, 50, 50 }; int steps = 0xFFFF; float mix = 100; int mode = 0; };

// A mangle (section 4): its type and parameters by index (see MANGLES in Mangles.h and ui/model.js), and its text.
constexpr int maxMangles = 8, mangleParams = 8;
struct MangleDef {
    int type = 0, on = 1;
    float p[mangleParams] = {};
    std::string text, text2; // the progression, theme or genre; GROOVE's lanes, THEME's lanes
    std::vector<Chord> chords; // a PROGRESSION's own text, parsed
};
struct Scene { int pats[numTracks]; int on[numTracks]; Scene() { for (int t = 0; t < numTracks; ++t) { pats[t] = -1; on[t] = -1; } } }; // -1: unchanged

struct Track {
    std::string name;
    int mode = MODE_POLY;
    Patch patch;
    std::vector<Patch> kit; // 8 pads in DRUMS mode
    std::string lyric;
    std::vector<Word> words;  // the lyric, prepared for the audio thread
    std::vector<Seg> allSegs; // the whole lyric, for SAY
    int word = 0;
    float level = 80, pan = 0;
    float sends[3] = { 0, 0, 0 };
    int mute = 0, solo = 0;
    std::vector<Pattern> patterns;
    int cur = 0, div = 1;
    float groove = 0, human = 0;
    int midiCh = 1;
    InsertSlot insert;
    std::vector<MangleDef> mangles;
    float decay = 50; // the DECAY macro: 50 as written, 0 a quarter as long, 100 four times
    // as parsed, for the macros (DECAY scales the envelopes; DRIVE and ENV on a drum track move every pad)
    struct Base { float d[4] = {}, r[4] = {}, md = 300, mr = 300, drive = 0, fenv = 0; };
    Base base[9]; // the patch, then the 8 pads
    float baseGlide = 0;
};

struct Clip { int t = 0, bar = 0, p = 0, len = 1; };
// sync/div: for the delays, div indexes ECHO_SYNC; for the modulated effects, RATE_SYNC
struct FxSlot { int type = FX_OFF; float p[4] = { 50, 50, 50, 50 }; float ret = 0; int sync = 0, div = 0; };

struct Song {
    std::string name;
    double bpm = 120;
    double swing = 50;
    int swingDiv = 16, key = 0;
    std::string scale = "MAJOR";
    std::array<Track, numTracks> tracks; // slots; the song has nTracks of them
    int nTracks = 8;
    std::vector<Clip> clips;
    int loop[2] = { 0, 16 };
    std::array<FxSlot, numFx> fx;
    float master = 85;
    std::vector<Scene> scenes;
    std::vector<Chord> prog; // the chord track: a chord every progBars bars, looped
    int progBars = 2;
    int smooth = 1; // perform smoothing, SMOOTH_NAMES
    float stutterOn = 0, stutterLen = 2;
    uint32_t seed = 1;
    std::vector<std::pair<int, double>> tempo; // the tempo map: from bar, bpm (SONG mode, when not synced to the host)
    double bpmAt(int bar) const { double b = bpm; for (const auto& t : tempo) { if (t.first <= bar) b = t.second; else break; } return b; }
};

// Reads a song in engine.js's JSON shape, filling in engine.js's defaults.
Song songFromJson(const Json& j);
Patch patchFromJson(const Json& j);
int fxTypeIndex(const std::string& name);
int insertTypeIndex(const std::string& name);
void migrateEcho(int& sync, int& div, float time, double bpm); // a v1 echo's division, or its free time, as a v2 division
bool mangleFromJson(const Json& j, int key, const std::string& scale, MangleDef& out); // Mangles.cpp

// Migrates a song's JSON to version 2 in place (v1: LEGATO tracks, LAYER = algo 7, echo divisions).
void migrateSong(Json& song);

// Host parameters that map into the song: per track (8 x 11), then MASTER, RETURN A-C, STUTTER, STUTTER LEN: 94.
enum TrackParam { TP_LEVEL, TP_PAN, TP_CUTOFF, TP_RES, TP_DRIVE, TP_ENV, TP_DECAY, TP_AGE, TP_SENDA, TP_SENDB, TP_SENDC, TP_COUNT };
constexpr int P_MASTER = numTracks * TP_COUNT, P_RETURN = P_MASTER + 1, P_STUTTER = P_RETURN + numFx, P_STUTTER_LEN = P_STUTTER + 1;
constexpr int numParams = P_STUTTER_LEN + 1;
// Perform-only targets after the host parameters: a track's MUTE (ramp only; not automatable)
constexpr int P_MUTE = numParams, numPerformTargets = numParams + numTracks;
int paramIndex(const std::string& id); // "t1_level" .. "stutterLen", "t3_mute"; -1 if unknown
struct ParamInfo { const char* id; const char* name; float min, max, def; };
ParamInfo paramInfo(int i, char* idBuf, char* nameBuf); // buffers of 32 chars
float paramFromSong(const Song& s, int i);
void paramToSong(Song& s, int i, float v);
void paramToJson(Json& song, int i, float v); // the same, in the song's JSON
float paramFromJson(const Json& song, int i);

// small helpers
void applyDecay(Track& t);                  // the DECAY macro onto the envelopes
void applyDrumMacros(Track& t);            // DRIVE and ENV on a drum track onto its pads
inline float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
inline double noteHz(double n) { return 440.0 * std::pow(2.0, (n - 69) / 12); }

} // namespace s88
