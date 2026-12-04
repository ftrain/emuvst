#pragma once
#include "chips/chips_common.h"
#include "chips/m6502.h"
#include "chips/m6526.h"
#include "chips/m6569.h"
#include "chips/m6581.h"
#include "chips/kbd.h"
#include "chips/mem.h"
#include "chips/clk.h"
#include "systems/c1530.h"
#include "chips/m6522.h"
#include "systems/c1541.h"
#include "systems/c64.h"

#ifdef __cplusplus
extern "C" {
#endif
// one C64 clock cycle: CPU, CIAs, VIC-II and chips' own SID
uint64_t c64_tick(c64_t* sys, uint64_t pins);
#ifdef __cplusplus
}
#endif
