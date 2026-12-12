#!/bin/sh
# The microcode's speed in WebAssembly (tests/s88microbench.cpp, as the browser's engine is built: wasm/build.sh's
# flags and objects), run in node. Run wasm/build.sh first (its objects in build-wasm/). Not a test: a measure.
#   sh tools/microbench_wasm.sh
set -e
cd "$(dirname "$0")/.."
EMCC=${EMCC:-em++}
CFLAGS="-std=c++17 -O3 -msimd128 -fno-exceptions -DNDEBUG -ffp-contract=off"
OBJS=$(ls build-wasm/*.o | grep -v WasmApi.o) 
$EMCC $CFLAGS -DS88_UI_DIR='"ui"' -DS88_FIXTURES='"tests/fixtures"' tests/s88microbench.cpp $OBJS build-wasm/musl/*.o \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sSTACK_SIZE=1MB -sNODERAWFS=1 -sENVIRONMENT=node -o build-wasm/s88microbench.js
node build-wasm/s88microbench.js "$@"
