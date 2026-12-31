"""v96 短句：解謎、知識卡收滿、傳說裝備、過關。盲聽舊版：前三句「非常可愛、完全違背古堡調性」，過關那句被聽成倒下。
用法：SMP=<取樣> SF2=<FluidR3_GM.sf2> python stings96.py <輸出資料夾> → <名>.mp3＋stings.json"""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import fftconvolve
import sampler96
from compose96 import P, cathedral
from master import SR, peakeq
from master import lufs
from master94 import chain, limit


def level(y, file, target=-18.4):
    """短句不循環：頭尾不接重疊，只對響度與峰值。"""
    for _ in range(6):
        full = limit(y, -3.5); subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-ar', '44100', '-b:a', '112k', file], input=full.astype(np.float32).tobytes(), check=True)
        i, tp, _ = lufs(file)
        if abs(i - target) < .3: break
        y = y * 10 ** ((target - i) / 20)
    return dict(lufs=i, tp=tp, sec=round(len(y) / SR, 2))


def solved():
    """解開機關：鎖鏈鬆開、石門轉動。大鍵琴往下兩步、低弦落在空心五度；最輕的一句。"""
    p = P(120, 4, 'Dm Dm', 'D minor'); hc = p.tr('harpsi', 70, 64); lo = p.tr('cello', 96, 64); vl = p.tr('viola', 86, 64)
    for i, q in enumerate((69, 74, 73, 76, 74)): p.n(hc, q, i * .5, .5 if i < 4 else 2, 78 + i * 4)
    p.n(lo, 45, 0, 2, 72); p.n(lo, 38, 2, 2.6, 92); p.n(vl, 57, 2, 2.6, 78); p.n(vl, 53, 1, 1, 60); p.hit(0, 'chain', 70); p.hit(2, 'great', 88); return p, 2.7, .3


def lore():
    """知識卡收滿一區：翻開一本舊書。豎琴往上、大提琴一聲長嘆，停在沒說完的地方。"""
    p = P(92, 4, 'Gm Gm', 'G minor'); hp = p.tr('harp', 96, 64); ce = p.tr('cello', 104, 74); st = p.tr('slow', 70, 60); be = p.tr('tbell', 40, 70)
    for i, q in enumerate((43, 50, 58, 62, 66, 67)): p.n(hp, q, i * .25, 2, 60 + i * 5)
    p.n(ce, 58, .5, 1, 84); p.n(ce, 57, 1.5, .5, 78); p.n(ce, 55, 2, 2.6, 92); [p.n(st, q, 1.5, 3, 52) for q in (50, 58, 62)]; p.n(be, 55, 2, 3, 56); return p, 3.5, .36


def legend():
    """傳說裝備：封住的聖物醒過來。大鼓、管風琴全開，Eb→D 的下沉半音，停在 D 大三和弦上的鐘。"""
    p = P(100, 4, 'Eb D', 'D minor'); og = p.tr('church', 100, 64); br = p.tr('horn', 100, 50); vn = p.tr('strings', 104, 74); lo = p.tr('strings', 100, 50); be = p.tr('tbell', 64, 64); tm = p.tr('timp', 100, 64)
    for q in (39, 51, 58, 63, 67): p.n(og, q, 0, 1.4, 84)
    for q in (38, 50, 57, 62, 66): p.n(og, q, 1.5, 3.4, 96)
    p.n(br, 58, 0, .45, 88); p.n(br, 58, .5, .45, 88); p.n(br, 55, 1, .5, 92); p.n(br, 57, 1.5, 3.2, 104)
    p.n(vn, 79, 0, .5, 92); p.n(vn, 82, .5, 1, 98); p.n(vn, 81, 1.5, 3.2, 108); p.n(vn, 74, 1.5, 3.2, 92)
    p.n(lo, 39, 0, 1.4, 96); p.n(lo, 38, 1.5, 3.2, 108); p.n(be, 62, 1.5, 4, 82); p.n(tm, 39, 0, .8, 88); p.n(tm, 38, 1.5, 1.6, 112); p.hit(0, 'great', 96); p.hit(1.5, 'great', 122); return p, 3.9, .4


def win():
    """打贏守衛：D 小調「敲門」主題快板衝上去，最後一刻翻成 D 大調（皮卡第三度），定音鼓收尾。要聽得出是贏。"""
    p = P(138, 4, 'Dm Bb A D', 'D minor'); vn = p.tr('strings', 110, 76); so = p.tr('violin', 104, 56); hn = p.tr('horn', 108, 48); hc = p.tr('harpsi', 74, 84); lo = p.tr('strings', 104, 50, 'low'); og = p.tr('church', 88, 64); tm = p.tr('timp', 104, 64); be = p.tr('tbell', 60, 64)
    for q, t, d in ((74, 0, .45), (74, .5, .45), (81, 1, 1.4), (79, 2.5, .45), (77, 3, .45), (76, 3.5, .45), (77, 4, .45), (77, 4.5, .45), (82, 5, 1.4), (81, 6.5, .45), (79, 7, .45), (77, 7.5, .45), (76, 8, .9), (79, 9, .45), (76, 9.5, .45), (81, 10, .9), (85, 11, .9), (86, 12, 4)):
        p.n(vn, q, t, d, 104); p.n(so, q, t, d, 88); p.n(hn, q - 12 if q < 84 else q - 24, t, d, 88)
    p.fig(hc, 0, 3, 72, 57, [0, 1, 2, 3, 4, 3, 2, 1])
    for b, r in ((0, 38), (4, 34), (8, 33)):
        for k in range(8): p.n(lo, r + (12 if k % 2 else 0), b + k * .5, .34, 92)
        p.n(tm, r + (12 if r < 36 else 0), b, .9, 96); p.hit(b, 'great', 100); p.hit(b + 2, 'frame', 84); p.hit(b + 3, 'frame', 92)
    for q in (38, 50, 57, 62, 66): p.n(og, q, 12, 4, 92); p.n(lo, q, 12, 4, 96) if q < 60 else None
    p.n(hn, 66, 12, 4, 96); p.n(be, 62, 12, 5, 84); p.n(tm, 38, 12, 2, 120); [p.n(tm, 45, 11 + i * .25, .25, 80 + i * 10) for i in range(4)]; p.hit(12, 'great', 124); return p, 8.2, .3


if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); res = {}
    for f in (solved, lore, legend, win):
        p, sec, wet = f(); T = sec + 1; x, rest = sampler96.play(p.song.m, T); assert not [i for i in rest if i.notes], f.__name__
        n = int(sec * SR); x = np.pad(x, ((0, max(0, n + SR - len(x))), (0, 0))); x = x / np.abs(x).max() * .7
        perc = sampler96.drums(sorted(p.hits), len(x) / SR + .1, 60 / p.bpm)[:len(x)] if p.hits else 0 * x
        y = x + perc[:len(x)] * .4; ir = cathedral(2.4); w = np.stack([fftconvolve(y[:, c], ir[:, c])[:len(y)] for c in (0, 1)], 1); y = y + w * wet * np.sqrt((y ** 2).mean() / (w ** 2).mean())
        y = peakeq(chain(y[:n], .95, 45, -3.0), 2900, -2.0, .9); k = int(.6 * SR); y[-k:] *= (np.linspace(1, 0, k) ** 1.6)[:, None]
        file = f'{out}/{f.__name__}.mp3'; y = y / np.abs(y).max() * .7; res[f.__name__] = level(y, file)
    json.dump(res, open(f'{out}/stings.json', 'w'), indent=1); print(json.dumps(res))
