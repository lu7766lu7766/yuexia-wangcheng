#!/usr/bin/env python3
"""v94 音效合成：腳步、十組怪的受傷聲、掉寶與金色信鬼。只用 numpy 合成，部分疊上遊戲裡已有的錄音再加工。
各怪的倒下聲在 tools/sfx94-die.py（它借用這裡的工具與十組材質函式當疊層）。

    python3 tools/sfx94-make.py            重做 assets/sfx94/ 的 wav（固定亂數種子，結果可重現）
    python3 tools/sfx-check.py             檢查長度、響度、峰值、起頭空白

響度一律量 250Hz 以上最響的 0.1 秒（手機喇叭聽得到的部分），對齊現有同類音效。
"""
import wave, zlib
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "sfx94"
SR = 32000


# ---------- 基本工具 ----------
def N(sec):
    return int(round(sec * SR))


def biquad(x, kind, f, q=0.707):
    """因果濾波（不用零相位，免得起音前面冒出預響）"""
    f = min(max(f, 20.0), SR * 0.45)
    w = 2 * np.pi * f / SR
    c, s = np.cos(w), np.sin(w)
    al = s / (2 * q)
    if kind == "lp":
        b = ((1 - c) / 2, 1 - c, (1 - c) / 2)
    elif kind == "hp":
        b = ((1 + c) / 2, -(1 + c), (1 + c) / 2)
    else:  # bp（峰值 0 dB）
        b = (al, 0.0, -al)
    a0, a1, a2 = 1 + al, -2 * c, 1 - al
    b0, b1, b2 = (v / a0 for v in b)
    a1, a2 = a1 / a0, a2 / a0
    y = np.empty_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x.tolist()):
        o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        y[i] = o
        x2, x1, y2, y1 = x1, v, y1, o
    return y


def band(x, lo, hi):
    return biquad(biquad(x, "hp", lo), "lp", hi)


def env(n, attack, decay, curve=1.0):
    """起音 attack 秒，之後指數衰減到約 -60 dB 用 decay 秒"""
    t = np.arange(n) / SR
    a = np.minimum(1.0, t / max(attack, 1 / SR))
    return a * np.exp(-6.9 * np.maximum(0, t - attack) / max(decay, 1e-3)) ** curve


def add(buf, x, at=0.0, gain=1.0):
    i = N(at)
    if i >= len(buf):
        return buf
    n = min(len(x), len(buf) - i)
    buf[i:i + n] += x[:n] * gain
    return buf


def norm(x):
    return x / (np.abs(x).max() + 1e-9)


def noise(rng, n):
    return rng.uniform(-1, 1, n)


def burst(rng, dur, lo, hi, attack=0.001, decay=None):
    n = N(dur)
    return norm(band(noise(rng, n), lo, hi)) * env(n, attack, decay or dur)


def modes(rng, freqs, decays, amps, dur, attack=0.0008, jitter=0.02):
    """敲擊物體：一組不成整數倍的衰減正弦，每次頻率都偏一點"""
    n = N(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for f, d, a in zip(freqs, decays, amps):
        f = f * (1 + rng.uniform(-jitter, jitter))
        y += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 0.6)) * np.exp(-6.9 * t / d)
    return norm(y) * np.minimum(1, t / attack)


def grains(rng, dur, count, lo, hi, gdur=(0.004, 0.02), bias=1.6):
    """碎屑：很多很短的噪音粒，前面密後面疏"""
    y = np.zeros(N(dur))
    for _ in range(count):
        at = dur * 0.92 * rng.random() ** bias
        g = rng.uniform(*gdur)
        f = np.exp(rng.uniform(np.log(lo), np.log(hi)))
        add(y, burst(rng, g, f * 0.7, f * 1.4), at, rng.uniform(0.25, 1) * (1 - at / dur * 0.6))
    return norm(y)


def path(points, n):
    """時間（0–1）→ 值的折線，做音高、共振峰滑動"""
    xs, ys = zip(*points)
    return np.interp(np.linspace(0, 1, n), xs, ys)


def voice(rng, dur, f0, formants, breath=0.2, rough=0.0, rough_hz=60, jitter=0.02, attack=0.006, decay=None):
    """喉聲：有抖動的鋸齒脈衝＋氣音，再過共振峰。f0 與共振峰可以是折線。"""
    n = N(dur)
    f = path(f0, n) if isinstance(f0, list) else np.full(n, f0, float)
    wob = np.interp(np.arange(n), np.arange(0, n + 256, 256), rng.uniform(-1, 1, len(range(0, n + 256, 256))))
    ph = np.cumsum(f * (1 + jitter * wob)) / SR
    src = 2 * (ph % 1) - 1
    src = src * (1 - breath) + noise(rng, n) * breath * 1.6
    if rough:
        src *= 1 - rough * (0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(rough_hz * (1 + 0.3 * wob)) / SR))
    y = np.zeros(n)
    step = N(0.02)
    for fm, q, g in formants:
        if isinstance(fm, list):  # 滑動共振峰：分段濾再交叉疊接
            track = path(fm, n)
            part = np.zeros(n)
            win = np.hanning(step * 2)
            for i in range(-step, n, step):
                a, b = max(0, i), min(n, i + step * 2)
                seg = biquad(src[max(0, a - step):b], "bp", float(track[min(n - 1, max(0, i + step))]), q)[-(b - a):]
                part[a:b] += seg * win[a - i:b - i]
        else:
            part = biquad(src, "bp", fm, q)
        y += part * g
    return norm(y) * env(n, attack, decay or dur * 1.3)


def asset(rel, rate=1.0, start=0.0, dur=None):
    """讀遊戲裡已有的錄音，rate<1 變低變長"""
    with wave.open(str(ROOT / "assets" / rel), "rb") as w:
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(float) / 32768
    x = x[int(start * sr):]
    pos = np.arange(0, len(x) - 1, rate * sr / SR)
    y = np.interp(pos, np.arange(len(x)), x)
    if dur:
        y = y[:N(dur)]
    fade = min(len(y), N(0.02))
    y[-fade:] *= np.linspace(1, 0, fade)
    return norm(y)


def room(rng, x, wet=0.16, tail=0.18):
    """一點點石牆反射（大的殘響遊戲裡會另外加），讓乾合成不像電子聲"""
    y = np.concatenate([x, np.zeros(N(tail))])
    for ms, g in ((11, 0.55), (19, -0.4), (31, 0.3), (47, -0.22), (71, 0.15)):
        d = N(ms / 1000 * rng.uniform(0.92, 1.08))
        y[d:d + len(x)] += biquad(x, "lp", 3800) * g * wet
    return y


# ---------- 響度與收尾 ----------
def highpass250(x):
    n = len(x)
    M = 1 << int(np.ceil(np.log2(n + SR)))
    f = np.fft.rfftfreq(M, 1 / SR)
    H = 1 / np.sqrt(1 + (250 / np.maximum(f, 1e-3)) ** 8)
    return np.fft.irfft(np.fft.rfft(x, M) * H, M)[:n]


def loud250(x, win=0.1):
    y = highpass250(x)
    w = N(win)
    if len(y) < w:
        y = np.concatenate([y, np.zeros(w - len(y))])
    c = np.concatenate([[0], np.cumsum(y * y)])
    return 10 * np.log10(max((c[w:] - c[:-w]).max() / w, 1e-12))


def true_peak(x):
    n = len(x)
    X = np.fft.rfft(x)
    Y = np.zeros(n * 2 + 1, complex)
    Y[:len(X)] = X
    return 20 * np.log10(max(np.abs(np.fft.irfft(Y, n * 4) * 4).max(), 1e-9))


def finish(x, target, ceiling=-1.6):
    """切掉起頭空白、去直流、收頭尾、對齊響度；峰值超過就軟性壓住"""
    x = biquad(x - x.mean(), "hp", 35)
    nz = np.nonzero(np.abs(x) > np.abs(x).max() * 0.02)[0]
    x = x[max(0, nz[0] - N(0.001)):nz[-1] + N(0.012)].copy()
    fi, fo = N(0.0012), min(len(x) // 3, N(0.025))
    x[:fi] *= np.linspace(0, 1, fi)
    x[-fo:] *= np.linspace(1, 0, fo) ** 2
    top = 10 ** ((ceiling - 0.3) / 20)
    for _ in range(12):
        x = x * 10 ** ((target - loud250(x)) / 20)
        if true_peak(x) <= ceiling:
            break
        knee = top * 0.55
        a = np.abs(x)
        x = np.where(a <= knee, x, np.sign(x) * (knee + (top - knee) * np.tanh((a - knee) / (top - knee))))
    x[:fi] *= np.linspace(0, 1, fi)
    x[-fo:] *= np.linspace(1, 0, fo)
    return x - x.mean() * np.hanning(len(x)) * 2


def save(name, i, x, target):
    x = finish(x, target)
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / f"{name}-{i}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).round().astype("<i2").tobytes())


# ---------- 腳步 ----------
def surface(rng, kind, foot, hard):
    """hard＝鞋底硬度：重甲 1、輕靴 .7、布鞋 .4、狼爪 .25"""
    p = 1.0 if foot == 1 else 0.93  # 左右腳高低不同
    y = np.zeros(N(0.2))
    if kind == "stone":
        add(y, burst(rng, 0.055, 170 * p, 720 * p, 0.001, 0.045), 0, 0.9)
        add(y, burst(rng, 0.014, 1500 * p, 4200 * p, 0.0004), 0, 0.25 + 0.5 * hard)
        add(y, modes(rng, [410 * p, 930 * p, 1420 * p], [0.035, 0.02, 0.015], [1, 0.5, 0.3], 0.05), 0, 0.35)
        add(y, grains(rng, 0.09, 9, 1800, 5200, (0.003, 0.009)), 0.018, 0.13)
    elif kind == "wood":
        add(y, modes(rng, [188 * p, 410 * p, 705 * p, 1090 * p], [0.11, 0.085, 0.05, 0.03], [0.8, 1, 0.55, 0.25], 0.16), 0, 0.95)
        add(y, burst(rng, 0.012, 900, 3200 * p, 0.0004), 0, 0.2 + 0.35 * hard)
        add(y, burst(rng, 0.05, 250, 900, 0.002), 0, 0.3)
        if foot == 2:  # 偶爾的木板嘎一聲
            add(y, voice(rng, 0.085, [(0, 180), (1, 235)], [(640, 8, 1), (1180, 9, 0.5)], breath=0.3, rough=0.7, rough_hz=95, attack=0.02), 0.035, 0.12)
    elif kind == "metal":
        add(y, modes(rng, [612 * p, 1187 * p, 1931 * p, 2860 * p, 3710 * p], [0.15, 0.11, 0.075, 0.05, 0.035], [1, 0.7, 0.45, 0.25, 0.15], 0.19), 0, 0.55 + 0.25 * hard)
        add(y, burst(rng, 0.012, 1800, 6000, 0.0004), 0, 0.35)
        add(y, burst(rng, 0.045, 220 * p, 800, 0.001), 0, 0.6)
    else:  # earth：碎石與草土
        add(y, grains(rng, 0.13, 55, 420 * p, 3400 * p, (0.003, 0.014), 1.3), 0, 0.85)
        add(y, burst(rng, 0.07, 130, 480 * p, 0.004), 0, 0.75)
        add(y, burst(rng, 0.11, 1200, 4600, 0.012, 0.09), 0.012, 0.16)
    return y


def step(rng, kind, who, foot):
    hard = {"builder": 1.0, "mechanic": 0.65, "appraiser": 0.35, "wolf": 0.2}[who]
    if who == "wolf":
        y = np.zeros(N(0.16))
        soft = biquad(surface(rng, kind, foot, 0.1), "lp", 2300 if kind != "metal" else 3400)
        add(y, soft, 0, 0.7)
        add(y, burst(rng, 0.04, 210, 640, 0.003), 0, 0.85)  # 肉墊
        if kind != "earth":  # 爪尖點地
            for k in range(2):
                add(y, burst(rng, 0.005, 2600, 6400, 0.0003), 0.006 + k * rng.uniform(0.009, 0.015), 0.22 - k * 0.07)
        return y
    y = np.zeros(N(0.24))
    add(y, surface(rng, kind, foot, hard), 0)
    if who == "builder":  # 重甲：多一下沉的撞擊和甲片
        add(y, burst(rng, 0.075, 95, 420, 0.002), 0, 0.75)
        add(y, modes(rng, [1730, 2390, 3310], [0.06, 0.05, 0.035], [1, 0.8, 0.5], 0.08, jitter=0.06), 0.016 + 0.004 * foot, 0.15)
        add(y, modes(rng, [2105, 2950], [0.04, 0.03], [1, 0.6], 0.05, jitter=0.08), 0.05, 0.08)
    elif who == "mechanic":  # 輕靴＋腰上工具輕碰
        add(y, modes(rng, [2680, 3920], [0.028, 0.02], [1, 0.5], 0.04, jitter=0.08), 0.026 * foot, 0.07)
    else:  # 布鞋與袍擺
        y = biquad(y, "lp", 2400)
        add(y, burst(rng, 0.15, 900, 3600, 0.03, 0.12), 0.006, 0.17 if foot == 1 else 0.13)
    return y


# ---------- 怪聲：每組一個函式，die=False 是受傷聲；die=True 給 sfx94-die.py 當疊層 ----------
def bone(rng, die, i):
    y = np.zeros(N(0.85 if die else 0.3))
    clack = lambda f: modes(rng, [f, f * 1.73, f * 2.41, f * 3.6], [0.045, 0.028, 0.018, 0.012], [1, 0.65, 0.4, 0.2], 0.06)
    if not die:
        for k, at in enumerate([0, 0.028 + 0.01 * i, 0.075, 0.12][:3 + i % 2]):
            add(y, clack(rng.uniform(620, 1150)), at, 1 - k * 0.17)
        add(y, burst(rng, 0.02, 1200, 5000), 0, 0.5)
    else:
        for k in range(17):
            at = 0.62 * (k / 17) ** 1.25 + rng.uniform(0, 0.025)
            add(y, clack(rng.uniform(380, 1500)), at, rng.uniform(0.45, 1) * (1 - at * 0.55))
        add(y, burst(rng, 0.16, 120, 560, 0.004), 0.36 + 0.03 * i, 0.85)
        add(y, grains(rng, 0.3, 16, 900, 3600), 0.45, 0.22)
    return room(rng, y)


def stone(rng, die, i):
    y = np.zeros(N(1.0 if die else 0.34))
    if not die:
        add(y, burst(rng, 0.09, 260, 2300, 0.0006, 0.07), 0, 0.9)
        add(y, modes(rng, [236, 395, 640], [0.09, 0.06, 0.04], [1, 0.8, 0.5], 0.12), 0, 0.75)
        add(y, grains(rng, 0.22, 20, 700, 3600), 0.02, 0.4)
        add(y, asset("sfx9319/crash-1.wav", 1.25 + 0.1 * i, dur=0.2) * env(N(0.2), 0.001, 0.16)[:len(asset("sfx9319/crash-1.wav", 1.25 + 0.1 * i, dur=0.2))], 0, 0.45)
    else:
        add(y, burst(rng, 0.2, 110, 700, 0.001, 0.16), 0, 1)
        add(y, grains(rng, 0.8, 120, 220, 2600, (0.006, 0.05), 1.4), 0.01, 0.85)
        add(y, biquad(asset("sfx9319/quake-1.wav", 1.3 - 0.12 * i, dur=0.7), "lp", 2400), 0, 0.6)
        for at, f in ((0.24, 205), (0.41, 310), (0.57, 260)):
            add(y, modes(rng, [f, f * 1.66, f * 2.7], [0.07, 0.04, 0.03], [1, 0.6, 0.3], 0.1), at + rng.uniform(-0.03, 0.03), 0.6)
    return room(rng, y)


def paper(rng, die, i):
    def tear(dur, lo, hi):
        n = N(dur)
        stutter = np.repeat(rng.uniform(0, 1, n // 90 + 1) ** 2.2, 90)[:n]  # 一格一格扯開
        return norm(band(noise(rng, n), lo, hi) * stutter) * env(n, 0.003, dur * 1.2)

    y = np.zeros(N(0.9 if die else 0.32))
    if not die:
        add(y, tear(0.17, 900, 6200), 0, 1)
        add(y, tear(0.1, 500, 3000), 0.07 + 0.02 * i, 0.6)
        add(y, asset(f"sfx9319/foe-paper-{1 + i % 2}.wav", 1.3, dur=0.22), 0, 0.5)
    else:
        add(y, tear(0.34, 800, 5600), 0, 1)
        add(y, asset(f"sfx9319/foe-paper-{1 + i % 2}.wav", 0.82), 0.02, 0.6)
        for k in range(9):  # 紙頁一張張飄落
            at = 0.24 + k * 0.065 + rng.uniform(-0.02, 0.02)
            add(y, burst(rng, 0.055, 600 + 120 * k % 700, 3400, 0.012), at, 0.6 * (1 - k / 12))
        add(y, burst(rng, 0.1, 180, 700, 0.003), 0, 0.45)
    return room(rng, y)


def ink(rng, die, i):
    def bubble(f, dur):
        n = N(dur)
        ph = np.cumsum(path([(0, f), (1, f * rng.uniform(1.6, 2.6))], n)) / SR
        return np.sin(2 * np.pi * ph) * env(n, 0.002, dur) * np.hanning(n * 2)[n:]

    y = np.zeros(N(0.85 if die else 0.34))
    add(y, burst(rng, 0.06, 220, 1700, 0.001), 0, 0.9)
    add(y, grains(rng, 0.12, 14, 700, 2800, (0.004, 0.012)), 0.004, 0.45)
    if not die:
        for k in range(5):
            add(y, bubble(rng.uniform(260, 720), rng.uniform(0.022, 0.05)), 0.012 + k * 0.032 + rng.uniform(0, 0.012), 0.75 - k * 0.09)
        add(y, asset(f"sfx9319/foe-ink-{1 + i % 2}.wav", 1.35, dur=0.24), 0, 0.5)
    else:
        for k in range(18):
            at = 0.03 + 0.55 * (k / 18) ** 1.15 + rng.uniform(0, 0.02)
            add(y, bubble(rng.uniform(180, 620) * (1 - at * 0.5), rng.uniform(0.03, 0.075)), at, 0.8 * (1 - at))
        add(y, asset(f"sfx9319/foe-ink-{1 + i % 2}.wav", 0.85), 0, 0.65)
        add(y, burst(rng, 0.5, 200, 950, 0.05, 0.45), 0.08, 0.35)
    return room(rng, y)


def iron(rng, die, i):
    def clank(f, d):
        return modes(rng, [f, f * 1.47, f * 2.09, f * 2.56, f * 3.93, f * 5.1],
                     [d, d * 0.8, d * 0.65, d * 0.5, d * 0.35, d * 0.25], [1, 0.8, 0.65, 0.45, 0.25, 0.15], d * 1.3, jitter=0.035)

    y = np.zeros(N(1.05 if die else 0.38))
    if not die:
        add(y, clank(430 + 45 * i, 0.22), 0, 0.85)
        add(y, burst(rng, 0.016, 1400, 6000), 0, 0.6)
        add(y, burst(rng, 0.06, 180, 700), 0, 0.5)
        add(y, asset(f"sfx9319/guard-{1 + i}.wav", 0.9, dur=0.22), 0, 0.4)
    else:
        for at, f, g in ((0, 340, 1), (0.21, 505, 0.7), (0.34, 275, 0.85), (0.52, 610, 0.45), (0.61, 390, 0.35)):
            add(y, clank(f * (1 + 0.04 * i), 0.3), at + rng.uniform(0, 0.02), g)
            add(y, burst(rng, 0.014, 1200, 5200), at, g * 0.45)
        add(y, burst(rng, 0.2, 100, 520, 0.002), 0.33, 0.85)
        add(y, grains(rng, 0.45, 30, 1500, 5200, (0.003, 0.01)), 0.1, 0.22)
    return room(rng, y)


def spirit(rng, die, i):
    y = np.zeros(N(1.15 if die else 0.46))
    if not die:
        add(y, voice(rng, 0.34, [(0, 500 + 40 * i), (0.2, 560), (1, 360)], [([(0, 780), (1, 520)], 6, 1), (1150, 8, 0.6), (2700, 9, 0.18)],
                     breath=0.72, jitter=0.05, attack=0.012), 0, 1)
        add(y, asset(f"sfx9319/foe-spell-{1 + i % 2}.wav", 1.2, dur=0.2)[::-1], 0, 0.28)
        add(y, burst(rng, 0.05, 500, 2200, 0.001), 0, 0.35)
    else:
        for det, g in ((1.0, 1.0), (1.189, 0.45), (0.707, 0.4)):  # 三條不同高低的嘆氣疊在一起
            add(y, voice(rng, 0.95, [(0, 560 * det), (0.12, 610 * det), (1, 205 * det)],
                         [([(0, 820), (0.5, 560), (1, 330)], 6, 1), ([(0, 1200), (1, 760)], 8, 0.55)],
                         breath=0.66, jitter=0.06, attack=0.015, rough=0.25, rough_hz=7), rng.uniform(0, 0.025), g)
        add(y, asset("sfx9319/mist-1.wav", 0.75, dur=0.9), 0.05, 0.3)
        add(y, burst(rng, 0.06, 400, 1900), 0, 0.3)
    return room(rng, y, 0.3, 0.25)


def bird(rng, die, i):
    def caw(dur, f):
        return voice(rng, dur, [(0, f * 0.85), (0.15, f * 1.12), (1, f * 0.72)], [(1080, 5, 1), (1900, 6, 0.55), (2700, 7, 0.5), (640, 5, 0.45)],
                     breath=0.34, rough=0.75, rough_hz=68, jitter=0.07, attack=0.004)

    def flap():
        return burst(rng, 0.07, 130, 900, 0.018)

    y = np.zeros(N(0.85 if die else 0.3))
    if not die:
        add(y, caw(0.17 + 0.02 * i, 590 + 60 * i), 0, 1)
        add(y, flap(), 0.1, 0.35)
    else:
        add(y, caw(0.2, 640), 0, 1)
        add(y, caw(0.28, 470 - 30 * i), 0.27, 0.75)
        for k, at in enumerate((0.06, 0.16, 0.34, 0.5, 0.62)):
            add(y, flap(), at + rng.uniform(-0.02, 0.02), 0.6 - k * 0.07)
        add(y, burst(rng, 0.12, 150, 600), 0.66, 0.45)
    return room(rng, y)


def bug(rng, die, i):
    def chitter(dur, rate, g=1.0):
        y = np.zeros(N(dur))
        at = 0.0
        while at < dur - 0.012:
            f = rng.uniform(1500, 3600)
            add(y, modes(rng, [f, f * 1.9], [0.008, 0.005], [1, 0.6], 0.012, attack=0.0004), at, rng.uniform(0.4, 1))
            at += rng.uniform(0.7, 1.35) / rate
        return norm(y) * g

    y = np.zeros(N(0.85 if die else 0.32))
    if not die:
        add(y, burst(rng, 0.2, 2300, 7400, 0.006, 0.17), 0, 0.65)  # 嘶
        add(y, chitter(0.17 + 0.03 * i, 72), 0.006, 0.8)
        add(y, burst(rng, 0.035, 300, 1300), 0, 0.7)
    else:
        add(y, grains(rng, 0.24, 46, 800, 4200, (0.003, 0.016), 1.8), 0, 1)  # 外殼碎裂
        add(y, burst(rng, 0.09, 160, 800), 0, 0.8)
        add(y, burst(rng, 0.55, 2000, 6800, 0.04, 0.45), 0.08, 0.36)
        for k, at in enumerate((0.3, 0.46, 0.63)):  # 腳抽動
            add(y, chitter(0.06, 85), at + rng.uniform(-0.02, 0.02) + 0.01 * i, 0.55 - 0.13 * k)
    return room(rng, y)


def wood(rng, die, i):
    def knock(f, d):
        return modes(rng, [f, f * 2.17, f * 3.46, f * 5.2], [d, d * 0.7, d * 0.45, d * 0.3], [1, 0.75, 0.4, 0.18], d * 1.3, jitter=0.03)

    y = np.zeros(N(0.95 if die else 0.32))
    if not die:
        add(y, knock(225 + 22 * i, 0.12), 0, 1)
        add(y, burst(rng, 0.02, 800, 4200), 0, 0.55)
        add(y, grains(rng, 0.1, 9, 1200, 4400), 0.012, 0.28)
        add(y, asset("sfx90/rack-click-1.wav", 0.8 + 0.08 * i, dur=0.18), 0, 0.3)
    else:
        add(y, burst(rng, 0.035, 500, 5200, 0.0004), 0, 1)  # 劈裂
        add(y, knock(180, 0.16), 0, 0.9)
        add(y, grains(rng, 0.45, 44, 900, 4800, (0.003, 0.016)), 0.01, 0.55)
        add(y, biquad(asset("sfx90/frame-fall-1.wav", 1.15 - 0.08 * i, dur=0.7), "lp", 5000), 0.04, 0.55)
        for at, f, g in ((0.26, 300, 0.6), (0.43, 205, 0.7), (0.57, 355, 0.35)):
            add(y, knock(f, 0.1), at + rng.uniform(-0.03, 0.03), g)
    return room(rng, y)


def flesh(rng, die, i):
    y = np.zeros(N(0.85 if die else 0.3))
    add(y, burst(rng, 0.07, 130, 620, 0.001), 0, 0.9)
    add(y, grains(rng, 0.07, 10, 600, 2200, (0.004, 0.01)), 0.003, 0.3)
    if not die:
        add(y, voice(rng, 0.17, [(0, 205 + 20 * i), (0.25, 235 + 20 * i), (1, 150)], [(560, 4, 1), (1020, 6, 0.7), (2350, 8, 0.22)],
                     breath=0.28, rough=0.55, rough_hz=44, jitter=0.07), 0.008, 0.95)
    else:
        add(y, voice(rng, 0.55, [(0, 230), (0.15, 255 - 25 * i), (1, 82)], [([(0, 640), (1, 400)], 4, 1), ([(0, 1150), (1, 720)], 6, 0.65), (2300, 8, 0.16)],
                     breath=0.34, rough=0.6, rough_hz=36, jitter=0.09, attack=0.012), 0.012, 1)
        add(y, burst(rng, 0.17, 100, 480, 0.003), 0.45, 0.85)
        add(y, grains(rng, 0.2, 12, 500, 1900), 0.47, 0.2)
    add(y, asset(f"sfx9319/light-{1 + i}.wav", 0.72, dur=0.14), 0, 0.2)
    return room(rng, y)


GROUPS = {"bone": bone, "paper": paper, "stone": stone, "ink": ink, "iron": iron,
          "spirit": spirit, "bird": bird, "bug": bug, "wood": wood, "flesh": flesh}


# ---------- 掉寶與金色信鬼 ----------
def bell(rng, f, dur, soft=1.0):
    """教堂鐘的泛音列：嗡音、基音、小三度、五度、名義音，每條都有微微的拍音"""
    y = np.zeros(N(dur))
    for k, d, a in ((0.5, 1.0, 0.35), (1.0, 0.8, 1.0), (1.19, 0.65, 0.6), (1.5, 0.5, 0.35), (2.0, 0.45, 0.55), (2.74, 0.28, 0.3), (4.07, 0.16, 0.18)):
        add(y, modes(rng, [f * k, f * k * 1.004], [dur * d * soft] * 2, [1, 0.7], dur, attack=0.0015, jitter=0.002), 0, a)
    add(y, burst(rng, 0.018, f * 3, min(9000, f * 14)), 0, 0.5)
    return norm(y)


def crystals(rng, dur, count, lo=2300, hi=6200, bias=1.0):
    y = np.zeros(N(dur))
    for _ in range(count):
        f = np.exp(rng.uniform(np.log(lo), np.log(hi)))
        at = dur * 0.8 * rng.random() ** bias
        add(y, modes(rng, [f, f * 1.83], [0.09, 0.05], [1, 0.4], 0.11), at, rng.uniform(0.2, 0.7))
    return norm(y)


def choir(rng, dur, notes):
    y = np.zeros(N(dur))
    for f in notes:
        for det in (0.996, 1.005):
            add(y, voice(rng, dur, [(0, f * det * 0.97), (0.1, f * det), (1, f * det)], [(620, 5, 1), (1040, 7, 0.55), (2500, 9, 0.14)],
                         breath=0.16, jitter=0.012, attack=0.16, decay=dur * 1.6), rng.uniform(0, 0.02), 0.5)
    n = len(y)
    return norm(y) * np.minimum(1, (n - np.arange(n)) / (n * 0.35))


def loot_rare(rng):
    y = np.zeros(N(1.25))
    add(y, bell(rng, 440, 1.2, 0.95), 0, 0.85)
    add(y, bell(rng, 659, 0.9, 0.85), 0.16, 0.55)
    add(y, crystals(rng, 0.8, 22), 0.07, 0.3)
    return room(rng, y, 0.3, 0.3)


def loot_legend(rng):
    y = np.zeros(N(2.2))
    add(y, bell(rng, 293.7, 2.1), 0, 0.9)
    add(y, burst(rng, 0.3, 90, 460, 0.004), 0, 0.55)
    add(y, choir(rng, 1.8, [293.7, 349.2, 440]), 0.06, 0.55)
    add(y, bell(rng, 587.3, 1.5), 0.42, 0.6)
    add(y, bell(rng, 880, 1.2), 0.78, 0.45)
    add(y, crystals(rng, 1.6, 46, bias=1.3), 0.3, 0.32)
    return room(rng, y, 0.35, 0.35)


def coins(rng, dur, count, fade=True):
    y = np.zeros(N(dur))
    for k in range(count):
        f = rng.uniform(2100, 3900)
        at = dur * 0.85 * k / count + rng.uniform(0, 0.03)
        add(y, modes(rng, [f, f * 1.41, f * 2.23], [0.07, 0.05, 0.03], [1, 0.7, 0.4], 0.09, jitter=0.04), at,
            rng.uniform(0.45, 1) * (1 - 0.75 * k / count if fade else 1))
    return norm(y)


def heh(rng, f, dur=0.09):
    return voice(rng, dur, [(0, f * 1.15), (1, f * 0.82)], [(820, 6, 1), (1650, 7, 0.75), (2900, 9, 0.3)],
                 breath=0.42, rough=0.35, rough_hz=55, jitter=0.05, attack=0.012)


def goldimp_in(rng):
    y = np.zeros(N(1.0))
    add(y, coins(rng, 0.55, 15, False), 0, 0.7)
    for at, f, g in ((0.22, 390, 0.8), (0.34, 460, 0.9), (0.46, 565, 1.0), (0.63, 500, 0.75)):
        add(y, heh(rng, f), at, g)
    add(y, burst(rng, 0.24, 400, 3000, 0.1), 0, 0.3)
    return room(rng, y, 0.25, 0.25)


def goldimp_out(rng):
    y = np.zeros(N(0.95))
    n = N(0.4)
    w = noise(rng, n)
    sweep = np.zeros(n)
    for k in range(8):  # 由低到高的一陣風：分段換濾波頻率
        a, b = k * n // 8, min(n, (k + 2) * n // 8)
        sweep[a:b] += biquad(w[a:b], "bp", 500 * 1.32 ** k, 2.2) * np.hanning(b - a)
    add(y, norm(sweep), 0, 0.85)
    add(y, burst(rng, 0.03, 600, 3600), 0, 0.5)
    add(y, coins(rng, 0.7, 14), 0.08, 0.5)
    for at, f, g in ((0.3, 600, 0.7), (0.43, 510, 0.5), (0.57, 430, 0.32)):
        add(y, heh(rng, f, 0.085), at, g)
    return room(rng, y, 0.3, 0.3)


# 目標響度（250Hz 以上，最響 0.1 秒，dBFS）：腳步對齊 land(-17)／jump(-16)，
# 怪受傷對齊 foe-paper／light(-13)，倒下（sfx94-die.py）對齊 kill(-14)，掉寶對齊 loot-get／level-up(-11)
STEP_LEVEL = {"builder": -16.0, "mechanic": -17.4, "appraiser": -18.2, "wolf": -18.4}
HURT_LEVEL, DIE_LEVEL = -13.0, -13.5


def seeded(*key):
    return np.random.default_rng(zlib.crc32("/".join(map(str, key)).encode()))


def main():
    for kind in ("stone", "wood", "metal", "earth"):
        for who, level in STEP_LEVEL.items():
            for foot in (1, 2):
                save(f"step-{kind}-{who}", foot, step(seeded("step", kind, who, foot), kind, who, foot), level)
    for name, make in GROUPS.items():
        for i in range(2):
            save(f"foe-{name}-hurt", i + 1, make(seeded(name, "hurt", i), False, i), HURT_LEVEL)
    for name, make, level in (("loot-rare", loot_rare, -11.4), ("loot-legend", loot_legend, -11.0),
                              ("goldimp-in", goldimp_in, -12.0), ("goldimp-out", goldimp_out, -12.4)):
        save(name, 1, make(seeded(name)), level)
    files = sorted(OUT.glob("*.wav"))
    print(len(files), "檔", round(sum(f.stat().st_size for f in files) / 1e6, 2), "MB")


if __name__ == "__main__":
    main()
