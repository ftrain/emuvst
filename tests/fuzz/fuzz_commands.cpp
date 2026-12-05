// The command dispatcher the screen talks to (Studio::call, as WasmApi's s88_call and the plugin reach it): a
// command name, a newline, its arguments as JSON. Then a few blocks of audio and the status, which must hold up.
#include "fuzz_common.h"

extern "C" int LLVMFuzzerTestOneInput(const uint8_t* data, size_t size) {
    if (size > 300000) return 0;
    const std::string text(reinterpret_cast<const char*>(data), size);
    const size_t nl = text.find('\n');
    const std::string cmd = text.substr(0, nl == std::string::npos ? text.size() : nl);
    bool ok = false;
    s88::Json args = s88::Json::parse(nl == std::string::npos ? "[]" : text.substr(nl + 1), &ok);
    if (!ok || !args.isArray()) args = s88::Json::array(); // as WasmApi does
    s88::Studio& st = fz::studio();
    static bool first = true;
    if (first) { // the demo song to start from
        first = false;
        st.setSong(fz::readFile(std::string(S88_UI_DIR) + "/songs/river.json"));
    }
    bool handled = false;
    const s88::Json r = st.call(cmd, args, handled);
    (void)r.dump();
    fz::Dice d(fz::hash(data, size));
    fz::playBlocks(st, d, 2);
    (void)st.statusJson(true);
    (void)st.songJson(true);
    if (d.upTo(16) == 0) { fz::settle(st); st.setSong(fz::readFile(std::string(S88_UI_DIR) + "/songs/river.json")); }
    return 0;
}
