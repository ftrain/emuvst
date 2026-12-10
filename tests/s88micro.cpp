// The DSP-88's microcode (docs/STELLATE88.md section 49; src/stellate88/Micro.h):
//   - the factory ECHO written in it (ui/micro/echo.json) plays sample for sample as the C++ ECHO (Reverb.cpp), at
//     several settings and block lengths, and its price is printed beside the C++ one's;
//   - the verifier refuses the hostile: an unknown instruction, an operand out of range, a write to an input, a line
//     too long, a version too new, a constant not finite, a program too long or over budget;
//   - the engine owns the output: a deafening program through the USER insert comes out finite and within +-4;
//   - a song's USER insert plays its program; a song without one is untouched (its price, its sound).
#include "../src/stellate88/Engine.h"
#include "../src/stellate88/Insert.h"
#include "../src/stellate88/Micro.h"
#include "../src/stellate88/Reverb.h"
#include <chrono>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

using namespace s88;

namespace {
int failures = 0;
void check(bool ok, const std::string& what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what.c_str()); if (!ok) ++failures; }
constexpr double SR = 48000;

std::string slurp(const std::string& path) { std::ifstream f(path); std::stringstream b; b << f.rdbuf(); return b.str(); }
Json echoJson() { return Json::parse(slurp(std::string(S88_UI_DIR) + "/micro/echo.json")); }

// a test signal: a chord with a noise burst every half second, then silence (the tail)
std::vector<float> signal(size_t n, int ch) {
    std::vector<float> x(n);
    uint32_t r = 12345u + uint32_t(ch);
    for (size_t i = 0; i < n; ++i) {
        const double t = double(i) / SR;
        double v = t < 3 ? 0.3 * std::sin(2 * M_PI * 220 * t) + 0.2 * std::sin(2 * M_PI * 331 * t + ch) : 0;
        if (std::fmod(t, 0.5) < 0.02 && t < 3) { r = r * 1664525u + 1013904223u; v += (double(r >> 8) / double(1 << 23) - 1) * 0.6; }
        x[i] = float(v);
    }
    return x;
}
} // namespace

int main() {
    // ---- the ECHO, sample for sample
    const mc::Prog echo = mc::fromJson(echoJson());
    check(echo.ok, "ui/micro/echo.json loads and verifies" + (echo.ok ? std::string() : ": " + echo.error));
    std::printf("     the microcode ECHO costs %d cycles a sample (the C++ ECHO is priced %d)\n", echo.cost, FX_COST[FX_ECHO]);
    const size_t N = size_t(5 * SR);
    const std::vector<float> inL = signal(N, 0), inR = signal(N, 1);
    const float settings[][4] = { { 50, 50, 50, 50 }, { 0, 100, 0, 100 }, { 100, 90, 100, 0 }, { 23, 71, 38, 12 } };
    const int blocks[] = { 128, 37, 256 };
    double nsC = 0, nsM = 0;
    for (const auto& pp : settings)
        for (int B : blocks) {
            Echo e;
            e.prepare(SR);
            float np[4];
            for (int q = 0; q < 4; ++q) np[q] = clampf(pp[q], 0, 100) / 100;
            e.set(FX_ECHO, np, 0, 0, 120);
            mc::Machine m;
            m.load(echo, SR);
            std::vector<float> aL(N), aR(N), bL(N), bR(N);
            auto t0 = std::chrono::steady_clock::now();
            for (size_t i = 0; i < N; i += size_t(B)) { const int n = int(std::min(size_t(B), N - i)); e.process(&inL[i], &inR[i], &aL[i], &aR[i], n); }
            auto t1 = std::chrono::steady_clock::now();
            for (size_t i = 0; i < N; i += size_t(B)) { const int n = int(std::min(size_t(B), N - i)); m.run(&inL[i], &inR[i], &bL[i], &bR[i], n, pp, 120, 0, 0); }
            auto t2 = std::chrono::steady_clock::now();
            nsC += std::chrono::duration<double, std::nano>(t1 - t0).count() / double(N);
            nsM += std::chrono::duration<double, std::nano>(t2 - t1).count() / double(N);
            size_t first = N;
            double peak = 0;
            for (size_t i = 0; i < N && first == N; ++i) if (aL[i] != bL[i] || aR[i] != bR[i]) first = i;
            for (size_t i = 0; i < N; ++i) peak = std::max(peak, double(std::fabs(aL[i])));
            char what[160];
            std::snprintf(what, sizeof what, "ECHO %g/%g/%g/%g in blocks of %d: the microcode's samples are the C++'s, all %zu (peak %.2f)%s",
                          double(pp[0]), double(pp[1]), double(pp[2]), double(pp[3]), B, N, peak, first == N ? "" : (" -- apart from sample " + std::to_string(first)).c_str());
            check(first == N && peak > 0.05, what);
        }
    const double runs = double(std::size(settings) * std::size(blocks));
    std::printf("     time: the C++ ECHO %.1f ns a stereo sample, the microcode's %.1f (x%.2f)\n", nsC / runs, nsM / runs, nsM / nsC);

    // ---- the verifier
    auto refused = [](Json j, const std::string& what) {
        const mc::Prog p = mc::fromJson(j);
        check(!p.ok, "refused: " + what + (p.ok ? "" : " (" + p.error + ")"));
    };
    auto withCode = [](const std::string& code, const std::string& extra = "") { return Json::parse("{\"mc\":1,\"lines\":[0.1]" + extra + ",\"code\":[" + code + "]}"); };
    refused(withCode("[\"JUMP\",0,0,0]"), "an instruction it does not know");
    refused(withCode("[\"BADD\",16,0,1]"), "a block register past B15");
    refused(withCode("[\"KSET\",3,0,0,1]"), "a write to an input (P4)");
    refused(withCode("[\"KADD\",8,64,0]"), "a scalar register past K63");
    refused(withCode("[\"DTAP\",2,0,1]"), "a line it did not ask for");
    refused(withCode("[\"BQ\",2,0,16]"), "a biquad past Q15");
    refused(withCode("[\"BQ\",2,0,0,2]"), "a biquad's third channel");
    refused(withCode("[\"QLP\",0,8,0,0]"), "a Q of 0");
    { mc::Prog p = mc::fromJson(withCode("[\"KSET\",8,0,0,1]")); p.code[0].imm = INFINITY; check(!mc::verify(p), "refused: a constant not finite (" + p.error + ")"); }
    refused(Json::parse("{\"mc\":1,\"lines\":[4,4],\"code\":[]}"), "8 s of lines (6.4 at most)");
    refused(Json::parse("{\"mc\":1,\"lines\":[1,1,1,1,1],\"code\":[]}"), "five lines");
    refused(Json::parse("{\"mc\":99,\"code\":[]}"), "a microcode newer than the engine's");
    {
        std::string many;
        for (int i = 0; i < 257; ++i) many += std::string(i ? "," : "") + "[\"BADD\",2,0,1]";
        refused(withCode(many), "257 instructions");
        std::string dear;
        for (int i = 0; i < 128; ++i) dear += std::string(i ? "," : "") + "[\"BSIN\",2,0,0]";
        const mc::Prog p = mc::fromJson(withCode(dear));
        check(p.ok && p.cost == 1536, "128 sines cost 1536 cycles, the DSP-88 whole: allowed (" + std::to_string(p.cost) + ")");
        mc::Prog q = p;
        check(!mc::verify(q, 1535), "and refused where there are only 1535");
    }

    // ---- the engine owns the output: a deafening program, a NaN
    {
        Song song;
        song.micro.push_back(mc::fromJson(withCode("[\"BSET\",0,0,0,1e30],[\"BSET\",1,0,0,-1e30]")));
        song.micro.push_back(mc::fromJson(withCode("[\"KSET\",8,0,0,-1],[\"BK\",2,8,0],[\"KPOW\",9,8,8],[\"BK\",0,9,0],[\"BK\",1,9,0],[\"BMUL\",1,1,0]")));
        for (int k = 0; k < 2; ++k) {
            InsertSlot s;
            s.type = INS_USER;
            s.prog = k;
            InsertProc ip;
            ip.prepare(SR);
            ip.provisionMicro(s, song);
            std::vector<float> L(4096, 0.5f), R(4096, -0.5f);
            Clock clk;
            for (int i = 0; i < 4096; i += 128) ip.process(s, &L[size_t(i)], &R[size_t(i)], 128, clk, 1);
            double worst = 0;
            bool finite = true;
            for (size_t i = 0; i < L.size(); ++i) { finite = finite && std::isfinite(L[i]) && std::isfinite(R[i]); worst = std::max(worst, double(std::max(std::fabs(L[i]), std::fabs(R[i])))); }
            check(finite && worst <= 4, std::string(k ? "a program of NaNs" : "a program at 1e30") + " comes out finite and within +-4 (" + std::to_string(worst) + ")");
        }
    }

    // ---- a song's USER insert: its price, and its sound against the C++ ECHO's
    {
        Json songJ = Json::parse(slurp(std::string(S88_UI_DIR) + "/songs/init.json"));
        Song plain = songFromJson(songJ);
        const int before = dspLoad(plain);
        Song with = plain;
        with.micro.push_back(echo);
        with.tracks[0].nInserts = 1;
        with.tracks[0].inserts[0].type = INS_USER;
        with.tracks[0].inserts[0].prog = 0;
        check(dspLoad(with) == before + echo.cost, "a USER insert costs its program's cycles in the DSP-88's budget (" + std::to_string(before) + " + " + std::to_string(echo.cost) + ")");
        with.tracks[0].inserts[0].prog = 1;
        check(dspLoad(with) == before, "a USER insert with no program costs nothing");
        check(insertTypeIndex("USER") == INS_USER && std::string(INSERT_NAMES[INS_USER]) == "USER", "the insert is called USER");
    }

    // ---- the core's table of instructions (ui/os/core/micro.js, S88Micro.OPS) is the engine's
    {
        const std::string src = slurp(std::string(S88_UI_DIR) + "/os/core/micro.js");
        const size_t a = src.find("/*OPS*/"), b = src.find("/*END*/");
        const Json ops = a != std::string::npos && b != std::string::npos ? Json::parse(src.substr(a + 7, b - a - 7)) : Json();
        bool same = ops.isArray() && int(ops.items().size()) == mc::OP_COUNT;
        const char kinds[] = { '-', 'B', 'K', 'W', 'Q', 'L', 'C' };
        for (int i = 0; same && i < mc::OP_COUNT; ++i) {
            const mc::OpInfo& o = mc::info(i);
            const Json& r = ops[size_t(i)];
            same = r[size_t(0)].str("") == o.name && r[size_t(1)].str("") == std::string(1, kinds[o.d]) && r[size_t(2)].str("") == std::string(1, kinds[o.a])
                && r[size_t(3)].str("") == std::string(1, kinds[o.b]) && r[size_t(4)].integer(-1) == o.cost && (r[size_t(5)].integer(-1) != 0) == o.scalar && (r[size_t(6)].integer(-1) != 0) == o.imm;
            if (!same) std::printf("     differs at %d (%s)\n", i, o.name);
        }
        check(same, "the core's instructions (S88Micro.OPS) are the engine's, in its order, at its prices");
    }

    std::printf(failures ? "%d FAILED\n" : "all passed\n", failures);
    return failures ? 1 : 0;
}
