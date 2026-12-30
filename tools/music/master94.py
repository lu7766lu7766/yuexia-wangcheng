"""v94 母帶與量測（沿用 master.py 的小節對齊交叉淡接、高通、去刺、收寬度）。

目標：整合響度 -18.4 LUFS（±0.5）、真峰值 ≤ -2 dBTP；鼓層比主曲低 2 dB（單聲道 64 kbps）。
檔案排法與 v77 相同：[上一圈尾 0.3 秒][一整圈][下一圈頭 0.4 秒]，遊戲用 loopStart／loopEnd 取中間。"""
import os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt
import master as M
from master import load, peakeq, lufs, save_wav, SR

TARGET, CEIL = -18.4, -2.0
LEAD, TAIL = .3, .4


def chain(x, width=.8, hp=85, deharsh=-2.5):
    x = peakeq(sosfilt(butter(2, hp, 'high', fs=SR, output='sos'), x, axis=0), 3700, deharsh, 1.0)
    m = x.mean(1, keepdims=True)
    return m + (x - m) * width


def limit(x, ceil_db):
    """前看式峰值限制：超過上限的地方提早把增益壓下來，不做削波。"""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    top = 10 ** (ceil_db / 20)
    peak = np.abs(x).max(1)
    need = np.minimum(1.0, top / np.maximum(peak, 1e-9))
    w = int(.005 * SR)
    g = uniform_filter1d(minimum_filter1d(need, size=4 * w + 1, mode='wrap'), size=2 * w + 1, mode='wrap')
    return x * np.minimum(g, need)[:, None]


def measure_array(x, tmp):
    save_wav(x, tmp)
    out = lufs(tmp)
    os.remove(tmp)
    return out


def level(loop, out, target=TARGET, ceil=CEIL, rate='112k', channels=2):
    """loop＝剛好一圈的立體聲陣列；調到目標響度、限峰、接上頭尾重疊，存成 MP3。回傳量測值。"""
    gain = 10 ** ((target - measure_array(loop, out + '.tmp.wav')[0]) / 20)
    limit_db = ceil - .5
    for _ in range(8):
        y = limit(loop * gain, limit_db)
        full = np.concatenate([y[-int(LEAD * SR):], y, y[:int(TAIL * SR)]])
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-ar', '44100',
                        '-ac', str(channels), '-b:a', rate, out], input=full.astype(np.float32).tobytes(), check=True)
        i, tp, lra = lufs(out)
        if abs(i - target) <= .25 and tp <= ceil:
            break
        if tp > ceil:
            limit_db -= (tp - ceil) + .15
        gain *= 10 ** ((target - i) / 20)
    return dict(lufs=i, tp=tp, lra=lra, sec=round(len(full) / SR, 3), kb=round(os.path.getsize(out) / 1024))


def best_loop(x, seconds, bar_seconds):
    """在小節線上找頭尾最像的起點（AI 演奏的速度會有些微誤差，容許 ±30 ms），再用一小節交叉淡接。"""
    n, bar = int(round(seconds * SR)), int(round(bar_seconds * SR))
    best = (9, 0, 0)
    for k in range(2, int((len(x) - n - 1440) / bar)):
        a = k * bar
        p = x[a:a + bar].mean(1)
        for off in range(-1440, 1441, 120):
            q = x[a + n + off:a + n + off + bar].mean(1)
            if len(q) < bar:
                continue
            c = 1 - float(p @ q / (np.linalg.norm(p) * np.linalg.norm(q) + 1e-9))
            if c < best[0]:
                best = (c, a, off)
    c, a, off = best
    m = n + off
    y = x[a:a + m].copy()
    w = np.linspace(0, 1, bar)[:, None]
    corr = 1 - c
    fi = w if corr > .5 else np.sin(w * np.pi / 2)
    fo = 1 - w if corr > .5 else np.cos(w * np.pi / 2)
    y[:bar] = x[a:a + bar] * fi + x[a + m:a + m + bar] * fo
    return y, m, corr, a


def section_db(z, edges):
    """各段（edges＝小節號）的平均音量，dB。"""
    n = len(z) / edges[-1]
    return np.array([10 * np.log10((z[int(a * n):int(b * n)] ** 2).mean() + 1e-12) for a, b in zip(edges, edges[1:])])


def shape(z, edges, ref, most=2.5):
    """AI 重奏常把段落起伏壓平或做反：照原譜各段的相對音量輕推，最多 ±2.5 dB，段與段之間一小節漸變。
    原譜本身各段差不到 2 dB 的曲子不動。回傳（新波形, 各段增益 dB）。"""
    want, have = section_db(ref, edges), section_db(z, edges)
    if np.ptp(want) < 2:
        return z, [0.0] * len(have)
    gains = np.clip((want - want.mean()) - (have - have.mean()), -most, most)
    n = len(z) / edges[-1]
    curve = np.zeros(len(z))
    for g, a, b in zip(gains, edges, edges[1:]):
        curve[int(a * n):int(b * n)] = g
    from scipy.ndimage import uniform_filter1d
    curve = uniform_filter1d(curve, size=int(n), mode='wrap')   # 迴圈頭尾也要接得上
    return z * 10 ** (curve / 20)[:, None], [round(float(g), 1) for g in gains]


def master_track(src, out, bpm, bpb, bars, edges=None, ref=None):
    x = load(src)
    bar = bpb * 60 / bpm
    y, m, corr, start = best_loop(x, bars * bar, bar)
    z = chain(np.concatenate([y] * 3))[m:2 * m]   # 濾波器進入穩定狀態後取中間一圈
    # 迴圈是環狀的：旋轉到從曲子第一小節開始，進區時聽到的是開頭，鼓層的第一拍也對在 0
    barn = int(round(bar * SR))
    z = np.roll(z, (start // barn % bars) * barn, axis=0)
    gains = None
    if ref is not None:
        z, gains = shape(z, edges, ref)
    info = level(z, out)
    info.update(loop=round(m / SR, 5), corr=round(corr, 3), start=round(start / SR, 3), src=os.path.basename(src))
    if gains is not None:
        info['section_gain'] = gains
    return info


if __name__ == '__main__':
    import json
    from compose94 import META
    from rank94 import SECTIONS, measure
    import pretty_midi as pm
    # python master94.py <ACE 成品> <曲名> <輸出.mp3> [原譜參考.wav]；給了參考就照原譜推段落起伏並量測
    src, name, out = sys.argv[1:4]
    bpm, bpb, bars, _ = META[name]
    ref = load(sys.argv[4]) if len(sys.argv) > 4 else None
    theory = int(round(bars * bpb * 60 / bpm * SR))
    info = master_track(src, out, bpm, bpb, bars, SECTIONS[name], None if ref is None else ref[theory:2 * theory])
    if ref is not None:
        info.update(measure(out, name, ref, pm.PrettyMIDI(f'mid/{name}.mid'), info))
    json.dump(info, open(os.path.splitext(out)[0] + '.json', 'w'))
    print(out, info)
