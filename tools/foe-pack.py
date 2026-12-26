#!/usr/bin/env python3
"""把一隻怪的各姿勢（1024×1024、同一比例、灰底）去背、對齊、排成一張圖集，並把 FOE_ART 寫回 foes.js。
用法：foe-pack.py <姿勢圖資料夾> <輸出資料夾> <foes.js>
姿勢圖資料夾裡每隻怪一個子資料夾，檔名＝姿勢名.png；spec.json 記每格的比例、腳底與水平中心。"""
import sys, os, json, re
import numpy as np
from PIL import Image

def pack(kind, folder, spec, out, k, tag=""):
    names = list(spec["frames"]); cut = {}
    for n in names:
        im = Image.open(f"{folder}/{n}.png").convert("RGBA"); f = spec["frames"][n]
        s = k * f.get("zoom", 1); a = np.array(im); ys, xs = np.where(a[..., 3] > 12)
        box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1); foot = f.get("foot", box[3]); cx = f["cx"]
        part = im.crop(box); size = (max(1, round(part.width * s)), max(1, round(part.height * s)))
        pre = np.array(part).astype(np.float32); pre[..., :3] *= pre[..., 3:] / 255  # 預乘，邊緣才不會帶灰
        r = np.stack([np.array(Image.fromarray(pre[..., c]).resize(size, Image.LANCZOS)) for c in range(4)], -1)
        al = np.clip(r[..., 3:], 0, 255); r[..., :3] = np.where(al > 0, r[..., :3] * 255 / np.maximum(al, 1), 0)
        r[..., 3:] = al; part = Image.fromarray(np.clip(r, 0, 255).astype(np.uint8))
        cut[n] = (part, (box[0] - cx) * s, (box[1] - foot) * s)  # 相對於（中心, 腳底）的位置
    half = max(max(-x, x + p.width) for p, x, _ in cut.values()); up = max(-y for _, _, y in cut.values()); down = max(max(0, y + p.height) for p, _, y in cut.values())
    w = 2 * int(np.ceil(half) + 3); foot = int(np.ceil(up)) + 3; h = foot + int(np.ceil(down)) + 3
    cols = spec.get("cols", 4); rows = -(-len(names) // cols); sheet = Image.new("RGBA", (w * cols, h * rows))
    for i, n in enumerate(names):
        p, x, y = cut[n]; sheet.alpha_composite(p, ((i % cols) * w + round(w / 2 + x), (i // cols) * h + round(foot + y)))
    file = f"foe-{kind}{tag}.webp"; sheet.save(f"{out}/{file}", quality=90, method=6, alpha_quality=92)
    print(kind, sheet.size, "cell", (w, h), "foot", foot, os.path.getsize(f"{out}/{file}") // 1024, "KB", round(sheet.width * sheet.height * 4 / 1e6), "MB")
    return dict(file=file, w=w, h=h, cols=cols, foot=foot, stature=round(spec["stature"] * k), names=names)

if __name__ == "__main__":
    src, out, js = sys.argv[1:4]; os.makedirs(out, exist_ok=True)
    spec = json.load(open(f"{src}/spec.json")); art = {}
    for k, v in spec.items():
        art[k] = pack(k, f"{src}/{k}", v, out, v["scale"])
        if v.get("mob"):  # 小怪用的小張：站姿高 224
            s = pack(k, f"{src}/{k}", v, out, 224 / v["stature"], "-s"); art[k]["s"] = {n: s[n] for n in ("file", "w", "h", "foot", "stature")}
    body = ",\n".join("  " + k + ":" + re.sub(r'"(\w+)":', r"\1:", json.dumps(v, separators=(",", ":"))) for k, v in art.items())
    t = open(js).read(); t = re.sub(r"const FOE_ART=\{.*?\n?\};", lambda _: "const FOE_ART={\n" + body + "\n};", t, count=1, flags=re.S); open(js, "w").write(t)
