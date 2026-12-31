"""在小節線上接合兩個母帶：保留盲聽稱讚的段落原音，只換掉被點名的段落。

兩邊要同速度、同小節數、第一小節都在迴圈起點。接點用一拍的等功率交叉淡接（迴圈頭尾也算接點）。
用法：python splice95.py <底版.mp3> <底版一圈秒數> <供料.mp3> <供料一圈秒數> <拍/分> <總小節> <換掉的小節 a-b,c-d>
      <音量 base|donor> <輸出名（不含副檔名）>
  音量 base＝換進去的段落調成底版原段落的音量；donor＝換進去的是「底版音量跟著供料走」（保留供料編曲的起伏）。
  donor 模式時「底版」提供被換進的段落，例如：底版＝新版、供料＝舊版，見 --take。"""
import json, subprocess, sys
import numpy as np
from master import load, save_wav, SR
from master94 import level, LEAD
from rank94 import envelope, best_lag


def loop_of(path, sec):
    a = int(LEAD * SR)
    return load(path)[a:a + int(round(sec * SR))]


def resize(x, n):
    """兩邊一圈長度差幾毫秒：線性重取樣到同長度。"""
    i = np.linspace(0, len(x) - 1, n)
    return np.stack([np.interp(i, np.arange(len(x)), x[:, c]) for c in range(2)], 1)


def splice(base, donor, bpm, bars, ranges):
    """base 的 ranges（小節 [a, b)）換成 donor 同位置的聲音，音量配成 base 原段落。回傳（新迴圈, 紀錄）。"""
    n = len(base)
    donor = resize(donor, n)
    bar = n / bars
    fade = int(round(60 / bpm * SR))
    out = base.copy()
    log = []
    lag, _ = best_lag(envelope(donor)[0], envelope(base)[0], envelope(base[:SR])[1], .04)   # 整圈一起量，單一段落量不準
    for a, b in ranges:
        i, j = int(round(a * bar)), int(round(b * bar))
        at = np.arange(i - fade // 2, j + fade - fade // 2)
        old, new = base[at % n], donor[at % n]
        new = donor[(at + int(round(lag * SR))) % n]
        gain = np.sqrt((old ** 2).mean() / ((new ** 2).mean() + 1e-12))
        w = np.ones(len(at))
        w[:fade] = np.sin(np.linspace(0, np.pi / 2, fade))
        w[-fade:] = np.cos(np.linspace(0, np.pi / 2, fade))
        keep = np.ones(len(at))
        keep[:fade] = np.cos(np.linspace(0, np.pi / 2, fade))
        keep[-fade:] = np.sin(np.linspace(0, np.pi / 2, fade))
        keep[fade:-fade] = 0
        out[at % n] = old * keep[:, None] + new * gain * w[:, None]
        log.append(dict(bars=[a, b], lag_ms=round(lag * 1000, 1), gain_db=round(float(20 * np.log10(gain)), 1)))
    return out, log


if __name__ == '__main__':
    basef, bsec, donorf, dsec, bpm, bars, spec, name = sys.argv[1:9]
    ranges = [tuple(int(v) for v in r.split('-')) for r in spec.split(',')]
    y, log = splice(loop_of(basef, float(bsec)), loop_of(donorf, float(dsec)), float(bpm), int(bars), ranges)
    info = level(y, name + '.mp3')
    info.update(loop=round(len(y) / SR, 5), splice=log, base=basef.split('/')[-1], donor=donorf.split('/')[-1])
    z = loop_of(name + '.mp3', info['loop'])
    save_wav(z, name + '.loop.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', name + '.loop.wav', '-ar', '44100', '-b:a', '128k', name + '.loop.mp3'], check=True)
    import os
    os.remove(name + '.loop.wav')
    json.dump(info, open(name + '.json', 'w'), ensure_ascii=False)
    print(name, json.dumps(info, ensure_ascii=False))
