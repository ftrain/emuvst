/* STELLATE 88: musl's internal <features.h> stands for the platform's where there is one (emscripten's: its <math.h>
 * reads it for M_PI_2 and the rest); macOS has none. `hidden` comes from s88m_prefix.h. */
#ifndef S88M_FEATURES_H
#define S88M_FEATURES_H
#if defined(__has_include_next)
#if __has_include_next(<features.h>)
#include_next <features.h>
#endif
#endif
#endif
