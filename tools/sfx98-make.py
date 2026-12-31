#!/usr/bin/env python3
"""v96 信鳥的聲音：鴿子咕咕、拍翅起飛。舊的 bird-chirp／wing-flap 是合成的，試聽只有 5～6 分。
素材是真的錄音，都可自由使用：
  coo.wav ＝ Wikimedia Commons「Dove cooing.ogg」（公眾領域）
  wing.wav＝ Freesound 689998「Pigeon, Flies Away, Flapping Wings」（CC0）
    SMP=<素材資料夾> python3 tools/sfx98-make.py       寫到 assets/sfx98/"""
import os, subprocess, wave
from pathlib import Path
import numpy as np
ROOT = Path(__file__).resolve().parent.parent; OUT = ROOT / 'assets/sfx98'; SR = 32000
CUTS = {'dove-coo-2': ('coo', 3.30, 4.78, 180, .02, .12), 'dove-coo-1': ('coo', 1.28, 2.62, 180, .02, .12), 'dove-wing-1': ('wing', .84, 1.85, 220, .004, .35)}


def high(x, hz):                                                            # 切掉低頻（環境隆隆聲），用傅立葉做，不必另外裝套件
    f = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(f * np.clip((q - hz * .7) / (hz * .5), 0, 1), len(x))


def read(p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(p), '-map', '0:a', '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<i2') / 32768


def loud(x):                                                                # 250Hz 以上最響 50 毫秒：手機喇叭聽得到的那一段
    y = high(x, 250) ** 2; w = SR // 20
    return np.sqrt(np.convolve(y, np.ones(w) / w, 'valid').max())


OUT.mkdir(exist_ok=True)
for name, (src, a, b, lo, fin, fout) in CUTS.items():
    x = high(read(Path(os.environ['SMP']) / (src + '.wav'))[int(a * SR):int(b * SR)], lo)
    x[:int(fin * SR)] *= np.linspace(0, 1, int(fin * SR)); n = int(fout * SR); x[-n:] *= np.linspace(1, 0, n) ** 1.6
    x *= (.24 if 'coo' in name else .23) / loud(x); peak = np.abs(x).max(); x *= min(1, .92 / peak)
    with wave.open(str(OUT / (name + '.wav')), 'wb') as w: w.setparams((1, 2, SR, 0, 'NONE', '')); w.writeframes((x * 32767).astype('<i2').tobytes())
    print(name, round(len(x) / SR, 2), '秒  峰值', round(np.abs(x).max(), 2), '響度', round(loud(x), 3))
