#!/usr/bin/env python3
"""v96 重做盲聽被挑出來的十組音效：揮鎚像打鼓、暴擊像敲鐵罐、存檔燈像硬幣鈴、怪揮刀太尖、預兆像布料聲、擋下與輕碰太尖、蟲怪受傷刺耳。
素材＝VCSL 與 VSCO 2 CE 的真實錄音（CC0：大鼓、鐵砧、管鐘、鑼、豎琴）＋濾波噪音；響度對齊舊檔，換了不必重調混音。

    SMP=<取樣資料夾> python tools/sfx96-make.py        寫到 assets/sfx96/"""
import glob, importlib.util, os, sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt
ROOT = Path(__file__).resolve().parent.parent; OUT = ROOT / 'assets/sfx96'; OLD = ROOT / 'assets/sfx9319'
SR = 32000; SMP = os.environ['SMP']; R = np.random.default_rng(960)
spec = importlib.util.spec_from_file_location('chk', ROOT / 'tools/sfx-check.py'); chk = importlib.util.module_from_spec(spec); spec.loader.exec_module(chk)
D = SMP + '/vcsl/Membranophones/Struck Membranophones/'; I = SMP + '/vcsl/Idiophones/Struck Idiophones/'


def smp(path, semi=0, sec=2.0, at=0):
    """讀錄音、切掉前面空白、移調（連長度一起變，像真的換一個更大的東西）"""
    x, sr = sf.read(path, always_2d=True); x = x.mean(1); r = int(round(SR * 1000 / 2 ** (semi / 12))); g = np.gcd(r, sr * 1000)
    a = int(np.argmax(np.abs(x) > np.abs(x).max() * .08)); x = x[max(0, a - 40) + int(at * sr):][:int(sec * sr * 2 ** (semi / 12)) + sr // 10]
    n = int(len(x) * SR / sr / 2 ** (semi / 12)); lp = min(.45 * sr, .45 * SR * 2 ** (semi / 12)); x = sosfilt(butter(4, lp, fs=sr, output='sos'), x)
    y = np.interp(np.arange(n) * len(x) / n, np.arange(len(x)), x); return y / (np.abs(y).max() + 1e-9)


def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f, fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def dec(n, t, a=.001): k = np.arange(n) / SR; return np.minimum(1, k / a) * np.exp(-np.maximum(0, k - a) / t)
def mixdown(sec, *parts):
    y = np.zeros(int(sec * SR))
    for x, at, g in parts: i = int(at * SR); m = min(len(x), len(y) - i); y[i:i + m] += x[:m] * g
    return y


def whoosh(sec, f0, f1, f2, peak=.5, width=.6):
    """空氣被掃開：噪音的中心頻率先升後降，音量像東西從身邊掠過"""
    n = int(sec * SR); t = np.arange(n) / n; peak = max(peak, 1 / n); x = R.standard_normal(n); f = np.where(t < peak, f0 + (f1 - f0) * (t / peak) ** 1.4, f1 + (f2 - f1) * np.clip((t - peak) / (1 - peak), 0, 1) ** .7)
    y = np.zeros(n); lo = bd = 0.0; q = width
    for i in range(n):                                                      # 狀態變數濾波器：頻率逐格改
        g = 2 * np.sin(np.pi * min(f[i], SR / 6.5) / SR); lo += g * bd; h = x[i] - lo - q * bd; bd += g * h; y[i] = bd
    e = np.where(t < peak, (t / peak) ** 2.2, np.clip(1 - (t - peak) / (1 - peak), 0, 1) ** 1.6); return y / np.abs(y).max() * e


def swing(i):                                                               # 大鎚：低、寬、慢，像推開一大團空氣；沒有刀的尖聲
    s = (.38, .4, .46, .44)[i]; k = (1, .92, .74, .82)[i]
    return mixdown(s, (lp(whoosh(s, 110 * k, 380 * k, 120 * k, .56, .42), 900 * k), 0, 1), (lp(whoosh(s, 60, 150 * k, 70, .6, .5), 260), 0, .8), (lp(whoosh(s, 260 * k, 800 * k, 300 * k, .54, .6), 1300 * k), 0, .28))


def hit(i):                                                                 # 實心：大鼓的低頻＋碎石＋一點骨頭
    drum = smp(D + 'Bass Drum 2/bassdrum_hit_' + ('f', 'ff', 'f', 'ff')[i] + '.wav', (2, 0, -1, 1)[i], .4); drum *= dec(len(drum), .075, .0005)
    n = int(.3 * SR); grit = lp(R.standard_normal(n), 1500) * dec(n, .028) + .5 * lp(R.standard_normal(n), 900) * dec(n, .07, .004)
    crack = bp(R.standard_normal(n), 700, 2300) * dec(n, .011, .0004); an = lp(smp(I + f'Anvil/Anvil_Hit{i % 3 + 1}_v3_rr1_Mid.wav', -13, .3), 1300); an *= dec(len(an), .035)
    return mixdown(.4, (drum, 0, 1), (grit / np.abs(grit).max(), 0, .62), (crack / np.abs(crack).max(), 0, .4), (an / np.abs(an).max(), .002, .22))


def crit(i):                                                                # 暴擊疊在命中上：石甲與骨頭一起裂開；不放任何金屬
    n = int(.36 * SR); y = np.zeros(n)
    for t, g, f in ((0, 1, 1300), (.013 + .005 * i, .8, 1900), (.034, .75, 900), (.061 + .009 * i, .5, 1500), (.098, .35, 1100), (.142, .2, 800)):
        m = n - int(t * SR); c = bp(R.standard_normal(m), f * .55, f * 1.5, 1) * dec(m, .009 + .006 * R.random(), .0004); y[n - m:] += c / np.abs(c).max() * g
    low = smp(D + 'Bass Drum 2/bassdrum_hit_ff.wav', 7 - i * 2, .3); low *= dec(len(low), .06, .0005); rub = lp(R.standard_normal(n), 420) * dec(n, .09, .01)
    return mixdown(.36, (y / np.abs(y).max(), 0, 1), (low, 0, .8), (rub / np.abs(rub).max(), 0, .5))


def save(i):                                                                # 存檔燈：火「呼」地亮起來；鐘只剩很遠很低的一點影子
    n = int(.95 * SR); t = np.arange(n) / SR; fire = lp(R.standard_normal(n), 700) * (1 - np.exp(-t / .07)) * np.exp(-t / .2); lick = lp(np.abs(R.standard_normal(n)), 18); fire *= .5 + lick / lick.max()
    pop = np.zeros(n)
    for q in (.05, .19, .3, .47): m = n - int(q * SR); pop[n - m:] += bp(R.standard_normal(m), 500, 1500) * dec(m, .006) * R.uniform(.2, .5)
    bell = lp(smp(I + 'Tubular Bells 1/chimes_C3_pp_rr2.wav', -10, 1.2), 520, 4); bell *= dec(len(bell), .3, .06)
    return mixdown(1.1, (fire / np.abs(fire).max(), 0, 1), (pop, 0, .5), (bell / np.abs(bell).max(), .1, .3))


def blade(i):                                                               # 怪揮刀：一陣寬寬的風，尾巴帶布料；不放金屬（會聽成電鋸）
    s = (.34, .38, .31, .42)[i]; k = (1, .82, 1.15, .72)[i]; n = int(s * SR); cloth = bp(R.standard_normal(n), 250, 1200, 1) * dec(n, .05, s * .45)
    return mixdown(s, (lp(whoosh(s, 260 * k, 1050 * k, 320 * k, (.4, .5, .36, .46)[i], 1.15), 2300), 0, 1), (lp(whoosh(s, 110, 360 * k, 130, .45, .8), 700), 0, .8), (cloth / np.abs(cloth).max(), 0, .22))


def warn(i):                                                                # 預兆：低低的吸氣聲越來越近，底下一層鼓皮摩擦，最後收緊
    n = int((.42, .4, .44, .41)[i] * SR); t = np.arange(n) / n; f = ('2', '7', '10', '12')[i]; k = (1, .9, 1.1, .82)[i]
    rub = smp(D + f'Bass Drum 2/bassdrum_rub{f}.wav', (7, 5, 9, 4)[i], .5, .1); rub = np.pad(rub, (0, max(0, n - len(rub))))[:n]; rub = bp(rub, 160, 900)
    breath = bp(R.standard_normal(n), 420 * k, 1500 * k, 1); breath *= .75 + .25 * np.sin(2 * np.pi * 31 * k * np.arange(n) / SR); g = np.minimum(1, (1 - t) * n / (.045 * SR))
    return (breath / np.abs(breath).max() * t ** 1.6 + .7 * rub / np.abs(rub).max() * t ** .8) * g


def loot(i):                                                                # 撿到東西：布袋一收、低音豎琴撥一下（往下，不是往上的提示音）
    n = int(.16 * SR); cloth = bp(R.standard_normal(n), 300, 1400) * dec(n, .035, .012); h = [smp(SMP + '/vsco/Strings/Harp/KSHarp_B3_mf.wav', s, .8) for s in (3, -2)]; h = [lp(x, 1500) * dec(len(x), .22) for x in h]
    return mixdown(.6, (cloth / np.abs(cloth).max(), 0, .6), (h[0], .03, .6), (h[1], .11, 1))


def guard(i):                                                               # 打在盾上：厚木板包鐵，悶而重，不叮
    d = smp(sorted(glob.glob(glob.escape(D) + 'Frame Drum/HDrumL_Hit_*.wav'))[i], (-4, -6, -3)[i], .3); d = lp(d, 1400) * dec(len(d), .06, .0005); n = int(.2 * SR); wood = bp(R.standard_normal(n), 380, 1300) * dec(n, .016, .0004)
    an = lp(smp(I + f'Anvil/Anvil_Hit{i + 1}_v1_rr1_Mid.wav', -21, .3), 1100); an *= dec(len(an), .07); return mixdown(.36, (d / np.abs(d).max(), 0, 1), (wood / np.abs(wood).max(), 0, .7), (an / np.abs(an).max(), .003, .28))


def light(i):                                                               # 輕輕碰到：指節敲石頭
    n = int(.18 * SR); a = bp(R.standard_normal(n), (420, 520, 360)[i], (1500, 1700, 1300)[i]) * dec(n, .014, .0004); b = lp(R.standard_normal(n), 420) * dec(n, .035, .001); return mixdown(.2, (a / np.abs(a).max(), 0, 1), (b / np.abs(b).max(), 0, .7))


def bug(i):                                                                 # 蜘蛛受傷：甲殼凹進去、裡面是濕的；不要尖叫
    n = int(.24 * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for q, g in ((0, 1), (.021, .6), (.05 + .01 * i, .45)): m = n - int(q * SR); y[n - m:] += bp(R.standard_normal(m), 600, 1800) * dec(m, .007, .0004) * g
    f = (520 - 60 * i) * np.exp(-t * 5) + 90; wet = np.sin(2 * np.pi * np.cumsum(f) / SR) * (.6 + .4 * np.sin(2 * np.pi * 43 * t)) * dec(n, .05, .008); gush = bp(R.standard_normal(n), 250, 1100) * dec(n, .06, .015)
    return mixdown(.26, (y / np.abs(y).max(), 0, .9), (wet, .004, .45), (gush / np.abs(gush).max(), .01, .6))


SET = {'swing-hammer': (swing, 4), 'hit-hammer': (hit, 4), 'crit': (crit, 2), 'save-chime': (save, 1), 'foe-blade': (blade, 4), 'foe-warn': (warn, 4), 'loot-get': (loot, 1), 'guard': (guard, 3), 'light': (light, 3), 'foe-bug-hurt': (bug, 2)}
if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (f, k) in SET.items():
        ref = -13.0 if name == 'foe-bug-hurt' else float(np.mean([chk.loud250(*chk.load(p)[:2]) for p in sorted(OLD.glob(f'{name}-[0-9].wav'))]))
        for i in range(k):
            y = f(i); y = hp(y, 45); y -= y.mean(); q = int(.03 * SR); y[-q:] *= np.linspace(1, 0, q)
            for _ in range(5):                                              # 對齊舊檔響度；太尖的峰用軟限幅收住
                y *= 10 ** ((ref - chk.loud250(y, SR)) / 20); top = 10 ** (-1.4 / 20); over = np.abs(y) > .55; y = np.where(over, np.sign(y) * (.55 + (top - .55) * np.tanh((np.abs(y) - .55) / (top - .55))), y)
            sf.write(OUT / f'{name}-{i + 1}.wav', y, SR, subtype='PCM_16'); print(f'{name}-{i + 1}', round(len(y) / SR, 2), 'loud', round(chk.loud250(y, SR), 1), 'ref', round(ref, 1), 'tp', round(chk.true_peak(y), 1))
