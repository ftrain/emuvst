// The VSE-88's pixel microcode (docs/STELLATE88.md 43.20): a USER generator, a USER effect and a USER wipe, each a
// short straight-line program run once a pixel. Integer only (32-bit, wrapping), as the rest of the chip, so a frame is
// the same everywhere; ui/os/core/micro-pix.js runs the same programs written out in JavaScript (the preview on DESIGN)
// and compiles them from DESIGN's patches. The instruction table is held to the core's by tests/vse88.cpp.
#pragma once
#include <cstdint>
#include <memory>
#include <vector>

namespace vse88 {

struct Frame;

// What a program is for: GEN draws a channel's frame (an index a pixel, its palette named), FX remaps the frame the
// channel's source drew (READ reads it), WIPE gives each pixel its place in a wipe, 0..255 (drawn once, so it reads the
// pixel and the picture's size alone).
enum class PixKind : uint8_t { GEN, FX, WIPE };
constexpr int PIX_REGS = 16, PIX_MAX = 64;

// The instructions: [op, d, a, b, imm]; R[d] = ... of R[a], R[b] or imm. The result is R0 when the program ends.
enum PixOp : uint8_t {
  PX_CONST, PX_IN, PX_ADD, PX_SUB, PX_MUL, PX_MULS, PX_DIV, PX_MOD, PX_AND, PX_OR, PX_XOR, PX_SHL, PX_SHR, PX_SHRU, PX_MIN, PX_MAX,
  PX_ABS, PX_SIN, PX_DIST, PX_ANGLE, PX_HASH, PX_LT, PX_SEL, PX_READ, PX_WIPE, PIX_OPS
};
// IN's inputs: the pixel, the time in frame periods, the channel's last note (-1 none) and speed (64 1x), the picture's
// size, the channel's seed and its eight settings (0..255)
enum PixIn : uint8_t { I_X, I_Y, I_T, I_NOTE, I_SPEED, I_W, I_H, I_SEED, I_K0, PIX_INS = I_K0 + 8 };

struct PixInstr { uint8_t op = 0, d = 0, a = 0, b = 0; int32_t imm = 0; };
struct PixProg {
  PixKind kind = PixKind::GEN;
  int pal = 0;  // GEN: the palette, 0 the seed's own (as PLASMA's), 1..8 the named (FIRE .. EARTH)
  std::vector<PixInstr> code;
  uint32_t id = 0;  // a hash of the whole: a wipe's ramp is drawn again only when it changes
};
// Checks a program before the chip takes it: its length, registers, inputs, shifts, which instructions its kind may
// use. An empty string if it is good, else why not.
const char *pixVerify(const PixProg &p);
// Cycles a pixel it costs: four instructions a cycle, rounded up (at least one)
int pixCost(const PixProg &p);
// From the screen's integers: [kind, pal, n, then n x (op, d, a, b, imm)]; null if malformed or refused
std::shared_ptr<const PixProg> pixFrom(const int32_t *w, int count);

// What one pixel's run sees
struct PixCtx {
  int t = 0, note = -1, speed = 64;
  uint32_t seed = 1;
  const int *knob = nullptr;    // 8 settings, or none (0 each)
  const Frame *src = nullptr;   // FX: the frame READ reads
};
int32_t pixRun(const PixProg &p, const PixCtx &c, int x, int y);

}  // namespace vse88
