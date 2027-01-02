#!/usr/bin/env python3
"""量出主角每一格動作圖的頭部與雙腳位置，寫進 hats.js 的 HEAD_ANCHORS、FOOT_ANCHORS。

每格是 [x, y, 角度, 半徑]，都是素材像素：x,y＝頭顱中心（不含馬尾、長髮），
角度＝頭往前低為正（跟 gear.js 的 WEAPON_ANCHORS 同一個方向），半徑＝頭顱半寬。
少數格子的頭朝左（跟身體相反），多第五個數 -1。

做法：拿站立圖的頭當樣板，在每一格做多角度、多大小的比對；半徑不靠比對，
直接照各格的站高換算（同一個人，頭的大小只跟畫圖比例有關，才不會忽大忽小）。
比對不準的格子寫在下面的 MANUAL（看檢查圖改）。

雙腳：每格兩隻腳 [x, y, 角度, 腳長]，x,y＝腳踝中心，角度＝腳尖往下為正，腳長是負的代表腳尖朝左（拖鞋左右翻）；
看不到的那隻填 0。腳小又常被披風、袍子蓋住，樣板比對不可靠，所以是看圖標的：
tools/foot-marks.json 每隻腳記鞋底的 [腳跟x, 腳跟y, 腳尖x, 腳尖y]（素材像素，朝左多一個 -1），這裡換算。
標記只決定位置（兩點中間＝鞋底中心）和方向；腳長跟頭半徑一樣，每個角色固定、照各格站高換算，才不會忽大忽小。

用法（需要 numpy、pillow、opencv-python-headless，建在暫存資料夾即可）：
  python3 tools/head-anchors.py                      比對、套手動修正、更新 hats.js
  python3 tools/head-anchors.py --check 資料夾        另外畫出檢查圖（圈＝頭顱，線＝臉朝向）
  python3 tools/head-anchors.py --raw 資料夾          檢查圖只畫比對結果，不套手動修正
  python3 tools/head-anchors.py --feet-only           只更新 FOOT_ANCHORS（不必重新比對頭）
  python3 tools/head-anchors.py --check-feet 資料夾   畫出拖鞋疊在每一格上的檢查圖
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
    "mechanic-m": {"atk1": {0: [263, 270, 10, 22], 1: [290, 278, 12, 22], 2: [299, 282, 12, 22]}, "atk2": {0: [242, 253, 2, 22], 1: [284, 276, 10, 22], 2: [290, 282, 14, 22]}, "atk3": {0: [272, 286, 14, 22], 1: [251, 240, 0, 22], 2: [254, 258, -4, 22], 3: [263, 259, 6, 22]}, "hurt": {0: [236, 259, -30], 1: [188, 272, -65], 2: [175, 275, -65]},  # 抓到身體
                   "down": {0: [29, 43, -72]}},
    "mechanic-f": {"atk1": {0: [261, 325, 10, 21], 1: [261, 307, 6, 21], 2: [287, 330, 12, 21]}, "atk2": {0: [243, 306, 0, 21], 1: [265, 311, 10, 21], 2: [255, 289, 6, 21]}, "atk3": {0: [232, 337, 14, 21], 1: [248, 286, -2, 21], 2: [252, 284, -4, 21], 3: [254, 301, 6, 21]}, "down": {0: [69, 31, -70]}},  # 抓到馬尾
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
    """從 game.js 與 game-*.js 讀出各格的站高：遊戲用它決定縮放，頭的大小也照它換算。"""
    src = "".join(read(f) for f in re.findall(r'<script\b[^>]*?\ssrc="(js/[\w/-]+/game(?:-[a-z0-9]+)*\.js)', read("index.html")))
    new = json.loads(re.search(r"/\*NEW_JSON_BEGIN\*/(.*?)/\*NEW_JSON_END\*/", src, re.S).group(1))
    air = re.search(r"const HERO_AIR_ATTACK=\{(.*?)\n\};", src, re.S).group(1)
    air = re.sub(r"(?<![\d.])(-?)\.(\d)", r"\g<1>0.\2", air)  # JS 的 .55 在 JSON 要寫 0.55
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
        return f"assets/hd98/hero/{h}-quake.webp" if job == "builder" else None
    if action == "guard":
        return f"assets/hd65/{h}-guard.webp" if job == "builder" else None
    if action == "charge":
        return f"assets/hd65/{h}-charge.webp" if job == "appraiser" else None
    if action == "air":
        return f"assets/{'hd98/hero' if job == 'builder' else 'hd-air'}/{h}-attack.webp"
    if action == "down":
        return f"assets/hd94/{h}-down.webp"
    if job == "mechanic" and action.startswith("atk"):  # T-08 匕首三連斬的新圖
        return f"assets/hd94/hero/{h}-{action}.webp"
    if job == "builder" and action == "jump":  # v98.12 腿改成一前一後
        return f"assets/hd98/hero/{h}-{action}.webp"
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


# 拖鞋圖的規格（跟 hats.js 的 SLIPPER_ART 一致）：96×64、面向右、腳踝 (34,20)、腳長 72
SHOE = {"x": 34, "y": 20, "len": 72, "sole": 56, "mid": 48, "grow": 1.1}
# 站高 300 時的腳長（素材像素）
FOOT_LEN = {"builder-m": 50, "builder-f": 45, "mechanic-m": 48, "mechanic-f": 44, "appraiser-m": 40, "appraiser-f": 36}


def foot_table():
    """鞋底的腳跟、腳尖 → [腳踝x, 腳踝y, 角度, 腳長]。"""
    with open(os.path.join(ROOT, "tools", "foot-marks.json"), encoding="utf-8") as f:
        marks = json.load(f)

    def one(m, length):
        if not m:
            return 0
        hx, hy, tx, ty = m[:4]
        left = len(m) > 4
        d = math.hypot(tx - hx, ty - hy)
        ux, uy = (tx - hx) / d, (ty - hy) / d
        vx, vy = (-uy, ux) if left else (uy, -ux)  # 從鞋底往腳背的方向
        back = (SHOE["mid"] - SHOE["x"]) / SHOE["len"] * length
        up = (SHOE["sole"] - SHOE["y"]) / SHOE["len"] * length
        angle = math.degrees(math.atan2(uy, -ux if left else ux))
        x, y = (hx + tx) / 2 - ux * back + vx * up, (hy + ty) / 2 - uy * back + vy * up
        return [round(x), round(y), round(angle), round(-length if left else length)]

    new, air = game_tables()
    out = {}
    for art in ARTS:
        if art not in marks:
            continue
        out[art] = {}
        for action, row in marks[art].items():
            got = frames(art, action, new, air)
            out[art][action] = [[one(m, FOOT_LEN[art] * stature / 300) for m in feet] for (_, stature), feet in zip(got, row)]
    return out


def write_block(name, tag, table):
    path = os.path.join(ROOT, "js/hero/hats.js")
    src = read("js/hero/hats.js")
    lines = [f'"{art}":' + json.dumps(table[art], separators=(",", ":")) for art in ARTS if art in table]
    block = f"/*{tag}_BEGIN*/\nconst {name}={{\n" + ",\n".join(lines) + f"}};\n/*{tag}_END*/"
    src, n = re.subn(rf"/\*{tag}_BEGIN\*/.*?/\*{tag}_END\*/", lambda _: block, src, flags=re.S)
    if n != 1:
        sys.exit(f"hats.js 找不到 {tag}_BEGIN／{tag}_END 標記")
    with open(path, "w", encoding="utf-8") as f:
        f.write(src)


def draw_feet(table, out_dir):
    """拖鞋疊上每一格（裁腳那一段），一頁 12 格。"""
    new, air = game_tables()
    os.makedirs(out_dir, exist_ok=True)
    shoe = np.array(Image.open(os.path.join(ROOT, "assets/hd94/hats/slipper.webp")).convert("RGBA")).astype(np.float32)
    for art, actions in table.items():
        tiles = []
        for action, row in actions.items():
            for i, ((frame, _), feet) in enumerate(zip(frames(art, action, new, air), row)):
                view = flat(frame, 150)
                for foot in feet:
                    if not foot:
                        continue
                    x, y, a, length = foot
                    face = -1 if length < 0 else 1
                    k = abs(length) / SHOE["len"] * SHOE["grow"]
                    t = math.radians(a * face)
                    R = np.float32([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]]) @ np.float32([[face, 0], [0, 1]]) * k
                    off = np.float32([x, y]) - R @ np.float32([SHOE["x"], SHOE["y"]])
                    layer = cv2.warpAffine(shoe, np.column_stack([R, off]), (frame.shape[1], frame.shape[0]), flags=cv2.INTER_LINEAR, borderValue=0)
                    al = layer[..., 3:4] / 255
                    view = layer[..., :3] * al + view * (1 - al)
                ys, xs = np.nonzero(frame[..., 3] > 60)
                top = ys.min() if action == "down" else int(ys.min() + (ys.max() - ys.min()) * .42)
                xs = xs[ys >= top]
                crop = view[top:ys.max() + 12, max(0, xs.min() - 10):xs.max() + 10].clip(0, 255).astype(np.uint8)
                k = min(450 / crop.shape[1], 360 / crop.shape[0], 3)
                crop = cv2.resize(crop, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
                tile = np.full((360, 450, 3), 60, np.uint8)
                tile[:crop.shape[0], :crop.shape[1]] = crop[:360, :450]
                cv2.putText(tile, f"{action} {i}", (6, 350), cv2.FONT_HERSHEY_SIMPLEX, .7, (255, 230, 90), 2, cv2.LINE_AA)
                cv2.rectangle(tile, (0, 0), (449, 359), (255, 255, 255), 1)
                tiles.append(tile)
        for p in range(0, len(tiles), 12):
            page = np.full((1080, 1800, 3), 30, np.uint8)
            for j, v in enumerate(tiles[p:p + 12]):
                page[(j // 4) * 360:(j // 4) * 360 + 360, (j % 4) * 450:(j % 4) * 450 + 450] = v
            Image.fromarray(page).save(os.path.join(out_dir, f"{art}-{p // 12}.png"))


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
    p.add_argument("--feet-only", action="store_true", help="只更新雙腳表")
    p.add_argument("--check-feet", help="拖鞋檢查圖輸出資料夾")
    args = p.parse_args()
    feet = foot_table()
    write_block("FOOT_ANCHORS", "FOOT", feet)
    if args.check_feet:
        draw_feet(feet, args.check_feet)
    if args.feet_only:
        return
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
    write_block("HEAD_ANCHORS", "HEAD", table)
    if args.check:
        draw(table, args.check, hat=args.hat)


if __name__ == "__main__":
    main()
