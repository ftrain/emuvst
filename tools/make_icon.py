#!/usr/bin/env python3
"""The STELLATE 88.app icon: a 3.5" floppy in the machine's palette, drawn on a 32 x 32 pixel grid and scaled by whole
numbers (as the VDP-88 would), then made into src/machine/platform/mac/STELLATE88.icns with iconutil. Pure Python (zlib).
    python3 tools/make_icon.py"""
import os, struct, subprocess, tempfile, zlib

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
C = {'.': None, 'k': '111', 'b': '36c', 'B': '58e', 'd': '226', 's': 'ccc', 'S': 'eee', 'g': '777', 'p': 'eed',
     'a': 'fb3', 'A': 'ff5', 'r': 'f63', 't': '3cb', 'w': 'fff', 'l': '555'}
# 32 x 32: the disk (blue), the shutter (silver) with its window, the label (paper) with a star and the track colours
ART = """
................................
..kkkkkkkkkkkkkkkkkkkkkkkkkkkk..
.kBBBBBBkSSSSSSSSSSSSSSSkBBBBBk.
.kBbbbbbkSSSSsssssSSSSSSkbbbbBk.
.kBbbbbbkSSSSskkksSSSSSSkbbbbBk.
.kBbbbbbkSSSSskkksSSSSSSkbbbbBk.
.kBbbbbbkSSSSskkksSSSSSSkbbbbBk.
.kBbbbbbkSSSSskkksSSSSSSkbbbbBk.
.kBbbbbbkSSSSsssssSSSSSSkbbbbBk.
.kBbbbbbkkkkkkkkkkkkkkkkkbbbbBk.
.kBbbbbbbbbbbbbbbbbbbbbbbbbbbBk.
.kBbbkkkkkkkkkkkkkkkkkkkkkkbbBk.
.kBbkppppppppppppppppppppppkbBk.
.kBbkppppppppppppAppppppppppkbBk.
.kBbkppppppppppppAppppppppppkbBk.
.kBbkpppppppppppaAappppppppkbBk.
.kBbkppppppAAAAAAAAAAAAppppkbBk.
.kBbkpppppppaAAAAAAAAappppppkbBk.
.kBbkpppppppppaAAAAAaapppppkbBk.
.kBbkppppppppaAAaaaAAapppppkbBk.
.kBbkpppppppaAapppppaAappppkbBk.
.kBbkppppppaapppppppppaapppkbBk.
.kBbkppppppppppppppppppppppkbBk.
.kBbkpprrrrppttttppaaaapppppkBk.
.kBbkppppppppppppppppppppppkbBk.
.kBbkpplllllllllllllllllpppkbBk.
.kBbkppppppppppppppppppppppkbBk.
.kBbkppppppppppppppppppppppkbBk.
.kBbkppppppppppppppppppppppkbBk.
.kBdkppppppppppppppppppppppkddk.
..kkkkkkkkkkkkkkkkkkkkkkkkkkkk..
................................
"""

def png(path, px, n):
    rows = [r for r in ART.strip('\n').split('\n')]
    k = n // 32
    raw = bytearray()
    for y in range(n):
        raw.append(0)
        row = rows[min(31, y // k)].ljust(32, '.')
        for x in range(n):
            c = C.get(row[min(31, x // k)])
            raw += bytes([int(c[0] * 2, 16), int(c[1] * 2, 16), int(c[2] * 2, 16), 255]) if c else b'\0\0\0\0'
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b''))

with tempfile.TemporaryDirectory() as tmp:
    iset = os.path.join(tmp, 'STELLATE88.iconset')
    os.mkdir(iset)
    for s in (16, 32, 128, 256, 512):
        png(os.path.join(iset, 'icon_%dx%d.png' % (s, s)), None, max(32, s) if s >= 32 else 32)
        png(os.path.join(iset, 'icon_%dx%d@2x.png' % (s, s)), None, s * 2)
    # 16 x 16 at 1x: the 32 grid can't go smaller by whole numbers; macOS scales it down
    subprocess.check_call(['iconutil', '-c', 'icns', iset, '-o', os.path.join(ROOT, 'src/machine/platform/mac/STELLATE88.icns')])
print('wrote src/machine/platform/mac/STELLATE88.icns')
