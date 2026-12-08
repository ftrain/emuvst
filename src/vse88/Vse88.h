// The VSE-88: the STELLATE 88's video chip (docs/STELLATE88.md section 43). Four indexed channels from a 4,096-colour
// palette, mixed in 15-bit RGB at 320x200, with a budget in cycles that drops the frame rate, never the frame.
// Integer only, so a frame is the same everywhere and its checksum is a golden. Not linked by the audio engine.
#pragma once
#include <array>
#include <cstdint>
#include <vector>

namespace vse88 {

constexpr int W = 320, H = 200, PIXELS = W * H;
constexpr int CHANNELS = 4;
constexpr uint32_t VRAM_BYTES = 512 * 1024;
constexpr uint32_t CLOCK_HZ = 15360000;  // 512,000 cycles a frame at 30 fps: 8 a pixel (43.1, a first guess)

// ---- colour -------------------------------------------------------------------------------------------------------
// A palette entry is 12-bit RGB (0x0RGB, 4 bits a gun): 4,096 colours. The mix is 15-bit RGB (0RRRRRGGGGGBBBBB).
using Rgb12 = uint16_t;
using Rgb15 = uint16_t;

constexpr int gun4to5(int c4) { return (c4 << 1) | (c4 >> 3); }  // 0 -> 0, 15 -> 31
constexpr Rgb15 rgb15(int r, int g, int b) { return Rgb15((r << 10) | (g << 5) | b); }
constexpr int r15(Rgb15 c) { return (c >> 10) & 31; }
constexpr int g15(Rgb15 c) { return (c >> 5) & 31; }
constexpr int b15(Rgb15 c) { return c & 31; }
constexpr Rgb15 widen(Rgb12 c) { return rgb15(gun4to5((c >> 8) & 15), gun4to5((c >> 4) & 15), gun4to5(c & 15)); }

// ---- a frame: indexed pixels and their palette ---------------------------------------------------------------------
struct Frame {
  std::array<uint8_t, PIXELS> px{};
  std::array<Rgb12, 256> pal{};
  uint8_t at(int x, int y) const { return px[size_t(y * W + x)]; }
};

// The mixed picture: 15-bit RGB, one word a pixel.
struct Picture {
  std::array<Rgb15, PIXELS> px{};
  uint32_t checksum() const;  // FNV-1a over the pixels
};

// ---- blends (43.2) ------------------------------------------------------------------------------------------------
enum class Blend : uint8_t { ADD, MULTIPLY, SCREEN, DIFFERENCE, KEY };
// One gun, 0..31.
int blendGun(Blend b, int dst, int src);
// A whole colour: the blend, then the opacity (0: dst untouched; 255: the blend whole).
Rgb15 blendPixel(Blend b, Rgb15 dst, Rgb15 src, int opacity);

// ---- generators: the chip's oscillators ----------------------------------------------------------------------------
enum class Gen : uint8_t { BARS, PLASMA, CYCLE };
int sin8(int phase);  // an integer sine: phase 0..255 a turn, -127..127
// Draws `f` at frame number `t` (the song's time in frame periods) from the seed; speed 0..255 (64 is 1x). `note` is
// the channel's last pitch (0..127; -1: none): its pitch class turns the colours, its octave sets the scale.
void generate(Gen g, uint32_t seed, int speed, int t, Frame &f, int note = -1);

// ---- the opacity envelope: an ADSR on notes, counted in frame periods ---------------------------------------------
struct Adsr {
  bool on = false;
  int a = 0, d = 0, s = 255, r = 0;  // frames, frames, 0..255, frames
};
class Envelope {
 public:
  void noteOn(int velocity);  // 1..127: the peak
  void noteOff();
  void tick(const Adsr &p);   // one frame period
  int level() const { return level_ >> 8; }  // 0..255
 private:
  enum Stage : uint8_t { IDLE, ATTACK, DECAY, SUSTAIN, RELEASE } stage_ = IDLE;
  int level_ = 0;  // 0..255 << 8
  int peak_ = 0;   // 0..255 << 8
  int from_ = 0;   // where the attack or the release started
  int n_ = 0;      // frames into the stage
};

// ---- a channel: a video voice --------------------------------------------------------------------------------------
struct Channel {
  Gen gen = Gen::BARS;
  uint32_t seed = 1;
  int speed = 64;
  int fader = 0;          // 0..255 (a new chip is black)
  Blend blend = Blend::ADD;
  bool mute = false, solo = false;
  Adsr env;
  int x = 0, y = 0;       // the frame's centre moved from the screen's
  int zoom = 256;         // 8.8 about the frame's centre: 256 is 1:1
  Envelope envelope;
  int note = -1;          // the newest held note's pitch, kept after the release (-1: none yet)
  std::vector<int> held;  // the notes held, oldest first (at most 16)
  Frame frame;
  int opacity() const { return env.on ? fader * envelope.level() / 255 : fader; }
};

// ---- the budget (43.1) --------------------------------------------------------------------------------------------
int genCost(Gen g);      // cycles a pixel
int blendCost(Blend b);  // cycles a pixel (palettes load in the vertical blank, free)

// ---- the chip -----------------------------------------------------------------------------------------------------
class Chip {
 public:
  explicit Chip(int fps = 30);
  std::array<Channel, CHANNELS> ch;

  uint32_t budget() const { return CLOCK_HZ / uint32_t(fps_); }
  // What the next frame would cost, as the chip counts it: the channels that will be drawn, the pixels each covers.
  uint32_t frameCost() const;
  // One frame period (1/fps s). Advances the envelopes; draws a new frame if the chip is free, else holds the last.
  // Returns true if a new frame was drawn.
  bool tick();
  // A note from the VID bus: its pitch to the channel's generator, its velocity to the envelope.
  void noteOn(int channel, int pitch, int velocity);
  void noteOff(int channel, int pitch);
  // Draws the frame at frame period t into out, as tick() does (the channels' frames are its scratch).
  void render(int t, Picture &out);
  const Picture &picture() const { return pic_; }
  int frameNo() const { return t_; }           // frame periods elapsed
  uint32_t framesDrawn() const { return drawn_; }
  uint32_t lastCost() const { return lastCost_; }  // the meter: lastCost() / budget()

  // Video RAM as the chip lays it out (43.1): four channel frames, the master's two, the title layer, palettes, tables.
  static uint32_t vramUsed();

 private:
  bool audible(int i) const;
  int fps_;
  int t_ = 0;
  uint32_t drawn_ = 0, lastCost_ = 0;
  uint64_t debt_ = 0;  // cycles still owed by the frame in hand
  Picture pic_;
};

}  // namespace vse88
