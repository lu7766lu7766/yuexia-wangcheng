#!/usr/bin/env python3
"""v94 每種怪的倒下聲：把素材疊成 assets/sfx94/die-<怪>-{1,2}.mp3。

    python3 tools/sfx94-die.py 素材資料夾              全部重做
    python3 tools/sfx94-die.py 素材資料夾 hound ghost   只做指定的
    接著跑 python3 tools/sfx-check.py

素材有三種來源（都可商用或自製）：
  m:名稱-種子   MOSS-SoundEffect v2.0（Apache-2.0）的原始段落，素材資料夾＝tools/sfx94-moss.py 產出的 mossfoe/
  old:材質-n    前一版本專案自己合成的倒下聲（從 git 取）。盲聽時 bug 那段聽成木箱、wood 那段聽成鐵盔甲，所以換著用
  a:路徑        遊戲裡已有的錄音；其餘是這裡與 sfx94-make.py 用程式合成的
收尾（去空白、對齊響度、壓峰值）沿用 sfx94-make.py。需要 numpy 與 ffmpeg。
"""
import importlib.util, subprocess, sys, tempfile, wave
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("mk", ROOT / "tools" / "sfx94-make.py")
mk = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mk)
SR, N, OUT = mk.SR, mk.N, mk.OUT
OLD_REV = "dcc8d5f"  # 換掉之前的倒下聲在這一版
MOB_MAX, GUARD_MAX = 1.3, 1.8
MOB_LEVEL, GUARD_LEVEL = -13.6, -12.6  # 250Hz 以上最響 0.1 秒；對齊 kill(-14) ±2
SRC = None


def decode(args, data=None):
    raw = subprocess.run(["ffmpeg", "-v", "error", *args, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], input=data, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def source(name):
    kind, rest = name.split(":", 1)
    if kind == "m":
        return decode(["-i", str(SRC / f"{rest}.wav")])
    if kind == "old":
        mat, n = rest.rsplit("-", 1)
        blob = subprocess.run(["git", "-C", str(ROOT), "show", f"{OLD_REV}:assets/sfx94/foe-{mat}-die-{n}.wav"], capture_output=True, check=True).stdout
        return decode(["-i", "pipe:0"], blob)
    path = ROOT / "assets" / rest
    if path.exists():
        return decode(["-i", str(path)])
    # 已經換成 mp3 或移除的舊素材：從 git 取
    blob = subprocess.run(["git", "-C", str(ROOT), "show", f"{OLD_REV}:assets/{rest}"], capture_output=True, check=True).stdout
    return decode(["-i", "pipe:0"], blob)


def onset(x, ratio=0.08):
    """切掉起頭的空白：包絡第一次超過峰值的 ratio"""
    w = N(0.008)
    e = np.sqrt(np.convolve(x * x, np.ones(w) / w, "same"))
    return x[max(0, int(np.argmax(e > e.max() * ratio)) - N(0.003)):]


def L(src, at=0.0, gain=1.0, rate=1.0, start=0.0, dur=None, lp=None, hp=None, fade=0.3, rev=False):
    """一層素材。src＝來源字串或已合成好的陣列；rate<1 變低變長；fade＝尾端淡出比例"""
    def make():
        x = source(src) if isinstance(src, str) else np.array(src, float)
        if np.abs(x).max() < 0.02:
            raise SystemExit(f"素材是空白：{src}")
        x = onset(x)[N(start):]
        if rate != 1:
            x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
        if dur:
            x = x[:N(dur)].copy()
        if lp:
            x = mk.biquad(x, "lp", lp)
        if hp:
            x = mk.biquad(x, "hp", hp)
        n = int(len(x) * fade)
        if n:
            x = x.copy()
            x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 1.5
        if rev:
            x = x[::-1]
        return x * 10 ** ((-14 - mk.loud250(x)) / 20), at, gain
    return make


# ---------- 程式合成的招牌層 ----------
def clacks(rng, times, lo, hi, long=1.0):
    """幾根骨頭各敲一下地板"""
    y = np.zeros(N(max(times) + 0.2))
    for k, at in enumerate(times):
        f = rng.uniform(lo, hi)
        mk.add(y, mk.modes(rng, [f, f * 1.73, f * 2.41, f * 3.6], [0.07 * long, 0.045 * long, 0.025, 0.015], [1, 0.6, 0.35, 0.2], 0.09 * long), at, 1 - k * 0.1)
        mk.add(y, mk.burst(rng, 0.012, 1400, 5200), at, 0.35)
    return y


def rolling(rng, dur, lo, hi, n=14):
    """小碎片越滾越慢、越小聲"""
    y = np.zeros(N(dur + 0.08))
    for k in range(n):
        at = dur * (k / n) ** 1.7
        f = rng.uniform(lo, hi)
        mk.add(y, mk.modes(rng, [f, f * 1.9], [0.025, 0.015], [1, 0.5], 0.035), at + rng.uniform(0, 0.015), (1 - k / n) ** 1.3 + 0.1)
    return y


def thump(rng, f=95, dur=0.3):
    """身體或重物落地的悶響（含 250Hz 以上的敲擊面，手機也聽得到）"""
    y = np.zeros(N(dur))
    mk.add(y, mk.burst(rng, dur, f * 0.7, f * 5, 0.002), 0, 1)
    mk.add(y, mk.modes(rng, [f * 1.4, f * 2.9, f * 4.3], [dur * 0.7, dur * 0.4, dur * 0.3], [1, 0.6, 0.3], dur), 0, 0.8)
    mk.add(y, mk.burst(rng, 0.03, 600, 2400), 0, 0.35)
    return y


def sigh(rng, dur=1.1, up=False):
    """只有氣音的嘆息：噪音過人聲的共振峰，沒有喉音（才不像野獸）；up＝尾端被吸走"""
    n = N(dur)
    x = mk.noise(rng, n)
    y = np.zeros(n)
    step = N(0.025)
    win = np.hanning(step * 2)
    for i in range(0, n - step * 2, step):
        p = i / n
        f1, f2 = (700 - 260 * p, 1200 - 300 * p) if not up else (480 + 500 * p * p, 900 + 1300 * p * p)
        seg = x[max(0, i - step):i + step * 2]
        part = mk.biquad(seg, "bp", f1, 5) + 0.6 * mk.biquad(seg, "bp", f2, 7) + 0.15 * mk.biquad(seg, "bp", 2900, 6)
        y[i:i + step * 2] += part[-step * 2:] * win
    t = np.linspace(0, 1, n)
    shape = np.minimum(1, t / 0.12) * ((1 - t) ** 1.4 if not up else np.where(t < 0.82, 0.35 + 0.65 * t, (1 - t) / 0.18))
    return mk.norm(y) * shape


def flaps(rng, times, weak=True):
    y = np.zeros(N(max(times) + 0.12))
    for k, at in enumerate(times):
        mk.add(y, mk.burst(rng, 0.09, 180, 1300 - k * 180 if weak else 1500, 0.025), at, 1 - k * 0.22)
    return y


def spring(rng, f=240, dur=0.6):
    """彈簧迸開：音高彈上彈下的金屬抖音"""
    n = N(dur)
    t = np.arange(n) / SR
    pitch = f * (1 + 0.55 * np.sin(2 * np.pi * 17 * t * (1 + t)) * np.exp(-t * 3.5))
    ph = 2 * np.pi * np.cumsum(pitch) / SR
    y = sum(a * np.sin(k * ph) * np.exp(-t * d) for k, a, d in ((1, 1, 5), (2.76, 0.7, 7), (5.4, 0.45, 9), (8.9, 0.25, 12)))
    mk.add(y, mk.burst(rng, 0.015, 2000, 7000), 0, 1.5)
    return mk.norm(y)


def gears(rng, dur=0.8, n=11):
    """齒輪掉在石地上，叮噹滾開"""
    y = np.zeros(N(dur + 0.15))
    for k in range(n):
        f = rng.uniform(1100, 2900)
        at = dur * (k / n) ** 1.4 + rng.uniform(0, 0.03)
        mk.add(y, mk.modes(rng, [f, f * 1.47, f * 2.56], [0.09, 0.06, 0.04], [1, 0.7, 0.4], 0.11, jitter=0.05), at, 1 - 0.7 * k / n)
    return y


def bubbles(rng, dur=0.8, n=9, lo=180, hi=560):
    y = np.zeros(N(dur + 0.1))
    for k in range(n):
        d = rng.uniform(0.04, 0.09)
        m = N(d)
        f = rng.uniform(lo, hi)
        ph = np.cumsum(mk.path([(0, f), (1, f * rng.uniform(1.7, 2.6))], m)) / SR
        b = np.sin(2 * np.pi * ph) * mk.env(m, 0.004, d) * np.minimum(1, (m - np.arange(m)) / (m * 0.15))
        mk.add(y, b, dur * (k / n) + rng.uniform(0, 0.04), 1 - 0.55 * k / n)
    return y


def squeal(rng, f=1500, dur=0.42):
    """小鬼的尖細怪叫"""
    return mk.voice(rng, dur, [(0, f * 0.9), (0.2, f * 1.3), (0.55, f * 1.05), (1, f * 0.55)], [(1500, 5, 1), (2700, 7, 0.8), (3900, 8, 0.4)],
                    breath=0.25, rough=0.6, rough_hz=48, jitter=0.09, attack=0.008)


def splash(rng, dur=0.42):
    """重物拍進水裡：一下水花，再零星滴落"""
    y = np.zeros(N(dur))
    mk.add(y, mk.burst(rng, 0.3, 1200, 7500, 0.006, 0.24), 0, 0.9)
    mk.add(y, mk.burst(rng, 0.14, 250, 1600, 0.001), 0, 1.0)
    for k in range(16):
        m = N(0.03)
        f = rng.uniform(700, 2200)
        drop = np.sin(2 * np.pi * np.cumsum(mk.path([(0, f), (1, f * 1.7)], m)) / SR) * mk.env(m, 0.001, 0.028)
        mk.add(y, drop, 0.05 + (dur - 0.1) * (k / 16) ** 1.2, 0.5 * (1 - k / 20))
    return y


def rip(rng, dur=0.45):
    """厚布一口氣撕開：一格一格斷線，聲音越扯越高"""
    n = N(dur)
    x = mk.noise(rng, n) * np.repeat(rng.uniform(0.05, 1, n // 170 + 1) ** 1.6, 170)[:n]
    y = np.zeros(n)
    step = N(0.04)
    for k, a in enumerate(range(0, n, step)):
        seg = x[max(0, a - step):a + step]
        y[a:a + step] = mk.biquad(seg, "bp", 650 * (1 + 2.2 * a / n), 1.3)[-len(y[a:a + step]):]
    return mk.norm(y) * np.minimum(1, np.arange(n) / (n * 0.12)) * np.minimum(1, (n - np.arange(n)) / (n * 0.1))


def glass(rng, dur=0.5):
    """玻璃摔碎：清脆的一下加一地碎片"""
    y = np.zeros(N(dur))
    mk.add(y, mk.burst(rng, 0.09, 2800, 9000, 0.0004, 0.07), 0, 1)
    for k in range(34):
        f = rng.uniform(2600, 7800)
        mk.add(y, mk.modes(rng, [f, f * 1.52], [0.06, 0.03], [1, 0.5], 0.07), dur * 0.8 * rng.random() ** 2, rng.uniform(0.15, 0.7))
    return y


def pluck(rng, f, dur=0.55, keep=0.994):
    """弓弦繃斷（撥弦模型）：一聲「蹦」，弦音抖著往下掉"""
    n = N(dur)
    y = np.zeros(n)
    p = int(SR / f)
    y[:p] = rng.uniform(-1, 1, p)
    for k in range(p + 1, n):
        y[k] = keep * 0.5 * (y[k - p] + y[k - p - 1])
    t = np.arange(n) / SR
    bend = t + 0.012 * np.sin(2 * np.pi * 19 * t) * np.exp(-t * 4) - 0.05 * t * t
    y = np.interp(np.clip(bend, 0, dur), t, y)
    mk.add(y, mk.burst(rng, 0.012, 1800, 7000), 0, 0.8)
    return mk.norm(y)


def rumble(rng, dur=0.6):
    """石球滾過來：低沉的隆隆聲，一圈一圈越轉越快"""
    n = N(dur)
    t = np.arange(n) / SR
    turn = np.sin(np.pi * np.cumsum(7 + 14 * t / dur) / SR) ** 2
    y = mk.norm(mk.band(mk.noise(rng, n), 90, 700)) + 0.35 * mk.norm(mk.band(mk.noise(rng, n), 900, 2200)) * turn
    return y * (0.25 + 0.75 * turn) * np.minimum(1, t / 0.2 + 0.2) * np.minimum(1, (dur - t) / 0.03)


def knock(rng, f, dur=0.3):
    """一根大骨頭砸在石地上：空心的「叩」"""
    y = mk.modes(rng, [f, f * 2.32, f * 3.9, f * 5.8], [dur * 0.7, dur * 0.35, dur * 0.2, dur * 0.12], [1, 0.75, 0.45, 0.25], dur, jitter=0.01)
    mk.add(y, mk.burst(rng, 0.02, 700, 4200), 0, 0.8)
    return mk.norm(y)


def flutter(rng, dur=0.6, rate=22):
    """紙張漫天翻飛：連續的沙沙聲，忽大忽小"""
    n = N(dur)
    t = np.arange(n) / SR
    knots = max(3, int(dur * rate))
    amp = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, knots), rng.uniform(0.08, 1, knots) ** 1.5)
    y = mk.norm(mk.band(mk.noise(rng, n), 1300, 7000)) * amp
    return y * np.minimum(1, t / 0.04) * np.minimum(1, (dur - t) / (dur * 0.35))


def sheets(rng, dur=0.8, n=12):
    """一疊信紙撒開、一張張落地：把真的紙張錄音切成小片，錯開時間與高低"""
    src = [onset(source(k)) for k in ("m:paper-1", "m:pageflip-1", "m:imp-1")]
    y = np.zeros(N(dur + 0.3))
    for k in range(n):
        x = src[k % 3]
        a = int(rng.uniform(0, 0.4) * len(x))
        m = N(rng.uniform(0.07, 0.17))
        c = np.interp(np.arange(0, m, rng.uniform(0.8, 1.35)), np.arange(m), np.resize(x[a:a + m], m))
        c = mk.norm(c) * np.hanning(len(c)) ** 0.5
        mk.add(y, mk.biquad(c, "hp", 500), dur * (k / n) ** 1.15 + rng.uniform(0, 0.03), (1 - 0.6 * k / n) * rng.uniform(0.6, 1))
    return y


# ---------- 配方：每種怪的兩個版本（i＝0、1） ----------
def skeleton(r, i):
    return [L("m:wings-2", 0, 1.0, rate=1 - 0.07 * i, dur=1.0), L(thump(r, 110, 0.22), 0.02, 0.55),  # 整副骨架散下來
            L("old:bone-%d" % (i + 1), 0.28, 0.85), L("m:frame-0", 0.6 + 0.04 * i, 0.55, rate=1.1), L(rolling(r, 0.35, 900, 2100), 0.85, 0.3)]


def hound(r, i):
    return [L("a:sfx94/foe-bone-hurt-%d.wav" % (i + 1), 0, 0.9), L("a:sfx94/foe-bone-hurt-%d.wav" % (2 - i), 0.09, 0.7, rate=0.9),
            L("m:yelp-0", 0.25, 1.5, rate=1.25 + 0.12 * i), L(rolling(r, 0.25, 900, 2100, 7), 0.72, 0.3)]  # 短短的骨頭，再一聲嗚咽


def archer(r, i):
    return [L(pluck(r, 165 + 30 * i), 0, 1.4), L("m:bowsnap-0", 0, 0.5, dur=0.3, rate=1.3),  # 弦先崩開、抖一陣
            L("a:sfx94/foe-bone-hurt-%d.wav" % (i + 1), 0.5, 0.9), L("m:frame-0", 0.6, 0.65, rate=1.05 + 0.1 * i), L(rolling(r, 0.25, 900, 2000, 7), 0.92, 0.25)]

def gargoyle(r, i):
    stone = "a:sfx94/foe-stone-hurt-%d.wav"
    return [L(flaps(r, [0, 0.13], weak=False), 0, 1.0), L(stone % (i + 1), 0.24, 1.0, rate=0.9), L(thump(r, 100, 0.3), 0.25, 0.8),  # 拍翅，石身撞地
            L("m:giantbone-%d" % (0 if i == 0 else 4), 0.28, 1.3, dur=0.8), L("m:golem-4", 0.34, 0.7, dur=0.7), L(clacks(r, [0, 0.16, 0.31], 180, 330, 1.2), 0.5, 0.5), L(rolling(r, 0.35, 600, 1500), 0.8, 0.35)]  # 石塊接連砸落

def boneguard(r, i):
    iron, stone = "a:sfx94/foe-iron-hurt-%d.wav" % (i + 1), "a:sfx94/foe-stone-hurt-%d.wav" % (i + 1)
    return [L("a:sfx94/foe-bone-hurt-%d.wav" % (i + 1), 0, 0.9), L("a:sfx94/foe-bone-hurt-%d.wav" % (2 - i), 0.1, 0.8, rate=0.85),  # 骨頭一歪
            L(stone, 0.34, 1.0, rate=0.75), L(iron, 0.34, 1.0, rate=0.55), L(iron, 0.62, 0.55, rate=0.62), L(iron, 0.76, 0.3, rate=0.66),  # 重盾哐啷彈兩下
            L("m:bookslam-2", 0.34, 0.8, rate=0.85)]

def rollbug(r, i):
    stone = "a:sfx94/foe-stone-hurt-%d.wav"
    roll = [L(stone % (1 + (k + i) % 2), at, 0.3 + 0.1 * k, rate=0.55 + 0.03 * k, dur=0.12) for k, at in enumerate((0, 0.16, 0.29, 0.4, 0.48))]
    return roll + [L(rumble(r, 0.56), 0, 0.8), L("a:sfx94/foe-bug-hurt-%d.wav" % (i + 1), 0.6, 1.1),  # 石球滾近，硬殼啪地壓爛
                   L(mk.grains(r, 0.18, 50, 700, 3800, (0.004, 0.018), 1.9), 0.6, 0.9), L("m:fishflop-1", 0.62, 0.55, dur=0.25)]

def imp(r, i):
    return [L("m:goblin-4", 0, 1.5, dur=0.6, rate=1.0 + 0.08 * i),  # 尖細怪叫
            L(sheets(r, 0.6, 10), 0.42, 0.9)]  # 信紙撒落一地

def merman(r, i):
    return [L("a:sfx94/foe-flesh-hurt-%d.wav" % (i + 1), 0, 0.7), L(splash(r), 0, 1.1), L(thump(r, 95, 0.28), 0.01, 0.8),  # 濕重拍地
            L("m:gargle-4", 0.4, 0.85, dur=0.75, rate=1.3 + 0.1 * i), L(bubbles(r, 0.5, 8, 130, 330), 0.45, 0.6)]  # 喉嚨咕嚕


def raven(r, i):
    return [L("m:%s" % ("raven-0" if i == 0 else "caw-0"), 0, 2.4, dur=1.15, fade=0.2), L(flaps(r, [0.0, 0.11, 0.2]), 0.75, 0.25),  # 一聲短啼、亂拍翅膀
            L(thump(r, 150, 0.2), 1.02, 0.45)]  # 掉在地上、落羽

def ghost(r, i):
    return [L(sigh(r, 0.85), 0, 1.0), L(sigh(r, 0.62, up=True), 0.55 + 0.04 * i, 0.75),
            L("m:ghost-%d" % (0 if i == 0 else 2), 0, 0.3, dur=1.1, hp=500, rate=1.15), L("a:sfx9319/mist-1.wav", 0.1, 0.18, rate=0.85, dur=0.8, rev=True)]


def spider(r, i):
    bug = "a:sfx94/foe-bug-hurt-%d.wav"
    return [L(bug % (i + 1), 0, 1.0, rate=0.8), L(mk.grains(r, 0.14, 40, 600, 3400, (0.004, 0.016), 1.8), 0.24, 1.2),  # 嘶——啪嘰
            L("m:fishflop-1", 0.25, 0.7, dur=0.2), L(bug % (2 - i), 0.45, 0.7, rate=1.15), L("m:arrow-3", 0.55, 1.0, dur=0.55, rate=0.85 + 0.1 * i)]  # 腳亂抓

def clockwork(r, i):
    return [L(spring(r, 230 + 50 * i), 0, 1.0), L("m:spring-4", 0, 0.55, dur=0.45), L("m:clockwork-%d" % (4 if i == 0 else 0), 0.08, 0.5, dur=0.9),
            L(gears(r, 0.75), 0.28, 0.85), L(thump(r, 130, 0.2), 0.3, 0.45)]


def mimic(r, i):
    return [L("a:sfx90/frame-fall-1.wav", 0, 0.8, rate=0.95 - 0.05 * i), L("old:bug-%d" % (i + 1), 0, 1.0, rate=0.8), L(thump(r, 95, 0.4), 0.03, 0.7),  # 木箱爆開
            L(rolling(r, 0.6, 900, 2600, 18), 0.38, 0.9), L(clacks(r, [0, 0.19, 0.3], 1900, 3400), 0.55, 0.35), L(mk.coins(r, 0.5, 9), 0.5, 0.3)]  # 零錢叮噹滾開

def inkslime(r, i):
    return [L("m:inkslime-%d" % (0 if i == 0 else 5), 0, 1.0, dur=0.9, rate=0.95), L("m:inkslime-1", 0.1, 0.55),
            L("old:ink-%d" % (i + 1), 0, 0.6), L(bubbles(r, 0.55, 8), 0.4, 0.55)]


def quill(r, i):
    return [L("old:wood-%d" % (i + 1), 0, 1.0), L("m:armor-%d" % (4 if i == 0 else 1), 0.05, 0.65, dur=0.9), L(thump(r, 110, 0.22), 0.3, 0.45)]


def grimoire(r, i):
    return [L("m:bookslam-3", 0, 0.7, dur=0.32, rate=1.1 - 0.08 * i), L("m:paper-1", 0.05, 0.5, dur=0.3), L("m:bookslam-2", 0.34, 1.6, rate=1 - 0.06 * i, dur=0.6),  # 翻頁、「砰」闔上
            L(thump(r, 90 + 8 * i, 0.3), 0.36, 1.0), L(sheets(r, 0.4, 5), 0.66, 0.45)]

def snakehead(r, i):
    hiss = mk.burst(r, 0.34, 3200, 8200, 0.04, 0.4)
    return [L(hiss, 0, 0.8), L("m:hiss-0", 0, 0.7, dur=0.34, rate=1.1 + 0.1 * i), L("m:crack-0", 0.28, 1.0, rate=1.2),
            L("m:gargoyle-%d" % (2 if i == 0 else 1), 0.3, 0.8, dur=0.55, rate=1.25), L(thump(r, 170, 0.18), 0.33, 0.6), L(rolling(r, 0.35, 1200, 2800, 10), 0.5, 0.5)]


def rubble(r, i):
    return [L("m:golem-%d" % (4 if i == 0 else 5), 0, 0.85, dur=1.2, hp=140), L("old:stone-%d" % (i + 1), 0, 0.9, rate=0.85),
            L(clacks(r, [0, 0.17, 0.3, 0.52, 0.64], 170, 340, 1.2), 0.12, 0.6), L(rolling(r, 0.4, 600, 1600), 0.7, 0.35)]


def portrait(r, i):
    wood = "a:sfx94/foe-wood-hurt-%d.wav"
    return [L(wood % (i + 1), 0, 1.1), L(wood % (2 - i), 0.09, 0.8, rate=0.85),  # 畫框啪地裂開
            L(rip(r, 0.55 + 0.04 * i), 0.32, 1.3), L("m:rip-%d" % (2 if i == 0 else 4), 0.34, 0.35, dur=0.5)]  # 畫布一路撕到底

def ink(r, i):
    return [L("m:fishflop-1", 0, 1.0, rate=0.82 + 0.06 * i), L("m:rocks3-1", 0.2, 0.7, dur=0.8), L("m:fishflop-0", 0.55, 0.8, rate=0.85, dur=1.1),
            L("old:ink-%d" % (i + 1), 0.05, 0.7, rate=0.85), L(bubbles(r, 0.8, 11, 180, 480), 0.75, 0.6)]


def guard_mason(r, i):
    return [L("m:crack-0", 0, 0.9, rate=0.85), L("m:golem-%d" % (5 if i == 0 else 4), 0.06, 0.8, hp=130), L("old:stone-%d" % (i + 1), 0.05, 0.85, rate=0.75),
            L(thump(r, 85, 0.45), 0.42, 0.9), L(clacks(r, [0, 0.24, 0.42, 0.55], 190, 260, 1.4), 0.75, 0.55), L(rolling(r, 0.5, 500, 1300), 1.15, 0.4)]  # 石頭掉下來滾


def guard_frame(r, i):
    return [L("old:bug-%d" % (i + 1), 0, 1.0, rate=0.72), L("a:sfx94/foe-wood-hurt-%d.wav" % (i + 1), 0, 0.9, rate=0.65), L(thump(r, 85, 0.45), 0.02, 0.8),  # 大木框崩裂
            L(rip(r, 0.65), 0.52 + 0.04 * i, 1.15), L("a:sfx94/foe-wood-hurt-%d.wav" % (2 - i), 1.18, 0.75, rate=0.8), L(thump(r, 110, 0.25), 1.2, 0.5)]


def guard_headless(r, i):
    return [L(thump(r, 62, 0.8), 0, 1.3), L(thump(r, 110, 0.3), 0.01, 0.8), L("m:headless-%d" % (1 if i == 0 else 4), 0, 0.5, hp=110, dur=0.7),  # 巨大身體轟然倒地
            L(mk.biquad(glass(r, 0.65), "lp", 8500), 0.62 + 0.04 * i, 1.05), L(mk.modes(r, [520, 1240, 1980], [0.16, 0.1, 0.07], [1, 0.6, 0.3], 0.2), 0.62 + 0.04 * i, 0.35)]  # 提燈摔碎


def messenger(r, i):
    return [L(thump(r, 88, 0.35), 0, 0.9), L("m:pageflip-1", 0.05, 0.6),  # 單膝跪下、斗篷落地
            L("m:paper-1", 0.18, 0.7, rate=0.9), L(sheets(r, 1.25, 26), 0.25, 1.3)]  # 一整袋信撒滿地

def nameless(r, i):
    out = [L(mk.bell(r, 110, 1.6, 0.9), 0, 0.12)]
    for k, (at, f) in enumerate(((0, 150), (0.34, 118), (0.58, 172), (1.02, 100))):  # 四根巨骨一根根砸下，不整齊
        out += [L(knock(r, f * (1 + 0.07 * i), 0.36), at, 1.0), L(thump(r, 72, 0.34), at, 0.95),
                L("a:sfx94/foe-bone-hurt-%d.wav" % (1 + (k + i) % 2), at, 0.6, rate=0.5)]
    return out


MOBS = dict(skeleton=skeleton, hound=hound, archer=archer, gargoyle=gargoyle, boneguard=boneguard, rollbug=rollbug, imp=imp, merman=merman,
            raven=raven, ghost=ghost, spider=spider, clockwork=clockwork, mimic=mimic, inkslime=inkslime, quill=quill, grimoire=grimoire,
            snakehead=snakehead, rubble=rubble, portrait=portrait)
GUARDS = {"ink": ink, "guard-mason": guard_mason, "guard-frame": guard_frame, "guard-headless": guard_headless, "messenger": messenger, "nameless": nameless}


def boss_of(base, tail, hit=0.7):
    """小怪兼守衛：同一套聲音放慢放低，前面加一下重擊，後面同材質再來一段"""
    def make(r, i):
        def body():
            x = build(base, r, i)
            x = np.interp(np.arange(0, len(x) - 1, 0.9), np.arange(len(x)), x)
            return x * 10 ** ((-14 - mk.loud250(x)) / 20), 0.0, 1.0
        return [body, L(thump(r, 70, 0.4), 0, hit), *tail(r, i)]
    return make


BOSSES = {
    "boss-skeleton": boss_of(skeleton, lambda r, i: [L("old:bone-%d" % (2 - i), 0.95, 0.7, rate=0.85), L(clacks(r, [0, 0.13, 0.31], 700, 1500), 1.1, 0.5), L(rolling(r, 0.4, 800, 1900), 1.25, 0.35)], 0.5),
    "boss-gargoyle": boss_of(gargoyle, lambda r, i: [L("m:golem-4", 0.85, 1.0, dur=0.8, rate=0.85), L(thump(r, 75, 0.4), 0.86, 0.7)]),
    "boss-imp": boss_of(imp, lambda r, i: [L("m:goblin-4", 0.5, 0.6, dur=0.5, rate=0.78), L(sheets(r, 0.7, 12), 0.9, 0.8)], 0.5),
    "boss-grimoire": boss_of(grimoire, lambda r, i: [L("m:bookslam-2", 0.85, 0.9, rate=0.82, dur=0.6), L(sheets(r, 0.6, 9), 1.1, 0.6)]),
}


def build(recipe, rng, i):
    layers = [layer() for layer in recipe(rng, i)]
    y = np.zeros(max(N(at) + len(x) for x, at, _ in layers))
    for x, at, g in layers:
        mk.add(y, x, at, g)
    return y


def render(name, recipe, i):
    guard = name in GUARDS or name in BOSSES
    rng = mk.seeded("die", name, i)
    y = mk.room(rng, build(recipe, rng, i), 0.1, 0.1)
    y = y - mk.biquad(y, "lp", 170) * 0.45  # 手機喇叭放不出的低頻少一點，響度留給聽得到的部分
    limit = N(GUARD_MAX if guard else MOB_MAX) - N(0.03)
    if len(y) > limit:
        y = y[:limit].copy()
        n = N(0.22)
        y[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    y = mk.finish(y, GUARD_LEVEL if guard else MOB_LEVEL, -2.5)  # mp3 解碼後峰值會再高一點
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        with wave.open(tmp.name, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((np.clip(y, -1, 1) * 32767).round().astype("<i2").tobytes())
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmp.name, "-c:a", "libmp3lame", "-b:a", "80k", "-ar", str(SR), "-ac", "1", "-map_metadata", "-1",
                        str(OUT / f"die-{name}-{i + 1}.mp3")], check=True)
    return len(y) / SR


def main(argv):
    global SRC
    if not argv:
        raise SystemExit(__doc__)
    SRC = Path(argv[0])
    every = {**MOBS, **BOSSES, **GUARDS}
    for name in argv[1:] or every:
        print(name, *(f"{render(name, every[name], i):.2f}" for i in range(2)), flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
