// The DSP-88's microcode, opened up (docs/STELLATE88.md section 49): a small instruction set of DSP primitives, each
// working on a block at a time, run by an interpreter (no JIT: plugin hosts and iOS forbid it), the same C++ in wasm
// and native. A program is data: it reads its inputs and writes its own few words of memory, and nothing else.
//
// Safe by construction, and checked when it loads (verify):
//  - no jumps: a program is straight-line; the only loops are inside the instructions, each over one chunk of at most
//    CHUNK samples, so a program's time is bounded by its length;
//  - fixed memory: NBUF block registers, NK scalar registers, NBQ biquads, NLINE delay lines of at most LINE_SECS in
//    all, made when it loads (off the audio thread), never while it runs;
//  - every operand in range (a register, a biquad, a line), every constant finite, the inputs read-only;
//  - its cost in DSP-88 cycles a sample counted when it loads (as a voice's slots are) and refused over the DSP-88's
//    capacity; the song's budget (dspLoad) counts it like any insert's;
//  - the engine owns the output (the USER insert, Insert.cpp): a NaN or an infinity silenced, the level clamped.
//
// Locking the microcode is part of a release: VERSION is the instruction set's; a program says which it was written
// for, and one newer than the engine is refused. During development the set may change.
#pragma once
#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace s88 {
class Json;

namespace mc {

constexpr int VERSION = 3;         // 2: KNOTE (THE RACKS: a voice's gate and velocity); 3: the frame instructions (MicroFrame.h)
constexpr int CHUNK = 64;        // the samples an instruction works on at once (a block is cut into chunks)
constexpr int NBUF = 16;         // block registers B0..B15: B0, B1 are the input (left, right) and, at the end, the output
constexpr int NK = 128;          // scalar registers K0..K127 (a version 1 program: K0..K63, NK1); K0..K7 are the inputs, read-only
constexpr int NK1 = 64;          //   (version 2 doubled them: a rack's blocks each keep their memory in a run of them)
constexpr int KIN = 8;           //   K0..K3 P1..P4 (the slot's four knobs, 0..1), K4 SR, K5 BPM, K6 1/SR, K7 POS (sixteenths)
constexpr int NBQ = 16;          // biquads Q0..Q15, two channels each
constexpr int NLINE = 4;         // delay lines L0..L3
constexpr double LINE_SECS = 6.4; // the lines' memory, in all (at the engine's rate)
constexpr int MAXCODE = 256;     // instructions
constexpr int NNAT = 4;          // native blocks N0..N3: the machine's own inserts, called from the microcode (NATIVE)
constexpr int SCALAR_PER_CYCLE = 8; // scalar instructions run once a chunk: eight of them cost a cycle a sample
constexpr int NTAB = 4;          // tables T0..T3 (TREAD), the program's own data
constexpr int TAB_POINTS = 262144; // their points, in all (a second's sample is 48000 of them)
constexpr int NVEC = 4;          // vector registers V0..V3 (49.4): each up to NLANE lanes of a chunk, a bank's bands
constexpr int NLANE = 32;

// an operand's kind
enum Kind : uint8_t { K_NONE, K_B, K_K, K_KW, K_Q, K_L, K_CH, K_V,
                     K_F }; // (49.6) a frame register, a spectrum: F0..F7 (MicroFrame.h)

enum Op : uint8_t {
    NOP,
    // scalars (once a chunk)
    KSET, KMOV, KADD, KSUB, KMUL, KDIV, KMIN, KMAX, KADDI, KMULI, KPOW, KSIN, KFLOOR, KIFNEG, KLEN, KLAST,
    QLP, QHP, QAP, // a biquad designed: low-pass, high-pass, all-pass (Biquad's own), at the frequency in a K, the Q immediate
    // blocks (each over the chunk)
    BSET, BK, BMOV, BADD, BSUB, BMUL, BADDK, BMULK, BADDI, BMULI, BMIN, BMAX, BCLIP, BABS, BTANH, BSAT, BSIN,
    BPHASE, BGLIDE, BNOISE, BLAG, BQ, DTAP, DWRITE,
    // a native block: the pair B a, B a+1 through block imm (one of the machine's own inserts, its four settings K b..
    // K b+3 as its slot keeps them), into B d, B d+1. An effect not yet ported to microcode runs this way, in its C++
    NATIVE,
    // THE RACKS' blocks (roadmap 6): each a loop over the chunk's samples inside one instruction, its memory and its
    // settings a run of scalar registers from K b (OpInfo::span of them), its other inputs block registers named in
    // imm, a hex digit each. All in doubles with + - x / alone, so the core computes them to the bit.
    BVCO,    // a band-limited oscillator (PolyBLEP, PolyBLAMP): hard sync, through-zero FM
    BLADDER, // the ladder filter: four one-poles, tanh in the feedback, run twice a sample
    BFOLD,   // the wavefolder: the FOLD wave's triangle fold, averaged over each sample's travel
    BLPG,    // the low-pass gate: a fast rise and a slow, level-dependent fall on a filter and a VCA together
    BFUNC,   // a function generator: rise and fall, fired, cycling or held
    BSH,     // sample and hold
    BSLEW,   // a slew limiter
    BQUANT,  // a quantiser to a scale (octaves in, octaves out)
    BAND, BOR, BGT, // logic: gates are over a half
    BDRIFT,  // a slow random wander, its own for each voice
    // (version 2) a voice's key, read as a control: imm 0 its gate (1 while held, 0 once let go), 1 its velocity (0..1).
    // imm 2 (49.4): the track's newest note (MIDI, -1 none: an insert's; a voice's machine reads -1).
    // A machine not playing a voice reads 1 and 1 (Machine::setNote)
    KNOTE,
    // the second batch (docs/STELLATE88.md 49.5): a sample at a time inside the instruction, as THE RACKS' blocks
    DLOOP,   // a feedback tap: a line read and written a sample at a time (a flanger's feedback, a comb, a plucked string)
    BCOMB,   // the filter library's combs: + (its pitch the cutoff's), - (an octave down, odd harmonics), FLANGE
    BSVF,    // the state-variable filter, zero-delay, its band state softly clipped (or clean): low, band, high, notch, morph
    BDIODE,  // the diode ladder: four coupled poles solved together, a high-pass in its loop
    BUP,     // 2x oversampling: a block up to twice the rate (a half-band, polyphase); the instructions to BDOWN run on it
    BDOWN,   //   and down again
    TREAD,   // a table read: a wavetable played by its phase and frame, or a sample by its place
    // the factory's inserts in microcode (49.3): what they needed that the set did not have
    BDIV,    // d = a / b (0 where b is 0)
    BFLOOR,  // d = floor a
    BROUND,  // d = a rounded to the nearest whole number (halves away from 0): a quantiser's step
    BSEL,    // d = a where B imm is over a half, else b: a switch
    BFN,     // d = a function of a, imm: 0 log2, 1 2^a, 2 log10, 3 10^a, 4 sin 2 pi a, 5 cos 2 pi a, 6 sqrt, 7 tan pi a
    KFN,     // the same, once a chunk
    BENV,    // an envelope: K b, rising by K b+1 and falling by K b+2 a sample toward a (imm 0); imm 1 a peak: up at once, down x K b+2
    QBP,     // biquad d a band-pass (0 dB at its centre) at a Hz, Q imm
    // the second input, the song's clock, the band bank (49.4)
    BSIDE,   // d = the insert's KEY, mono (imm 0; 0 with none), or imm 1: 1 while it has one, else 0
    BCLOCK,  // d = the phase 0..1 over K b beats, locked to the song; K b+1 the cycles, K b+2 the beats (whole), K b+3 its
             // place (sixteenths). Stopped: imm 0 runs on at the tempo, imm 1 holds
    VBANK,   // V d = B a through imm & 63 band-passes (1..32 lanes) spaced evenly in octaves from K b Hz to K b+1, Q K b+2;
             // imm + 64: each band two band-passes in cascade (steeper)
    VENV,    // V d = each lane of V a's envelope: rising by K b, falling by K b+1 a sample
    VMUL,    // V d = V a x V b, lane by lane
    VROT,    // V d = V a's lanes turned by K b (lane i takes lane i + K b, round): never into itself
    VMIX,    // B d = V a's lanes summed (imm 0); imm 1: B d, d+1 each lane panned by K b+i (-1..1), equal power, 0 dB centred
    VLANE,   // B d = V a's lane imm
    // ---- (version 3, 49.6) the frame instructions: spectra on a hop and convolution (MicroFrame.h). One block, after the vectors: kept together (isFrameOp)
    FFT,     // F d = B a's spectrum, a hop of a quarter frame (Hann)
    IFFT,    // B d = F a put back (Hann, overlap-added): a frame late
    FBAND,   // F d = F a, the bins from K b Hz to K b+1 Hz times K b+2, the rest times K b+3
    FCURVE,  // F d = F a times a curve: B b's chunk spread across the bins (by the fourth root of frequency)
    FFREEZE, // F d = F a, held while K b is over a half: the magnitudes kept, each bin's phase turning on as it was
    FBLUR,   // F d = F a, its magnitudes smoothed over time by K b (0 none .. 0.999)
    FSHIFT,  // F d = F a moved K b bins up (or down), its phases kept in step
    FMORPH,  // F d = F a toward F imm: the magnitudes by K b, the phases by K b+1
    FKEEP,   // F d = F a's K b loudest bins, the rest silent
    FROBOT,  // F d = F a, imm 0 every phase 0 (a robot), 1 every phase at random (a whisper)
    FVOCODE, // F d = F a whitened, then shaped by F imm's envelope (smoothed over K b bins): a spectral vocoder
    CONV,    // B d = B a through impulse imm (the program's irs): 64 points directly, the rest in partitions of 64
    OP_COUNT
};

// span: the scalar registers the instruction keeps from K b (all its own to write); immMax: its immediate a whole number
// 0..immMax (0: any finite number); since: the microcode's version that first has it (a program written for an earlier
// version may not use it: verify refuses it, so a song plays the same forever)
struct OpInfo { const char* name; Kind d, a, b; int cost; bool scalar; bool imm; int span = 0; int immMax = 0; int since = 1; };
const OpInfo& info(int op);
int opIndex(const std::string& name); // -1 if none

// one instruction: an opcode, three operands, the float flag (the result rounded to a float, as float arithmetic
// would give it: exact, since a double holds a float's sum or product before its one rounding), an immediate
struct Ins { uint8_t op = NOP, d = 0, a = 0, b = 0, f = 0; double imm = 0; };

struct Prog {
    int version = VERSION;
    std::string name;
    std::vector<Ins> code;
    std::vector<double> lines; // each line's length in seconds
    double init[NK] = {};       // the scalar registers' starting values (the inputs' are ignored)
    std::vector<std::string> natives; // its native blocks: each an insert's name ("PHASER", "FILTER:2"), at most NNAT
    // its tables (TREAD): each frames x points (a wavetable's frames of a cycle each; a sample is one frame), as floats
    struct Table { int frames = 1; std::shared_ptr<const std::vector<float>> data; };
    std::vector<Table> tables;
    // ---- (version 3, 49.6: MicroFrame.h) its spectra's sizes (F0.., 256 to 2048 points), and its impulses: a sample's
    // name or a factory one's ("@HOLLOW ROOM"), the most of it kept (seconds, at most 0.05); a sample's data found off the
    // audio thread (resolveSamples), with its rate
    std::vector<int> frames;
    struct Impulse { std::string name; double secs = 0.05; std::shared_ptr<const std::vector<float>> data; int rate = 0; };
    std::vector<Impulse> irs;
    int latency = 0;            // verify's: the samples it delays the track (an IFFT's frame); CONV adds none
    // verify's
    bool ok = false;
    int cost = 0;               // DSP-88 cycles a sample
    bool vec = false;           // it uses the vector registers (made when it loads)
    uint64_t hash = 0;
    std::string error;
};

// a native block's price in cycles a sample: the insert's own (INS_COST, Model.cpp), or -1 for a name that is none the
// microcode may call (OFF, USER: a program never calls a program)
int nativeCost(const std::string& name);
// the insert a native block's name is (INS_*), and its mode ("FILTER:2": 2), or -1
int nativeType(const std::string& name, int* mode = nullptr);

// the scalar registers a program of a version may use (64 in version 1, 128 from version 2)
inline int nkOf(int version) { return version >= 2 ? NK : NK1; }

// (52, LIVE) can a voice design's program run per voice: verified, no delay lines, no native blocks, no vectors, no frames
inline bool liveOk(const Prog& p) { return p.ok && p.lines.empty() && p.natives.empty() && !p.vec && p.frames.empty() && p.irs.empty(); }
// a vector instruction's lanes (each instruction's, by verify's count; 0 for the rest), and the words of memory it keeps
int vecLanes(const Prog& p, std::vector<uint8_t>& lanes);
int vecState(const Ins& in, int lanes);

// read a program from its JSON ({ mc, name, lines, init, natives, code: [[op, d, a, b, imm, f], ...] }) and verify it
Prog fromJson(const Json& j);
// check a program and price it: ok, cost, hash and error set; false if refused
bool verify(Prog& p, int capacity = 1536);

} // namespace mc
} // namespace s88
