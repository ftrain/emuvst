cmake_minimum_required(VERSION 3.22)
project(emuvst VERSION 0.1.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
include(FetchContent)

# --- Code: JUCE (plugin), chips (C64 emulator), reSID (SID chip) -------------
FetchContent_Declare(juce  GIT_REPOSITORY https://github.com/juce-framework/JUCE.git GIT_TAG 9.0.6 GIT_SHALLOW TRUE)
FetchContent_Declare(chips GIT_REPOSITORY https://github.com/floooh/chips.git GIT_TAG 7ef8776f637a6424ac615da64de6b968b06de791)
FetchContent_Declare(resid GIT_REPOSITORY https://github.com/libsidplayfp/resid.git GIT_TAG 3bf8eff22bc81743d2d5fa089eaf2414bf3ed6e4)
FetchContent_MakeAvailable(juce chips resid)

# --- Data: C64 ROMs and the MIDI apps, pinned by commit and hash --------------
set(RES ${CMAKE_BINARY_DIR}/res)
set(GH https://raw.githubusercontent.com)
function(fetch name url sha)
  file(DOWNLOAD ${url} ${RES}/${name} EXPECTED_HASH SHA256=${sha} TLS_VERIFY ON)
endfunction()
set(ROMS ${GH}/floooh/chips-test/66e33887371ef7b2e4daa21e8e0902f676d0b72a/examples/roms)
fetch(kernal.rom    ${ROMS}/c64_kernalv3.bin 83c60d47047d7beab8e5b7bf6f67f80daa088b7a6a27de0d7e016f6484042721)
fetch(basic.rom     ${ROMS}/c64_basic.bin    89878cea0a268734696de11c4bae593eaaa506465d2029d619c0e0cbccdfa62d)
fetch(chargen.rom   ${ROMS}/c64_char.bin     fd0d53b8480e86163ac98998976c72cc58d5dd8eb824ed7b829774e74213b420)
fetch(cynthcart.prg ${GH}/PaulSlocum/cynthcart/67f9416c8f57118a6bf7c4163e30be9530d77493/bin/cynthcart.prg
      29bbf278d635935606b29271a76efee68784c03d912ac52f54ab6b8c0d98642e)
set(SIDSYNTH ${GH}/grue74/sidsynth/ecc67716e9a675c3cbcfd779c61074c41e74c98c)
fetch(sid303.prg ${SIDSYNTH}/sid303/sid303.prg de437a2f99e5f5349fa8b00966eba1057db965232549f6877a4cc9eecd1e98c9)
fetch(sid101.prg ${SIDSYNTH}/sid101/sid101.prg f456f5c484c1ba8274628790b827500c5ef7cd29077db64540faf064fd5fb552)

# --- reSID needs a config header and its waveform tables as C arrays ----------
set(GEN ${CMAKE_BINARY_DIR}/gen)
set(RESID_INLINING 1)
set(RESID_INLINE inline)
set(RESID_BRANCH_HINTS 1)
set(NEW_8580_FILTER 0)
set(HAVE_BOOL 1)
set(HAVE_LOG1P 1)
if(MSVC)
  set(HAVE_BUILTIN_EXPECT 0)
else()
  set(HAVE_BUILTIN_EXPECT 1)
endif()
configure_file(${resid_SOURCE_DIR}/siddefs.h.in ${GEN}/siddefs.h @ONLY)
foreach(w 6581_PST 6581_PS_ 6581_P_T 6581__ST 8580_PST 8580_PS_ 8580_P_T 8580__ST)
  file(READ ${resid_SOURCE_DIR}/wave${w}.dat hex HEX)
  string(REGEX REPLACE "([0-9a-f][0-9a-f])" "0x\\10," hex "${hex}") # byte << 4
  file(WRITE ${GEN}/wave${w}.h "{${hex}},\n")
endforeach()

# --- The emulated machine: C64 + MIDI cartridge + reSID ------------------------
add_library(machine STATIC src/Machine.cpp src/chips.c
  ${resid_SOURCE_DIR}/sid.cc ${resid_SOURCE_DIR}/voice.cc ${resid_SOURCE_DIR}/wave.cc
  ${resid_SOURCE_DIR}/envelope.cc ${resid_SOURCE_DIR}/filter.cc ${resid_SOURCE_DIR}/extfilt.cc
  ${resid_SOURCE_DIR}/pot.cc ${resid_SOURCE_DIR}/dac.cc)
target_include_directories(machine PRIVATE ${chips_SOURCE_DIR} ${resid_SOURCE_DIR} ${GEN})

# --- The plugin ---------------------------------------------------------------
juce_add_plugin(EmuVST
  COMPANY_NAME emuvst
  PLUGIN_MANUFACTURER_CODE Emuv
  PLUGIN_CODE C64m
  IS_SYNTH TRUE
  NEEDS_MIDI_INPUT TRUE
  FORMATS VST3 AU Standalone
  PRODUCT_NAME EmuVST)
juce_add_binary_data(EmuVSTData SOURCES
  ${RES}/kernal.rom ${RES}/basic.rom ${RES}/chargen.rom
  ${RES}/cynthcart.prg ${RES}/sid303.prg ${RES}/sid101.prg)
target_sources(EmuVST PRIVATE src/Plugin.cpp)
target_compile_definitions(EmuVST PUBLIC JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0)
target_link_libraries(EmuVST PRIVATE machine EmuVSTData juce::juce_audio_utils
  PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_lto_flags)

# --- Headless check: boot every app, play notes, expect sound -----------------
add_executable(smoketest tests/smoketest.cpp)
target_link_libraries(smoketest PRIVATE machine)
target_compile_definitions(smoketest PRIVATE RES_DIR="${RES}")
enable_testing()
add_test(NAME smoketest COMMAND smoketest WORKING_DIRECTORY ${CMAKE_BINARY_DIR})

# =============================================================================
# MULTI86: an imaginary 1986 groovebox (src/multi86, ui/)
# =============================================================================
# The engine is plain C++17 with no JUCE, so it can run headless (and in WebAssembly).
add_library(multi86_engine STATIC
  src/multi86/Json.cpp src/multi86/Model.cpp src/multi86/Samples.cpp
  src/multi86/Fx.cpp src/multi86/Engine.cpp src/multi86/Studio.cpp)
target_compile_features(multi86_engine PUBLIC cxx_std_17)
if(MSVC)
  target_compile_options(multi86_engine PRIVATE /W4)
else()
  target_compile_options(multi86_engine PRIVATE -Wall -Wextra -Wshadow -Wconversion -Wno-sign-conversion -O2)
endif()

add_executable(multi86test tests/multi86test.cpp)
target_link_libraries(multi86test PRIVATE multi86_engine)
target_compile_definitions(multi86test PRIVATE M86_UI_DIR="${CMAKE_SOURCE_DIR}/ui")
add_test(NAME multi86test COMMAND multi86test WORKING_DIRECTORY ${CMAKE_BINARY_DIR})

# The plugin: the engine, MIDI from the host, host sync, nine stereo outputs, and the
# screen (everything in ui/, served from BinaryData to a WebBrowserComponent).
juce_add_plugin(MULTI86
  COMPANY_NAME emuvst
  PLUGIN_MANUFACTURER_CODE Emuv
  PLUGIN_CODE M86a
  IS_SYNTH TRUE
  NEEDS_MIDI_INPUT TRUE
  NEEDS_WEB_BROWSER TRUE
  FORMATS VST3 AU Standalone
  PRODUCT_NAME MULTI86)
file(GLOB_RECURSE MULTI86_UI CONFIGURE_DEPENDS ${CMAKE_SOURCE_DIR}/ui/*)
juce_add_binary_data(MULTI86Data SOURCES ${MULTI86_UI})
target_sources(MULTI86 PRIVATE src/multi86/Plugin.cpp)
target_compile_definitions(MULTI86 PUBLIC JUCE_WEB_BROWSER=1 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0)
target_link_libraries(MULTI86 PRIVATE multi86_engine MULTI86Data juce::juce_audio_utils juce::juce_audio_formats juce::juce_gui_extra
  PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_lto_flags juce::juce_recommended_warning_flags)
target_include_directories(MULTI86 PRIVATE src/multi86)
