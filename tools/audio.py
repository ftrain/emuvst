# Audio helpers for the STELLATE 88 library tools: a WAV reader, a windowed-sinc resampler, loops and
# fades. numpy only.
import struct
import numpy as np


def read_wav(path):
    """Any PCM (8/16/24/32-bit) or float WAV -> (mono float32 in -1..1, rate)."""
    b = open(path, 'rb').read()
    assert b[:4] == b'RIFF' and b[8:12] == b'WAVE', path
    o = 12
    fmt = None
    data = None
    while o + 8 <= len(b):
        cid = b[o:o + 4]
        sz = struct.unpack('<I', b[o + 4:o + 8])[0]
        if cid == b'fmt ':
            fmt = struct.unpack('<HHIIHH', b[o + 8:o + 24])
            if fmt[0] == 0xFFFE:  # extensible: the sub-format's first two bytes
                fmt = (struct.unpack('<H', b[o + 32:o + 34])[0],) + fmt[1:]
        elif cid == b'data':
            data = b[o + 8:o + 8 + sz]
        o += 8 + sz + (sz & 1)
    tag, ch, rate, _, align, bits = fmt
    n = len(data) // align
    data = data[:n * align]
    if tag == 3:
        x = np.frombuffer(data, dtype='<f4' if bits == 32 else '<f8').astype(np.float32)
    elif bits == 16:
        x = np.frombuffer(data, dtype='<i2').astype(np.float32) / 32768
    elif bits == 24:
        u = np.frombuffer(data, dtype=np.uint8).reshape(-1, 3).astype(np.int32)
        v = u[:, 0] | (u[:, 1] << 8) | (u[:, 2] << 16)
        v = np.where(v >= 1 << 23, v - (1 << 24), v)
        x = v.astype(np.float32) / (1 << 23)
    elif bits == 32:
        x = np.frombuffer(data, dtype='<i4').astype(np.float32) / 2 ** 31
    elif bits == 8:
        x = (np.frombuffer(data, dtype=np.uint8).astype(np.float32) - 128) / 128
    else:
        raise ValueError(path)
    x = x.reshape(-1, ch).mean(axis=1)
    return x.astype(np.float32), rate


def write_wav(path, x16, rate):
    x16 = np.asarray(x16, dtype='<i2')
    with open(path, 'wb') as f:
        n = len(x16) * 2
        f.write(b'RIFF' + struct.pack('<I', 36 + n) + b'WAVE')
        f.write(b'fmt ' + struct.pack('<IHHIIHH', 16, 1, 1, rate, rate * 2, 2, 16))
        f.write(b'data' + struct.pack('<I', n))
        f.write(x16.tobytes())


def resample(x, step, n, t0=0.0, taps=16):
    """y[i] = x(t0 + i*step), band-limited (windowed sinc, cutoff below the output's Nyquist)."""
    x = np.asarray(x, dtype=np.float64)
    fc = min(1.0, 1.0 / step) * 0.94
    xp = np.concatenate([np.zeros(taps + 1), x, np.zeros(taps + 2)])
    y = np.zeros(n)
    CH = 1 << 16
    for a in range(0, n, CH):
        m = min(CH, n - a)
        t = t0 + (a + np.arange(m)) * step
        i0 = np.floor(t).astype(np.int64)
        fr = t - i0
        acc = np.zeros(m)
        for k in range(-taps + 1, taps + 1):
            d = fr - k
            w = fc * np.sinc(fc * d) * (0.5 + 0.5 * np.cos(np.pi * np.clip(d / taps, -1, 1)))
            idx = np.clip(i0 + k + taps + 1, 0, len(xp) - 1)
            acc += xp[idx] * w
        y[a:a + m] = acc
    return y


def xfade_loop(y, loop_len, xf=None):
    """Make y loop over its last loop_len samples: the end crossfaded into what precedes the loop start,
    so the jump from the end back to the start is seamless. Returns (y, (start, end))."""
    n = len(y)
    loop_len = int(min(loop_len, n // 2))
    s = n - loop_len
    xf = int(xf or loop_len // 2)
    xf = min(xf, s)
    y = y.copy()
    if xf > 0:
        a = 0.5 - 0.5 * np.cos(np.pi * np.arange(xf) / xf)  # equal-ish power would bump; use raised cosine
        y[n - xf:] = y[n - xf:] * (1 - a) + y[s - xf:s] * a
    return y, (s, n)


def fade_out(y, n):
    n = int(min(n, len(y)))
    if n > 0:
        y = y.copy()
        y[len(y) - n:] *= np.linspace(1, 0, n) ** 2
    return y


def trim_tail(y, floor=0.0015):
    pk = np.max(np.abs(y)) if len(y) else 0
    if pk <= 0:
        return y
    env = np.abs(y) > pk * floor
    idx = np.nonzero(env)[0]
    return y[:idx[-1] + 1] if len(idx) else y


def lead_silence(y, floor=0.004):
    pk = np.max(np.abs(y)) if len(y) else 0
    idx = np.nonzero(np.abs(y) > pk * floor)[0]
    return max(0, int(idx[0]) - 24) if len(idx) else 0


def onepole_lp(y, hz, rate, passes=2):
    a = np.exp(-2 * np.pi * hz / rate)
    out = np.asarray(y, dtype=np.float64)
    for _ in range(passes):
        z = np.empty_like(out)
        s = 0.0
        # vectorised IIR via cumulative trick is unstable for long signals; a plain loop in chunks is fine here
        for i, v in enumerate(out):
            s = (1 - a) * v + a * s
            z[i] = s
        out = z
    return out


def f0_autocorr(y, rate, guess):
    """Estimate the fundamental near `guess` Hz by autocorrelation (for checks)."""
    y = np.asarray(y, dtype=np.float64)
    y = y - y.mean()
    lo, hi = int(rate / (guess * 1.25)), int(rate / (guess * 0.8)) + 2
    n = min(len(y), max(8 * hi, 4096))
    seg = y[:n]
    best, bl = -1e9, lo
    for lag in range(max(2, lo), min(hi, n // 2)):
        c = np.dot(seg[:n - lag], seg[lag:]) / (n - lag)
        if c > best:
            best, bl = c, lag
    # parabolic refine
    def ac(l):
        return np.dot(seg[:n - l], seg[l:]) / (n - l)
    a, b_, c = ac(bl - 1), ac(bl), ac(bl + 1)
    den = a - 2 * b_ + c
    off = 0.5 * (a - c) / den if den else 0
    return rate / (bl + off)
