"""每首一張圖：上＝頻譜（到 12 kHz），下＝響度走勢（3 秒窗 RMS，dBFS），直線標段落。給人試聽前先看結構。

用法：python plot94.py <repo> <輸出資料夾>   → 圖與 MP3 一起放到輸出資料夾"""
import json, os, re, shutil, sys
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from scipy.signal import stft
from master import load, SR
from rank94 import SECTIONS

repo, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
table = json.loads(re.search(r'/\*MUSIC\*/(.*?)/\*MUSIC\*/', open(f'{repo}/music.js').read(), re.S).group(1))
plt.rcParams['font.family'] = ['PingFang TC', 'Heiti TC', 'Arial Unicode MS', 'sans-serif']
plt.rcParams['axes.unicode_minus'] = False
names = sorted(os.listdir(f'{repo}/assets/bgm94'))
for file in names:
    name = file[:-4]
    path = f'{repo}/assets/bgm94/{file}'
    shutil.copy(path, f'{out}/{file}')
    x = load(path).mean(1)
    f, t, Z = stft(x, SR, nperseg=4096, noverlap=2048, boundary=None)
    fig, (a, b) = plt.subplots(2, 1, figsize=(14, 6), sharex=True, height_ratios=[2, 1])
    keep = f <= 12000
    a.pcolormesh(t, f[keep], 20 * np.log10(np.abs(Z[keep]) + 1e-7), vmin=-110, vmax=-30, shading='auto', cmap='magma')
    a.set_yscale('symlog', linthresh=500)
    a.set_ylabel('Hz')
    a.set_title(name)
    win = int(min(3, len(x) / SR / 8) * SR)
    hop = max(1, win // 6)
    at = np.arange(0, max(1, len(x) - win), hop)
    b.plot((at + win / 2) / SR, [10 * np.log10((x[i:i + win] ** 2).mean() + 1e-12) for i in at])
    b.set_ylabel('RMS dBFS')
    b.set_xlabel('秒')
    b.grid(alpha=.3)
    if name in SECTIONS:
        edges = SECTIONS[name]
        for k in edges:
            for ax in (a, b):
                ax.axvline(.3 + k / edges[-1] * table[name]['loop'], color='cyan', lw=.8)
    fig.tight_layout()
    fig.savefig(f'{out}/{name}.png', dpi=90)
    plt.close(fig)
    print(name)
