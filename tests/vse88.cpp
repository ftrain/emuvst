// The VSE-88's first pass (docs/STELLATE88.md section 43): blends, the envelope, KEY-OVER, the budget dropping the frame
// rate (never the frame), determinism from a seed and a frame checksum as a golden, video RAM.
#include "../src/vse88/Vse88.h"

#include <cstdio>
#include <memory>
#include <cstdlib>
#include <string>
#include <vector>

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

static uint32_t secondRun();
static uint32_t broadcastRun();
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
  uint32_t two = secondRun();
  CHECK(two == secondRun(), "the second pass, the same each time");
  const uint32_t SECOND_GOLDEN = 0x54f79080u;  // also in tests/vse88.test.mjs
  CHECK(two == SECOND_GOLDEN, "the second pass's golden: %08x", two);
  uint32_t three = broadcastRun();
  CHECK(three == broadcastRun(), "the broadcast look, the same each time");
  const uint32_t BROADCAST_GOLDEN = 0x93004b00u;  // also in tests/vse88.test.mjs
  CHECK(three == BROADCAST_GOLDEN, "the broadcast look's golden: %08x", three);
}

// The generators after the first three (43.8): each draws, from its seed, the same each time; a note changes it.
static void generators() {
  for (Gen g : {Gen::TUNNEL, Gen::STARS, Gen::NOISE, Gen::CUBE, Gen::GRID, Gen::SWOOP, Gen::GLOBE, Gen::FLARE, Gen::LASER}) {
    Frame a, b, n, later;
    generate(g, 5, 64, 20, a);
    generate(g, 5, 64, 20, b);
    generate(g, 5, 64, 20, n, 64);
    generate(g, 5, 64, 60, later);
    int lit = 0;
    for (uint8_t v : a.px) lit += v != 0;
    CHECK(a.px == b.px && a.pal == b.pal, "the same each time (gen %d)", int(g));
    CHECK(lit > 200, "draws something (gen %d): %d", int(g), lit);
    CHECK(a.px != n.px || a.pal != n.pal, "a note changes it (gen %d)", int(g));
    CHECK(a.px != later.px, "it moves (gen %d)", int(g));
  }
  Frame w, w2, none;
  words("STELLATE", 3, 64, 10, w);
  words("STELLATE", 3, 64, 10, w2, 67);
  words("", 3, 64, 10, none);
  int face = 0, under = 0;
  for (uint8_t v : w.px) face += v >= 64, under += v >= 1 && v < 64;
  CHECK(face > 2000 && under > 300, "WORDS: a face and what is under it: %d %d", face, under);
  {  // every font in every look: something drawn, and each different
    std::vector<uint32_t> seen;
    for (int font = 0; font < FONTS; ++font)
      for (int look = 0; look < LOOKS; ++look) {
        Frame k;
        words("Stellate/88", 3, 64, 10, k, -1, font, look);
        int lit = 0;
        uint32_t h = 2166136261u;
        for (uint8_t v : k.px) lit += v >= 64, h = (h ^ v) * 16777619u;
        for (Rgb12 v : k.pal) h = (h ^ v) * 16777619u;
        CHECK(lit > 1500, "WORDS font %d look %d draws its face: %d", font, look, lit);
        for (uint32_t o : seen) CHECK(o != h, "WORDS font %d look %d differs from the others", font, look);
        seen.push_back(h);
      }
  }
  CHECK(w.pal != w2.pal, "WORDS: a note recolours it");
  bool empty = true;
  for (uint8_t v : none.px) empty &= v == 0;
  CHECK(empty, "WORDS with nothing to say: nothing");
  CHECK(glyphRow('A', 0) == 0x0E && glyphRow('a', 3) == 0x1F && glyphRow('~', 2) == 0, "the letters");
}

static void wipes() {
  for (int w = 0; w < WIPES; ++w) {
    int lo = 255, hi = 0;
    for (int y = 0; y < H; y += 3)
      for (int x = 0; x < W; x += 3) {
        int v = wipeAt(w, x, y);
        CHECK(v >= 0 && v <= 255, "wipe %d in range at %d,%d: %d", w, x, y, v);
        lo = v < lo ? v : lo, hi = v > hi ? v : hi;
      }
    CHECK(hi - lo > 120, "wipe %d ramps: %d..%d", w, lo, hi);
  }
  // a channel wiping in: none of it at 0, all of it at 256, half the screen halfway across (left to right)
  Chip c;
  c.ch[0] = plasma(2, Blend::ADD);
  c.ch[0].wipe = 0, c.ch[0].wipePos = 0;
  c.tick();
  bool black = true;
  for (Rgb15 v : c.picture().px) black &= v == 0;
  CHECK(black, "a wipe at 0 shows nothing");
  Chip whole;
  whole.ch[0] = plasma(2, Blend::ADD);
  c.ch[0].wipePos = 256;
  Picture a, b;
  c.render(5, a), whole.render(5, b);
  CHECK(a.px == b.px, "a wipe at 256 shows it all");
  c.ch[0].wipePos = 128;
  c.render(5, a);
  CHECK(a.px[size_t(100 * W + 10)] == b.px[size_t(100 * W + 10)] && a.px[size_t(100 * W + 300)] == 0, "halfway: the left shown, the right not");
  CHECK(c.frameCost() == whole.frameCost() + uint32_t(PIXELS), "a wipe costs a cycle a pixel");
}

// The pattern generator (43.9): hundreds of wipes, each named once, each a ramp over the screen; soft, bordered, turned.
static void patterns() {
  int n = wipeCount();
  CHECK(n >= 300, "hundreds of wipes: %d", n);
  std::vector<std::string> names;
  for (int id = 0; id < n; ++id) {
    std::string nm = wipeName(id);
    CHECK(!nm.empty() && nm.size() <= 14, "wipe %d named, short: '%s'", id, nm.c_str());
    for (auto &o : names) CHECK(o != nm, "wipe %d's name is its own: %s", id, nm.c_str());
    names.push_back(nm);
    CHECK(wipeFamily(id) >= 0 && wipeFamily(id) < wipeFamilies(), "wipe %d has a family", id);
    int lo = 255, hi = 0, under = 0;
    for (int y = 0; y < H; y += 4)
      for (int x = 0; x < W; x += 4) {
        int v = wipeRamp(id, x, y);
        CHECK(v >= 0 && v <= 255, "wipe %d in range: %d", id, v);
        lo = v < lo ? v : lo, hi = v > hi ? v : hi, under += v < 128;
      }
    CHECK(lo < 64 && hi > 215, "wipe %d (%s) runs the whole ramp: %d..%d", id, nm.c_str(), lo, hi);
    CHECK(under > 0 && under < 4000, "wipe %d (%s) is part way at half: %d of 4000", id, nm.c_str(), under);
  }
  CHECK(wipeRamp(0, 5, 5) == wipeAt(0, 5, 5), "the first 32 are the classic ramps");
  // on a channel: hard, soft, a border, turned round
  Chip c;
  c.ch[0] = plasma(2, Blend::ADD);
  c.ch[0].wipe = 40, c.ch[0].wipePos = 128;  // a LINEAR wipe
  Picture hard, soft, bord, rev;
  c.render(3, hard);
  c.ch[0].wipeSoft = 48;
  c.render(3, soft);
  int partial = 0;
  for (int i = 0; i < PIXELS; ++i) partial += soft.px[size_t(i)] != hard.px[size_t(i)];
  CHECK(partial > 1000, "a soft edge blends a band: %d", partial);
  c.ch[0].wipeSoft = 0, c.ch[0].wipeBorder = 12, c.ch[0].wipeBorderCol = 0xF80;
  c.render(3, bord);
  int bordered = 0;
  for (Rgb15 v : bord.px) bordered += v == widen(0xF80);
  CHECK(bordered > 500 && bordered < 20000, "a border along the edge: %d", bordered);
  c.ch[0].wipeBorder = 0, c.ch[0].wipeRev = true;
  c.render(3, rev);
  int flipped = 0;
  for (int i = 0; i < PIXELS; ++i) flipped += (rev.px[size_t(i)] == 0) != (hard.px[size_t(i)] == 0);
  CHECK(flipped > PIXELS / 2, "turned round: the other side shows: %d", flipped);
  c.ch[0].wipeRev = false, c.ch[0].wipeSoft = 30;
  c.ch[0].wipePos = 256;
  Picture all, whole;
  c.render(3, all);
  Chip w;
  w.ch[0] = plasma(2, Blend::ADD);
  w.render(3, whole);
  CHECK(all.px == whole.px, "a soft wipe at 256 shows it all");
}

static void master() {
  Chip c;
  c.ch[0].gen = Gen::CUBE, c.ch[0].fader = 255, c.ch[0].seed = 4;
  Chip plain = c;
  c.master.trails = 230;
  for (int i = 0; i < 8; ++i) c.tick(), plain.tick();
  int litT = 0, litP = 0;
  for (Rgb15 v : c.picture().px) litT += v != 0;
  for (Rgb15 v : plain.picture().px) litP += v != 0;
  CHECK(litT > litP * 2, "TRAILS: the cube leaves its trail: %d over %d", litT, litP);
  CHECK(c.frameCost() == plain.frameCost() + uint32_t(PIXELS), "TRAILS costs a cycle a pixel");
  Chip s;
  s.master.strobe = 4;
  s.tick();
  CHECK(s.picture().px[0] == rgb15(24, 24, 24), "STROBE: a flash on its frame: %04x", s.picture().px[0]);
  s.tick();
  CHECK(s.picture().px[0] == 0, "and dark between");
  Chip sc;
  sc.ch[0] = plasma(3, Blend::ADD);
  Chip ref = sc;
  sc.master.scan = 255;
  sc.tick(), ref.tick();
  CHECK(sc.picture().px[size_t(W + 5)] == 0 && sc.picture().px[5] == ref.picture().px[5], "SCANLINES: the odd lines dark, the even as they were");
  Chip e;
  e.ch[0].gen = Gen::STARS, e.ch[0].fader = 255;
  Chip eref = e;
  e.master.echo = 6, e.master.echoMix = 255;
  for (int i = 0; i < 9; ++i) e.tick(), eref.tick();
  int litE = 0, litR = 0;
  for (Rgb15 v : e.picture().px) litE += v != 0;
  for (Rgb15 v : eref.picture().px) litR += v != 0;
  CHECK(litE > litR, "FRAME ECHO: the held frame shows through: %d over %d", litE, litR);
}

static void title() {
  Chip c;
  c.title.line1 = "HELLO WORLD", c.title.line2 = "NEXT LINE", c.title.sung = 5, c.title.frac = 128, c.title.dots = 3;
  c.tick();
  int sung = 0, white = 0, grey = 0, dots = 0;
  for (Rgb15 v : c.picture().px)
    sung += v == rgb15(4, 26, 31), white += v == rgb15(31, 31, 31), grey += v == rgb15(22, 22, 24), dots += v == rgb15(31, 22, 0);
  CHECK(sung > 100 && white > 100 && grey > 100 && dots == 48, "the sung, the waiting, the next line, three dots: %d %d %d %d", sung, white, grey, dots);
  Chip later = c;
  later.title.sung = 11;
  later.tick();
  int sung2 = 0, white2 = 0;
  for (Rgb15 v : later.picture().px) sung2 += v == rgb15(4, 26, 31), white2 += v == rgb15(31, 31, 31);
  CHECK(sung2 > sung && white2 == 0, "the line sung whole: %d, none left white: %d", sung2, white2);
  // the pitch bars: a note passed (gold), one under the line (lit), one to come (blue), higher ones higher
  Chip p;
  p.title.bars = {{-6 * 16, 4 * 16, 60}, {0, 4 * 16, 64}, {6 * 16, 4 * 16, 67}};
  p.tick();
  auto rowOf = [&](Rgb15 col) { for (int y = 0; y < H; ++y) for (int x = 0; x < W; ++x) if (p.picture().px[size_t(y * W + x)] == col) return y; return -1; };
  int gold = rowOf(rgb15(31, 24, 4)), lit = rowOf(rgb15(18, 30, 31)), blue = rowOf(rgb15(6, 18, 30));
  CHECK(gold > lit && lit > blue && blue > 0, "the pitch bars by pitch, passed, under the line, to come: %d %d %d", gold, lit, blue);
  CHECK(p.frameCost() > 2 * 36 * W, "the pitch bars' band costs");
}

// The crawl (43.12): the band at the bottom, the text coming in from the right and moving left, round again once gone
static void crawl() {
  Chip c;
  Picture before;
  c.render(0, before);
  c.crawl.text = "COMMUNITY NOTICES", c.crawl.speed = 32;
  auto fgAt = [&](int t, int &minX) {
    Picture p; c.render(t, p); int n = 0; minX = W;
    for (int y = Crawl::y0() + 1; y < Crawl::y1(); ++y) for (int x = 0; x < W; ++x) if (p.px[size_t(y * W + x)] == widen(c.crawl.fg)) ++n, minX = std::min(minX, x);
    return n;
  };
  int x0 = 0, x1 = 0, x2 = 0;
  CHECK(fgAt(0, x0) == 0, "at its start the text is just off the right edge");
  int n1 = fgAt(60, x1), n2 = fgAt(90, x2);
  CHECK(n1 > 20 && x1 < W && x2 < x1, "it comes in and moves left: %d letters' dots at %d, then at %d", n1, x1, x2);
  CHECK(n2 >= n1, "more of it in view as it comes: %d %d", n1, n2);
  const int run = (W + int(c.crawl.text.size()) * 6 + 40) * 16 / c.crawl.speed;
  int xr = 0; fgAt(60 + run, xr);
  CHECK(xr == x1, "round again once it has gone by: %d %d", x1, xr);
  Picture p; c.render(60, p);
  bool aboveSame = true;
  for (int i = 0; i < Crawl::y0() * W; ++i) aboveSame = aboveSame && p.px[size_t(i)] == before.px[size_t(i)];
  CHECK(aboveSame, "nothing above the band touched");
  CHECK(c.frameCost() >= 2u * (Crawl::y1() - Crawl::y0()) * W, "the band costs");
  c.crawl.text.clear();
  Picture off; c.render(60, off);
  CHECK(off.checksum() == before.checksum(), "no text: no band");
}

static void cart() {
  // TYPE CARTRIDGE 1 (43.13): each face its own letters; out of the slot, a cartridge face is drawn as SANS
  uint32_t all = 2166136261u;
  for (int k = 0; k < CART_FACES; ++k) {
    Frame f, sans;
    words("Stellate/88", 3, 64, 10, f, -1, CART_FIRST + k, 3);
    words("Stellate/88", 3, 64, 10, sans, -1, 0, 3);
    int lit = 0;
    for (int i = 0; i < PIXELS; ++i) { uint8_t v = f.px[size_t(i)]; lit += v >= 64, all = (all ^ v) * 16777619u; }  // (the picture's pixels: the frame is laid out for WIDE)
    CHECK(lit > 1500 && f.px != sans.px, "cartridge face %d draws, not as SANS: %d", k, lit);
  }
  const uint32_t CART_GOLDEN = 0x40d34088u;
  CHECK(all == CART_GOLDEN, "the cartridge's golden: %08x", all);
  Chip c;
  c.ch[1].gen = Gen::WORDS, c.ch[1].text = "NEWS AT 11", c.ch[1].fader = 255, c.ch[1].blend = Blend::KEY;
  Picture sans, in, out;
  c.ch[1].font = 0; c.render(0, sans);
  c.ch[1].font = CART_FIRST; c.render(0, in);
  c.cart = false; c.render(0, out);
  CHECK(in.checksum() != sans.checksum(), "the cartridge in: its face");
  CHECK(out.checksum() == sans.checksum(), "the cartridge out: SANS");
}

static void clips() {
  Chip c;
  Clip &k = c.clips[2];
  k.pal[1] = 0xF00, k.pal[2] = 0x0F0, k.pal[3] = 0x00F, k.pal[4] = 0xFFF;
  for (int f = 0; f < 4; ++f) k.frames.push_back(std::vector<uint8_t>(size_t(PIXELS), uint8_t(f + 1)));
  c.ch[0].gen = Gen::CLIP, c.ch[0].clip = 2, c.ch[0].fader = 255, c.ch[0].speed = 64;
  auto at = [&](int t) { Picture p; c.render(t, p); return p.px[0]; };
  const Rgb15 R = widen(0xF00), G = widen(0x0F0), B = widen(0x00F), Wt = widen(0xFFF);
  CHECK(at(0) == R && at(1) == G && at(3) == Wt && at(4) == R && at(5) == G, "a clip loops whole, a frame a period");
  c.ch[0].loopA = 1, c.ch[0].loopB = 3;
  CHECK(at(2) == B && at(3) == G && at(4) == B && at(5) == G, "through, then its loop 1..3");
  c.ch[0].pingpong = true;
  CHECK(at(3) == B && at(4) == G && at(5) == G && at(6) == B, "back and forth");
  c.ch[0].loopA = 0, c.ch[0].loopB = 0, c.ch[0].pingpong = false, c.ch[0].speed = 32;
  CHECK(at(0) == R && at(1) == R && at(2) == G, "half speed");
  c.ch[0].speed = 64;
  for (int i = 0; i < 6; ++i) c.tick();
  c.noteOn(0, 60, 100);
  c.tick();
  CHECK(c.picture().px[0] == R, "a note starts it again from its first frame");
  c.ch[0].clip = 3;
  c.tick();
  CHECK(c.picture().px[0] == 0, "an empty slot: black");
}

static void level() {
  Chip c;
  c.ch[0] = plasma(1, Blend::ADD);
  c.ch[0].level = 128;
  CHECK(c.ch[0].opacity() == 128, "LEVEL scales the opacity: %d", c.ch[0].opacity());
  c.ch[0].level = 0;
  CHECK(c.frameCost() == 0, "a silent track's channel costs nothing");
}

// Everything at once, for a golden of the second pass: WORDS, a wipe, a clip, the master, the title.
static uint32_t secondRun() {
  Chip c;
  c.ch[0].gen = Gen::TUNNEL, c.ch[0].seed = 3, c.ch[0].fader = 255;
  c.ch[1].gen = Gen::WORDS, c.ch[1].text = "VSE-88", c.ch[1].fader = 255, c.ch[1].blend = Blend::KEY;
  c.ch[2].gen = Gen::STARS, c.ch[2].fader = 200, c.ch[2].blend = Blend::SCREEN, c.ch[2].wipe = 8;
  c.ch[3].gen = Gen::CUBE, c.ch[3].fader = 255, c.ch[3].level = 180;
  c.master.trails = 120, c.master.scan = 64, c.master.echo = 10, c.master.echoMix = 90;
  c.title.line1 = "ONE MACHINE", c.title.line2 = "TWO CHIPS";
  uint32_t h = 0;
  for (int t = 0; t < 60; ++t) {
    c.ch[2].wipePos = t * 5;
    c.title.sung = t / 5, c.title.frac = (t % 5) * 51;
    if (t % 12 == 0) c.noteOn(1, 60 + t / 12, 100), c.noteOn(3, 48 + t / 6, 100);
    c.tick();
    h = h * 31u + c.picture().checksum();
  }
  return h;
}

// The broadcast look (43.10): a GRID floor, airbrushed WIDE type, SWOOPs and a FLARE, the title in SANS.
static uint32_t broadcastRun() {
  Chip c;
  c.ch[0].gen = Gen::GRID, c.ch[0].seed = 1, c.ch[0].fader = 255;
  c.ch[1].gen = Gen::WORDS, c.ch[1].text = "Stellate/88", c.ch[1].font = 1, c.ch[1].look = 1, c.ch[1].fader = 255, c.ch[1].blend = Blend::KEY;
  c.ch[2].gen = Gen::SWOOP, c.ch[2].seed = 7, c.ch[2].fader = 200, c.ch[2].blend = Blend::SCREEN;
  c.ch[3].gen = Gen::FLARE, c.ch[3].seed = 3, c.ch[3].fader = 140;
  c.title.line1 = "Down by the river", c.title.line2 = "where the water runs";
  uint32_t h = 0;
  for (int t = 0; t < 30; ++t) {
    c.title.sung = t / 3, c.title.frac = (t % 3) * 85;
    if (t % 10 == 0) c.noteOn(0, 50 + t / 10, 100), c.noteOn(1, 62 + t / 10, 100);
    c.tick();
    h = h * 31u + c.picture().checksum();
  }
  return h;
}

static void vram() {
  CHECK(Chip::vramUsed() <= VRAM_BYTES, "video RAM: %u of %u", Chip::vramUsed(), VRAM_BYTES);
}

// WIDE (43.16): 384 x 216; every source drawn at it, a clip filled to it, the title and the crawl at its foot, STUTTER
// off (its buffer the picture's), within the video RAM; and back to 320 x 200 with every golden as it was
static void wide() {
  uint32_t before = broadcastRun();
  setWide(true);
  CHECK(W == 384 && H == 216 && PIXELS == 384 * 216, "WIDE: 384 x 216");
  CHECK(Chip::vramUsed() <= VRAM_BYTES, "WIDE fits the video RAM: %u of %u", Chip::vramUsed(), VRAM_BYTES);
  auto cp = std::make_unique<Chip>(30);  // (on the heap: a WIDE chip is too big for the stack beside another)
  Chip &c = *cp;
  for (int g = 0; g < GENS; ++g) {
    c.ch[0].gen = Gen(g); c.ch[0].fader = 255; c.ch[0].text = "WIDE/SCREEN"; c.ch[0].clip = 0;
    if (g == int(Gen::CLIP)) { c.clips[0].frames.assign(1, std::vector<uint8_t>(size_t(CLIP_PIXELS), 1)); c.clips[0].pal[1] = 0xF00; }
    c.tick();
    int lit = 0, right = 0;
    for (int y = 0; y < H; ++y) for (int x = 0; x < W; ++x) if (c.picture().px[size_t(y * W + x)]) { ++lit; if (x >= 320) ++right; }
    if (g != int(Gen::WORDS)) CHECK(lit > 0, "WIDE: source %d draws", g);
    if (g == int(Gen::BARS) || g == int(Gen::PLASMA) || g == int(Gen::NOISE) || g == int(Gen::CLIP)) CHECK(right > 0, "WIDE: source %d reaches past x 320", g);
  }
  c.crawl.text = "WIDE"; c.title.line1 = "SING"; c.master.echo = 4; c.tick();
  CHECK(c.picture().px[size_t((H - 1) * W + 5)] != 0, "WIDE: the crawl at its foot");
  setWide(false);
  CHECK(W == 320 && H == 200, "back to 320 x 200");
  CHECK(broadcastRun() == before, "and every frame as it was");
}

int main() {
  blends();
  envelope();
  keyOver();
  budget();
  pitch();
  generators();
  wipes();
  patterns();
  master();
  title();
  crawl();
  cart();
  clips();
  level();
  determinism();
  vram();
  wide();
  if (fails) {
    std::printf("vse88: %d failures\n", fails);
    return EXIT_FAILURE;
  }
  std::printf("vse88: ok (video RAM %u of %u bytes)\n", Chip::vramUsed(), VRAM_BYTES);
  return EXIT_SUCCESS;
}
