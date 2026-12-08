#!/bin/sh
# Builds the VSE-88, STELLATE 88's video chip, for the browser: ui/vse88.js + ui/vse88.wasm (run from anywhere).
# Its own module, apart from the sound engine's (wasm/build.sh): the screen runs it beside the audio, never inside it.
# The same C++ as the native test (src/vse88), behind the C API in VseApi.cpp; tests/vse88.test.mjs checks that it
# draws what the native chip draws, bit for bit.
set -e
cd "$(dirname "$0")/.."
EMCC=${EMCC:-em++}
$EMCC -std=c++17 -O3 -msimd128 -fno-exceptions -DNDEBUG src/vse88/Vse88.cpp src/vse88/VseApi.cpp \
  -o ui/vse88.js \
  -sMODULARIZE=1 -sEXPORT_NAME=VSE88 -sENVIRONMENT=web,worker,node \
  -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=1MB -sFILESYSTEM=0 -sINCOMING_MODULE_JS_API=wasmBinary,locateFile,print,printErr \
  -sEXPORTED_FUNCTIONS=_vse_init,_vse_set,_vse_note_on,_vse_note_off,_vse_all_off,_vse_tick,_vse_cost,_vse_next_cost,_vse_budget,_vse_frames_drawn,_vse_frame_no,_vse_checksum,_vse_opacity,_vse_note,_vse_vram,_vse_rgba \
  -sEXPORTED_RUNTIME_METHODS=HEAPU8
ls -l ui/vse88.js ui/vse88.wasm
