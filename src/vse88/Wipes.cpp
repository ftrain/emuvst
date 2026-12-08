// The VSE-88's wipe pattern generator (docs/STELLATE88.md 43.9): as a 1988 switcher's, patterns made by rule, not
// stored. A wipe is a family and its numbers (a shape and where it grows from, a count, an angle); the generator gives
// each screen pixel a ramp value 0..255, the order the wipe reaches it in. The first 32 are the classic ramps (43.8).
// Integer only, so a wipe is the same everywhere; each is scaled to use the whole 0..255 over the screen.
#include "Vse88.h"

#include <cstdio>
#include <string>
#include <vector>

namespace vse88 {

namespace {
int iabs(int v) { return v < 0 ? -v : v; }
int isqrt(int v) {
  int r = 0;
  for (int b = 1 << 28; b; b >>= 2) {
    if (v >= r + b) v -= r + b, r = (r >> 1) + b;
    else r >>= 1;
  }
  return r;
}
int cos8(int a) { return sin8(a + 64); }
uint32_t hash2(uint32_t x, uint32_t y) {
  uint32_t h = x * 0x9E3779B1u ^ (y + 0x7F4A7C15u) * 0x85EBCA77u;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12;
  return h;
}
int angleOf(int dx, int dy) {  // 0..255 a turn, clockwise from up (as Vse88.cpp's)
  if (dx == 0 && dy == 0) return 0;
  int ax = iabs(dx), ay = iabs(dy), oct = ax >= ay ? 32 * ay / ax : 64 - 32 * ax / ay;
  int a = dx >= 0 ? (dy < 0 ? 64 - oct : 64 + oct) : (dy >= 0 ? 192 - oct : 192 + oct);
  return a & 255;
}

// ---- the families -------------------------------------------------------------------------------------------------
enum Fam : uint8_t { CLASSIC, LINEAR, BAR, SHAPE, CLOCK, BLINDS, CHECKER, DISSOLVE, SPIRAL, WAVE, ZIGZAG, MATRIX, RAYS, RAIN, RINGS, ORGANIC, STAIRS, FAMS };
const char *const FAM_NAME[FAMS] = {"CLASSIC", "LINEAR", "BAR", "SHAPE", "CLOCK", "BLINDS", "CHECKER", "DISSOLVE", "SPIRAL", "WAVE",
                                    "ZIGZAG", "MATRIX", "RAYS", "RAIN", "RINGS", "ORGANIC", "STAIRS"};
enum Shape : uint8_t { CIRCLE, ELLIPSE, SQUARE, RECT, DIAMOND, PLUS, EX, HEART, STAR4, STAR5, STAR6, STAR8, TRIANGLE, PENTAGON, HEXAGON, OCTAGON, CLOVER, CLOUD, SHAPES };
const char *const SHAPE_NAME[SHAPES] = {"CIRCLE", "ELLIPSE", "SQUARE", "RECT", "DIAMOND", "PLUS", "X", "HEART", "STAR 4", "STAR 5",
                                        "STAR 6", "STAR 8", "TRIANGLE", "PENTAGON", "HEXAGON", "OCTAGON", "CLOVER", "CLOUD"};
const char *const ORIGIN_NAME[5] = {"", " TL", " TR", " BL", " BR"};
const int ORIGIN_X[5] = {W / 2, 0, W - 1, 0, W - 1}, ORIGIN_Y[5] = {H / 2, 0, 0, H - 1, H - 1};
const int BLIND_N[8] = {2, 3, 4, 6, 8, 12, 16, 24};
const int CHECK_N[6] = {10, 16, 20, 32, 40, 64};
const int DISS_N[5] = {1, 2, 4, 8, 16};
const int WAVE_F[6] = {1, 2, 3, 4, 6, 8};
const int ZIG_N[4] = {4, 8, 12, 16};
const int MAT_GX[3] = {4, 8, 16}, MAT_GY[3] = {3, 5, 10};
const int RAY_N[6] = {4, 6, 8, 12, 16, 24};
const int RAIN_N[3] = {4, 8, 16};
const int RING_N[5] = {2, 3, 4, 6, 8};
const int STAIR_N[2] = {20, 40};

struct Def {
  Fam fam;
  int a, b, c;  // the family's numbers
};
// Every wipe, in order: a family's wipes together. Built once.
const std::vector<Def> &defs() {
  static std::vector<Def> d;
  if (!d.empty()) return d;
  for (int i = 0; i < 32; ++i) d.push_back({CLASSIC, i, 0, 0});
  for (int k = 0; k < 16; ++k) d.push_back({LINEAR, k, 0, 0});            // 16 angles
  for (int k = 0; k < 8; ++k) d.push_back({BAR, k, 0, 0});                // a bar out from a line, 8 angles
  for (int s = 0; s < SHAPES; ++s)
    for (int o = 0; o < 5; ++o) d.push_back({SHAPE, s, o, 0});            // 18 shapes from the middle or a corner
  for (int n = 1; n <= 8; ++n)
    for (int dir = 0; dir < 2; ++dir) d.push_back({CLOCK, n, dir, 0});    // 1..8 hands, both ways
  for (int n = 0; n < 8; ++n)
    for (int k = 0; k < 8; ++k) d.push_back({BLINDS, n, k, 0});           // 8 counts, 8 angles
  for (int n = 0; n < 6; ++n)
    for (int k = 0; k < 2; ++k) d.push_back({CHECKER, n, k, 0});          // 6 sizes, square or on the slant
  for (int n = 0; n < 5; ++n) d.push_back({DISSOLVE, n, 0, 0});           // pixels to blocks
  for (int k = 0; k < 2; ++k) d.push_back({DISSOLVE, 0, 1 + k, 0});       // lines across, lines down
  for (int n = 1; n <= 6; ++n)
    for (int dir = 0; dir < 2; ++dir) d.push_back({SPIRAL, n, dir, 0});   // 1..6 arms, both ways
  for (int f = 0; f < 6; ++f)
    for (int amp = 0; amp < 2; ++amp)
      for (int k = 0; k < 4; ++k) d.push_back({WAVE, f, amp, k});         // a wavy edge: 6 waves, 2 depths, 4 ways
  for (int n = 0; n < 4; ++n)
    for (int k = 0; k < 4; ++k) d.push_back({ZIGZAG, n, k, 0});           // teeth: 4 counts, 4 ways
  for (int s = 0; s < 4; ++s)
    for (int g = 0; g < 3; ++g) d.push_back({MATRIX, s, g, 0});           // a grid of little irises
  for (int n = 0; n < 6; ++n) d.push_back({RAYS, n, 0, 0});               // a starburst
  for (int n = 0; n < 3; ++n)
    for (int k = 0; k < 4; ++k) d.push_back({RAIN, n, k, 0});             // ragged columns, 4 ways
  for (int n = 0; n < 5; ++n) d.push_back({RINGS, n, 0, 0});              // rings, in and out by turns
  for (int s = 1; s <= 8; ++s) d.push_back({ORGANIC, s, 0, 0});           // a soft blob, 8 seeds
  for (int n = 0; n < 2; ++n)
    for (int o = 1; o < 5; ++o) d.push_back({STAIRS, n, o, 0});           // blocks stepping from a corner
  return d;
}

// The boundary's radius at angle th (0..255 a turn), 256 for a shape's size: a point at distance r and angle th is
// covered when r * 256 / g reaches the wipe's position.
int shapeG(int s, int th) {
  auto star = [&](int n) { int ph = (th * n) & 255; return 110 + 146 * iabs(ph - 128) / 128; };
  auto poly = [&](int n) { int sec = 256 / n, ph = (th % sec) - sec / 2, c = cos8(ph); return c < 1 ? 256 : 256 * cos8(128 / n) / c; };
  static const int HEART_G[17] = {150, 205, 240, 248, 228, 205, 186, 196, 256, 196, 186, 205, 228, 248, 240, 205, 150};
  switch (s) {
    case HEART: { int k = th / 16, f = th % 16; return HEART_G[k] + (HEART_G[k + 1] - HEART_G[k]) * f / 16; }
    case STAR4: return star(4);
    case STAR5: return star(5);
    case STAR6: return star(6);
    case STAR8: return star(8);
    case TRIANGLE: return poly(3);
    case PENTAGON: return poly(5);
    case HEXAGON: return poly(6);
    case OCTAGON: return poly(8);
    case CLOVER: return 150 + 106 * iabs(cos8(th * 2)) / 127;
    case CLOUD: return 210 + 28 * sin8(th * 7) / 127 + 18 * sin8(th * 3 + 40) / 127;
    default: return 256;
  }
}
int shapeDist(int s, int dx, int dy) {
  int adx = iabs(dx), ady = iabs(dy);
  switch (s) {
    case CIRCLE: return isqrt(dx * dx + dy * dy) * 256;
    case ELLIPSE: return isqrt(dx * dx + (dy * 8 / 5) * (dy * 8 / 5)) * 256;
    case SQUARE: return (adx > ady ? adx : ady) * 256;
    case RECT: return (adx > ady * 8 / 5 ? adx : ady * 8 / 5) * 256;
    case DIAMOND: return (adx + ady) * 256;
    case PLUS: { int a = adx > ady * 3 ? adx : ady * 3, b = adx * 3 > ady ? adx * 3 : ady; return (a < b ? a : b) * 256; }
    case EX: { int u = iabs(dx + dy) * 181 / 256, v = iabs(dx - dy) * 181 / 256; int a = u > v * 3 ? u : v * 3, b = u * 3 > v ? u * 3 : v; return (a < b ? a : b) * 256; }
    default: { int g = shapeG(s, angleOf(dx, dy)); return isqrt(dx * dx + dy * dy) * 256 * 256 / (g < 16 ? 16 : g); }
  }
}

// The raw ramp: any scale (made 0..255 over the screen afterwards). `classic` comes from Vse88.cpp's 32.
int raw(const Def &d, int x, int y) {
  int dx = x - W / 2, dy = y - H / 2;
  switch (d.fam) {
    case CLASSIC: return wipeAt(d.a, x, y);
    case LINEAR: { int a = d.a * 16; return dx * sin8(a) + dy * -cos8(a); }  // towards the angle's direction (0: up the screen... from the bottom)
    case BAR: { int a = d.a * 16; return iabs(dx * cos8(a) + dy * sin8(a)); }
    case SHAPE: return shapeDist(d.a, x - ORIGIN_X[d.b], y - ORIGIN_Y[d.b]);
    case CLOCK: { int a = angleOf(dx, dy) * d.a % 256; return d.b ? 255 - a : a; }
    case BLINDS: { int n = BLIND_N[d.a], a = d.b * 16, p = dx * cos8(a) + dy * sin8(a) + 400 * 127, per = 2 * 400 * 127 / n; return (p % per) * 255 / per; }
    case CHECKER: {
      int n = CHECK_N[d.a], u = x, v = y;
      if (d.b) u = (x + y) * 181 / 256 + 400, v = (x - y) * 181 / 256 + 400;
      int cell = ((u / n) + (v / n)) & 1, inner = ((u % n) + (v % n)) * 127 / (2 * n - 2 > 0 ? 2 * n - 2 : 1);
      return cell * 128 + inner;
    }
    case DISSOLVE:
      if (d.b == 1) return int(hash2(7, uint32_t(y)) & 255);
      if (d.b == 2) return int(hash2(uint32_t(x), 9) & 255);
      return int(hash2(uint32_t(x / DISS_N[d.a]), uint32_t(y / DISS_N[d.a])) & 255);
    case SPIRAL: { int a = angleOf(dx, dy), r = isqrt(dx * dx + dy * dy); int v = (a * d.a + r * 3) & 255; v = d.b ? 255 - v : v; return v + r * 2 * 256 / 190; }
    case WAVE: {
      int amp = d.b ? 40 : 14, f = WAVE_F[d.a];
      switch (d.c) {
        case 0: return x * 256 + sin8(y * f * 256 / H) * amp * 256 / 127;
        case 1: return (W - 1 - x) * 256 + sin8(y * f * 256 / H) * amp * 256 / 127;
        case 2: return y * 256 * 8 / 5 + sin8(x * f * 256 / W) * amp * 256 / 127;
        default: return (H - 1 - y) * 256 * 8 / 5 + sin8(x * f * 256 / W) * amp * 256 / 127;
      }
    }
    case ZIGZAG: {
      int n = ZIG_N[d.a], tw = W / n, th = H / n * 8 / 5;
      int tx = iabs((y % (H / n > 0 ? H / n : 1)) - H / n / 2) * 2 * 40 / (H / n > 0 ? H / n : 1);
      int ty = iabs((x % (tw > 0 ? tw : 1)) - tw / 2) * 2 * 40 / (tw > 0 ? tw : 1);
      (void)th;
      switch (d.b) {
        case 0: return (x + tx) * 256;
        case 1: return (W - 1 - x + tx) * 256;
        case 2: return (y * 8 / 5 + ty) * 256;
        default: return ((H - 1 - y) * 8 / 5 + ty) * 256;
      }
    }
    case MATRIX: {
      int gx = MAT_GX[d.b], gy = MAT_GY[d.b], cw = W / gx, ch = H / gy;
      int cx = x % cw - cw / 2, cy = y % ch - ch / 2;
      static const int S[4] = {CIRCLE, SQUARE, DIAMOND, STAR5};
      return shapeDist(S[d.a], cx * 64 / cw, cy * 64 / cw);
    }
    case RAYS: { int n = RAY_N[d.a], ph = (angleOf(dx, dy) * n) & 255; return iabs(ph - 128) * 256 + isqrt(dx * dx + dy * dy) * 8; }
    case RAIN: {
      int n = RAIN_N[d.a], off = int(hash2(uint32_t(((d.b < 2) ? y : x) / n), 3) % 90);
      switch (d.b) {
        case 0: return (x + off) * 256;
        case 1: return (W - 1 - x + off) * 256;
        case 2: return (y * 8 / 5 + off) * 256;
        default: return ((H - 1 - y) * 8 / 5 + off) * 256;
      }
    }
    case RINGS: {
      int n = RING_N[d.a], r = isqrt(dx * dx + dy * dy), band = r * n / 190, in = (r * n % 190) * 255 / 190;
      return band * 256 + ((band & 1) ? 255 - in : in);
    }
    case ORGANIC: {
      int s = d.a * 37;
      return isqrt(dx * dx + dy * dy) * 256 + (sin8(x * 3 + s) + sin8(y * 4 + s * 3) + sin8((x + y) * 2 + s * 7) + sin8(x * 5 - y * 3 + s * 11)) * 80;
    }
    case STAIRS: {
      int n = STAIR_N[d.a], bx = x / n, by = y / n, mx = (W - 1) / n, my = (H - 1) / n;
      int ix = (d.b == 2 || d.b == 4) ? mx - bx : bx, iy = (d.b >= 3) ? my - by : by;
      return (ix + iy) * 256 + int(hash2(uint32_t(bx), uint32_t(by)) & 63);
    }
    default: return 0;
  }
}

struct Range { int lo, hi; };
const Range &rangeOf(int id) {
  static std::vector<Range> r;
  if (r.empty()) r.assign(defs().size(), Range{1, 0});
  Range &g = r[size_t(id)];
  if (g.lo > g.hi) {
    int lo = 0x7FFFFFFF, hi = -0x7FFFFFFF;
    const Def &d = defs()[size_t(id)];
    for (int y = 0; y < H; ++y)
      for (int x = 0; x < W; ++x) {
        int v = raw(d, x, y);
        lo = v < lo ? v : lo, hi = v > hi ? v : hi;
      }
    g = {lo, hi > lo ? hi : lo + 1};
  }
  return g;
}
}  // namespace

int wipeCount() { return int(defs().size()); }
int wipeFamilies() { return FAMS; }
int wipeFamily(int id) { return id >= 0 && id < wipeCount() ? int(defs()[size_t(id)].fam) : -1; }
const char *wipeFamilyName(int f) { return f >= 0 && f < FAMS ? FAM_NAME[f] : ""; }

std::string wipeName(int id) {
  if (id < 0 || id >= wipeCount()) return "";
  static const char *const CLASSIC_NAME[32] = {"LEFT", "RIGHT", "DOWN", "UP", "DIAG L", "DIAG R", "BOX OUT", "BOX IN", "IRIS OUT", "IRIS IN", "DIAMOND OUT", "CLOCK",
    "ANTICLOCK", "BLINDS", "BLINDS V", "CHECKER", "DOORS OUT", "DOORS IN", "SPLIT OUT", "SPLIT IN", "DISSOLVE", "BLOCKS", "SLANT", "CROSS", "WAVE", "SPIRAL",
    "STAR", "PINWHEEL", "TEETH", "RAIN", "BANDS", "BRICKS"};
  static const char *const WAY[4] = {"L", "R", "D", "U"};
  const Def &d = defs()[size_t(id)];
  char b[40];
  switch (d.fam) {
    case CLASSIC: return CLASSIC_NAME[d.a];
    case LINEAR: std::snprintf(b, sizeof b, "LINEAR %d", d.a * 45 / 2); break;  // degrees, to the half
    case BAR: std::snprintf(b, sizeof b, "BAR %d", d.a * 45 / 2); break;
    case SHAPE: std::snprintf(b, sizeof b, "%s%s", SHAPE_NAME[d.a], ORIGIN_NAME[d.b]); break;
    case CLOCK: std::snprintf(b, sizeof b, "CLOCK %d%s", d.a, d.b ? " ACW" : ""); break;
    case BLINDS: std::snprintf(b, sizeof b, "BLINDS %d/%d", BLIND_N[d.a], d.b * 45 / 2); break;
    case CHECKER: std::snprintf(b, sizeof b, "CHECK %d%s", CHECK_N[d.a], d.b ? " SLANT" : ""); break;
    case DISSOLVE: std::snprintf(b, sizeof b, d.b == 1 ? "LINES ACROSS" : d.b == 2 ? "LINES DOWN" : "DISSOLVE %d", DISS_N[d.a]); break;
    case SPIRAL: std::snprintf(b, sizeof b, "SPIRAL %d%s", d.a, d.b ? " ACW" : ""); break;
    case WAVE: std::snprintf(b, sizeof b, "WAVE %d%s %s", WAVE_F[d.a], d.b ? "+" : "", WAY[d.c]); break;
    case ZIGZAG: std::snprintf(b, sizeof b, "ZIGZAG %d %s", ZIG_N[d.a], WAY[d.b]); break;
    case MATRIX: { static const char *const S[4] = {"DOTS", "SQUARES", "DIAMONDS", "STARS"}; std::snprintf(b, sizeof b, "%s %dX%d", S[d.a], MAT_GX[d.b], MAT_GY[d.b]); break; }
    case RAYS: std::snprintf(b, sizeof b, "RAYS %d", RAY_N[d.a]); break;
    case RAIN: std::snprintf(b, sizeof b, "RAIN %d %s", RAIN_N[d.a], WAY[d.b]); break;
    case RINGS: std::snprintf(b, sizeof b, "RINGS %d", RING_N[d.a]); break;
    case ORGANIC: std::snprintf(b, sizeof b, "BLOB %d", d.a); break;
    case STAIRS: std::snprintf(b, sizeof b, "STAIRS %d%s", STAIR_N[d.a], ORIGIN_NAME[d.b]); break;
    default: return "";
  }
  return b;
}

int wipeRamp(int id, int x, int y) {
  if (id < 0 || id >= wipeCount()) return 0;
  if (id < WIPES) return wipeAt(id, x, y);  // (the classic 32: 0..255 already, as 43.8 made them)
  const Range &g = rangeOf(id);
  return int((int64_t(raw(defs()[size_t(id)], x, y)) - g.lo) * 255 / (g.hi - g.lo));
}

}  // namespace vse88
