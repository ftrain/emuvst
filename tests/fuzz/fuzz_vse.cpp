// fuzz_vse: the VSE-88's C API (src/vse88/VseApi.cpp) as the screen drives it, with any numbers: each input a run of
// calls (an opcode byte, then its arguments as 16-bit words), a few frames drawn among them. The chip is made fresh
// for each input. Under ASan and UBSan (tests/fuzz/fuzz.cmake).
#include <cstddef>
#include <cstdint>
#include <cstring>

extern "C" {
void vse_init(int fps);
void vse_set(int ch, int param, int v);
void vse_master(int param, int v);
char *vse_buf();
void vse_text(int ch, int n);
void vse_title(int n1, int n2, int sung, int frac, int dots);
int vse_clip_alloc(int slot, int frames);
uint8_t *vse_clip_frame(int slot, int i);
uint16_t *vse_clip_pal(int slot);
void vse_clip_cycle_clear(int slot);
void vse_clip_cycle_add(int slot, int lo, int hi, int rate, int beat, int rev, int on);
int vse_clip_cycles(int slot);
void vse_pitch_clear();
void vse_pitch_add(int start, int len, int note);
int vse_wipe_count();
int vse_wipe_name(int id);
int vse_wipe_family(int id);
int vse_wipe_family_name(int f);
uint8_t *vse_wipe_icon(int id, int w, int h);
void vse_note_on(int ch, int pitch, int vel);
void vse_note_off(int ch, int pitch);
void vse_all_off();
int vse_tick();
uint8_t *vse_rgba();
}

namespace {
struct Reader {
  const uint8_t *p; size_t n;
  bool more() const { return n > 0; }
  int byte() { if (!n) return 0; --n; return *p++; }
  int word() { const int lo = byte(), hi = byte(); return int(int16_t(uint16_t(lo | (hi << 8)))); }
  int small() { return byte() % 8 - 2; } // (a channel or a slot, a little out of range either side)
};
}

extern "C" int LLVMFuzzerTestOneInput(const uint8_t *data, size_t size) {
  Reader r{data, size};
  vse_init(r.byte() & 1 ? 25 : 30);
  int ticks = 0;
  for (int calls = 0; r.more() && calls < 400; ++calls) {
    switch (r.byte() % 18) {
      case 0: { const int ch = r.small(), p = r.byte() % 48, v = r.word(); vse_set(ch, p, v); break; }
      case 1: { const int p = r.byte() % 8, v = r.word(); vse_master(p, v); break; }
      case 2: { const int ch = r.small(), n = r.word(); char *b = vse_buf(); for (int i = 0; i < 255; ++i) b[i] = char(r.byte()); vse_text(ch, n); break; }
      case 3: { const int n1 = r.word(), n2 = r.word(), sung = r.word(), frac = r.word(), dots = r.word(); vse_title(n1, n2, sung, frac, dots); break; }
      case 4: { const int slot = r.small(), frames = r.byte() % 6; vse_clip_alloc(slot, frames); break; }
      case 5: { const int slot = r.small(), i = r.small(); if (uint8_t *f = vse_clip_frame(slot, i)) std::memset(f, r.byte(), 320 * 200); break; }
      case 6: { if (uint16_t *pal = vse_clip_pal(r.small())) for (int i = 0; i < 256; ++i) pal[i] = uint16_t(r.word()); break; }
      case 7: vse_pitch_clear(); break;
      case 8: { const int s = r.word(), l = r.word(), n = r.word(); vse_pitch_add(s, l, n); break; }
      case 9: { const int id = r.word(); vse_wipe_name(id); vse_wipe_family(id); vse_wipe_icon(id, r.word(), r.word()); break; }
      case 10: vse_wipe_family_name(r.word()); break;
      case 11: { const int ch = r.small(), p = r.word(), v = r.word(); vse_note_on(ch, p, v); break; }
      case 12: { const int ch = r.small(), p = r.word(); vse_note_off(ch, p); break; }
      case 13: vse_all_off(); break;
      case 14: { const int slot = r.small(); vse_clip_cycle_clear(slot); vse_clip_cycles(slot); break; }
      case 15: { const int slot = r.small(), lo = r.word(), hi = r.word(), rate = r.word(), f = r.byte(); vse_clip_cycle_add(slot, lo, hi, rate, f & 1, f & 2, f & 4); break; }
      default: if (ticks < 6) { ++ticks; vse_tick(); } break;
    }
  }
  if (ticks == 0) vse_tick();
  vse_rgba();
  return 0;
}
