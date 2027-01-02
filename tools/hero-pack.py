#!/usr/bin/env python3
"""把主角與變身的動作圖集裁掉透明邊、重新排緊，輸出 assets/hd96/hero/ 與 hero-pack.js。
原圖每格 512×512，人只佔一小塊，光是透明邊就吃掉六成以上的顯示記憶體；裁掉以後每一格的像素位置不變（hero-pack.js 記著原位）。
原圖（hd65、hd94、hd98/hero、hd53、hd23）留著當來源；換了哪張原圖就重跑：python3 tools/hero-pack.py
已上線的輸出檔不可以覆蓋：要改圖時在 NEW_OUT 記新的資料夾，再只重包那幾張：python3 tools/hero-pack.py hero-builder-f-jump hero-builder-m-jump"""
import json, os, sys
from multiprocessing import Pool
from PIL import Image
import numpy as np
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = 'assets/hd96/hero'
NEW_OUT = {f'hero-builder-{g}-{a}.webp': 'assets/hd98/hero-pack' for g in 'mf' for a in ('jump', 'quake')} # v98.12 戰士騰空的腿重畫
SRC = [f'assets/hd65/hero-{j}-{g}-run.webp' for j in ('builder', 'mechanic', 'appraiser') for g in 'mf']
SRC += [f'assets/{"hd94/hero" if j == "mechanic" else "hd65"}/hero-{j}-{g}-atk{n}.webp' for j in ('builder', 'mechanic', 'appraiser') for g in 'mf' for n in (1, 2, 3)]
SRC += [f'assets/hd98/hero/hero-builder-{g}-quake.webp' for g in 'mf']
SRC += [f'assets/{"hd98/hero" if j == "builder" else "hd65"}/hero-{j}-{g}-jump.webp' for j in ('builder', 'mechanic', 'appraiser') for g in 'mf']
SRC += ['assets/hd53/form-wolf-low.webp', 'assets/hd23/form-mist-drift.webp', 'assets/hd23/form-bat-fly.webp']
WIDE = {'form-wolf-low.webp': 640, 'form-bat-fly.webp': 640} # 一格不是 512 寬的
CELL, PAD, MAXW = 512, 2, 2048

def shelves(boxes, width):
    """由高到低一列一列排，回傳每格位置與總高"""
    pos, x, y, row = {}, PAD, PAD, 0
    for i in sorted(range(len(boxes)), key=lambda i: -(boxes[i][3] - boxes[i][1])):
        w, h = boxes[i][2] - boxes[i][0], boxes[i][3] - boxes[i][1]
        if x + w + PAD > width: x, y, row = PAD, y + row + PAD, 0
        pos[i] = (x, y); x += w + PAD; row = max(row, h)
    return pos, y + row + PAD

def pack(src):
    a = np.array(Image.open(os.path.join(ROOT, src)).convert('RGBA')); a[a[..., 3] == 0] = 0
    H, W = a.shape[:2]; cw = WIDE.get(os.path.basename(src), CELL); assert W % cw == 0 and H % CELL == 0, (src, W, H)
    boxes = []
    for y in range(0, H, CELL):
        for x in range(0, W, cw):
            c = a[y:y + CELL, x:x + cw, 3] > 0
            if c.any():
                ys, xs = np.where(c.any(1))[0], np.where(c.any(0))[0]
                boxes.append((x + int(xs[0]), y + int(ys[0]), x + int(xs[-1]) + 1, y + int(ys[-1]) + 1))
            else: boxes.append((x, y, x + 1, y + 1))
    while not a[boxes[-1][1]:boxes[-1][3], boxes[-1][0]:boxes[-1][2], 3].any(): boxes.pop() # 尾端的空格
    widest = max(b[2] - b[0] for b in boxes) + 2 * PAD
    w, (pos, h) = min(((w, shelves(boxes, w)) for w in range(max(256, widest), MAXW + 1, 8)), key=lambda t: (t[1][1] > MAXW, t[0] * t[1][1]))
    sheet = np.zeros((h, w, 4), 'uint8'); frames = []
    for i, (x0, y0, x1, y1) in enumerate(boxes):
        x, y = pos[i]; sheet[y:y + y1 - y0, x:x + x1 - x0] = a[y0:y1, x0:x1]
        frames.append([x, y, x1 - x0, y1 - y0, x0 % cw, y0 % CELL])
    name = os.path.basename(src); out = f'{NEW_OUT.get(name, OUT)}/{name}'
    Image.fromarray(sheet).save(os.path.join(ROOT, out), 'WEBP', quality=80 if name in NEW_OUT else 86, method=6) # 新圖比舊圖多了腿的輪廓，80 才壓得回首次載入的上限；原圖本來就是有損壓縮，95 只會把檔案變大，看不出差別
    print(f'{os.path.basename(src):30} {len(frames):2} 格 {W}×{H} → {w}×{h}  {W*H*4/2**20:5.1f} → {w*h*4/2**20:4.1f} MiB  {os.path.getsize(os.path.join(ROOT, src))//1024} → {os.path.getsize(os.path.join(ROOT, out))//1024} KB', flush=True)
    return src, {'file': out, 'w': w, 'h': h, 'cw': cw, 'ch': CELL, 'f': frames}, W * H * 4, w * h * 4

if __name__ == '__main__':
    for d in {OUT, *NEW_OUT.values()}: os.makedirs(os.path.join(ROOT, d), exist_ok=True)
    only = sys.argv[1:]; todo = [s for s in SRC if not only or os.path.basename(s)[:-5] in only]
    with Pool(4) as pool: done = pool.map(pack, todo, 1)
    print(f'合計 {sum(d[2] for d in done)/2**20:.0f} → {sum(d[3] for d in done)/2**20:.0f} MiB')
    path = os.path.join(ROOT, 'js/hero/hero-pack.js'); js = open(path).read(); head, tail = '/*PACK_BEGIN*/', '/*PACK_END*/'
    i, j = js.index(head) + len(head), js.index(tail)
    old, new = json.loads(js[i:j]), {d[0]: d[1] for d in done}
    table = {s: new.get(s) or old[s] for s in SRC} # 沒重包的沿用原本那一筆
    open(path, 'w').write(js[:i] + json.dumps(table, separators=(',', ':')) + js[j:])
