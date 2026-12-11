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
};

float sat3(float y) {
    const float v = y < -1.5f ? -1.5f : y > 1.5f ? 1.5f : y;
    return v - v * v * v * (4.f / 27);
}
uint64_t fnv(uint64_t h, const void* p, size_t n) {
    const auto* c = static_cast<const unsigned char*>(p);
    for (size_t i = 0; i < n; ++i) { h ^= c[i]; h *= 1099511628211ull; }
    return h;
}
} // namespace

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
            case K_K: okq = x < NK; break;
            case K_KW: okq = x >= KIN && x < NK; break;
            case K_Q: okq = x < NBQ; break;
            case K_L: okq = x < int(p.lines.size()); break;
            case K_CH: okq = x < 2; break;
            }
            if (!okq) return fail(at + "AN OPERAND OUT OF RANGE");
        }
        if (!std::isfinite(in.imm)) return fail(at + "A CONSTANT");
        if ((in.op == QLP || in.op == QHP || in.op == QAP) && !(in.imm >= 0.1 && in.imm <= 40)) return fail(at + "A Q OUT OF RANGE");
        if (in.op == BQ && !(in.imm == 0 || in.imm == 1)) return fail(at + "A CHANNEL IS 0 OR 1");
        if (in.f > 1) return fail(at + "A FLAG");
        if (in.op == NATIVE) {
            if (in.d + 1 >= NBUF || in.a + 1 >= NBUF || in.b + 3 >= NK) return fail(at + "AN OPERAND OUT OF RANGE");
            if (!(in.imm >= 0 && in.imm < double(p.natives.size()) && in.imm == std::floor(in.imm))) return fail(at + "NO SUCH NATIVE BLOCK");
            if (in.f) return fail(at + "A FLAG");
            block += nativeCost(p.natives[size_t(in.imm)]);
            continue;
        }
        (o.scalar ? scalar : block) += o.cost;
    }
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
    reset();
}

void Machine::reset() {
    std::memset(B, 0, sizeof B);
    std::memcpy(K, pr.init, sizeof K);
    for (auto& q : Q) { q = Biquad(); }
    for (auto& l : L) { std::fill(l.buf.begin(), l.buf.end(), 0.f); l.w = 0; }
    for (auto& x : N) if (x) x->reset();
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
        for (const Ins& in : pr.code) {
            double* d = in.op >= BSET && in.op != DWRITE ? B[in.d] : nullptr;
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
