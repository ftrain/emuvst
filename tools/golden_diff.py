#!/usr/bin/env python3
"""Compare two S88_GOLDEN_DUMP directories (tests/s88golden.cpp): the largest sample difference per render, in dB
re full scale, and the worst overall.   python3 tools/golden_diff.py <dirA> <dirB> [limit-dB]"""
import array, math, os, sys
a, b = sys.argv[1], sys.argv[2]
limit = float(sys.argv[3]) if len(sys.argv) > 3 else -100.0
worst, worstName, over, n = 0.0, '', 0, 0
for f in sorted(os.listdir(a)):
    if not f.endswith('.f32') or not os.path.exists(os.path.join(b, f)):
        continue
    x, y = array.array('f'), array.array('f')
    x.frombytes(open(os.path.join(a, f), 'rb').read())
    y.frombytes(open(os.path.join(b, f), 'rb').read())
    d = max((abs(p - q) for p, q in zip(x, y)), default=0.0)
    if len(x) != len(y):
        d = max(d, 1.0)
    db = 20 * math.log10(d) if d > 0 else -math.inf
    n += 1
    if db > limit:
        over += 1
        print('%-40s %8.1f dB' % (f, db))
    if d > worst:
        worst, worstName = d, f
print('%d renders compared; worst %s at %s; %d over %.0f dB' % (n, worstName or '-', ('%.1f dB' % (20 * math.log10(worst))) if worst > 0 else 'identical', over, limit))
sys.exit(1 if over else 0)
