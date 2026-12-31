#!/usr/bin/env python3
"""量出主角每一格動作圖的頭部位置，寫進 hats.js 的 HEAD_ANCHORS。

每格是 [x, y, 角度, 半徑]，都是素材像素：x,y＝頭顱中心（不含馬尾、長髮），
角度＝頭往前低為正（跟 gear.js 的 WEAPON_ANCHORS 同一個方向），半徑＝頭顱半寬。
少數格子的頭朝左（跟身體相反），多第五個數 -1。

做法：拿站立圖的頭當樣板，在每一格做多角度、多大小的比對；半徑不靠比對，
直接照各格的站高換算（同一個人，頭的大小只跟畫圖比例有關，才不會忽大忽小）。
比對不準的格子寫在下面的 MANUAL（看檢查圖改）。

用法（需要 numpy、pillow、opencv-python-headless，建在暫存資料夾即可）：
  python3 tools/head-anchors.py                      比對、套手動修正、更新 hats.js
  python3 tools/head-anchors.py --check 資料夾        另外畫出檢查圖（圈＝頭顱，線＝臉朝向）
  python3 tools/head-anchors.py --raw 資料夾          檢查圖只畫比對結果，不套手動修正
"""
import argparse, json, math, os, re, sys

import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARTS = ["builder-m", "builder-f", "mechanic-m", "mechanic-f", "appraiser-m", "appraiser-f"]
ACTIONS = ["idle", "run", "atk1", "atk2", "atk3", "quake", "hurt", "jump", "guard", "charge", "air", "down"]

# 站立圖上的頭顱 [x, y, 半徑]（看圖量的；是所有格子的樣板與大小基準）
IDLE_HEAD = {
    "builder-m": [145, 30, 20], "builder-f": [140, 47, 21],
    "mechanic-m": [106, 33, 22], "mechanic-f": [117, 41, 21],
    "appraiser-m": [99, 18, 17], "appraiser-f": [114, 22, 18],
}
# 手動修正：{角色:{動作:{格號:[x, y, 角度]}}}，半徑照站高算（要另外指定就寫四個數）
MANUAL = {
    "builder-m": {"jump": {2: [275, 182, -18], 3: [291, 101, -10]},  # 抓到披風
                  "down": {0: [28, 35, -85]}},
    "builder-f": {"quake": {3: [222, 168, -20]},
                  "hurt": {1: [238, 70, -60], 2: [238, 70, -60]},
                  "down": {0: [42, 38, -68]}},
    "mechanic-m": {"hurt": {0: [236, 259, -30], 1: [188, 272, -65], 2: [175, 275, -65]},  # 抓到身體
                   "down": {0: [29, 43, -72]}},
    "mechanic-f": {"down": {0: [69, 31, -70]}},  # 抓到馬尾
    "appraiser-m": {"hurt": {0: [333, 245, -40]},  # 抓到衣襬；這格頭朝左（見 MIRROR）
                    "down": {0: [23, 29, -85]}},
    "appraiser-f": {"down": {0: [62, 29, -65]}},  # 抓到長髮
}
# 頭跟身體反方向（朝左）的格子：帽子要左右翻。表裡多第五個數 -1
MIRROR = [("appraiser-m", "hurt", 0)]


def read(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return f.read()


def game_tables():
    """從 game.js 讀出各格的站高：遊戲用它決定縮放，頭的大小也照它換算。"""
    src = read("game.js")
    new = json.loads(re.search(r"/\*NEW_JSON_BEGIN\*/(.*?)/\*NEW_JSON_END\*/", src, re.S).group(1))
    air = re.search(r"const HERO_AIR_ATTACK=\{(.*?)\n\};", src, re.S).group(1)
    air = json.loads("{" + re.sub(r",\s*$", "", air.strip()) + "}")
    return new, air


def source(art, action):
    """遊戲實際載入的那張圖（跟 game.js 的 HERO_DIR／HERO_STAND_DIR／HERO_HURT_DIR 一致）。"""
    job = art.split("-")[0]
    h = "hero-" + art
    if action == "idle":
        return f"assets/{'hd65' if job == 'appraiser' else 'hd922'}/{h}-idle.webp"
    if action == "hurt":
        return f"assets/{'hd922' if job == 'mechanic' else 'hd65'}/{h}-hurt.webp"
    if action == "quake":
        return f"assets/hd75/{h}-quake.webp" if job == "builder" else None
    if action == "guard":
        return f"assets/hd65/{h}-guard.webp" if job == "builder" else None
    if action == "charge":
        return f"assets/hd65/{h}-charge.webp" if job == "appraiser" else None
    if action == "air":
        return f"assets/hd-air/{h}-attack.webp"
    if action == "down":
        return f"assets/hd94/{h}-down.webp"
    return f"assets/hd65/{h}-{action}.webp"


def frames(art, action, new, air):
    """回傳 [(格圖 RGBA, 站高)]，順序就是貼圖的格號。"""
    path = source(art, action)
    if not path:
        return []
    im = np.array(Image.open(os.path.join(ROOT, path)).convert("RGBA"))
    H, W = im.shape[:2]
    job = art.split("-")[0]

    def grid(n, cw, ch):
        cols = W // cw
        return [im[(i // cols) * ch:(i // cols + 1) * ch, (i % cols) * cw:(i % cols + 1) * cw] for i in range(n)]

    if action in ("idle", "guard", "charge", "down"):
        return [(im, 300)]
    if action == "hurt":
        n = {"builder": 4, "mechanic": 6, "appraiser": 4}[job]
        return [(f, 421 if job == "builder" else 300) for f in grid(n, W // n, H)]
    if action == "jump":
        if job == "appraiser":
            return [(f, 300) for f in grid(10, 512, 512)]
        stature = [360, 318, 315, 315, 325, 360] if art == "builder-m" else \
            [357, 334, 346, 340, 328, 337] if art == "builder-f" else [300] * 6
        return list(zip(grid(6, W // 6, H), stature))
    if action == "air":
        poses = air[art]
        return [(f, p[2]) for f, p in zip(grid(len(poses), 512, 512), poses)]
    d = new[art].get(action)
    if not d:
        return []
    st = d.get("statures") or [d["stature"]] * d["n"]
    return list(zip(grid(d["n"], 512, 512), st))


def flat(rgba, bg=128):
    a = rgba[..., 3:4].astype(np.float32) / 255
    return (rgba[..., :3].astype(np.float32) * a + bg * (1 - a)).astype(np.float32)


class Template:
    def __init__(self, rgba, x, y, r):
        side = int(math.ceil(r * 3.6))
        M = np.float32([[1, 0, side / 2 - x], [0, 1, side / 2 - y]])
        self.rgba = cv2.warpAffine(rgba, M, (side, side), flags=cv2.INTER_LINEAR, borderValue=0)
        self.r, self.side = r, side

    def at(self, angle, scale):
        """轉 angle 度（順時針為正）、放大 scale 倍，回傳 (圖, 遮罩)。"""
        side = int(round(self.side * scale)) | 1
        c = self.side / 2
        M = cv2.getRotationMatrix2D((c, c), -angle, scale)
        M[0, 2] += side / 2 - c
        M[1, 2] += side / 2 - c
        t = cv2.warpAffine(self.rgba, M, (side, side), flags=cv2.INTER_LINEAR, borderValue=0)
        # 只比頭：以頭顱中心稍微偏下（含臉和下巴）的圓為遮罩
        yy, xx = np.mgrid[0:side, 0:side]
        off = self.r * .12 * scale
        cx = side / 2 - math.sin(math.radians(angle)) * off
        cy = side / 2 + math.cos(math.radians(angle)) * off
        mask = (((xx - cx) ** 2 + (yy - cy) ** 2) <= (self.r * 1.2 * scale) ** 2) & (t[..., 3] > 90)
        return flat(t), np.repeat(mask[..., None], 3, axis=2).astype(np.float32)


def match(frame, tpl, scale, angles, scales, window=None):
    """在一格裡找頭，回傳 (分數, x, y, 角度)。window=(x, y, 半寬) 只在附近找。"""
    pad = int(tpl.side * scale)
    big = cv2.copyMakeBorder(frame, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=0)
    ys, xs = np.nonzero(big[..., 3] > 40)
    if window:
        wx, wy, w = window
        x0, x1, y0, y1 = wx + pad - w, wx + pad + w, wy + pad - w, wy + pad + w
    else:
        x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    half = pad // 2 + 2
    X0, Y0 = max(0, int(x0) - half), max(0, int(y0) - half)
    area = big[Y0:int(y1) + half, X0:int(x1) + half]
    img = flat(area)
    alpha = area[..., 3]
    best = (-9, 0, 0, 0)
    for a in angles:
        for k in scales:
            t, m = tpl.at(a, scale * k)
            side = t.shape[0]
            if side > img.shape[0] or side > img.shape[1]:
                continue
            res = cv2.matchTemplate(img, t, cv2.TM_CCOEFF_NORMED, mask=m)
            res[~np.isfinite(res)] = -9
            res[res > 1.01] = -9
            # 頭的中心一定落在人身上
            solid = alpha[side // 2:side // 2 + res.shape[0], side // 2:side // 2 + res.shape[1]] > 180
            res = res[:solid.shape[0], :solid.shape[1]]
            res[~solid] = -9
            _, score, _, loc = cv2.minMaxLoc(res)
            if score > best[0]:
                best = (score, loc[0] + side / 2 + X0 - pad, loc[1] + side / 2 + Y0 - pad, a)
    return best


def find(frame, tpl, scale):
    half = cv2.resize(frame, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)
    small = Template.__new__(Template)
    small.rgba = cv2.resize(tpl.rgba, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)
    small.r, small.side = tpl.r / 2, small.rgba.shape[0]
    _, x, y, a = match(half, small, scale, range(-70, 75, 7), (.92, 1, 1.08))
    return match(frame, tpl, scale, range(a - 7, a + 8, 2), (.94, 1, 1.06), (x * 2, y * 2, 12))


def measure():
    new, air = game_tables()
    raw, scores = {}, {}
    for art in ARTS:
        x, y, r = IDLE_HEAD[art]
        idle = frames(art, "idle", new, air)[0][0]
        tpl = Template(idle, x, y, r)
        raw[art], scores[art] = {}, {}
        for action in ACTIONS:
            got = frames(art, action, new, air)
            if not got:
                continue
            row, sc = [], []
            for frame, stature in got:
                s = stature / 300
                if action == "idle":
                    score, fx, fy, a = 1, x, y, 0
                elif action == "down":
                    score, fx, fy, a = 0, frame.shape[1] * .1, frame.shape[0] * .5, -90  # 躺平：看圖手動定
                else:
                    score, fx, fy, a = find(frame, tpl, s)
                row.append([round(float(fx)), round(float(fy)), int(a), round(r * s)])
                sc.append(round(float(score), 2))
            raw[art][action], scores[art][action] = row, sc
            print(art, action, len(row), "最低分", min(sc), file=sys.stderr)
    return raw, scores


def apply_manual(raw):
    out = json.loads(json.dumps(raw))
    # 跑步是一直循環的：角度取前後兩格一起平均，才不會一格一格地點頭
    for actions in out.values():
        row = actions.get("run", [])
        angles = [v[2] for v in row]
        for i, v in enumerate(row):
            v[2] = round(sum(angles[(i + k) % len(row)] for k in range(-2, 3)) / 5)
    for art, actions in MANUAL.items():
        for action, fixes in actions.items():
            for i, v in fixes.items():
                row = out[art][action]
                row[int(i)] = list(v) if len(v) == 4 else list(v) + [row[int(i)][3]]
    for art, action, i in MIRROR:
        out[art][action][i] = out[art][action][i][:4] + [-1]
    return out


def write_js(table):
    path = os.path.join(ROOT, "hats.js")
    src = read("hats.js")
    lines = []
    for art in ARTS:
        lines.append(f'"{art}":' + json.dumps(table[art], separators=(",", ":")))
    block = "/*HEAD_BEGIN*/\nconst HEAD_ANCHORS={\n" + ",\n".join(lines) + "};\n/*HEAD_END*/"
    src, n = re.subn(r"/\*HEAD_BEGIN\*/.*?/\*HEAD_END\*/", lambda _: block, src, flags=re.S)
    if n != 1:
        sys.exit("hats.js 找不到 HEAD_BEGIN／HEAD_END 標記")
    with open(path, "w", encoding="utf-8") as f:
        f.write(src)


def draw(table, out_dir, scores=None, hat=None):
    """檢查圖：每個角色每個動作一張，每格裁出人、畫上頭圈與臉朝向線。"""
    new, air = game_tables()
    os.makedirs(out_dir, exist_ok=True)
    hat_img = np.array(Image.open(hat).convert("RGBA")) if hat else None
    for art in ARTS:
        for action, row in table[art].items():
            got = frames(art, action, new, air)
            tiles = []
            for i, ((frame, _), v) in enumerate(zip(got, row)):
                x, y, a, r = v[:4]
                face = v[4] if len(v) > 4 else 1
                side = int(r * 7)
                M = np.float32([[1, 0, side / 2 - x], [0, 1, side * .42 - y]])
                crop = cv2.warpAffine(frame, M, (side, side), flags=cv2.INTER_LINEAR, borderValue=0)
                k = 300 / side
                view = cv2.resize(flat(crop, 112), (300, 300), interpolation=cv2.INTER_CUBIC).clip(0, 255).astype(np.uint8).copy()
                cx, cy, rr = int(150), int(300 * .42), r * k
                if hat_img is not None:
                    s = rr / 48
                    pic = hat_img if face > 0 else hat_img[:, ::-1]
                    H = cv2.getRotationMatrix2D((96, 112), -a * face, s)
                    H[0, 2] += cx - 96
                    H[1, 2] += cy - 112
                    layer = cv2.warpAffine(pic, H, (300, 300), flags=cv2.INTER_LINEAR, borderValue=0)
                    al = layer[..., 3:4] / 255
                    view = (layer[..., :3] * al + view * (1 - al)).astype(np.uint8)
                else:
                    cv2.circle(view, (cx, cy), int(round(rr)), (80, 255, 120), 1, cv2.LINE_AA)
                    t = math.radians(a)
                    cv2.line(view, (cx, cy), (int(cx + face * math.cos(t) * rr * 2), int(cy + math.sin(t) * rr * 2)), (255, 80, 200), 2, cv2.LINE_AA)
                    cv2.line(view, (cx, cy), (int(cx + face * math.sin(t) * rr * 1.4), int(cy - math.cos(t) * rr * 1.4)), (80, 220, 255), 2, cv2.LINE_AA)
                label = f"{i}" + (f" {scores[art][action][i]}" if scores else "") + f" a{a}"
                cv2.putText(view, label, (6, 20), cv2.FONT_HERSHEY_SIMPLEX, .55, (255, 255, 0), 1, cv2.LINE_AA)
                tiles.append(view)
            cols = min(len(tiles), 6)
            sheet = np.full((300 * math.ceil(len(tiles) / cols), 300 * cols, 3), 40, np.uint8)
            for i, v in enumerate(tiles):
                sheet[(i // cols) * 300:(i // cols) * 300 + 299, (i % cols) * 300:(i % cols) * 300 + 299] = v[:299, :299]
            Image.fromarray(sheet).save(os.path.join(out_dir, f"{art}-{action}.png"))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--check", help="檢查圖輸出資料夾")
    p.add_argument("--raw", help="只畫比對結果（不套手動修正）")
    p.add_argument("--cache", help="比對結果存這個檔，下次直接讀（改手動修正時省時間）")
    p.add_argument("--hat", help="檢查圖改成疊上這張帽子圖")
    args = p.parse_args()
    if args.cache and os.path.exists(args.cache):
        with open(args.cache) as f:
            raw, scores = json.load(f)
    else:
        raw, scores = measure()
        if args.cache:
            with open(args.cache, "w") as f:
                json.dump([raw, scores], f)
    if args.raw:
        draw(raw, args.raw, scores)
    table = apply_manual(raw)
    write_js(table)
    if args.check:
        draw(table, args.check, hat=args.hat)


if __name__ == "__main__":
    main()
