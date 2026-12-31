"""v96 戰鬥鼓層：真實錄音的大鼓、框鼓、鐵砧，照主曲速度排拍；和主曲同一個小節起點，不必再對齊。
用法：SMP=<取樣資料夾> python drums96.py <主曲 json 資料夾> <輸出資料夾> [曲名…] → drum-<曲名>.mp3＋drums.json
單聲道 64 kbps；長度＝主曲一圈÷drum；頭尾各接 .3／.4 秒，播放端取中間那一圈。"""
import json, os, sys
import numpy as np
import sampler96
from master import SR
from master94 import level
from drums94 import DRUM_LUFS

G, F, H = 'great', 'frame', 'hammer'
# 每小節一串 (拍, 種類, 力度)；bars＝幾小節一輪，最後一小節加過門
KIT = dict(
    gate=(8, [(0, G, 112), (1.5, G, 74), (2, F, 104), (2.5, F, 60), (3, F, 74), (3.5, F, 88)]),
    hall=(4, [(0, G, 116), (1, F, 62), (1.5, F, 74), (2, G, 88), (3, F, 104), (3.75, F, 60)]),
    atlas=(8, [(0, G, 108), (1, F, 70), (1.5, G, 84), (2, F, 92), (2.5, F, 62)]),
    sort=(8, [(0, G, 112), (.5, F, 60), (1, H, 86), (1.5, F, 70), (2, G, 92), (2.5, F, 60), (3, H, 98), (3.5, F, 78)]),
    reply=(8, [(0, G, 104), (.75, F, 58), (1.5, F, 78), (2, G, 78), (3, F, 96), (3.5, F, 60)]),
    gallery=(8, [(0, G, 106), (1, F, 84), (2, F, 84), (2.5, F, 58)]),
    giant=(8, [(0, G, 118), (1, F, 66), (1.5, G, 80), (2, H, 84), (2.5, F, 70), (3, G, 96), (3.5, F, 80)]),
    search=(8, [(0, G, 106), (1, F, 72), (1.75, F, 58), (2, G, 82), (3, F, 98), (3.5, F, 66)]),
    hub=(4, [(0, G, 106), (1, F, 92), (1.5, F, 58), (2, F, 70), (2.5, F, 80)]),
)


def make(name, src, out):
    info = json.load(open(f'{src}/{name}.json')); bars, pat = KIT[name]; bpb = info['bpb']
    k, left = divmod(info['bars'], bars); assert not left, (name, info['bars'], bars)
    ev = [(r * bars * bpb + b * bpb + t, kind, v) for r in range(3) for b in range(bars) for t, kind, v in pat]
    fill = [(bpb - 1 + i * .25, F, 70 + i * 13) for i in range(4)]
    ev = [e for e in ev if not (e[0] % (bars * bpb) >= bars * bpb - 1)] + [(r * bars * bpb + (bars - 1) * bpb + t, kind, v) for r in range(3) for t, kind, v in fill]
    n = int(round(info['loop'] / k * SR)); x = sampler96.drums(sorted(ev), 3 * n / SR + 1, 60 / info['bpm'])[n:2 * n]
    y = np.repeat(np.tanh(x.mean(1) / np.abs(x).max() * 1.6)[:, None], 2, 1)
    res = level(y, f'{out}/drum-{name}.mp3', target=DRUM_LUFS, rate='64k', channels=1); res.update(drum=k, layer=round(n / SR, 5)); return res


if __name__ == '__main__':
    src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
    res = {n: make(n, src, out) for n in sys.argv[3:] or KIT if os.path.exists(f'{src}/{n}.json')}
    json.dump(res, open(f'{out}/drums.json', 'w'), indent=1); print(json.dumps(res, indent=0))
