// The DSP-88's microcode: its instructions, the verifier and the interpreter (Micro.h; docs/STELLATE88.md section 49).
#include "Micro.h"
#include "FxMath.h"
#include "Json.h"
#include "Maths.h"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace s88::mc {

namespace {
// name, the kinds of d, a, b, cycles a sample, scalar (once a chunk), takes an immediate. The prices: about three times
// the ns a stereo sample each takes interpreted (as FX_COST is three times the C++'s), so the ECHO in microcode costs
// what it takes, about two and a half times the C++ ECHO's 56
const OpInfo OPS[OP_COUNT] = {
    { "NOP", K_NONE, K_NONE, K_NONE, 0, true, false },
    { "KSET", K_KW, K_NONE, K_NONE, 1, true, true },    // d = imm
    { "KMOV", K_KW, K_K, K_NONE, 1, true, false },      // d = a
    { "KADD", K_KW, K_K, K_K, 1, true, false },         // d = a + b
    { "KSUB", K_KW, K_K, K_K, 1, true, false },         // d = a - b
    { "KMUL", K_KW, K_K, K_K, 1, true, false },         // d = a x b
    { "KDIV", K_KW, K_K, K_K, 1, true, false },         // d = a / b (0 when b is 0)
    { "KMIN", K_KW, K_K, K_K, 1, true, false },
    { "KMAX", K_KW, K_K, K_K, 1, true, false },
    { "KADDI", K_KW, K_K, K_NONE, 1, true, true },      // d = a + imm
    { "KMULI", K_KW, K_K, K_NONE, 1, true, true },      // d = a x imm
    { "KPOW", K_KW, K_K, K_K, 1, true, false },         // d = a ^ b (0 for a negative a)
    { "KSIN", K_KW, K_K, K_NONE, 1, true, false },      // d = sin(2 pi a)
    { "KFLOOR", K_KW, K_K, K_NONE, 1, true, false },
    { "KIFNEG", K_KW, K_K, K_NONE, 1, true, false },    // d = a, if d < 0 (a register's first value: -1 in init)
    { "KLEN", K_KW, K_L, K_NONE, 1, true, false },      // d = line a's length in samples
    { "KLAST", K_KW, K_B, K_NONE, 1, true, false },     // d = block a's last sample (a signal read as a control, once a chunk)
    { "QLP", K_Q, K_K, K_NONE, 1, true, true },         // biquad d a low-pass at a Hz, Q imm
    { "QHP", K_Q, K_K, K_NONE, 1, true, true },
    { "QAP", K_Q, K_K, K_NONE, 1, true, true },
    { "BSET", K_B, K_NONE, K_NONE, 2, false, true },    // d = imm
    { "BK", K_B, K_K, K_NONE, 2, false, false },        // d = K a
    { "BMOV", K_B, K_B, K_NONE, 2, false, false },
    { "BADD", K_B, K_B, K_B, 2, false, false },
    { "BSUB", K_B, K_B, K_B, 2, false, false },
    { "BMUL", K_B, K_B, K_B, 2, false, false },
    { "BADDK", K_B, K_B, K_K, 2, false, false },        // d = a + K b
    { "BMULK", K_B, K_B, K_K, 2, false, false },        // d = a x K b
    { "BADDI", K_B, K_B, K_NONE, 2, false, true },
    { "BMULI", K_B, K_B, K_NONE, 2, false, true },
    { "BMIN", K_B, K_B, K_B, 2, false, false },
    { "BMAX", K_B, K_B, K_B, 2, false, false },
    { "BCLIP", K_B, K_B, K_NONE, 2, false, true },      // d = a clamped to +-imm
    { "BABS", K_B, K_B, K_NONE, 2, false, false },
    { "BTANH", K_B, K_B, K_NONE, 8, false, false },     // d = tanh a (a Pade approximant, in floats)
    { "BSAT", K_B, K_B, K_NONE, 6, false, false },      // d = the echo's cubic: a clamped to +-1.5, a - a^3 x 4/27 (floats)
    { "BSIN", K_B, K_B, K_NONE, 12, false, false },      // d = sin(2 pi a) (Bhaskara's, as the echoes' wow)
    { "BPHASE", K_B, K_KW, K_K, 4, false, false },      // d = a phase: K a += K b, wrapped at 1, each sample
    { "BGLIDE", K_B, K_KW, K_K, 4, false, true },       // d = K a glided toward K b, by imm a sample
    { "BNOISE", K_B, K_KW, K_NONE, 4, false, false },   // d = white noise -1..1 from the generator in K a
    { "BLAG", K_B, K_B, K_KW, 4, false, true },         // d = a through a one-pole: K b += (a - K b) x imm (an envelope, a smoothing)
    { "BQ", K_B, K_B, K_Q, 10, false, true },            // d = a through biquad b, its channel imm (0 or 1)
    { "DTAP", K_B, K_B, K_L, 10, false, false },         // d = line b read a samples back (fractional; at least 1)
    { "DWRITE", K_L, K_B, K_NONE, 2, false, false },    // line d takes a
    { "NATIVE", K_B, K_B, K_K, 0, false, true },        // B d, d+1 = B a, a+1 through native block imm, its settings K b.. b+3 (it costs its insert's price)
    // THE RACKS' blocks: the scalar registers each keeps from K b, and what its immediate names (a hex digit a block
    // register). Priced as the rest, against BQ's 10: the ladder is dear (two tanh and eight poles a sample, each waiting
    // on the last)
    { "BVCO", K_B, K_B, K_KW, 20, false, true, 5, 65535 },   // d = an oscillator, a its pitch in octaves; K b.. phase, held sample, last sync, Hz, FM amount; imm: wave (0 saw, 1 pulse, 2 triangle) + 16 FM + 256 sync + 4096 width
    { "BLADDER", K_B, K_B, K_KW, 96, false, true, 6, 255 },  // d = a through the ladder; K b.. four stages, the last output, drive; imm: Hz + 16 resonance
    { "BFOLD", K_B, K_B, K_KW, 12, false, true, 2, 15 },     // d = a x B imm + bias, folded; K b.. the last input, bias
    { "BLPG", K_B, K_B, K_KW, 36, false, true, 7, 47 },      // d = a through the gate; K b.. its level, two stages, rise, fall, Hz open, octaves; imm: control + 16 mode (0 both, 1 level, 2 filter)
    { "BFUNC", K_B, K_B, K_KW, 8, false, true, 6, 2 },       // d = a function fired by a; K b.. value, stage, last trigger, rise and fall a sample, bend; imm: 0 fired, 1 cycles, 2 held
    { "BSH", K_B, K_B, K_KW, 6, false, true, 2, 15 },        // d = a held when B imm rises over a half; K b.. the held, the last trigger
    { "BSLEW", K_B, K_B, K_KW, 6, false, false, 3, 0 },      // d = a, moving no faster than K b+1 up and K b+2 down a sample; K b its value
    { "BQUANT", K_B, K_B, K_NONE, 8, false, true, 0, 49151 }, // d = a (octaves) at the nearest note of a scale: imm a bit a pitch class + 4096 key; no bits: the song's
    { "BAND", K_B, K_B, K_B, 2, false, false },         // d = 1 where a and b are over a half, else 0
    { "BOR", K_B, K_B, K_B, 2, false, false },          // d = 1 where a or b is over a half
    { "BGT", K_B, K_B, K_B, 2, false, false },          // d = 1 where a > b
    { "BDRIFT", K_B, K_NONE, K_KW, 8, false, false, 6, 0 }, // d = a slow random wander -1..1; K b.. generator, countdown (-1 at first), target, value, samples a step, smoothing
    { "KNOTE", K_KW, K_NONE, K_NONE, 1, true, true, 0, 2, 2 }, // (version 2) d = the voice's gate (imm 0) or velocity (imm 1); the track's newest note (imm 2, -1 none)
    // the factory's inserts in microcode (49.3)
    { "BDIV", K_B, K_B, K_B, 4, false, false },               // d = a / b (0 where b is 0)
    { "BFLOOR", K_B, K_B, K_NONE, 2, false, false },          // d = floor a
    { "BROUND", K_B, K_B, K_NONE, 2, false, false },          // d = a to the nearest whole number, halves away from 0
    { "BSEL", K_B, K_B, K_B, 2, false, true, 0, 15 },         // d = a where B imm > 0.5, else b
    { "BFN", K_B, K_B, K_NONE, 12, false, true, 0, 7 },       // d = fn imm of a: log2, 2^a, log10, 10^a, sin 2 pi a, cos 2 pi a, sqrt, tan pi a
    { "KFN", K_KW, K_K, K_NONE, 1, true, true, 0, 7 },        // the same, a scalar
    { "BENV", K_B, K_B, K_KW, 4, false, true, 3, 1 },         // d = an envelope of a; K b.. its value, rise, fall; imm 1 a peak (up at once, down x fall)
    { "BSVF", K_B, K_B, K_KW, 16, false, true, 3, 47 },       // d = a through a state-variable filter; K b.. two integrators, damping; imm: Hz block + 16 mode (low, band, high)
    { "QBP", K_Q, K_K, K_NONE, 1, true, true },               // biquad d a band-pass at a Hz, Q imm
    // the second input, the clock, the band bank (49.4). A vector instruction's price is a lane's (verify counts the lanes)
    { "BSIDE", K_B, K_NONE, K_NONE, 2, false, true, 0, 1 },   // d = the KEY (imm 0) or 1 while there is one (imm 1)
    { "BCLOCK", K_B, K_NONE, K_KW, 4, false, true, 4, 1 },    // d = the phase over K b beats; K b.. beats, cycles, beat, place; imm 1 holds when stopped
    { "VBANK", K_V, K_B, K_K, 10, false, true, 3, 127 },      // V d = B a through imm & 63 band-passes, K b.. low Hz, high Hz, Q; imm + 64 two in cascade (a lane a stage)
    { "VENV", K_V, K_V, K_K, 3, false, false, 2, 0 },         // V d = V a's envelopes; K b rise, K b+1 fall a sample
    { "VMUL", K_V, K_V, K_V, 2, false, false },               // V d = V a x V b
    { "VROT", K_V, K_V, K_K, 1, false, false },               // V d = V a turned by K b lanes
    { "VMIX", K_B, K_V, K_K, 1, false, true, 0, 1 },          // B d = V a summed; imm 1 B d, d+1 panned by K b.. (two a lane)
    { "VLANE", K_B, K_V, K_NONE, 2, false, true, 0, 31 },     // B d = V a's lane imm (once, not a lane)
};

float sat3(float y) {
    const float v = y < -1.5f ? -1.5f : y > 1.5f ? 1.5f : y;
    return v - v * v * v * (4.f / 27);
}
// ---- THE RACKS' maths: doubles, with + - x / and floor alone (IEEE rounds each exactly, so the core's are the same bits)
double tanhD(double x) { // (padeTanh, in doubles)
    if (x > 4.97) return 1;
    if (x < -4.97) return -1;
    const double x2 = x * x;
    return x * (135135 + x2 * (17325 + x2 * (378 + x2))) / (135135 + x2 * (62370 + x2 * (3150 + x2 * 28)));
}
double tanP(double x) { const double x2 = x * x; return x * (15 - x2) / (15 - 6 * x2); } // tan, a Pade approximant (to 1.4)
double pow2(double x) { // 2^x, -24..24: a power of two (exact) times a polynomial over half an octave either side
    if (!(x >= -24)) x = -24;
    if (x > 24) x = 24;
    const double n = std::floor(x), y = (x - n - 0.5) * 0.6931471805599453;
    const double e = 1 + y * (1 + y * (0.5 + y * (1.0 / 6 + y * (1.0 / 24 + y * (1.0 / 120 + y * (1.0 / 720 + y * (1.0 / 5040)))))));
    return e * 1.4142135623730951 * std::ldexp(1.0, int(n));
}
double foldTri(double x) { double t = (x + 1) / 4; t -= std::floor(t); return t < 0.5 ? 4 * t - 1 : 3 - 4 * t; } // (OscLib's fold)
double foldInt(double x) { double t = (x + 1) / 4; t -= std::floor(t); return t < 0.5 ? 4 * (2 * t * t - t) : 4 * (3 * t - 2 * t * t - 1); } // its integral
constexpr double RPI = 3.141592653589793;
// BFN, KFN: the functions (each kept finite where the maths would leave it: a log of 0 or less is the log of 1e-30)
double fn(int k, double x) {
    switch (k) {
    case 0: return s88m::log2(std::max(x, 1e-30));
    case 1: return s88m::exp2(std::clamp(x, -1000.0, 1000.0));
    case 2: return s88m::log10(std::max(x, 1e-30));
    case 3: return s88m::pow(10.0, std::clamp(x, -300.0, 300.0));
    case 4: return s88m::sin(2 * RPI * x);
    case 5: return s88m::cos(2 * RPI * x);
    case 6: return std::sqrt(std::max(x, 0.0));
    case 7: return s88m::tan(RPI * x);
    default: return 0;
    }
}
// QBP: a band-pass, 0 dB at its centre
void bandpass(Biquad& b, double hz, double q, double sr) {
    hz = std::clamp(hz, 10.0, sr * 0.45);
    const double w = 2 * RPI * hz / sr, al = s88m::sin(w) / (2 * q), c = s88m::cos(w), a0 = 1 + al;
    b.b0 = al / a0; b.b1 = 0; b.b2 = -al / a0; b.a1 = -2 * c / a0; b.a2 = (1 - al) / a0;
}
uint64_t fnv(uint64_t h, const void* p, size_t n) {
    const auto* c = static_cast<const unsigned char*>(p);
    for (size_t i = 0; i < n; ++i) { h ^= c[i]; h *= 1099511628211ull; }
    return h;
}
} // namespace

// the vector instructions' lanes, counted as they run: each register's from the instruction that last wrote it (one
// never written is refused). Their price: each lane's, a stage's for a bank; -1 (and p.error) if refused
int vecLanes(const Prog& p, std::vector<uint8_t>& lanes) {
    lanes.assign(p.code.size(), 0);
    int vl[NVEC] = {}, cost = 0;
    const int nk = nkOf(p.version);
    for (size_t i = 0; i < p.code.size(); ++i) {
        const Ins& in = p.code[i];
        if (in.op < VBANK || in.op > VLANE) continue;
        const std::string at = "STEP " + std::to_string(i + 1) + ": ";
        auto bad = [&](const char* e) { const_cast<Prog&>(p).error = at + e; return -1; };
        int n = 0;
        if (in.op == VBANK) {
            n = int(in.imm) & 63;
            if (n < 1 || n > NLANE) return bad("A BANK HAS 1 TO 32 BANDS");
            cost += OPS[VBANK].cost * n * (in.imm >= 64 ? 2 : 1);
            vl[in.d] = n;
        } else {
            n = vl[in.a];
            if (n == 0) return bad("A VECTOR NOT YET WRITTEN");
            if (in.op == VMUL && vl[in.b] != n) return bad("VECTORS OF DIFFERENT LANES");
            if (in.op == VROT && in.d == in.a) return bad("A VECTOR TURNED INTO ITSELF");
            if (in.op == VMIX && in.imm != 0 && (in.d + 1 >= NBUF || in.b + n > nk)) return bad("AN OPERAND OUT OF RANGE");
            if (in.op == VLANE && int(in.imm) >= n) return bad("NO SUCH LANE");
            cost += in.op == VLANE ? 0 : OPS[in.op].cost * n * (in.op == VMIX && in.imm != 0 ? 2 : 1);
            if (OPS[in.op].d == K_V) vl[in.d] = n;
        }
        lanes[i] = uint8_t(n);
    }
    return cost;
}
int vecState(const Ins& in, int n) {
    switch (in.op) {
    case VBANK: return 4 + 3 * n + 2 * n * (in.imm >= 64 ? 2 : 1); // its design's (low, high, Q, rate), each lane's, each stage's memory
    case VENV: return n;
    case VMIX: return in.imm != 0 ? 2 * n : 0; // each lane's last gains
    default: return 0;
    }
}

const OpInfo& info(int op) { return OPS[op >= 0 && op < OP_COUNT ? op : 0]; }
int opIndex(const std::string& name) {
    for (int i = 0; i < OP_COUNT; ++i) if (name == OPS[i].name) return i;
    return -1;
}

bool verify(Prog& p, int capacity) {
    p.ok = false;
    p.cost = 0;
    auto fail = [&](const std::string& e) { p.error = e; return false; };
    if (p.version < 1 || p.version > VERSION) return fail("MICROCODE VERSION " + std::to_string(p.version) + " NOT KNOWN");
    if (p.code.size() > size_t(MAXCODE)) return fail("TOO LONG");
    if (p.lines.size() > size_t(NLINE)) return fail("TOO MANY LINES");
    double secs = 0;
    for (double s : p.lines) {
        if (!std::isfinite(s) || s <= 0) return fail("A LINE'S LENGTH");
        secs += s;
    }
    if (secs > LINE_SECS) return fail("TOO MUCH LINE MEMORY");
    for (double v : p.init) if (!std::isfinite(v)) return fail("AN INITIAL VALUE");
    if (p.natives.size() > size_t(NNAT)) return fail("TOO MANY NATIVE BLOCKS");
    for (const std::string& nm : p.natives) if (nativeCost(nm) < 0) return fail("NO SUCH NATIVE BLOCK: " + nm);
    int block = 0, scalar = 0;
    const int nk = nkOf(p.version); // (version 1: K0..K63)
    for (size_t i = 0; i < p.code.size(); ++i) {
        const Ins& in = p.code[i];
        const std::string at = "STEP " + std::to_string(i + 1) + ": ";
        if (in.op >= OP_COUNT) return fail(at + "NO SUCH INSTRUCTION");
        const OpInfo& o = OPS[in.op];
        const uint8_t v[3] = { in.d, in.a, in.b };
        const Kind k[3] = { o.d, o.a, o.b };
        for (int q = 0; q < 3; ++q) {
            const int x = v[q];
            bool okq = true;
            switch (k[q]) {
            case K_NONE: okq = x == 0; break;
            case K_B: okq = x < NBUF; break;
            case K_K: okq = x < nk; break;
            case K_KW: okq = x >= KIN && x < nk; break;
            case K_Q: okq = x < NBQ; break;
            case K_L: okq = x < int(p.lines.size()); break;
            case K_CH: okq = x < 2; break;
            case K_V: okq = x < NVEC; break;
            }
            if (!okq) return fail(at + "AN OPERAND OUT OF RANGE");
        }
        if (!std::isfinite(in.imm)) return fail(at + "A CONSTANT");
        if ((in.op == QLP || in.op == QHP || in.op == QAP || in.op == QBP) && !(in.imm >= 0.1 && in.imm <= 40)) return fail(at + "A Q OUT OF RANGE");
        if (in.op == BQ && !(in.imm == 0 || in.imm == 1)) return fail(at + "A CHANNEL IS 0 OR 1");
        if (in.f > 1) return fail(at + "A FLAG");
        if (o.since > p.version) return fail(at + "AN INSTRUCTION OF A LATER MICROCODE");
        if (o.span > 0 && in.b + o.span > nk) return fail(at + "AN OPERAND OUT OF RANGE");
        if (o.immMax > 0 && !(in.imm >= 0 && in.imm <= double(o.immMax) && in.imm == std::floor(in.imm))) return fail(at + "A CONSTANT OUT OF RANGE");
        if (in.op == NATIVE) {
            if (in.d + 1 >= NBUF || in.a + 1 >= NBUF || in.b + 3 >= nk) return fail(at + "AN OPERAND OUT OF RANGE");
            if (!(in.imm >= 0 && in.imm < double(p.natives.size()) && in.imm == std::floor(in.imm))) return fail(at + "NO SUCH NATIVE BLOCK");
            if (in.f) return fail(at + "A FLAG");
            block += nativeCost(p.natives[size_t(in.imm)]);
            continue;
        }
        if (o.d == K_V && in.f) return fail(at + "A FLAG");
        if (in.op >= VBANK && in.op <= VLANE && in.op != VLANE) continue; // (priced by its lanes, below)
        (o.scalar ? scalar : block) += o.cost;
    }
    std::vector<uint8_t> lanes;
    const int vc = vecLanes(p, lanes);
    if (vc < 0) return fail(p.error);
    block += vc;
    p.vec = false;
    for (uint8_t n : lanes) p.vec = p.vec || n > 0;
    p.cost = block + (scalar + SCALAR_PER_CYCLE - 1) / SCALAR_PER_CYCLE;
    if (p.cost > capacity) return fail("OVER BUDGET: " + std::to_string(p.cost) + " CYCLES");
    uint64_t h = 1469598103934665603ull;
    h = fnv(h, &p.version, sizeof p.version);
    for (const Ins& in : p.code) { const uint8_t b5[5] = { in.op, in.d, in.a, in.b, in.f }; h = fnv(h, b5, 5); h = fnv(h, &in.imm, sizeof in.imm); }
    for (double s : p.lines) h = fnv(h, &s, sizeof s);
    h = fnv(h, p.init, sizeof p.init);
    for (const std::string& nm : p.natives) { h = fnv(h, nm.data(), nm.size()); h = fnv(h, "", 1); }
    p.hash = h;
    p.error.clear();
    p.ok = true;
    return true;
}

Prog fromJson(const Json& j) {
    Prog p;
    p.version = j["mc"].integer(VERSION);
    p.name = j["name"].str("USER");
    if (p.name.size() > 24) p.name.resize(24);
    const Json& ls = j["lines"];
    if (ls.isArray()) {
        if (ls.items().size() > size_t(NLINE)) { p.error = "TOO MANY LINES"; return p; }
        for (const Json& l : ls.items()) p.lines.push_back(l.num(0));
    }
    const Json& nat = j["natives"];
    if (nat.isArray()) {
        if (nat.items().size() > size_t(NNAT)) { p.error = "TOO MANY NATIVE BLOCKS"; return p; }
        for (const Json& x : nat.items()) p.natives.push_back(x.str(""));
    }
    const Json& init = j["init"];
    if (init.isArray()) for (size_t i = 0; i < std::min(init.items().size(), size_t(NK)); ++i) p.init[i] = init[i].num(0);
    const Json& code = j["code"];
    if (code.isArray()) {
        if (code.items().size() > size_t(MAXCODE)) { p.error = "TOO LONG"; return p; }
        for (const Json& c : code.items()) {
            Ins in;
            const int op = c[size_t(0)].isString() ? opIndex(c[size_t(0)].str()) : c[size_t(0)].integer(-1);
            if (op < 0 || op >= OP_COUNT) { p.error = "NO SUCH INSTRUCTION"; return p; }
            in.op = uint8_t(op);
            auto operand = [&](size_t q) { const double x = c[q].num(0); return uint8_t(x >= 0 && x <= 255 ? int(x) : 255); };
            in.d = operand(1); in.a = operand(2); in.b = operand(3);
            in.imm = c[size_t(4)].num(0);
            in.f = c[size_t(5)].integer(0) ? 1 : 0;
            p.code.push_back(in);
        }
    }
    verify(p);
    return p;
}

bool Machine::load(const Prog& p, double rate) {
    pr = p;
    if (!pr.ok) { pr.code.clear(); pr.lines.clear(); pr.natives.clear(); }
    prepare(rate);
    return pr.ok;
}

void Machine::prepare(double rate) {
    sr = rate;
    // (a line at least a chunk long: a tap reads up to a chunk past where the line was written, and wraps once)
    for (int i = 0; i < NLINE; ++i) L[i].buf.assign(i < int(pr.lines.size()) ? std::max(size_t(pr.lines[size_t(i)] * sr), size_t(CHUNK)) + 4 : 0, 0.f);
    for (int i = 0; i < NNAT; ++i) N[i] = i < int(pr.natives.size()) ? makeNative(pr.natives[size_t(i)], sr) : nullptr;
    vn.clear(); vat.clear(); vst.clear(); V.clear();
    if (pr.ok && pr.vec) {
        vecLanes(pr, vn);
        vat.assign(pr.code.size(), 0);
        size_t w = 0;
        for (size_t i = 0; i < pr.code.size(); ++i) { vat[i] = uint32_t(w); w += size_t(vecState(pr.code[i], vn[i])); }
        vst.assign(w, 0.0);
        V.assign(size_t(NVEC * NLANE * CHUNK), 0.0);
    }
    reset();
}

void Machine::reset() {
    std::memset(B, 0, sizeof B);
    std::memcpy(K, pr.init, sizeof K);
    for (auto& q : Q) { q = Biquad(); }
    for (auto& l : L) { std::fill(l.buf.begin(), l.buf.end(), 0.f); l.w = 0; }
    for (auto& x : N) if (x) x->reset();
    std::fill(vst.begin(), vst.end(), 0.0);
    std::fill(V.begin(), V.end(), 0.0);
}

void Machine::run(const float* inL, const float* inR, float* outL, float* outR, int n, const float p[4], double bpm, double pos16, double inc16) {
    if (!pr.ok) { // (refused: silence, as an insert's wet)
        for (int i = 0; i < n; ++i) outL[i] = outR[i] = 0;
        return;
    }
    for (int i0 = 0; i0 < n; i0 += CHUNK) {
        const int m = std::min(CHUNK, n - i0);
        for (int q = 0; q < 4; ++q) K[q] = double(std::clamp(p[q], 0.f, 100.f) / 100); // (as a send slot's: a float)
        K[4] = sr; K[5] = bpm; K[6] = 1 / sr; K[7] = pos16 + inc16 * i0;
        for (int i = 0; i < m; ++i) { B[0][i] = inL[i0 + i]; B[1][i] = inR[i0 + i]; }
        for (size_t ip = 0; ip < pr.code.size(); ++ip) {
            const Ins& in = pr.code[ip];
            double* d = OPS[in.op].d == K_B && !OPS[in.op].scalar ? B[in.d] : nullptr; // (KNOTE: a scalar after the blocks; V d: a vector)
            const double* a = OPS[in.op].a == K_B ? B[in.a] : nullptr;
            const double* b = OPS[in.op].b == K_B ? B[in.b] : nullptr;
            const double ka = OPS[in.op].a == K_K || OPS[in.op].a == K_KW ? K[in.a] : 0;
            const double kb = OPS[in.op].b == K_K || OPS[in.op].b == K_KW ? K[in.b] : 0;
            const double im = in.imm;
            double& kd = K[in.d < NK ? in.d : 0];
            switch (in.op) {
            case NOP: break;
            case KSET: kd = im; break;
            case KMOV: kd = ka; break;
            case KADD: kd = ka + kb; break;
            case KSUB: kd = ka - kb; break;
            case KMUL: kd = ka * kb; break;
            case KDIV: kd = kb == 0 ? 0 : ka / kb; break;
            case KMIN: kd = std::min(ka, kb); break;
            case KMAX: kd = std::max(ka, kb); break;
            case KADDI: kd = ka + im; break;
            case KMULI: kd = ka * im; break;
            case KPOW: kd = ka < 0 ? 0 : s88m::pow(ka, kb); break;
            case KSIN: kd = sin2pi(ka); break;
            case KFLOOR: kd = std::floor(ka); break;
            case KIFNEG: if (kd < 0) kd = ka; break;
            case KLEN: kd = double(L[in.a].buf.size()); break;
            case KLAST: kd = B[in.a][m - 1]; break;
            case QLP: Q[in.d].lowpass(ka, im, sr); break;
            case QHP: Q[in.d].highpass(ka, im, sr); break;
            case QAP: Q[in.d].allpass(ka, im, sr); break;
            case BSET: for (int i = 0; i < m; ++i) d[i] = im; break;
            case BK: for (int i = 0; i < m; ++i) d[i] = ka; break;
            case BMOV: for (int i = 0; i < m; ++i) d[i] = a[i]; break;
            case BADD: for (int i = 0; i < m; ++i) d[i] = a[i] + b[i]; break;
            case BSUB: for (int i = 0; i < m; ++i) d[i] = a[i] - b[i]; break;
            case BMUL: for (int i = 0; i < m; ++i) d[i] = a[i] * b[i]; break;
            case BADDK: for (int i = 0; i < m; ++i) d[i] = a[i] + kb; break;
            case BMULK: for (int i = 0; i < m; ++i) d[i] = a[i] * kb; break;
            case BADDI: for (int i = 0; i < m; ++i) d[i] = a[i] + im; break;
            case BMULI: for (int i = 0; i < m; ++i) d[i] = a[i] * im; break;
            case BMIN: for (int i = 0; i < m; ++i) d[i] = std::min(a[i], b[i]); break;
            case BMAX: for (int i = 0; i < m; ++i) d[i] = std::max(a[i], b[i]); break;
            case BCLIP: { const double c = std::fabs(im); for (int i = 0; i < m; ++i) d[i] = std::clamp(a[i], -c, c); break; }
            case BABS: for (int i = 0; i < m; ++i) d[i] = std::fabs(a[i]); break;
            case BTANH: for (int i = 0; i < m; ++i) d[i] = padeTanh(float(a[i])); break;
            case BSAT: for (int i = 0; i < m; ++i) d[i] = sat3(float(a[i])); break;
            case BSIN: for (int i = 0; i < m; ++i) d[i] = sin2pi(a[i]); break;
            case BPHASE: {
                double& ph = K[in.a];
                for (int i = 0; i < m; ++i) { ph += kb; if (ph >= 1) ph -= 1; d[i] = ph; }
                if (!(ph >= 0 && ph < 1)) ph = 0; // (a huge or negative step: kept in range)
                break;
            }
            case BGLIDE: {
                double& g = K[in.a];
                for (int i = 0; i < m; ++i) { g += (kb - g) * im; d[i] = g; }
                break;
            }
            case BNOISE: {
                const double v = K[in.a];
                uint32_t s = v >= 0 && v < 4294967296.0 ? uint32_t(v) : 0u;
                for (int i = 0; i < m; ++i) { s = s * 1664525u + 1013904223u; d[i] = double(s >> 8) / double(1 << 23) - 1; }
                K[in.a] = double(s);
                break;
            }
            case BLAG: {
                double& g = K[in.b];
                for (int i = 0; i < m; ++i) { g += (a[i] - g) * im; d[i] = g; }
                break;
            }
            case BQ: { Biquad& q = Q[in.b]; const int c = im != 0 ? 1 : 0; for (int i = 0; i < m; ++i) d[i] = q.run(float(a[i]), c); break; }
            case DTAP: { const Line& l = L[in.b]; for (int i = 0; i < m; ++i) d[i] = l.tap(a[i], size_t(i)); break; }
            case DWRITE: {
                Line& l = L[in.d];
                const size_t N = l.buf.size();
                for (int i = 0; i < m; ++i) {
                    float x = float(a[i]);
                    if (!(std::fabs(x) <= 1e30f)) x = 0; // (a NaN or an infinity never kept: the line would ring with it)
                    l.buf[l.w] = x;
                    if (++l.w == N) l.w = 0;
                }
                break;
            }
            case NATIVE: {
                const double* a1 = B[in.a + 1];
                for (int i = 0; i < m; ++i) { nl[i] = float(a[i]); nr[i] = float(a1[i]); }
                if (Native* x = N[int(im)].get()) {
                    float q[4];
                    for (int c = 0; c < 4; ++c) q[c] = float(K[in.b + c]);
                    x->run(nl, nr, m, q, bpm, pos16 + inc16 * i0, inc16);
                }
                double* d1 = B[in.d + 1];
                for (int i = 0; i < m; ++i) { d[i] = nl[i]; d1[i] = nr[i]; }
                break;
            }
            case BVCO: {
                const int q = int(im), wave = q & 3;
                const double* fm = B[(q >> 4) & 15];
                const double* sy = B[(q >> 8) & 15];
                const double* pw = B[(q >> 12) & 15];
                double* k = &K[in.b];
                double ph = k[0], z = k[1], sp = k[2];
                const double base = k[3] / sr, amt = k[4];
                for (int i = 0; i < m; ++i) {
                    const double pit = a[i], s = sy[i];
                    double inc = (pit == 0 ? base : base * pow2(pit)) * (1 + fm[i] * amt), w = pw[i];
                    if (!(inc <= 0.5)) inc = 0.5;
                    if (inc < -0.5) inc = -0.5;
                    w = !(w >= 0.02) ? 0.02 : w > 0.98 ? 0.98 : w;
                    double cp = 0, cc = 0, p1 = ph + inc; // (what the last sample and this one take for an edge between them)
                    // a step of h, a corner of dl, t of a sample ago
                    auto step = [&](double h, double t) { const double u = 1 - t; cp += h * (t * t * 0.5); cc -= h * (u * u * 0.5); };
                    auto ramp = [&](double dl, double t) { const double u = 1 - t; cp += dl * (t * t * t / 6); cc += dl * (u * u * u / 6); };
                    auto naive = [&](double p) { return wave == 1 ? (p < w ? 1.0 : -1.0) : wave == 2 ? (p < 0.5 ? 4 * p - 1 : 3 - 4 * p) : 2 * p - 1; };
                    if (s > 0 && !(sp > 0)) { // hard sync: the phase starts over where the input crossed zero
                        const double al = s / (s - sp);
                        double px = ph + inc * (1 - al);
                        if (px >= 1) px -= 1;
                        if (px < 0) px += 1;
                        const double v0 = naive(px), v1 = wave == 1 ? (inc >= 0 ? 1.0 : -1.0) : wave == 2 ? -1.0 : (inc >= 0 ? -1.0 : 1.0);
                        step(v1 - v0, al);
                        if (wave == 2) ramp((inc >= 0 ? 4 * inc : -4 * inc) - (px < 0.5 ? 4 * inc : -4 * inc), al);
                        p1 = inc * al;
                        if (p1 < 0) p1 += 1;
                    } else if (inc > 0) {
                        if (wave == 1 && ph < w && p1 >= w) step(-2, (p1 - w) / inc);
                        if (wave == 2 && ph < 0.5 && p1 >= 0.5) ramp(-8 * inc, (p1 - 0.5) / inc);
                        if (p1 >= 1) {
                            p1 -= 1;
                            const double t = p1 / inc;
                            if (wave == 1) { step(2, t); if (p1 >= w) step(-2, (p1 - w) / inc); }
                            else if (wave == 2) ramp(8 * inc, t);
                            else step(-2, t);
                        }
                    } else if (inc < 0) {
                        if (wave == 1 && ph >= w && p1 < w) step(2, (p1 - w) / inc);
                        if (wave == 2 && ph >= 0.5 && p1 < 0.5) ramp(8 * inc, (p1 - 0.5) / inc);
                        if (p1 < 0) {
                            p1 += 1;
                            const double t = (p1 - 1) / inc;
                            if (wave == 1) { step(-2, t); if (p1 < w) step(2, (p1 - w) / inc); }
                            else if (wave == 2) ramp(-8 * inc, t);
                            else step(2, t);
                        }
                    }
                    sp = s; ph = p1;
                    d[i] = z + cp;
                    z = naive(p1) + cc;
                }
                if (!(ph >= 0 && ph <= 1)) ph = 0;
                k[0] = ph; k[1] = z; k[2] = sp;
                break;
            }
            case BLADDER: {
                const int q = int(im);
                const double* hz = B[q & 15];
                const double* rs = B[(q >> 4) & 15];
                double* k = &K[in.b];
                double s1 = k[0], s2 = k[1], s3 = k[2], s4 = k[3], y = k[4];
                const double drive = k[5], w = RPI / (2 * sr), top = 0.45 * sr, low = 0.0001 * sr; // (4.8 Hz at 48 kHz; a voice's rate is a cycle, its Hz a harmonic)
                double lf = 0, lr = 0, G = 0, kf = 0;
                bool have = false;
                for (int i = 0; i < m; ++i) {
                    double f = hz[i], r = rs[i];
                    if (!have || f != lf || r != lr) { // (worked out again only when the cutoff or the resonance moves)
                        lf = f; lr = r; have = true;
                        f = !(f >= low) ? low : f > top ? top : f;
                        r = !(r >= 0) ? 0 : r > 1.2 ? 1.2 : r;
                        // (the feedback is a sample late: the cutoff and the resonance moved to where it then rings in tune)
                        const double x = f * w, t = tanP(x * 0.5), rho = (1 - t) / (1 + t), r2 = 1 + rho * rho;
                        double xc = x / rho;
                        if (xc > 1.2) xc = 1.2;
                        const double g = tanP(xc);
                        G = g / (1 + g); kf = 1.15 * r * r2 * r2;
                    }
                    const double u = a[i] * drive;
                    for (int o = 0; o < 2; ++o) {
                        const double x0 = tanhD(u - kf * y);
                        double v = (x0 - s1) * G;
                        const double y1 = v + s1; s1 = y1 + v;
                        v = (y1 - s2) * G;
                        const double y2 = v + s2; s2 = y2 + v;
                        v = (y2 - s3) * G;
                        const double y3 = v + s3; s3 = y3 + v;
                        v = (y3 - s4) * G;
                        y = v + s4; s4 = y + v;
                    }
                    d[i] = y;
                }
                if (std::fabs(s1) < 1e-30) s1 = 0; // (silence in: its memory to nothing, not down among the denormals)
                if (std::fabs(s2) < 1e-30) s2 = 0;
                if (std::fabs(s3) < 1e-30) s3 = 0;
                if (std::fabs(s4) < 1e-30) s4 = 0;
                if (std::fabs(y) < 1e-30) y = 0;
                k[0] = s1; k[1] = s2; k[2] = s3; k[3] = s4; k[4] = y;
                break;
            }
            case BFOLD: {
                const double* g = B[int(im) & 15];
                double* k = &K[in.b];
                double x0 = k[0];
                const double bias = k[1];
                for (int i = 0; i < m; ++i) {
                    const double x1 = a[i] * g[i] + bias, dx = x1 - x0;
                    d[i] = std::fabs(dx) > 1e-6 ? (foldInt(x1) - foldInt(x0)) / dx : foldTri(0.5 * (x1 + x0));
                    x0 = x1;
                }
                k[0] = x0;
                break;
            }
            case BLPG: {
                const int q = int(im), mode = (q >> 4) & 3;
                const double* c = B[q & 15];
                double* k = &K[in.b];
                double v = k[0], s1 = k[1], s2 = k[2];
                const double up = k[3], dn = k[4], hz = k[5], oct = k[6], w = RPI / sr, top = 0.45 * sr;
                double lv = 0, G = 0;
                bool have = false;
                for (int i = 0; i < m; ++i) {
                    double t = c[i];
                    t = !(t >= 0) ? 0 : t > 1 ? 1 : t;
                    if (t > v) v += (t - v) * up;
                    else v += (t - v) * dn * (0.25 + 1.5 * v); // (the fall quick from the top, slow at the bottom)
                    double y = a[i];
                    if (mode != 1) {
                        if (!have || v != lv) {
                            lv = v; have = true;
                            double f = hz * pow2((v - 1) * oct);
                            if (f > top) f = top;
                            const double g = tanP(f * w);
                            G = g / (1 + g);
                        }
                        double e = (y - s1) * G;
                        const double y1 = e + s1; s1 = y1 + e;
                        e = (y1 - s2) * G;
                        y = e + s2; s2 = y + e;
                    }
                    d[i] = mode == 2 ? y : y * v;
                }
                if (v < 1e-12) v = 0; // (shut: its level and its memory to nothing)
                if (std::fabs(s1) < 1e-30) s1 = 0;
                if (std::fabs(s2) < 1e-30) s2 = 0;
                k[0] = v; k[1] = s1; k[2] = s2;
                break;
            }
            case BFUNC: {
                const int mode = int(im);
                double* k = &K[in.b];
                double y = k[0], st = k[1], tp = k[2];
                const double ri = k[3], fi = k[4], sk = k[5];
                for (int i = 0; i < m; ++i) {
                    const double t = a[i];
                    const bool hi = t > 0.5;
                    if (hi && !(tp > 0.5)) st = 1;
                    else if (mode == 1 && st != 1 && st != 2) st = 1;
                    tp = t;
                    if (st == 1) {
                        if (mode == 2 && !hi) st = 2;
                        else { y += ri; if (!(y < 1)) { y = 1; if (mode != 2) st = 2; } }
                    } else if (st == 2) {
                        y -= fi;
                        if (!(y > 0)) { y = 0; st = mode == 1 ? 1 : 0; }
                    }
                    d[i] = sk == 0 ? y : y * (1 + sk) / (1 + sk * y);
                }
                k[0] = y; k[1] = st; k[2] = tp;
                break;
            }
            case BSH: {
                const double* tr = B[int(im) & 15];
                double* k = &K[in.b];
                double h = k[0], tp = k[1];
                for (int i = 0; i < m; ++i) {
                    const double t = tr[i], x = a[i];
                    if (t > 0.5 && !(tp > 0.5)) h = x;
                    tp = t;
                    d[i] = h;
                }
                k[0] = h; k[1] = tp;
                break;
            }
            case BSLEW: {
                double* k = &K[in.b];
                double y = k[0];
                const double up = k[1], dn = k[2];
                for (int i = 0; i < m; ++i) {
                    double dv = a[i] - y;
                    if (dv > up) dv = up;
                    else if (dv < -dn) dv = -dn;
                    y += dv;
                    d[i] = y;
                }
                k[0] = y;
                break;
            }
            case BQUANT: {
                const int q = int(im), own = q & 0xFFF, mask = own ? own : scaleMask, key = own ? (q >> 12) % 12 : scaleKey;
                double lx = 0, ly = 0;
                bool have = false;
                for (int i = 0; i < m; ++i) {
                    const double x = a[i];
                    if (!have || x != lx) {
                        const double s = x * 12 - key;
                        double c = std::floor(s + 0.5);
                        if (!(c >= -240)) c = -240;
                        if (c > 240) c = 240;
                        const int n = int(c), up = s >= c ? 1 : -1;
                        int pick = n;
                        for (int r = 0; r < 12; ++r) { // the nearest note of the scale, the side the input leans first
                            const int n1 = n + up * r, n2 = n - up * r;
                            if ((mask >> (((n1 % 12) + 12) % 12)) & 1) { pick = n1; break; }
                            if ((mask >> (((n2 % 12) + 12) % 12)) & 1) { pick = n2; break; }
                        }
                        lx = x; ly = double(pick + key) / 12; have = true;
                    }
                    d[i] = ly;
                }
                break;
            }
            case BAND: for (int i = 0; i < m; ++i) d[i] = a[i] > 0.5 && b[i] > 0.5 ? 1 : 0; break;
            case BOR: for (int i = 0; i < m; ++i) d[i] = a[i] > 0.5 || b[i] > 0.5 ? 1 : 0; break;
            case BGT: for (int i = 0; i < m; ++i) d[i] = a[i] > b[i] ? 1 : 0; break;
            case BDRIFT: {
                double* k = &K[in.b];
                const double sd = k[0];
                uint32_t s = sd >= 0 && sd < 4294967296.0 ? uint32_t(sd) : 0u;
                double cnt = k[1], tg = k[2], y = k[3];
                const double per = k[4], co = k[5];
                if (cnt < 0) { s ^= salt * 2654435761u; cnt = 0; } // (its first sample: each voice its own wander)
                for (int i = 0; i < m; ++i) {
                    if (!(cnt > 0)) { s = s * 1664525u + 1013904223u; tg = double(s >> 8) / double(1 << 23) - 1; cnt = per; }
                    cnt -= 1;
                    y += (tg - y) * co;
                    d[i] = y;
                }
                k[0] = double(s); k[1] = cnt; k[2] = tg; k[3] = y;
                break;
            }
            case KNOTE: kd = im == 2 ? double(trackNote) : im != 0 ? vel : gate; break;
            case BDIV: for (int i = 0; i < m; ++i) d[i] = b[i] == 0 ? 0 : a[i] / b[i]; break;
            case BFLOOR: for (int i = 0; i < m; ++i) d[i] = std::floor(a[i]); break;
            case BROUND: for (int i = 0; i < m; ++i) d[i] = std::round(a[i]); break;
            case BSEL: { const double* c = B[int(im) & 15]; for (int i = 0; i < m; ++i) d[i] = c[i] > 0.5 ? a[i] : b[i]; break; }
            case BFN: { const int k = int(im); for (int i = 0; i < m; ++i) d[i] = fn(k, a[i]); break; }
            case KFN: kd = fn(int(im), ka); break;
            case BENV: {
                double* k = &K[in.b];
                double e = k[0];
                const double up = k[1], dn = k[2];
                if (im != 0) for (int i = 0; i < m; ++i) { e = a[i] > e ? a[i] : e * dn; d[i] = e; }
                else for (int i = 0; i < m; ++i) { e += (a[i] - e) * (a[i] > e ? up : dn); d[i] = e; }
                k[0] = std::fabs(e) < 1e-30 ? 0 : e;
                break;
            }
            case BSVF: {
                double* k = &K[in.b];
                const double* hz = B[int(im) & 15];
                const int mode = int(im) >> 4;
                const double kd2 = k[2];
                double s1 = k[0], s2 = k[1], a1 = 0, a2 = 0, a3 = 0;
                for (int i = 0; i < m; ++i) {
                    if ((i & 15) == 0) { // (its coefficients every 16 samples, as the machine's own filters)
                        const double g = s88m::tan(RPI * std::clamp(hz[i], 10.0, sr * 0.45) / sr);
                        a1 = 1 / (1 + g * (g + kd2)); a2 = g * a1; a3 = g * a2;
                    }
                    const double x = a[i], v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
                    s1 = 2 * v1 - s1;
                    s2 = 2 * v2 - s2;
                    d[i] = mode == 1 ? v1 : mode == 2 ? x - kd2 * v1 - v2 : v2;
                }
                k[0] = s1; k[1] = s2;
                break;
            }
            case QBP: bandpass(Q[in.d], ka, im, sr); break;
            case BSIDE: for (int i = 0; i < m; ++i) d[i] = im != 0 ? (side ? 1.0 : 0.0) : side ? double(side[i0 + i]) : 0.0; break;
            case BCLOCK: {
                double* k = &K[in.b];
                const double nb = std::max(k[0], 1.0 / 16), inc = inc16;
                const bool run = running || im == 0;
                const double p0 = running ? pos16 + inc16 * i0 : k[3], st = run ? inc : 0;
                for (int i = 0; i < m; ++i) {
                    const double c = (p0 + st * i) / (4 * nb);
                    d[i] = c - std::floor(c);
                }
                const double pos = p0 + st * (m - 1), c = pos / (4 * nb);
                k[1] = std::floor(c); k[2] = std::floor(pos / 4);
                k[3] = run ? pos + inc : pos;
                break;
            }
            case VBANK: {
                const int n = vn[ip], st = (im >= 64) ? 2 : 1;
                double* s0 = &vst[vat[ip]];
                double* co = s0 + 4;
                double* z = co + 3 * n;
                const double lo = std::clamp(K[in.b], 10.0, sr * 0.45), hi = std::clamp(K[in.b + 1], 10.0, sr * 0.45), q = std::clamp(K[in.b + 2], 0.1, 40.0);
                if (s0[0] != lo || s0[1] != hi || s0[2] != q || s0[3] != sr) { // (designed again only when it moves)
                    s0[0] = lo; s0[1] = hi; s0[2] = q; s0[3] = sr;
                    for (int l = 0; l < n; ++l) {
                        const double hz = n > 1 ? lo * s88m::pow(hi / lo, double(l) / (n - 1)) : lo;
                        const double w = 2 * RPI * hz / sr, al = s88m::sin(w) / (2 * q), a0 = 1 + al;
                        co[3 * l] = al / a0; co[3 * l + 1] = -2 * s88m::cos(w) / a0; co[3 * l + 2] = (1 - al) / a0;
                    }
                }
                for (int l = 0; l < n; ++l) {
                    const double b0 = co[3 * l], a1 = co[3 * l + 1], a2 = co[3 * l + 2];
                    double* y = vreg(in.d, l);
                    const double* x = a;
                    for (int g = 0; g < st; ++g) {
                        double z1 = z[(l * st + g) * 2], z2 = z[(l * st + g) * 2 + 1];
                        for (int i = 0; i < m; ++i) { // (transposed direct form II; b1 0, b2 -b0)
                            const double xi = x[i], yi = b0 * xi + z1;
                            z1 = z2 - a1 * yi;
                            z2 = -b0 * xi - a2 * yi;
                            y[i] = yi;
                        }
                        z[(l * st + g) * 2] = std::isfinite(z1) ? z1 : 0; z[(l * st + g) * 2 + 1] = std::isfinite(z2) ? z2 : 0;
                        x = y;
                    }
                }
                break;
            }
            case VENV: {
                const int n = vn[ip];
                double* e = &vst[vat[ip]];
                const double up = K[in.b], dn = K[in.b + 1];
                for (int l = 0; l < n; ++l) {
                    const double* x = vreg(in.a, l);
                    double* y = vreg(in.d, l);
                    double v = e[l];
                    for (int i = 0; i < m; ++i) { const double ax = std::fabs(x[i]); v += (ax - v) * (ax > v ? up : dn); y[i] = v; }
                    e[l] = std::isfinite(v) && std::fabs(v) > 1e-30 ? v : 0;
                }
                break;
            }
            case VMUL: {
                for (int l = 0; l < vn[ip]; ++l) { const double* x = vreg(in.a, l); const double* w = vreg(in.b, l); double* y = vreg(in.d, l); for (int i = 0; i < m; ++i) y[i] = x[i] * w[i]; }
                break;
            }
            case VROT: {
                const int n = vn[ip];
                const double r = std::round(K[in.b]);
                const int sh = std::isfinite(r) ? int(std::fmod(std::fmod(r, n) + n, n)) : 0;
                for (int l = 0; l < n; ++l) std::memcpy(vreg(in.d, l), vreg(in.a, (l + sh) % n), sizeof(double) * size_t(m));
                break;
            }
            case VMIX: {
                const int n = vn[ip];
                if (im == 0) {
                    for (int i = 0; i < m; ++i) d[i] = 0;
                    for (int l = 0; l < n; ++l) { const double* x = vreg(in.a, l); for (int i = 0; i < m; ++i) d[i] += x[i]; }
                    break;
                }
                double* dr = B[in.d + 1];
                double* g = &vst[vat[ip]];
                double tl[CHUNK], tr[CHUNK];
                for (int i = 0; i < m; ++i) tl[i] = tr[i] = 0;
                for (int l = 0; l < n; ++l) {
                    const double pn = std::clamp(std::isfinite(K[in.b + l]) ? K[in.b + l] : 0.0, -1.0, 1.0), th = (pn + 1) * RPI / 4;
                    const double gl = s88m::cos(th) * 1.4142135623730951, gr = s88m::sin(th) * 1.4142135623730951;
                    const double gl0 = g[2 * l], gr0 = g[2 * l + 1], dl = (gl - gl0) / m, dg = (gr - gr0) / m;
                    const double* x = vreg(in.a, l);
                    for (int i = 0; i < m; ++i) { tl[i] += x[i] * (gl0 + dl * (i + 1)); tr[i] += x[i] * (gr0 + dg * (i + 1)); }
                    g[2 * l] = gl; g[2 * l + 1] = gr;
                }
                for (int i = 0; i < m; ++i) { d[i] = tl[i]; dr[i] = tr[i]; }
                break;
            }
            case VLANE: { const double* x = vreg(in.a, int(im)); for (int i = 0; i < m; ++i) d[i] = x[i]; break; }
            default: break;
            }
            if (in.f) {
                if (OPS[in.op].scalar) { if (OPS[in.op].d == K_KW) kd = double(float(kd)); }
                else if (d) for (int i = 0; i < m; ++i) d[i] = double(float(d[i]));
            }
        }
        for (int i = 0; i < m; ++i) { outL[i0 + i] = float(B[0][i]); outR[i0 + i] = float(B[1][i]); }
    }
    // (what a program keeps, kept finite: a NaN or an infinity in a register or a biquad's memory starts it over at 0)
    for (int i = KIN; i < NK; ++i) if (!std::isfinite(K[i])) K[i] = 0;
    for (auto& q : Q) if (!std::isfinite(q.z1[0] + q.z1[1] + q.z2[0] + q.z2[1])) q.reset();
}

} // namespace s88::mc
