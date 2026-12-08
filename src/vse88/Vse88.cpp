// The VSE-88's core: blends, generators, the envelope, the budget and the mixer (docs/STELLATE88.md section 43).
#include "Vse88.h"

namespace vse88 {

// ---- colour and blends --------------------------------------------------------------------------------------------
uint32_t Picture::checksum() const {
  uint32_t h = 2166136261u;
  for (Rgb15 c : px) {
    h = (h ^ (c & 0xFF)) * 16777619u;
    h = (h ^ (c >> 8)) * 16777619u;
  }
  return h;
}

int blendGun(Blend b, int d, int s) {
  switch (b) {
    case Blend::ADD: return d + s > 31 ? 31 : d + s;
    case Blend::MULTIPLY: return d * s / 31;
    case Blend::SCREEN: return 31 - (31 - d) * (31 - s) / 31;
    case Blend::DIFFERENCE: return d > s ? d - s : s - d;
    case Blend::KEY: return s;  // colour 0's transparency is the mixer's (it never reaches here)
  }
  return d;
}

Rgb15 blendPixel(Blend b, Rgb15 dst, Rgb15 src, int op) {
  auto gun = [&](int d, int s) {
    int v = blendGun(b, d, s);
    return d + (v - d) * op / 255;
  };
  return rgb15(gun(r15(dst), r15(src)), gun(g15(dst), g15(src)), gun(b15(dst), b15(src)));
}

// ---- generators ---------------------------------------------------------------------------------------------------
int sin8(int phase) {
  int p = phase & 255, h = p & 127;
  int v = (h * (128 - h)) >> 5;  // a parabola for each half: 0 at the ends, 128 in the middle
  if (v > 127) v = 127;
  return p < 128 ? v : -v;
}

namespace {
uint32_t xorshift(uint32_t &s) {
  s ^= s << 13; s ^= s >> 17; s ^= s << 5;
  return s;
}
Rgb12 rgb12(int r, int g, int b) { return Rgb12((r << 8) | (g << 4) | b); }
int isqrt(int v) {  // floor(sqrt(v)), bit by bit
  int r = 0;
  for (int b = 1 << 14; b; b >>= 2) {
    if (v >= r + b) v -= r + b, r = (r >> 1) + b;
    else r >>= 1;
  }
  return r;
}
int clamp15(int v) { return v < 0 ? 0 : v > 15 ? 15 : v; }
int iabs(int v) { return v < 0 ? -v : v; }
// An angle, 0..255 a turn, clockwise from straight up: by octants, a straight line within each (close enough to look at).
int angle256(int dx, int dy) {
  if (dx == 0 && dy == 0) return 0;
  int ax = iabs(dx), ay = iabs(dy);
  int oct = ax >= ay ? 32 * ay / ax : 64 - 32 * ax / ay;  // 0 along the x axis, 64 along the y axis
  int a;
  if (dx >= 0 && dy < 0) a = 64 - oct;
  else if (dx >= 0) a = 64 + oct;
  else if (dy >= 0) a = 192 - oct;
  else a = 192 + oct;
  return a & 255;
}
uint32_t hash2(uint32_t x, uint32_t y) {
  uint32_t h = x * 0x9E3779B1u ^ (y + 0x7F4A7C15u) * 0x85EBCA77u;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12;
  return h;
}
// A colour on the wheel of twelve (as the pitch turns it): 0..15 a gun.
void wheel(int hue, int &r, int &g, int &b) {
  r = clamp15(8 + sin8(hue + 64) / 16), g = clamp15(8 + sin8(hue + 149) / 16), b = clamp15(8 + sin8(hue + 234) / 16);
}

// A smooth 256-colour cycle through three seeded sine phases. (A palette, never a whole Frame, on the stack: the
// wasm module's stack is small, and a frame is 64 KB.)
using Pal = std::array<Rgb12, 256>;
void smoothPalette(uint32_t seed, Pal &pal) {
  uint32_t s = seed ? seed : 1;
  int pr = int(xorshift(s) & 255), pg = int(xorshift(s) & 255), pb = int(xorshift(s) & 255);
  for (int i = 0; i < 256; ++i)
    pal[size_t(i)] = rgb12(clamp15(8 + sin8(i + pr) / 16), clamp15(8 + sin8(i + pg) / 16), clamp15(8 + sin8(i + pb) / 16));
}
}  // namespace

void generate(Gen g, uint32_t seed, int speed, int t, Frame &f, int note) {
  uint32_t s = seed ? seed : 1;
  int tt = t * speed / 16;  // phase units: 64 is 4 a frame
  // Pitch (43.4): the pitch class turns the colours round a wheel of twelve, the octave sets the scale (higher is
  // finer, as a higher note is a shorter wave). No note yet (-1): the generator's own colours and scale.
  bool pitched = note >= 0;
  int hue = pitched ? (note % 12) * 256 / 12 : 0;
  int oct = pitched ? note / 12 - 5 : 0;  // 0 at middle C's octave
  switch (g) {
    case Gen::BARS: {
      // Copper bars: five bands swung up and down by sines, each a ramp of its own 16 colours (0 is black: keyable).
      f.pal[0] = 0;
      int phase[5], rate[5];
      int half = pitched ? (12 - oct * 3 < 3 ? 3 : 12 - oct * 3 > 30 ? 30 : 12 - oct * 3) : 12;
      for (int b = 0; b < 5; ++b) {
        int own = int(xorshift(s) % 6);
        static const int hues[6][3] = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}, {1, 1, 0}, {0, 1, 1}, {1, 0, 1}};
        int ph = hue + b * 51;  // pitched: the five bars a fifth of the wheel apart, from the note's colour
        int wr = clamp15(8 + sin8(ph + 64) / 16), wg = clamp15(8 + sin8(ph + 149) / 16), wb = clamp15(8 + sin8(ph + 234) / 16);
        for (int k = 0; k < 16; ++k)
          f.pal[size_t(1 + b * 16 + k)] = pitched ? rgb12(wr * k / 15, wg * k / 15, wb * k / 15)
                                                  : rgb12(hues[own][0] * k, hues[own][1] * k, hues[own][2] * k);
        phase[b] = int(xorshift(s) & 255);
        rate[b] = 2 + int(xorshift(s) % 5);
      }
      for (int y = 0; y < H; ++y) {
        uint8_t idx = 0;
        for (int b = 0; b < 5; ++b) {  // later bars in front
          int cy = H / 2 + sin8(phase[b] + tt * rate[b] / 4) * 80 / 127;
          int d = y - cy; if (d < 0) d = -d;
          if (d < half) idx = uint8_t(1 + b * 16 + (15 - d * 15 / half));
        }
        for (int x = 0; x < W; ++x) f.px[size_t(y * W + x)] = idx;
      }
      break;
    }
    case Gen::PLASMA: {
      Pal base;
      smoothPalette(seed, base);
      for (int i = 0; i < 256; ++i) f.pal[size_t(i)] = base[size_t((i + hue) & 255)];
      int k1 = 2 + int(xorshift(s) % 4), k2 = 2 + int(xorshift(s) % 4), k3 = 1 + int(xorshift(s) % 3);
      if (pitched) {
        k1 = k1 + oct < 1 ? 1 : k1 + oct, k2 = k2 + oct < 1 ? 1 : k2 + oct;
      }
      int p1 = int(xorshift(s) & 255), p2 = int(xorshift(s) & 255), p3 = int(xorshift(s) & 255);
      for (int y = 0; y < H; ++y)
        for (int x = 0; x < W; ++x) {
          int v = sin8(x * k1 + p1 + tt) + sin8(y * k2 + p2 - tt) + sin8((x + y) * k3 + p3 + tt / 2) +
                  sin8(sin8(x + tt) / 2 + y * k1);
          f.px[size_t(y * W + x)] = uint8_t((v / 2 + 256) & 255);
        }
      break;
    }
    case Gen::CYCLE: {
      // Rings about the centre; the field stands still and the palette rotates (the chip draws it once).
      Pal base;
      smoothPalette(seed, base);
      int rot = (tt + hue) & 255;
      for (int i = 0; i < 256; ++i) f.pal[size_t(i)] = base[size_t((i + rot) & 255)];
      int ring = 2 + int(xorshift(s) % 4);
      if (pitched) ring = ring + oct < 1 ? 1 : ring + oct;
      for (int y = 0; y < H; ++y)
        for (int x = 0; x < W; ++x) {
          int dx = x - W / 2, dy = y - H / 2;
          int r = isqrt(dx * dx + dy * dy);
          f.px[size_t(y * W + x)] = uint8_t((r * ring) & 255);
        }
      break;
    }
    case Gen::TUNNEL: {
      // Flying down a tube: the depth is 1/r, the angle round it; the two make a checked texture that moves at you.
      Pal base;
      smoothPalette(seed, base);
      for (int i = 0; i < 256; ++i) f.pal[size_t(i)] = base[size_t((i + hue) & 255)];
      f.pal[0] = 0;
      int ring = 2048 + int(xorshift(s) % 2048);
      if (pitched) ring = ring * (oct + 8 < 2 ? 2 : oct + 8) / 8;
      int twist = int(xorshift(s) % 3);
      for (int y = 0; y < H; ++y)
        for (int x = 0; x < W; ++x) {
          int dx = x - W / 2, dy = y - H / 2, r = isqrt(dx * dx + dy * dy);
          if (r < 6) { f.px[size_t(y * W + x)] = 0; continue; }
          int depth = ring / r, ang = angle256(dx, dy) + depth * twist + tt / 4;
          int v = ((depth + tt) & 255) ^ ((ang & 255) >> 1);
          f.px[size_t(y * W + x)] = uint8_t(1 + v % 255);
        }
      break;
    }
    case Gen::STARS: {
      // A starfield: stars flying out of the middle, brighter as they come near; black between (keyable).
      f.px.fill(0);
      int r0, g0, b0;
      wheel(hue, r0, g0, b0);
      f.pal[0] = 0;
      for (int k = 1; k < 16; ++k)
        f.pal[size_t(k)] = pitched ? rgb12(clamp15(k + (r0 - 8) * k / 30), clamp15(k + (g0 - 8) * k / 30), clamp15(k + (b0 - 8) * k / 30)) : rgb12(k, k, k);
      int depthRate = 2 + (pitched ? (oct + 2 < 0 ? 0 : oct + 2) : 2);
      for (int k = 0; k < 400; ++k) {
        int sx0 = int(xorshift(s) % 2048) - 1024, sy0 = int(xorshift(s) % 1280) - 640, z0 = int(xorshift(s) & 255);
        int z = 256 - ((z0 + tt * depthRate / 4) & 255);  // 256 far .. 1 near
        int px = W / 2 + sx0 * 16 / z, py = H / 2 + sy0 * 16 / z;
        int bright = 15 - (z - 1) * 14 / 255, size = z < 48 ? 2 : 1;
        for (int yy = 0; yy < size; ++yy)
          for (int xx = 0; xx < size; ++xx) {
            int X = px + xx, Y = py + yy;
            if (X >= 0 && X < W && Y >= 0 && Y < H) f.px[size_t(Y * W + X)] = uint8_t(bright);
          }
      }
      break;
    }
    case Gen::NOISE: {
      // Snow, as a set between stations: a new field every few frames (speed), tinted by the note.
      int r0, g0, b0;
      wheel(hue, r0, g0, b0);
      for (int k = 0; k < 16; ++k)
        f.pal[size_t(k)] = pitched ? rgb12(r0 * k / 15, g0 * k / 15, b0 * k / 15) : rgb12(k, k, k);
      uint32_t n = (seed ? seed : 1) * 2654435761u + uint32_t(tt / 8) * 40503u + 1u;
      int grain = pitched ? (oct + 2 < 1 ? 1 : oct + 2 > 4 ? 4 : oct + 2) : 1;  // the octave: finer snow higher up
      int block = 5 - grain;
      for (int y = 0; y < H; ++y)
        for (int x = 0; x < W; ++x)
          f.px[size_t(y * W + x)] = uint8_t(hash2(uint32_t(x / block) + n, uint32_t(y / block)) & 15);
      break;
    }
    case Gen::CUBE: {
      // A cube in 3D, turning: its twelve edges drawn, the near ones brighter; black about it (keyable).
      f.px.fill(0);
      int r0, g0, b0;
      wheel(pitched ? hue : int(seed * 37) & 255, r0, g0, b0);
      f.pal[0] = 0;
      for (int k = 1; k < 16; ++k) f.pal[size_t(k)] = rgb12(clamp15(r0 * k / 12), clamp15(g0 * k / 12), clamp15(b0 * k / 12));
      int size = 60 + (pitched ? -oct * 12 : 0);
      if (size < 20) size = 20;
      if (size > 90) size = 90;
      int a = tt + int(seed * 13), b = tt * 3 / 4 + int(seed * 29);
      int ca = sin8(a + 64), sa = sin8(a), cb = sin8(b + 64), sb = sin8(b);
      int vx[8], vy[8], vz[8];
      for (int v = 0; v < 8; ++v) {
        int x = (v & 1) ? size : -size, y = (v & 2) ? size : -size, z = (v & 4) ? size : -size;
        int x1 = (x * ca - z * sa) / 127, z1 = (x * sa + z * ca) / 127;   // about y
        int y1 = (y * cb - z1 * sb) / 127, z2 = (y * sb + z1 * cb) / 127; // about x
        int zz = z2 + 300;
        vx[v] = W / 2 + x1 * 256 / zz, vy[v] = H / 2 + y1 * 256 / zz, vz[v] = z2;
      }
      static const int E[12][2] = {{0, 1}, {2, 3}, {4, 5}, {6, 7}, {0, 2}, {1, 3}, {4, 6}, {5, 7}, {0, 4}, {1, 5}, {2, 6}, {3, 7}};
      for (auto &e : E) {
        int x0 = vx[e[0]], y0 = vy[e[0]], x1 = vx[e[1]], y1 = vy[e[1]];
        int zmid = (vz[e[0]] + vz[e[1]]) / 2;  // -size*1.7 .. +: near is negative
        int col = 15 - (zmid + 2 * size) * 10 / (4 * size);
        col = col < 3 ? 3 : col > 15 ? 15 : col;
        int dx = iabs(x1 - x0), dy = -iabs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
        for (int guard = 0; guard < 2000; ++guard) {  // Bresenham, two pixels thick
          for (int k = 0; k < 2; ++k)
            if (x0 + k >= 0 && x0 + k < W && y0 >= 0 && y0 < H) f.px[size_t(y0 * W + x0 + k)] = uint8_t(col);
          if (x0 == x1 && y0 == y1) break;
          int e2 = 2 * err;
          if (e2 >= dy) err += dy, x0 += sx;
          if (e2 <= dx) err += dx, y0 += sy;
        }
      }
      break;
    }
    case Gen::WORDS:  // (the channel's text: words(); with none, nothing)
    case Gen::CLIP:   // (the chip's clip memory: Chip::drawChannel)
      f.px.fill(0);
      f.pal.fill(0);
      break;
  }
}

// ---- the chip's letters ------------------------------------------------------------------------------------------
namespace {
struct Glyph { char c; uint8_t rows[7]; };
const Glyph FONT[] = {
  {'A', {0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11}}, {'B', {0x1E, 0x11, 0x11, 0x1E, 0x11, 0x11, 0x1E}},
  {'C', {0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E}}, {'D', {0x1C, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1C}},
  {'E', {0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F}}, {'F', {0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10}},
  {'G', {0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F}}, {'H', {0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11}},
  {'I', {0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E}}, {'J', {0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0C}},
  {'K', {0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11}}, {'L', {0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F}},
  {'M', {0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11}}, {'N', {0x11, 0x11, 0x19, 0x15, 0x13, 0x11, 0x11}},
  {'O', {0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E}}, {'P', {0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10, 0x10}},
  {'Q', {0x0E, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0D}}, {'R', {0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11}},
  {'S', {0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E}}, {'T', {0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04}},
  {'U', {0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E}}, {'V', {0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04}},
  {'W', {0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0A}}, {'X', {0x11, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11}},
  {'Y', {0x11, 0x11, 0x11, 0x0A, 0x04, 0x04, 0x04}}, {'Z', {0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F}},
  {'0', {0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E}}, {'1', {0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E}},
  {'2', {0x0E, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1F}}, {'3', {0x1F, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0E}},
  {'4', {0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02}}, {'5', {0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E}},
  {'6', {0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E}}, {'7', {0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08}},
  {'8', {0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E}}, {'9', {0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C}},
  {'.', {0x00, 0x00, 0x00, 0x00, 0x00, 0x0C, 0x0C}}, {',', {0x00, 0x00, 0x00, 0x00, 0x0C, 0x04, 0x08}},
  {'!', {0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04}}, {'?', {0x0E, 0x11, 0x01, 0x02, 0x04, 0x00, 0x04}},
  {'\'', {0x0C, 0x04, 0x08, 0x00, 0x00, 0x00, 0x00}}, {'-', {0x00, 0x00, 0x00, 0x1F, 0x00, 0x00, 0x00}},
  {':', {0x00, 0x0C, 0x0C, 0x00, 0x0C, 0x0C, 0x00}}, {'/', {0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x00}},
  {'&', {0x0C, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0D}}, {'(', {0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02}},
  {')', {0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08}}, {'"', {0x0A, 0x0A, 0x0A, 0x00, 0x00, 0x00, 0x00}},
};
}  // namespace

uint8_t glyphRow(char c, int row) {
  if (row < 0 || row > 6) return 0;
  if (c >= 'a' && c <= 'z') c = char(c - 'a' + 'A');
  for (const Glyph &g : FONT)
    if (g.c == c) return g.rows[row];
  return 0;
}

void words(const std::string &text, uint32_t seed, int speed, int t, Frame &f, int note) {
  // Big letters, extruded back and down (the depth in darker shades), a chrome face (sky over ground, the horizon
  // across the middle), a bright bevel on the top and left edges; each letter bobs on its own phase.
  f.px.fill(0);
  bool pitched = note >= 0;
  int hue = pitched ? (note % 12) * 256 / 12 : int((seed * 53) & 255);
  int r0, g0, b0;
  wheel(hue, r0, g0, b0);
  f.pal[0] = 0;
  for (int k = 1; k < 16; ++k) f.pal[size_t(k)] = rgb12(r0 * k / 30, g0 * k / 30, b0 * k / 30);  // the depth
  for (int k = 0; k < 64; ++k) {  // the face: 16..79
    int b = k < 32 ? 6 + k * 9 / 31 : 3 + (k - 32) * 9 / 31;  // sky (dark to light), then ground (dark to light)
    int w = k < 32 ? k / 4 : (k - 32) / 6;                     // how white
    f.pal[size_t(16 + k)] = rgb12(clamp15((r0 * b + 15 * w) / (15 + w)), clamp15((g0 * b + 15 * w) / (15 + w)), clamp15((b0 * b + 15 * w) / (15 + w)));
  }
  for (int k = 0; k < 16; ++k) f.pal[size_t(80 + k)] = rgb12(clamp15(12 + k / 4), clamp15(12 + k / 4), 15);  // the bevel
  int n = int(text.size() > 24 ? 24 : text.size());
  if (n == 0) return;
  int scale = 300 / (n * 6);
  scale = scale > 8 ? 8 : scale < 2 ? 2 : scale;
  int cw = 6 * scale, gh = 7 * scale, depth = scale;
  int x0 = (W - n * cw + scale) / 2, y0 = (H - gh) / 2;
  int tt = t * speed / 16;
  for (int pass = 0; pass <= depth; ++pass) {  // the depth first, back to front; the face last (pass == depth)
    int off = depth - pass;
    for (int i = 0; i < n; ++i) {
      int bob = sin8(tt * 2 + i * 24) * scale * 2 / 127;
      for (int row = 0; row < 7; ++row) {
        uint8_t bits = glyphRow(text[size_t(i)], row), above = glyphRow(text[size_t(i)], row - 1);
        for (int col = 0; col < 5; ++col) {
          if (!((bits >> (4 - col)) & 1)) continue;
          bool leftEdge = col == 0 || !((bits >> (5 - col)) & 1), topEdge = !((above >> (4 - col)) & 1);
          for (int yy = 0; yy < scale; ++yy)
            for (int xx = 0; xx < scale; ++xx) {
              int X = x0 + i * cw + col * scale + xx + off, Y = y0 + bob + row * scale + yy + off;
              if (X < 0 || X >= W || Y < 0 || Y >= H) continue;
              uint8_t idx;
              if (off) idx = uint8_t(1 + (depth - off) * 14 / depth);
              else if ((topEdge && yy == 0) || (leftEdge && xx == 0)) idx = uint8_t(80 + (row * 2 + col) % 16);
              else idx = uint8_t(16 + (row * scale + yy) * 63 / (gh - 1));
              f.px[size_t(Y * W + X)] = idx;
            }
        }
      }
    }
  }
}

// ---- the wipe ROM ------------------------------------------------------------------------------------------------
int wipeAt(int wipe, int x, int y) {
  int dx = x - W / 2, dy = y - H / 2, adx = iabs(dx), ady = iabs(dy);
  auto c = [](int v) { return v < 0 ? 0 : v > 255 ? 255 : v; };
  switch (wipe & 31) {
    case 0: return x * 255 / (W - 1);                               // left to right
    case 1: return 255 - x * 255 / (W - 1);                         // right to left
    case 2: return y * 255 / (H - 1);                               // top to bottom
    case 3: return 255 - y * 255 / (H - 1);                         // bottom to top
    case 4: return (x * 255 / (W - 1) + y * 255 / (H - 1)) / 2;     // a diagonal from the top left
    case 5: return (255 - x * 255 / (W - 1) + y * 255 / (H - 1)) / 2;  // from the top right
    case 6: return c((adx * 255 / (W / 2)) > (ady * 255 / (H / 2)) ? adx * 255 / (W / 2) : ady * 255 / (H / 2));  // a box out
    case 7: return 255 - wipeAt(6, x, y);                           // a box in
    case 8: return c(isqrt(dx * dx + dy * dy) * 255 / 189);         // an iris out
    case 9: return 255 - wipeAt(8, x, y);                           // an iris in
    case 10: return c((adx * 255 / (W / 2) + ady * 255 / (H / 2)) / 2);  // a diamond out
    case 11: return angle256(dx, dy);                               // a clock
    case 12: return 255 - angle256(dx, dy);                         // a clock backwards
    case 13: return (y % 25) * 255 / 24;                            // blinds across
    case 14: return (x % 32) * 255 / 31;                            // blinds down
    case 15: return c(((x / 40 + y / 40) & 1) * 128 + ((x % 40) + (y % 40)) * 127 / 78);  // a checkerboard
    case 16: return c(adx * 255 / (W / 2));                         // barn doors opening
    case 17: return 255 - wipeAt(16, x, y);                         // barn doors closing
    case 18: return c(ady * 255 / (H / 2));                         // a split opening
    case 19: return 255 - wipeAt(18, x, y);                         // a split closing
    case 20: return int(hash2(uint32_t(x), uint32_t(y)) & 255);     // a dissolve
    case 21: return int(hash2(uint32_t(x / 8), uint32_t(y / 8)) & 255);  // a dissolve in blocks
    case 22: return ((x + y) % 32) * 255 / 31;                      // blinds on the slant
    case 23: return c((adx * 255 / (W / 2)) < (ady * 255 / (H / 2)) ? adx * 255 / (W / 2) : ady * 255 / (H / 2));  // a cross
    case 24: return c(x * 255 / (W - 1) * 3 / 4 + 32 + sin8(y * 4) / 4);   // a wave across
    case 25: return (angle256(dx, dy) + isqrt(dx * dx + dy * dy) * 2) & 255;  // a spiral
    case 26: return c(isqrt(dx * dx + dy * dy) * 255 / 189 * 3 / 4 + 32 + sin8(angle256(dx, dy) * 5) / 4);  // a star
    case 27: return (angle256(dx, dy) * 4) & 255;                   // a pinwheel
    case 28: return c(y * 255 / (H - 1) * 3 / 4 + iabs((x % 40) - 20) * 3);  // teeth
    case 29: return c(y * 255 / (H - 1) / 2 + int(hash2(uint32_t(x / 8), 7) & 127));  // rain
    case 30: return c((ady / 10) * 255 / 9);                        // bands out from the middle
    default: return ((x + ((y / 20) & 1) * (W / 2)) % W) * 255 / (W - 1);  // bricks
  }
}

// ---- the envelope -------------------------------------------------------------------------------------------------
void Envelope::noteOn(int vel) {
  if (vel < 1) vel = 1;
  if (vel > 127) vel = 127;
  peak_ = (vel * 255 / 127) << 8;
  from_ = level_;  // a note in the release rises from where it is
  stage_ = ATTACK, n_ = 0;
}
void Envelope::noteOff() {
  if (stage_ != IDLE) stage_ = RELEASE, n_ = 0, from_ = level_;
}
void Envelope::tick(const Adsr &p) {
  int sus = p.s * peak_ / 255;
  switch (stage_) {
    case IDLE: level_ = 0; break;
    case ATTACK:
      ++n_;
      level_ = p.a <= n_ ? peak_ : from_ + (peak_ - from_) * n_ / p.a;
      if (n_ >= p.a) stage_ = DECAY, n_ = 0;
      break;
    case DECAY:
      ++n_;
      level_ = p.d <= n_ ? sus : peak_ - (peak_ - sus) * n_ / p.d;
      if (n_ >= p.d) stage_ = SUSTAIN;
      break;
    case SUSTAIN: level_ = sus; break;
    case RELEASE:
      ++n_;
      level_ = p.r <= n_ ? 0 : from_ * (p.r - n_) / p.r;
      if (n_ >= p.r) stage_ = IDLE;
      break;
  }
}

// ---- the budget ---------------------------------------------------------------------------------------------------
int genCost(Gen g) {
  switch (g) {
    case Gen::BARS: return 1;
    case Gen::PLASMA: return 3;
    case Gen::CYCLE: return 0;
    case Gen::TUNNEL: return 3;
    case Gen::STARS: return 1;
    case Gen::NOISE: return 1;
    case Gen::CUBE: return 1;
    case Gen::WORDS: return 2;
    case Gen::CLIP: return 1;
  }
  return 1;
}
int blendCost(Blend b) { return b == Blend::MULTIPLY ? 2 : 1; }

namespace {
// The screen pixels a channel covers: its frame placed at (x, y), W x H scaled by zoom/256, clipped to the screen.
// Where a screen column (or row) reads the channel's frame: zoom about the frame's centre, the centre moved by (x, y).
// -1 where the frame does not reach. One function for the drawing and the counting, so they cannot disagree.
int64_t floorDiv(int64_t a, int64_t b) { return a >= 0 ? a / b : -((-a + b - 1) / b); }
int frameCoord(int screen, int size, int offset, int zoom) {
  int64_t f = floorDiv(int64_t(screen - size / 2 - offset) * 256, zoom) + size / 2;
  return f < 0 || f >= size ? -1 : int(f);
}
int zoomOf(const Channel &c) { return c.zoom < 1 ? 1 : c.zoom; }
// The screen pixels a channel covers.
uint32_t covered(const Channel &c) {
  uint32_t cols = 0, rows = 0;
  for (int sx = 0; sx < W; ++sx) cols += frameCoord(sx, W, c.x, zoomOf(c)) >= 0;
  for (int sy = 0; sy < H; ++sy) rows += frameCoord(sy, H, c.y, zoomOf(c)) >= 0;
  return cols * rows;
}
}  // namespace

Chip::Chip(int fps) : fps_(fps == 25 ? 25 : 30) {}

bool Chip::audible(int i) const {
  bool anySolo = false;
  for (auto &c : ch) anySolo |= c.solo;
  const Channel &c = ch[size_t(i)];
  if (c.mute || (anySolo && !c.solo)) return false;
  return c.opacity() > 0;
}

uint32_t Chip::frameCost() const {
  uint32_t cost = 0;
  for (int i = 0; i < CHANNELS; ++i) {
    if (!audible(i)) continue;
    const Channel &c = ch[size_t(i)];
    int perPixel = genCost(c.gen) + blendCost(c.blend) + (c.zoom != 256 ? 1 : 0) + (c.wipe >= 0 ? 1 + (c.wipeSoft > 0 || c.wipeBorder > 0 ? 1 : 0) : 0);
    cost += covered(c) * uint32_t(perPixel);  // palettes load in the vertical blank: free
  }
  // the master: a cycle a pixel for each of TRAILS and FRAME ECHO, half for the scanlines, the title's band of lines
  if (master.trails > 0) cost += PIXELS;
  if (master.echo > 0) cost += PIXELS;
  if (master.scan > 0) cost += PIXELS / 2;
  if (title.on()) cost += 2 * 20 * W;
  return cost;
}

bool Chip::tick() {
  for (auto &c : ch) c.envelope.tick(c.env);
  bool drew = false;
  if (debt_ == 0) {  // the chip is free: start (and, in the model, finish) the next frame now, at this frame's time
    lastCost_ = frameCost();
    render(t_, pic_);
    ++drawn_;
    drew = true;
    debt_ = lastCost_;
  }
  debt_ = debt_ > budget() ? debt_ - budget() : 0;  // one frame period of cycles spent on it
  ++t_;
  return drew;
}

void Chip::render(int t, Picture &pic) {
  pic.px.fill(0);
  for (int i = 0; i < CHANNELS; ++i)
    if (audible(i)) drawChannel(i, t, pic);
  drawMaster(t, pic);
}

void Chip::drawChannel(int i, int t, Picture &pic) {
  Channel &c = ch[size_t(i)];
  if (c.gen == Gen::WORDS) words(c.text, c.seed, c.speed, t, c.frame, c.note);
  else if (c.gen == Gen::CLIP) {
    const Clip &k = clips[size_t(c.clip & (CLIP_SLOTS - 1))];
    int n = int(k.frames.size());
    if (!n) { c.frame.px.fill(0); c.frame.pal.fill(0); }
    else {
      // From its note's start (a clip is played as a sample): through to B, then A..B again, or back and forth
      int a = c.loopA < 0 ? 0 : c.loopA >= n ? n - 1 : c.loopA, b = c.loopB > 0 && c.loopB <= n ? c.loopB : n;
      if (b <= a) b = a + 1;
      int len = b - a, p = (t - c.clipStart) * c.speed / 64;
      if (p < 0) p = 0;
      int idx;
      if (p < b) idx = p;
      else {
        int q = (p - b) % (c.pingpong ? 2 * len : len);
        idx = c.pingpong ? (q < len ? b - 1 - q : a + (q - len)) : a + q;
      }
      std::copy(k.frames[size_t(idx)].begin(), k.frames[size_t(idx)].end(), c.frame.px.begin());
      c.frame.pal = k.pal;
    }
  } else generate(c.gen, c.seed, c.speed, t, c.frame, c.note);
  std::array<Rgb15, 256> lut;
  for (int k = 0; k < 256; ++k) lut[size_t(k)] = widen(c.frame.pal[size_t(k)]);
  int op = c.opacity();
  std::array<int16_t, W> col;
  for (int sx = 0; sx < W; ++sx) col[size_t(sx)] = int16_t(frameCoord(sx, W, c.x, zoomOf(c)));
  // (KEY-OVER keys colour 0 out; the generators drawn on black leave their black out whatever the blend)
  bool keyed = c.blend == Blend::KEY || c.gen == Gen::STARS || c.gen == Gen::CUBE || c.gen == Gen::WORDS;
  // the wipe: its ramp (drawn once a pattern), the edge's position scaled so 256 is all of it even with a soft edge
  const uint8_t *ramp = nullptr;
  int soft = c.wipeSoft < 0 ? 0 : c.wipeSoft > 64 ? 64 : c.wipeSoft, border = c.wipeBorder < 0 ? 0 : c.wipeBorder > 32 ? 32 : c.wipeBorder;
  int edge = c.wipePos * (256 + soft) / 256;
  Rgb15 bcol = widen(c.wipeBorderCol);
  if (c.wipe >= 0 && c.wipe < wipeCount()) {
    auto &rp = ramp_[size_t(i)];
    if (rampId_[size_t(i)] != c.wipe || rp.size() != size_t(PIXELS)) {
      rp.resize(size_t(PIXELS));
      for (int y = 0; y < H; ++y)
        for (int x = 0; x < W; ++x) rp[size_t(y * W + x)] = uint8_t(wipeRamp(c.wipe, x, y));
      rampId_[size_t(i)] = c.wipe;
    }
    ramp = rp.data();
  }
  for (int sy = 0; sy < H; ++sy) {
    int fy = frameCoord(sy, H, c.y, zoomOf(c));
    if (fy < 0) continue;
    for (int sx = 0; sx < W; ++sx) {
      int fx = col[size_t(sx)];
      if (fx < 0) continue;
      int pop = op;
      bool bordered = false;
      if (ramp) {
        int r = ramp[size_t(sy * W + sx)];
        if (c.wipeRev) r = 255 - r;
        int ahead = edge - r;  // > 0: the wipe has passed it
        if (border && c.wipePos > 0 && c.wipePos < 256 && ahead <= 0 && ahead > -border) bordered = true;
        else if (ahead <= 0) continue;
        else if (soft && ahead < soft) pop = op * ahead / soft;
      }
      Rgb15 &d = pic.px[size_t(sy * W + sx)];
      if (bordered) { d = bcol; continue; }
      uint8_t idx = c.frame.at(fx, fy);
      if (keyed && idx == 0) continue;
      d = blendPixel(c.blend, d, lut[idx], pop);
    }
  }
}

void Chip::drawMaster(int t, Picture &pic) {
  const Master &m = master;
  if (m.trails > 0) {  // what was there stays, fading: the brighter of the new and the old's remains, gun by gun
    for (int i = 0; i < PIXELS; ++i) {
      Rgb15 n = pic.px[size_t(i)], o = prev_.px[size_t(i)];
      auto g = [&](int a, int b) { b = b * m.trails / 256; return a > b ? a : b; };
      pic.px[size_t(i)] = rgb15(g(r15(n), r15(o)), g(g15(n), g15(o)), g(b15(n), b15(o)));
    }
  }
  prev_ = pic;
  if (m.echo > 0) {  // a frame held every `echo` periods, added back
    if (t % m.echo == 0) held_ = pic;
    for (int i = 0; i < PIXELS; ++i) {
      Rgb15 n = pic.px[size_t(i)], o = held_.px[size_t(i)];
      auto g = [&](int a, int b) { int v = a + b * m.echoMix / 510; return v > 31 ? 31 : v; };
      pic.px[size_t(i)] = rgb15(g(r15(n), r15(o)), g(g15(n), g15(o)), g(b15(n), b15(o)));
    }
  }
  if (title.on()) drawTitle(pic);
  if (m.scan > 0)
    for (int y = 1; y < H; y += 2)
      for (int x = 0; x < W; ++x) {
        Rgb15 &d = pic.px[size_t(y * W + x)];
        int k = 255 - m.scan;
        d = rgb15(r15(d) * k / 255, g15(d) * k / 255, b15(d) * k / 255);
      }
  if (m.strobe > 0 && t % m.strobe == 0)
    for (auto &d : pic.px) d = rgb15(31 - (31 - r15(d)) / 4, 31 - (31 - g15(d)) / 4, 31 - (31 - b15(d)) / 4);
}

// The title layer: two lines of letters twice their size (12 x 16 a letter, 26 a line), outlined in black; line 1 in
// the sung colour as far as the singing has come (a letter at a time, the one being sung split across), line 2 waiting
// in grey; the countdown's dots over them.
void Chip::drawTitle(Picture &pic) const {
  const Rgb15 BLACK = 0, WHITE = rgb15(31, 31, 31), GREY = rgb15(22, 22, 24), SUNG = rgb15(4, 26, 31), DOT = rgb15(31, 22, 0);
  auto line = [&](const std::string &s, int y0, bool first) {
    int n = int(s.size() > 26 ? 26 : s.size()), x0 = (W - n * 12) / 2;
    for (int pass = 0; pass < 2; ++pass)  // the outline, then the letters
      for (int i = 0; i < n; ++i)
        for (int row = 0; row < 7; ++row) {
          uint8_t bits = glyphRow(s[size_t(i)], row);
          for (int col = 0; col < 5; ++col) {
            if (!((bits >> (4 - col)) & 1)) continue;
            int bx = x0 + i * 12 + col * 2, by = y0 + row * 2;
            for (int yy = pass ? 0 : -1; yy < (pass ? 2 : 3); ++yy)
              for (int xx = pass ? 0 : -1; xx < (pass ? 2 : 3); ++xx) {
                int X = bx + xx, Y = by + yy;
                if (X < 0 || X >= W || Y < 0 || Y >= H) continue;
                Rgb15 c = BLACK;
                if (pass) {
                  bool sung = first && (i < title.sung || (i == title.sung && (col * 2 + xx) * 256 < title.frac * 12));
                  c = first ? (sung ? SUNG : WHITE) : GREY;
                }
                pic.px[size_t(Y * W + X)] = c;
              }
          }
        }
  };
  line(title.line1, 152, true);
  line(title.line2, 176, false);
  for (int k = 0; k < (title.dots > 4 ? 4 : title.dots); ++k) {
    int x = W / 2 - 18 + k * 10, y = 138;
    for (int yy = -1; yy < 5; ++yy)
      for (int xx = -1; xx < 5; ++xx)
        pic.px[size_t((y + yy) * W + x + xx)] = (yy < 0 || yy > 3 || xx < 0 || xx > 3) ? BLACK : DOT;
  }
}

// Notes on a channel: the newest sounding note's pitch is the channel's (a mono synth's last-note priority); releasing
// it returns to the one held before, without a new attack; the envelope releases when the last is let go.
void Chip::noteOn(int i, int pitch, int velocity) {
  Channel &c = ch[size_t(i & 3)];
  pitch = pitch < 0 ? 0 : pitch > 127 ? 127 : pitch;
  auto &h = c.held;
  for (size_t k = 0; k < h.size(); ++k)
    if (h[k] == pitch) h.erase(h.begin() + long(k)), --k;
  if (h.size() == 16) h.erase(h.begin());
  h.push_back(pitch);
  c.note = pitch;
  c.clipStart = t_;
  c.envelope.noteOn(velocity);
}
void Chip::noteOff(int i, int pitch) {
  Channel &c = ch[size_t(i & 3)];
  auto &h = c.held;
  for (size_t k = 0; k < h.size(); ++k)
    if (h[k] == pitch) h.erase(h.begin() + long(k)), --k;
  if (h.empty()) c.envelope.noteOff();
  else c.note = h.back();
}

uint32_t Chip::vramUsed() {
  uint32_t channels = CHANNELS * uint32_t(PIXELS);   // 8 bits a pixel
  uint32_t master = 2 * uint32_t(PIXELS);            // TRAILS and FRAME ECHO, 8 bits through the fixed master palette
  uint32_t title = 640 * 400 / 4 + 80 * 50;          // the interlaced title layer, 2 bits a pixel, a colour cell a letter
  uint32_t palettes = (CHANNELS + 1) * 256 * 2;      // the channels' and the master's
  uint32_t tables = 256 + 256 * 2 + 32 * 1024;       // sine, square roots, the wipe generator's line buffers
  return channels + master + title + palettes + tables;
}

}  // namespace vse88
