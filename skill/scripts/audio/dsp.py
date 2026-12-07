"""
dsp.py - small numpy/scipy DSP kit (biquad EQ, compressor, de-esser, look-ahead limiter, true-peak meter).
Not used by the standard build (which uses ffmpeg chains); kept for prototyping bus processing in pure Python.

USAGE
    import dsp
    y = dsp.eq(x, dsp.hpf(90), dsp.peq(3600, 4, .9), dsp.hshelf(10000, 2))   # x: (channels, samples) @ 44.1 kHz
    y, gr = dsp.compress(x, thr_db=-24, ratio=3, att_ms=5, rel_ms=80)
    y = dsp.deess(x); y, g = dsp.limiter(x, ceil_db=-1.6); tp = dsp.true_peak_db(x)
"""
# small DSP kit for the mix prototype (numpy/scipy only)
import numpy as np
from scipy.signal import sosfilt, butter
from scipy.ndimage import maximum_filter1d, minimum_filter1d, uniform_filter1d
SR = 44100

def _norm(b, a): return np.hstack([np.array(b) / a[0], np.array(a) / a[0]])
def peq(f0, gdb, q, fs=SR):
    A = 10 ** (gdb / 40); w = 2 * np.pi * f0 / fs; al = np.sin(w) / (2 * q)
    return _norm([1 + al * A, -2 * np.cos(w), 1 - al * A], [1 + al / A, -2 * np.cos(w), 1 - al / A])
def hshelf(f0, gdb, s=1.0, fs=SR):
    A = 10 ** (gdb / 40); w = 2 * np.pi * f0 / fs; al = np.sin(w) / 2 * np.sqrt((A + 1 / A) * (1 / s - 1) + 2); c = np.cos(w)
    return _norm([A * ((A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al)],
                 [(A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al])
def hpf(f0, order=2, fs=SR): return butter(order, f0, 'high', fs=fs, output='sos')
def lpf(f0, order=2, fs=SR): return butter(order, f0, 'low', fs=fs, output='sos')
def bpf(lo, hi, order=2, fs=SR): return butter(order, [lo, hi], 'band', fs=fs, output='sos')
def eq(x, *stages):
    sos = np.vstack([np.atleast_2d(s) for s in stages]); return sosfilt(sos, x, axis=-1)

HOP = 44  # ~1 ms control rate
def frames_db(x, hop=HOP):
    p = (np.atleast_2d(x) ** 2).mean(0); n = len(p) // hop
    return 10 * np.log10(p[:n * hop].reshape(n, hop).mean(1) + 1e-20)
def smooth_ar(target_db, att_ms, rel_ms, hop=HOP, down_is_attack=True):
    """asymmetric one-pole on a control signal in dB. 'attack' = moving DOWN (more reduction)."""
    a = np.exp(-1 / (att_ms * SR / hop / 1000)); r = np.exp(-1 / (rel_ms * SR / hop / 1000))
    y = np.empty_like(target_db); v = target_db[0]
    for i, t in enumerate(target_db):
        c = a if (t < v) == down_is_attack else r
        v = c * v + (1 - c) * t; y[i] = v
    return y
def to_samples(ctrl, n, hop=HOP):
    xs = np.arange(len(ctrl)) * hop + hop / 2
    return np.interp(np.arange(n), xs, ctrl)
def compress(x, thr_db, ratio, att_ms, rel_ms, knee_db=6, det_ms=5):
    lv = frames_db(x); lv = 10 * np.log10(np.maximum(uniform_filter1d(10 ** (lv / 10), max(1, int(det_ms))), 0) + 1e-20)
    over = lv - thr_db
    gr = np.where(over <= -knee_db / 2, 0, np.where(over >= knee_db / 2, over * (1 / ratio - 1), (1 / ratio - 1) * (over + knee_db / 2) ** 2 / (2 * knee_db)))
    g = smooth_ar(gr, att_ms, rel_ms)
    return x * 10 ** (to_samples(g, x.shape[-1]) / 20), g
def deess(x, lo=5500, hi=9500, thr_rel_db=-2, max_cut=6):
    """cut the 5.5-9.5 kHz band when it exceeds the 1-4 kHz band by more than thr_rel_db"""
    band = eq(x, bpf(lo, hi)); ref = eq(x, bpf(1000, 4000))
    lb = frames_db(band); lr = frames_db(ref)
    cut = np.clip((lb - lr) - thr_rel_db, 0, max_cut)
    g = smooth_ar(-cut, 1.5, 40)
    gs = 10 ** (to_samples(g, x.shape[-1]) / 20)
    return x - band * (1 - gs)
def limiter(x, ceil_db=-1.6, look_ms=5, rel_ms=60):
    c = 10 ** (ceil_db / 20); pk = np.abs(x).max(0)
    need = np.minimum(1, c / np.maximum(pk, 1e-9))
    L = int(look_ms * SR / 1000)
    need = minimum_filter1d(need, 2 * L + 1)           # look-ahead window
    # release smoothing (sample rate, vectorised via hop control)
    n = len(need); hop = 32; m = n // hop + 1
    ctrl = np.pad(need, (0, m * hop - n), constant_values=1).reshape(m, hop).min(1)
    r = np.exp(-1 / (rel_ms * SR / hop / 1000)); y = np.empty_like(ctrl); v = 1.0
    for i, t in enumerate(ctrl):
        v = t if t < v else r * v + (1 - r) * t; y[i] = v
    g = np.interp(np.arange(n), np.arange(m) * hop, y)
    g = np.minimum(g, need)
    return x * g, g
def true_peak_db(x):
    from scipy.signal import resample_poly
    return 20 * np.log10(np.abs(resample_poly(np.atleast_2d(x), 4, 1, axis=-1)).max())
