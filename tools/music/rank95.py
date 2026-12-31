"""第 2 版配樂的母帶與量測。耳朵聽不到，只用數據淘汰；好不好聽交給會聽音檔的模型盲聽。

用法：python rank95.py <ref 資料夾> <ACE flac 資料夾> <輸出資料夾> [檔名…]
  → <輸出>/<候選>.mp3（遊戲格式：[尾 0.3 秒][一整圈][頭 0.4 秒]）、.loop.mp3（剛好一圈，給盲聽）、.json
欄位：tune_cents＝音準偏差、drift＝音準漂移、offkey＝調外比例 %、beat＝拍子重複性（以上 tune.py）；
phone＝只留 250Hz 以上時響度掉幾 LU（越接近 0 手機越聽得到）；
hf_hits＝2～6kHz 每分鐘突出音頭數；hf_peak＝最響的 2～6kHz 音頭相對整首音量 dB；
chroma、onset、melody、dyn 同 rank94。"""
import glob, json, os, subprocess, sys, tempfile
import numpy as np
import pretty_midi as pm
import librosa
from scipy.signal import butter, sosfilt
from scipy.ndimage import median_filter, maximum_filter1d
from master import load, chroma, like, lufs, save_wav, SR
from master94 import master_track, LEAD
from rank94 import envelope, best_lag, hiss, melody_prominence
import rank94
import tune

rank94.MELODY = {'horn', 'clar', 'solo', 'coranglais', 'flute', 'ask', 'answer', 'vio', 'viola', 'bassoon'}


def phone_loss(x):
    tmp = os.path.join(tempfile.gettempdir(), f'yx-phone-{os.getpid()}.wav')
    save_wav(x, tmp)
    full = lufs(tmp)[0]
    save_wav(sosfilt(butter(4, 250, 'high', fs=SR, output='sos'), x, axis=0), tmp)
    part = lufs(tmp)[0]
    os.remove(tmp)
    return round(part - full, 1)


def highs(x):
    """2～6kHz：10ms 音量曲線裡，比前後 1 秒中位數高 12 dB 以上、又不是小聲雜訊的尖起。"""
    m = x.mean(1)
    b = sosfilt(butter(4, [2000, 6000], 'band', fs=SR, output='sos'), m)
    hop = SR // 100
    env = 10 * np.log10((b[:len(b) // hop * hop].reshape(-1, hop) ** 2).mean(1) + 1e-12)
    whole = 10 * np.log10((m ** 2).mean() + 1e-12)
    jump = env - median_filter(env, 101, mode='wrap')
    hot = (jump > 12) & (env > whole - 24)
    peaks = hot & (env >= maximum_filter1d(env, 15))
    return round(float(peaks.sum() / (len(m) / SR / 60)), 1), round(float(np.percentile(env, 99.8) - whole), 1)


def stats(y):
    """任何一首（一圈或整檔）都能量的項目，舊曲也拿來比。"""
    mono = librosa.resample(y.mean(1), orig_sr=SR, target_sr=22050)
    t = tune.feat(mono, 22050)
    hits, peak = highs(y)
    return dict(tune_cents=t['音準偏差'], drift=t['音準漂移'], offkey=t['調外比例'], worst_offkey=t['最差段調外'], beat=t['拍子重複性'],
                phone=phone_loss(y), hf_hits=hits, hf_peak=peak, hiss=round(hiss(y), 1))


def quiet(x, th=25, hop=.25):
    """每 0.25 秒一格，比整首中位數低 th dB 以上的格子。"""
    h = int(SR * hop)
    m = x.mean(1)
    e = 10 * np.log10((m[:len(m) // h * h].reshape(-1, h) ** 2).mean(1) + 1e-12)
    return e < np.median(e) - th, h


def fill_gaps(x, src, ref, m):
    """ACE 偶爾突然整段沒聲音（原譜那裡有音）。同一編曲的各次成品時間軸相同、而且放了兩圈，
    就用另一圈或另一次成品的同幾個小節補上（小節線切、一拍交叉淡接、音量照前後小節）。回傳（波形, 補了哪幾段）。"""
    mask, h = quiet(x)
    want, _ = quiet(ref, 16)
    n = min(len(mask), len(want))
    bad = mask[:n] & ~want[:n]
    bar = m['bpb'] * 60 / m['bpm'] * SR
    bars = set()
    i = 0
    while i < n:
        j = i
        while j < n and bad[j]:
            j += 1
        if j - i >= 2 and i * h > SR:
            bars |= set(range(int(i * h // bar), int((j * h - 1) // bar) + 1))
        i = j + 1
    if not bars:
        return x, []
    runs = []
    for b in sorted(bars):
        if runs and b <= runs[-1][1] + 1:
            runs[-1][1] = b + 1
        else:
            runs.append([b, b + 1])
    name = os.path.basename(src).split('_')[0]
    donors = [src] + sorted(f for f in glob.glob(f'{os.path.dirname(src)}/{name}_*') if f != src and not f.endswith('r' + os.path.splitext(src)[1]))
    loaded = {src: x}
    loop = int(round(m['loop'] * SR))
    out, log = x.copy(), []
    fade = int(SR * 60 / m['bpm'])
    w = np.sin(np.linspace(0, np.pi / 2, fade))[:, None]
    for a, b in runs:
        i, j = int(a * bar) - fade // 2, min(len(x), int(b * bar) + fade - fade // 2)
        i = max(0, i)
        side = np.r_[max(0, i - int(bar)):i, j:min(len(x), j + int(bar))]
        for f, shift in [(f, s) for f in donors for s in (0, -loop, loop) if not (f == src and s == 0)]:
            d = loaded[f] if f in loaded else loaded.setdefault(f, load(f))
            if i + shift < 0 or j + shift > len(d):
                continue
            seg = d[i + shift:j + shift]
            if quiet(np.concatenate([x[side[0]:i], seg, x[j:side[-1] + 1]]))[0][int((i - side[0]) / h) + 1:int((j - side[0]) / h) - 1].any():
                continue
            gain = np.clip(np.sqrt((x[side] ** 2).mean() / ((d[side + shift if side[-1] + shift < len(d) and side[0] + shift >= 0 else side] ** 2).mean() + 1e-12)), .5, 2)
            seg = seg * gain
            env = np.ones((j - i, 1))
            env[:fade] = w[:len(env[:fade])]
            if j < len(x):
                env[-fade:] = w[::-1]
            out[i:j] = out[i:j] * np.sqrt(np.maximum(0, 1 - env ** 2)) + seg * env
            log.append(dict(bars=[a, b], sec=[round(i / SR, 2), round(j / SR, 2)], donor=os.path.basename(f), shift=int(np.sign(shift))))
            break
        else:
            log.append(dict(bars=[a, b], donor=None))
    return out, log


def one(src, refdir, out, meta):
    label = os.path.splitext(os.path.basename(src))[0]
    name = label.split('_')[0]
    m = meta[name]
    bar = m['bpb'] * 60 / m['bpm']
    theory = int(round(m['bars'] * bar * SR))
    ref = load(f'{refdir}/{name}.wav')
    x = load(src)
    x, filled = fill_gaps(x, src, ref, m)
    shift = 0.0
    if m['perc'] == 'post':          # ACE 只演奏有音高的部分，打擊母帶前才疊上（保證沒有爵士鼓）
        perc = load(f'{refdir}/{name}.perc.wav')
        n = min(len(x), len(ref))
        lag, _ = best_lag(envelope(x[:n])[0], envelope(ref[:n])[0], envelope(ref[:SR])[1], .05)
        shift = round(lag * 1000, 1)
        perc = np.roll(perc, int(round(lag * SR)), axis=0)
        level = np.sqrt((x ** 2).mean()) / (np.sqrt((ref ** 2).mean()) + 1e-12)
        x = x[:n] + perc[:n] * level
    if filled or m['perc'] == 'post':
        src = f'{out}/{label}.mix.wav'
        save_wav(x, src)
    part = ref[theory:2 * theory]
    dst = f'{out}/{label}.mp3'
    info = master_track(src, dst, m['bpm'], m['bpb'], m['bars'], m['sections'], part)
    if src.endswith('.mix.wav'):
        os.remove(src)
    y = load(dst)
    y = y[int(LEAD * SR):int(LEAD * SR) + int(round(info['loop'] * SR))]
    save_wav(y, f'{out}/{label}.loop.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{out}/{label}.loop.wav', '-ar', '44100', '-b:a', '128k',
                    f'{out}/{label}.loop.mp3'], check=True)
    os.remove(f'{out}/{label}.loop.wav')
    a, rate = envelope(y)
    b, _ = envelope(part)
    lag, onset = best_lag(a, b, rate)
    lv = lambda z: np.array([10 * np.log10((z[int(p * len(z) / m['bars']):int(q * len(z) / m['bars'])] ** 2).mean() + 1e-12)
                             for p, q in zip(m['sections'], m['sections'][1:])])
    ys, rs = lv(y), lv(part)
    info.update(stats(y))
    info.update(name=name, song=m['song'], chroma=round(like(chroma(y), chroma(part)), 3), onset=round(onset, 3), lag=round(lag * 1000, 1),
                perc_shift=shift, filled=filled, melody=round(melody_prominence(y, pm.PrettyMIDI(f'mid/{name}.mid'), m['bars'] * bar), 1),
                dyn=round(float(np.corrcoef(ys, rs)[0, 1]), 2), sections=[round(float(v), 1) for v in ys])
    json.dump(info, open(f'{out}/{label}.json', 'w'), ensure_ascii=False)
    print(label, json.dumps(info, ensure_ascii=False), flush=True)
    return info


if __name__ == '__main__':
    refdir, flacs, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    meta = json.load(open(f'{refdir}/meta.json'))
    files = sys.argv[4:] or sorted(glob.glob(f'{flacs}/*.flac'))
    for f in files:
        if os.path.exists(f"{out}/{os.path.splitext(os.path.basename(f))[0]}.json"):
            continue
        one(f, refdir, out, meta)
