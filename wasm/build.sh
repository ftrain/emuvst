#!/bin/sh
# Builds the STELLATE 88 engine for the browser: ui/s88engine.js + ui/s88engine.wasm (run from anywhere).
# The same C++ as the plugin (src/stellate88, without Plugin.cpp), behind the C API in WasmApi.cpp.
# Needs Emscripten (em++). The module runs in an AudioWorklet (ui/worklet.js) and in node (tests/wasm.test.mjs).
set -e
cd "$(dirname "$0")/.."
SRC=src/stellate88
EMCC=${EMCC:-em++}
$EMCC -std=c++17 -O3 -msimd128 -fno-exceptions -DNDEBUG \
  $SRC/Json.cpp $SRC/Model.cpp $SRC/Samples.cpp $SRC/Fx.cpp $SRC/Engine.cpp $SRC/Studio.cpp \
  $SRC/Tables.cpp $SRC/Phonemes.cpp $SRC/Words.cpp $SRC/CmuDict.cpp $SRC/Speech.cpp $SRC/Glottis.cpp $SRC/Drums.cpp $SRC/Synth.cpp $SRC/Filter.cpp $SRC/Antialias.cpp $SRC/Converter.cpp $SRC/VoiceSimd.cpp $SRC/OscLib.cpp \
  $SRC/Harmony.cpp $SRC/Mangles.cpp $SRC/Insert.cpp $SRC/Sequencer.cpp $SRC/Live.cpp $SRC/Perform.cpp \
  $SRC/Process.cpp $SRC/Commands.cpp $SRC/Song3.cpp $SRC/Fold.cpp $SRC/Chords.cpp $SRC/Mix.cpp $SRC/Master.cpp $SRC/Reverb.cpp $SRC/Remix.cpp $SRC/Eq.cpp $SRC/Dests.cpp $SRC/SmartMix.cpp $SRC/SmartEq.cpp $SRC/WasmApi.cpp \
  --extern-post-js wasm/post.js -o ui/s88engine.js \
  -sMODULARIZE=1 -sEXPORT_NAME=S88Engine -sENVIRONMENT=web,worker,node \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sMAXIMUM_MEMORY=2GB -sSTACK_SIZE=1MB \
  -sFILESYSTEM=0 -sINCOMING_MODULE_JS_API=wasmBinary,locateFile,print,printErr \
  -sEXPORTED_FUNCTIONS=_s88_init,_s88_load_library,_s88_load_tables,_s88_call,_s88_midi,_s88_process,_s88_out_left,_s88_out_right,_s88_status,_malloc,_free \
  -sEXPORTED_RUNTIME_METHODS=UTF8ToString,stringToUTF8,lengthBytesUTF8,HEAPU8,HEAPF32
ls -l ui/s88engine.js ui/s88engine.wasm
