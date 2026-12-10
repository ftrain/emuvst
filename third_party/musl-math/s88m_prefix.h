/* STELLATE 88: forced in front of every file here (-include s88m_prefix.h).
 * musl's maths, renamed s88m_*, so the engine's calls never meet the platform's libm (macOS's, emscripten's own
 * musl): the plugin and the browser then compute every sine, exp and pow alike, bit for bit (ENGINE-REVIEW change 10).
 * Built with -ffp-contract=off and with __FP_FAST_FMA undefined, so musl takes the same path on arm64, x86-64 and wasm.
 * Generated from the files' own symbols by tools/musl_prefix.sh: run it when a file is added. */
#ifndef S88M_PREFIX_H
#define S88M_PREFIX_H
#include "s88m_glibc.h" /* (Linux: glibc's <math.h> and the renames below) */
#define hidden __attribute__((__visibility__("hidden")))
#define __cos s88m___cos
#define __cosdf s88m___cosdf
#define __exp_data s88m___exp_data
#define __exp2f_data s88m___exp2f_data
#define __expo2 s88m___expo2
#define __expo2f s88m___expo2f
#define __log_data s88m___log_data
#define __log2_data s88m___log2_data
#define __log2f_data s88m___log2f_data
#define __logf_data s88m___logf_data
#define __math_divzero s88m___math_divzero
#define __math_divzerof s88m___math_divzerof
#define __math_invalid s88m___math_invalid
#define __math_invalidf s88m___math_invalidf
#define __math_oflow s88m___math_oflow
#define __math_oflowf s88m___math_oflowf
#define __math_uflow s88m___math_uflow
#define __math_uflowf s88m___math_uflowf
#define __math_xflow s88m___math_xflow
#define __math_xflowf s88m___math_xflowf
#define __pow_log_data s88m___pow_log_data
#define __powf_log2_data s88m___powf_log2_data
#define __rem_pio2 s88m___rem_pio2
#define __rem_pio2_large s88m___rem_pio2_large
#define __rem_pio2f s88m___rem_pio2f
#define __sin s88m___sin
#define __sindf s88m___sindf
#define __tan s88m___tan
#define __tandf s88m___tandf
#define asin s88m_asin
#define asinf s88m_asinf
#define atan s88m_atan
#define atan2 s88m_atan2
#define atan2f s88m_atan2f
#define atanf s88m_atanf
#define cos s88m_cos
#define cosf s88m_cosf
#define cosh s88m_cosh
#define coshf s88m_coshf
#define exp s88m_exp
#define exp2 s88m_exp2
#define exp2f s88m_exp2f
#define expf s88m_expf
#define expm1 s88m_expm1
#define expm1f s88m_expm1f
#define hypot s88m_hypot
#define hypotf s88m_hypotf
#define log s88m_log
#define log10 s88m_log10
#define log10f s88m_log10f
#define log1p s88m_log1p
#define log1pf s88m_log1pf
#define log2 s88m_log2
#define log2f s88m_log2f
#define logf s88m_logf
#define pow s88m_pow
#define powf s88m_powf
#define scalbn s88m_scalbn
#define scalbnf s88m_scalbnf
#define sin s88m_sin
#define sinf s88m_sinf
#define sinh s88m_sinh
#define sinhf s88m_sinhf
#define tan s88m_tan
#define tanf s88m_tanf
#define tanh s88m_tanh
#define tanhf s88m_tanhf
#endif
