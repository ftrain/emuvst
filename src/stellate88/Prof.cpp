#include "Prof.h"
#ifdef __EMSCRIPTEN__
#include <emscripten.h>
// (the page sets __s88now; a scope without it, a test in node, the compute worker: Date.now)
EM_JS(double, s88_js_now, (), { return (globalThis.__s88now || Date.now)(); });
double s88::profNowMs() { return s88_js_now(); }
#else
#include <chrono>
double s88::profNowMs() { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
#endif
