#!/usr/bin/env python3
"""v94 玩家倒下的人聲：assets/sfx94/hero-fall-{m,f}-{1,2}.mp3。真人錄音，都是 CC0（可自由使用）：

  男  opengameart.org/content/grunts-male-death-and-pain       死亡與痛哼一整段（death pain grunts.wav）
  女  opengameart.org/content/female-rpg-voice-starter-pack    Cici Fyre，damaged1.wav（Type 2、Type 3）

    python3 tools/sfx94-voice.py 男聲.wav 女聲解壓縮後的資料夾

學生在教室玩：只用短的悶哼，不用長的慘叫；女聲放低一點，不要尖。需要 numpy 與 ffmpeg。
"""
import importlib.util, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("mk", ROOT / "tools" / "sfx94-make.py")
mk = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mk)
SR, N = mk.SR, mk.N


def take(f, at=0, dur=9, rate=1.0, keep=1.0):
    raw = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-ss", str(at), "-t", str(dur), "-i", str(f), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(float)
    x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    w = N(0.01)
    e = np.sqrt(np.convolve(x * x, np.ones(w) / w, "same"))
    x = x[max(0, int(np.argmax(e > e.max() * .12)) - N(0.005)):][:N(keep)]
    k = min(len(x), N(keep * .45))
    x[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    return x


def main(male, female):
    pack = next(Path(female).rglob("Type 2")).parent
    jobs = {"m-1": take(male, 27.56, 1.0, .97, .85), "m-2": take(male, 31.47, 1.1, .97, .85),
            "f-1": take(pack / "Type 2" / "damaged1.wav", rate=.88, keep=.6), "f-2": take(pack / "Type 3" / "damaged1.wav", rate=.88, keep=.6)}
    for name, x in jobs.items():
        x = mk.finish(x, -14.5, -2.5)
        out = ROOT / "assets" / "sfx94" / f"hero-fall-{name}.mp3"
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", str(SR), "-i", "-", "-b:a", "80k", "-map_metadata", "-1", str(out)], input=x.astype(np.float32).tobytes(), check=True)
        print(name, round(len(x) / SR, 2), out.stat().st_size)


main(*sys.argv[1:])
