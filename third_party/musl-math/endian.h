/* STELLATE 88: musl's <endian.h>, as libm.h uses it (every target here is little-endian: arm64, x86-64, wasm). */
#ifndef S88M_ENDIAN_H
#define S88M_ENDIAN_H
#define __LITTLE_ENDIAN 1234
#define __BIG_ENDIAN 4321
#define __BYTE_ORDER __LITTLE_ENDIAN
#endif
