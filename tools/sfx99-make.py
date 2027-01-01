#!/usr/bin/env python3
"""v97 打擊音效再調（T-33）：以 assets/sfx97 為底，只用 numpy。
量到的問題：鎚子、法術、擊破的能量都擠在 180Hz 以下，跟配樂的低音疊在一起就糊；法術跟鎚子的頻譜幾乎一樣，閉著眼睛分不出來。
改法：鎚子＝低頻削薄、收得更快，加一點「鐵頭砸石頭」的短促硬響；法術＝整個重做成沒有音高的能量散開聲，起音 14 毫秒（不像槍響）、帶一點大廳餘響；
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


def whoosh(n, sr, R, f0, f1, peak, dec):                                    # 出手：一口氣送出去的風聲，往上掃；帶一絲很淡的亮音。不加成調的低音（會像玩具鴨叫）
    t = np.arange(n) / sr; env = np.where(t < peak, (t / peak) ** 1.5, np.exp(-(t - peak) / dec)); f = f0 * (f1 / f0) ** np.clip(t / (peak * 2.5), 0, 1); N = 512; w = np.hanning(N + 1)[:N]; q = np.fft.rfftfreq(N, 1 / sr); z = np.pad(R.standard_normal(n), (0, N)); air = np.zeros(n + N)
    for i in range(0, n, N // 4): air[i:i + N] += np.fft.irfft(np.fft.rfft(z[i:i + N] * w) * np.exp(-(np.log2((q + 1) / f[min(i + N // 2, n - 1)]) / .7) ** 2), N) * w
    glow = sum(g * np.sin(2 * np.pi * h * t + R.uniform(0, 6)) for h, g in ((1976, 1), (2637, .6), (3951, .35))) * np.clip(t / (peak * 1.6), 0, 1) ** 2 * np.exp(-np.maximum(0, t - peak) / (dec * 1.3))
    return unit(unit(air[:n]) * env) + .16 * unit(glow)


def hit_hammer(x, sr, R):
    x = tight(biquad(biquad(x, 'high', 62, sr), 'peak', 150, sr, -4.5, .8), sr, 240, .022, .03); return unit(x) + .42 * clank(len(x), sr, R)
def swing_hammer(x, sr, R): return biquad(biquad(x, 'high', 120, sr), 'peak', 1300, sr, 2, .8)
def surge(n, sr, R, hi, lo, sweep, rise, dec):                               # 能量散開：雜訊被一道由亮往暗滑的共振掃過，左右再疊一份差一點點的延遲，像布幕被吹開；不成調
    t = np.arange(n) / sr; env = np.minimum(1, t / rise) ** 1.6 * np.exp(-np.maximum(0, t - rise) / dec); f = lo * (hi / lo) ** np.exp(-t / sweep); N = 256; w = np.hanning(N + 1)[:N]; q = np.fft.rfftfreq(N, 1 / sr); z = np.pad(R.standard_normal(n), (0, N)); y = np.zeros(n + N)
    for i in range(0, n, N // 4):
        c = f[min(i + N // 2, n - 1)]; o = np.log2((q + 1) / c); y[i:i + N] += np.fft.irfft(np.fft.rfft(z[i:i + N] * w) * (np.exp(-(o / .42) ** 2) + .5 * np.exp(-((o - 1.3) / .35) ** 2)), N) * w
    y = y[:n]; d = (.0006 + .0042 * np.minimum(1, t / (sweep * 4))) * sr; y = y + .75 * np.interp(np.arange(n) - d, np.arange(n), y, left=0)
    return unit(y * env)
def noise(n, sr, R, lo, hi): return unit(biquad(biquad(R.standard_normal(n), 'high', lo, sr), 'low', hi, sr))
def room(y, sr, R, dec, mix, lp):                                           # 石造大廳的餘響
    n = len(y); k = int(.5 * sr); h = biquad(biquad(R.standard_normal(k) * np.exp(-np.arange(k) / sr / dec), 'low', lp, sr), 'high', 180, sr); h /= np.sqrt((h ** 2).sum()); N = 1 << (n + k).bit_length()
    return y + mix * np.fft.irfft(np.fft.rfft(y, N) * np.fft.rfft(h, N), N)[:n]
def void(sr, R, secs, sweep, dec, low):                                     # 法術命中：能量由亮往暗炸開，後面一道反向往上的氣流把它帶走，底下一團悶氣。全部沒有音高，不用原檔（那一下寬頻爆點就是「打釘槍」的來源）
    n = int(secs * sr); t = np.arange(n) / sr; rise = .014
    y = surge(n, sr, R, 4200, 260, sweep, rise, dec) + .9 * surge(n, sr, R, 700, 3600, .12, .05, dec) + low * noise(n, sr, R, 50, 210) * np.minimum(1, t / (rise * .8)) ** 1.5 * np.exp(-np.maximum(0, t - rise) / (dec * .8))
    y = room(y, sr, R, .2, .8, 3000); q = int(.05 * sr); y[-q:] *= np.linspace(1, 0, q); return np.tanh(y / np.abs(y).max() * 1.4)
def hit_magic(x, sr, R): return void(sr, R, .4, .08, .105, .7)
def hit_heavy(x, sr, R): return void(sr, R, .55, .11, .16, .95)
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
