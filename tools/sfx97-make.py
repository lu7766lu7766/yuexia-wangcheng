#!/usr/bin/env python3
"""v95 打擊音效重做（使用者：「打怪的音效太可愛，都走俐落一點，要配合武器」）。
舊檔的毛病是量出來的：3000Hz 以上幾乎是零、從起頭到最響要 25～60 毫秒、尾巴拖 200 毫秒而且有音高，聽起來像泡泡和鈴。
新的規則：命中 6 毫秒內到頂、90 毫秒內收乾淨、沒有音高；鎚子＝碎石加悶重低頻，匕首＝薄刃劃過加一點肉聲，法杖＝炸裂不帶鈴聲。

素材全部是 CC0 真實錄音（OpenGameArt）：100 CC0 wood/metal SFX、100 CC0 SFX、75 CC0 breaking falling hit、
RPG sounds（Kenney）、Swishes、37 hits/punches、20 sword sound effects、40 CC0 water splash slime。

    SMP=<素材資料夾> python tools/sfx97-make.py        寫到 assets/sfx97/，並對齊舊檔響度"""
import importlib.util, os
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt
ROOT = Path(__file__).resolve().parent.parent; OUT = ROOT / 'assets/sfx97'; SR = 32000; R = np.random.default_rng(970)
spec = importlib.util.spec_from_file_location('chk', ROOT / 'tools/sfx-check.py'); chk = importlib.util.module_from_spec(spec); spec.loader.exec_module(chk)
BANK = {p.name.split('.mp3')[0] if p.name.endswith('.flac') else p.stem: p for p in Path(os.environ['SMP']).rglob('*') if p.suffix in ('.ogg', '.wav', '.flac') and not p.name.startswith('._')}


def flt(x, lo=None, hi=None, o=2):
    if lo: x = sosfilt(butter(o, lo, 'high', fs=SR, output='sos'), x)
    if hi: x = sosfilt(butter(o, min(hi, SR * .47), fs=SR, output='sos'), x)
    return x


def nz(y):                                                                  # 各層用「最響 20 毫秒的能量」對齊，混音比例才等於聽到的比例
    w = int(.02 * SR); c = np.concatenate([[0], np.cumsum(np.concatenate([y, np.zeros(w)]) ** 2)]); return y / (np.sqrt((c[w:] - c[:-w]).max() / w) + 1e-9) * .3


def rec(name, semi=0, dec=None, hold=0, lo=None, hi=None, rise=0):
    """一段錄音：從最響處往前找起音點開始（rise＝起音前多留幾秒，給揮動聲用），移調、濾波、照 dec 秒收掉"""
    x, sr = sf.read(BANK[name], always_2d=True); x = x.mean(1); e = np.sqrt(np.convolve(x * x, np.ones(sr // 400) / (sr // 400), 'same')); pk = int(e.argmax())
    a = pk
    while a > 0 and e[a] > e[pk] * .18: a -= 1
    a = max(0, a - int(rise * sr)); x = x[a:]; k = 2 ** (semi / 12); n = int(len(x) * SR / sr / k)
    y = np.interp(np.arange(n) * len(x) / n, np.arange(len(x)), flt2(x, sr, min(.45 * sr, .45 * SR * k))); y = flt(y, lo, hi)
    if dec: t = np.arange(n) / SR; y = y * np.exp(-np.maximum(0, t - hold) / dec)
    q = min(n, 24); y[:q] *= np.linspace(0, 1, q); return nz(y)


def flt2(x, sr, f): return sosfilt(butter(4, f, fs=sr, output='sos'), x)
def noise(sec, lo, hi, dec, att=.0004): n = int(sec * SR); t = np.arange(n) / SR; y = flt(R.standard_normal(n), lo, hi) * np.minimum(1, t / att) * np.exp(-t / dec); return nz(y)
def thump(f0, f1, dec, sec=.25): n = int(sec * SR); t = np.arange(n) / SR; f = f1 + (f0 - f1) * np.exp(-t / .018); return nz(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / dec) * np.minimum(1, t / .001))
def mix(sec, *parts):
    y = np.zeros(int(sec * SR))
    for x, at, g in parts: i = int(at * SR); m = min(len(x), len(y) - i); y[i:i + m] += x[:m] * g
    return y


# ---------- 戰士：鐵鎚 ----------
def swing_hammer(i):                                                        # 大團空氣被推開，低而快；最響點跟舊檔一樣在出手那一刻
    s = ('swish-9', 'swish-10', 'swish-11', 'swish-13')[i]; at = (.125, .115, .15, .135)[i]
    x = rec(s, (-13, -12, -16, -15)[i], hi=2600); p = int(np.abs(x).argmax()); lead = max(0, at - p / SR); x = x[max(0, p - int(at * SR)):]
    air = noise(.34, 90, 700, .09, at); return mix((.34, .34, .4, .38)[i], (x, lead, 1), (air, 0, .45))
def hit_hammer(i):                                                          # 砸實：碎石的「喀」＋鐵頭的「哐」只留一瞬＋胸口的低頻
    body = rec(('hit23', 'hit10', 'slam_01', 'hit24')[i], (0, -2, -3, -1)[i], .045, .01, lo=80, hi=2600)
    stone = rec(('bfh1_rock_hit_01', 'bfh1_breaking_02', 'bfh1_hit_03', 'bfh1_hit_01')[i], (-3, -5, -2, -4)[i], .032, lo=500)
    iron = rec(('hammer_04', 'hammer_02', 'hammer_03', 'hammer_01')[i], (-7, -9, -8, -10)[i], .016, lo=700, hi=7000)
    return mix(.3, (body, 0, .6), (stone, .001, 1), (iron, 0, .55), (thump(170, 70, .028), 0, .45))
# ---------- 盜賊：匕首（檔名沿用 wrench） ----------
def swing_dagger(i):                                                        # 薄刃劃開空氣：短、細、乾
    x = rec(('swish-1', 'swish-3', 'swish-5', 'swish-7')[i], (3, 4, 2, 5)[i], .05, .03, lo=900); edge = noise(.12, 3800, 11000, .022, .02)
    return mix(.17, (x, 0, 1), (edge, 0, .3))
def hit_dagger(i):                                                          # 刷地切進去：刀口＋一點肉聲，不叮
    cut = rec(('knifeSlice2', 'sword.4', 'knifeSlice2', 'sword.7')[i], (0, -6, -3, -7)[i], (.042, .03, .042, .03)[i], (.012, .006, .012, .006)[i], lo=900, hi=(9500, 5500, 9500, 5000)[i])
    meat = rec(('chop', 'bfh1_hit_08', 'bfh1_hit_04', 'chop')[i], (-4, 0, -3, -6)[i], .03, hi=4500)
    return mix(.2, (cut, 0, 1), (noise(.05, 1800, 9000, .008), 0, .4), (meat, .006, .5), (thump(220, 110, .018, .1), .004, .2))
def throw_dagger(i):                                                        # 第三下：整把刀掃過去，尾巴收得快
    x = rec(('sword.2', 'sword.9')[i], (-2, -4)[i], .075, .04, lo=700, hi=10000); return mix(.26, (x, .01, 1), (rec('swish-4', -3, .08, .04, lo=300), 0, .7))
# ---------- 法師：法杖 ----------
def cast(i):                                                                # 法球離手：空氣被點燃「呼」一下，沒有鈴
    n = int(.24 * SR); t = np.arange(n) / SR; fire = flt(R.standard_normal(n), 110, 1700) * np.minimum(1, t / .022) ** 2 * np.exp(-np.maximum(0, t - .03) / .05)
    crackle = np.zeros(n)
    for q in np.sort(R.uniform(.01, .13, 7)): m = n - int(q * SR); crackle[n - m:] += flt(R.standard_normal(m), 2200, 8000) * np.exp(-np.arange(m) / SR / .0035) * R.uniform(.3, 1)
    x = rec(('swish-2', 'swish-6', 'swish-8', 'swish-12')[i], -9, .07, .03, hi=2600); return mix(.25, (nz(fire), 0, 1), (nz(crackle), 0, .11), (x, 0, .35), (thump(120, 55, .05, .2), .012, .45))
def cast_heavy(i): return mix(.42, (cast(i), 0, .7), (rec('explosion', -4 - i * 2, .11, .03, hi=2400), .02, .8), (thump(150, 55, .06, .3), .015, .5))
def hit_magic(i):                                                           # 炸裂：一聲脆響、往下塌的悶爆，尾巴是火星不是水晶
    crack = rec(('shot_01', 'bfh1_hit_10', 'shot_02', 'bfh1_hit_12')[i], (-9, -8, -10, -9)[i], .028, .004, lo=350, hi=6500)
    boom = rec(('explosion', 'hit_03', 'explosion', 'hit_03')[i], (-5, -8, -8, -5)[i], .07, .02, hi=2000)
    n = int(.24 * SR); spark = np.zeros(n)                                  # 火星：越來越稀的細小爆點
    for q in .012 + .2 * np.sort(R.random(16)) ** 1.6: m = n - int(q * SR); spark[n - m:] += flt(R.standard_normal(m), 1800, 9000) * np.exp(-np.arange(m) / SR / .003) * (1 - q / .24) * R.uniform(.4, 1)
    return mix(.3, (crack, 0, .65), (boom, 0, 1), (noise(.2, 180, 1700, .05, .003), .004, .6), (nz(spark), 0, .08), (thump(140, 48, .055), 0, .85))
def hit_magic_heavy(i): return mix(.52, (hit_magic(i), 0, .8), (rec('explosion', -7 - i, .14, .05, hi=1900), .006, .9), (rec('bfh1_breaking_02', -8, .09, .02, hi=5000), .02, .5), (thump(150, 52, .07, .35), 0, .8))
# ---------- 狼爪、共用 ----------
def swing_claw(i): return mix(.2, *[(rec(('swish-3', 'swish-5', 'swish-7')[(i + k) % 3], -1 - k, .035, .02, lo=1300), .022 * k, 1 - .2 * k) for k in range(3)])
def hit_claw(i):                                                            # 三道爪痕連著撕過去
    return mix(.22, *[(rec(('knifeSlice2', 'sword.5')[(i + k) % 2], -6 - 2 * k, .018, .004, lo=700, hi=7500), .021 * k, .9 - .15 * k) for k in range(3)], (rec('bfh1_hit_08', -2 - i, .035, hi=3500), .003, .8), (thump(190, 90, .022, .12), .002, .4))
def crit(i): return mix(.26, (rec(('wood_breaking_02', 'wood_breaking_01')[i], -4, .035, .004, lo=600), 0, .9), (rec('shot_02', -7, .035, lo=400), 0, .7), (thump(170, 70, .03), 0, .35))
def kill(i):                                                                # 打垮：骨架斷開、東西散一地，不再升調
    return mix(.34, (rec(('wood_cracking_04', 'bfh1_wood_breaking_02', 'wood_breaking_02')[i], (-5, -4, -8)[i], .05, .01, lo=350), 0, .9), (rec(('bfh1_breaking_02', 'bfh1_rock_breaking_01', 'bfh1_hit_03')[i], -6, .06, .01), .018, .7), (rec('hit10', -3, .07, .01, hi=1800), 0, .8), (thump(150, 70, .03), 0, .35))
# ---------- 怪受傷：照身體的材質 ----------
def bone(i): return mix(.15, (rec(('wood_hit_06', 'wood_cracking_01')[i], (-1, -6)[i], .018, .002, lo=400), 0, 1), (rec('wood_hit_01', 3, .014), .004, .6))
def paper(i): return mix(.17, (rec(('bookFlip2', 'paper_02')[i], (2, 5)[i], .04, .012, lo=700), 0, 1), (rec('bookPlace1', -2, .025, hi=2500), 0, .6))
def ink(i): return mix(.19, (rec(('slime_05', 'slime_09')[i], (-3, -1)[i], .045, .012), 0, 1), (rec('bfh1_hit_06', -2, .03, hi=2000), 0, .6))
def iron(i): return mix(.17, (rec(('metal_hit_01', 'metal_hit_05')[i], (-5, -7)[i], .02, .003, lo=350, hi=8000), 0, 1), (rec('bfh1_metal_hit_06', -3, .025, .002), 0, .8))
def spirit(i): return mix(.2, (rec(('swish-6', 'swish-8')[i], (-4, -7)[i], .05, .02, lo=300), 0, 1), (noise(.16, 1200, 6500, .035, .004), 0, .45))
def bird(i): return mix(.16, (rec(('cloth1', 'cloth3')[i], (2, 0)[i], .035, .01, lo=350), 0, 1), (rec('bfh1_hit_08', 1, .022, hi=3500), 0, .8))
def wood(i): return mix(.17, (rec(('wood_hit_04', 'wood_hit_01')[i], (-2, -5)[i], .03, .003), 0, 1), (rec('wood_cracking_04', -3, .016, lo=900), .003, .5))
def flesh(i): return mix(.17, (rec(('bfh1_hit_08', 'bfh1_hit_06')[i], (-1, 1)[i], .035, .004), 0, 1), (rec('chop', -7, .02, hi=4000), 0, .5))


# 名稱: (做法, 幾個, 響度要對齊的舊檔, 最響點要落在哪個舊檔的位置)
SET = {'swing-hammer': (swing_hammer, 4, 'sfx96'), 'hit-hammer': (hit_hammer, 4, 'sfx96'), 'swing-wrench': (swing_dagger, 4, 'sfx9319'), 'hit-wrench': (hit_dagger, 4, 'sfx9319'), 'throw-wrench': (throw_dagger, 2, 'sfx9319'),
  'cast-bolt': (cast, 4, 'sfx9319'), 'cast-heavy': (cast_heavy, 2, 'sfx9319'), 'hit-magic': (hit_magic, 4, 'sfx9319'), 'hit-magic-heavy': (hit_magic_heavy, 2, 'sfx9319'), 'swing-claw': (swing_claw, 3, 'sfx9319'), 'hit-claw': (hit_claw, 3, 'sfx9319'),
  'crit': (crit, 2, 'sfx96'), 'kill': (kill, 3, 'sfx9319'), **{f'foe-{k}-hurt': (f, 2, 'sfx94') for k, f in dict(bone=bone, paper=paper, ink=ink, iron=iron, spirit=spirit, bird=bird, wood=wood, flesh=flesh).items()}}
if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (f, k, old) in SET.items():
        ref = float(np.mean([chk.loud250(*chk.load(p)[:2]) for p in sorted((ROOT / 'assets' / old).glob(f'{name}-[0-9].wav'))]))
        if name.startswith('foe-'): ref = -13.0
        for i in range(k):
            y = f(i); y = flt(y, 45); y -= y.mean(); q = int(.02 * SR); y[-q:] *= np.linspace(1, 0, q); y[:16] *= np.linspace(0, 1, 16)
            for _ in range(6):                                              # 對齊舊檔響度；太尖的峰用軟限幅收住
                y *= 10 ** ((ref - chk.loud250(y, SR)) / 20); top = 10 ** (-1.4 / 20); over = np.abs(y) > .5; y = np.where(over, np.sign(y) * (.5 + (top - .5) * np.tanh((np.abs(y) - .5) / (top - .5))), y)
            y -= y.mean(); y *= min(1, 10 ** ((-1.2 - chk.true_peak(y)) / 20)); sf.write(OUT / f'{name}-{i + 1}.wav', y, SR, subtype='PCM_16'); print(f'{name}-{i + 1}', round(len(y) / SR, 2), 'loud', round(chk.loud250(y, SR), 1), 'ref', round(ref, 1), 'tp', round(chk.true_peak(y), 1))
