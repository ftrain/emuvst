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
    int perPixel = genCost(c.gen) + blendCost(c.blend) + (c.zoom != 256 ? 1 : 0);
    cost += covered(c) * uint32_t(perPixel);  // palettes load in the vertical blank: free
  }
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
  for (int i = 0; i < CHANNELS; ++i) {
    if (!audible(i)) continue;
    Channel &c = ch[size_t(i)];
    generate(c.gen, c.seed, c.speed, t, c.frame, c.note);
    std::array<Rgb15, 256> lut;
    for (int k = 0; k < 256; ++k) lut[size_t(k)] = widen(c.frame.pal[size_t(k)]);
    int op = c.opacity();
    std::array<int16_t, W> col;
    for (int sx = 0; sx < W; ++sx) col[size_t(sx)] = int16_t(frameCoord(sx, W, c.x, zoomOf(c)));
    for (int sy = 0; sy < H; ++sy) {
      int fy = frameCoord(sy, H, c.y, zoomOf(c));
      if (fy < 0) continue;
      for (int sx = 0; sx < W; ++sx) {
        int fx = col[size_t(sx)];
        if (fx < 0) continue;
        uint8_t idx = c.frame.at(fx, fy);
        if (c.blend == Blend::KEY && idx == 0) continue;
        Rgb15 &d = pic.px[size_t(sy * W + sx)];
        d = blendPixel(c.blend, d, lut[idx], op);
      }
    }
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
  uint32_t tables = 256 + 256 * 2 + 32 * 1024;       // sine, square roots, the wipe ROM's cache
  return channels + master + title + palettes + tables;
}

}  // namespace vse88
