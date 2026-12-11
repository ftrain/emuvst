#include "Seq88.h"
#include "Fdc88.h"
#include "Studio.h"

namespace s88m {

std::string Seq88::call(const std::string& cmd, const std::string& argsJson) {
    bool ok = false;
    s88::Json args = s88::Json::parse(argsJson, &ok);
    if (!ok || !args.isArray()) args = s88::Json::array();
    if (cmd == "audioInput") return audioInput && audioInput(args.size() > 0 && args[size_t(0)].num() != 0) ? "true" : "false";
    s88::Json r;
    if (fdc.call(cmd, args, r)) return r.dump();
    bool handled = false;
    r = studio.call(cmd, args, handled);
    if (!handled) return "null";
    if (cmd == "settings" && r.isObject()) { // what the native machine adds, as the plugin and the browser add theirs
        r.set("plugin", false);
        r.set("wrapper", "Native");
        r.set("sampleRate", sampleRate);
    }
    return r.dump();
}

void Seq88::runUntil(Time t) {
    while (nextStatus <= t) {
        studio.idle(); // the message thread's chores: recorded notes, ramps into the song, garbage
        if (onStatus) onStatus(studio.statusJson(true));
        nextStatus += kStatusEvery;
    }
    clock = t;
}

} // namespace s88m
