#!/bin/sh
# Regenerates third_party/musl-math/s88m_prefix.h: every symbol the maths files define, renamed s88m_* (README there).
# Compiles each file with the prefix's first lines only, reads the symbols back with nm, writes the #defines.
set -e
cd "$(dirname "$0")/../third_party/musl-math"
T=$(mktemp -d)
sed -n '1,/^#define hidden/p' s88m_prefix.h > "$T/head.h"
{ cat "$T/head.h"; echo '#endif'; } > "$T/only.h"
for f in *.c; do cc -std=gnu99 -O2 -ffp-contract=off -fno-builtin -U__FP_FAST_FMA -U__FP_FAST_FMAF -I. -include "$T/only.h" -w -c "$f" -o "$T/${f%.c}.o"; done
{ cat "$T/head.h"
  nm -g "$T"/*.o | awk 'NF==3 && $2 ~ /[TDRSBC]/ { s=$3; sub(/^_/, "", s); print s }' | sort -u | sed 's/.*/#define & s88m_&/'
  echo '#endif'; } > s88m_prefix.h.new
mv s88m_prefix.h.new s88m_prefix.h
rm -r "$T"
echo "$(grep -c '^#define .* s88m_' s88m_prefix.h) symbols renamed"
