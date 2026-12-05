// The STELLATE 88 (spec 13): the devices, wired. CPU A (DMAOS), CPU B (SEQ-88, the command port), the VDP-88, the
// sound chips (the engine, HLE), the FDC-88 and the IO-88, on one scheduler. The SDL3 front end (main.cpp) and the
// headless runner drive it the same way: post input to the IO-88, run the scheduler to now, show the framebuffer.
#pragma once
#include "CpuA.h"
#include "Fdc88.h"
#include "Io88.h"
#include "Scheduler.h"
#include "Seq88.h"
#include "Snd88.h"
#include "Studio.h"
#include "Vdp88.h"
#include <memory>
#include <string>

namespace s88m {

struct Paths {
    std::string ui;    // DMAOS and its ROM disk: ui/ (the bundle's Resources/ui, or the source tree's)
    std::string js;    // host.js
    std::string store; // localStorage's file
};

class Stellate88 {
public:
    explicit Stellate88(const Paths& p, bool headless);
    bool powerOn(); // the library and the wavetable ROM into the sound chips, RIVER, then DMAOS boots
    void runUntil(Time t) { io.hostNow = t; sched.runUntil(t); }
    Time now() const { return sched.now(); }
    bool openFloppy(const std::string& path); // a PNG (or an audio file) from the Finder or the Open menu

    Paths paths;
    s88::Studio studio;
    Io88 io;
    Vdp88 vdp;
    Fdc88 fdc;
    Snd88 snd;
    Seq88 seq;
    std::unique_ptr<CpuA> cpuA;
    Scheduler sched;
};

} // namespace s88m
