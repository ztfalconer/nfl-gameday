"""Probability distributions around a mean forecast, learned only from earlier out-of-sample errors.
S(t|m) = chance of reaching at least t. Handles zero games, skew and big plays because it is built from real outcomes."""
import numpy as np, pandas as pd
from scipy import stats as ss, optimize as so
YG = np.arange(41) * 5 + 1; PG = np.arange(51) * 10 + 1; RG = np.arange(15) + 1
GRID = {'rush_yds': YG, 'rec_yds': YG, 'pass_yds': PG, 'rec': RG}; STEP = {'rush_yds': 5, 'rec_yds': 5, 'pass_yds': 10, 'rec': 1}
RR = np.concatenate([np.arange(0, 2, .04), np.arange(2, 5, .1), np.arange(5, 15.1, .5)])
class Kernel:
    """empirical distribution of outcome / forecast among past forecasts of similar size (counts: raw outcomes)"""
    def __init__(s, m, y, count=False, bw=.18, n=36):
        s.count = count; ok = np.isfinite(m) & np.isfinite(y) & (m > .02); m, y = np.asarray(m)[ok], np.asarray(y)[ok]
        lm = np.log(m); s.g = np.linspace(np.quantile(lm, .01), np.quantile(lm, .995), n); s.k = RG if count else RR
        bw = bw * (.6 if count else 1); s.S = np.empty((n, len(s.k)))
        for i, g in enumerate(s.g):
            w = np.exp(-.5 * ((lm - g) / bw) ** 2)
            if w.sum() < 60: w = np.exp(-.5 * ((lm - g) / (bw * 3)) ** 2)
            if count: # nudge counts to the grid mean by reweighting is unnecessary at this bandwidth
                s.S[i] = [(w * (y >= k)).sum() / w.sum() for k in s.k]
            else:
                r = y / m; o = np.argsort(r); cw = np.cumsum(w[o]); idx = np.searchsorted(r[o], s.k, 'left'); s.S[i] = 1 - np.where(idx > 0, cw[np.maximum(idx - 1, 0)], 0) / cw[-1]
    def sf(s, m, t):
        """m: (n,), t: (n,k) thresholds (at least t)"""
        lm = np.clip(np.log(np.maximum(m, .02)), s.g[0], s.g[-1]); f = (lm - s.g[0]) / (s.g[1] - s.g[0]); i = np.minimum(f.astype(int), len(s.g) - 2); f = (f - i)[:, None]
        t = np.asarray(t, float); x = t if s.count else t / np.maximum(np.asarray(m), .02)[:, None]
        out = np.empty_like(t)
        for r in range(len(t)):
            a, b = s.S[i[r]], s.S[i[r] + 1]
            if s.count: k = np.clip(x[r].astype(int) - 1, 0, len(RG) - 1); out[r] = np.where(x[r] <= 0, 1, (1 - f[r]) * a[k] + f[r] * b[k])
            else: out[r] = (1 - f[r]) * np.interp(x[r], s.k, a, left=1) + f[r] * np.interp(x[r], s.k, b, left=1)
        return np.clip(out, .001, .999)
class KernelVol:
    """separate kernels for steady and volatile roles"""
    def __init__(s, m, y, v, count=False):
        s.q = np.nanquantile(v, [1/3, 2/3]); b = np.digitize(np.nan_to_num(v, nan=np.nanmedian(v)), s.q); s.K = [Kernel(np.asarray(m)[b == i], np.asarray(y)[b == i], count, bw=.25) for i in range(3)]; s.md = np.nanmedian(v)
    def sf(s, m, t, v):
        b = np.digitize(np.nan_to_num(v, nan=s.md), s.q); m = np.asarray(m); o = np.empty(np.shape(t))
        for i in range(3):
            j = b == i
            if j.any(): o[j] = s.K[i].sf(m[j], np.asarray(t)[j])
        return o
class Param:
    """zero-inflated gamma (yards) or negative binomial (counts)"""
    def __init__(s, m, y, count=False):
        m, y = np.asarray(m, float), np.asarray(y, float); ok = m > .02; m, y = m[ok], y[ok]; s.count = count
        if count: s.r = so.minimize_scalar(lambda r: -ss.nbinom.logpmf(y, np.exp(r), np.exp(r) / (np.exp(r) + m)).sum(), bounds=(-1, 5), method='bounded').x; return
        L = np.log(m); s.b = so.minimize(lambda b: np.logaddexp(0, -(2 * (y <= 0) - 1) * (b[0] + b[1] * L)).sum(), [0, -1]).x
        p = y > 0; q = 1 - 1 / (1 + np.exp(-(s.b[0] + s.b[1] * L))); mu = (m / q)[p]
        def nll(a): k = np.exp(a[0] + a[1] * np.log(mu)); return -ss.gamma.logpdf(y[p], k, scale=mu / k).sum()
        s.a = so.minimize(nll, [0, .1], method='Nelder-Mead').x
    def sf(s, m, t):
        m = np.maximum(np.asarray(m, float), .02)[:, None]; t = np.asarray(t, float)
        if s.count: r = np.exp(s.r); return np.clip(ss.nbinom.sf(t - 1, r, r / (r + m)), .001, .999)
        q = 1 - 1 / (1 + np.exp(-(s.b[0] + s.b[1] * np.log(m)))); mu = m / q; k = np.exp(s.a[0] + s.a[1] * np.log(mu)); return np.clip(np.where(t <= 0, 1, q * ss.gamma.sf(t - .5, k, scale=mu / k)), .001, .999)
class Sim:
    """opportunities from a negative binomial, yards from resampled real plays (keeps explosive plays)"""
    def __init__(s, opp, n_opp, play_yards, eff_mean, reps=20000, seed=3):
        rng = np.random.default_rng(seed); o = np.asarray(opp, float); n = np.asarray(n_opp, float); ok = o > .05; o, n = o[ok], n[ok]
        s.r = np.exp(so.minimize_scalar(lambda r: -ss.nbinom.logpmf(n, np.exp(r), np.exp(r) / (np.exp(r) + o)).sum(), bounds=(-1, 5), method='bounded').x)
        s.g = np.linspace(np.log(.1), np.log(max(45, o.max())), 36); y = np.asarray(play_yards, float) / eff_mean; s.k = np.concatenate([[1e-6], np.arange(.25, 60, .25), np.arange(60, 90, 1)]); s.S = np.empty((36, len(s.k)))
        for i, g in enumerate(s.g):
            N = rng.negative_binomial(s.r, s.r / (s.r + np.exp(g)), reps); d = rng.choice(y, N.sum()); c = np.concatenate([[0], np.cumsum(d)]); e = np.cumsum(N); tot = np.sort(c[e] - c[e - N]); s.S[i] = 1 - np.searchsorted(tot, s.k, 'left') / reps
    def sf(s, opp, eff, t):
        l = np.clip(np.log(np.maximum(opp, .1)), s.g[0], s.g[-1]); f = (l - s.g[0]) / (s.g[1] - s.g[0]); i = np.minimum(f.astype(int), 34); f = (f - i); x = np.maximum(np.asarray(t, float) - .5, 0) / np.asarray(eff)[:, None]; o = np.empty(x.shape)
        for r in range(len(x)): o[r] = (1 - f[r]) * np.interp(x[r], s.k, s.S[i[r]]) + f[r] * np.interp(x[r], s.k, s.S[i[r] + 1])
        return np.clip(o, .001, .999)
