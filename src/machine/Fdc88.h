// FDC-88: the 3.5" drive (spec 13.1). Floppies are PNGs with the song inside (spec 6); in stage 1 the drive is the
// host's files: the disk box (~/Music/STELLATE 88/Songs), the presets (Presets/<kind>), the open and save dialogs, and
// the floppies the Finder hands the app. It answers the platform's commands on the command port, by the names the
// plugin (src/stellate88/Plugin.cpp) and the browser (ui/web-backend.js) answer them.
#pragma once
#include "Json.h"
#include "Scheduler.h"
#include <functional>
#include <string>
#include <vector>

namespace s88 { class Studio; }

namespace s88m {

class Fdc88 : public Device {
public:
    explicit Fdc88(s88::Studio& s) : Device("FDC-88"), studio(s) {}
    // a platform command: true if it is the drive's (result set), false if it is the engine's
    bool call(const std::string& cmd, const s88::Json& args, s88::Json& result);
    bool headless = false; // no dialogs: exports go to S88_EXPORT_DIR (or are refused), imports are refused
    static bool readFile(const std::string& path, std::vector<uint8_t>& out);
    static bool writeFile(const std::string& path, const std::vector<uint8_t>& bytes);
    std::string lastExport; // the path the last export went to

private:
    s88::Studio& studio;
};

std::string toBase64(const uint8_t* p, size_t n);
std::string safeName(const std::string& s);

} // namespace s88m
