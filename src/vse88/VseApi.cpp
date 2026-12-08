// The VSE-88's C API, for its WebAssembly module (wasm/build_vse88.sh -> ui/vse88.js + ui/vse88.wasm) and for tests.
// One chip. The screen sets the channels' parameters by number, sends notes, ticks once a frame period and reads the
// picture as RGBA for a canvas (docs/STELLATE88.md 43.7).
#include "Vse88.h"

#include <memory>

#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define VSE_API extern "C" EMSCRIPTEN_KEEPALIVE
#else
#define VSE_API extern "C"
#endif

namespace {
std::unique_ptr<vse88::Chip> chip;
uint8_t rgba[vse88::PIXELS * 4];
vse88::Chip &the() {
  if (!chip) chip = std::make_unique<vse88::Chip>(30);
  return *chip;
}
}  // namespace

// The channel's parameters, by number (the screen's ui/os/vid.js keeps the same list).
enum VseParam {
  P_GEN, P_SEED, P_SPEED, P_FADER, P_BLEND, P_MUTE, P_SOLO, P_ENV_ON, P_A, P_D, P_S, P_R, P_X, P_Y, P_ZOOM, P_COUNT
};

VSE_API void vse_init(int fps) { chip = std::make_unique<vse88::Chip>(fps); }

VSE_API void vse_set(int ch, int param, int v) {
  if (ch < 0 || ch >= vse88::CHANNELS) return;
  vse88::Channel &c = the().ch[size_t(ch)];
  auto clamp = [](int x, int lo, int hi) { return x < lo ? lo : x > hi ? hi : x; };
  switch (param) {
    case P_GEN: c.gen = vse88::Gen(clamp(v, 0, 2)); break;
    case P_SEED: c.seed = uint32_t(v); break;
    case P_SPEED: c.speed = clamp(v, 0, 255); break;
    case P_FADER: c.fader = clamp(v, 0, 255); break;
    case P_BLEND: c.blend = vse88::Blend(clamp(v, 0, 4)); break;
    case P_MUTE: c.mute = v != 0; break;
    case P_SOLO: c.solo = v != 0; break;
    case P_ENV_ON: c.env.on = v != 0; break;
    case P_A: c.env.a = clamp(v, 0, 300); break;
    case P_D: c.env.d = clamp(v, 0, 300); break;
    case P_S: c.env.s = clamp(v, 0, 255); break;
    case P_R: c.env.r = clamp(v, 0, 300); break;
    case P_X: c.x = clamp(v, -640, 640); break;
    case P_Y: c.y = clamp(v, -400, 400); break;
    case P_ZOOM: c.zoom = clamp(v, 32, 2048); break;
    default: break;
  }
}

VSE_API void vse_note_on(int ch, int pitch, int vel) { if (ch >= 0 && ch < vse88::CHANNELS) the().noteOn(ch, pitch, vel); }
VSE_API void vse_note_off(int ch, int pitch) { if (ch >= 0 && ch < vse88::CHANNELS) the().noteOff(ch, pitch); }
// Every channel's notes let go (the transport stopped).
VSE_API void vse_all_off() {
  for (int i = 0; i < vse88::CHANNELS; ++i) {
    vse88::Channel &c = the().ch[size_t(i)];
    c.held.clear();
    c.envelope.noteOff();
  }
}

// One frame period: 1 if a new frame was drawn.
VSE_API int vse_tick() { return the().tick() ? 1 : 0; }
VSE_API unsigned vse_cost() { return the().lastCost(); }
VSE_API unsigned vse_next_cost() { return the().frameCost(); }
VSE_API unsigned vse_budget() { return the().budget(); }
VSE_API unsigned vse_frames_drawn() { return the().framesDrawn(); }
VSE_API int vse_frame_no() { return the().frameNo(); }
VSE_API unsigned vse_checksum() { return the().picture().checksum(); }
VSE_API int vse_opacity(int ch) { return ch >= 0 && ch < vse88::CHANNELS ? the().ch[size_t(ch)].opacity() : 0; }
VSE_API int vse_note(int ch) { return ch >= 0 && ch < vse88::CHANNELS ? the().ch[size_t(ch)].note : -1; }
VSE_API unsigned vse_vram() { return vse88::Chip::vramUsed(); }

// The picture as RGBA bytes (320 x 200 x 4), each 5-bit gun widened to 8 bits.
VSE_API uint8_t *vse_rgba() {
  const auto &px = the().picture().px;
  for (int i = 0; i < vse88::PIXELS; ++i) {
    vse88::Rgb15 c = px[size_t(i)];
    int r = vse88::r15(c), g = vse88::g15(c), b = vse88::b15(c);
    rgba[i * 4 + 0] = uint8_t((r << 3) | (r >> 2));
    rgba[i * 4 + 1] = uint8_t((g << 3) | (g >> 2));
    rgba[i * 4 + 2] = uint8_t((b << 3) | (b >> 2));
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}
