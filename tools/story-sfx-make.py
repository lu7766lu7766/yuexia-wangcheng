#!/usr/bin/env python3
"""v97 劇情聲音（T-84）：敲門、紙堆低語、門後念信、機器後面哼歌。
敲門自己合成；人聲是本機生成的錄段（耳語、念信＝Kokoro-82M，哼歌＝MOSS-SoundEffect-v2.0，都是 Apache-2.0，沒有用真人錄音），
這裡只切掉句間雜訊、加一點房間回聲、對齊響度。錄段不進 repo，重做時用參數指定資料夾。

    python3 tools/story-sfx-make.py 錄段資料夾        寫到 assets/sfx99/story-*-1.mp3（要有 lame）"""
import os, subprocess, sys, wave
from pathlib import Path
import numpy as np
SR = 32000; ROOT = Path(__file__).resolve().parent.parent; OUT = ROOT / 'assets/sfx99'


def load(rel):
    w = wave.open(str(ROOT / rel)); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float) / 32768
    return np.interp(np.arange(int(len(x) * SR / sr)) * sr / SR, np.arange(len(x)), x)
def unit(y): return y / (np.sqrt(np.mean(y ** 2)) + 1e-9)
def shape(x, gain):                                                         # 一格一格套頻率曲線；gain(秒, 頻率)
    N, H = 1024, 256; w = np.hanning(N + 1)[:N]; y = np.zeros(len(x) + N); f = np.fft.rfftfreq(N, 1 / SR); xp = np.pad(x, (0, N))
    for i in range(0, len(x), H): y[i:i + N] += np.fft.irfft(np.fft.rfft(xp[i:i + N] * w) * gain((i + N / 2) / SR, f), N) * w
    return y[:len(x)] / 1.5
def room(x, sec, wet, dark, seed, pre=.012):                                # 石室回聲：越後面越悶
    n = int(sec * SR); R = np.random.default_rng(seed); t = np.arange(n) / SR; h = R.standard_normal(n) * np.exp(-t / (sec / 5)); h = shape(h, lambda at, f: 1 / (1 + (f / (dark * np.exp(-at / sec))) ** 2)); h[:int(pre * SR)] = 0
    m = len(x) + n; return np.pad(x, (0, n)) + wet * np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(unit(h) / np.sqrt(n), m), m)
def save(name, y, rms):
    y = y - y.mean(); k = int(.03 * SR); y[:200] *= np.linspace(0, 1, 200); y[-k:] *= np.linspace(1, 0, k); loud = np.sort(np.convolve(y ** 2, np.ones(3200) / 3200, 'same'))[-len(y) // 4:].mean() ** .5; y *= rms / loud
    y = np.where(np.abs(y) > .6, np.sign(y) * (.6 + .3 * np.tanh((np.abs(y) - .6) / .3)), y)
    with wave.open(str(OUT / f'story-{name}-1.wav'), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype('<i2').tobytes())
    p = str(OUT / f'story-{name}-1.wav'); subprocess.run(['lame', '--quiet', '-m', 'm', '-b', '40', p, p[:-3] + 'mp3'], check=True); os.remove(p)
    print(name, round(len(y) / SR, 2), '秒', '峰值', round(float(np.abs(y).max()), 2))


def knock():                                                                # 叩、叩、叩：鐵管深處，直達聲少、管壁嗡鳴長
    n = int(1.5 * SR); x = np.zeros(n); hit = load('assets/sfx9319/prop-stamp-1.wav')
    for i, at in enumerate((.02, .36, .7)): k = int(at * SR); m = min(len(hit), n - k); x[k:k + m] += hit[:m] * (1, .85, .95)[i]
    x = shape(x, lambda at, f: 1 / (1 + (f / 1500) ** 2)); y = np.pad(x, (0, SR)); pipe = np.zeros(len(y)); t = np.arange(SR) / SR; ring = np.zeros(SR)
    for j, f in enumerate((118, 236, 355, 473, 592, 830, 1068)): ring += np.sin(2 * np.pi * f * t + j) * np.exp(-t / (.3 / (1 + j * .25))) / (1 + .35 * j)
    pipe = np.fft.irfft(np.fft.rfft(x, len(y)) * np.fft.rfft(ring, len(y)), len(y)); y = .55 * unit(y) + unit(pipe)
    for d, g in ((.17, .42), (.34, .2)): k = int(d * SR); y[k:] += g * shape(y[:-k], lambda at, f: 1 / (1 + (f / 800) ** 2))
    return room(y, .9, .5, 1400, 1)
def take(name, cuts, fade=.03):                                             # 人聲錄段：把句前、句間的「噗嘶」雜訊切成安靜，兩邊淡入淡出；停頓長度不變
    w = wave.open(str(Path(sys.argv[1]) / name)); assert w.getframerate() == SR; x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float) / 32768; g = np.ones(len(x)); k = int(fade * SR)
    for a, b in cuts: a, b = int(a * SR), int(b * SR); g[a:b] = .04 if a else 0
    return x * np.convolve(np.pad(g, k, 'edge'), np.hanning(2 * k + 1) / np.hanning(2 * k + 1).sum(), 'valid')
def whisper(): return room(take('whisper-1.wav', [(0, .13)]), .8, .22, 2400, 5)   # 「你看得見我嗎」
def murmur(): return room(take('murmur-2.wav', [(0, .18), (.98, 1.4)]), .7, .16, 900, 6)  # 「親愛的，我……親愛的，我想跟你說」
def hum(): return room(take('hum-2.wav', [(1.19, 1.5)]), 1.1, .3, 1500, 7)        # 哼兩句


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, make, rms in (('knock', knock, .17), ('whisper', whisper, .12), ('murmur', murmur, .15), ('hum', hum, .14)): save(name, make(), rms)
