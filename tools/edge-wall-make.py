"""房間盡頭的石牆（assets/hd95/edge-wall.webp）：從地板圖切出一塊塊石頭重砌，跟地板同一種石材。
左邊用的方向：石牆在左、包銅邊柱在右、再往右是落在房裡的影子。畫面尺寸 88×480（圖是兩倍）。"""
import cv2, numpy as np
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
src = cv2.imread(str(ROOT / 'assets/hd13/floor-hd.webp')).astype(np.float32)
STONES = [(625,42,766,163),(528,42,617,163),(870,105,962,225),(190,105,283,225),(285,42,393,163),(398,105,490,225),(968,42,1073,163),(573,168,733,270),(1080,105,1170,225),(1212,42,1300,163)]
RAIL = (496, 2, 527, 222)
W, H, WALL, SHADOW = 176, 960, 78, 72
rng = np.random.default_rng(95)
out = np.zeros((H, W, 4), np.float32)
out[:, :WALL, :3] = (26, 20, 16); out[:, :WALL, 3] = 255
def lay(x0, y0, x1, y1, k):
    a, b, c, d = STONES[k]; im = src[b:d, a:c]
    if rng.random() < .5: im = im[:, ::-1]
    im = cv2.resize(im, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA) * rng.uniform(.86, 1.06)
    out[y0:y1, x0:x1, :3] = im
y, row, last = 0, 0, -1
while y < H:
    h = int(rng.integers(46, 62)); h = H - y if H - y - h < 30 else h
    cut = [50, 28, 78, 34][row % 4]; x = 0
    for w in ([WALL] if cut >= WALL else [cut, WALL - cut]):
        k = int(rng.integers(len(STONES)))
        while k == last: k = int(rng.integers(len(STONES)))
        last = k; lay(x + 1, y + 1, x + w - 1, min(H, y + h - 1), k); x += w
    y += h; row += 1
# 包銅邊柱
a, b, c, d = RAIL; rail = cv2.resize(src[b:d, a:c], (20, 142), interpolation=cv2.INTER_AREA) * 1.12
for y in range(0, H, 142):
    n = min(142, H - y); out[y:y + n, WALL:WALL + 20, :3] = rail[:n]; out[y:y + n, WALL:WALL + 20, 3] = 255
out[:, WALL - 3:WALL, :3] *= .45; out[:, WALL + 20:WALL + 24, :3] = (12, 9, 7); out[:, WALL + 20:WALL + 24, 3] = 255
# 離房間越遠越暗，牆才有厚度；貼著邊柱那面最亮
shade = np.linspace(.5, 1.12, WALL + 20)[None, :, None]; out[:, :WALL + 20, :3] *= shade
s = np.linspace(1, 0, W - WALL - 24) ** 1.6 * 130; out[:, WALL + 24:, 3] = s[None, :]
cv2.imwrite(str(ROOT / 'assets/hd95/edge-wall.webp'), np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 86])
