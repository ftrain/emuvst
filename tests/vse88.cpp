// The VSE-88's first pass (docs/STELLATE88.md section 43): blends, the envelope, KEY-OVER, the budget dropping the frame
// rate (never the frame), determinism from a seed and a frame checksum as a golden, video RAM.
#include "../src/vse88/Vse88.h"

#include <cstdio>
#include <cstdlib>

using namespace vse88;

static int fails = 0;
#define CHECK(cond, ...)                                    \
  do {                                                      \
    if (!(cond)) {                                          \
      ++fails;                                              \
      std::printf("FAIL %s:%d %s: ", __FILE__, __LINE__, #cond); \
      std::printf(__VA_ARGS__);                             \
      std::printf("\n");                                    \
    }                                                       \
  } while (0)

static void blends() {
  CHECK(gun4to5(0) == 0 && gun4to5(15) == 31 && gun4to5(8) == 17, "widening");
  CHECK(widen(0xFFF) == 0x7FFF && widen(0) == 0, "white and black widen");
  CHECK(widen(0xF00) == rgb15(31, 0, 0), "red widens");
  CHECK(blendGun(Blend::ADD, 20, 20) == 31 && blendGun(Blend::ADD, 3, 4) == 7, "ADD saturates");
  for (int a = 0; a < 32; ++a) {
    CHECK(blendGun(Blend::MULTIPLY, a, 31) == a && blendGun(Blend::MULTIPLY, a, 0) == 0, "MULTIPLY by white, black: %d", a);
    CHECK(blendGun(Blend::SCREEN, a, 0) == a && blendGun(Blend::SCREEN, a, 31) == 31, "SCREEN by black, white: %d", a);
    CHECK(blendGun(Blend::DIFFERENCE, a, a) == 0 && blendGun(Blend::DIFFERENCE, a, 0) == a, "DIFFERENCE: %d", a);
    for (int b = 0; b < 32; ++b) {
      CHECK(blendGun(Blend::MULTIPLY, a, b) == blendGun(Blend::MULTIPLY, b, a), "MULTIPLY commutes");
      CHECK(blendGun(Blend::SCREEN, a, b) >= (a > b ? a : b), "SCREEN never darkens");
    }
  }
  Rgb15 d = rgb15(10, 20, 30), s = rgb15(31, 5, 0);
  for (Blend b : {Blend::ADD, Blend::MULTIPLY, Blend::SCREEN, Blend::DIFFERENCE, Blend::KEY}) {
    CHECK(blendPixel(b, d, s, 0) == d, "opacity 0 leaves the picture below");
    Rgb15 whole = rgb15(blendGun(b, 10, 31), blendGun(b, 20, 5), blendGun(b, 30, 0));
    CHECK(blendPixel(b, d, s, 255) == whole, "opacity 255 is the blend whole");
  }
  CHECK(blendPixel(Blend::KEY, rgb15(0, 0, 0), rgb15(30, 30, 30), 128) == rgb15(15, 15, 15), "half opacity is halfway");
}

static void envelope() {
  Adsr p{true, 3, 2, 128, 4};
  Envelope e;
  e.tick(p);
  CHECK(e.level() == 0, "silent before a note");
  e.noteOn(127);
  e.tick(p); int l1 = e.level();
  e.tick(p); int l2 = e.level();
  e.tick(p); int l3 = e.level();
  CHECK(0 < l1 && l1 < l2 && l2 < l3 && l3 == 255, "attack over 3 frames: %d %d %d", l1, l2, l3);
  e.tick(p); e.tick(p);
  CHECK(e.level() == 128, "decayed to sustain in 2 frames: %d", e.level());
  for (int i = 0; i < 10; ++i) e.tick(p);
  CHECK(e.level() == 128, "sustain holds");
  e.noteOff();
  e.tick(p); e.tick(p); e.tick(p);
  CHECK(e.level() > 0, "releasing");
  e.tick(p);
  CHECK(e.level() == 0, "released in 4 frames: %d", e.level());
  Envelope soft;
  soft.noteOn(64);
  soft.tick(Adsr{true, 0, 0, 255, 0});
  CHECK(soft.level() == 64 * 255 / 127, "velocity sets the peak: %d", soft.level());
}

static Channel plasma(uint32_t seed, Blend b) {
  Channel c;
  c.gen = Gen::PLASMA, c.seed = seed, c.blend = b, c.fader = 255;
  return c;
}

static void keyOver() {
  // BARS keyed over a PLASMA: where a bars row is colour 0 the plasma shows through untouched.
  Chip a, b;
  a.ch[0] = plasma(3, Blend::ADD);
  b.ch[0] = plasma(3, Blend::ADD);
  a.ch[1].gen = Gen::BARS, a.ch[1].blend = Blend::KEY, a.ch[1].fader = 255, a.ch[1].seed = 5;
  a.tick();
  b.tick();
  int same = 0, differ = 0;
  for (int y = 0; y < H; ++y) {
    bool clear = a.ch[1].frame.at(0, y) == 0;
    bool eq = true;
    for (int x = 0; x < W; ++x) eq &= a.picture().px[size_t(y * W + x)] == b.picture().px[size_t(y * W + x)];
    if (clear) { CHECK(eq, "a keyed-out row shows the plasma: %d", y); ++same; }
    else differ += !eq;
  }
  CHECK(same > 20 && differ > 20, "some rows clear, some bars: %d %d", same, differ);
}

static int drawnIn(Chip &c, int ticks) {
  int n = 0;
  for (int i = 0; i < ticks; ++i) n += c.tick();
  return n;
}

static void budget() {
  {
    Chip c;
    CHECK(c.budget() == 512000, "512,000 cycles a frame at 30: %u", c.budget());
    CHECK(c.frameCost() == 0 && drawnIn(c, 30) == 30, "a black chip costs nothing");
  }
  {
    Chip c;
    c.ch[0].gen = Gen::BARS, c.ch[0].fader = 255;
    CHECK(drawnIn(c, 30) == 30, "one BARS: 30 fps");
  }
  {
    Chip c;
    c.ch[0] = plasma(1, Blend::ADD), c.ch[1] = plasma(2, Blend::ADD);
    CHECK(c.frameCost() == c.budget(), "two PLASMAs added are the budget exactly: %u", c.frameCost());
    CHECK(drawnIn(c, 30) == 30, "and hold 30 fps");
  }
  {
    Chip c;
    // (multiplied onto black is black: the first is added)
    for (int i = 0; i < 4; ++i) c.ch[size_t(i)] = plasma(uint32_t(i + 1), i ? Blend::MULTIPLY : Blend::ADD);
    CHECK(c.frameCost() == 64000u * 19u, "a PLASMA and three multiplied over it: %u", c.frameCost());
    Chip ref = c;
    Picture held, fresh;
    for (int t = 0; t < 30; ++t) {
      bool drew = c.tick();
      CHECK(drew == (t % 3 == 0), "over budget 2.4 times: a frame every 3 periods (t %d)", t);
      if (drew) {
        ref.render(t, fresh);  // whole, and drawn at its own time: the motion steps, never slows
        CHECK(c.picture().px == fresh.px, "the frame at %d is whole and of its time", t);
        CHECK(t == 0 || c.picture().px != held.px, "the picture moved by %d", t);
        held = c.picture();
      } else {
        CHECK(c.picture().px == held.px, "held between frames (t %d)", t);
      }
    }
    CHECK(c.framesDrawn() == 10, "10 fps: %u", c.framesDrawn());
    c.ch[2].mute = c.ch[3].mute = true;  // the muted give their cycles back
    drawnIn(c, 3);
    CHECK(drawnIn(c, 30) == 15, "two left: 15 fps");
    c.ch[1].solo = true;
    drawnIn(c, 3);
    CHECK(drawnIn(c, 30) == 30, "one soloed: 30 fps");
  }
  {
    // A channel whose envelope is idle costs nothing; a note brings its cost in, its release takes it out.
    Chip c;
    c.ch[0] = plasma(1, Blend::ADD), c.ch[1] = plasma(2, Blend::ADD);
    c.ch[2] = plasma(3, Blend::ADD);
    c.ch[2].env = Adsr{true, 0, 0, 255, 2};
    CHECK(drawnIn(c, 30) == 30, "an idle third channel: 30 fps");
    c.ch[2].envelope.noteOn(100);
    drawnIn(c, 2);
    CHECK(drawnIn(c, 30) == 15, "the note on: 15 fps");
    c.ch[2].envelope.noteOff();
    drawnIn(c, 4);
    CHECK(drawnIn(c, 30) == 30, "released: 30 fps again");
  }
  {
    // 25 fps has more cycles a frame: a mix over budget at 30 fits at 25.
    Chip a(30), b(25);
    a.ch[0] = b.ch[0] = plasma(1, Blend::ADD);
    a.ch[1] = b.ch[1] = plasma(2, Blend::MULTIPLY);
    CHECK(b.budget() == 614400, "614,400 at 25");
    CHECK(drawnIn(a, 30) == 15 && drawnIn(b, 25) == 25, "30: 15 fps; 25: 25 fps");
  }
  {
    // Zoom costs a cycle a pixel more, counted on the pixels covered.
    Chip c;
    c.ch[0].gen = Gen::BARS, c.ch[0].fader = 255, c.ch[0].zoom = 128;
    CHECK(c.frameCost() == 160u * 100u * 3u, "half size: a quarter of the screen at 3: %u", c.frameCost());
    c.ch[0].zoom = 512;
    CHECK(c.frameCost() == 64000u * 3u, "double about the centre: the screen: %u", c.frameCost());
    c.ch[0].x = W, c.ch[0].y = H;
    CHECK(c.frameCost() == 160u * 100u * 3u, "double, its centre moved to the corner: clipped: %u", c.frameCost());
    c.ch[0].x = 2 * W;
    CHECK(c.frameCost() == 0, "off the screen: nothing");
  }
}

static void pitch() {
  // A note's pitch class turns the colours; its octave sets the scale; no note, the generator's own.
  for (Gen g : {Gen::BARS, Gen::PLASMA, Gen::CYCLE}) {
    Frame none, c4, e4, c5, c4b;
    generate(g, 9, 64, 10, none);
    generate(g, 9, 64, 10, c4, 60);
    generate(g, 9, 64, 10, c4b, 60);
    generate(g, 9, 64, 10, e4, 64);
    generate(g, 9, 64, 10, c5, 72);
    CHECK(c4.px == c4b.px && c4.pal == c4b.pal, "the same note, the same frame (gen %d)", int(g));
    CHECK(c4.pal != e4.pal, "C and E are other colours (gen %d)", int(g));
    CHECK(c4.pal == c5.pal, "C an octave up keeps its colours (gen %d)", int(g));
    CHECK(c4.px != c5.px, "an octave up changes the scale (gen %d)", int(g));
  }
  // through the chip: a note on a channel changes the picture, and stays after its release
  Chip a, b;
  for (Chip *c : {&a, &b}) {
    c->ch[0] = plasma(4, Blend::ADD);
    c->ch[0].env = Adsr{true, 0, 0, 255, 0};
  }
  a.noteOn(0, 48, 127);
  b.noteOn(0, 55, 127);
  a.tick(), b.tick();
  CHECK(a.picture().px != b.picture().px, "C3 and G3 draw differently");
  a.noteOff(0, 48);
  CHECK(a.ch[0].note == 48, "the pitch is held after the note");
  // a chord: the newest note's pitch; letting it go returns to the one still held, without a new attack
  Chip m;
  m.ch[0] = plasma(4, Blend::ADD);
  m.ch[0].env = Adsr{true, 2, 0, 200, 3};
  m.noteOn(0, 60, 127);
  m.tick(), m.tick(), m.tick();
  m.noteOn(0, 64, 127);
  m.noteOn(0, 67, 127);
  m.tick(), m.tick(), m.tick();
  CHECK(m.ch[0].note == 67, "the newest note: %d", m.ch[0].note);
  int before = m.ch[0].envelope.level();
  m.noteOff(0, 67);
  m.tick();
  CHECK(m.ch[0].note == 64 && m.ch[0].envelope.level() == before, "back to E, still sounding: %d %d", m.ch[0].note, m.ch[0].envelope.level());
  m.noteOff(0, 60);
  CHECK(m.ch[0].note == 64, "an older note let go changes nothing");
  m.noteOff(0, 64);
  m.tick(), m.tick(), m.tick();
  CHECK(m.ch[0].envelope.level() == 0 && m.ch[0].note == 64, "the last let go: released, the pitch kept");
}

static uint32_t run(uint32_t seed, int frames) {
  Chip c;
  c.ch[0] = plasma(seed, Blend::ADD);
  c.ch[1].gen = Gen::BARS, c.ch[1].seed = seed + 1, c.ch[1].blend = Blend::KEY, c.ch[1].fader = 200;
  c.ch[2].gen = Gen::CYCLE, c.ch[2].seed = seed + 2, c.ch[2].blend = Blend::DIFFERENCE, c.ch[2].fader = 255;
  c.ch[2].x = 40, c.ch[2].y = 20, c.ch[2].zoom = 192;
  c.ch[3] = plasma(seed + 3, Blend::SCREEN);
  c.ch[3].env = Adsr{true, 4, 4, 160, 8};
  uint32_t h = 0;
  for (int t = 0; t < frames; ++t) {
    if (t % 15 == 0) c.ch[3].envelope.noteOn(90 + t % 30);
    if (t % 15 == 8) c.ch[3].envelope.noteOff();
    c.tick();
    h = h * 31u + c.picture().checksum();
  }
  return h;
}

// The scenario tests/vse88.test.mjs plays through the wasm module's C API: the same checksum there, bit for bit.
static uint32_t apiRun() {
  Chip c;
  c.ch[0] = plasma(11, Blend::ADD);
  c.ch[0].env = Adsr{true, 3, 6, 180, 10};
  c.ch[1].gen = Gen::BARS, c.ch[1].seed = 12, c.ch[1].blend = Blend::KEY, c.ch[1].fader = 220;
  c.ch[2].gen = Gen::CYCLE, c.ch[2].seed = 13, c.ch[2].blend = Blend::SCREEN, c.ch[2].fader = 160;
  c.ch[2].zoom = 384, c.ch[2].x = -30, c.ch[2].y = 15;
  static const int tune[8] = {48, 55, 60, 64, 67, 60, 72, 43};
  uint32_t h = 0;
  for (int t = 0; t < 90; ++t) {
    if (t % 10 == 0) c.noteOn(0, tune[(t / 10) % 8], 70 + t % 50), c.noteOn(1, tune[(t / 10 + 3) % 8], 100);
    if (t % 10 == 6) c.noteOff(0, tune[(t / 10) % 8]);
    c.tick();
    h = h * 31u + c.picture().checksum();
  }
  return h;
}

static void determinism() {
  uint32_t a = run(7, 60), b = run(7, 60), c = run(8, 60);
  CHECK(a == b, "the same seed, the same frames: %08x %08x", a, b);
  CHECK(a != c, "another seed, other frames");
  // The golden: 60 frames of seed 7. A change here changes every picture; say why in the commit.
  const uint32_t GOLDEN = 0x462e3080u;
  CHECK(a == GOLDEN, "the golden checksum: %08x", a);
  const uint32_t API_GOLDEN = 0x9bdf61d4u;  // also in tests/vse88.test.mjs
  uint32_t api = apiRun();
  CHECK(api == API_GOLDEN, "the API scenario's checksum: %08x", api);
}

static void vram() {
  CHECK(Chip::vramUsed() <= VRAM_BYTES, "video RAM: %u of %u", Chip::vramUsed(), VRAM_BYTES);
}

int main() {
  blends();
  envelope();
  keyOver();
  budget();
  pitch();
  determinism();
  vram();
  if (fails) {
    std::printf("vse88: %d failures\n", fails);
    return EXIT_FAILURE;
  }
  std::printf("vse88: ok (video RAM %u of %u bytes)\n", Chip::vramUsed(), VRAM_BYTES);
  return EXIT_SUCCESS;
}
