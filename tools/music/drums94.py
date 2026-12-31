"""戰鬥鼓層與短句（FluidR3 直接渲染，不經 ACE）。

鼓層：照主曲實際一圈長度算速度 → 連放三遍取中段 → 用起音互相關對齊主曲拍點（環狀平移）→ 單聲道 64 kbps。
用法：SF2=<FluidR3_GM.sf2> python drums94.py <repo>     短句與鼓層一起做，寫到 <repo>/assets/bgm94/
主曲的一圈秒數讀 <repo>/music.js 的 MUSIC 表。"""
import json, os, re, subprocess, sys
import numpy as np
from master import load, lufs, save_wav, SR
from master94 import level, LEAD
from rank94 import envelope, best_lag
from render94 import render
from compose94 import DRUMS, JINGLES

DRUM_LUFS = -23.4  # 單聲道量測；播放時左右各一份，相當於立體聲 -20.4，比主曲低 2 dB


def music_table(repo):
    text = open(f'{repo}/music.js').read()
    return json.loads(re.search(r'/\*MUSIC\*/(.*?)/\*MUSIC\*/', text, re.S).group(1))


def main_loop(repo, name, info):
    x = load(f"{repo}/{info.get('dir', 'assets/bgm77/')}{name}.mp3")
    a = int(LEAD * SR)
    return x[a:a + int(round(info['loop'] * SR))]


def drum(repo, name, info):
    bpb, bars, total = DRUMS[name]
    k = total // bars
    assert k * bars == total and k == info['drum'], (name, total, bars, info.get('drum'))
    length = info['loop'] / k
    bpm = bpb * bars * 60 / length
    subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'compose94.py'), 'drums', name, repr(bpm)], check=True)
    x = render(f'mid/drum-{name}.mid', 3 * length + 1)
    n = int(round(length * SR))
    y = x[n:2 * n].mean(1)
    y = np.repeat(y[:, None], 2, 1)
    # 對齊：鼓層鋪滿一圈，和主曲的起音比；只在半個八分音符以內找，不會跨到別拍
    main = main_loop(repo, name, info)
    tiled = np.tile(y, (k, 1))[:len(main)]
    a, rate = envelope(tiled)
    b, _ = envelope(main)
    limit = min(.07, 60 / bpm / 4)
    lag, corr = best_lag(a, b, rate, limit)
    y = np.roll(y, -int(round(lag * SR)), axis=0)
    out = f'{repo}/assets/bgm94/drum-{name}.mp3'
    res = level(y, out, target=DRUM_LUFS, rate='64k', channels=1)
    after, corr2 = best_lag(envelope(np.tile(y, (k, 1))[:len(main)])[0], b, rate, limit)
    # 一圈分四段各量一次殘差，看主曲（AI 演奏）中途有沒有飄
    q = len(main) // 4
    drift = []
    for i in range(4):
        sa = envelope(np.tile(y, (k, 1))[:len(main)][i * q:(i + 1) * q])[0]
        sb = envelope(main[i * q:(i + 1) * q])[0]
        drift.append(round(best_lag(sa, sb, rate, limit)[0] * 1000, 1))
    res.update(bpm=round(bpm, 3), bars=bars, layer=round(length, 5), shifted_ms=round(-lag * 1000, 1), residual_ms=round(after * 1000, 1),
               quarters_ms=drift, onset=round(corr2, 3))
    return res


def jingle(repo, name):
    subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'compose94.py')], check=True, stdout=subprocess.DEVNULL)
    x = render(f'mid/{name}.mid')
    # 切掉尾端聽不到的部分，2～4 秒
    env = np.sqrt(np.convolve((x.mean(1) ** 2), np.ones(SR // 20) / (SR // 20), 'same'))
    live = np.where(env > env.max() * .02)[0]
    end = min(len(x), max(int(2.2 * SR), min(int(3.9 * SR), live[-1] + SR // 10)))
    y = x[:end].copy()
    fade = int(.45 * SR)
    y[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
    y *= .5 / np.abs(y).max()
    out = f'{repo}/assets/bgm94/{name}.mp3'
    target = -18.4
    for _ in range(4):
        tmp = out + '.tmp.wav'
        save_wav(y, tmp)
        i, tp, lra = lufs(tmp)
        os.remove(tmp)
        y *= min(10 ** ((target - i) / 20), 10 ** ((-3 - tp) / 20))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-ar', '44100', '-b:a', '112k', out],
                   input=y.astype(np.float32).tobytes(), check=True)
    i, tp, lra = lufs(out)
    return dict(lufs=i, tp=tp, sec=round(len(load(out)) / SR, 3), kb=round(os.path.getsize(out) / 1024))


if __name__ == '__main__':
    repo = sys.argv[1]
    os.makedirs('mid', exist_ok=True)
    os.makedirs(f'{repo}/assets/bgm94', exist_ok=True)
    table = music_table(repo)
    names = sys.argv[2:] or list(DRUMS) + list(JINGLES)
    result = {}
    for name in names:
        result[name] = drum(repo, name, table[name]) if name in DRUMS else jingle(repo, name)
        print(name, json.dumps(result[name]), flush=True)
    path = 'drums.json'
    old = json.load(open(path)) if os.path.exists(path) else {}
    old.update(result)
    json.dump(old, open(path, 'w'), indent=1)
