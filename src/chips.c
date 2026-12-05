// Compiles the header-only chips C64 emulator (C99) and exports its per-cycle
// tick, so Machine.cpp can wrap every bus cycle with its own devices.
#define CHIPS_IMPL
#include "chips.h"

uint64_t c64_tick(c64_t* sys, uint64_t pins) { return _c64_tick(sys, pins); }
