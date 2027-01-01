#!/usr/bin/env python3
"""v97 打擊音效再調（T-33）：以 assets/sfx97 為底，只用 numpy。
量到的問題：鎚子、法術、擊破的能量都擠在 180Hz 以下，跟配樂的低音疊在一起就糊；法術跟鎚子的頻譜幾乎一樣，閉著眼睛分不出來。
改法：鎚子＝低頻削薄、收得更快，加一點「鐵頭砸石頭」的短促硬響；法術＝低頻讓出來，換成散開的亮音加一點電弧，開頭磨軟（不像槍響）；
擊破聲跟著讓出低頻。匕首本來就好認，不動。

    python3 tools/sfx99-make.py        寫到 assets/sfx99/，響度對齊原檔"""
import importlib.util, wave
from pathlib import Path
import numpy as np
ROOT = Path(__file__).resolve().parent.parent; SRC = ROOT / 'assets/sfx97'; OUT = ROOT / 'assets/sfx99'
spec = importlib.util.spec_from_file_location('chk', ROOT / 'tools/sfx-check.py'); chk = importlib.util.module_from_spec(spec); spec.loader.exec_module(chk)


def biquad(x, kind, f, sr, db=0, q=.707):
    """RBJ 二階濾波：high／low／band／shelf（低架）／peak"""
    w = 2 * np.pi * f / sr; c, s = np.cos(w), np.sin(w); al = s / (2 * q); A = 10 ** (db / 40)
    if kind == 'high': b, a = [(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == 'low': b, a = [(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == 'band': b, a = [al, 0, -al], [1 + al, -2 * c, 1 - al]
    elif kind == 'peak': b, a = [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A]
    else:
        r = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) - (A - 1) * c + r), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - r)]
        a = [(A + 1) + (A - 1) * c + r, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - r]
    b0, b1, b2, a1, a2 = (np.array(b + a[1:]) / a[0]).tolist(); y = np.empty(len(x)); x1 = x2 = y1 = y2 = 0.
    for i, v in enumerate(x.tolist()):
        o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2, x1, y2, y1 = x1, v, y1, o; y[i] = o
    return y


def unit(y): return y / (np.sqrt(np.mean(y[:max(1, len(y) // 3)] ** 2)) + 1e-9)
def tight(x, sr, f, hold, dec):                                             # 只讓低頻收得快，高頻的碎石照舊
    low = biquad(x, 'low', f, sr); t = np.arange(len(x)) / sr; return x - low + low * np.exp(-np.maximum(0, t - hold) / dec)


def clank(n, sr, R):                                                        # 鐵頭砸石頭：不成調的幾根短響，30 毫秒就沒了，不像鐘
    t = np.arange(n) / sr; y = np.zeros(n)
    for f in (610, 1040, 1730, 2590, 3710): y += np.sin(2 * np.pi * f * R.uniform(.9, 1.1) * t + R.uniform(0, 6)) * np.exp(-t / R.uniform(.014, .034)) * R.uniform(.5, 1)
    return unit(y * np.minimum(1, t / .0006))


def arc(n, sr, R, f0, f1, sweep, dec):                                      # 電弧：密而不規則的劈啪，加一道往下掃的撕裂聲
    t = np.arange(n) / sr; y = np.zeros(n); at = 0.
    while at < min(n / sr - .01, dec * 2.6):
        m = n - int(at * sr); k = np.arange(m) / sr; y[n - m:] += R.standard_normal(m) * np.exp(-k / R.uniform(.0012, .005)) * R.uniform(.25, 1) * np.exp(-at / dec); at += R.exponential(.007) + .002
    y = biquad(biquad(y, 'high', 1500, sr), 'low', 8200, sr)
    f = f1 + (f0 - f1) * np.exp(-t / sweep); saw = (np.cumsum(f) / sr * 1.0) % 1 * 2 - 1
    tear = biquad(saw * (1 + .9 * R.standard_normal(n)), 'high', 500, sr) * np.exp(-t / (dec * .8)) * np.minimum(1, t / .001)
    return unit(unit(y) + .55 * unit(tear))


def whoosh(n, sr, R, f0, f1, peak, dec):                                    # 出手：一口氣送出去的風聲，往上掃；帶一絲很淡的亮音。不加成調的低音（會像玩具鴨叫）
    t = np.arange(n) / sr; env = np.where(t < peak, (t / peak) ** 1.5, np.exp(-(t - peak) / dec)); f = f0 * (f1 / f0) ** np.clip(t / (peak * 2.5), 0, 1); N = 512; w = np.hanning(N + 1)[:N]; q = np.fft.rfftfreq(N, 1 / sr); z = np.pad(R.standard_normal(n), (0, N)); air = np.zeros(n + N)
    for i in range(0, n, N // 4): air[i:i + N] += np.fft.irfft(np.fft.rfft(z[i:i + N] * w) * np.exp(-(np.log2((q + 1) / f[min(i + N // 2, n - 1)]) / .7) ** 2), N) * w
    glow = sum(g * np.sin(2 * np.pi * h * t + R.uniform(0, 6)) for h, g in ((1976, 1), (2637, .6), (3951, .35))) * np.clip(t / (peak * 1.6), 0, 1) ** 2 * np.exp(-np.maximum(0, t - peak) / (dec * 1.3))
    return unit(unit(air[:n]) * env) + .16 * unit(glow)


def hit_hammer(x, sr, R):
    x = tight(biquad(biquad(x, 'high', 62, sr), 'peak', 150, sr, -4.5, .8), sr, 240, .022, .03); return unit(x) + .42 * clank(len(x), sr, R)
def swing_hammer(x, sr, R): return biquad(biquad(x, 'high', 120, sr), 'peak', 1300, sr, 2, .8)
def burst(n, sr, R, root, dec):                                             # 法術炸開：幾根不成調的亮音一起散掉，聽得出是魔法，不是槍響
    t = np.arange(n) / sr; y = sum(g * np.sin(2 * np.pi * root * r * R.uniform(.985, 1.015) * t * (1 - .06 * np.minimum(1, t / .15)) + R.uniform(0, 6)) * np.exp(-t / (dec * k)) for r, g, k in ((1, 1, 1), (1.47, .8, .85), (2.09, .6, .7), (2.76, .45, .55), (3.9, .25, .4)))
    return unit(y * np.minimum(1, t / .003))
def soften(y, sr, ms=3.5): return y * np.minimum(1, np.arange(len(y)) / sr / (ms / 1000)) ** 1.5      # 磨掉最前面那一下「啪」
def hit_magic(x, sr, R):
    x = biquad(biquad(x, 'high', 90, sr), 'shelf', 260, sr, -7); return soften(unit(x) + .42 * biquad(arc(len(x), sr, R, 2600, 420, .03, .055), 'low', 4200, sr), sr) + .62 * burst(len(x), sr, R, 740, .06)
def hit_heavy(x, sr, R):
    x = biquad(biquad(x, 'high', 55, sr), 'shelf', 220, sr, -4); return soften(unit(x) + .42 * biquad(arc(len(x), sr, R, 2100, 260, .06, .11), 'low', 3600, sr), sr) + .62 * burst(len(x), sr, R, 494, .12)
def cast(x, sr, R):                                                         # 原檔開頭那一下「咔」磨掉（10 毫秒淡入＋削亮），只當底；主角是風聲
    n = len(x); short = n / sr < .3; x = biquad(biquad(x, 'high', 110, sr), 'low', 2600, sr) * np.minimum(1, np.arange(n) / sr / .01) ** 2
    return .5 * unit(x) + whoosh(n, sr, R, 900, 3000, .035 if short else .06, .05 if short else .1)
def kill(x, sr, R): return tight(biquad(biquad(x, 'high', 70, sr), 'shelf', 220, sr, -5), sr, 240, .03, .05)


SET = {'hit-hammer': hit_hammer, 'swing-hammer': swing_hammer, 'hit-magic': hit_magic, 'hit-magic-heavy': hit_heavy, 'cast-bolt': cast, 'cast-heavy': cast, 'kill': kill}
if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for s, (name, f) in enumerate(SET.items()):
        for p in sorted(SRC.glob(f'{name}-[0-9].wav')):
            x, sr = chk.load(p)[:2]; ref = chk.loud250(x, sr); y = f(x, sr, np.random.default_rng(990 + 10 * s + int(p.stem[-1])))
            q = int(.02 * sr); y[-q:] *= np.linspace(1, 0, q); y[:12] *= np.linspace(0, 1, 12)
            for _ in range(8):                                              # 對齊原檔響度；太尖的峰用軟限幅收住
                y *= 10 ** ((ref - chk.loud250(y, sr)) / 20); top = .84; over = np.abs(y) > .5; y = np.where(over, np.sign(y) * (.5 + (top - .5) * np.tanh((np.abs(y) - .5) / (top - .5))), y)
            y -= y.mean(); y *= min(1, 10 ** ((-1.2 - chk.true_peak(y)) / 20))
            with wave.open(str(OUT / p.name), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes())
            print(p.stem, round(ref, 1), round(chk.loud250(y, sr), 1))
