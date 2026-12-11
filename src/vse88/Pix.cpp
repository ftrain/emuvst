// The VSE-88's pixel microcode (Pix.h; docs/STELLATE88.md 43.20). Integer only: 32-bit arithmetic wraps, a division
// by zero gives 0, MOD is floored (its sign the divisor's), so ui/os/core/micro-pix.js gets every pixel the same.
#include "Pix.h"
#include "Vse88.h"

namespace vse88 {

namespace {
// (as Wipes.cpp's)
int isqrtP(int v) {
  int r = 0;
  for (int b = 1 << 28; b; b >>= 2) {
    if (v >= r + b) v -= r + b, r = (r >> 1) + b;
    else r >>= 1;
  }
  return r;
}
int iabsP(int v) { return v < 0 ? -v : v; }
int angleP(int dx, int dy) {  // 0..255 a turn, clockwise from up
  if (dx == 0 && dy == 0) return 0;
  int ax = iabsP(dx), ay = iabsP(dy), oct = ax >= ay ? 32 * ay / ax : 64 - 32 * ax / ay;
  int a = dx >= 0 ? (dy < 0 ? 64 - oct : 64 + oct) : (dy >= 0 ? 192 - oct : 192 + oct);
  return a & 255;
}
uint32_t hashP(uint32_t x, uint32_t y) {
  uint32_t h = x * 0x9E3779B1u ^ (y + 0x7F4A7C15u) * 0x85EBCA77u;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12;
  return h;
}
int clampP(int v, int lo, int hi) { return v < lo ? lo : v > hi ? hi : v; }
}  // namespace

const char *pixVerify(const PixProg &p) {
  if (p.code.empty()) return "no instructions";
  if (p.code.size() > size_t(PIX_MAX)) return "more than 64 instructions";
  if (p.pal < 0 || p.pal > 8) return "no such palette";
  for (const PixInstr &q : p.code) {
    if (q.op >= PIX_OPS) return "no such instruction";
    if (q.d >= PIX_REGS || q.a >= PIX_REGS || q.b >= PIX_REGS) return "no such register";
    if (q.op == PX_IN) {
      if (q.imm < 0 || q.imm >= PIX_INS) return "no such input";
      if (p.kind == PixKind::WIPE && q.imm != I_X && q.imm != I_Y && q.imm != I_W && q.imm != I_H) return "a wipe reads the pixel and the picture's size alone";
    }
    if ((q.op == PX_SHL || q.op == PX_SHR || q.op == PX_SHRU) && (q.imm < 0 || q.imm > 31)) return "a shift of 0 to 31";
    if (q.op == PX_SEL && (q.imm < 0 || q.imm >= PIX_REGS)) return "no such register";
    if (q.op == PX_READ && p.kind != PixKind::FX) return "only an effect reads the frame";
    if (q.op == PX_WIPE && (q.imm < 0 || q.imm >= wipeCount())) return "no such wipe";
  }
  return "";
}

int pixCost(const PixProg &p) { int n = int(p.code.size()); return n < 1 ? 1 : (n + 3) / 4; }

std::shared_ptr<const PixProg> pixFrom(const int32_t *w, int count) {
  if (!w || count < 3) return nullptr;
  int n = w[2];
  if (w[0] < 0 || w[0] > 2 || n < 1 || n > PIX_MAX || count < 3 + n * 5) return nullptr;
  auto p = std::make_shared<PixProg>();
  p->kind = PixKind(w[0]);
  p->pal = w[1];
  uint32_t h = 2166136261u;
  for (int i = 0; i < 3 + n * 5; ++i) h = (h ^ uint32_t(w[i])) * 16777619u;
  p->id = h;
  for (int i = 0; i < n; ++i) {
    const int32_t *q = w + 3 + i * 5;
    if (q[0] < 0 || q[0] > 255 || q[1] < 0 || q[1] > 255 || q[2] < 0 || q[2] > 255 || q[3] < 0 || q[3] > 255) return nullptr;
    PixInstr in;
    in.op = uint8_t(q[0]); in.d = uint8_t(q[1]); in.a = uint8_t(q[2]); in.b = uint8_t(q[3]); in.imm = q[4];
    p->code.push_back(in);
  }
  if (*pixVerify(*p)) return nullptr;
  return p;
}

int32_t pixRun(const PixProg &p, const PixCtx &c, int x, int y) {
  int32_t R[PIX_REGS] = {};
  for (const PixInstr &q : p.code) {
    const int32_t a = R[q.a], b = R[q.b];
    const uint32_t ua = uint32_t(a), ub = uint32_t(b);
    int32_t v = 0;
    switch (q.op) {
      case PX_CONST: v = q.imm; break;
      case PX_IN:
        switch (q.imm) {
          case I_X: v = x; break;
          case I_Y: v = y; break;
          case I_T: v = c.t; break;
          case I_NOTE: v = c.note; break;
          case I_SPEED: v = c.speed; break;
          case I_W: v = W; break;
          case I_H: v = H; break;
          case I_SEED: v = int32_t(c.seed & 0x7FFFFFFF); break;
          default: v = c.knob ? c.knob[q.imm - I_K0] : 0; break;
        }
        break;
      case PX_ADD: v = int32_t(ua + ub); break;
      case PX_SUB: v = int32_t(ua - ub); break;
      case PX_MUL: v = int32_t(ua * ub); break;
      case PX_MULS: v = int32_t((int64_t(a) * int64_t(b)) >> 8); break;
      case PX_DIV: v = b == 0 ? 0 : b == -1 ? int32_t(0u - ua) : a / b; break;
      case PX_MOD: if (b == 0 || b == -1) v = 0; else { v = a % b; if (v != 0 && ((v < 0) != (b < 0))) v += b; } break;
      case PX_AND: v = a & b; break;
      case PX_OR: v = a | b; break;
      case PX_XOR: v = a ^ b; break;
      case PX_SHL: v = int32_t(ua << q.imm); break;
      case PX_SHR: v = a >> q.imm; break;
      case PX_SHRU: v = int32_t(ua >> q.imm); break;
      case PX_MIN: v = a < b ? a : b; break;
      case PX_MAX: v = a > b ? a : b; break;
      case PX_ABS: v = a < 0 ? int32_t(0u - ua) : a; break;
      case PX_SIN: v = sin8(a & 255); break;
      case PX_DIST: { int dx = clampP(a, -23170, 23170), dy = clampP(b, -23170, 23170); v = isqrtP(dx * dx + dy * dy); break; }
      case PX_ANGLE: v = angleP(clampP(a, -65535, 65535), clampP(b, -65535, 65535)); break;
      case PX_HASH: v = int32_t(hashP(ua, ub) >> 24); break;
      case PX_LT: v = a < b ? 1 : 0; break;
      case PX_SEL: v = R[q.imm] ? a : b; break;
      case PX_READ: v = c.src && a >= 0 && a < W && b >= 0 && b < H ? c.src->at(a, b) : 0; break;
      case PX_WIPE: v = wipeRamp(q.imm, x, y); break;
      default: break;
    }
    R[q.d] = v;
  }
  return R[0];
}

}  // namespace vse88
