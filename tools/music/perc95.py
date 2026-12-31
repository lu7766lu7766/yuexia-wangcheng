"""第 2 版配樂的打擊聲：鐵錘、鐵鏈、框鼓、大鼓，全部程式合成（不用音色庫的爵士鼓組）。

高頻刻意壓在 3 kHz 以下：2～6 kHz 的音頭留給撿取、命中、解謎成功的提示音。
render(events, seconds, sec_per_beat) → 立體聲陣列；events＝[(拍, 種類, 力度 0～127)]。"""
import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000


def _band(x, lo, hi):
    return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)


def _low(x, f, order=4):
    return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)


def _t(sec):
    return np.arange(int(sec * SR)) / SR


def _fadein(x, ms=2.0):
    n = int(SR * ms / 1000)
    x[:n] *= np.linspace(0, 1, n)
    return x


def hammer(rng):
    """鐵錘落在鐵砧上：低沉的撞擊＋幾個不成倍數的金屬分音，衰減快。"""
    t = _t(.7)
    f = 58 + 60 * np.exp(-t * 35)
    thud = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11)
    metal = sum(a * np.sin(2 * np.pi * hz * t + rng.uniform(0, 6.3)) * np.exp(-t * d)
                for hz, a, d in ((318, .55, 16), (547, .42, 20), (883, .30, 26), (1391, .16, 34), (2130, .05, 48)))
    hit = _band(rng.standard_normal(len(t)), 250, 2400) * np.exp(-t * 90)
    return _fadein(_low(thud + metal * .55 + hit * .7, 3000))


def chain(rng, sec=.34):
    """鐵鏈拖過石地：一串很短、很悶的小撞擊。"""
    t = _t(sec + .12)
    x = np.zeros(len(t))
    for _ in range(int(sec * 55)):
        a = int(rng.uniform(0, sec) * SR)
        g = _t(.03)
        hz = rng.uniform(620, 1700)
        click = (np.sin(2 * np.pi * hz * g) * .6 + rng.standard_normal(len(g)) * .5) * np.exp(-g * 230)
        x[a:a + len(g)] += click[:len(x) - a] * rng.uniform(.25, 1)
    x = _low(_band(x, 450, 2600), 3000)
    return _fadein(x * np.sin(np.linspace(0, np.pi, len(x))) ** .5 * .5)


def frame(rng):
    """框鼓：鼓皮幾個振動模態＋手掌拍上去的悶響。"""
    t = _t(.6)
    skin = sum(a * np.sin(2 * np.pi * 108 * m * t) * np.exp(-t * d) for m, a, d in ((1, 1, 9), (1.59, .6, 13), (2.14, .4, 17), (2.65, .28, 22)))
    slap = _band(rng.standard_normal(len(t)), 220, 1100) * np.exp(-t * 45)
    return _fadein(_low(skin * .8 + slap * .9, 2800))


def great(rng):
    """大鼓：很低、尾巴長；250 Hz 以上留一記鼓皮聲讓手機喇叭聽得到。"""
    t = _t(1.3)
    f = 48 + 30 * np.exp(-t * 18)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.6)
    skin = sum(np.sin(2 * np.pi * hz * t) * np.exp(-t * 12) * a for hz, a in ((131, .5), (187, .32), (263, .22)))
    slap = _band(rng.standard_normal(len(t)), 180, 750) * np.exp(-t * 28)
    return _fadein(_low(body + skin + slap * .8, 2000), 4)


KITS = dict(hammer=(hammer, .62, -.18), chain=(chain, .55, .32), frame=(frame, .55, .12), great=(great, .85, 0.0))


def render(events, seconds, sec_per_beat, seed=95):
    rng = np.random.default_rng(seed)
    n = int(round(seconds * SR))
    out = np.zeros((n, 2))
    bank = {k: [f(rng) for _ in range(4)] for k, (f, _, _) in KITS.items()}
    count = {k: 0 for k in KITS}
    for beat, kind, vel in events:
        a = int(round((beat * sec_per_beat + rng.uniform(-.004, .004)) * SR))
        if a < 0 or a >= n:
            continue
        _, level, pan = KITS[kind]
        s = bank[kind][count[kind] % 4]
        count[kind] += 1
        s = s[:n - a] * level * (vel / 127) ** 1.6
        out[a:a + len(s), 0] += s * min(1, 1 - pan)
        out[a:a + len(s), 1] += s * min(1, 1 + pan)
    return out
