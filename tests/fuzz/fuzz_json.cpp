// Json::parse on anything: it never crashes, never yields a non-finite number, and what it parses dumps and parses
// back to the same text.
#include "fuzz_common.h"

extern "C" int LLVMFuzzerTestOneInput(const uint8_t* data, size_t size) {
    const std::string text(reinterpret_cast<const char*>(data), size);
    bool ok = false;
    const s88::Json j = s88::Json::parse(text, &ok);
    if (!ok) return 0;
    const std::string a = j.dump();
    bool ok2 = false;
    const s88::Json k = s88::Json::parse(a, &ok2);
    if (!ok2 || k.dump() != a) { std::fprintf(stderr, "JSON does not round-trip:\n%s\n", a.c_str()); std::abort(); }
    // numbers are finite (a NaN in a song would be a NaN in the audio)
    struct Walk {
        static void go(const s88::Json& x) {
            if (x.isNumber() && !std::isfinite(x.num())) { std::fprintf(stderr, "non-finite number parsed\n"); std::abort(); }
            for (const auto& v : x.items()) go(v);
            for (const auto& kv : x.members()) go(kv.second);
        }
    };
    Walk::go(j);
    return 0;
}
