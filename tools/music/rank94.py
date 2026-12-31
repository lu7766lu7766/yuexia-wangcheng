"""v94 候選量測：先上母帶，再對 FluidR3 參考音檔量「像不像原譜」。耳朵聽不到，只用數據挑。

用法：python rank94.py <名> mp/ ref/ cand/   → cand/<候選>.mp3、.json，印出一行一個候選
欄位：chroma＝和弦相似度；onset＝起音節奏相關；lag＝整體快慢（毫秒）；corr＝接縫一小節波形相關（交叉淡接前）；
melody＝譜上旋律音在 250Hz～4kHz 高出鄰近音高幾 dB；dyn＝各段音量起伏與原譜的相關；range＝各段音量差 dB；
hiss＝最安靜 5% 時段 8kHz 以上的能量（dB，越低越乾淨）。"""
import glob, json, os, sys
import numpy as np
import pretty_midi as pm
from scipy.signal import stft
import master as M
from master import load, chroma, like, SR
from master94 import master_track
from compose94 import META

MELODY = {'horn', 'oboe', 'vio', 'strings', 'clar', 'flute', 'dulcimer', 'celesta', 'organ', 'bassoon', 'marimba', 'violin', 'brass'}
SECTIONS = dict(gate=(0, 8, 16, 24, 32, 40), atlas=(0, 16, 32, 40, 56), sort=(0, 16, 32, 44), reply=(0, 12, 24, 32), battle2=(0, 20, 40, 60))


def envelope(x, hop=256):
    """起音強度：短時頻譜往上增加的量。"""
    f, t, Z = stft(x.mean(1), SR, nperseg=1024, noverlap=1024 - hop, boundary=None)
    a = np.log1p(30 * np.abs(Z[(f > 120) & (f < 8000)]))
    d = np.maximum(0, np.diff(a, axis=1)).sum(0)
    d = d - np.convolve(d, np.ones(64) / 64, 'same')
    return np.maximum(0, d), SR / hop


def best_lag(a, b, rate, limit=.15):
    """循環互相關：a 比 b 晚幾秒。"""
    n = min(len(a), len(b))
    a, b = a[:n] - a[:n].mean(), b[:n] - b[:n].mean()
    c = np.fft.irfft(np.fft.rfft(a) * np.conj(np.fft.rfft(b)), n)
    k = int(limit * rate)
    lags = np.r_[0:k + 1, -k:0]
    vals = c[lags]
    i = int(np.argmax(vals))
    return float(lags[i] / rate), float(vals[i] / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))


def melody_prominence(x, midi, loop):
    f, t, Z = stft(x.mean(1), SR, nperseg=8192, noverlap=8192 - 2048, boundary=None)
    a = np.abs(Z) ** 2
    out = []
    for inst in midi.instruments:
        if inst.is_drum or inst.name not in MELODY:
            continue
        for n in inst.notes:
            if n.start >= loop or n.end - n.start < .2:
                continue
            col = (t >= n.start) & (t < min(n.end, loop))
            if not col.any():
                continue
            f0 = pm.note_number_to_hz(n.pitch)
            while f0 < 250:
                f0 *= 2
            if f0 > 4000:
                continue
            spec = a[:, col].mean(1)
            band = lambda c: spec[(f >= c * 2 ** (-.4 / 12)) & (f <= c * 2 ** (.4 / 12))].max(initial=1e-12)
            own = band(f0)
            near = np.median([band(f0 * 2 ** (k / 12)) for k in (-4, -3, -2, -1, 1, 2, 3, 4)])
            out.append(10 * np.log10(own / near + 1e-12))
    return float(np.median(out))


def section_levels(x, name):
    bpm, bpb, bars, _ = META[name]
    n = len(x) / bars
    edges = SECTIONS[name]
    return np.array([10 * np.log10((x[int(a * n):int(b * n)] ** 2).mean() + 1e-12) for a, b in zip(edges, edges[1:])])


def hiss(x):
    f, t, Z = stft(x.mean(1), SR, nperseg=2048, boundary=None)
    hi = (np.abs(Z[f > 8000]) ** 2).sum(0)
    total = (np.abs(Z) ** 2).sum(0)
    quiet = total <= np.percentile(total, 5)
    return float(10 * np.log10(hi[quiet].mean() + 1e-15))


def measure(path, name, ref, midi, info):
    bpm, bpb, bars, _ = META[name]
    theory = bars * bpb * 60 / bpm
    y = load(path)
    start = int(.3 * SR)
    y = y[start:start + int(round(info['loop'] * SR))]
    # 參考取理論一圈（第二圈開始，殘響和正式播放時一樣）
    r = ref[int(theory * SR):int(2 * theory * SR)]
    a, rate = envelope(y)
    b, _ = envelope(r)
    lag, corr = best_lag(a, b, rate)
    ys, rs = section_levels(y, name), section_levels(r, name)
    return dict(chroma=round(like(chroma(y), chroma(r)), 3), onset=round(corr, 3), lag=round(lag * 1000, 1),
                melody=round(melody_prominence(y, midi, theory), 1), dyn=round(float(np.corrcoef(ys, rs)[0, 1]), 2),
                range=round(float(ys.max() - ys.min()), 1), hiss=round(hiss(y), 1), sections=[round(float(v), 1) for v in ys])


if __name__ == '__main__':
    name, mp, refdir, out = sys.argv[1:5]
    os.makedirs(out, exist_ok=True)
    ref = load(f'{refdir}/{name}.wav')
    midi = pm.PrettyMIDI(f'mid/{name}.mid')
    bpm, bpb, bars, _ = META[name]
    sources = sorted(glob.glob(f'{mp}/{name}_*.mp3')) + [f'{refdir}/{name}.wav']
    for src in sources:
        label = os.path.splitext(os.path.basename(src))[0]
        if label == name:
            label = f'{name}_fluid'
        dst = f'{out}/{label}.mp3'
        info = master_track(src, dst, bpm, bpb, bars)
        info.update(measure(dst, name, ref, midi, info))
        json.dump(info, open(f'{out}/{label}.json', 'w'))
        print(label, json.dumps(info, ensure_ascii=False), flush=True)
